import { initializeApp } from 'firebase/app';
import {
  AppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  getToken,
  initializeAppCheck,
} from 'firebase/app-check';
import {
  GoogleAuthProvider,
  User,
  connectAuthEmulator,
  getAuth,
  multiFactor,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  query,
} from 'firebase/firestore';
import { resolvedFirebaseConfig } from './firebaseConfig';

export type AppCheckProviderMode = 'enterprise' | 'v3' | 'none';

export interface AppCheckResolvedConfig {
  siteKey: string;
  provider: 'enterprise' | 'v3';
  debugToken: boolean | string | undefined;
  isLocalDevHost: boolean;
}

export function resolveAppCheckConfig(
  env: Record<string, unknown> | undefined = import.meta.env,
  hostname: string | undefined = typeof window !== 'undefined' ? window.location.hostname : undefined,
  fallbackSiteKey: string | undefined = resolvedFirebaseConfig.recaptchaSiteKey
): AppCheckResolvedConfig {
  const rawKey = typeof env?.VITE_RECAPTCHA_SITE_KEY === 'string' ? env.VITE_RECAPTCHA_SITE_KEY.trim() : '';
  const configKey = typeof fallbackSiteKey === 'string' ? fallbackSiteKey.trim() : '';
  const siteKey = rawKey || configKey;

  const rawProvider =
    typeof env?.VITE_APPCHECK_PROVIDER === 'string'
      ? env.VITE_APPCHECK_PROVIDER.trim().toLowerCase()
      : 'enterprise';
  const provider: 'enterprise' | 'v3' = rawProvider === 'v3' ? 'v3' : 'enterprise';

  const isLocalDevHost = hostname === 'localhost' || hostname === '127.0.0.1';
  const rawDebug =
    typeof env?.VITE_APPCHECK_DEBUG_TOKEN === 'string' ? env.VITE_APPCHECK_DEBUG_TOKEN.trim() : '';

  // Debug tokens are strictly restricted to local loopback hosts so production never accepts debug bypasses.
  let debugToken: boolean | string | undefined;
  if (isLocalDevHost && rawDebug) {
    debugToken = rawDebug.toLowerCase() === 'true' ? true : rawDebug;
  }

  return { siteKey, provider, debugToken, isLocalDevHost };
}

const app = initializeApp(resolvedFirebaseConfig);
const appCheckConfig = resolveAppCheckConfig();

let appCheckInstance: AppCheck | null = null;
let appCheckActive = false;
let activeProviderMode: AppCheckProviderMode = 'none';
let appCheckDebugMode = false;
let appCheckInitError: string | null = null;

if (typeof window !== 'undefined' && appCheckConfig.siteKey) {
  try {
    if (appCheckConfig.isLocalDevHost && appCheckConfig.debugToken !== undefined) {
      (window as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
        appCheckConfig.debugToken;
      appCheckDebugMode = true;
    }

    const providerInstance =
      appCheckConfig.provider === 'v3'
        ? new ReCaptchaV3Provider(appCheckConfig.siteKey)
        : new ReCaptchaEnterpriseProvider(appCheckConfig.siteKey);

    appCheckInstance = initializeAppCheck(app, {
      provider: providerInstance,
      isTokenAutoRefreshEnabled: true,
    });
    appCheckActive = true;
    activeProviderMode = appCheckConfig.provider;
  } catch (err) {
    appCheckInitError = err instanceof Error ? err.message : 'App Check initialization failed';
    console.warn('Firebase App Check initialization skipped:', appCheckInitError);
  }
}

function createFirestoreInstance() {
  try {
    // Long polling prevents WebChannel streaming handshake failures ([code=unavailable])
    // behind buffering proxies, strict firewalls, and embedded preview iframes.
    return initializeFirestore(
      app,
      typeof window !== 'undefined' ? { experimentalForceLongPolling: true } : {},
      resolvedFirebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, resolvedFirebaseConfig.firestoreDatabaseId);
  }
}

export const appCheck = appCheckInstance;

/**
 * Fetches a current Firebase App Check token for server API calls when App Check is initialized.
 * Returns null without throwing when App Check is not configured in preview/dev.
 */
export async function getActiveAppCheckToken(): Promise<string | null> {
  if (!appCheckInstance || !appCheckActive) return null;
  try {
    const result = await getToken(appCheckInstance, false);
    return result?.token || null;
  } catch {
    return null;
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly opt-in local loopback emulator wiring for Step 8 integration & browser tests.
const isBrowserEmulatorOptIn =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
  (import.meta.env as Record<string, unknown> | undefined)?.VITE_USE_FIREBASE_EMULATOR === 'true';

const nodeProcessEnv =
  typeof process !== 'undefined' && process.env ? process.env : undefined;

if (isBrowserEmulatorOptIn || nodeProcessEnv?.FIRESTORE_EMULATOR_HOST) {
  const rawHost = nodeProcessEnv?.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [host, portStr] = rawHost.split(':');
  const port = Number(portStr) || 8080;
  try {
    connectFirestoreEmulator(db, host || '127.0.0.1', port);
  } catch {
    // Already connected
  }
}

if (isBrowserEmulatorOptIn || nodeProcessEnv?.FIREBASE_AUTH_EMULATOR_HOST) {
  const rawAuthHost = nodeProcessEnv?.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
  const authUrl = rawAuthHost.startsWith('http') ? rawAuthHost : `http://${rawAuthHost}`;
  try {
    connectAuthEmulator(auth, authUrl, { disableWarnings: true });
  } catch {
    // Already connected
  }
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'portfolio_site', 'main'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('the client is offline') ||
        error.message.includes('unavailable'))
    ) {
      console.warn('Firestore backend currently unreachable; operating with local cache until online.');
    }
    return false;
  }
}

