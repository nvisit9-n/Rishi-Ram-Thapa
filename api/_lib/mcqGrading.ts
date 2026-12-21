export type McqDifficultyServer = 'basic' | 'intermediate' | 'exam_level';

export interface PublicMcqProjection {
  id: string;
  topic: string;
  difficulty: McqDifficultyServer;
  question: string;
  options: [string, string, string, string];
  referenceLabel: string;
  status: 'published';
}

export interface ServerMcqAnswerRecord {
  id: string;
  correctIndex: number;
  explanation: string;
  referenceLabel: string;
  status?: 'draft' | 'published';
}

export interface QuizSubmissionItem {
  questionId: string;
  selectedIndex: number;
}

export interface QuizGradedItem {
  questionId: string;
  selectedIndex: number;
  correct: boolean;
  correctIndex: number;
  explanation: string;
  referenceLabel: string;
}

export interface QuizGradeSummary {
  results: QuizGradedItem[];
  score: number;
  total: number;
  accuracyPct: number;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_DIFFICULTIES = new Set<string>(['basic', 'intermediate', 'exam_level']);

export function isValidMcqDocId(value: unknown): value is string {
  return typeof value === 'string' && VALID_ID_RE.test(value);
}

/**
 * Defensively projects a raw Firestore document onto the public MCQ shape,
 * guaranteeing that answer keys (`correctIndex`) and `explanation` are never emitted.
 */
export function toPublicMcqProjection(raw: Record<string, unknown>, fallbackId: string): PublicMcqProjection | null {
  const id = typeof raw.id === 'string' && VALID_ID_RE.test(raw.id) ? raw.id : fallbackId;
  if (!isValidMcqDocId(id)) return null;
  if (raw.status !== 'published') return null;

  const topic = typeof raw.topic === 'string' ? raw.topic.trim().slice(0, 100) : '';
  const difficulty = typeof raw.difficulty === 'string' && VALID_DIFFICULTIES.has(raw.difficulty)
    ? (raw.difficulty as McqDifficultyServer)
    : 'basic';
  const question = typeof raw.question === 'string' ? raw.question.trim().slice(0, 1000) : '';
  const referenceLabel = typeof raw.referenceLabel === 'string' ? raw.referenceLabel.trim().slice(0, 200) : '';

  if (!topic || question.length < 5) return null;
  if (!Array.isArray(raw.options) || raw.options.length !== 4) return null;
  const cleanOptions = raw.options.map((opt) =>
    typeof opt === 'string' ? opt.trim().slice(0, 300) : ''
  );
  if (cleanOptions.some((opt) => opt.length === 0)) return null;

  return {
    id,
    topic,
    difficulty,
    question,
    options: [cleanOptions[0], cleanOptions[1], cleanOptions[2], cleanOptions[3]],
    referenceLabel,
    status: 'published',
  };
}

export function parseGradeSubmissions(body: Record<string, unknown>): {
  ok: boolean;
  submissions: QuizSubmissionItem[];
  error?: string;
} {
  // Support either { questionId, selectedIndex } or { answers: [{ questionId, selectedIndex }] }
  const rawList: unknown[] = Array.isArray(body.answers)
    ? body.answers
    : body.questionId !== undefined
      ? [{ questionId: body.questionId, selectedIndex: body.selectedIndex }]
      : [];

  if (rawList.length === 0) {
    return { ok: false, submissions: [], error: 'Provide at least one answer submission.' };
  }
  if (rawList.length > 50) {
    return { ok: false, submissions: [], error: 'Maximum 50 answers can be graded per request.' };
  }

  const seen = new Set<string>();
  const submissions: QuizSubmissionItem[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const entry = rawList[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, submissions: [], error: `Invalid answer entry at index ${i}.` };
    }
    const obj = entry as Record<string, unknown>;
    if (!isValidMcqDocId(obj.questionId)) {
      return { ok: false, submissions: [], error: `Invalid questionId at index ${i}.` };
    }
    if (seen.has(obj.questionId)) {
      return { ok: false, submissions: [], error: 'Duplicate questionId in submission.' };
    }
    if (
      typeof obj.selectedIndex !== 'number' ||
      !Number.isInteger(obj.selectedIndex) ||
      obj.selectedIndex < 0 ||
      obj.selectedIndex > 3
    ) {
      return { ok: false, submissions: [], error: `Invalid selectedIndex at index ${i}.` };
    }
    seen.add(obj.questionId);
    submissions.push({
      questionId: obj.questionId,
      selectedIndex: obj.selectedIndex,
    });
  }

  return { ok: true, submissions };
}

export function gradeMcqSubmissions(
  submissions: QuizSubmissionItem[],
  answerMap: Map<string, ServerMcqAnswerRecord>
): { ok: boolean; summary?: QuizGradeSummary; missingIds?: string[] } {
  const missingIds: string[] = [];
  const results: QuizGradedItem[] = [];
  let score = 0;

  for (const sub of submissions) {
    const answer = answerMap.get(sub.questionId);
    if (!answer) {
      missingIds.push(sub.questionId);
      continue;
    }
    if (
      typeof answer.correctIndex !== 'number' ||
      !Number.isInteger(answer.correctIndex) ||
      answer.correctIndex < 0 ||
      answer.correctIndex > 3
    ) {
      missingIds.push(sub.questionId);
      continue;
    }
    const correct = sub.selectedIndex === answer.correctIndex;
    if (correct) score++;
    results.push({
      questionId: sub.questionId,
      selectedIndex: sub.selectedIndex,
      correct,
      correctIndex: answer.correctIndex,
      explanation: answer.explanation.slice(0, 2000),
      referenceLabel: answer.referenceLabel.slice(0, 200),
    });
  }

  if (missingIds.length > 0) {
    return { ok: false, missingIds };
  }

  const total = results.length;
  const accuracyPct = total > 0 ? Math.round((score / total) * 100) : 0;
  return {
    ok: true,
    summary: {
      results,
      score,
      total,
      accuracyPct,
    },
  };
}
