import test from 'node:test';
import assert from 'node:assert/strict';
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
  toBatchPayload,
  toConsumptionPayload,
  toFacilityPayload,
  toMedicinePayload,
} from '../src/services/workspaceMappers.ts';
import {
  fetchAiAgentCommand,
  fetchAiDecisionBrief,
  fetchAiQuestionAnswer,
  fetchJsonWithTimeout,
  mergeProcurementWithOverrides,
  mergeTransfersWithOverrides,
} from '../src/engine/supplyStateHelpers.ts';
import {
  FACILITIES,
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../src/data/seedData.ts';
import {
  computeCellForecasts,
  generateProcurementPlan,
  generateTransferProposals,
} from '../src/engine/supplyEngine.ts';
import {
  isValidFirebaseSetting,
  normalizeFirebaseClientConfig,
} from '../src/lib/firebaseConfig.ts';

test('safeId, clampStr, clampNum, and generateJoinCode sanitize and bound inputs', () => {
  assert.equal(safeId('WS 123/abc!@', 'WS'), 'WS-123-abc--');
  assert.ok(safeId('', 'WS').startsWith('WS-'));

  assert.equal(clampStr('  Hello\x00\x07Clinic  ', 1, 8, 'Fallback'), 'HelloCli');
  assert.equal(clampStr('', 3, 12, 'DefaultName'), 'DefaultName');

  assert.equal(clampNum(Number.NaN, 5, 30), 5);
  assert.equal(clampNum(99, 5, 30), 30);
  assert.equal(clampNum(2, 5, 30), 5);
  assert.equal(clampNum(14, 5, 30), 14);

  const code = generateJoinCode();
  assert.match(code, /^PG-[A-Z2-9]{6}$/);
});

test('remote Firestore mappers hydrate complete domain objects and recalled lots', () => {
  const ws = mapRemoteWorkspace('WS-99', {
    name: 'Metro Grid',
    ownerId: 'UID-1',
    joinCode: 'PG-XYZ234',
    seasonId: 'heatwave',
    simulatedDay: 4,
    globalSafetyBufferDays: 18,
    agentEnabled: true,
  });
  assert.equal(ws.id, 'WS-99');
  assert.equal(ws.seasonId, 'heatwave');
  assert.equal(ws.agentEnabled, true);

  const facSeed = mapRemoteFacility('FAC-A', { code: 'Clinic A', name: 'Central Clinic', coldChainCapable: true });
  assert.equal(facSeed.region, FACILITIES[0].region);
  assert.equal(facSeed.coldChainCapable, true);

  const facCustom = mapRemoteFacility('FAC-C99', { code: 'Clinic 9', name: 'New Branch', coldChainCapable: false });
  assert.equal(facCustom.type, 'Clinic');
  assert.equal(facCustom.region, 'Central Region');

  const medSeed = mapRemoteMedicine('MED-X', { name: 'Epinephrine', unit: 'vials', storage: '15-25°C Ambient' });
  assert.equal(medSeed.genericClass, MEDICINES[0].genericClass);

  const medCustom = mapRemoteMedicine('MED-C99', { name: 'Zinc 20mg', storage: '2-8°C Refrigerated', unitCostUsd: 12 });
  assert.equal(medCustom.genericClass, 'Essential Medicine');
  assert.equal(medCustom.storage, '2-8°C Refrigerated');

  const mappedBatches = mapRemoteBatches([
    { id: 'B1', data: { facilityId: 'FAC-A', medicineId: 'MED-X', lotNumber: 'LOT-OK', quantity: 20, daysUntilExpiry: 45 } },
    { id: 'B2', data: { facilityId: 'FAC-B', medicineId: 'MED-Z', lotNumber: 'LOT-BAD', quantity: 10, daysUntilExpiry: 90, recalled: true } },
  ]);
  assert.equal(mappedBatches.batches.length, 2);
  assert.deepEqual(mappedBatches.recalledLots, ['LOT-BAD']);

  const rate = mapRemoteConsumption({ facilityId: 'FAC-A', medicineId: 'MED-X', dailyBurnRate: 4.5 });
  assert.equal(rate.dailyBurnRate, 4.5);
  assert.equal(rate.dailyHistory.length, 14);

  const customRate = mapRemoteConsumption({ facilityId: 'FAC-C99', medicineId: 'MED-C99', dailyBurnRate: 3 });
  assert.equal(customRate.trendPct, 0);
  assert.equal(customRate.dailyHistory.length, 14);

  const log = mapRemoteAuditLog('AUD-1', { actor: 'Dr. Shah', actionType: 'transfer_approved', summary: 'Sent 15 vials' });
  assert.equal(log.id, 'AUD-1');
  assert.equal(log.actor, 'Dr. Shah');
  assert.equal(log.timestamp, 'Synced');
});

test('mergeTransfersWithOverrides & mergeProcurementWithOverrides preserve historical overrides', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const baseTransfers = generateTransferProposals(FACILITIES, MEDICINES, forecasts);
  const firstTransfer = baseTransfers[0];
  assert.ok(firstTransfer);

  const mergedTransfers = mergeTransfersWithOverrides(baseTransfers, {
    [firstTransfer.id]: {
      proposalSnapshot: firstTransfer,
      status: 'dispatched',
      qty: 12,
      actor: 'Pharmacist',
      updatedAt: '10:00',
    },
    'TRF-HISTORICAL': {
      proposalSnapshot: { ...firstTransfer, id: 'TRF-HISTORICAL' },
      status: 'declined',
      qty: 5,
      actor: 'Pharmacist',
      updatedAt: '09:30',
    },
  });
  assert.equal(mergedTransfers.find((t) => t.id === firstTransfer.id)?.status, 'dispatched');
  assert.equal(mergedTransfers.find((t) => t.id === 'TRF-HISTORICAL')?.status, 'declined');

  const basePOs = generateProcurementPlan(FACILITIES, MEDICINES, forecasts, baseTransfers);
  const firstPO = basePOs[0];
  assert.ok(firstPO);

  const mergedPOs = mergeProcurementWithOverrides(basePOs, {
    [firstPO.id]: {
      status: 'ordered',
      qty: 50,
      approvedBy: 'Director',
      updatedAt: '10:15',
      expectedDeliveryDay: 4,
      deliveryFacilityId: firstPO.primaryFacilityId,
    },
  });
  assert.equal(mergedPOs.find((p) => p.id === firstPO.id)?.status, 'ordered');
  assert.equal(mergedPOs.find((p) => p.id === firstPO.id)?.recommendedOrderQty, 50);
});

