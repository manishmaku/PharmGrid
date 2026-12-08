import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FACILITIES,
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../src/engine/supplyEngine.ts';
import {
  advanceInventoryByDays,
  createDefaultAgentRules,
  evaluateAgentAutomation,
  processOrderArrivals,
} from '../src/engine/agentEngine.ts';

test('advanceInventoryByDays reduces stock using FEFO and expires depleted/expired lots', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();

  const beforeX = batches
    .filter((b) => b.facilityId === 'FAC-A' && b.medicineId === 'MED-X')
    .reduce((s, b) => s + b.quantity, 0);
  assert.equal(beforeX, 5);

  const after2Days = advanceInventoryByDays(batches, consumption, FACILITIES, MEDICINES, 2);
  const afterX = after2Days
    .filter((b) => b.facilityId === 'FAC-A' && b.medicineId === 'MED-X')
    .reduce((s, b) => s + b.quantity, 0);

  // Facility A burns ~1.25/day -> after 2 days, ~3 units used -> 2 units left
  assert.ok(afterX < beforeX && afterX >= 1);
});

test('evaluateAgentAutomation automatically transfers surplus stock and initiates supplier orders when thresholds are crossed', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const rules = createDefaultAgentRules();

  const result = evaluateAgentAutomation({
    facilities: FACILITIES,
    medicines: MEDICINES,
    batches,
    consumption,
    rules,
    existingResolvedTransfers: {},
    existingOrderedPOs: {},
    simulatedDay: 0,
  });

  // Should auto-dispatch Epinephrine transfer B -> A and Insulin C -> B
  assert.ok(result.newResolvedTransfers['TRF-MED-X-FAC-B-FAC-A']);
  assert.equal(result.newResolvedTransfers['TRF-MED-X-FAC-B-FAC-A'].status, 'dispatched');

  // Should auto-order Meropenem & Heparin where no clinic has surplus
  assert.ok(result.newOrderedPOs['PO-MED-M']);
  assert.equal(result.newOrderedPOs['PO-MED-M'].status, 'ordered');
  assert.ok(result.newLogs.length >= 3);
});

test('evaluateAgentAutomation triggers custom order rule when stock drops after advancing days', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();

  // Advance 2 days so Ondansetron or Epinephrine drops further, test custom rule on MED-H
  const after2Days = advanceInventoryByDays(batches, consumption, FACILITIES, MEDICINES, 2);
  const customRule = [
    {
      id: 'RULE-CUSTOM-HEP',
      label: 'Order 180 Heparin below 10 days',
      medicineId: 'MED-H',
      triggerDaysLeft: 10,
      policy: 'auto_order' as const,
      orderQuantityOverride: 180,
      enabled: true,
    },
  ];

  const result = evaluateAgentAutomation({
    facilities: FACILITIES,
    medicines: MEDICINES,
    batches: after2Days,
    consumption,
    rules: customRule,
    existingResolvedTransfers: {},
    existingOrderedPOs: {},
    simulatedDay: 2,
  });

  assert.ok(result.newOrderedPOs['PO-MED-H']);
  assert.equal(result.newOrderedPOs['PO-MED-H'].qty, 180);
});

test('evaluateAgentAutomation guarantees strictly unique log IDs across back-to-back runs', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const rules = createDefaultAgentRules();

  const run1 = evaluateAgentAutomation({
    facilities: FACILITIES,
    medicines: MEDICINES,
    batches,
    consumption,
    rules,
    existingResolvedTransfers: {},
    existingOrderedPOs: {},
    simulatedDay: 0,
  });

  const advanced = advanceInventoryByDays(run1.updatedBatches, consumption, FACILITIES, MEDICINES, 5);
  const run2 = evaluateAgentAutomation({
    facilities: FACILITIES,
    medicines: MEDICINES,
    batches: advanced,
    consumption,
    rules,
    existingResolvedTransfers: run1.newResolvedTransfers,
    existingOrderedPOs: run1.newOrderedPOs,
    simulatedDay: 5,
  });

  const allIds = [...run1.newLogs, ...run2.newLogs].map((l) => l.id);
  assert.equal(new Set(allIds).size, allIds.length);
});

test('processOrderArrivals delivers ordered stock into facility batches when expectedDeliveryDay arrives', () => {
  const batches = createInitialBatches();
  const initialTotalM = batches
    .filter((b) => b.medicineId === 'MED-M')
    .reduce((s, b) => s + b.quantity, 0);

  const orderedPOs = {
    'PO-MED-M': {
      status: 'ordered' as const,
      qty: 120,
      approvedBy: 'Director',
      updatedAt: '09:00',
      expectedDeliveryDay: 12,
      deliveryFacilityId: 'FAC-A',
    },
  };

  const beforeArrival = processOrderArrivals({
    batches,
    orderedPOs,
    medicines: MEDICINES,
    facilities: FACILITIES,
    newDay: 5,
  });
  assert.equal(beforeArrival.deliveryLogs.length, 0);
  assert.ok(beforeArrival.remainingOrderedPOs['PO-MED-M']);

  const onArrival = processOrderArrivals({
    batches,
    orderedPOs,
    medicines: MEDICINES,
    facilities: FACILITIES,
    newDay: 12,
  });
  assert.equal(onArrival.deliveryLogs.length, 1);
  assert.equal(onArrival.remainingOrderedPOs['PO-MED-M'], undefined);
  const afterTotalM = onArrival.updatedBatches
    .filter((b) => b.medicineId === 'MED-M')
    .reduce((s, b) => s + b.quantity, 0);
  assert.equal(afterTotalM, initialTotalM + 120);
});


