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

export function isValidFirebaseSetting(val: unknown, kind: 'projectId' | 'apiKey'): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || /^(MY_|YOUR_|REPLACE_|PLACEHOLDER|remixed-project-id)/i.test(trimmed)) {
    return false;
  }
  if (kind === 'projectId') {
    return /^[a-z0-9-]{4,64}$/.test(trimmed);
  }
  return trimmed.length >= 16 && !/\s|["']/.test(trimmed);
}

export function normalizeFirebaseClientConfig(
  candidate: Partial<FirebaseClientConfig> | null | undefined,
): FirebaseClientConfig | null {
  if (!candidate) return null;
  if (!isValidFirebaseSetting(candidate.projectId, 'projectId')) return null;
  if (!isValidFirebaseSetting(candidate.apiKey, 'apiKey')) return null;
  const projectId = candidate.projectId.trim();
  const apiKey = candidate.apiKey.trim();
  const dbId = (candidate.firestoreDatabaseId || '(default)').trim() || '(default)';
  return {
    projectId,
    apiKey,
    firestoreDatabaseId: dbId,
    appId: candidate.appId?.trim() || undefined,
    authDomain: candidate.authDomain?.trim() || `${projectId}.firebaseapp.com`,
    storageBucket: candidate.storageBucket?.trim() || `${projectId}.firebasestorage.app`,
    messagingSenderId: candidate.messagingSenderId?.trim() || undefined,
  };
}

export function readFirebaseClientConfig(): FirebaseClientConfig | null {
  const buildInjected =
    typeof __PHARMGRID_FIREBASE_CONFIG__ !== 'undefined' ? __PHARMGRID_FIREBASE_CONFIG__ : null;
  const normalizedBuild = normalizeFirebaseClientConfig(buildInjected);
  if (normalizedBuild) {
    return normalizedBuild;
  }

  const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  if (!metaEnv) return null;

  return normalizeFirebaseClientConfig({
    projectId: metaEnv.VITE_FIREBASE_PROJECT_ID,
    apiKey: metaEnv.VITE_FIREBASE_API_KEY,
    firestoreDatabaseId: metaEnv.VITE_FIREBASE_DATABASE_ID,
    appId: metaEnv.VITE_FIREBASE_APP_ID,
    authDomain: metaEnv.VITE_FIREBASE_AUTH_DOMAIN,
    storageBucket: metaEnv.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID,
  });
}

const resolvedConfig = readFirebaseClientConfig();

export const isFirebaseConfigured = Boolean(resolvedConfig);

export const activeFirebaseConfig = isFirebaseConfigured ? resolvedConfig : null;
