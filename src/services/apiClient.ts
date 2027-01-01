import { auth, getActiveAppCheckToken } from '../firebase';
import type { PublicMcqQuestion } from '../data/knowledgeDefaults';

export interface ApiErrorResult {
  ok: false;
  status: number;
  error: string;
  code?: string;
  retryAfterSeconds?: number;
}

export interface ServerQuizGradeItem {
  questionId: string;
  selectedIndex: number;
  correct: boolean;
  correctIndex: number;
  explanation: string;
  referenceLabel: string;
}

export interface ServerQuizGradeResponse {
  ok: true;
  results: ServerQuizGradeItem[];
  score: number;
  total: number;
  accuracyPct: number;
  requestId?: string;
}

export interface ServerAuditLogEntry {
  id: string;
  action: string;
  target: string;
  status: 'PASS' | 'WARNING' | 'FAILED';
  actorUid: string;
  actorEmail: string;
  signInProvider: string;
  hasSecondFactorClaim: boolean;
  source: 'server' | 'client_reported';
  correlationId: string;
  metadata: Record<string, string | number | boolean>;
  createdAtIso: string;
}

export interface ServerSecurityStatusResponse {
  ok: true;
  serverConfigured: boolean;
  credentialSource: 'service_account_json' | 'service_account_env' | 'adc' | 'none';
  databaseId: string;
  ownerUidConfigured: boolean;
  ownerEmailConfigured: boolean;
  appCheckEnforceApi: boolean;
  rateLimitSecretConfigured: boolean;
  verifiedSecondFactorClaim: boolean;
  collections: {
    mcqPublicCount: number;
    mcqAnswersCount: number;
    legacyMcqsCount: number;
    serverAuditLogsCount: number;
  };
}

async function buildApiHeaders(options: {
  includeAuth?: boolean;
  /** Force-refresh Firebase ID tokens for owner-only endpoints before sending them. */
  forceRefreshAuth?: boolean;
  includeAppCheck?: boolean;
  hasJsonBody?: boolean;
}): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (options.hasJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.includeAuth && auth.currentUser) {
    const idToken = await auth.currentUser.getIdToken(options.forceRefreshAuth ?? false);
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
  }
  if (options.includeAppCheck) {
    const appCheckToken = await getActiveAppCheckToken();
    if (appCheckToken) {
      headers['X-Firebase-AppCheck'] = appCheckToken;
    }
  }
  return headers;
}

