import type { IncomingMessage } from 'node:http';
import { verifyAuthenticatedUserRequest, verifyOptionalAppCheck } from '../_lib/auth.js';
import { classifyFirestoreError, getAdminFirestore } from '../_lib/firebaseAdmin.js';
import {
  BodyParseError, getCorrelationId, handleCorsAndMethod, parseJsonBody, sendJson,
  type ApiRequestLike, type VercelNodeResponse,
} from '../_lib/http.js';

const METHODS = ['GET', 'POST', 'OPTIONS'];
const PROVINCES = new Set(['Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim']);

function clean(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().replace(/[<>]/g, '').slice(0, max) : '';
}

export default async function handler(
  req: ApiRequestLike & Partial<IncomingMessage>,
  res: VercelNodeResponse
): Promise<void> {
  const requestId = getCorrelationId(req);
  if (!handleCorsAndMethod(req, res, METHODS, requestId)) return;
  const auth = await verifyAuthenticatedUserRequest(req);
  if (!auth.ok || !auth.identity) {
    sendJson(res, auth.statusCode || 401, { ok: false, error: auth.error || 'Authentication required.', requestId });
    return;
  }
  const appCheck = await verifyOptionalAppCheck(req);
  if (!appCheck.ok) {
    sendJson(res, 403, { ok: false, error: appCheck.error || 'Request verification failed.', requestId });
    return;
  }
  const db = getAdminFirestore();
  if (!db) {
    sendJson(res, 503, { ok: false, error: 'Student records are temporarily unavailable.', requestId });
    return;
  }
  const ref = db.collection('quiz_students').doc(auth.identity.uid);
  try {
    if ((req.method || 'GET').toUpperCase() === 'GET') {
      const snap = await ref.get();
      sendJson(res, 200, { ok: true, profile: snap.exists ? snap.data() : null, requestId });
      return;
    }
    let body: Record<string, unknown>;
    try { body = await parseJsonBody(req, 8_192); }
    catch (error) {
      const status = error instanceof BodyParseError ? error.statusCode : 400;
      sendJson(res, status, { ok: false, error: error instanceof Error ? error.message : 'Invalid request.', requestId });
      return;
    }
    const fullName = clean(body.fullName, 100);
    const mobile = clean(body.mobile, 20);
    const email = clean(body.email, 254).toLowerCase();
    const province = clean(body.province, 32);
    const district = clean(body.district, 64);
    const municipality = clean(body.municipality, 100);
    if (fullName.length < 2 || !/^\+?[0-9][0-9 -]{7,18}$/.test(mobile) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !PROVINCES.has(province) || district.length < 2 || municipality.length < 2) {
      sendJson(res, 400, { ok: false, error: 'Please complete your name, mobile, email, province, district and municipality.', requestId });
      return;
    }
    const now = new Date();
    await ref.set({
      uid: auth.identity.uid, fullName, mobile, email, province, district, municipality,
      profileComplete: true, updatedAt: now.toISOString(), createdAt: (await ref.get()).exists
        ? ((await ref.get()).data()?.createdAt || now.toISOString()) : now.toISOString(),
    }, { merge: true });
    sendJson(res, 200, { ok: true, profile: { fullName, mobile, email, province, district, municipality, profileComplete: true }, requestId });
  } catch (error) {
    const diag = classifyFirestoreError(error);
    sendJson(res, 500, { ok: false, error: 'Unable to save student details.', code: diag.errorCategory, requestId });
  }
}
