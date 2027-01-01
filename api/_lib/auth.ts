import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  getAdminAppCheck,
  getAdminAuth,
  getServerFirebaseConfigStatus,
  getServerOwnerEmail,
} from './firebaseAdmin.js';
import { getSingleHeader, type ApiRequestLike } from './http.js';

export interface VerifiedOwnerIdentity {
  uid: string;
  email: string;
  authTime: number;
  signInProvider: string;
  hasSecondFactorClaim: boolean;
}

export interface AuthVerificationResult {
  ok: boolean;
  statusCode?: number;
  error?: string;
  identity?: VerifiedOwnerIdentity;
}

export interface VerifiedUserIdentity {
  uid: string;
  signInProvider: string;
}

export type TokenVerificationFailureCategory =
  | 'project_audience_mismatch'
  | 'project_issuer_mismatch'
  | 'wrong_token_type_or_missing_kid'
  | 'invalid_algorithm'
  | 'invalid_signature'
  | 'unknown_signing_kid'
  | 'malformed_jwt'
  | 'invalid_subject'
  | 'missing_admin_project_id'
  | 'token_expired'
  | 'token_revoked'
  | 'user_disabled'
  | 'public_key_fetch_failed'
  | 'insufficient_permission'
  | 'unknown';

export type AudienceMatchStatus = 'match' | 'mismatch' | 'malformed' | 'unknown';

const JWT_THREE_SEGMENT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

/**
 * Maps Firebase Admin verifyIdToken() errors into fixed, secret-free diagnostic
 * categories. Never returns raw error messages, tokens, emails, or claims.
 */
export function classifyTokenVerificationError(error: unknown): {
  errorCode: string;
  errorName: string;
  failureCategory: TokenVerificationFailureCategory;
} {
  const record =
    error && typeof error === 'object'
      ? (error as { code?: unknown; name?: unknown; message?: unknown })
      : {};
  const errorCode =
    typeof record.code === 'string' ? record.code.slice(0, 80) : 'unknown';
  const errorName =
    typeof record.name === 'string' ? record.name.slice(0, 80) : 'Error';
  const msg = typeof record.message === 'string' ? record.message.toLowerCase() : '';

  let failureCategory: TokenVerificationFailureCategory = 'unknown';
  if (errorCode === 'auth/id-token-expired') {
    failureCategory = 'token_expired';
  } else if (errorCode === 'auth/id-token-revoked') {
    failureCategory = 'token_revoked';
  } else if (errorCode === 'auth/user-disabled') {
    failureCategory = 'user_disabled';
  } else if (errorCode === 'auth/insufficient-permission') {
    failureCategory = 'insufficient_permission';
  } else if (msg.includes('incorrect "aud"') || msg.includes('audience')) {
    failureCategory = 'project_audience_mismatch';
  } else if (msg.includes('incorrect "iss"') || msg.includes('issuer')) {
    failureCategory = 'project_issuer_mismatch';
  } else if (msg.includes('no "kid"') || msg.includes('custom token')) {
    failureCategory = 'wrong_token_type_or_missing_kid';
  } else if (msg.includes('incorrect algorithm')) {
    failureCategory = 'invalid_algorithm';
  } else if (msg.includes('invalid signature')) {
    failureCategory = 'invalid_signature';
  } else if (msg.includes('does not correspond to a known public key')) {
    failureCategory = 'unknown_signing_kid';
  } else if (msg.includes('no "sub"') || msg.includes('empty "sub"') || msg.includes('"sub"')) {
    failureCategory = 'invalid_subject';
  } else if (msg.includes('project id')) {
    failureCategory = 'missing_admin_project_id';
  } else if (msg.includes('fetching public keys') || msg.includes('enotfound') || msg.includes('econnreset')) {
    failureCategory = 'public_key_fetch_failed';
  } else if (msg.includes('decoding firebase id token') || msg.includes('malformed') || msg.includes('must be a firebase id token')) {
    failureCategory = 'malformed_jwt';
  }

  return { errorCode, errorName, failureCategory };
}

