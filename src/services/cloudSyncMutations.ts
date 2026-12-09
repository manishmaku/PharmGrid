import type { User } from 'firebase/auth';
import { OperationType } from '../lib/firebase';
import {
  clampNum,
  clampStr,
  generateJoinCode,
  safeId,
  toBatchPayload,
  toConsumptionPayload,
  toFacilityPayload,
  toMedicinePayload,
  type WorkspaceMetadata,
} from './workspaceMappers';
import {
  getLiveFirestoreClient,
  type CloudFirestoreClient,
  type CloudWriteBatch,
} from './cloudSyncAdapter';
import type {
  AuditLogEntry,
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
  SeasonCondition,
} from '../types/supply';

function appendBatchesAndConsumptionToBatch(
  client: CloudFirestoreClient,
  batch: CloudWriteBatch,
  workspaceId: string,
  userUid: string,
  items: InventoryBatch[],
  rates: ConsumptionRecord[],
  maxItems: number,
) {
  const now = client.serverTime();
  for (const item of items.slice(0, maxItems)) {
    batch.set(client.docRef('workspaces', workspaceId, 'batches', safeId(item.id, 'BAT')), {
      ...toBatchPayload(item, userUid, false),
      createdAt: now,
      updatedAt: now,
    });
  }
  for (const rate of rates.slice(0, maxItems)) {
    const recId = safeId(`${rate.facilityId}__${rate.medicineId}`, 'CON');
    batch.set(client.docRef('workspaces', workspaceId, 'consumption', recId), {
      ...toConsumptionPayload(rate.facilityId, rate.medicineId, rate.dailyBurnRate, userUid),
      createdAt: now,
      updatedAt: now,
    });
  }
}

export async function upsertPrivateUserProfile(
  user: User,
  defaultWorkspaceId?: string,
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<void> {
  if (!client.isAvailable() || !user.uid) return;
  const path = `users/${user.uid}/private/profile`;
  const ref = client.docRef('users', user.uid, 'private', 'profile');
  try {
    const snap = await client.getDoc(ref);
    const displayName = clampStr(user.displayName || user.email || 'Clinic Staff', 1, 120, 'Clinic Staff');
    const email = clampStr(user.email || 'staff@clinic.local', 3, 200, 'staff@clinic.local');
    if (!snap.exists()) {
      await client.setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        ...(defaultWorkspaceId ? { defaultWorkspaceId: safeId(defaultWorkspaceId, 'WS') } : {}),
        createdAt: client.serverTime(),
        updatedAt: client.serverTime(),
      });
    } else {
      await client.updateDoc(ref, {
        displayName,
        ...(defaultWorkspaceId ? { defaultWorkspaceId: safeId(defaultWorkspaceId, 'WS') } : {}),
        updatedAt: client.serverTime(),
      });
    }
  } catch (error) {
    client.reportError(error, OperationType.WRITE, path);
  }
}

