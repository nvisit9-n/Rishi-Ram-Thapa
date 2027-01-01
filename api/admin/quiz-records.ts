import type { IncomingMessage } from 'node:http';
import { verifyOptionalAppCheck, verifyOwnerRequest } from '../_lib/auth.js';
import { classifyFirestoreError, getAdminFirestore } from '../_lib/firebaseAdmin.js';
import { writeServerAuditLog } from '../_lib/auditLog.js';
import {
  BodyParseError, getCorrelationId, getQueryParam, handleCorsAndMethod, parseJsonBody, sendJson,
  type ApiRequestLike, type VercelNodeResponse,
} from '../_lib/http.js';

const METHODS = ['GET', 'POST', 'OPTIONS'];
export default async function handler(req: ApiRequestLike & Partial<IncomingMessage>, res: VercelNodeResponse): Promise<void> {
  const requestId = getCorrelationId(req);
  if (!handleCorsAndMethod(req, res, METHODS, requestId)) return;
  const owner = await verifyOwnerRequest(req, { checkRevoked: true });
  if (!owner.ok || !owner.identity) { sendJson(res, owner.statusCode || 401, { ok: false, error: owner.error || 'Owner authentication required.', requestId }); return; }
  const appCheck = await verifyOptionalAppCheck(req);
  if (!appCheck.ok) { sendJson(res, 403, { ok: false, error: appCheck.error || 'Request verification failed.', requestId }); return; }
  const db = getAdminFirestore();
  if (!db) { sendJson(res, 503, { ok: false, error: 'Quiz records are unavailable.', requestId }); return; }
  try {
    if ((req.method || 'GET').toUpperCase() === 'GET') {
      const dayKey = getQueryParam(req, 'date');
      const studentSnap = await db.collection('quiz_students').orderBy('updatedAt', 'desc').limit(200).get();
      const registrations = studentSnap.docs.map((doc) => {
        const raw = doc.data();
        const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : '';
        const registrationDay = updatedAt ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(updatedAt)) : '';
        return { uid: doc.id, fullName: raw.fullName || '', mobile: raw.mobile || '', email: raw.email || '', province: raw.province || '', district: raw.district || '', municipality: raw.municipality || '', registeredAt: raw.createdAt || updatedAt, dayKey: registrationDay };
      }).filter((student) => !(dayKey.length === 10 && dayKey[4] === '-' && dayKey[7] === '-') || student.dayKey === dayKey);
      const query = db.collection('quiz_attempts').orderBy('submittedAt', 'desc').limit(200);
      const snap = await query.get();
      const records = await Promise.all(snap.docs.map(async (doc) => {
        const raw = doc.data();
        if (raw.complete !== true) return null;
        const studentSnap = await db.collection('quiz_students').doc(String(raw.uid || '')).get();
        const student = studentSnap.data() || {};
        return { id: doc.id, dayKey: raw.dayKey, submittedAt: raw.submittedAt, score: raw.score, total: raw.total, accuracyPct: raw.accuracyPct, publicationStatus: raw.publicationStatus || 'unpublished', publishedAt: raw.publishedAt || null, student: { fullName: student.fullName || 'Unknown', mobile: student.mobile || '', email: student.email || '', province: student.province || '', district: student.district || '', municipality: student.municipality || '' } };
      })).then((items) => items.filter((item) => Boolean(item) && (!(dayKey.length === 10 && dayKey[4] === '-' && dayKey[7] === '-') || (item as { dayKey?: string }).dayKey === dayKey)));
      sendJson(res, 200, { ok: true, records, registrations, requestId }); return;
    }
    let body: Record<string, unknown>;
    try { body = await parseJsonBody(req, 4096); }
    catch (error) { const status = error instanceof BodyParseError ? error.statusCode : 400; sendJson(res, status, { ok: false, error: error instanceof Error ? error.message : 'Invalid payload.', requestId }); return; }
    const recordId = typeof body.recordId === 'string' ? body.recordId.trim() : '';
    const publish = body.publish === true;
    if (!/^[A-Za-z0-9_-]{10,160}$/.test(recordId)) { sendJson(res, 400, { ok: false, error: 'A valid record ID is required.', requestId }); return; }
    const ref = db.collection('quiz_attempts').doc(recordId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.complete !== true) { sendJson(res, 404, { ok: false, error: 'Completed quiz record not found.', requestId }); return; }
    const publicationTime = new Date().toISOString();
    await ref.update({ publicationStatus: publish ? 'published' : 'unpublished', publishedAt: publish ? publicationTime : null, publishedBy: owner.identity.uid, publicationUpdatedAt: publicationTime });
    await writeServerAuditLog(db, { action: publish ? 'quiz_result_published' : 'quiz_result_unpublished', target: recordId, status: 'PASS', correlationId: requestId, identity: owner.identity, source: 'server' });
    sendJson(res, 200, { ok: true, recordId, publicationStatus: publish ? 'published' : 'unpublished', requestId });
  } catch (error) {
    const diag = classifyFirestoreError(error);
    sendJson(res, 500, { ok: false, error: 'Unable to process quiz records.', code: diag.errorCategory, requestId });
  }
}