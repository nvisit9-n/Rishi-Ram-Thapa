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

export interface ServerFirebaseConfigStatus {
  configured: boolean;
  credentialSource: 'service_account_json' | 'service_account_env' | 'adc' | 'none';
  projectIdPresent: boolean;
  databaseId: string;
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
  | { source: 'service_account_json'; projectId: string; account: ValidServiceAccount }
  | { source: 'service_account_env'; projectId: string; account: ValidServiceAccount }
  | { source: 'adc'; projectId: string }
  | { source: 'none'; projectId: string }
  | { source: 'invalid'; projectId: string };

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

function parseServiceAccountJson(): ValidServiceAccount | null | undefined {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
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
    if (!projectId || !isValidClientEmail(clientEmail) || !privateKey) return null;
    return {
      projectId,
      clientEmail,
      privateKey,
    };
  } catch {
    return null;
  }
}

function isValidClientEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function resolveFirebaseCredentials(): FirebaseCredentialConfig {
  const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const jsonAccount = parseServiceAccountJson();
  if (jsonAccount !== undefined) {
    if (
      !jsonAccount ||
      (projectId && projectId !== jsonAccount.projectId)
    ) {
      return { source: 'invalid', projectId };
    }
    return {
      source: 'service_account_json',
      account: jsonAccount,
      projectId: projectId || jsonAccount.projectId,
    };
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY || '';
  if (clientEmail || rawPrivateKey) {
    const privateKey = normalizePrivateKey(rawPrivateKey);
    if (!projectId || !isValidClientEmail(clientEmail) || !privateKey) {
      return { source: 'invalid', projectId };
    }
    return {
      source: 'service_account_env',
      projectId,
      account: { projectId, clientEmail, privateKey },
    };
  }

  const hasAdc = Boolean(
    (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim() ||
      (process.env.FIREBASE_USE_ADC || '').trim().toLowerCase() === 'true'
  );
  if (hasAdc && projectId) return { source: 'adc', projectId };
  return { source: 'none', projectId };
}

export function getServerDatabaseId(): string {
  const configured = (process.env.FIREBASE_DATABASE_ID || '').trim();
  return configured || '(default)';
}

export function getServerOwnerEmail(): string {
  return (process.env.ADMIN_OWNER_EMAIL || 'nvisit9@gmail.com').trim().toLowerCase();
}

export function getServerFirebaseConfigStatus(): ServerFirebaseConfigStatus {
  const credentials = resolveFirebaseCredentials();

  return {
    configured: !['none', 'invalid'].includes(credentials.source),
    credentialSource:
      credentials.source === 'invalid' ? 'none' : credentials.source,
    projectIdPresent: Boolean(credentials.projectId),
    databaseId: getServerDatabaseId(),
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
  const dbId = getServerDatabaseId();
  try {
    return dbId === '(default)' ? getFirestore(app) : getFirestore(app, dbId);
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
