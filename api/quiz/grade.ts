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

  // A completed student profile is mandatory before any answer key is read.
  try {
    const studentSnap = await db.collection('quiz_students').doc(authResult.identity.uid).get();
    const student = studentSnap.data() as Record<string, unknown> | undefined;
    if (!studentSnap.exists || student?.profileComplete !== true) {
      sendJson(res, 403, {
        ok: false,
        error: 'Please complete your student details before attempting MCQs.',
        code: 'STUDENT_PROFILE_REQUIRED',
        requestId,
      });
      return;
    }
  } catch (err) {
    const diag = classifyFirestoreError(err);
    logServerEvent('error', 'quiz_student_profile_check_failed', {
      requestId, errorCode: diag.errorCode, errorCategory: diag.errorCategory,
      databaseMode: diag.databaseMode,
    });
    sendJson(res, 503, { ok: false, error: 'Unable to verify student registration.', requestId });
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

  const attemptId = typeof body.attemptId === 'string' && /^[a-f0-9-]{36}$/i.test(body.attemptId)
    ? body.attemptId
    : '';
  const attemptTotal = typeof body.attemptTotal === 'number' && Number.isInteger(body.attemptTotal)
    ? Math.min(100, Math.max(1, body.attemptTotal))
    : 0;
  if (!attemptId || !attemptTotal) {
    sendJson(res, 400, { ok: false, error: 'A valid quiz session is required.', requestId });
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

    // Accumulate per-question grading into one immutable daily quiz attempt.
    const submittedAt = new Date();
    const dayKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(submittedAt);
    const attemptRef = db.collection('quiz_attempts').doc(`${authResult.identity.uid}_${attemptId}`);
    const currentResults = graded.summary.results.map((item) => ({
      questionId: item.questionId,
      selectedIndex: item.selectedIndex,
      correct: item.correct,
    }));
    const attemptSummary = await db.runTransaction(async (transaction) => {
      const existingSnap = await transaction.get(attemptRef);
      const existing = existingSnap.exists ? (existingSnap.data() as Record<string, unknown>) : {};
      const existingResults = existing.resultsByQuestion && typeof existing.resultsByQuestion === 'object'
        ? existing.resultsByQuestion as Record<string, { correct?: boolean; questionId?: string; selectedIndex?: number }>
        : {};
      const nextResults = { ...existingResults };
      for (const item of currentResults) nextResults[item.questionId] = item;
      const entries = Object.values(nextResults);
      const score = entries.filter((item) => item.correct === true).length;
      const total = entries.length;
      const complete = total >= attemptTotal;
      const record = {
        uid: authResult.identity!.uid,
        dayKey: existing.dayKey || dayKey,
        submittedAt: existing.submittedAt || submittedAt.toISOString(),
        updatedAt: submittedAt.toISOString(),
        resultsByQuestion: nextResults,
        score,
        total,
        expectedTotal: attemptTotal,
        accuracyPct: total ? Math.round((score / total) * 100) : 0,
        complete,
        publicationStatus: complete ? (existing.publicationStatus || 'unpublished') : 'unpublished',
        publishedAt: complete ? (existing.publishedAt || null) : null,
      };
      transaction.set(attemptRef, record, { merge: true });
      return { score, total, accuracyPct: record.accuracyPct, complete };
    });

    sendJson(res, 200, {
      ok: true,
      ...graded.summary,
      attempt: attemptSummary,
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
