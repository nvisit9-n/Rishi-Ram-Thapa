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

function getNormalizedPrivateKey(): string {
  const raw = process.env.FIREBASE_PRIVATE_KEY || '';
  if (!raw) return '';
  return raw.replace(/\\n/g, '\n').trim();
}

function parseServiceAccountJson(): ServiceAccount | null {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const projectId =
      typeof parsed.project_id === 'string'
        ? parsed.project_id
        : typeof parsed.projectId === 'string'
          ? parsed.projectId
          : '';
    const clientEmail =
      typeof parsed.client_email === 'string'
        ? parsed.client_email
        : typeof parsed.clientEmail === 'string'
          ? parsed.clientEmail
          : '';
    const privateKeyRaw =
      typeof parsed.private_key === 'string'
        ? parsed.private_key
        : typeof parsed.privateKey === 'string'
          ? parsed.privateKey
          : '';
    const privateKey = privateKeyRaw.replace(/\\n/g, '\n').trim();
    if (!projectId || !clientEmail || !privateKey) {
      return null;
    }
    return {
      projectId,
      clientEmail,
      privateKey,
    };
  } catch {
    return null;
  }
}

export function getServerDatabaseId(): string {
  const configured = (process.env.FIREBASE_DATABASE_ID || '').trim();
  return configured || '(default)';
}

export function getServerOwnerEmail(): string {
  return (process.env.ADMIN_OWNER_EMAIL || 'nvisit9@gmail.com').trim().toLowerCase();
}

export function getServerFirebaseConfigStatus(): ServerFirebaseConfigStatus {
  const jsonAccount = parseServiceAccountJson();
  const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = getNormalizedPrivateKey();
  const hasAdc = Boolean(
    (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim() ||
      (process.env.FIREBASE_USE_ADC || '').trim().toLowerCase() === 'true'
  );

  let credentialSource: ServerFirebaseConfigStatus['credentialSource'] = 'none';
  if (jsonAccount) {
    credentialSource = 'service_account_json';
  } else if (projectId && clientEmail && privateKey) {
    credentialSource = 'service_account_env';
  } else if (hasAdc && projectId) {
    credentialSource = 'adc';
  }

  return {
    configured: credentialSource !== 'none',
    credentialSource,
    projectIdPresent: Boolean(jsonAccount?.projectId || projectId),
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

  const jsonAccount = parseServiceAccountJson();
  if (jsonAccount) {
    cachedApp = initializeApp({
      credential: cert(jsonAccount),
      projectId: (process.env.FIREBASE_PROJECT_ID || '').trim() || jsonAccount.projectId,
    });
    return cachedApp;
  }

  const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = getNormalizedPrivateKey();
  if (projectId && clientEmail && privateKey) {
    cachedApp = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
    });
    return cachedApp;
  }

  const hasAdc = Boolean(
    (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim() ||
      (process.env.FIREBASE_USE_ADC || '').trim().toLowerCase() === 'true'
  );
  if (hasAdc && projectId) {
    cachedApp = initializeApp({
      credential: applicationDefault(),
      projectId,
    });
    return cachedApp;
  }

  return null;
}

export function getAdminFirestore(): Firestore | null {
  const app = getAdminApp();
  if (!app) return null;
  const dbId = getServerDatabaseId();
  return dbId === '(default)' ? getFirestore(app) : getFirestore(app, dbId);
}

export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminAppCheck(): AppCheck | null {
  const app = getAdminApp();
  return app ? getAppCheck(app) : null;
}
