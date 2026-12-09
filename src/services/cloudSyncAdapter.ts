import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export interface CloudDocSnap {
  id: string;
  exists: () => boolean;
  data: () => Record<string, unknown>;
}

export interface CloudQueryDoc {
  id: string;
  data: () => Record<string, unknown>;
}

export interface CloudQuerySnap {
  size: number;
  docs: CloudQueryDoc[];
}

export interface CloudWriteBatch {
  set: (ref: unknown, data: Record<string, unknown>) => void;
  commit: () => Promise<void>;
}

export interface CloudFirestoreClient {
  isAvailable: () => boolean;
  docRef: (...segments: string[]) => unknown;
  collectionQuery: (segments: string[], maxItems: number, minSimulatedDay?: number) => unknown;
  getDoc: (ref: unknown) => Promise<CloudDocSnap>;
  setDoc: (ref: unknown, data: Record<string, unknown>) => Promise<void>;
  updateDoc: (ref: unknown, data: Record<string, unknown>) => Promise<void>;
  createBatch: () => CloudWriteBatch;
  subscribeDoc: (
    ref: unknown,
    onNext: (snap: CloudDocSnap) => void,
    onError: (err: unknown) => void,
  ) => Unsubscribe;
  subscribeQuery: (
    q: unknown,
    onNext: (snap: CloudQuerySnap) => void,
    onError: (err: unknown) => void,
  ) => Unsubscribe;
  serverTime: () => unknown;
  reportError: (error: unknown, op: OperationType, path: string | null) => never;
}

export function getLiveFirestoreClient(): CloudFirestoreClient {
  return {
    isAvailable: () => Boolean(db),
    docRef: (...segments: string[]) => {
      if (!db) throw new Error('Firestore is unavailable.');
      return doc(db, segments[0], ...segments.slice(1));
    },
    collectionQuery: (segments: string[], maxItems: number, minSimulatedDay?: number) => {
      if (!db) throw new Error('Firestore is unavailable.');
      const colRef = collection(db, segments[0], ...segments.slice(1));
      if (typeof minSimulatedDay === 'number') {
        return query(colRef, where('simulatedDay', '>=', minSimulatedDay), limit(maxItems));
      }
      return query(colRef, limit(maxItems));
    },
    getDoc: async (ref) => {
      const snap = await getDoc(ref as Parameters<typeof getDoc>[0]);
      return {
        id: snap.id,
        exists: () => snap.exists(),
        data: () => (snap.data() ?? {}) as Record<string, unknown>,
      };
    },
    setDoc: (ref, data) => setDoc(ref as Parameters<typeof setDoc>[0], data),
    updateDoc: (ref, data) => updateDoc(ref as Parameters<typeof updateDoc>[0], data),
    createBatch: () => {
      if (!db) throw new Error('Firestore is unavailable.');
      const batch = writeBatch(db);
      return {
        set: (ref, data) => batch.set(ref as Parameters<typeof batch.set>[0], data),
        commit: () => batch.commit(),
      };
    },
    subscribeDoc: (ref, onNext, onError) =>
      onSnapshot(
        ref as Parameters<typeof doc>[0] extends never ? never : Parameters<typeof onSnapshot>[0],
        (snap) => {
          const d = snap as unknown as { id: string; exists: () => boolean; data: () => Record<string, unknown> };
          onNext({
            id: d.id,
            exists: () => d.exists(),
            data: () => d.data() ?? {},
          });
        },
        onError,
      ),
    subscribeQuery: (q, onNext, onError) =>
      onSnapshot(
        q as Parameters<typeof onSnapshot>[0],
        (snap) => {
          const qs = snap as unknown as { size: number; docs: CloudQueryDoc[] };
          onNext({
            size: qs.size,
            docs: qs.docs.map((d) => ({ id: d.id, data: () => d.data() })),
          });
        },
        onError,
      ),
    serverTime: () => serverTimestamp(),
    reportError: (error, op, path) => handleFirestoreError(error, op, path),
  };
}
