import type { IncomingMessage } from 'node:http';
import {
  ADMIN_AUDIT_LOGS_COLLECTION,
  validateClientAuditPayload,
  writeServerAuditLog,
  type SafeAuditLogRecord,
} from '../_lib/auditLog.js';
import { verifyOptionalAppCheck, verifyOwnerRequest } from '../_lib/auth.js';
import { classifyFirestoreError, getAdminFirestore } from '../_lib/firebaseAdmin.js';
import {
  BodyParseError,
  getCorrelationId,
  getQueryParam,
  handleCorsAndMethod,
  logServerEvent,
  parseJsonBody,
  sendJson,
  type ApiRequestLike,
  type VercelNodeResponse,
} from '../_lib/http.js';
import {
  ADMIN_AUDIT_RATE_LIMIT_POLICY,
  buildRateLimitKey,
  createFirestoreRateLimitStore,
} from '../_lib/rateLimit.js';

const ALLOWED_METHODS = ['GET', 'POST', 'OPTIONS'];

export default async function handler(
  req: ApiRequestLike & Partial<IncomingMessage>,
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
      error: 'Audit log storage is not configured.',
      code: 'SERVER_CONFIG_UNAVAILABLE',
      requestId,
    });
    return;
  }

  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const rawLimit = Number(getQueryParam(req, 'limit') || '25');
    const limit = Number.isFinite(rawLimit)
      ? Math.min(100, Math.max(1, Math.floor(rawLimit)))
      : 25;

    try {
      const snap = await db
        .collection(ADMIN_AUDIT_LOGS_COLLECTION)
        .orderBy('createdAtIso', 'desc')
        .limit(limit)
        .get();

      const entries: SafeAuditLogRecord[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: typeof raw.id === 'string' ? raw.id : d.id,
          action: typeof raw.action === 'string' ? raw.action : '',
          target: typeof raw.target === 'string' ? raw.target : '',
          status:
            raw.status === 'WARNING' || raw.status === 'FAILED' ? raw.status : 'PASS',
          actorUid: typeof raw.actorUid === 'string' ? raw.actorUid : '',
          actorEmail: typeof raw.actorEmail === 'string' ? raw.actorEmail : '',
          signInProvider:
            typeof raw.signInProvider === 'string' ? raw.signInProvider : 'unknown',
          hasSecondFactorClaim: Boolean(raw.hasSecondFactorClaim),
          source: raw.source === 'server' ? 'server' : 'client_reported',
          correlationId:
            typeof raw.correlationId === 'string' ? raw.correlationId : '',
          metadata:
            raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata)
              ? (raw.metadata as Record<string, string | number | boolean>)
              : {},
          createdAtIso: typeof raw.createdAtIso === 'string' ? raw.createdAtIso : '',
        };
      });

      sendJson(res, 200, {
        ok: true,
        entries,
        total: entries.length,
        requestId,
      });
      return;
    } catch (err) {
      const diag = classifyFirestoreError(err);
      logServerEvent('error', 'admin_audit_read_failed', {
        requestId,
        errorCode: diag.errorCode,
        errorCategory: diag.errorCategory,
        databaseMode: diag.databaseMode,
      });
      sendJson(res, 500, {
        ok: false,
        error: 'Unable to load server audit logs.',
        requestId,
      });
      return;
    }
  }

  // POST: append-only verified audit event
  try {
    const limiter = createFirestoreRateLimitStore(db);
    const rate = await limiter.consume(
      buildRateLimitKey(ADMIN_AUDIT_RATE_LIMIT_POLICY.scope, authResult.identity.uid),
      ADMIN_AUDIT_RATE_LIMIT_POLICY,
      Date.now()
    );
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      sendJson(res, 429, {
        ok: false,
        error: 'Audit write rate limit exceeded.',
        requestId,
      });
      return;
    }

    const body = await parseJsonBody(req, 8_192);
    const validated = validateClientAuditPayload(body);
    if (!validated.ok || !validated.action || !validated.target || !validated.status) {
      sendJson(res, 400, {
        ok: false,
        error: validated.error || 'Invalid audit payload.',
        requestId,
      });
      return;
    }

    const entry = await writeServerAuditLog(db, {
      action: validated.action,
      target: validated.target,
      status: validated.status,
      correlationId: requestId,
      identity: authResult.identity,
      source: 'client_reported',
      metadata: validated.metadata,
    });

    sendJson(res, 201, {
      ok: true,
      entry,
      requestId,
    });
  } catch (err) {
    if (err instanceof BodyParseError) {
      sendJson(res, err.statusCode, {
        ok: false,
        error: err.message,
        requestId,
      });
      return;
    }
    const diag = classifyFirestoreError(err);
    logServerEvent('error', 'admin_audit_write_failed', {
      requestId,
      errorCode: diag.errorCode,
      errorCategory: diag.errorCategory,
      databaseMode: diag.databaseMode,
    });
    sendJson(res, 500, {
      ok: false,
      error: 'Unable to record audit event.',
      requestId,
    });
  }
}
