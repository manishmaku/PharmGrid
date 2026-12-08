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
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clampNum,
  clampStr,
  generateJoinCode,
  mapRemoteAuditLog,
  mapRemoteBatches,
  mapRemoteConsumption,
  mapRemoteFacility,
  mapRemoteMedicine,
  mapRemoteWorkspace,
  safeId,
  type WorkspaceMetadata,
} from './workspaceMappers';
import type {
  AuditLogEntry,
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
  SeasonCondition,
} from '../types/supply';

export { generateJoinCode, type WorkspaceMetadata };

export async function upsertPrivateUserProfile(user: User, defaultWorkspaceId?: string): Promise<void> {
  if (!db || !user.uid) return;
  const path = `users/${user.uid}/private/profile`;
  const ref = doc(db, 'users', user.uid, 'private', 'profile');
  try {
    const snap = await getDoc(ref);
    const displayName = clampStr(user.displayName || user.email || 'Clinic Staff', 1, 120, 'Clinic Staff');
    const email = clampStr(user.email || 'staff@clinic.local', 3, 200, 'staff@clinic.local');
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        ...(defaultWorkspaceId ? { defaultWorkspaceId: safeId(defaultWorkspaceId, 'WS') } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        ...(defaultWorkspaceId ? { defaultWorkspaceId: safeId(defaultWorkspaceId, 'WS') } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadDefaultWorkspaceId(uid: string): Promise<string | null> {
  if (!db || !uid) return null;
  const path = `users/${uid}/private/profile`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (!snap.exists()) return null;
    const data = snap.data() as { defaultWorkspaceId?: string };
    return typeof data.defaultWorkspaceId === 'string' ? data.defaultWorkspaceId : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createSharedWorkspace(input: {
  user: User;
  name: string;
  seasonId: SeasonCondition;
  simulatedDay: number;
  globalSafetyBufferDays: number;
  agentEnabled: boolean;
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  consumption: ConsumptionRecord[];
}): Promise<{ workspaceId: string; joinCode: string }> {
  if (!db) throw new Error('Firestore is unavailable.');
  const wsId = safeId(`WS-${input.user.uid.slice(0, 8)}-${Date.now().toString(36)}`, 'WS');
  const joinCode = generateJoinCode();
  const displayName = clampStr(input.user.displayName || input.user.email || 'Director', 1, 120, 'Director');

  const path = `workspaces/${wsId}`;
  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'workspaces', wsId), {
      name: clampStr(input.name, 2, 120, 'Shared Clinic Network'),
      ownerId: input.user.uid,
      joinCode,
      seasonId: input.seasonId,
      simulatedDay: clampNum(Math.round(input.simulatedDay), 0, 365),
      globalSafetyBufferDays: clampNum(Math.round(input.globalSafetyBufferDays), 5, 30),
      agentEnabled: Boolean(input.agentEnabled),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', wsId, 'members', input.user.uid), {
      uid: input.user.uid,
      displayName,
      role: 'director',
      inviteCode: joinCode,
      addedBy: input.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const fac of input.facilities.slice(0, 20)) {
      batch.set(doc(db, 'workspaces', wsId, 'facilities', safeId(fac.id, 'FAC')), {
        code: clampStr(fac.code, 1, 60, fac.id),
        name: clampStr(fac.name, 1, 120, fac.code),
        coldChainCapable: Boolean(fac.coldChainCapable),
        ownerId: input.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const med of input.medicines.slice(0, 50)) {
      batch.set(doc(db, 'workspaces', wsId, 'medicines', safeId(med.id, 'MED')), {
        name: clampStr(med.name, 1, 140, 'Medicine'),
        unit: clampStr(med.unit, 1, 32, 'units'),
        storage: med.storage === '2-8°C Refrigerated' ? '2-8°C Refrigerated' : '15-25°C Ambient',
        safetyBufferDays: clampNum(Math.round(med.safetyBufferDays), 5, 30),
        unitCostUsd: clampNum(med.unitCostUsd, 0, 50000),
        leadTimeDays: clampNum(Math.round(med.leadTimeDays), 1, 60),
        ownerId: input.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const item of input.batches.slice(0, 120)) {
      batch.set(doc(db, 'workspaces', wsId, 'batches', safeId(item.id, 'BAT')), {
        facilityId: safeId(item.facilityId, 'FAC'),
        medicineId: safeId(item.medicineId, 'MED'),
        lotNumber: clampStr(item.lotNumber, 1, 64, 'LOT-1'),
        quantity: clampNum(Math.round(item.quantity), 0, 100000),
        daysUntilExpiry: clampNum(Math.round(item.daysUntilExpiry), -365, 3650),
        recalled: false,
        updatedBy: input.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const rate of input.consumption.slice(0, 120)) {
      const recId = safeId(`${rate.facilityId}__${rate.medicineId}`, 'CON');
      batch.set(doc(db, 'workspaces', wsId, 'consumption', recId), {
        facilityId: safeId(rate.facilityId, 'FAC'),
        medicineId: safeId(rate.medicineId, 'MED'),
        dailyBurnRate: clampNum(rate.dailyBurnRate, 0.1, 500),
        updatedBy: input.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await upsertPrivateUserProfile(input.user, wsId);
    return { workspaceId: wsId, joinCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function joinSharedWorkspace(input: {
  user: User;
  workspaceId: string;
  joinCode: string;
}): Promise<string> {
  if (!db) throw new Error('Firestore is unavailable.');
  const wsId = safeId(input.workspaceId.trim(), 'WS');
  const cleanCode = input.joinCode.trim().toUpperCase();
  if (!/^[A-Z0-9\-]{6,32}$/.test(cleanCode)) {
    throw new Error('Join code must be 6–32 letters or numbers.');
  }
  const path = `workspaces/${wsId}/members/${input.user.uid}`;
  try {
    const memberRef = doc(db, 'workspaces', wsId, 'members', input.user.uid);
    const existingSnap = await getDoc(memberRef);
    if (!existingSnap.exists()) {
      await setDoc(memberRef, {
        uid: input.user.uid,
        displayName: clampStr(input.user.displayName || input.user.email || 'Pharmacist', 1, 120, 'Pharmacist'),
        role: 'pharmacist',
        inviteCode: cleanCode,
        addedBy: input.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await upsertPrivateUserProfile(input.user, wsId);
    return wsId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeSharedWorkspace(
  workspaceId: string,
  userUid: string,
  callbacks: {
    onWorkspace: (ws: WorkspaceMetadata) => void;
    onFacilities: (facilities: Facility[]) => void;
    onMedicines: (medicines: Medicine[]) => void;
    onBatches: (batches: InventoryBatch[], recalledLots: string[]) => void;
    onConsumption: (rates: ConsumptionRecord[]) => void;
    onAuditLogs: (logs: AuditLogEntry[]) => void;
    onMembersInfo: (count: number, myRole: 'director' | 'pharmacist') => void;
  },
): () => void {
  if (!db) return () => {};
  const firestore = db;
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      doc(firestore, 'workspaces', workspaceId),
      (snap) => {
        if (snap.exists()) callbacks.onWorkspace(mapRemoteWorkspace(snap.id, snap.data()));
      },
      (err) => handleFirestoreError(err, OperationType.GET, `workspaces/${workspaceId}`),
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'workspaces', workspaceId, 'members'), limit(50)),
      (snap) => {
        let myRole: 'director' | 'pharmacist' = 'pharmacist';
        for (const docSnap of snap.docs) {
          if (docSnap.id === userUid) {
            myRole = docSnap.data().role === 'director' ? 'director' : 'pharmacist';
          }
        }
        callbacks.onMembersInfo(snap.size, myRole);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/members`),
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'workspaces', workspaceId, 'facilities'), limit(25)),
      (snap) => {
        const items = snap.docs.map((d) => mapRemoteFacility(d.id, d.data()));
        if (items.length > 0) callbacks.onFacilities(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/facilities`),
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'workspaces', workspaceId, 'medicines'), limit(50)),
      (snap) => {
        const items = snap.docs.map((d) => mapRemoteMedicine(d.id, d.data()));
        if (items.length > 0) callbacks.onMedicines(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/medicines`),
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'workspaces', workspaceId, 'batches'), limit(150)),
      (snap) => {
        const mapped = mapRemoteBatches(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
        callbacks.onBatches(mapped.batches, mapped.recalledLots);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/batches`),
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'workspaces', workspaceId, 'consumption'), limit(150)),
      (snap) => {
        callbacks.onConsumption(snap.docs.map((d) => mapRemoteConsumption(d.data())));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/consumption`),
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'workspaces', workspaceId, 'auditLogs'), where('simulatedDay', '>=', 0), limit(30)),
      (snap) => {
        callbacks.onAuditLogs(snap.docs.map((d) => mapRemoteAuditLog(d.id, d.data())));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/auditLogs`),
    ),
  );

  return () => {
    for (const u of unsubs) u();
  };
}

export async function syncWorkspaceSettings(
  workspaceId: string,
  patch: Partial<Pick<WorkspaceMetadata, 'seasonId' | 'simulatedDay' | 'globalSafetyBufferDays' | 'agentEnabled'>>,
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId), { ...patch, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}`);
  }
}

export async function syncBatchQtyOrRecall(
  workspaceId: string,
  userUid: string,
  batchId: string,
  patch: { quantity?: number; daysUntilExpiry?: number; recalled?: boolean },
): Promise<void> {
  if (!db) return;
  const cleanBatchId = safeId(batchId, 'BAT');
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'batches', cleanBatchId), {
      ...patch,
      updatedBy: userUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/batches/${cleanBatchId}`);
  }
}

export async function syncBatchUpsert(
  workspaceId: string,
  userUid: string,
  batch: InventoryBatch,
  recalled = false,
): Promise<void> {
  if (!db) return;
  const cleanBatchId = safeId(batch.id, 'BAT');
  const path = `workspaces/${workspaceId}/batches/${cleanBatchId}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId, 'batches', cleanBatchId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        quantity: clampNum(Math.round(batch.quantity), 0, 100000),
        daysUntilExpiry: clampNum(Math.round(batch.daysUntilExpiry), -365, 3650),
        recalled,
        updatedBy: userUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        facilityId: safeId(batch.facilityId, 'FAC'),
        medicineId: safeId(batch.medicineId, 'MED'),
        lotNumber: clampStr(batch.lotNumber, 1, 64, 'LOT-1'),
        quantity: clampNum(Math.round(batch.quantity), 0, 100000),
        daysUntilExpiry: clampNum(Math.round(batch.daysUntilExpiry), -365, 3650),
        recalled,
        updatedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDailyConsumption(
  workspaceId: string,
  userUid: string,
  facilityId: string,
  medicineId: string,
  dailyBurnRate: number,
): Promise<void> {
  if (!db) return;
  const recId = safeId(`${facilityId}__${medicineId}`, 'CON');
  const path = `workspaces/${workspaceId}/consumption/${recId}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId, 'consumption', recId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        dailyBurnRate: clampNum(dailyBurnRate, 0.1, 500),
        updatedBy: userUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        facilityId: safeId(facilityId, 'FAC'),
        medicineId: safeId(medicineId, 'MED'),
        dailyBurnRate: clampNum(dailyBurnRate, 0.1, 500),
        updatedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncFacilityCreate(
  workspaceId: string,
  userUid: string,
  fac: Facility,
  createdBatches: InventoryBatch[],
  createdConsumption: ConsumptionRecord[],
): Promise<void> {
  if (!db) return;
  const facId = safeId(fac.id, 'FAC');
  const path = `workspaces/${workspaceId}/facilities/${facId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'facilities', facId), {
      code: clampStr(fac.code, 1, 60, fac.id),
      name: clampStr(fac.name, 1, 120, fac.code),
      coldChainCapable: Boolean(fac.coldChainCapable),
      ownerId: userUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const item of createdBatches.slice(0, 50)) {
      batch.set(doc(db, 'workspaces', workspaceId, 'batches', safeId(item.id, 'BAT')), {
        facilityId: safeId(item.facilityId, 'FAC'),
        medicineId: safeId(item.medicineId, 'MED'),
        lotNumber: clampStr(item.lotNumber, 1, 64, 'LOT-1'),
        quantity: clampNum(Math.round(item.quantity), 0, 100000),
        daysUntilExpiry: clampNum(Math.round(item.daysUntilExpiry), -365, 3650),
        recalled: false,
        updatedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const rate of createdConsumption.slice(0, 50)) {
      const recId = safeId(`${rate.facilityId}__${rate.medicineId}`, 'CON');
      batch.set(doc(db, 'workspaces', workspaceId, 'consumption', recId), {
        facilityId: safeId(rate.facilityId, 'FAC'),
        medicineId: safeId(rate.medicineId, 'MED'),
        dailyBurnRate: clampNum(rate.dailyBurnRate, 0.1, 500),
        updatedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncMedicineCreate(
  workspaceId: string,
  userUid: string,
  med: Medicine,
  createdBatches: InventoryBatch[],
  createdConsumption: ConsumptionRecord[],
): Promise<void> {
  if (!db) return;
  const medId = safeId(med.id, 'MED');
  const path = `workspaces/${workspaceId}/medicines/${medId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'medicines', medId), {
      name: clampStr(med.name, 1, 140, 'Medicine'),
      unit: clampStr(med.unit, 1, 32, 'units'),
      storage: med.storage === '2-8°C Refrigerated' ? '2-8°C Refrigerated' : '15-25°C Ambient',
      safetyBufferDays: clampNum(Math.round(med.safetyBufferDays), 5, 30),
      unitCostUsd: clampNum(med.unitCostUsd, 0, 50000),
      leadTimeDays: clampNum(Math.round(med.leadTimeDays), 1, 60),
      ownerId: userUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const item of createdBatches.slice(0, 50)) {
      batch.set(doc(db, 'workspaces', workspaceId, 'batches', safeId(item.id, 'BAT')), {
        facilityId: safeId(item.facilityId, 'FAC'),
        medicineId: safeId(item.medicineId, 'MED'),
        lotNumber: clampStr(item.lotNumber, 1, 64, 'LOT-1'),
        quantity: clampNum(Math.round(item.quantity), 0, 100000),
        daysUntilExpiry: clampNum(Math.round(item.daysUntilExpiry), -365, 3650),
        recalled: false,
        updatedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const rate of createdConsumption.slice(0, 50)) {
      const recId = safeId(`${rate.facilityId}__${rate.medicineId}`, 'CON');
      batch.set(doc(db, 'workspaces', workspaceId, 'consumption', recId), {
        facilityId: safeId(rate.facilityId, 'FAC'),
        medicineId: safeId(rate.medicineId, 'MED'),
        dailyBurnRate: clampNum(rate.dailyBurnRate, 0.1, 500),
        updatedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncAuditEntry(
  workspaceId: string,
  userUid: string,
  entry: AuditLogEntry,
  simulatedDay: number,
): Promise<void> {
  if (!db) return;
  const logId = safeId(entry.id, 'AUD');
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'auditLogs', logId), {
      actor: clampStr(entry.actor, 1, 64, 'Staff'),
      actionType: clampStr(entry.actionType, 1, 64, 'simulation_updated'),
      summary: clampStr(entry.summary, 1, 240, 'Updated stock'),
      simulatedDay: clampNum(Math.round(simulatedDay), 0, 365),
      authorUid: userUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}/auditLogs/${logId}`);
  }
}