if (typeof window !== 'undefined') {
  void testFirestoreConnection();
}

export interface FirebaseSecurityPosture {
  appCheckConfigured: boolean;
  appCheckProvider: AppCheckProviderMode;
  appCheckDebugMode: boolean;
  appCheckInitError: string | null;
  mfaEnrolledCount: number;
  emailVerified: boolean;
  lastSignInTime: string | null;
  projectId: string;
  databaseId: string;
}

export async function hasVerifiedMfaSignIn(user: User | null): Promise<boolean> {
  if (!user) return false;
  try {
    const tokenResult = await user.getIdTokenResult(true);
    const firebaseClaim = tokenResult.claims.firebase;
    if (!firebaseClaim || typeof firebaseClaim !== 'object') return false;
    const secondFactor = (firebaseClaim as Record<string, unknown>).sign_in_second_factor;
    return secondFactor === 'phone' || secondFactor === 'totp';
  } catch {
    return false;
  }
}

export function getFirebaseSecurityPosture(user: User | null): FirebaseSecurityPosture {
  let mfaEnrolledCount = 0;
  if (user) {
    try {
      mfaEnrolledCount = multiFactor(user).enrolledFactors.length;
    } catch {
      mfaEnrolledCount = 0;
    }
  }
  return {
    appCheckConfigured: appCheckActive,
    appCheckProvider: activeProviderMode,
    appCheckDebugMode,
    appCheckInitError,
    mfaEnrolledCount,
    emailVerified: Boolean(user?.emailVerified),
    lastSignInTime: user?.metadata?.lastSignInTime || null,
    projectId: resolvedFirebaseConfig.projectId,
    databaseId: resolvedFirebaseConfig.firestoreDatabaseId,
  };
}

export type OwnerAccessVerificationStatus =
  | 'authorized'
  | 'unauthorized'
  | 'transient_error';

/**
 * Verifies administrator status directly against Firestore security rules on the server
 * so no owner email or credential check is exposed in public client JavaScript.
 * Distinguishes real authorization denial from transient network/offline errors.
 */
export async function verifyOwnerAccessStatus(
  user: User | null
): Promise<OwnerAccessVerificationStatus> {
  if (!user || !user.emailVerified) return 'unauthorized';
  try {
    await getDocs(query(collection(db, 'contact_messages'), limit(1)));
    return 'authorized';
  } catch (firstErr) {
    if (!isTransientFirestoreNetworkError(firstErr)) {
      return 'unauthorized';
    }
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 250);
    });
    try {
      await getDocs(query(collection(db, 'contact_messages'), limit(1)));
      return 'authorized';
    } catch (retryErr) {
      return isTransientFirestoreNetworkError(retryErr)
        ? 'transient_error'
        : 'unauthorized';
    }
  }
}

export async function verifyOwnerAccess(user: User | null): Promise<boolean> {
  return (await verifyOwnerAccessStatus(user)) === 'authorized';
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    isSignedIn: boolean;
    emailVerified: boolean;
    isAnonymous: boolean;
  };
}

export function isTransientFirestoreNetworkError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('client is offline') ||
    msg.includes('Could not reach Cloud Firestore backend')
  );
}

export function handleSnapshotListenerError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  if (isTransientFirestoreNetworkError(error)) {
    console.warn(`Firestore listener temporarily offline (${operationType} ${path || ''}). Using cached/fallback data.`);
    return;
  }
  handleFirestoreError(error, operationType, path);
}

/**
 * Safely reports snapshot listener errors inside Firestore `onSnapshot` observer
 * callbacks without letting `permission-denied` or schema errors escape as uncaught
 * exceptions while still logging structured diagnostic context via `handleFirestoreError`.
 */
export function reportSnapshotListenerError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): boolean {
  try {
    handleSnapshotListenerError(error, operationType, path);
    return true;
  } catch (diagnosticErr) {
    console.warn(
      `Firestore listener stopped cleanly after security/schema error (${operationType} ${path || ''}).`,
      diagnosticErr instanceof Error ? diagnosticErr.message : String(diagnosticErr)
    );
    return false;
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      isSignedIn: Boolean(auth.currentUser),
      emailVerified: Boolean(auth.currentUser?.emailVerified),
      isAnonymous: Boolean(auth.currentUser?.isAnonymous),
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
