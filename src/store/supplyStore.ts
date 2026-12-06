import {
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../data/seedData';
import type { PersistedSupplyState } from '../types/supply';

const STORAGE_KEY = 'pharmgrid.supply_state.v1';

export function createDefaultSupplyState(): PersistedSupplyState {
  return {
    schemaVersion: 1,
    scenarioId: 'baseline',
    batches: createInitialBatches(),
    consumption: createInitialConsumption(),
    medicines: MEDICINES,
    resolvedTransfers: {},
    orderedPOs: {},
    auditLog: [],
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

    return {
      schemaVersion: 1,
      scenarioId: parsed.scenarioId,
      batches: parsed.batches,
      consumption: parsed.consumption,
      medicines: parsed.medicines,
      resolvedTransfers: parsed.resolvedTransfers ?? {},
      orderedPOs: parsed.orderedPOs ?? {},
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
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
