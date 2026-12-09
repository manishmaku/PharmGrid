import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
  type UserCredential,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import { activeFirebaseConfig, isFirebaseConfigured } from './firebaseConfig';

export { isFirebaseConfigured };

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

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let initErrorMessage: string | null = null;

if (isFirebaseConfigured && activeFirebaseConfig) {
  try {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(activeFirebaseConfig);
    authInstance = getAuth(appInstance);
    const databaseId =
      activeFirebaseConfig.firestoreDatabaseId &&
      activeFirebaseConfig.firestoreDatabaseId !== '(default)'
        ? activeFirebaseConfig.firestoreDatabaseId
        : undefined;
    try {
      dbInstance = initializeFirestore(
        appInstance,
        { experimentalAutoDetectLongPolling: true },
        databaseId,
      );
    } catch {
      dbInstance = databaseId
        ? getFirestore(appInstance, databaseId)
        : getFirestore(appInstance);
    }
  } catch (err) {
    initErrorMessage =
      err instanceof Error ? err.message : 'Unable to initialize Firebase client configuration.';
    appInstance = null;
    authInstance = null;
    dbInstance = null;
  }
}

export const firebaseApp = appInstance;
export const auth = authInstance;
export const db = dbInstance;

export function getFirebaseInitError(): string | null {
  return initErrorMessage;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  currentUserOverride?: Auth['currentUser'] | null,
): never {
  const currentUser =
    currentUserOverride !== undefined ? currentUserOverride : (auth?.currentUser ?? null);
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
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function isUnreachableFirestoreError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('the client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('api-key-not-valid') ||
    msg.includes('invalid-api-key') ||
    msg.includes('network-request-failed')
  );
}

export async function verifyFirestoreConnection(
  targetDb: Firestore | null = db,
  probeFn: (database: Firestore) => Promise<unknown> = (database) =>
    getDocFromServer(doc(database, 'test', 'connection')),
  onLineOverride?: boolean,
): Promise<string | null> {
  if (initErrorMessage) return initErrorMessage;
  if (!targetDb) return null;
  const isOnline =
    onLineOverride !== undefined
      ? onLineOverride
      : typeof navigator === 'undefined' || navigator.onLine !== false;
  if (!isOnline) {
    return null;
  }
  try {
    await probeFn(targetDb);
    return null;
  } catch (error) {
    if (isUnreachableFirestoreError(error)) {
      initErrorMessage =
        'Cloud Firestore could not be reached. Verify your Firebase web settings or continue using Local Mode.';
      console.warn(initErrorMessage);
      return initErrorMessage;
    }
    return null;
  }
}

if (typeof window !== 'undefined' && db) {
  void verifyFirestoreConnection().catch(() => {});
}

export async function signInWithGooglePopup(
  authOverride: Auth | null = auth,
  popupFn: typeof signInWithPopup = signInWithPopup,
): Promise<UserCredential> {
  if (!authOverride) {
    throw new Error('Firebase Auth is not configured in this environment.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return popupFn(authOverride, provider);
}

export async function signOutStaff(
  authOverride: Auth | null = auth,
  signOutFn: typeof signOut = signOut,
): Promise<void> {
  if (!authOverride) return;
  await signOutFn(authOverride);
}
