import { createPrivateKey } from 'node:crypto';
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAppCheck, type AppCheck } from 'firebase-admin/app-check';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export type FirebaseCredentialIssue =
  | 'none'
  | 'missing'
  | 'project_mismatch'
  | 'invalid_json'
  | 'invalid_private_key'
  | 'incomplete_env'
  | 'invalid_database_id';

export type FirestoreDatabaseMode = 'default' | 'named' | 'invalid';

export type FirestoreErrorCategory =
  | 'database_not_found'
  | 'permission_denied'
  | 'unauthenticated'
  | 'invalid_argument'
  | 'unavailable'
  | 'resource_exhausted'
  | 'unknown';

export interface ServerFirebaseConfigStatus {
  configured: boolean;
  credentialSource: 'service_account_json' | 'service_account_env' | 'adc' | 'none';
  credentialIssue: FirebaseCredentialIssue;
  projectIdPresent: boolean;
  projectMismatch: boolean;
  databaseId: string;
  databaseIdValid: boolean;
  databaseMode: FirestoreDatabaseMode;
  ownerUidConfigured: boolean;
  ownerEmailConfigured: boolean;
  appCheckEnforceApi: boolean;
  rateLimitSecretConfigured: boolean;
}

type ValidServiceAccount = ServiceAccount & {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

type FirebaseCredentialConfig =
  | { source: 'service_account_json'; projectId: string; account: ValidServiceAccount; issue: 'none' }
  | { source: 'service_account_env'; projectId: string; account: ValidServiceAccount; issue: 'none' }
  | { source: 'adc'; projectId: string; issue: 'none' }
  | { source: 'none'; projectId: string; issue: 'missing' }
  | { source: 'invalid'; projectId: string; issue: Exclude<FirebaseCredentialIssue, 'none' | 'missing' | 'invalid_database_id'> };

function normalizePrivateKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const privateKey = raw.replace(/\\+n/g, '\n').replace(/\r\n?/g, '\n').trim();
  const pemMatch = privateKey.match(
    /^-----BEGIN (PRIVATE KEY|RSA PRIVATE KEY)-----\n(?:[A-Za-z0-9+/=]+\n)+-----END \1-----$/
  );
  if (!pemMatch) return '';

  try {
    const parsedKey = createPrivateKey(privateKey);
    if (
      parsedKey.asymmetricKeyType !== 'rsa' ||
      (parsedKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
    ) {
      return '';
    }
    return privateKey;
  } catch {
    return '';
  }
}

function parseServiceAccountJson(): { status: 'absent' } | { status: 'valid'; account: ValidServiceAccount } | { status: 'invalid'; issue: 'invalid_json' | 'invalid_private_key' | 'incomplete_env' } {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return { status: 'absent' };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { status: 'invalid', issue: 'invalid_json' };
    }
    const record = parsed as Record<string, unknown>;
    const projectId =
      typeof record.project_id === 'string'
        ? record.project_id.trim()
        : typeof record.projectId === 'string'
          ? record.projectId.trim()
          : '';
    const clientEmail =
      typeof record.client_email === 'string'
        ? record.client_email.trim()
        : typeof record.clientEmail === 'string'
          ? record.clientEmail.trim()
          : '';
    const privateKeyRaw =
      typeof record.private_key === 'string'
        ? record.private_key
        : typeof record.privateKey === 'string'
          ? record.privateKey
          : '';
    const privateKey = normalizePrivateKey(privateKeyRaw);
    if (!projectId || !isValidClientEmail(clientEmail)) {
      return { status: 'invalid', issue: 'incomplete_env' };
    }
    if (!privateKey) {
      return { status: 'invalid', issue: 'invalid_private_key' };
    }
    return {
      status: 'valid',
      account: {
        projectId,
        clientEmail,
        privateKey,
      },
    };
  } catch {
    return { status: 'invalid', issue: 'invalid_json' };
  }
}

function isValidClientEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function resolveFirebaseCredentials(): FirebaseCredentialConfig {
  const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const jsonResult = parseServiceAccountJson();
  if (jsonResult.status === 'invalid') {
    return { source: 'invalid', projectId, issue: jsonResult.issue };
  }
  if (jsonResult.status === 'valid') {
    if (projectId && projectId !== jsonResult.account.projectId) {
      return { source: 'invalid', projectId, issue: 'project_mismatch' };
    }
    return {
      source: 'service_account_json',
      account: jsonResult.account,
      projectId: projectId || jsonResult.account.projectId,
      issue: 'none',
    };
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY || '';
  if (clientEmail || rawPrivateKey) {
    const privateKey = normalizePrivateKey(rawPrivateKey);
    if (!projectId || !isValidClientEmail(clientEmail)) {
      return { source: 'invalid', projectId, issue: 'incomplete_env' };
    }
    if (!privateKey) {
      return { source: 'invalid', projectId, issue: 'invalid_private_key' };
    }
    return {
      source: 'service_account_env',
      projectId,
      account: { projectId, clientEmail, privateKey },
      issue: 'none',
    };
  }

  const hasAdc = Boolean(
    (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim() ||
      (process.env.FIREBASE_USE_ADC || '').trim().toLowerCase() === 'true'
  );
  if (hasAdc && projectId) return { source: 'adc', projectId, issue: 'none' };
  return { source: 'none', projectId, issue: 'missing' };
}

const FIRESTORE_DATABASE_ID_RE = /^\(default\)$|^[a-z][a-z0-9-]{2,61}[a-z0-9]$/;

export function getServerDatabaseId(): string {
  const configured = (process.env.FIREBASE_DATABASE_ID || '').trim();
  return configured || '(default)';
}

export function getServerDatabaseIdStatus(): {
  databaseId: string;
  valid: boolean;
  mode: FirestoreDatabaseMode;
} {
  const databaseId = getServerDatabaseId();
  if (databaseId === '(default)') {
    return { databaseId, valid: true, mode: 'default' };
  }
  if (databaseId === 'default' || !FIRESTORE_DATABASE_ID_RE.test(databaseId)) {
    return { databaseId, valid: false, mode: 'invalid' };
  }
  return { databaseId, valid: true, mode: 'named' };
}

/**
 * Classifies Firestore/gRPC errors into safe diagnostic enums without exposing
 * raw messages, project IDs, document paths, or service-account details.
 */
export function classifyFirestoreError(error: unknown): {
  errorCode: string;
  errorCategory: FirestoreErrorCategory;
  databaseMode: FirestoreDatabaseMode;
} {
  const dbStatus = getServerDatabaseIdStatus();
  const record =
    error && typeof error === 'object'
      ? (error as { code?: unknown; message?: unknown })
      : {};
  const candidateCode =
    typeof record.code === 'number' && Number.isInteger(record.code)
      ? String(record.code)
      : typeof record.code === 'string'
        ? record.code.trim()
        : '';
  const rawCode = /^(?:[0-9]|1[0-6])$/.test(candidateCode)
    ? candidateCode
    : 'unknown';
  const msg = typeof record.message === 'string' ? record.message : '';
  const combined = `${rawCode} ${msg}`.toLowerCase();

  let errorCategory: FirestoreErrorCategory = 'unknown';
  if (
    rawCode === '5' ||
    combined.includes('not_found') ||
    combined.includes('does not exist')
  ) {
    errorCategory = 'database_not_found';
  } else if (
    rawCode === '7' ||
    combined.includes('permission_denied') ||
    combined.includes('insufficient permissions')
  ) {
    errorCategory = 'permission_denied';
  } else if (
    rawCode === '16' ||
    combined.includes('unauthenticated')
  ) {
    errorCategory = 'unauthenticated';
  } else if (
    rawCode === '3' ||
    combined.includes('invalid_argument')
  ) {
    errorCategory = 'invalid_argument';
  } else if (
    rawCode === '14' ||
    combined.includes('unavailable') ||
    combined.includes('deadline_exceeded')
  ) {
    errorCategory = 'unavailable';
  } else if (
    rawCode === '8' ||
    combined.includes('resource_exhausted') ||
    combined.includes('quota')
  ) {
    errorCategory = 'resource_exhausted';
  }

  return {
    errorCode: rawCode,
    errorCategory,
    databaseMode: dbStatus.mode,
  };
}

export function getServerOwnerEmail(): string {
  return (process.env.ADMIN_OWNER_EMAIL || 'nvisit9@gmail.com').trim().toLowerCase();
}

export function getServerFirebaseConfigStatus(): ServerFirebaseConfigStatus {
  const credentials = resolveFirebaseCredentials();
  const dbStatus = getServerDatabaseIdStatus();
  const credentialIssue: FirebaseCredentialIssue =
    credentials.issue !== 'none'
      ? credentials.issue
      : dbStatus.valid
        ? 'none'
        : 'invalid_database_id';

  return {
    configured: !['none', 'invalid'].includes(credentials.source) && dbStatus.valid,
    credentialSource:
      credentials.source === 'invalid' ? 'none' : credentials.source,
    credentialIssue,
    projectIdPresent: Boolean(credentials.projectId),
    projectMismatch: credentials.issue === 'project_mismatch',
    databaseId: dbStatus.valid ? dbStatus.databaseId : 'invalid',
    databaseIdValid: dbStatus.valid,
    databaseMode: dbStatus.mode,
    ownerUidConfigured: Boolean((process.env.FIREBASE_OWNER_UID || '').trim()),
    ownerEmailConfigured: Boolean((process.env.ADMIN_OWNER_EMAIL || '').trim()),
    appCheckEnforceApi:
      (process.env.APPCHECK_ENFORCE_API || '').trim().toLowerCase() === 'true',
    rateLimitSecretConfigured: Boolean(
      (process.env.RATE_LIMIT_HMAC_SECRET || process.env.RATE_LIMIT_HASH_SECRET || '').trim()
    ),
  };
}

let cachedApp: App | null = null;

export function getAdminApp(): App | null {
  if (cachedApp) return cachedApp;
  const existing = getApps();
  if (existing.length > 0) {
    cachedApp = existing[0];
    return cachedApp;
  }

  const credentials = resolveFirebaseCredentials();
  if (credentials.source === 'none' || credentials.source === 'invalid') return null;

  try {
    cachedApp = initializeApp({
      credential:
        credentials.source === 'adc'
          ? applicationDefault()
          : cert(credentials.account),
      projectId: credentials.projectId,
    });
    return cachedApp;
  } catch {
    console.error(
      'Firebase Admin initialization failed. Check the server credential configuration.'
    );
    return null;
  }
}

export function getAdminFirestore(): Firestore | null {
  const app = getAdminApp();
  if (!app) return null;
  const dbStatus = getServerDatabaseIdStatus();
  if (!dbStatus.valid) {
    console.error(
      JSON.stringify({
        event: 'firebase_admin_invalid_database_id',
        databaseMode: dbStatus.mode,
      })
    );
    return null;
  }
  try {
    return dbStatus.databaseId === '(default)'
      ? getFirestore(app)
      : getFirestore(app, dbStatus.databaseId);
  } catch (error) {
    const details =
      error && typeof error === 'object'
        ? (error as { name?: unknown; code?: unknown })
        : {};
    console.error(
      JSON.stringify({
        event: 'firebase_admin_firestore_init_failed',
        errorName: typeof details.name === 'string' ? details.name.slice(0, 80) : 'Error',
        errorCode:
          typeof details.code === 'string' || typeof details.code === 'number'
            ? String(details.code).slice(0, 40)
            : undefined,
      })
    );
    return null;
  }
}

export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminAppCheck(): AppCheck | null {
  const app = getAdminApp();
  return app ? getAppCheck(app) : null;
}
