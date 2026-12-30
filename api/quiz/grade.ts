import type { IncomingMessage } from 'node:http';
import {
  verifyAuthenticatedUserRequest,
  verifyOptionalAppCheck,
} from '../_lib/auth.js';
import { classifyFirestoreError, getAdminFirestore } from '../_lib/firebaseAdmin.js';
import {
  BodyParseError,
  extractClientIp,
  getCorrelationId,
  handleCorsAndMethod,
  logServerEvent,
  parseJsonBody,
  sendJson,
  type ApiRequestLike,
  type VercelNodeResponse,
} from '../_lib/http.js';
import {
  gradeMcqSubmissions,
  parseGradeSubmissions,
  type ServerMcqAnswerRecord,
} from '../_lib/mcqGrading.js';
import {
  buildRateLimitKey,
  createFirestoreRateLimitStore,
  QUIZ_GRADE_RATE_LIMIT_POLICIES,
} from '../_lib/rateLimit.js';

const ALLOWED_METHODS = ['POST', 'OPTIONS'];

export default async function handler(
  req: ApiRequestLike & Partial<IncomingMessage>,
  res: VercelNodeResponse
): Promise<void> {
  const requestId = getCorrelationId(req);
  if (!handleCorsAndMethod(req, res, ALLOWED_METHODS, requestId)) {
    return;
  }

  const authResult = await verifyAuthenticatedUserRequest(req);
  if (!authResult.ok || !authResult.identity) {
    sendJson(res, authResult.statusCode || 401, {
      ok: false,
      error: authResult.error || 'Authentication required.',
      requestId,
    });
    return;
  }

  const db = getAdminFirestore();
  if (!db) {
    sendJson(res, 503, {
      ok: false,
      error: 'Quiz grading service is temporarily unavailable.',
      code: 'SERVER_CONFIG_UNAVAILABLE',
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

  const nowMs = Date.now();
  const ip = extractClientIp(req);
  const limiter = createFirestoreRateLimitStore(db);

  try {
    const [minuteLimit, hourlyLimit, uidMinuteLimit, uidHourlyLimit] = await Promise.all([
      limiter.consume(
        buildRateLimitKey(QUIZ_GRADE_RATE_LIMIT_POLICIES.ipMinute.scope, ip),
        QUIZ_GRADE_RATE_LIMIT_POLICIES.ipMinute,
        nowMs
      ),
      limiter.consume(
        buildRateLimitKey(QUIZ_GRADE_RATE_LIMIT_POLICIES.ipHourly.scope, ip),
        QUIZ_GRADE_RATE_LIMIT_POLICIES.ipHourly,
        nowMs
      ),
      limiter.consume(
        buildRateLimitKey(QUIZ_GRADE_RATE_LIMIT_POLICIES.uidMinute.scope, authResult.identity.uid),
        QUIZ_GRADE_RATE_LIMIT_POLICIES.uidMinute,
        nowMs
      ),
      limiter.consume(
        buildRateLimitKey(QUIZ_GRADE_RATE_LIMIT_POLICIES.uidHourly.scope, authResult.identity.uid),
        QUIZ_GRADE_RATE_LIMIT_POLICIES.uidHourly,
        nowMs
      ),
    ]);

    if (
      !minuteLimit.allowed ||
      !hourlyLimit.allowed ||
      !uidMinuteLimit.allowed ||
      !uidHourlyLimit.allowed
    ) {
      const retryAfter = Math.max(
        minuteLimit.retryAfterSeconds,
        hourlyLimit.retryAfterSeconds,
        uidMinuteLimit.retryAfterSeconds,
        uidHourlyLimit.retryAfterSeconds
      );
      res.setHeader('Retry-After', String(retryAfter));
      sendJson(res, 429, {
        ok: false,
        error: 'Too many quiz grading requests. Please wait a moment and try again.',
        retryAfterSeconds: retryAfter,
        requestId,
      });
      return;
    }
  } catch (err) {
    const diag = classifyFirestoreError(err);
    logServerEvent('error', 'quiz_grade_ratelimit_failed', {
      requestId,
      errorCode: diag.errorCode,
      errorCategory: diag.errorCategory,
      databaseMode: diag.databaseMode,
    });
    sendJson(res, 503, {
      ok: false,
      error: 'Quiz grading service is temporarily busy. Please try again shortly.',
      requestId,
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await parseJsonBody(req, 16_384);
  } catch (err) {
    const status = err instanceof BodyParseError ? err.statusCode : 400;
    sendJson(res, status, {
      ok: false,
      error: err instanceof BodyParseError ? err.message : 'Invalid request payload.',
      requestId,
    });
    return;
  }

  const parsed = parseGradeSubmissions(body);
  if (!parsed.ok) {
    sendJson(res, 400, {
      ok: false,
      error: parsed.error || 'Invalid quiz submission.',
      requestId,
    });
    return;
  }

  try {
    const answerMap = new Map<string, ServerMcqAnswerRecord>();

    const answerRefs = parsed.submissions.map((s) =>
      db.collection('mcq_answers').doc(s.questionId)
    );
    const answerSnaps = await db.getAll(...answerRefs);

    const unmigratedIds: string[] = [];
    for (let i = 0; i < answerSnaps.length; i++) {
      const snap = answerSnaps[i];
      const qId = parsed.submissions[i].questionId;
      if (!snap.exists) {
        unmigratedIds.push(qId);
        continue;
      }
      const data = snap.data() as Record<string, unknown>;
      if (data.status && data.status !== 'published') {
        continue;
      }
      if (typeof data.correctIndex === 'number') {
        answerMap.set(qId, {
          id: qId,
          correctIndex: data.correctIndex,
          explanation: typeof data.explanation === 'string' ? data.explanation : '',
          referenceLabel: typeof data.referenceLabel === 'string' ? data.referenceLabel : '',
          status: data.status === 'draft' ? 'draft' : 'published',
        });
      }
    }

    // Backward-compatible server-only lookup in legacy mcqs during migration window
    if (unmigratedIds.length > 0) {
      const legacyRefs = unmigratedIds.map((id) => db.collection('mcqs').doc(id));
      const legacySnaps = await db.getAll(...legacyRefs);
      for (const snap of legacySnaps) {
        if (!snap.exists) continue;
        const data = snap.data() as Record<string, unknown>;
        if (data.status !== 'published') continue;
        if (typeof data.correctIndex === 'number') {
          answerMap.set(snap.id, {
            id: snap.id,
            correctIndex: data.correctIndex,
            explanation: typeof data.explanation === 'string' ? data.explanation : '',
            referenceLabel: typeof data.referenceLabel === 'string' ? data.referenceLabel : '',
            status: 'published',
          });
        }
      }
    }

    const graded = gradeMcqSubmissions(parsed.submissions, answerMap);
    if (!graded.ok || !graded.summary) {
      sendJson(res, 404, {
        ok: false,
        error: 'One or more submitted questions could not be found.',
        requestId,
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      ...graded.summary,
      requestId,
    });
  } catch (err) {
    const diag = classifyFirestoreError(err);
    logServerEvent('error', 'quiz_grade_failed', {
      requestId,
      errorCode: diag.errorCode,
      errorCategory: diag.errorCategory,
      databaseMode: diag.databaseMode,
    });
    sendJson(res, 500, {
      ok: false,
      error: 'Unable to grade quiz submission right now.',
      requestId,
    });
  }
}
