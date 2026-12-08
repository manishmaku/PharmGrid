import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FACILITIES,
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../src/data/seedData.ts';
import { computeCellForecasts } from '../src/engine/supplyEngine.ts';
import {
  applySeasonalDemandShifts,
  buildScenarioComparison,
  buildWeatherColdChainReport,
  computeRegionalDemandFlow,
  computeSupplierSplitPlan,
  filterRecalledBatches,
  parseScannedBarcode,
} from '../src/engine/weatherDemandEngine.ts';

test('buildWeatherColdChainReport detects seasonal disease demand shifts and cold-chain excursions', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const heatwave = buildWeatherColdChainReport({
    seasonId: 'heatwave',
    facilities: FACILITIES,
    medicines: MEDICINES,
    batches,
    consumption,
    recalledLotNumbers: ['INS-1970'],
  });

  assert.equal(heatwave.seasonId, 'heatwave');
  assert.ok(heatwave.demandShifts.length >= 2);
  assert.ok(heatwave.coldChainAlerts.some((a) => a.lotNumber === 'INS-1970' && a.recalled));
});

test('applySeasonalDemandShifts scales affected medicines and filterRecalledBatches zeroes quarantined lots', () => {
  const consumption = createInitialConsumption();
  const winter = applySeasonalDemandShifts(consumption, 'winter-flu');
  const salA = consumption.find((c) => c.facilityId === 'FAC-A' && c.medicineId === 'MED-S');
  const salWinter = winter.find((c) => c.facilityId === 'FAC-A' && c.medicineId === 'MED-S');
  assert.ok(salA && salWinter && salWinter.dailyBurnRate > salA.dailyBurnRate);

  const batches = createInitialBatches();
  const clean = filterRecalledBatches(batches, ['EPX-3901']);
  const recalledBatch = clean.find((b) => b.lotNumber === 'EPX-3901');
  assert.equal(recalledBatch?.quantity, 0);
});

test('parseScannedBarcode accepts structured GS1/QR strings and lot shorthand, rejecting bad input', () => {
  const batches = createInitialBatches();
  const qr = parseScannedBarcode('PG|MED-X|FAC-A|EPX-4104|+25', batches);
  assert.equal(qr.ok, true);
  if (qr.ok) {
    assert.equal(qr.entry.medicineId, 'MED-X');
    assert.equal(qr.entry.deltaUnits, 25);
  }

  const lotScan = parseScannedBarcode('EPX-4104:+15', batches);
  assert.equal(lotScan.ok, true);
  if (lotScan.ok) {
    assert.equal(lotScan.entry.facilityId, 'FAC-A');
    assert.equal(lotScan.entry.deltaUnits, 15);
  }

  assert.equal(parseScannedBarcode('UNKNOWN-LOT', batches).ok, false);
});

test('computeSupplierSplitPlan computes split quantities and lead-time acceleration cleanly', () => {
  const split = computeSupplierSplitPlan({
    totalQty: 100,
    unitCostUsd: 10,
    primaryLeadDays: 9,
    primarySupplier: 'Vanguard BioPharma',
    splitRatio: '60-40',
  });
  assert.equal(split.primaryQty, 60);
  assert.equal(split.secondaryQty, 40);
  assert.equal(split.blendedLeadDays, 7);
  assert.equal(split.estimatedCost, 1024);
});

test('buildScenarioComparison returns live plus 3 reference scenarios', () => {
  const rows = buildScenarioComparison({
    criticalCount: 2,
    wasteUnits: 34,
    transferCount: 3,
    poCount: 2,
    avgCoverDays: 14.2,
  });
  assert.equal(rows.length, 4);
  assert.equal(rows[0].id, 'live');
  assert.equal(rows[2].id, 'respiratory-surge');
});

test('computeRegionalDemandFlow computes 1yr, 2yr, and 5yr regional totals accurately', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);

  const flow1y = computeRegionalDemandFlow({
    horizonYears: 1,
    facilities: FACILITIES,
    forecasts,
    seasonId: 'monsoon',
  });
  const flow2y = computeRegionalDemandFlow({
    horizonYears: 2,
    facilities: FACILITIES,
    forecasts,
    seasonId: 'monsoon',
  });
  const flow5y = computeRegionalDemandFlow({
    horizonYears: 5,
    facilities: FACILITIES,
    forecasts,
    seasonId: 'monsoon',
  });

  assert.equal(flow1y.length, 3);
  assert.ok(flow1y.every((r) => r.shareRatio >= 0.18 && r.shareRatio <= 1));
  const central1 = flow1y.find((r) => r.region === 'Central')!;
  const central2 = flow2y.find((r) => r.region === 'Central')!;
  const central5 = flow5y.find((r) => r.region === 'Central')!;
  assert.ok(central2.projectedUnits > central1.projectedUnits * 2);
  assert.ok(central5.projectedUnits > central2.projectedUnits * 2);
  assert.equal(central5.growthPct, 28);
});

