import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  isFirebaseConfigured,
  signInWithGooglePopup,
  signOutStaff,
} from '../lib/firebase';
import {
  createSharedWorkspace,
  joinSharedWorkspace,
  loadDefaultWorkspaceId,
  subscribeSharedWorkspace,
  syncAuditEntry,
  syncBatchQtyOrRecall,
  syncBatchUpsert,
  syncDailyConsumption,
  syncFacilityCreate,
  syncMedicineCreate,
  syncWorkspaceSettings,
  upsertPrivateUserProfile,
  type WorkspaceMetadata,
} from '../services/clinicCloudSync';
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

export function useCloudWorkspace(callbacks: UseCloudWorkspaceCallbacks) {
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured || !auth);
  const [user, setUser] = useState<User | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [workspaceMeta, setWorkspaceMeta] = useState<WorkspaceMetadata | null>(null);
  const [memberCount, setMemberCount] = useState<number>(1);
  const [myRole, setMyRole] = useState<'director' | 'pharmacist'>('pharmacist');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setActiveWorkspaceId(null);
        setWorkspaceMeta(null);
        return;
      }
      try {
        await upsertPrivateUserProfile(nextUser);
        const savedWsId = await loadDefaultWorkspaceId(nextUser.uid);
        if (savedWsId) {
          setActiveWorkspaceId(savedWsId);
        }
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Unable to load clinic profile.');
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !activeWorkspaceId) return;
    const unsubscribe = subscribeSharedWorkspace(activeWorkspaceId, user.uid, {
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
    return unsubscribe;
    // Subscribe strictly on auth readiness, authenticated user, and selected workspace ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, activeWorkspaceId]);

  const handleSignIn = useCallback(async () => {
    setCloudBusy(true);
    setCloudError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setCloudBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setCloudBusy(true);
    setCloudError(null);
    try {
      await signOutStaff();
      setActiveWorkspaceId(null);
      setWorkspaceMeta(null);
    } finally {
      setCloudBusy(false);
    }
  }, []);

  const handleCreateSharedGrid = useCallback(
    async (gridName: string) => {
      if (!user) return;
      setCloudBusy(true);
      setCloudError(null);
      try {
        const seed = callbacks.getSnapshotForSeed();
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
    [user, callbacks],
  );

  const handleJoinSharedGrid = useCallback(
    async (workspaceIdInput: string, joinCodeInput: string) => {
      if (!user) return;
      setCloudBusy(true);
      setCloudError(null);
      try {
        const wsId = await joinSharedWorkspace({
          user,
          workspaceId: workspaceIdInput,
          joinCode: joinCodeInput,
        });
        setActiveWorkspaceId(wsId);
      } catch (err) {
        setCloudError('Invalid Workspace ID or Join Code.');
      } finally {
        setCloudBusy(false);
      }
    },
    [user],
  );

  const pushWorkspacePatch = useCallback(
    (patch: Parameters<typeof syncWorkspaceSettings>[1]) => {
      if (!activeWorkspaceId || !user) return;
      void syncWorkspaceSettings(activeWorkspaceId, patch).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushBatchChange = useCallback(
    (batch: InventoryBatch, recalled = false) => {
      if (!activeWorkspaceId || !user) return;
      void syncBatchUpsert(activeWorkspaceId, user.uid, batch, recalled).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushBatchQty = useCallback(
    (batchId: string, patch: { quantity?: number; daysUntilExpiry?: number; recalled?: boolean }) => {
      if (!activeWorkspaceId || !user) return;
      void syncBatchQtyOrRecall(activeWorkspaceId, user.uid, batchId, patch).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushConsumptionChange = useCallback(
    (facilityId: string, medicineId: string, dailyBurnRate: number) => {
      if (!activeWorkspaceId || !user) return;
      void syncDailyConsumption(activeWorkspaceId, user.uid, facilityId, medicineId, dailyBurnRate).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushAuditEntry = useCallback(
    (entry: AuditLogEntry, simulatedDay: number) => {
      if (!activeWorkspaceId || !user) return;
      void syncAuditEntry(activeWorkspaceId, user.uid, entry, simulatedDay).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushFacilityCreate = useCallback(
    (fac: Facility, createdBatches: InventoryBatch[], createdConsumption: ConsumptionRecord[]) => {
      if (!activeWorkspaceId || !user) return;
      void syncFacilityCreate(activeWorkspaceId, user.uid, fac, createdBatches, createdConsumption).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  const pushMedicineCreate = useCallback(
    (med: Medicine, createdBatches: InventoryBatch[], createdConsumption: ConsumptionRecord[]) => {
      if (!activeWorkspaceId || !user) return;
      void syncMedicineCreate(activeWorkspaceId, user.uid, med, createdBatches, createdConsumption).catch(() => {});
    },
    [activeWorkspaceId, user],
  );

  return {
    isConfigured: isFirebaseConfigured,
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
