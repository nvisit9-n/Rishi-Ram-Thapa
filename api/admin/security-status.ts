import { verifyOptionalAppCheck, verifyOwnerRequest } from '../_lib/auth.js';
import {
  classifyFirestoreError,
  getAdminFirestore,
  getServerFirebaseConfigStatus,
} from '../_lib/firebaseAdmin.js';
import {
  getCorrelationId,
  handleCorsAndMethod,
  logServerEvent,
  sendJson,
  type ApiRequestLike,
  type VercelNodeResponse,
} from '../_lib/http.js';

const ALLOWED_METHODS = ['GET', 'OPTIONS'];

export default async function handler(
  req: ApiRequestLike,
  res: VercelNodeResponse
): Promise<void> {
  const requestId = getCorrelationId(req);
  if (!handleCorsAndMethod(req, res, ALLOWED_METHODS, requestId)) {
    return;
  }

  const configStatus = getServerFirebaseConfigStatus();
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
      configStatus,
      requestId,
    });
    return;
  }

  try {
    const [publicCountSnap, answerCountSnap, legacyCountSnap, auditCountSnap] =
      await Promise.all([
        db.collection('mcq_public').count().get(),
        db.collection('mcq_answers').count().get(),
        db.collection('mcqs').count().get(),
        db.collection('admin_audit_logs').count().get(),
      ]);

    sendJson(res, 200, {
      ok: true,
      serverConfigured: configStatus.configured,
      credentialSource: configStatus.credentialSource,
      credentialIssue: configStatus.credentialIssue,
      projectMismatch: configStatus.projectMismatch,
      databaseId: configStatus.databaseId,
      databaseIdValid: configStatus.databaseIdValid,
      databaseMode: configStatus.databaseMode,
      appCheckVerified: appCheck.verified,
      ownerUidConfigured: configStatus.ownerUidConfigured,
      ownerEmailConfigured: configStatus.ownerEmailConfigured,
      appCheckEnforceApi: configStatus.appCheckEnforceApi,
      rateLimitSecretConfigured: configStatus.rateLimitSecretConfigured,
      verifiedSecondFactorClaim: authResult.identity.hasSecondFactorClaim,
      collections: {
        mcqPublicCount: publicCountSnap.data().count,
        mcqAnswersCount: answerCountSnap.data().count,
        legacyMcqsCount: legacyCountSnap.data().count,
        serverAuditLogsCount: auditCountSnap.data().count,
      },
      requestId,
    });
  } catch (err) {
    const diag = classifyFirestoreError(err);
    logServerEvent('error', 'admin_security_status_failed', {
      requestId,
      errorCode: diag.errorCode,
      errorCategory: diag.errorCategory,
      databaseMode: diag.databaseMode,
    });
    sendJson(res, 500, {
      ok: false,
      error: 'Unable to retrieve server security posture.',
      requestId,
    });
  }
}