test('fetchAiDecisionBrief & fetchAiQuestionAnswer return parsed payloads and surface clean errors', async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ headline: 'All good', executiveSummary: 'Stable', rootCauseAnalysis: [], redistributionGuidance: 'None', procurementGuidance: 'None', confidenceNotes: 'High' }), { status: 200 })) as typeof fetch;

    const brief = await fetchAiDecisionBrief('Normal Day', {});
    assert.equal(brief.headline, 'All good');

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ answer: 'Move 20 vials.' }), { status: 200 })) as typeof fetch;
    const answer = await fetchAiQuestionAnswer('What should I move?', 'Normal Day', {});
    assert.equal(answer, 'Move 20 vials.');

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'AI service is busy right now.' }), { status: 503 })) as typeof fetch;
    await assert.rejects(() => fetchAiDecisionBrief('Normal Day', {}), /AI service is busy/);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ explanation: 'Enabled auto mode', newRules: [], immediateActions: [{ type: 'enable_autopilot' }] }), { status: 200 })) as typeof fetch;
    const cmdPlan = await fetchAiAgentCommand('turn on auto mode', {});
    assert.equal(cmdPlan.explanation, 'Enabled auto mode');

    globalThis.fetch = (async (_url, init) =>
      new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      })) as typeof fetch;
    await assert.rejects(() => fetchJsonWithTimeout('/api/ai/ask', {}, 15), /took too long/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Firestore payload builders clamp bounds and sanitize values cleanly', () => {
  const facPayload = toFacilityPayload(FACILITIES[0], 'UID-1');
  assert.equal(facPayload.ownerId, 'UID-1');
  assert.equal(typeof facPayload.coldChainCapable, 'boolean');

  const medPayload = toMedicinePayload({ ...MEDICINES[0], safetyBufferDays: 99, leadTimeDays: 0 }, 'UID-1');
  assert.equal(medPayload.safetyBufferDays, 30);
  assert.equal(medPayload.leadTimeDays, 1);

  const batchPayload = toBatchPayload(
    { id: 'B1', facilityId: 'FAC-A', medicineId: 'MED-X', lotNumber: 'LOT-1', quantity: -5, daysUntilExpiry: 30 },
    'UID-2',
    true,
  );
  assert.equal(batchPayload.quantity, 0);
  assert.equal(batchPayload.recalled, true);

  const consPayload = toConsumptionPayload('FAC-A', 'MED-X', 9999, 'UID-2');
  assert.equal(consPayload.dailyBurnRate, 500);
});

test('Firebase client config validator rejects placeholders and normalizes valid configs', () => {
  assert.equal(isValidFirebaseSetting('MY_FIREBASE_KEY', 'apiKey'), false);
  assert.equal(isValidFirebaseSetting('remixed-project-id', 'projectId'), false);
  assert.equal(normalizeFirebaseClientConfig({ projectId: 'Bad Project!', apiKey: 'test-key-invalid-project-1234' }), null);
  assert.equal(normalizeFirebaseClientConfig({ projectId: 'my-clinic-123', apiKey: 'short' }), null);

  const valid = normalizeFirebaseClientConfig({
    projectId: 'my-clinic-123',
    apiKey: 'fake-test-key-00000000',
  });
  assert.deepEqual(valid, {
    projectId: 'my-clinic-123',
    apiKey: 'fake-test-key-00000000',
    firestoreDatabaseId: '(default)',
    appId: undefined,
    authDomain: 'my-clinic-123.firebaseapp.com',
    storageBucket: 'my-clinic-123.firebasestorage.app',
    messagingSenderId: undefined,
  });
});
