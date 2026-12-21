import crypto from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { VerifiedOwnerIdentity } from './auth.js';
import { sanitizePlainText } from './http.js';

export const ADMIN_AUDIT_LOGS_COLLECTION = 'admin_audit_logs';

export type AuditStatus = 'PASS' | 'WARNING' | 'FAILED';

export const ALLOWED_CLIENT_AUDIT_ACTIONS = new Set([
  'admin_sign_in_verified',
  'site_settings_updated',
  'database_backup_downloaded',
  'database_backup_failed',
  'backup_dry_run_passed',
  'backup_dry_run_failed',
  'live_cms_restore_completed',
  'live_cms_restore_failed',
  'mcq_record_updated',
  'mcq_record_deleted',
]);

export interface ServerAuditLogInput {
  action: string;
  target: string;
  status: AuditStatus;
  correlationId: string;
  identity: VerifiedOwnerIdentity;
  source: 'server' | 'client_reported';
  metadata?: Record<string, string | number | boolean>;
}

export interface SafeAuditLogRecord {
  id: string;
  action: string;
  target: string;
  status: AuditStatus;
  actorUid: string;
  actorEmail: string;
  signInProvider: string;
  hasSecondFactorClaim: boolean;
  source: 'server' | 'client_reported';
  correlationId: string;
  metadata: Record<string, string | number | boolean>;
  createdAtIso: string;
}

const VALID_STATUSES = new Set<AuditStatus>(['PASS', 'WARNING', 'FAILED']);

export function sanitizeAuditMetadata(
  raw: unknown
): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string | number | boolean> = {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 8);
  for (const [key, value] of entries) {
    const cleanKey = key.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40);
    if (!cleanKey) continue;
    // Never store potential secrets/tokens in audit metadata
    if (/token|secret|password|key|cookie|auth|credential/i.test(cleanKey)) {
      continue;
    }
    if (typeof value === 'boolean') {
      out[cleanKey] = value;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      out[cleanKey] = value;
    } else if (typeof value === 'string') {
      out[cleanKey] = sanitizePlainText(value, 120);
    }
  }
  return out;
}

export function validateClientAuditPayload(body: Record<string, unknown>): {
  ok: boolean;
  action?: string;
  target?: string;
  status?: AuditStatus;
  metadata?: Record<string, string | number | boolean>;
  error?: string;
} {
  const rawAction = typeof body.action === 'string' ? body.action.trim() : '';
  if (!ALLOWED_CLIENT_AUDIT_ACTIONS.has(rawAction)) {
    return { ok: false, error: 'Unsupported audit action.' };
  }
  const target = sanitizePlainText(body.target, 160);
  if (!target) {
    return { ok: false, error: 'Audit target is required.' };
  }
  const rawStatus = typeof body.status === 'string' ? body.status.toUpperCase() : 'PASS';
  if (!VALID_STATUSES.has(rawStatus as AuditStatus)) {
    return { ok: false, error: 'Invalid audit status.' };
  }

  return {
    ok: true,
    action: rawAction,
    target,
    status: rawStatus as AuditStatus,
    metadata: sanitizeAuditMetadata(body.metadata),
  };
}

export async function writeServerAuditLog(
  db: Firestore,
  input: ServerAuditLogInput
): Promise<SafeAuditLogRecord> {
  const id = `aud-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 12)}`;
  const nowIso = new Date().toISOString();
  const safeAction = sanitizePlainText(input.action, 80);
  const safeTarget = sanitizePlainText(input.target, 160);
  const safeMetadata = sanitizeAuditMetadata(input.metadata);

  await db.collection(ADMIN_AUDIT_LOGS_COLLECTION).doc(id).set({
    id,
    action: safeAction,
    target: safeTarget,
    status: input.status,
    actorUid: input.identity.uid,
    actorEmail: input.identity.email,
    signInProvider: sanitizePlainText(input.identity.signInProvider, 60),
    hasSecondFactorClaim: Boolean(input.identity.hasSecondFactorClaim),
    source: input.source,
    correlationId: sanitizePlainText(input.correlationId, 64),
    metadata: safeMetadata,
    createdAtIso: nowIso,
    createdAt: FieldValue.serverTimestamp(),
  });

  return {
    id,
    action: safeAction,
    target: safeTarget,
    status: input.status,
    actorUid: input.identity.uid,
    actorEmail: input.identity.email,
    signInProvider: input.identity.signInProvider,
    hasSecondFactorClaim: Boolean(input.identity.hasSecondFactorClaim),
    source: input.source,
    correlationId: input.correlationId,
    metadata: safeMetadata,
    createdAtIso: nowIso,
  };
}
