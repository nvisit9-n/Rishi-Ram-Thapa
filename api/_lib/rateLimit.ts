import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { hashIdentifier } from './http.js';

export const RATE_LIMITS_COLLECTION = 'rate_limits';

export interface RateLimitPolicy {
  scope: string;
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitRecord {
  windowStartMs: number;
  count: number;
  expiresAtMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimitStoreAdapter {
  consume(key: string, policy: RateLimitPolicy, nowMs: number): Promise<RateLimitResult>;
}

export function buildRateLimitKey(scope: string, identifier: string): string {
  const digest = hashIdentifier(scope, identifier);
  const safeScope = scope.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  return `${safeScope}_${digest.slice(0, 48)}`;
}

/**
 * Pure window transition logic shared by the Firestore transaction store and unit tests.
 */
export function evaluateRateLimitWindow(
  existing: RateLimitRecord | null,
  policy: RateLimitPolicy,
  nowMs: number
): { result: RateLimitResult; nextRecord: RateLimitRecord } {
  if (!existing || nowMs - existing.windowStartMs >= policy.windowMs) {
    const nextRecord: RateLimitRecord = {
      windowStartMs: nowMs,
      count: 1,
      expiresAtMs: nowMs + policy.windowMs * 2,
    };
    return {
      result: {
        allowed: true,
        remaining: Math.max(0, policy.maxRequests - 1),
        retryAfterSeconds: 0,
      },
      nextRecord,
    };
  }

  if (existing.count >= policy.maxRequests) {
    const retryMs = Math.max(1000, policy.windowMs - (nowMs - existing.windowStartMs));
    return {
      result: {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
      },
      nextRecord: existing,
    };
  }

  const nextCount = existing.count + 1;
  return {
    result: {
      allowed: true,
      remaining: Math.max(0, policy.maxRequests - nextCount),
      retryAfterSeconds: 0,
    },
    nextRecord: {
      windowStartMs: existing.windowStartMs,
      count: nextCount,
      expiresAtMs: existing.windowStartMs + policy.windowMs * 2,
    },
  };
}

export function createFirestoreRateLimitStore(db: Firestore): RateLimitStoreAdapter {
  return {
    async consume(key: string, policy: RateLimitPolicy, nowMs: number): Promise<RateLimitResult> {
      const ref = db.collection(RATE_LIMITS_COLLECTION).doc(key);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const raw = snap.exists ? (snap.data() as Record<string, unknown>) : null;
        const existing: RateLimitRecord | null =
          raw &&
          typeof raw.windowStartMs === 'number' &&
          typeof raw.count === 'number'
            ? {
                windowStartMs: raw.windowStartMs,
                count: raw.count,
                expiresAtMs:
                  typeof raw.expiresAtMs === 'number'
                    ? raw.expiresAtMs
                    : raw.windowStartMs + policy.windowMs * 2,
              }
            : null;

        const { result, nextRecord } = evaluateRateLimitWindow(existing, policy, nowMs);
        if (result.allowed) {
          tx.set(ref, {
            scope: policy.scope,
            windowStartMs: nextRecord.windowStartMs,
            count: nextRecord.count,
            expiresAtMs: nextRecord.expiresAtMs,
            expiresAt: Timestamp.fromMillis(nextRecord.expiresAtMs),
            updatedAt: Timestamp.fromMillis(nowMs),
          });
        }
        return result;
      });
    },
  };
}

export const CONTACT_RATE_LIMIT_POLICIES: {
  ipBurst: RateLimitPolicy;
  ipHourly: RateLimitPolicy;
  emailHourly: RateLimitPolicy;
} = {
  ipBurst: { scope: 'contact_ip_burst', maxRequests: 1, windowMs: 30_000 },
  ipHourly: { scope: 'contact_ip_hour', maxRequests: 5, windowMs: 3_600_000 },
  emailHourly: { scope: 'contact_email_hour', maxRequests: 3, windowMs: 3_600_000 },
};

export const QUIZ_GRADE_RATE_LIMIT_POLICIES: {
  ipMinute: RateLimitPolicy;
  ipHourly: RateLimitPolicy;
  uidMinute: RateLimitPolicy;
  uidHourly: RateLimitPolicy;
} = {
  ipMinute: { scope: 'quiz_grade_min', maxRequests: 20, windowMs: 60_000 },
  ipHourly: { scope: 'quiz_grade_hour', maxRequests: 240, windowMs: 3_600_000 },
  uidMinute: { scope: 'quiz_grade_uid_min', maxRequests: 20, windowMs: 60_000 },
  uidHourly: { scope: 'quiz_grade_uid_hour', maxRequests: 240, windowMs: 3_600_000 },
};

export const ADMIN_AUDIT_RATE_LIMIT_POLICY: RateLimitPolicy = {
  scope: 'admin_audit_min',
  maxRequests: 30,
  windowMs: 60_000,
};