/**
 * Compares the unverified JWT aud claim strictly in memory against the Admin SDK
 * projectId and returns only a categorical match indicator (never the claim value).
 */
export function inspectBearerAudienceMatch(
  token: string,
  adminProjectId: string | undefined
): AudienceMatchStatus {
  if (!JWT_THREE_SEGMENT_RE.test(token)) return 'malformed';
  if (!adminProjectId) return 'unknown';
  try {
    const parts = token.split('.');
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const parsed = JSON.parse(payloadJson) as { aud?: unknown };
    if (typeof parsed.aud !== 'string' || !parsed.aud.trim()) return 'malformed';
    return parsed.aud.trim() === adminProjectId.trim() ? 'match' : 'mismatch';
  } catch {
    return 'malformed';
  }
}

/** Logs only sanitized Firebase Auth error metadata; never logs bearer tokens, IDs, or claims. */
function logTokenVerificationFailure(
  error: unknown,
  context: 'owner' | 'user',
  token = '',
  adminProjectId?: string
): void {
  const classified = classifyTokenVerificationError(error);
  console.warn(
    JSON.stringify({
      event: 'firebase_id_token_verification_failed',
      context,
      errorCode: classified.errorCode,
      errorName: classified.errorName,
      failureCategory: classified.failureCategory,
      tokenFormat: JWT_THREE_SEGMENT_RE.test(token) ? 'jwt_3_parts' : 'invalid_format',
      adminProjectIdPresent: Boolean(adminProjectId),
      projectAudienceMatch: token
        ? inspectBearerAudienceMatch(token, adminProjectId)
        : 'unknown',
    })
  );
}

export interface UserAuthVerificationResult {
  ok: boolean;
  statusCode?: number;
  error?: string;
  identity?: VerifiedUserIdentity;
}

/** Only Firebase-supported second factors are accepted for owner/admin access. */
export function getSupportedSecondFactorClaim(
  firebaseClaim: unknown
): 'totp' | null {
  if (!firebaseClaim || typeof firebaseClaim !== 'object') return null;
  const factor = (firebaseClaim as Record<string, unknown>).sign_in_second_factor;
  return factor === 'totp' ? factor : null;
}

/** Student quiz access requires a real Firebase account, never an anonymous session. */
export function isDecodedTokenNonAnonymous(
  decoded: Pick<DecodedIdToken, 'uid'> & { firebase?: unknown }
): boolean {
  if (!decoded.uid) return false;
  if (!decoded.firebase || typeof decoded.firebase !== 'object') return false;
  const provider = (decoded.firebase as Record<string, unknown>).sign_in_provider;
  return typeof provider === 'string' && provider.length > 0 && provider !== 'anonymous';
}

/** Verifies a signed-in Firebase user without imposing owner-only email/MFA rules. */
export async function verifyAuthenticatedUserRequest(
  req: ApiRequestLike
): Promise<UserAuthVerificationResult> {
  const token = extractBearerToken(req);
  if (!token) {
    return { ok: false, statusCode: 401, error: 'Authentication required.' };
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return {
      ok: false,
      statusCode: 503,
      error: 'Server authentication service is not configured.',
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token, true);
    if (!isDecodedTokenNonAnonymous(decoded)) {
      return {
        ok: false,
        statusCode: 401,
        error: 'A non-anonymous account is required.',
      };
    }
    const firebaseClaim = decoded.firebase as unknown as Record<string, unknown>;
    return {
      ok: true,
      identity: {
        uid: decoded.uid,
        signInProvider: String(firebaseClaim.sign_in_provider),
      },
    };
  } catch (error) {
    logTokenVerificationFailure(error, 'user', token, adminAuth.app.options.projectId);
    return {
      ok: false,
      statusCode: 401,
      error: 'Invalid or expired authentication token.',
    };
  }
}

export function extractBearerToken(req: ApiRequestLike): string {
  const header = getSingleHeader(req, 'authorization');
  if (!header) return '';
  const match = header.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) return '';
  const token = match[1].trim();
  if (token.length < 20 || token.length > 8192) return '';
  return JWT_THREE_SEGMENT_RE.test(token) ? token : '';
}

