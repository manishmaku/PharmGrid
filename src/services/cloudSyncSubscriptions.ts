import type { Unsubscribe } from 'firebase/firestore';
import { OperationType } from '../lib/firebase';
import {
  mapRemoteAuditLog,
  mapRemoteBatches,
  mapRemoteConsumption,
  mapRemoteFacility,
  mapRemoteMedicine,
  mapRemoteWorkspace,
  type WorkspaceMetadata,
} from './workspaceMappers';
import { getLiveFirestoreClient, type CloudFirestoreClient } from './cloudSyncAdapter';
import type {
  AuditLogEntry,
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
} from '../types/supply';

export interface WorkspaceSubscriptionCallbacks {
  onWorkspace: (ws: WorkspaceMetadata) => void;
  onFacilities: (facilities: Facility[]) => void;
  onMedicines: (medicines: Medicine[]) => void;
  onBatches: (batches: InventoryBatch[], recalledLots: string[]) => void;
  onConsumption: (rates: ConsumptionRecord[]) => void;
  onAuditLogs: (logs: AuditLogEntry[]) => void;
  onMembersInfo: (count: number, myRole: 'director' | 'pharmacist') => void;
}

export function subscribeSharedWorkspace(
  workspaceId: string,
  userUid: string,
  callbacks: WorkspaceSubscriptionCallbacks,
  client: CloudFirestoreClient = getLiveFirestoreClient(),
): () => void {
  if (!client.isAvailable()) return () => {};
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    client.subscribeDoc(
      client.docRef('workspaces', workspaceId),
      (snap) => {
        if (snap.exists()) callbacks.onWorkspace(mapRemoteWorkspace(snap.id, snap.data()));
      },
      (err) => client.reportError(err, OperationType.GET, `workspaces/${workspaceId}`),
    ),
  );

  unsubs.push(
    client.subscribeQuery(
      client.collectionQuery(['workspaces', workspaceId, 'members'], 50),
      (snap) => {
        let myRole: 'director' | 'pharmacist' = 'pharmacist';
        for (const docSnap of snap.docs) {
          if (docSnap.id === userUid) {
            myRole = docSnap.data().role === 'director' ? 'director' : 'pharmacist';
          }
        }
        callbacks.onMembersInfo(snap.size, myRole);
      },
      (err) => client.reportError(err, OperationType.LIST, `workspaces/${workspaceId}/members`),
    ),
  );

  unsubs.push(
    client.subscribeQuery(
      client.collectionQuery(['workspaces', workspaceId, 'facilities'], 25),
      (snap) => {
        const items = snap.docs.map((d) => mapRemoteFacility(d.id, d.data()));
        if (items.length > 0) callbacks.onFacilities(items);
      },
      (err) => client.reportError(err, OperationType.LIST, `workspaces/${workspaceId}/facilities`),
    ),
  );

  unsubs.push(
    client.subscribeQuery(
      client.collectionQuery(['workspaces', workspaceId, 'medicines'], 50),
      (snap) => {
        const items = snap.docs.map((d) => mapRemoteMedicine(d.id, d.data()));
        if (items.length > 0) callbacks.onMedicines(items);
      },
      (err) => client.reportError(err, OperationType.LIST, `workspaces/${workspaceId}/medicines`),
    ),
  );

  unsubs.push(
    client.subscribeQuery(
      client.collectionQuery(['workspaces', workspaceId, 'batches'], 150),
      (snap) => {
        const mapped = mapRemoteBatches(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
        callbacks.onBatches(mapped.batches, mapped.recalledLots);
      },
      (err) => client.reportError(err, OperationType.LIST, `workspaces/${workspaceId}/batches`),
    ),
  );

  unsubs.push(
    client.subscribeQuery(
      client.collectionQuery(['workspaces', workspaceId, 'consumption'], 150),
      (snap) => {
        callbacks.onConsumption(snap.docs.map((d) => mapRemoteConsumption(d.data())));
      },
      (err) => client.reportError(err, OperationType.LIST, `workspaces/${workspaceId}/consumption`),
    ),
  );

  unsubs.push(
    client.subscribeQuery(
      client.collectionQuery(['workspaces', workspaceId, 'auditLogs'], 30, 0),
      (snap) => {
        callbacks.onAuditLogs(snap.docs.map((d) => mapRemoteAuditLog(d.id, d.data())));
      },
      (err) => client.reportError(err, OperationType.LIST, `workspaces/${workspaceId}/auditLogs`),
    ),
  );

  return () => {
    for (const u of unsubs) u();
  };
}
