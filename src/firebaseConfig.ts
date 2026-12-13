import defaultAppletConfig from '../firebase-applet-config.json';

export interface FirebaseAppletConfigShape {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
}

export interface ResolvedFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId: string;
  recaptchaSiteKey: string;
  source: 'default_applet_config' | 'env_override';
}

export const FIREBASE_OVERRIDE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIREBASE_DATABASE_ID',
  'VITE_FIREBASE_MEASUREMENT_ID',
] as const;

const PROJECT_ID_RE = /^[a-z][a-z0-9-]{3,62}$/;
const AUTH_DOMAIN_RE = /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const APP_ID_RE = /^1:[0-9]+:web:[a-fA-Z0-9]+$/;
const SENDER_ID_RE = /^[0-9]{4,24}$/;
const STORAGE_BUCKET_RE = /^[a-z0-9][a-z0-9._-]{2,220}$/i;
const MEASUREMENT_ID_RE = /^G-[A-Z0-9]{4,16}$/i;
const DATABASE_ID_RE = /^\(default\)$|^[a-z][a-z0-9-]{2,126}[a-z0-9]$/;

function readTrimmedEnv(env: Record<string, unknown> | undefined, key: string): string {
  const raw = env?.[key];
  return typeof raw === 'string' ? raw.trim() : '';
}

function normalizeDefaultConfig(base: FirebaseAppletConfigShape): ResolvedFirebaseConfig {
  return {
    projectId: base.projectId,
    appId: base.appId,
    apiKey: base.apiKey,
    authDomain: base.authDomain,
    firestoreDatabaseId: base.firestoreDatabaseId || '(default)',
    storageBucket: base.storageBucket || '',
    messagingSenderId: base.messagingSenderId || '',
    measurementId: (base.measurementId || '').trim(),
    recaptchaSiteKey: (base.recaptchaSiteKey || '').trim(),
    source: 'default_applet_config',
  };
}

/**
 * Resolves the active Firebase configuration once at startup.
 *
 * - When NO `VITE_FIREBASE_*` overrides are set, preserves the production
 *   `firebase-applet-config.json` values verbatim.
 * - When ANY `VITE_FIREBASE_*` override is set, enforces strict validation on
 *   all core fields and forbids falling back to or mixing with production values.
 *   `VITE_FIREBASE_DATABASE_ID` explicitly supports `(default)` and defaults to
 *   `(default)` rather than production's named database if omitted in override mode.
 */
export function resolveFirebaseConfig(
  env: Record<string, unknown> | undefined = (import.meta as { env?: Record<string, unknown> }).env,
  baseConfig: FirebaseAppletConfigShape = defaultAppletConfig
): ResolvedFirebaseConfig {
  const anyOverrideProvided = FIREBASE_OVERRIDE_ENV_KEYS.some(
    (key) => readTrimmedEnv(env, key).length > 0
  );

  if (!anyOverrideProvided) {
    return normalizeDefaultConfig(baseConfig);
  }

  const apiKey = readTrimmedEnv(env, 'VITE_FIREBASE_API_KEY');
  const authDomain = readTrimmedEnv(env, 'VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = readTrimmedEnv(env, 'VITE_FIREBASE_PROJECT_ID');
  const storageBucket = readTrimmedEnv(env, 'VITE_FIREBASE_STORAGE_BUCKET');
  const messagingSenderId = readTrimmedEnv(env, 'VITE_FIREBASE_MESSAGING_SENDER_ID');
  const appId = readTrimmedEnv(env, 'VITE_FIREBASE_APP_ID');
  const rawDatabaseId = readTrimmedEnv(env, 'VITE_FIREBASE_DATABASE_ID');
  const measurementId = readTrimmedEnv(env, 'VITE_FIREBASE_MEASUREMENT_ID');

  const errors: string[] = [];

  if (!apiKey || apiKey.length < 10 || /\s/.test(apiKey)) {
    errors.push('VITE_FIREBASE_API_KEY is missing or malformed.');
  }
  if (!authDomain || !AUTH_DOMAIN_RE.test(authDomain)) {
    errors.push('VITE_FIREBASE_AUTH_DOMAIN must be a valid hostname (without https://).');
  }
  if (!projectId || !PROJECT_ID_RE.test(projectId)) {
    errors.push('VITE_FIREBASE_PROJECT_ID must be a valid lowercase Firebase project ID.');
  }
  if (!appId || !APP_ID_RE.test(appId)) {
    errors.push('VITE_FIREBASE_APP_ID must match Firebase Web App ID format (1:<sender>:web:<hex>).');
  }

  if (storageBucket && !STORAGE_BUCKET_RE.test(storageBucket)) {
    errors.push('VITE_FIREBASE_STORAGE_BUCKET is malformed.');
  }
  if (messagingSenderId && !SENDER_ID_RE.test(messagingSenderId)) {
    errors.push('VITE_FIREBASE_MESSAGING_SENDER_ID must contain digits only.');
  }
  if (measurementId && !MEASUREMENT_ID_RE.test(measurementId)) {
    errors.push('VITE_FIREBASE_MEASUREMENT_ID must match G-XXXXXXXX format.');
  }

  const firestoreDatabaseId = rawDatabaseId || '(default)';
  if (!DATABASE_ID_RE.test(firestoreDatabaseId) || firestoreDatabaseId === 'default') {
    errors.push(
      'VITE_FIREBASE_DATABASE_ID must be "(default)" or a valid named Firestore database ID.'
    );
  }

  // Prevent accidentally mixing production credentials/endpoints with a non-production project override.
  if (projectId && projectId !== baseConfig.projectId) {
    if (apiKey && apiKey === baseConfig.apiKey) {
      errors.push('VITE_FIREBASE_API_KEY cannot reuse production API key for a different project.');
    }
    if (authDomain && authDomain === baseConfig.authDomain) {
      errors.push('VITE_FIREBASE_AUTH_DOMAIN cannot reuse production authDomain for a different project.');
    }
    if (appId && appId === baseConfig.appId) {
      errors.push('VITE_FIREBASE_APP_ID cannot reuse production appId for a different project.');
    }
    if (
      baseConfig.firestoreDatabaseId &&
      baseConfig.firestoreDatabaseId !== '(default)' &&
      firestoreDatabaseId === baseConfig.firestoreDatabaseId
    ) {
      errors.push(
        'VITE_FIREBASE_DATABASE_ID cannot reuse the production named Firestore database for a different project.'
      );
    }
    if (storageBucket && baseConfig.storageBucket && storageBucket === baseConfig.storageBucket) {
      errors.push(
        'VITE_FIREBASE_STORAGE_BUCKET cannot reuse production storageBucket for a different project.'
      );
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid Firebase environment override configuration (${errors.join(' ')}). Complete all required VITE_FIREBASE_* variables or remove all overrides to use default config.`
    );
  }

  return {
    projectId,
    appId,
    apiKey,
    authDomain,
    firestoreDatabaseId,
    storageBucket,
    messagingSenderId,
    measurementId,
    recaptchaSiteKey: '',
    source: 'env_override',
  };
}

export const resolvedFirebaseConfig: ResolvedFirebaseConfig = resolveFirebaseConfig();