async function safeParseJson(res: Response): Promise<Record<string, unknown>> {
  try {
    const data = (await res.json()) as unknown;
    return data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function fetchPublicQuizQuestions(): Promise<
  | { ok: true; questions: PublicMcqQuestion[]; source: 'mcq_public' | 'legacy_mcqs' }
  | ApiErrorResult
> {
  try {
    const res = await fetch('/api/quiz/questions', {
      method: 'GET',
      headers: await buildApiHeaders({ includeAppCheck: true }),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true || !Array.isArray(data.questions)) {
      return {
        ok: false,
        status: res.status,
        error:
          typeof data.error === 'string'
            ? data.error
            : 'Quiz service is temporarily unavailable.',
        code: typeof data.code === 'string' ? data.code : undefined,
      };
    }
    return {
      ok: true,
      questions: data.questions as PublicMcqQuestion[],
      source: data.source === 'legacy_mcqs' ? 'legacy_mcqs' : 'mcq_public',
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Unable to reach the quiz service. Please check your connection.',
    };
  }
}

export async function gradeQuizAnswersOnServer(
  answers: { questionId: string; selectedIndex: number }[],
  attemptId: string,
  attemptTotal: number
): Promise<ServerQuizGradeResponse | ApiErrorResult> {
  try {
    const res = await fetch('/api/quiz/grade', {
      method: 'POST',
      headers: await buildApiHeaders({
        hasJsonBody: true,
        includeAuth: true,
        includeAppCheck: true,
      }),
      body: JSON.stringify({ answers, attemptId, attemptTotal }),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true || !Array.isArray(data.results)) {
      return {
        ok: false,
        status: res.status,
        error:
          typeof data.error === 'string'
            ? data.error
            : 'Unable to verify your answer right now.',
        code: typeof data.code === 'string' ? data.code : undefined,
        retryAfterSeconds:
          typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
      };
    }
    return {
      ok: true,
      results: data.results as ServerQuizGradeItem[],
      score: typeof data.score === 'number' ? data.score : 0,
      total: typeof data.total === 'number' ? data.total : answers.length,
      accuracyPct: typeof data.accuracyPct === 'number' ? data.accuracyPct : 0,
      requestId: typeof data.requestId === 'string' ? data.requestId : undefined,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Unable to reach the grading server right now. Please try again.',
    };
  }
}

export async function submitContactViaApi(input: {
  senderName: string;
  senderEmail: string;
  inquiryType: string;
  subject: string;
  message: string;
  honeypotValue?: string;
}): Promise<{ ok: true; id: string; requestId?: string } | ApiErrorResult> {
  try {
    const payload: Record<string, unknown> = {
      senderName: input.senderName,
      senderEmail: input.senderEmail,
      inquiryType: input.inquiryType,
      subject: input.subject,
      message: input.message,
      contact_aux_x9k2: input.honeypotValue || '',
    };
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: await buildApiHeaders({ hasJsonBody: true, includeAppCheck: true }),
      body: JSON.stringify(payload),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true) {
      return {
        ok: false,
        status: res.status,
        error:
          typeof data.error === 'string'
            ? data.error
            : 'Unable to send your message right now. Please try again shortly.',
        code: typeof data.code === 'string' ? data.code : undefined,
        retryAfterSeconds:
          typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
      };
    }
    return {
      ok: true,
      id: typeof data.id === 'string' ? data.id : '',
      requestId: typeof data.requestId === 'string' ? data.requestId : undefined,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Unable to reach the server right now. Please check your internet connection and try again.',
    };
  }
}

export async function postServerAuditEvent(
  action:
    | 'admin_sign_in_verified'
    | 'site_settings_updated'
    | 'database_backup_downloaded'
    | 'database_backup_failed'
    | 'backup_dry_run_passed'
    | 'backup_dry_run_failed'
    | 'live_cms_restore_completed'
    | 'live_cms_restore_failed'
    | 'mcq_record_updated'
    | 'mcq_record_deleted',
  target: string,
  status: 'PASS' | 'WARNING' | 'FAILED',
  metadata: Record<string, string | number | boolean> = {}
): Promise<boolean> {
  if (!auth.currentUser) return false;
  try {
    const res = await fetch('/api/admin/audit', {
      method: 'POST',
      headers: await buildApiHeaders({
        includeAuth: true,
        forceRefreshAuth: true,
        includeAppCheck: true,
        hasJsonBody: true,
      }),
      body: JSON.stringify({ action, target, status, metadata }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchServerAuditLogs(
  limit = 20
): Promise<{ ok: true; entries: ServerAuditLogEntry[] } | ApiErrorResult> {
  if (!auth.currentUser) {
    return { ok: false, status: 401, error: 'Owner authentication required.' };
  }
  try {
    const res = await fetch(`/api/admin/audit?limit=${encodeURIComponent(String(limit))}`, {
      method: 'GET',
      headers: await buildApiHeaders({ includeAuth: true, forceRefreshAuth: true, includeAppCheck: true }),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true || !Array.isArray(data.entries)) {
      return {
        ok: false,
        status: res.status,
        error:
          typeof data.error === 'string'
            ? data.error
            : 'Server audit log endpoint is unavailable.',
        code: typeof data.code === 'string' ? data.code : undefined,
      };
    }
    return {
      ok: true,
      entries: data.entries as ServerAuditLogEntry[],
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Unable to reach the server audit log endpoint.',
    };
  }
}

export async function fetchServerSecurityStatus(): Promise<
  ServerSecurityStatusResponse | ApiErrorResult
> {
  if (!auth.currentUser) {
    return { ok: false, status: 401, error: 'Owner authentication required.' };
  }
  try {
    const res = await fetch('/api/admin/security-status', {
      method: 'GET',
      headers: await buildApiHeaders({ includeAuth: true, forceRefreshAuth: true, includeAppCheck: true }),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true) {
      return {
        ok: false,
        status: res.status,
        error:
          typeof data.error === 'string'
            ? data.error
            : 'Server security posture endpoint is unavailable.',
        code: typeof data.code === 'string' ? data.code : undefined,
      };
    }
    return data as unknown as ServerSecurityStatusResponse;
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Unable to reach the server security status endpoint.',
    };
  }
}

export async function seedStarterMcqsOnServer(): Promise<
  { ok: true; seededCount: number } | ApiErrorResult
> {
  if (!auth.currentUser) {
    return { ok: false, status: 401, error: 'Owner authentication required.' };
  }
  try {
    const res = await fetch('/api/admin/seed-mcqs', {
      method: 'POST',
      headers: await buildApiHeaders({ includeAuth: true, forceRefreshAuth: true, includeAppCheck: true }),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true) {
      return {
        ok: false,
        status: res.status,
        error:
          typeof data.error === 'string'
            ? data.error
            : 'Unable to seed starter MCQs on the server.',
        code: typeof data.code === 'string' ? data.code : undefined,
      };
    }
    return {
      ok: true,
      seededCount: typeof data.seededCount === 'number' ? data.seededCount : 0,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Unable to reach the server MCQ seeding endpoint.',
    };
  }
}



export interface QuizStudentProfile {
  fullName: string;
  mobile: string;
  email: string;
  province: string;
  district: string;
  municipality: string;
  profileComplete: boolean;
}

export async function fetchQuizStudentProfile(): Promise<
  { ok: true; profile: QuizStudentProfile | null } | ApiErrorResult
> {
  try {
    const res = await fetch('/api/quiz/student', {
      method: 'GET',
      headers: await buildApiHeaders({ includeAuth: true, includeAppCheck: true }),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true) {
      return { ok: false, status: res.status, error: typeof data.error === 'string' ? data.error : 'Unable to load student profile.' };
    }
    return { ok: true, profile: data.profile as QuizStudentProfile | null };
  } catch {
    return { ok: false, status: 0, error: 'Unable to reach student registration service.' };
  }
}

export async function saveQuizStudentProfile(profile: Omit<QuizStudentProfile, 'profileComplete'>): Promise<
  { ok: true; profile: QuizStudentProfile } | ApiErrorResult
> {
  try {
    const res = await fetch('/api/quiz/student', {
      method: 'POST',
      headers: await buildApiHeaders({ includeAuth: true, includeAppCheck: true, hasJsonBody: true }),
      body: JSON.stringify(profile),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true || !data.profile) {
      return { ok: false, status: res.status, error: typeof data.error === 'string' ? data.error : 'Unable to save student details.' };
    }
    return { ok: true, profile: data.profile as QuizStudentProfile };
  } catch {
    return { ok: false, status: 0, error: 'Unable to reach student registration service.' };
  }
}


export interface AdminQuizStudentRecord { uid: string; fullName: string; mobile: string; email: string; province: string; district: string; municipality: string; registeredAt: string; dayKey: string; }

export interface AdminQuizRecord {
  id: string; dayKey: string; submittedAt: string; score: number; total: number;
  accuracyPct: number; publicationStatus: 'published' | 'unpublished';
  student: { fullName: string; mobile: string; email: string; province: string; district: string; municipality: string };
}

export async function fetchAdminQuizRecords(date = ''): Promise<{ ok: true; records: AdminQuizRecord[]; registrations: AdminQuizStudentRecord[] } | ApiErrorResult> {
  if (!auth.currentUser) return { ok: false, status: 401, error: 'Owner authentication required.' };
  try {
    const suffix = date ? `?date=${encodeURIComponent(date)}` : '';
    const res = await fetch(`/api/admin/quiz-records${suffix}`, {
      headers: await buildApiHeaders({ includeAuth: true, forceRefreshAuth: true, includeAppCheck: true }),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true || !Array.isArray(data.records)) return { ok: false, status: res.status, error: typeof data.error === 'string' ? data.error : 'Unable to load quiz records.' };
    return { ok: true, records: data.records as AdminQuizRecord[], registrations: Array.isArray(data.registrations) ? data.registrations as AdminQuizStudentRecord[] : [] };
  } catch { return { ok: false, status: 0, error: 'Unable to reach quiz records service.' }; }
}

export async function setQuizRecordPublished(recordId: string, publish: boolean): Promise<{ ok: true } | ApiErrorResult> {
  if (!auth.currentUser) return { ok: false, status: 401, error: 'Owner authentication required.' };
  try {
    const res = await fetch('/api/admin/quiz-records', {
      method: 'POST',
      headers: await buildApiHeaders({ includeAuth: true, forceRefreshAuth: true, includeAppCheck: true, hasJsonBody: true }),
      body: JSON.stringify({ recordId, publish }),
    });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true) return { ok: false, status: res.status, error: typeof data.error === 'string' ? data.error : 'Unable to update result publication.' };
    return { ok: true };
  } catch { return { ok: false, status: 0, error: 'Unable to reach quiz records service.' }; }
}


export interface PublishedQuizResult {
  id: string; dayKey: string; submittedAt: string; score: number; total: number;
  accuracyPct: number; publishedAt: string | null;
}

export async function fetchQuizPublishedResults(): Promise<{ ok: true; results: PublishedQuizResult[] } | ApiErrorResult> {
  try {
    const res = await fetch('/api/quiz/results', { headers: await buildApiHeaders({ includeAuth: true, includeAppCheck: true }) });
    const data = await safeParseJson(res);
    if (!res.ok || data.ok !== true || !Array.isArray(data.results)) return { ok: false, status: res.status, error: typeof data.error === 'string' ? data.error : 'Unable to load published results.' };
    return { ok: true, results: data.results as PublishedQuizResult[] };
  } catch { return { ok: false, status: 0, error: 'Unable to reach published results service.' }; }
}
