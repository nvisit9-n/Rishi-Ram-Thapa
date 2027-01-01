import { classifyFirestoreError, getAdminFirestore } from '../_lib/firebaseAdmin.js';
import {
  getCorrelationId,
  getQueryParam,
  handleCorsAndMethod,
  logServerEvent,
  sanitizePlainText,
  sendJson,
  type ApiRequestLike,
  type VercelNodeResponse,
} from '../_lib/http.js';
import { toPublicMcqProjection, type PublicMcqProjection } from '../_lib/mcqGrading.js';

const ALLOWED_METHODS = ['GET', 'OPTIONS'];

export default async function handler(
  req: ApiRequestLike,
  res: VercelNodeResponse
): Promise<void> {
  const requestId = getCorrelationId(req);
  if (!handleCorsAndMethod(req, res, ALLOWED_METHODS, requestId)) {
    return;
  }

  const db = getAdminFirestore();
  if (!db) {
    sendJson(res, 503, {
      ok: false,
      error: 'Quiz service is temporarily unavailable.',
      code: 'SERVER_CONFIG_UNAVAILABLE',
      requestId,
    });
    return;
  }

  const topicFilter = sanitizePlainText(getQueryParam(req, 'topic'), 100);
  const difficultyFilter = sanitizePlainText(getQueryParam(req, 'difficulty'), 32);

  try {
    // Prefer the split public collection (mcq_public); fall back server-side to
    // owner-only mcqs ONLY during pre-migration transition while stripping answer keys.
    let source: 'mcq_public' | 'legacy_mcqs' = 'mcq_public';
    let snap = await db
      .collection('mcq_public')
      .where('status', '==', 'published')
      .limit(250)
      .get();

    if (snap.empty) {
      source = 'legacy_mcqs';
      snap = await db
        .collection('mcqs')
        .where('status', '==', 'published')
        .limit(250)
        .get();
    }

    const questions: PublicMcqProjection[] = [];
    for (const docSnap of snap.docs) {
      const projected = toPublicMcqProjection(
        docSnap.data() as Record<string, unknown>,
        docSnap.id
      );
      if (!projected) continue;
      if (topicFilter && topicFilter !== 'All Topics' && projected.topic !== topicFilter) {
        continue;
      }
      if (
        difficultyFilter &&
        difficultyFilter !== 'all' &&
        projected.difficulty !== difficultyFilter
      ) {
        continue;
      }
      questions.push(projected);
    }

    sendJson(res, 200, {
      ok: true,
      source,
      questions,
      total: questions.length,
      requestId,
    });
  } catch (err) {
    const diag = classifyFirestoreError(err);
    logServerEvent('error', 'quiz_questions_fetch_failed', {
      requestId,
      errorCode: diag.errorCode,
      errorCategory: diag.errorCategory,
      databaseMode: diag.databaseMode,
    });
    sendJson(res, 500, {
      ok: false,
      error: 'Unable to load quiz questions right now.',
      requestId,
    });
  }
}
