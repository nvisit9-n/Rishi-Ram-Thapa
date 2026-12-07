import { initializeApp } from 'firebase/app';
import {
  AppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  initializeAppCheck,
} from 'firebase/app-check';
import { GoogleAuthProvider, User, getAuth, multiFactor } from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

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
  fallbackSiteKey: string | undefined = (firebaseConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey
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

const app = initializeApp(firebaseConfig);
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

export const appCheck = appCheckInstance;
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
  };
}

/**
 * Verifies administrator status directly against Firestore security rules on the server
 * so no owner email or credential check is exposed in public client JavaScript.
 */
export async function verifyOwnerAccess(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  try {
    await getDocs(query(collection(db, 'contact_messages'), limit(1)));
    return true;
  } catch {
    return false;
  }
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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
