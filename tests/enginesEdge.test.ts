import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSampleInventoryCsv,
  parseInventoryImport,
} from '../src/engine/csvImport.ts';
import {
  buildInbuiltActivityDigest,
  buildShiftHandoverReport,
} from '../src/engine/inbuiltAiEngine.ts';
import {
  FACILITIES,
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../src/data/seedData.ts';
import {
  computeCellForecasts,
  computeExpiryRisks,
  generateProcurementPlan,
  generateTransferProposals,
} from '../src/engine/supplyEngine.ts';

test('csvImport covers sample CSV, empty/size limits, JSON objects, and malformed inputs', () => {
  const sample = buildSampleInventoryCsv();
  const res = parseInventoryImport(sample, FACILITIES, MEDICINES);
  assert.equal(res.ok, true);
  if (res.ok) assert.ok(res.count >= 6);

  assert.equal(parseInventoryImport('   ', FACILITIES, MEDICINES).ok, false);
  assert.equal(parseInventoryImport('x'.repeat(200_050), FACILITIES, MEDICINES).ok, false);
  assert.equal(parseInventoryImport('{"notBatches":true}', FACILITIES, MEDICINES).ok, false);
  assert.equal(parseInventoryImport('{bad-json', FACILITIES, MEDICINES).ok, false);
  assert.equal(parseInventoryImport('headerOnly', FACILITIES, MEDICINES).ok, false);
  assert.equal(parseInventoryImport('wrong,col\n1,2', FACILITIES, MEDICINES).ok, false);
  assert.equal(
    parseInventoryImport(
      JSON.stringify({
        batches: [{ facilityId: 'FAC-A', medicineId: 'MED-X', lotNumber: 'L1', quantity: 25, daysUntilExpiry: 60 }],
      }),
      FACILITIES,
      MEDICINES,
    ).ok,
    true,
  );
  assert.equal(
    parseInventoryImport(
      'facilityId,medicineId,quantity,daysUntilExpiry\nBAD,MED-X,10,10',
      FACILITIES,
      MEDICINES,
    ).ok,
    false,
  );
});

test('inbuiltAiEngine digest and handover reports cover populated and empty network states', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const expiryRisks = computeExpiryRisks(FACILITIES, MEDICINES, forecasts);
  const transfers = generateTransferProposals(FACILITIES, MEDICINES, forecasts);
  const procurement = generateProcurementPlan(FACILITIES, MEDICINES, forecasts, transfers);

  const emptyDigest = buildInbuiltActivityDigest({
    auditLog: [],
    agentLogs: [],
    forecasts: [],
    transfers: [],
    procurement: [],
    aiBrief: null,
  });
  assert.equal(emptyDigest.actionCount, 0);
  assert.ok(emptyDigest.headline.includes('0 actions'));

  const auditDigest = buildInbuiltActivityDigest({
    auditLog: [{ id: 'A1', timestamp: '09:00', actor: 'Dr', actionType: 'transfer_approved', summary: 'Sent 10 vials' }],
    agentLogs: [],
    forecasts,
    transfers,
    procurement,
    aiBrief: null,
  });
  assert.ok(auditDigest.headline.includes('Sent 10 vials'));

  const briefDigest = buildInbuiltActivityDigest({
    auditLog: [],
    agentLogs: [{ id: 'AG1', simulatedDay: 1, timestamp: '10:00', source: 'autopilot', actionSummary: 'Auto order', reason: 'Low' }],
    forecasts,
    transfers,
    procurement,
    aiBrief: {
      generatedAt: '2026-12-08T00:00:00Z',
      headline: 'Live AI Headline',
      executiveSummary: 'Ok',
      rootCauseAnalysis: [],
      redistributionGuidance: 'Ok',
      procurementGuidance: 'Ok',
      confidenceNotes: 'Ok',
    },
  });
  assert.equal(briefDigest.headline, 'Live AI Headline');

  const fullHandover = buildShiftHandoverReport({
    simulatedDay: 2,
    facilities: FACILITIES,
    medicines: MEDICINES,
    forecasts,
    expiryRisks,
    transfers,
    procurement,
    auditLog: [{ id: 'A1', timestamp: '09:00', actor: 'Dr', actionType: 'transfer_approved', summary: 'Sent 10 vials' }],
  });
  assert.ok(fullHandover.includes('PHARMGRID SHIFT HANDOVER'));
  assert.ok(fullHandover.includes('RECENT ACTIONS'));

  const emptyHandover = buildShiftHandoverReport({
    simulatedDay: 0,
    facilities: FACILITIES,
    medicines: MEDICINES,
    forecasts: [],
    expiryRisks: [],
    transfers: [],
    procurement: [],
    auditLog: [],
  });
  assert.ok(emptyHandover.includes('- None'));
});
