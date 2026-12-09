import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { isFirebaseConfigured } from '../lib/firebaseConfig';
import type { WorkspaceMetadata } from '../services/workspaceMappers';
import type {
  AuditLogEntry,
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
  SeasonCondition,
} from '../types/supply';

interface UseCloudWorkspaceCallbacks {
  getSnapshotForSeed: () => {
    name: string;
    seasonId: SeasonCondition;
    simulatedDay: number;
    globalSafetyBufferDays: number;
    agentEnabled: boolean;
    facilities: Facility[];
    medicines: Medicine[];
    batches: InventoryBatch[];
    consumption: ConsumptionRecord[];
  };
  applyRemoteWorkspace: (ws: WorkspaceMetadata) => void;
  applyRemoteFacilities: (items: Facility[]) => void;
  applyRemoteMedicines: (items: Medicine[]) => void;
  applyRemoteBatches: (items: InventoryBatch[], recalled: string[]) => void;
  applyRemoteConsumption: (rates: ConsumptionRecord[]) => void;
  applyRemoteAuditLogs: (logs: AuditLogEntry[]) => void;
}

const defaultLoadCloudSync = () => import('../services/clinicCloudSync');
const defaultLoadFirebaseAuth = () => import('../lib/firebase');

export interface UseCloudWorkspaceDeps {
  isConfigured?: boolean;
  loadCloudSync?: () => Promise<typeof import('../services/clinicCloudSync')>;
  loadFirebaseAuth?: () => Promise<typeof import('../lib/firebase')>;
  loadAuthModule?: () => Promise<Pick<typeof import('firebase/auth'), 'onAuthStateChanged'>>;
}

