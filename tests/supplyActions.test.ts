import test from 'node:test';
import assert from 'node:assert/strict';
import { FACILITIES, MEDICINES } from '../src/data/seedData.ts';
import {
  computeCellForecasts,
  computeExpiryRisks,
  generateProcurementPlan,
  generateTransferProposals,
} from '../src/engine/supplyEngine.ts';
import {
  createCustomClinicEntities,
  createCustomMedicineEntities,
  getFacilityDistance,
  resolveScenarioPresetState,
  serializeNetworkSnapshot,
} from '../src/engine/supplyActions.ts';

test('getFacilityDistance returns known distances and fallback for custom clinics', () => {
  assert.deepEqual(getFacilityDistance('FAC-A', 'FAC-B'), { km: 18, hours: 1.2 });
  assert.deepEqual(getFacilityDistance('FAC-D', 'FAC-A'), { km: 25, hours: 1.5 });
});

test('createCustomMedicineEntities and createCustomClinicEntities generate synchronized records', () => {
  const medBundle = createCustomMedicineEntities(
    {
      nameWithDosage: 'Amoxicillin 500mg',
      unit: 'caps',
      storage: '15-25°C Ambient',
      initialStockPerClinic: 40,
      dailyUsePerClinic: 4,
      safetyBufferDays: 14,
      idSeed: '9001',
    },
    FACILITIES,
  );
  assert.equal(medBundle.medicine.id, 'MED-C9001');
  assert.equal(medBundle.batches.length, FACILITIES.length);
  assert.equal(medBundle.consumption.length, FACILITIES.length);

  const clinicBundle = createCustomClinicEntities(
    { label: 'Facility D', coldChainCapable: true, idSeed: 'D1' },
    MEDICINES,
  );
  assert.equal(clinicBundle.facility.id, 'FAC-D1');
  assert.equal(clinicBundle.batches.length, MEDICINES.length);
});

test('resolveScenarioPresetState adjusts surge burn rate and delivery delays accurately', () => {
  const base = resolveScenarioPresetState('baseline');
  const surge = resolveScenarioPresetState('respiratory-surge');
  const delay = resolveScenarioPresetState('supplier-delay');

  assert.equal(base.isBaseline, true);
  assert.equal(surge.isBaseline, false);
  assert.ok(surge.consumption[0].dailyBurnRate > base.consumption[0].dailyBurnRate);
  assert.equal(delay.medicines[0].leadTimeDays, base.medicines[0].leadTimeDays + 6);
});

test('serializeNetworkSnapshot formats compact AI payload cleanly', () => {
  const base = resolveScenarioPresetState('baseline');
  const forecasts = computeCellForecasts(base.facilities, base.medicines, base.batches, base.consumption);
  const expiry = computeExpiryRisks(base.facilities, base.medicines, forecasts);
  const transfers = generateTransferProposals(base.facilities, base.medicines, forecasts);
  const procurement = generateProcurementPlan(base.facilities, base.medicines, forecasts, transfers);

  const snapshot = serializeNetworkSnapshot({
    facilities: base.facilities,
    medicines: base.medicines,
    forecasts,
    expiryRisks: expiry,
    transfers,
    procurement,
  });

  assert.equal(snapshot.facilities.length, 3);
  assert.equal(snapshot.inventoryAndForecasts.length, base.facilities.length * base.medicines.length);
});
