import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FACILITIES,
  MEDICINES,
  applyTransferToBatches,
  computeCellForecasts,
  computeExpiryRisks,
  computeSummary,
  createInitialBatches,
  createInitialConsumption,
  generateProcurementPlan,
  generateTransferProposals,
} from '../src/engine/supplyEngine.ts';

test('Predictive Stockout Intelligence matches reference Facility A/B/C scenario', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);

  // Medicine X: Facility A = 5 units -> ~4 days left -> critical
  const medXFacA = forecasts.find((f) => f.facilityId === 'FAC-A' && f.medicineId === 'MED-X');
  assert.ok(medXFacA);
  assert.equal(medXFacA.totalUnits, 5);
  assert.equal(medXFacA.riskLevel, 'critical');
  assert.ok(medXFacA.daysOfCover <= 5);

  // Medicine Y: Facility B = 10 units -> critical
  const medYFacB = forecasts.find((f) => f.facilityId === 'FAC-B' && f.medicineId === 'MED-Y');
  assert.ok(medYFacB);
  assert.equal(medYFacB.totalUnits, 10);
  assert.equal(medYFacB.riskLevel, 'critical');

  // Medicine Z: Facility B = 15 units -> critical
  const medZFacB = forecasts.find((f) => f.facilityId === 'FAC-B' && f.medicineId === 'MED-Z');
  assert.ok(medZFacB);
  assert.equal(medZFacB.totalUnits, 15);
  assert.equal(medZFacB.riskLevel, 'critical');
});

test('Expiry Intelligence detects expiring surplus lots before local consumption can absorb them', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const expiryRisks = computeExpiryRisks(FACILITIES, MEDICINES, forecasts);

  const medXBatch = expiryRisks.find((e) => e.lotNumber === 'EPX-3901');
  assert.ok(medXBatch, 'Facility B Epinephrine batch EPX-3901 should be flagged');
  assert.ok(medXBatch.projectedWasteUnits > 0);
  assert.equal(medXBatch.recommendedAction, 'Send to Another Clinic');
  assert.equal(medXBatch.targetFacilityId, 'FAC-A');

  const medZBatch = expiryRisks.find((e) => e.lotNumber === 'INS-1970');
  assert.ok(medZBatch, 'Facility C Insulin batch INS-1970 should be flagged');
  assert.ok(medZBatch.projectedWasteUnits > 0);
  assert.equal(medZBatch.recommendedAction, 'Send to Another Clinic');
});

test('Smart Redistribution respects donor safety reserves and cold-chain constraints', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const proposals = generateTransferProposals(FACILITIES, MEDICINES, forecasts);

  const medXTransfer = proposals.find((p) => p.medicineId === 'MED-X');
  assert.ok(medXTransfer);
  assert.equal(medXTransfer.fromFacilityId, 'FAC-B');
  assert.equal(medXTransfer.toFacilityId, 'FAC-A');
  assert.ok(medXTransfer.sourceDaysCoverAfter >= 14, 'Donor must keep at least 14d safety cover');
  assert.ok(medXTransfer.destDaysCoverAfter > medXTransfer.destDaysCoverBefore);

  // Verify cold-chain constraint: if Facility B lacks cold-chain, Refrigerated Insulin transfer is blocked
  const noColdChainFacilities = FACILITIES.map((f) =>
    f.id === 'FAC-B' ? { ...f, coldChainCapable: false } : f,
  );
  const restrictedProposals = generateTransferProposals(noColdChainFacilities, MEDICINES, forecasts);
  const insulinToB = restrictedProposals.find(
    (p) => p.medicineId === 'MED-Z' && p.toFacilityId === 'FAC-B',
  );
  assert.equal(insulinToB, undefined, 'Must not transfer 2-8°C medicine to non-cold-chain facility');
});

test('Atomic batch transfer prevents negative quantities, preserves total stock, and creates unique IDs', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const proposals = generateTransferProposals(FACILITIES, MEDICINES, forecasts);
  const medXTransfer = proposals.find((p) => p.medicineId === 'MED-X');
  assert.ok(medXTransfer);

  const beforeTotalMedX = batches
    .filter((b) => b.medicineId === 'MED-X')
    .reduce((s, b) => s + b.quantity, 0);

  const { updatedBatches, movedQty } = applyTransferToBatches(
    batches,
    medXTransfer,
    medXTransfer.recommendedQty,
    'test-1',
  );

  assert.equal(movedQty, medXTransfer.recommendedQty);
  const afterTotalMedX = updatedBatches
    .filter((b) => b.medicineId === 'MED-X')
    .reduce((s, b) => s + b.quantity, 0);
  assert.equal(afterTotalMedX, beforeTotalMedX, 'Total units across network must remain conserved');

  assert.ok(
    updatedBatches.every((b) => b.quantity >= 0),
    'No batch may ever drop below zero quantity',
  );

  const ids = updatedBatches.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length, 'Batch IDs must remain strictly unique');
});

test('Intelligent Procurement triggers urgent orders where no internal surplus exists', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const transfers = generateTransferProposals(FACILITIES, MEDICINES, forecasts);
  const procurement = generateProcurementPlan(FACILITIES, MEDICINES, forecasts, transfers);

  const meropenemPO = procurement.find((p) => p.medicineId === 'MED-M');
  assert.ok(meropenemPO);
  assert.equal(meropenemPO.urgency, 'expedited');
  assert.ok(meropenemPO.recommendedOrderQty >= 60);

  const summary = computeSummary(
    forecasts,
    computeExpiryRisks(FACILITIES, MEDICINES, forecasts),
    transfers,
    procurement,
  );
  assert.ok(summary.criticalStockoutsCount >= 3);
  assert.ok(summary.activeTransferProposals >= 3);
});

test('applyTransferToBatches clamps safely when requested quantity exceeds available donor stock', () => {
  const batches = createInitialBatches();
  const { updatedBatches, movedQty } = applyTransferToBatches(
    batches,
    { fromFacilityId: 'FAC-A', toFacilityId: 'FAC-B', medicineId: 'MED-X' },
    999,
    'clamp-test',
  );

  // Facility A only has 5 units of MED-X, so movedQty must clamp to 5 and never go negative
  assert.equal(movedQty, 5);
  assert.ok(updatedBatches.every((b) => b.quantity >= 0));
});

test('generateTransferProposals enforces maxDistanceKm filter and deducts transportCostUsd', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);

  const nearbyOnly = generateTransferProposals(FACILITIES, MEDICINES, forecasts, {
    maxDistanceKm: 20,
  });
  assert.ok(nearbyOnly.every((p) => p.distanceKm <= 20));
  assert.ok(nearbyOnly.some((p) => p.fromFacilityId === 'FAC-B' && p.toFacilityId === 'FAC-A'));

  const allRoutes = generateTransferProposals(FACILITIES, MEDICINES, forecasts);
  assert.ok(allRoutes.every((p) => p.transportCostUsd > 0));
});


