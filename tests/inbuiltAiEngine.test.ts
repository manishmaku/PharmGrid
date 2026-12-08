import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FACILITIES,
  MEDICINES,
  computeCellForecasts,
  computeExpiryRisks,
  createInitialBatches,
  createInitialConsumption,
  generateProcurementPlan,
  generateTransferProposals,
} from '../src/engine/supplyEngine.ts';
import {
  buildInbuiltActivityDigest,
  buildShiftHandoverReport,
} from '../src/engine/inbuiltAiEngine.ts';

test('buildInbuiltActivityDigest surfaces latest action or AI brief headline concisely', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const transfers = generateTransferProposals(FACILITIES, MEDICINES, forecasts);
  const procurement = generateProcurementPlan(FACILITIES, MEDICINES, forecasts, transfers);

  const initialDigest = buildInbuiltActivityDigest({
    auditLog: [],
    agentLogs: [],
    forecasts,
    transfers,
    procurement,
    aiBrief: null,
  });
  assert.ok(initialDigest.actionCount > 0);
  assert.ok(initialDigest.headline.includes('actions queued'));

  const auditDigest = buildInbuiltActivityDigest({
    auditLog: [
      {
        id: 'AUD-1',
        timestamp: '10:15',
        actor: 'Pharmacist',
        actionType: 'transfer_approved',
        summary: 'Sent 25 ampoules · Epinephrine 1mg/mL (Facility B → Facility A)',
      },
    ],
    agentLogs: [],
    forecasts,
    transfers,
    procurement,
    aiBrief: null,
  });
  assert.ok(auditDigest.headline.includes('Epinephrine 1mg/mL'));

  const aiDigest = buildInbuiltActivityDigest({
    auditLog: [],
    agentLogs: [],
    forecasts,
    transfers,
    procurement,
    aiBrief: {
      generatedAt: '2026-12-07T20:00:00Z',
      headline: 'Transfer Epinephrine 1mg/mL and expedite Meropenem 1g IV',
      executiveSummary: 'Summary',
      rootCauseAnalysis: [],
      redistributionGuidance: '',
      procurementGuidance: '',
      confidenceNotes: '',
    },
  });
  assert.equal(aiDigest.headline, 'Transfer Epinephrine 1mg/mL and expedite Meropenem 1g IV');
});

test('buildShiftHandoverReport includes urgent stockouts, expiry risks, and transfers', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const expiryRisks = computeExpiryRisks(FACILITIES, MEDICINES, forecasts);
  const transfers = generateTransferProposals(FACILITIES, MEDICINES, forecasts);
  const procurement = generateProcurementPlan(FACILITIES, MEDICINES, forecasts, transfers);

  const report = buildShiftHandoverReport({
    simulatedDay: 3,
    facilities: FACILITIES,
    medicines: MEDICINES,
    forecasts,
    expiryRisks,
    transfers,
    procurement,
    auditLog: [
      {
        id: 'AUD-2',
        timestamp: '11:00',
        actor: 'Director',
        actionType: 'procurement_approved',
        summary: 'Ordered 60 vials · Meropenem 1g IV',
      },
    ],
  });

  assert.ok(report.includes('PHARMGRID SHIFT HANDOVER · DAY 3'));
  assert.ok(report.includes('Epinephrine 1mg/mL'));
  assert.ok(report.includes('Ordered 60 vials · Meropenem 1g IV'));
});