export function isDecodedTokenOwner(
  decoded: Pick<DecodedIdToken, 'uid' | 'email' | 'email_verified'>,
  expectedEmail = getServerOwnerEmail(),
  expectedUid = (process.env.FIREBASE_OWNER_UID || '').trim()
): boolean {
  if (!decoded.uid || typeof decoded.email !== 'string') return false;
  if (decoded.email_verified !== true) return false;
  if (decoded.email.trim().toLowerCase() !== expectedEmail.toLowerCase()) return false;
  if (expectedUid && decoded.uid !== expectedUid) return false;
  return true;
}

export async function verifyOwnerRequest(
  req: ApiRequestLike,
  options: { checkRevoked?: boolean; maxAuthAgeSeconds?: number } = {}
): Promise<AuthVerificationResult> {
  const token = extractBearerToken(req);
  if (!token) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Authentication required.',
    };
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return {
      ok: false,
      statusCode: 503,
      error: 'Server authentication service is not configured.',
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token, options.checkRevoked ?? true);
    if (!isDecodedTokenOwner(decoded)) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Access denied.',
      };
    }

    if (typeof options.maxAuthAgeSeconds === 'number' && options.maxAuthAgeSeconds > 0) {
      const nowSec = Math.floor(Date.now() / 1000);
      if (nowSec - decoded.auth_time > options.maxAuthAgeSeconds) {
        return {
          ok: false,
          statusCode: 401,
          error: 'Recent sign-in required for this action.',
        };
      }
    }

    const firebaseClaim = (decoded.firebase || {}) as {
      sign_in_provider?: string;
    };
    const secondFactor = getSupportedSecondFactorClaim(decoded.firebase);
    if (!secondFactor) {
      return {
        ok: false,
        statusCode: 403,
        error: 'An authenticator-app TOTP second factor is required.',
      };
    }

    return {
      ok: true,
      identity: {
        uid: decoded.uid,
        email: String(decoded.email).toLowerCase(),
        authTime: decoded.auth_time,
        signInProvider: firebaseClaim.sign_in_provider || 'unknown',
        hasSecondFactorClaim: true,
      },
    };
  } catch (error) {
    logTokenVerificationFailure(error, 'owner', token, adminAuth.app.options.projectId);
    return {
      ok: false,
      statusCode: 401,
      error: 'Invalid or expired authentication token.',
    };
  }
}

export interface AppCheckVerificationResult {
  ok: boolean;
  verified: boolean;
  enforced: boolean;
  error?: string;
}

/**
 * Verifies Firebase App Check tokens sent in `X-Firebase-AppCheck`.
 * Enforcement is controlled explicitly by `APPCHECK_ENFORCE_API=true` so Preview/monitoring
 * traffic can be observed safely before blocking requests.
 */
export async function verifyOptionalAppCheck(
  req: ApiRequestLike
): Promise<AppCheckVerificationResult> {
  const cfg = getServerFirebaseConfigStatus();
  const enforced = cfg.appCheckEnforceApi;
  const appCheckToken = getSingleHeader(req, 'x-firebase-appcheck');

  if (!appCheckToken) {
    if (enforced) {
      return {
        ok: false,
        verified: false,
        enforced: true,
        error: 'Request verification token is required.',
      };
    }
    return { ok: true, verified: false, enforced: false };
  }

  const adminAppCheck = getAdminAppCheck();
  if (!adminAppCheck) {
    return enforced
      ? {
          ok: false,
          verified: false,
          enforced: true,
          error: 'Request verification service is unavailable.',
        }
      : { ok: true, verified: false, enforced: false };
  }

  try {
    await adminAppCheck.verifyToken(appCheckToken);
    return { ok: true, verified: true, enforced };
  } catch {
    if (enforced) {
      return {
        ok: false,
        verified: false,
        enforced: true,
        error: 'Request verification failed.',
      };
    }
    return { ok: true, verified: false, enforced: false };
  }
}
