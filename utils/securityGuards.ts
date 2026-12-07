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

export function appendAdminAuditEntry(
  action: string,
  target: string,
  status: AdminAuditEntry['status'] = 'PASS'
): AdminAuditEntry[] {
  const entry: AdminAuditEntry = {
    id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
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
