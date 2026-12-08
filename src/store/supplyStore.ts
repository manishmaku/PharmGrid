import {
  FACILITIES,
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../data/seedData';
import { createDefaultAgentRules } from '../engine/agentEngine';
import type { Facility, PersistedSupplyState, SeasonCondition } from '../types/supply';

const STORAGE_KEY = 'pharmgrid.supply_state.v1';
const VALID_SEASONS = new Set<SeasonCondition>(['monsoon', 'winter-flu', 'heatwave', 'pollen-peak']);

export function createDefaultSupplyState(): PersistedSupplyState {
  return {
    schemaVersion: 1,
    scenarioId: 'baseline',
    seasonId: 'monsoon',
    simulatedDay: 0,
    globalSafetyBufferDays: 14,
    recalledLotNumbers: [],
    supplierSplits: {},
    facilities: FACILITIES,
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

    const validFacilities: Facility[] = Array.isArray(parsed.facilities)
      ? parsed.facilities.filter(
          (f): f is Facility =>
            Boolean(
              f &&
                typeof f === 'object' &&
                typeof f.id === 'string' &&
                typeof f.code === 'string' &&
                typeof f.name === 'string',
            ),
        )
      : FACILITIES;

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

    const bufferDays =
      typeof parsed.globalSafetyBufferDays === 'number' &&
      Number.isFinite(parsed.globalSafetyBufferDays) &&
      parsed.globalSafetyBufferDays >= 5 &&
      parsed.globalSafetyBufferDays <= 30
        ? Math.round(parsed.globalSafetyBufferDays)
        : 14;

    const seasonId: SeasonCondition =
      typeof parsed.seasonId === 'string' && VALID_SEASONS.has(parsed.seasonId as SeasonCondition)
        ? (parsed.seasonId as SeasonCondition)
        : 'monsoon';

    const recalledLotNumbers = Array.isArray(parsed.recalledLotNumbers)
      ? parsed.recalledLotNumbers.filter((x): x is string => typeof x === 'string')
      : [];

    const supplierSplits =
      parsed.supplierSplits && typeof parsed.supplierSplits === 'object' && !Array.isArray(parsed.supplierSplits)
        ? parsed.supplierSplits
        : {};

    return {
      schemaVersion: 1,
      scenarioId: parsed.scenarioId,
      seasonId,
      simulatedDay:
        typeof parsed.simulatedDay === 'number' && Number.isFinite(parsed.simulatedDay) && parsed.simulatedDay >= 0
          ? parsed.simulatedDay
          : 0,
      globalSafetyBufferDays: bufferDays,
      recalledLotNumbers,
      supplierSplits,
      facilities: validFacilities.length >= 2 ? validFacilities : FACILITIES,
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
