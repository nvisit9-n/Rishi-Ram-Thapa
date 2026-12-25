const CONTACT_RATE_STORAGE_KEY = 'rishi_contact_submissions_v1';
const COOLDOWN_MS = 45_000;
const HOURLY_WINDOW_MS = 3_600_000;
const MAX_PER_HOUR = 5;

/**
 * Strips non-printable ASCII control characters while preserving tabs and newlines.
 */
export function sanitizePlainText(raw: string, maxLength: number): string {
  return (raw || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function checkContactThrottle(
  now = Date.now(),
  timestamps?: number[]
): { allowed: boolean; waitSeconds: number; reason?: string } {
  let recent: number[] = Array.isArray(timestamps) ? timestamps : [];
  if (!timestamps && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(CONTACT_RATE_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      recent = Array.isArray(parsed)
        ? parsed.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
        : [];
    } catch {
      recent = [];
    }
  }

  const withinHour = recent.filter((ts) => now - ts < HOURLY_WINDOW_MS && ts <= now);
  if (withinHour.length > 0) {
    const last = Math.max(...withinHour);
    const elapsed = now - last;
    if (elapsed < COOLDOWN_MS) {
      const waitSeconds = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
      return {
        allowed: false,
        waitSeconds,
        reason: `Please wait ${waitSeconds} seconds before sending another message.`,
      };
    }
  }

  if (withinHour.length >= MAX_PER_HOUR) {
    return {
      allowed: false,
      waitSeconds: 300,
      reason: 'Hourly inquiry limit reached. Please wait a bit before sending another message.',
    };
  }

  return { allowed: true, waitSeconds: 0 };
}

export function recordContactSubmission(now = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(CONTACT_RATE_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const withinHour = Array.isArray(parsed)
      ? parsed.filter(
          (n): n is number =>
            typeof n === 'number' && Number.isFinite(n) && now - n < HOURLY_WINDOW_MS && n <= now
        )
      : [];
    withinHour.push(now);
    window.localStorage.setItem(CONTACT_RATE_STORAGE_KEY, JSON.stringify(withinHour.slice(-10)));
  } catch {
    // Ignore storage write errors in restricted browsing modes
  }
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  target: string;
  status: 'PASS' | 'WARNING' | 'FAILED';
  timestamp: string;
}

const ADMIN_AUDIT_STORAGE_KEY = 'rishi_admin_session_audit_v1';

function createClientEventId(prefix: string): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Date.now().toString(36);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Browser-local convenience activity log ONLY (non-authoritative).
 * Authoritative security audit entries are written via POST /api/admin/audit.
 */
export function appendAdminAuditEntry(
  action: string,
  target: string,
  status: AdminAuditEntry['status'] = 'PASS'
): AdminAuditEntry[] {
  const entry: AdminAuditEntry = {
    id: createClientEventId('aud'),
    action: sanitizePlainText(action, 80),
    target: sanitizePlainText(target, 120),
    status,
    timestamp: new Date().toISOString(),
  };

  if (typeof window === 'undefined') return [entry];
  try {
    const current = getAdminAuditEntries();
    const next = [entry, ...current].slice(0, 40);
    window.localStorage.setItem(ADMIN_AUDIT_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [entry];
  }
}

export function getAdminAuditEntries(): AdminAuditEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ADMIN_AUDIT_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as AdminAuditEntry[]) : [];
  } catch {
    return [];
  }
}

/**
 * Non-semantic field name for spam trap so browsers and password managers
 * do not treat it as a user profile or website URL field.
 */
export const CONTACT_HONEYPOT_FIELD_NAME = 'contact_aux_x9k2';

export function isHoneypotTriggered(value: string): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

export class ContactValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContactValidationError';
  }
}

/**
 * Maps raw Firestore / JSON-serialized `handleFirestoreError` exceptions into
 * safe, visitor-friendly feedback without leaking internal paths or auth metadata.
 */
export function getSafeContactErrorMessage(error: unknown): string {
  if (error instanceof ContactValidationError) {
    return error.message;
  }

  const rawCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  let rawMessage = error instanceof Error ? error.message : String(error || '');

  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown };
      if (typeof parsed?.error === 'string') {
        rawMessage = parsed.error;
      }
    } catch {
      // Fall through to generic handling so malformed JSON is never surfaced
      return 'Unable to send your message right now. Please try again shortly.';
    }
  }

  const lower = `${rawCode} ${rawMessage}`.toLowerCase();

  if (
    rawCode === 'permission-denied' ||
    rawCode === 'unauthenticated' ||
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('appcheck') ||
    lower.includes('app check')
  ) {
    return 'The contact form is temporarily unable to accept new submissions. Please try again later.';
  }

  if (
    rawCode === 'unavailable' ||
    rawCode === 'deadline-exceeded' ||
    lower.includes('unavailable') ||
    lower.includes('deadline-exceeded') ||
    lower.includes('client is offline') ||
    lower.includes('could not reach cloud firestore backend') ||
    lower.includes('network') ||
    lower.includes('failed to fetch')
  ) {
    return 'Unable to reach the server right now. Please check your internet connection and try again.';
  }

  if (rawCode === 'resource-exhausted' || lower.includes('quota exceeded')) {
    return 'The contact service is temporarily busy. Please try again in a few minutes.';
  }

  return 'Unable to send your message right now. Please try again shortly.';
}