export function useCloudWorkspace(
  callbacks: UseCloudWorkspaceCallbacks,
  deps: UseCloudWorkspaceDeps = {},
) {
  const configured = deps.isConfigured ?? isFirebaseConfigured;
  const loadCloudSync = deps.loadCloudSync ?? defaultLoadCloudSync;
  const loadFirebaseAuth = deps.loadFirebaseAuth ?? defaultLoadFirebaseAuth;
  const loadAuthModule = deps.loadAuthModule ?? (() => import('firebase/auth'));

  const [authReady, setAuthReady] = useState(!configured);
  const [user, setUser] = useState<User | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [workspaceMeta, setWorkspaceMeta] = useState<WorkspaceMetadata | null>(null);
  const [memberCount, setMemberCount] = useState<number>(1);
  const [myRole, setMyRole] = useState<'director' | 'pharmacist'>('pharmacist');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) {
      setAuthReady(true);
      return;
    }
    let cancelled = false;
    let unsubAuth: (() => void) | undefined;

    void (async () => {
      try {
        const [{ onAuthStateChanged }, { auth, getFirebaseInitError, verifyFirestoreConnection }, cloudSync] =
          await Promise.all([
            loadAuthModule(),
            loadFirebaseAuth(),
            loadCloudSync(),
          ]);
        if (cancelled) return;
        const initErr = getFirebaseInitError() || (await verifyFirestoreConnection());
        if (initErr && !cancelled) {
          setCloudError(initErr);
        }
        if (!auth) {
          setAuthReady(true);
          return;
        }
        unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
          setUser(nextUser);
          setAuthReady(true);
          if (!nextUser) {
            setActiveWorkspaceId(null);
            setWorkspaceMeta(null);
            return;
          }
          try {
            await cloudSync.upsertPrivateUserProfile(nextUser);
            const savedWsId = await cloudSync.loadDefaultWorkspaceId(nextUser.uid);
            if (savedWsId) {
              setActiveWorkspaceId(savedWsId);
            }
          } catch (err) {
            setCloudError(err instanceof Error ? err.message : 'Unable to load clinic profile.');
          }
        });
      } catch (err) {
        if (!cancelled) {
          setAuthReady(true);
          setCloudError(err instanceof Error ? err.message : 'Unable to start cloud sync.');
        }
      }
    })();

    return () => {
      cancelled = true;
      unsubAuth?.();
    };
  }, [configured, loadAuthModule, loadCloudSync, loadFirebaseAuth]);

  useEffect(() => {
    if (!configured || !authReady || !user || !activeWorkspaceId) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    void loadCloudSync().then((cloudSync) => {
      if (cancelled) return;
      unsubscribe = cloudSync.subscribeSharedWorkspace(activeWorkspaceId, user.uid, {
        onWorkspace: (ws) => {
          setWorkspaceMeta(ws);
          callbacks.applyRemoteWorkspace(ws);
        },
        onFacilities: callbacks.applyRemoteFacilities,
        onMedicines: callbacks.applyRemoteMedicines,
        onBatches: callbacks.applyRemoteBatches,
        onConsumption: callbacks.applyRemoteConsumption,
        onAuditLogs: callbacks.applyRemoteAuditLogs,
        onMembersInfo: (count, role) => {
          setMemberCount(count);
          setMyRole(role);
        },
      });
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
    // Subscribe strictly on auth readiness, authenticated user, and selected workspace ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, activeWorkspaceId]);

  const handleSignIn = useCallback(async () => {
    if (!configured) return;
    setCloudBusy(true);
    setCloudError(null);
    try {
      const { signInWithGooglePopup } = await loadFirebaseAuth();
      await signInWithGooglePopup();
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setCloudBusy(false);
    }
  }, [configured, loadFirebaseAuth]);

  const handleSignOut = useCallback(async () => {
    if (!configured) return;
    setCloudBusy(true);
    setCloudError(null);
    try {
      const { signOutStaff } = await loadFirebaseAuth();
      await signOutStaff();
      setActiveWorkspaceId(null);
      setWorkspaceMeta(null);
    } finally {
      setCloudBusy(false);
    }
  }, [configured, loadFirebaseAuth]);

  const handleCreateSharedGrid = useCallback(
    async (gridName: string) => {
      if (!user || !configured) return;
      setCloudBusy(true);
      setCloudError(null);
      try {
        const seed = callbacks.getSnapshotForSeed();
        const { createSharedWorkspace } = await loadCloudSync();
        const { workspaceId } = await createSharedWorkspace({
          user,
          ...seed,
          name: gridName.trim() || seed.name,
        });
        setActiveWorkspaceId(workspaceId);
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Unable to start shared clinic grid.');
      } finally {
        setCloudBusy(false);
      }
    },
    [user, configured, callbacks, loadCloudSync],
  );

  const handleJoinSharedGrid = useCallback(
    async (workspaceIdInput: string, joinCodeInput: string) => {
      if (!user || !configured) return;
      setCloudBusy(true);
      setCloudError(null);
      try {
        const { joinSharedWorkspace } = await loadCloudSync();
        const wsId = await joinSharedWorkspace({
          user,
          workspaceId: workspaceIdInput,
          joinCode: joinCodeInput,
        });
        setActiveWorkspaceId(wsId);
      } catch {
        setCloudError('Invalid Workspace ID or Join Code.');
      } finally {
        setCloudBusy(false);
      }
    },
    [user, configured, loadCloudSync],
  );

  const pushWorkspacePatch = useCallback(
    (patch: Partial<Pick<WorkspaceMetadata, 'seasonId' | 'simulatedDay' | 'globalSafetyBufferDays' | 'agentEnabled'>>) => {
      if (!activeWorkspaceId || !user) return;
      void loadCloudSync().then((m) => m.syncWorkspaceSettings(activeWorkspaceId, patch)).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushBatchChange = useCallback(
    (batch: InventoryBatch, recalled = false) => {
      if (!activeWorkspaceId || !user) return;
      void loadCloudSync().then((m) => m.syncBatchUpsert(activeWorkspaceId, user.uid, batch, recalled)).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushBatchQty = useCallback(
    (batchId: string, patch: { quantity?: number; daysUntilExpiry?: number; recalled?: boolean }) => {
      if (!activeWorkspaceId || !user) return;
      void loadCloudSync().then((m) => m.syncBatchQtyOrRecall(activeWorkspaceId, user.uid, batchId, patch)).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushConsumptionChange = useCallback(
    (facilityId: string, medicineId: string, dailyBurnRate: number) => {
      if (!activeWorkspaceId || !user) return;
      void loadCloudSync()
        .then((m) => m.syncDailyConsumption(activeWorkspaceId, user.uid, facilityId, medicineId, dailyBurnRate))
        .catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushAuditEntry = useCallback(
    (entry: AuditLogEntry, simulatedDay: number) => {
      if (!activeWorkspaceId || !user) return;
      void loadCloudSync().then((m) => m.syncAuditEntry(activeWorkspaceId, user.uid, entry, simulatedDay)).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushFacilityCreate = useCallback(
    (fac: Facility, createdBatches: InventoryBatch[], createdConsumption: ConsumptionRecord[]) => {
      if (!activeWorkspaceId || !user) return;
      void loadCloudSync()
        .then((m) => m.syncFacilityCreate(activeWorkspaceId, user.uid, fac, createdBatches, createdConsumption))
        .catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushMedicineCreate = useCallback(
    (med: Medicine, createdBatches: InventoryBatch[], createdConsumption: ConsumptionRecord[]) => {
      if (!activeWorkspaceId || !user) return;
      void loadCloudSync()
        .then((m) => m.syncMedicineCreate(activeWorkspaceId, user.uid, med, createdBatches, createdConsumption))
        .catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  return {
    isConfigured: configured,
    authReady,
    user,
    activeWorkspaceId,
    workspaceMeta,
    memberCount,
    myRole,
    cloudBusy,
    cloudError,
    handleSignIn,
    handleSignOut,
    handleCreateSharedGrid,
    handleJoinSharedGrid,
    leaveSharedGrid: () => {
      setActiveWorkspaceId(null);
      setWorkspaceMeta(null);
    },
    pushWorkspacePatch,
    pushBatchChange,
    pushBatchQty,
    pushConsumptionChange,
    pushAuditEntry,
    pushFacilityCreate,
    pushMedicineCreate,
  };
}