export async function loadDefaultWorkspaceId(
  uid: string,
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<string | null> {
  if (!client.isAvailable() || !uid) return null;
  const path = `users/${uid}/private/profile`;
  try {
    const snap = await client.getDoc(client.docRef('users', uid, 'private', 'profile'));
    if (!snap.exists()) return null;
    const data = snap.data() as { defaultWorkspaceId?: string };
    return typeof data.defaultWorkspaceId === 'string' ? data.defaultWorkspaceId : null;
  } catch (error) {
    client.reportError(error, OperationType.GET, path);
  }
}

export async function createSharedWorkspace(
  input: {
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
  },
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<{ workspaceId: string; joinCode: string }> {
  if (!client.isAvailable()) throw new Error('Firestore is unavailable.');
  const wsId = safeId(`WS-${input.user.uid.slice(0, 8)}-${Date.now().toString(36)}`, 'WS');
  const joinCode = generateJoinCode();
  const displayName = clampStr(input.user.displayName || input.user.email || 'Director', 1, 120, 'Director');
  const path = `workspaces/${wsId}`;

  try {
    const batch = client.createBatch();
    const now = client.serverTime();

    batch.set(client.docRef('workspaces', wsId), {
      name: clampStr(input.name, 2, 120, 'Shared Clinic Network'),
      ownerId: input.user.uid,
      joinCode,
      seasonId: input.seasonId,
      simulatedDay: clampNum(Math.round(input.simulatedDay), 0, 365),
      globalSafetyBufferDays: clampNum(Math.round(input.globalSafetyBufferDays), 5, 30),
      agentEnabled: Boolean(input.agentEnabled),
      createdAt: now,
      updatedAt: now,
    });

    batch.set(client.docRef('workspaces', wsId, 'members', input.user.uid), {
      uid: input.user.uid,
      displayName,
      role: 'director',
      inviteCode: joinCode,
      addedBy: input.user.uid,
      createdAt: now,
      updatedAt: now,
    });

    for (const fac of input.facilities.slice(0, 20)) {
      batch.set(client.docRef('workspaces', wsId, 'facilities', safeId(fac.id, 'FAC')), {
        ...toFacilityPayload(fac, input.user.uid),
        createdAt: now,
        updatedAt: now,
      });
    }

    for (const med of input.medicines.slice(0, 50)) {
      batch.set(client.docRef('workspaces', wsId, 'medicines', safeId(med.id, 'MED')), {
        ...toMedicinePayload(med, input.user.uid),
        createdAt: now,
        updatedAt: now,
      });
    }

    appendBatchesAndConsumptionToBatch(client, batch, wsId, input.user.uid, input.batches, input.consumption, 120);

    await batch.commit();
    await upsertPrivateUserProfile(input.user, wsId, client);
    return { workspaceId: wsId, joinCode };
  } catch (error) {
    client.reportError(error, OperationType.WRITE, path);
  }
}

export async function joinSharedWorkspace(
  input: {
    user: User;
    workspaceId: string;
    joinCode: string;
  },
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<string> {
  if (!client.isAvailable()) throw new Error('Firestore is unavailable.');
  const wsId = safeId(input.workspaceId.trim(), 'WS');
  const cleanCode = input.joinCode.trim().toUpperCase();
  if (!/^[A-Z0-9\-]{6,32}$/.test(cleanCode)) {
    throw new Error('Join code must be 6–32 letters or numbers.');
  }
  const path = `workspaces/${wsId}/members/${input.user.uid}`;
  try {
    const memberRef = client.docRef('workspaces', wsId, 'members', input.user.uid);
    const existingSnap = await client.getDoc(memberRef);
    if (!existingSnap.exists()) {
      await client.setDoc(memberRef, {
        uid: input.user.uid,
        displayName: clampStr(input.user.displayName || input.user.email || 'Pharmacist', 1, 120, 'Pharmacist'),
        role: 'pharmacist',
        inviteCode: cleanCode,
        addedBy: input.user.uid,
        createdAt: client.serverTime(),
        updatedAt: client.serverTime(),
      });
    }
    await upsertPrivateUserProfile(input.user, wsId, client);
    return wsId;
  } catch (error) {
    client.reportError(error, OperationType.WRITE, path);
  }
}

export async function syncWorkspaceSettings(
  workspaceId: string,
  patch: Partial<Pick<WorkspaceMetadata, 'seasonId' | 'simulatedDay' | 'globalSafetyBufferDays' | 'agentEnabled'>>,
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<void> {
  if (!client.isAvailable()) return;
  try {
    await client.updateDoc(client.docRef('workspaces', workspaceId), {
      ...patch,
      updatedAt: client.serverTime(),
    });
  } catch (error) {
    client.reportError(error, OperationType.UPDATE, `workspaces/${workspaceId}`);
  }
}

export async function syncBatchQtyOrRecall(
  workspaceId: string,
  userUid: string,
  batchId: string,
  patch: { quantity?: number; daysUntilExpiry?: number; recalled?: boolean },
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<void> {
  if (!client.isAvailable()) return;
  const cleanBatchId = safeId(batchId, 'BAT');
  try {
    await client.updateDoc(client.docRef('workspaces', workspaceId, 'batches', cleanBatchId), {
      ...patch,
      updatedBy: userUid,
      updatedAt: client.serverTime(),
    });
  } catch (error) {
    client.reportError(error, OperationType.UPDATE, `workspaces/${workspaceId}/batches/${cleanBatchId}`);
  }
}

export async function syncBatchUpsert(
  workspaceId: string,
  userUid: string,
  batch: InventoryBatch,
  recalled = false,
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<void> {
  if (!client.isAvailable()) return;
  const cleanBatchId = safeId(batch.id, 'BAT');
  const path = `workspaces/${workspaceId}/batches/${cleanBatchId}`;
  try {
    const ref = client.docRef('workspaces', workspaceId, 'batches', cleanBatchId);
    const snap = await client.getDoc(ref);
    const payload = toBatchPayload(batch, userUid, recalled);
    if (snap.exists()) {
      await client.updateDoc(ref, {
        quantity: payload.quantity,
        daysUntilExpiry: payload.daysUntilExpiry,
        recalled,
        updatedBy: userUid,
        updatedAt: client.serverTime(),
      });
    } else {
      await client.setDoc(ref, {
        ...payload,
        createdAt: client.serverTime(),
        updatedAt: client.serverTime(),
      });
    }
  } catch (error) {
    client.reportError(error, OperationType.WRITE, path);
  }
}

export async function syncDailyConsumption(
  workspaceId: string,
  userUid: string,
  facilityId: string,
  medicineId: string,
  dailyBurnRate: number,
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<void> {
  if (!client.isAvailable()) return;
  const recId = safeId(`${facilityId}__${medicineId}`, 'CON');
  const path = `workspaces/${workspaceId}/consumption/${recId}`;
  try {
    const ref = client.docRef('workspaces', workspaceId, 'consumption', recId);
    const snap = await client.getDoc(ref);
    const payload = toConsumptionPayload(facilityId, medicineId, dailyBurnRate, userUid);
    if (snap.exists()) {
      await client.updateDoc(ref, {
        dailyBurnRate: payload.dailyBurnRate,
        updatedBy: userUid,
        updatedAt: client.serverTime(),
      });
    } else {
      await client.setDoc(ref, {
        ...payload,
        createdAt: client.serverTime(),
        updatedAt: client.serverTime(),
      });
    }
  } catch (error) {
    client.reportError(error, OperationType.WRITE, path);
  }
}

export async function syncFacilityCreate(
  workspaceId: string,
  userUid: string,
  fac: Facility,
  createdBatches: InventoryBatch[],
  createdConsumption: ConsumptionRecord[],
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<void> {
  if (!client.isAvailable()) return;
  const facId = safeId(fac.id, 'FAC');
  const path = `workspaces/${workspaceId}/facilities/${facId}`;
  try {
    const batch = client.createBatch();
    const now = client.serverTime();
    batch.set(client.docRef('workspaces', workspaceId, 'facilities', facId), {
      ...toFacilityPayload(fac, userUid),
      createdAt: now,
      updatedAt: now,
    });
    appendBatchesAndConsumptionToBatch(client, batch, workspaceId, userUid, createdBatches, createdConsumption, 50);
    await batch.commit();
  } catch (error) {
    client.reportError(error, OperationType.WRITE, path);
  }
}

export async function syncMedicineCreate(
  workspaceId: string,
  userUid: string,
  med: Medicine,
  createdBatches: InventoryBatch[],
  createdConsumption: ConsumptionRecord[],
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<void> {
  if (!client.isAvailable()) return;
  const medId = safeId(med.id, 'MED');
  const path = `workspaces/${workspaceId}/medicines/${medId}`;
  try {
    const batch = client.createBatch();
    const now = client.serverTime();
    batch.set(client.docRef('workspaces', workspaceId, 'medicines', medId), {
      ...toMedicinePayload(med, userUid),
      createdAt: now,
      updatedAt: now,
    });
    appendBatchesAndConsumptionToBatch(client, batch, workspaceId, userUid, createdBatches, createdConsumption, 50);
    await batch.commit();
  } catch (error) {
    client.reportError(error, OperationType.WRITE, path);
  }
}

export async function syncAuditEntry(
  workspaceId: string,
  userUid: string,
  entry: AuditLogEntry,
  simulatedDay: number,
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): Promise<void> {
  if (!client.isAvailable()) return;
  const logId = safeId(entry.id, 'AUD');
  try {
    await client.setDoc(client.docRef('workspaces', workspaceId, 'auditLogs', logId), {
      actor: clampStr(entry.actor, 1, 64, 'Staff'),
      actionType: clampStr(entry.actionType, 1, 64, 'simulation_updated'),
      summary: clampStr(entry.summary, 1, 240, 'Updated stock'),
      simulatedDay: clampNum(Math.round(simulatedDay), 0, 365),
      authorUid: userUid,
      createdAt: client.serverTime(),
    });
  } catch (error) {
    client.reportError(error, OperationType.CREATE, `workspaces/${workspaceId}/auditLogs/${logId}`);
  }
}
