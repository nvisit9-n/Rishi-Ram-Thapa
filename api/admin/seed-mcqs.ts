import { FieldValue } from 'firebase-admin/firestore';
import { writeServerAuditLog } from '../_lib/auditLog.js';
import { verifyOptionalAppCheck, verifyOwnerRequest } from '../_lib/auth.js';
import { classifyFirestoreError, getAdminFirestore } from '../_lib/firebaseAdmin.js';
import {
  getCorrelationId,
  handleCorsAndMethod,
  logServerEvent,
  sendJson,
  type ApiRequestLike,
  type VercelNodeResponse,
} from '../_lib/http.js';
import {
  ADMIN_AUDIT_RATE_LIMIT_POLICY,
  buildRateLimitKey,
  createFirestoreRateLimitStore,
} from '../_lib/rateLimit.js';
import { DEFAULT_MCQS } from '../_lib/starterMcqs.js';

const ALLOWED_METHODS = ['POST', 'OPTIONS'];

/**
 * Owner-only endpoint that idempotently seeds starter MCQs strictly server-side
 * into `mcq_public`, `mcq_answers`, and legacy `mcqs` (preserving owner CMS editing),
 * keeping answer keys completely out of public client JS bundles.
 */
export default async function handler(
  req: ApiRequestLike,
  res: VercelNodeResponse
): Promise<void> {
  const requestId = getCorrelationId(req);
  if (!handleCorsAndMethod(req, res, ALLOWED_METHODS, requestId)) {
    return;
  }

  const authResult = await verifyOwnerRequest(req, { checkRevoked: true });
  if (!authResult.ok || !authResult.identity) {
    sendJson(res, authResult.statusCode || 401, {
      ok: false,
      error: authResult.error || 'Authentication required.',
      requestId,
    });
    return;
  }

  const appCheck = await verifyOptionalAppCheck(req);
  if (!appCheck.ok) {
    sendJson(res, 403, {
      ok: false,
      error: appCheck.error || 'Request verification failed.',
      requestId,
    });
    return;
  }

  const db = getAdminFirestore();
  if (!db) {
    sendJson(res, 503, {
      ok: false,
      error: 'Server Firebase Admin SDK is not configured.',
      code: 'SERVER_CONFIG_UNAVAILABLE',
      requestId,
    });
    return;
  }

  try {
    const limiter = createFirestoreRateLimitStore(db);
    const rate = await limiter.consume(
      buildRateLimitKey('admin_seed_mcqs', authResult.identity.uid),
      { ...ADMIN_AUDIT_RATE_LIMIT_POLICY, scope: 'admin_seed_mcqs', maxRequests: 6 },
      Date.now()
    );
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      sendJson(res, 429, {
        ok: false,
        error: 'Please wait before triggering another starter MCQ sync.',
        requestId,
      });
      return;
    }

    const batch = db.batch();
    let seededCount = 0;

    for (const mcq of DEFAULT_MCQS) {
      const ownerUid = authResult.identity.uid;
      batch.set(
        db.collection('mcqs').doc(mcq.id),
        {
          ...mcq,
          ownerUid,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      batch.set(
        db.collection('mcq_public').doc(mcq.id),
        {
          id: mcq.id,
          ownerUid,
          topic: mcq.topic,
          difficulty: mcq.difficulty,
          question: mcq.question,
          options: mcq.options,
          referenceLabel: mcq.referenceLabel,
          status: mcq.status,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      batch.set(
        db.collection('mcq_answers').doc(mcq.id),
        {
          id: mcq.id,
          ownerUid,
          correctIndex: mcq.correctIndex,
          explanation: mcq.explanation,
          referenceLabel: mcq.referenceLabel,
          status: mcq.status,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      seededCount++;
    }

    await batch.commit();

    await writeServerAuditLog(db, {
      action: 'mcq_starter_seeded',
      target: 'mcq_public/mcq_answers/mcqs',
      status: 'PASS',
      correlationId: requestId,
      identity: authResult.identity,
      source: 'server',
      metadata: { seededCount },
    });

    sendJson(res, 200, {
      ok: true,
      seededCount,
      requestId,
    });
  } catch (err) {
    const diag = classifyFirestoreError(err);
    logServerEvent('error', 'admin_seed_mcqs_failed', {
      requestId,
      errorCode: diag.errorCode,
      errorCategory: diag.errorCategory,
      databaseMode: diag.databaseMode,
    });
    sendJson(res, 500, {
      ok: false,
      error: 'Unable to seed starter MCQ records right now.',
      requestId,
    });
  }
}
