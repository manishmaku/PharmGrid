import {
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../data/seedData';
import { createDefaultAgentRules } from '../engine/agentEngine';
import type { PersistedSupplyState } from '../types/supply';

const STORAGE_KEY = 'pharmgrid.supply_state.v1';

export function createDefaultSupplyState(): PersistedSupplyState {
  return {
    schemaVersion: 1,
    scenarioId: 'baseline',
    simulatedDay: 0,
    batches: createInitialBatches(),
    consumption: createInitialConsumption(),
    medicines: MEDICINES,
    resolvedTransfers: {},
    orderedPOs: {},
    auditLog: [],
    agentEnabled: false,
    agentRules: createDefaultAgentRules(),
    agentLogs: [],
  };
}

export function loadSupplyState(): PersistedSupplyState {
  if (typeof window === 'undefined') {
    return createDefaultSupplyState();
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSupplyState();

    const parsed = JSON.parse(raw) as Partial<PersistedSupplyState>;
    if (
      parsed?.schemaVersion !== 1 ||
      !Array.isArray(parsed.batches) ||
      !Array.isArray(parsed.consumption) ||
      !Array.isArray(parsed.medicines) ||
      typeof parsed.scenarioId !== 'string'
    ) {
      return createDefaultSupplyState();
    }

    const validBatches = parsed.batches.filter(
      (b) =>
        b &&
        typeof b === 'object' &&
        typeof b.id === 'string' &&
        typeof b.facilityId === 'string' &&
        typeof b.medicineId === 'string' &&
        typeof b.quantity === 'number' &&
        Number.isFinite(b.quantity) &&
        b.quantity >= 0 &&
        typeof b.daysUntilExpiry === 'number' &&
        Number.isFinite(b.daysUntilExpiry),
    );

    const validConsumption = parsed.consumption.filter(
      (c) =>
        c &&
        typeof c === 'object' &&
        typeof c.facilityId === 'string' &&
        typeof c.medicineId === 'string' &&
        typeof c.dailyBurnRate === 'number' &&
        Number.isFinite(c.dailyBurnRate) &&
        c.dailyBurnRate > 0,
    );

    const validMedicines = parsed.medicines.filter(
      (m) =>
        m &&
        typeof m === 'object' &&
        typeof m.id === 'string' &&
        typeof m.name === 'string' &&
        typeof m.leadTimeDays === 'number' &&
        Number.isFinite(m.leadTimeDays),
    );

    if (validBatches.length === 0 || validConsumption.length === 0 || validMedicines.length === 0) {
      return createDefaultSupplyState();
    }

    const validRules = Array.isArray(parsed.agentRules)
      ? parsed.agentRules.filter(
          (r) =>
            r &&
            typeof r === 'object' &&
            typeof r.id === 'string' &&
            typeof r.label === 'string' &&
            typeof r.triggerDaysLeft === 'number',
        )
      : createDefaultAgentRules();

    return {
      schemaVersion: 1,
      scenarioId: parsed.scenarioId,
      simulatedDay:
        typeof parsed.simulatedDay === 'number' && Number.isFinite(parsed.simulatedDay) && parsed.simulatedDay >= 0
          ? parsed.simulatedDay
          : 0,
      batches: validBatches,
      consumption: validConsumption,
      medicines: validMedicines,
      resolvedTransfers:
        parsed.resolvedTransfers && typeof parsed.resolvedTransfers === 'object' && !Array.isArray(parsed.resolvedTransfers)
          ? parsed.resolvedTransfers
          : {},
      orderedPOs:
        parsed.orderedPOs && typeof parsed.orderedPOs === 'object' && !Array.isArray(parsed.orderedPOs)
          ? parsed.orderedPOs
          : {},
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      agentEnabled: Boolean(parsed.agentEnabled),
      agentRules: validRules,
      agentLogs: Array.isArray(parsed.agentLogs) ? parsed.agentLogs : [],
    };
  } catch {
    return createDefaultSupplyState();
  }
}

export function saveSupplyState(state: PersistedSupplyState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode errors safely
  }
}

export function clearSupplyState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore safely
  }
}
