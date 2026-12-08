import test from 'node:test';
import assert from 'node:assert/strict';
import { FACILITIES, MEDICINES } from '../src/data/seedData.ts';
import { buildSampleInventoryCsv, parseInventoryImport } from '../src/engine/csvImport.ts';
import { createDefaultSupplyState, loadSupplyState, saveSupplyState, clearSupplyState } from '../src/store/supplyStore.ts';

function withMockStorage(fn: (store: Map<string, string>) => void) {
  const store = new Map<string, string>();
  const origWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };
  try {
    fn(store);
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = origWindow;
    }
  }
}

test('loadSupplyState falls back cleanly on missing or corrupted localStorage', () => {
  withMockStorage((store) => {
    const def = loadSupplyState();
    assert.equal(def.schemaVersion, 1);
    assert.ok(def.batches.length > 0);

    store.set('pharmgrid.supply_state.v1', '{broken-json');
    const recovered = loadSupplyState();
    assert.equal(recovered.scenarioId, 'baseline');
    assert.equal(recovered.batches.length, def.batches.length);

    store.set('pharmgrid.supply_state.v1', JSON.stringify({ schemaVersion: 1, batches: [{ id: 'bad' }] }));
    const invalidRowsRecovered = loadSupplyState();
    assert.equal(invalidRowsRecovered.batches.length, def.batches.length);
  });
});

test('saveSupplyState and clearSupplyState round-trip persisted state safely', () => {
  withMockStorage(() => {
    const state = createDefaultSupplyState();
    state.simulatedDay = 4;
    state.agentEnabled = true;
    state.globalSafetyBufferDays = 21;
    state.facilities = [
      ...FACILITIES,
      {
        id: 'FAC-D',
        code: 'Facility D',
        name: 'Facility D',
        type: 'Clinic',
        beds: 180,
        region: 'Local',
        coldChainCapable: true,
      },
    ];
    saveSupplyState(state);

    const loaded = loadSupplyState();
    assert.equal(loaded.simulatedDay, 4);
    assert.equal(loaded.agentEnabled, true);
    assert.equal(loaded.globalSafetyBufferDays, 21);
    assert.equal(loaded.facilities?.length, 4);

    clearSupplyState();
    const afterClear = loadSupplyState();
    assert.equal(afterClear.simulatedDay, 0);
    assert.equal(afterClear.agentEnabled, false);
    assert.equal(afterClear.globalSafetyBufferDays, 14);
    assert.equal(afterClear.facilities?.length, 3);
  });
});

test('parseInventoryImport handles valid CSV, JSON, and rejects malformed inputs safely', () => {
  const sampleCsv = buildSampleInventoryCsv();
  const csvRes = parseInventoryImport(sampleCsv, FACILITIES, MEDICINES);
  assert.equal(csvRes.ok, true);
  if (csvRes.ok) {
    assert.equal(csvRes.count, 8);
  }

  const jsonRes = parseInventoryImport(
    JSON.stringify([{ facilityId: 'FAC-A', medicineId: 'MED-X', quantity: 25, daysUntilExpiry: 45 }]),
    FACILITIES,
    MEDICINES,
  );
  assert.equal(jsonRes.ok, true);
  if (jsonRes.ok) {
    assert.equal(jsonRes.batches[0].quantity, 25);
  }

  assert.equal(parseInventoryImport('', FACILITIES, MEDICINES).ok, false);
  assert.equal(parseInventoryImport('{bad', FACILITIES, MEDICINES).ok, false);
  assert.equal(
    parseInventoryImport('facilityId,medicineId,quantity,daysUntilExpiry\nFAC-BAD,MED-BAD,10,20', FACILITIES, MEDICINES).ok,
    false,
  );
});
