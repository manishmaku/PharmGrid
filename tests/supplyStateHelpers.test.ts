import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBarcodeScanToBatches,
  nextUiId,
  readJsonSafely,
} from '../src/engine/supplyStateHelpers.ts';
import { generateJoinCode } from '../src/services/clinicCloudSync.ts';
import { createInitialBatches } from '../src/data/seedData.ts';

test('nextUiId generates unique monotonic IDs with prefix', () => {
  const a = nextUiId('SCAN');
  const b = nextUiId('SCAN');
  assert.ok(a.startsWith('SCAN-'));
  assert.notEqual(a, b);
});

test('readJsonSafely handles empty text, HTML non-JSON errors, API JSON errors, and valid payloads', async () => {
  const emptyRes = new Response('', { status: 503 });
  const emptyParsed = await readJsonSafely(emptyRes);
  assert.equal(emptyParsed.ok, false);

  const htmlRes = new Response('<html><title>Starting Server...</title><body>Warming</body></html>', {
    status: 200,
  });
  const htmlParsed = await readJsonSafely(htmlRes);
  assert.equal(htmlParsed.ok, false);
  if (!htmlParsed.ok) {
    assert.ok(htmlParsed.error.includes('warming up'));
  }

  const apiErrRes = new Response(JSON.stringify({ error: 'Model busy' }), { status: 503 });
  const apiErrParsed = await readJsonSafely(apiErrRes);
  assert.equal(apiErrParsed.ok, false);
  if (!apiErrParsed.ok) {
    assert.equal(apiErrParsed.error, 'Model busy');
  }

  const okRes = new Response(JSON.stringify({ answer: 'Move 25 vials' }), { status: 200 });
  const okParsed = await readJsonSafely<{ answer: string }>(okRes);
  assert.equal(okParsed.ok, true);
  if (okParsed.ok) {
    assert.equal(okParsed.data.answer, 'Move 25 vials');
  }
});

test('applyBarcodeScanToBatches updates existing lot safely and adds new lot when unseen', () => {
  const batches = createInitialBatches();
  const sample = batches[0];

  const updated = applyBarcodeScanToBatches(batches, {
    facilityId: sample.facilityId,
    medicineId: sample.medicineId,
    lotNumber: sample.lotNumber,
    deltaUnits: 15,
  });
  const changed = updated.find((b) => b.id === sample.id);
  assert.equal(changed?.quantity, sample.quantity + 15);

  const added = applyBarcodeScanToBatches(batches, {
    facilityId: 'FAC-A',
    medicineId: 'MED-X',
    lotNumber: 'NEW-9901',
    deltaUnits: 40,
  });
  assert.equal(added.length, batches.length + 1);
  assert.equal(added[added.length - 1].lotNumber, 'NEW-9901');
  assert.equal(added[added.length - 1].quantity, 40);
});

test('generateJoinCode produces valid uppercase PG invite codes', () => {
  const code = generateJoinCode();
  assert.match(code, /^PG-[A-Z0-9]{6}$/);
});
