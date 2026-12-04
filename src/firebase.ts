import { initializeApp } from 'firebase/app';
import { ReCaptchaEnterpriseProvider, initializeAppCheck } from 'firebase/app-check';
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

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const configuredRecaptchaKey =
  (import.meta.env?.VITE_RECAPTCHA_SITE_KEY as string | undefined)?.trim() ||
  ((firebaseConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey || '').trim();

let appCheckActive = false;

if (typeof window !== 'undefined' && configuredRecaptchaKey) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(configuredRecaptchaKey),
      isTokenAutoRefreshEnabled: true,
    });
    appCheckActive = true;
  } catch (err) {
    console.warn('Firebase App Check initialization skipped:', err);
  }
}

export interface FirebaseSecurityPosture {
  appCheckConfigured: boolean;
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
