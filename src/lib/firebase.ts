import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';

export interface FirebaseClientConfig {
  projectId: string;
  appId?: string;
  apiKey: string;
  authDomain?: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

declare const __PHARMGRID_FIREBASE_CONFIG__: FirebaseClientConfig | null | undefined;

function readFirebaseClientConfig(): FirebaseClientConfig | null {
  const buildInjected =
    typeof __PHARMGRID_FIREBASE_CONFIG__ !== 'undefined' ? __PHARMGRID_FIREBASE_CONFIG__ : null;
  if (buildInjected?.projectId && buildInjected?.apiKey) {
    return buildInjected;
  }

  const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  if (!metaEnv) return null;
  const projectId = (metaEnv.VITE_FIREBASE_PROJECT_ID || '').trim();
  const apiKey = (metaEnv.VITE_FIREBASE_API_KEY || '').trim();
  if (!projectId || !apiKey) return null;

  return {
    projectId,
    apiKey,
    firestoreDatabaseId: (metaEnv.VITE_FIREBASE_DATABASE_ID || '(default)').trim(),
    appId: metaEnv.VITE_FIREBASE_APP_ID,
    authDomain: metaEnv.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    storageBucket: metaEnv.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
    messagingSenderId: metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID,
  };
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

const firebaseConfig = readFirebaseClientConfig();

const hasValidConfig = Boolean(
  firebaseConfig &&
    firebaseConfig.projectId &&
    firebaseConfig.projectId !== 'remixed-project-id' &&
    firebaseConfig.apiKey &&
    firebaseConfig.firestoreDatabaseId,
);

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (hasValidConfig && firebaseConfig) {
  appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
}

export const isFirebaseConfigured = hasValidConfig;
export const firebaseApp = appInstance;
export const auth = authInstance;
export const db = dbInstance;

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const currentUser = auth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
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
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined' && db) {
  void testConnection();
}

export async function signInWithGooglePopup() {
  if (!auth) {
    throw new Error('Firebase Auth is not configured in this environment.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provider);
}

export async function signOutStaff() {
  if (!auth) return;
  await signOut(auth);
}
