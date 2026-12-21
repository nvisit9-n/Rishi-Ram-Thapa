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

export function extractBearerToken(req: ApiRequestLike): string {
  const header = getSingleHeader(req, 'authorization');
  if (!header) return '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return '';
  const token = match[1].trim();
  return token.length >= 20 && token.length <= 8192 ? token : '';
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
      sign_in_second_factor?: string;
    };

    return {
      ok: true,
      identity: {
        uid: decoded.uid,
        email: String(decoded.email).toLowerCase(),
        authTime: decoded.auth_time,
        signInProvider: firebaseClaim.sign_in_provider || 'unknown',
        hasSecondFactorClaim: Boolean(firebaseClaim.sign_in_second_factor),
      },
    };
  } catch {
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
