import type { IncomingMessage } from 'node:http';
import { verifyAuthenticatedUserRequest, verifyOptionalAppCheck } from '../_lib/auth.js';
import { classifyFirestoreError, getAdminFirestore } from '../_lib/firebaseAdmin.js';
import { getCorrelationId, handleCorsAndMethod, sendJson, type ApiRequestLike, type VercelNodeResponse } from '../_lib/http.js';
export default async function handler(req: ApiRequestLike & Partial<IncomingMessage>, res: VercelNodeResponse): Promise<void> {
  const requestId = getCorrelationId(req);
  if (!handleCorsAndMethod(req, res, ['GET', 'OPTIONS'], requestId)) return;
  const auth = await verifyAuthenticatedUserRequest(req);
  if (!auth.ok || !auth.identity) { sendJson(res, auth.statusCode || 401, { ok: false, error: auth.error || 'Authentication required.', requestId }); return; }
  const appCheck = await verifyOptionalAppCheck(req);
  if (!appCheck.ok) { sendJson(res, 403, { ok: false, error: appCheck.error || 'Request verification failed.', requestId }); return; }
  const db = getAdminFirestore();
  if (!db) { sendJson(res, 503, { ok: false, error: 'Results are temporarily unavailable.', requestId }); return; }
  try {
    const snap = await db.collection('quiz_attempts').orderBy('submittedAt', 'desc').limit(200).get();
    const results = snap.docs.filter((doc) => doc.data().uid === auth.identity!.uid && doc.data().complete === true && doc.data().publicationStatus === 'published').slice(0, 100).map((doc) => { const raw = doc.data(); return { id: doc.id, dayKey: raw.dayKey, submittedAt: raw.submittedAt, score: raw.score, total: raw.total, accuracyPct: raw.accuracyPct, publishedAt: raw.publishedAt || null }; });
    sendJson(res, 200, { ok: true, results, requestId });
  } catch (error) { const diag = classifyFirestoreError(error); sendJson(res, 500, { ok: false, error: 'Unable to load published results.', code: diag.errorCategory, requestId }); }
}