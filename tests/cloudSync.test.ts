import test from 'node:test';
import assert from 'node:assert/strict';
import type { User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import {
  OperationType,
  getFirebaseInitError,
  handleFirestoreError,
  signInWithGooglePopup,
  signOutStaff,
  verifyFirestoreConnection,
} from '../src/lib/firebase.ts';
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
  type CloudDocSnap,
  type CloudFirestoreClient,
  type CloudQuerySnap,
} from '../src/services/clinicCloudSync.ts';
import {
  FACILITIES,
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../src/data/seedData.ts';

function createMockFirestoreClient(options: {
  available?: boolean;
  existingDocs?: Record<string, Record<string, unknown>>;
  failWrites?: boolean;
} = {}) {
  const store = new Map<string, Record<string, unknown>>(
    Object.entries(options.existingDocs ?? {}),
  );
  const updates: Array<{ path: string; data: Record<string, unknown> }> = [];
  const docListeners = new Map<string, { onNext: (s: CloudDocSnap) => void; onError: (e: unknown) => void }>();
  const queryListeners = new Map<string, { onNext: (s: CloudQuerySnap) => void; onError: (e: unknown) => void }>();
  let unsubscribedCount = 0;

  const client: CloudFirestoreClient = {
    isAvailable: () => options.available ?? true,
    docRef: (...segments) => segments.join('/'),
    collectionQuery: (segments) => segments.join('/'),
    getDoc: async (ref) => {
      const path = String(ref);
      const val = store.get(path);
      return {
        id: path.split('/').pop() ?? '',
        exists: () => Boolean(val),
        data: () => val ?? {},
      };
    },
    setDoc: async (ref, data) => {
      if (options.failWrites) throw new Error('Simulated set failure');
      store.set(String(ref), data);
    },
    updateDoc: async (ref, data) => {
      if (options.failWrites) throw new Error('Simulated update failure');
      const path = String(ref);
      updates.push({ path, data });
      store.set(path, { ...(store.get(path) ?? {}), ...data });
    },
    createBatch: () => {
      const ops: Array<{ path: string; data: Record<string, unknown> }> = [];
      return {
        set: (ref, data) => ops.push({ path: String(ref), data }),
        commit: async () => {
          if (options.failWrites) throw new Error('Simulated batch commit failure');
          for (const op of ops) {
            store.set(op.path, op.data);
          }
        },
      };
    },
    subscribeDoc: (ref, onNext, onError) => {
      docListeners.set(String(ref), { onNext, onError });
      return () => {
        unsubscribedCount += 1;
      };
    },
    subscribeQuery: (q, onNext, onError) => {
      queryListeners.set(String(q), { onNext, onError });
      return () => {
        unsubscribedCount += 1;
      };
    },
    serverTime: () => 'SERVER_TIMESTAMP',
    reportError: (err, op, path) => handleFirestoreError(err, op, path, null),
  };

  return {
    client,
    store,
    updates,
    docListeners,
    queryListeners,
    getUnsubscribedCount: () => unsubscribedCount,
  };
}

const fakeUser = {
  uid: 'uid-director-1',
  displayName: 'Dr. Shah',
  email: 'shah@hospital.org',
} as unknown as User;

test('firebase.ts connection validation, error reporting, and auth helpers behave safely', async () => {
  assert.equal(getFirebaseInitError(), null);
  assert.equal(await verifyFirestoreConnection(null), null);
  assert.equal(
    await verifyFirestoreConnection({} as Firestore, async () => undefined, false),
    null,
  );
  assert.equal(
    await verifyFirestoreConnection({} as Firestore, async () => ({ exists: () => false }), true),
    null,
  );

  await assert.rejects(() => signInWithGooglePopup(null), /not configured/);
  await signOutStaff(null);

  let signedOutCalled = false;
  await signOutStaff({} as never, async () => {
    signedOutCalled = true;
  });
  assert.equal(signedOutCalled, true);

  let popupCalled = false;
  await signInWithGooglePopup({} as never, (async () => {
    popupCalled = true;
    return {} as never;
  }) as never);
  assert.equal(popupCalled, true);

  const origError = console.error;
  console.error = () => {};
  try {
    assert.throws(
      () =>
        handleFirestoreError(new Error('permission-denied'), OperationType.WRITE, 'workspaces/WS-1', {
          uid: 'U1',
          email: 'a@b.com',
          emailVerified: true,
          isAnonymous: false,
          tenantId: null,
          providerData: [{ providerId: 'google.com', email: 'a@b.com' }],
        } as never),
      /"operationType":"write"/,
    );
  } finally {
    console.error = origError;
  }

  const origWarn = console.warn;
  const warns: unknown[] = [];
  console.warn = (msg?: unknown) => warns.push(msg);
  try {
    const offlineErr = await verifyFirestoreConnection(
      {} as Firestore,
      async () => {
        throw new Error('Failed to get document because the client is offline.');
      },
      true,
    );
    assert.ok(offlineErr?.includes('Cloud Firestore could not be reached'));
    assert.equal(warns.length, 1);
    assert.equal(getFirebaseInitError(), offlineErr);
  } finally {
    console.warn = origWarn;
  }
});

test('cloudSyncMutations handles profile, workspace create/join, batch, consumption, clinic, medicine, and audit writes', async () => {
  const unavailable = createMockFirestoreClient({ available: false });
  await upsertPrivateUserProfile(fakeUser, 'WS-1', unavailable.client);
  assert.equal(await loadDefaultWorkspaceId('uid-1', unavailable.client), null);
  await assert.rejects(
    () =>
      createSharedWorkspace(
        {
          user: fakeUser,
          name: 'City Grid',
          seasonId: 'monsoon',
          simulatedDay: 0,
          globalSafetyBufferDays: 14,
          agentEnabled: false,
          facilities: FACILITIES,
          medicines: MEDICINES,
          batches: createInitialBatches(),
          consumption: createInitialConsumption(),
        },
        unavailable.client,
      ),
    /unavailable/,
  );

  const mock = createMockFirestoreClient();
  const created = await createSharedWorkspace(
    {
      user: fakeUser,
      name: 'City Hospital Grid',
      seasonId: 'monsoon',
      simulatedDay: 2,
      globalSafetyBufferDays: 16,
      agentEnabled: true,
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches: createInitialBatches(),
      consumption: createInitialConsumption(),
    },
    mock.client,
  );
  assert.ok(created.workspaceId.startsWith('WS-uid-'));
  assert.match(created.joinCode, /^PG-/);
  assert.equal(
    await loadDefaultWorkspaceId(fakeUser.uid, mock.client),
    created.workspaceId,
  );

  // Update existing profile branch
  await upsertPrivateUserProfile(fakeUser, 'WS-NEW', mock.client);
  assert.equal(await loadDefaultWorkspaceId(fakeUser.uid, mock.client), 'WS-NEW');

  // Join validation + join existing vs new member
  await assert.rejects(
    () => joinSharedWorkspace({ user: fakeUser, workspaceId: 'WS-1', joinCode: '!!' }, mock.client),
    /Join code must be/,
  );
  const pharmacist = { uid: 'uid-pharm-2', displayName: 'Alex Pharm', email: 'alex@hospital.org' } as unknown as User;
  const joinedWs = await joinSharedWorkspace(
    { user: pharmacist, workspaceId: created.workspaceId, joinCode: created.joinCode },
    mock.client,
  );
  assert.equal(joinedWs, created.workspaceId);
  assert.equal(mock.store.get(`workspaces/${created.workspaceId}/members/${pharmacist.uid}`)?.role, 'pharmacist');

  await syncWorkspaceSettings(created.workspaceId, { simulatedDay: 5, agentEnabled: true }, mock.client);
  await syncBatchQtyOrRecall(created.workspaceId, fakeUser.uid, 'BAT-1', { quantity: 45, recalled: true }, mock.client);

  const sampleBatch = createInitialBatches()[0];
  await syncBatchUpsert(created.workspaceId, fakeUser.uid, sampleBatch, false, mock.client);
  await syncBatchUpsert(
    created.workspaceId,
    fakeUser.uid,
    { id: 'BAT-NEW', facilityId: 'FAC-A', medicineId: 'MED-X', lotNumber: 'LOT-Z', quantity: 18, daysUntilExpiry: 40 },
    true,
    mock.client,
  );

  await syncDailyConsumption(created.workspaceId, fakeUser.uid, 'FAC-A', 'MED-X', 9.5, mock.client);
  await syncDailyConsumption(created.workspaceId, fakeUser.uid, 'FAC-C99', 'MED-C99', 4.2, mock.client);

  await syncFacilityCreate(
    created.workspaceId,
    fakeUser.uid,
    { id: 'FAC-C1', code: 'Clinic 4', name: 'North Wing', type: 'Clinic', region: 'North', beds: 40, coldChainCapable: true },
    [{ id: 'B-NEW', facilityId: 'FAC-C1', medicineId: 'MED-X', lotNumber: 'LOT-C1', quantity: 30, daysUntilExpiry: 90 }],
    [{ facilityId: 'FAC-C1', medicineId: 'MED-X', dailyBurnRate: 2, trendPct: 0, dailyHistory: [] }],
    mock.client,
  );
  await syncMedicineCreate(
    created.workspaceId,
    fakeUser.uid,
    { ...MEDICINES[0], id: 'MED-C5', name: 'Zinc 20mg' },
    [{ id: 'B-MED5', facilityId: 'FAC-A', medicineId: 'MED-C5', lotNumber: 'LOT-M5', quantity: 50, daysUntilExpiry: 120 }],
    [{ facilityId: 'FAC-A', medicineId: 'MED-C5', dailyBurnRate: 3, trendPct: 0, dailyHistory: [] }],
    mock.client,
  );
  await syncAuditEntry(
    created.workspaceId,
    fakeUser.uid,
    { id: 'AUD-9', timestamp: '12:00', actor: 'Dr. Shah', actionType: 'transfer_approved', summary: 'Moved 10 units' },
    5,
    mock.client,
  );
  assert.ok(mock.store.has(`workspaces/${created.workspaceId}/auditLogs/AUD-9`));

  // Error propagation checks
  const failing = createMockFirestoreClient({ failWrites: true });
  const origConsoleErr = console.error;
  console.error = () => {};
  try {
    await assert.rejects(
      () => syncAuditEntry('WS-1', 'U1', { id: 'A1', timestamp: '1', actor: 'A', actionType: 'transfer_approved', summary: 'S' }, 0, failing.client),
      /"operationType":"create"/,
    );
  } finally {
    console.error = origConsoleErr;
  }
});

test('subscribeSharedWorkspace wires all 7 listeners, maps snapshots, and cleans up unsubscribes', () => {
  const noopClient = createMockFirestoreClient({ available: false });
  assert.doesNotThrow(() => subscribeSharedWorkspace('WS-1', 'U1', {} as never, noopClient.client)());

  const mock = createMockFirestoreClient();
  let wsName = '';
  let memberCount = 0;
  let memberRole = '';
  let facCount = 0;
  let medCount = 0;
  let batchCount = 0;
  let recalledCount = 0;
  let consCount = 0;
  let auditCount = 0;

  const unsub = subscribeSharedWorkspace(
    'WS-77',
    'uid-director-1',
    {
      onWorkspace: (ws) => { wsName = ws.name; },
      onMembersInfo: (count, role) => {
        memberCount = count;
        memberRole = role;
      },
      onFacilities: (items) => { facCount = items.length; },
      onMedicines: (items) => { medCount = items.length; },
      onBatches: (items, recalled) => {
        batchCount = items.length;
        recalledCount = recalled.length;
      },
      onConsumption: (rates) => { consCount = rates.length; },
      onAuditLogs: (logs) => { auditCount = logs.length; },
    },
    mock.client,
  );

  mock.docListeners.get('workspaces/WS-77')?.onNext({
    id: 'WS-77',
    exists: () => true,
    data: () => ({ name: 'Metro Grid', ownerId: 'uid-director-1', joinCode: 'PG-123456', seasonId: 'heatwave' }),
  });
  mock.queryListeners.get('workspaces/WS-77/members')?.onNext({
    size: 2,
    docs: [
      { id: 'uid-director-1', data: () => ({ role: 'director' }) },
      { id: 'uid-2', data: () => ({ role: 'pharmacist' }) },
    ],
  });
  mock.queryListeners.get('workspaces/WS-77/facilities')?.onNext({
    size: 1,
    docs: [{ id: 'FAC-A', data: () => ({ code: 'Clinic A', name: 'Central' }) }],
  });
  mock.queryListeners.get('workspaces/WS-77/medicines')?.onNext({
    size: 1,
    docs: [{ id: 'MED-X', data: () => ({ name: 'Epinephrine' }) }],
  });
  mock.queryListeners.get('workspaces/WS-77/batches')?.onNext({
    size: 1,
    docs: [{ id: 'B1', data: () => ({ facilityId: 'FAC-A', medicineId: 'MED-X', lotNumber: 'LOT-R', quantity: 12, daysUntilExpiry: 20, recalled: true }) }],
  });
  mock.queryListeners.get('workspaces/WS-77/consumption')?.onNext({
    size: 1,
    docs: [{ id: 'C1', data: () => ({ facilityId: 'FAC-A', medicineId: 'MED-X', dailyBurnRate: 4 }) }],
  });
  mock.queryListeners.get('workspaces/WS-77/auditLogs')?.onNext({
    size: 1,
    docs: [{ id: 'A1', data: () => ({ actor: 'Dr. Shah', actionType: 'transfer_approved', summary: 'Moved 12' }) }],
  });

  assert.equal(wsName, 'Metro Grid');
  assert.equal(memberCount, 2);
  assert.equal(memberRole, 'director');
  assert.equal(facCount, 1);
  assert.equal(medCount, 1);
  assert.equal(batchCount, 1);
  assert.equal(recalledCount, 1);
  assert.equal(consCount, 1);
  assert.equal(auditCount, 1);

  unsub();
  assert.equal(mock.getUnsubscribedCount(), 7);
});
