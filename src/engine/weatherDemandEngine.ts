import {
  computeCellForecasts,
  computeExpiryRisks,
  computeSummary,
  generateProcurementPlan,
  generateTransferProposals,
} from './supplyEngine';
import { resolveScenarioPresetState } from './supplyActions';
import type {
  CellForecast,
  ColdChainRecallAlert,
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
  ScannedBarcodeEntry,
  SeasonCondition,
  SupplierSplitRatio,
  WeatherColdChainReport,
  WeatherDemandShift,
} from '../types/supply';

export interface SeasonProfile {
  id: SeasonCondition;
  label: string;
  ambientTempC: number;
  humidityPct: number;
  headline: string;
  drivers: Record<string, { disease: string; pctChange: number }>;
}

export const SEASON_PROFILES: Record<SeasonCondition, SeasonProfile> = {
  monsoon: {
    id: 'monsoon',
    label: 'Rainy Season Surge',
    ambientTempC: 31,
    humidityPct: 86,
    headline: 'Heavy rain raises infection and stomach medicine need (+28%).',
    drivers: {
      'MED-Y': { disease: 'Rainy Infections', pctChange: 28 },
      'MED-O': { disease: 'Stomach Flu / Dengue', pctChange: 32 },
      'MED-M': { disease: 'Strong Infection Care', pctChange: 22 },
      'MED-X': { disease: 'Severe Allergy / Bite', pctChange: 15 },
    },
  },
  'winter-flu': {
    id: 'winter-flu',
    label: 'Winter Flu & Breathing Wave',
    ambientTempC: 6,
    humidityPct: 48,
    headline: 'Cold weather raises inhaler and infection need (+38%).',
    drivers: {
      'MED-S': { disease: 'Asthma / Cold Air', pctChange: 38 },
      'MED-M': { disease: 'Winter Chest Care', pctChange: 34 },
      'MED-Y': { disease: 'Winter Flu', pctChange: 24 },
      'MED-H': { disease: 'Blood Clot Care', pctChange: 14 },
    },
  },
  heatwave: {
    id: 'heatwave',
    label: 'Heatwave Fridge Risk',
    ambientTempC: 41,
    humidityPct: 34,
    headline: 'High heat puts fridge-stored insulin at risk of warming up.',
    drivers: {
      'MED-Z': { disease: 'Fridge Warmed Up', pctChange: 20 },
      'MED-X': { disease: 'Heat Shock Care', pctChange: 26 },
      'MED-O': { disease: 'Heat Dehydration', pctChange: 24 },
    },
  },
  'pollen-peak': {
    id: 'pollen-peak',
    label: 'Spring Allergy Peak',
    ambientTempC: 22,
    humidityPct: 62,
    headline: 'Spring pollen raises allergy and inhaler usage (+34%).',
    drivers: {
      'MED-X': { disease: 'Severe Allergy', pctChange: 34 },
      'MED-S': { disease: 'Breathing Trouble', pctChange: 29 },
    },
  },
};

export function buildWeatherColdChainReport(params: {
  seasonId: SeasonCondition;
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  consumption: ConsumptionRecord[];
  recalledLotNumbers: string[];
}): WeatherColdChainReport {
  const { seasonId, facilities, medicines, batches, consumption, recalledLotNumbers } = params;
  const profile = SEASON_PROFILES[seasonId];
  const facMap = new Map(facilities.map((f) => [f.id, f]));
  const recalledSet = new Set(recalledLotNumbers);

  const demandShifts: WeatherDemandShift[] = medicines
    .filter((m) => Boolean(profile.drivers[m.id]))
    .map((med) => {
      const driver = profile.drivers[med.id];
      const medCons = consumption.filter((c) => c.medicineId === med.id);
      const baseTotal = medCons.reduce((s, c) => s + c.dailyBurnRate, 0);
      const adjusted = Number((baseTotal * (1 + driver.pctChange / 100)).toFixed(1));
      return {
        medicineId: med.id,
        medicineName: med.name,
        diseaseDriver: driver.disease,
        demandChangePct: driver.pctChange,
        adjustedDailyBurn: adjusted,
      };
    });

  const coldChainAlerts: ColdChainRecallAlert[] = [];
  for (const batch of batches) {
    const med = medicines.find((m) => m.id === batch.medicineId);
    if (!med || (med.storage !== '2-8°C Refrigerated' && !recalledSet.has(batch.lotNumber))) {
      continue;
    }
    const fac = facMap.get(batch.facilityId);
    if (!fac) continue;

    // Excursion temperature reflects heatwave stress or near-expiry risk lot
    const baseExcursion =
      seasonId === 'heatwave' ? 11.4 : batch.daysUntilExpiry <= 35 ? 9.2 : 6.8;
    const isAtRisk = baseExcursion > 8.0 || recalledSet.has(batch.lotNumber);
    if (!isAtRisk) continue;

    coldChainAlerts.push({
      batchId: batch.id,
      lotNumber: batch.lotNumber,
      facilityId: fac.id,
      facilityCode: fac.code,
      medicineId: med.id,
      medicineName: med.name,
      quantity: batch.quantity,
      unit: med.unit,
      tempExcursionC: baseExcursion,
      recalled: recalledSet.has(batch.lotNumber),
    });
  }

  return {
    seasonId,
    seasonLabel: profile.label,
    ambientTempC: profile.ambientTempC,
    humidityPct: profile.humidityPct,
    headline: profile.headline,
    demandShifts,
    coldChainAlerts,
  };
}

export function applySeasonalDemandShifts(
  consumption: ConsumptionRecord[],
  seasonId: SeasonCondition,
): ConsumptionRecord[] {
  const drivers = SEASON_PROFILES[seasonId].drivers;
  return consumption.map((rec) => {
    const driver = drivers[rec.medicineId];
    if (!driver) return rec;
    const factor = 1 + driver.pctChange / 100;
    return {
      ...rec,
      dailyBurnRate: Number((rec.dailyBurnRate * factor).toFixed(2)),
      trendPct: Number((rec.trendPct + driver.pctChange).toFixed(1)),
    };
  });
}

export function filterRecalledBatches(
  batches: InventoryBatch[],
  recalledLotNumbers: string[],
): InventoryBatch[] {
  if (recalledLotNumbers.length === 0) return batches;
  const set = new Set(recalledLotNumbers);
  return batches.map((b) => (set.has(b.lotNumber) ? { ...b, quantity: 0 } : b));
}

/**
 * Parses QR / GS1 barcode strings such as "PG|MED-X|FAC-A|EPX-4104|+25"
 * or simple lot lookups like "EPX-4104:+20".
 */
export function parseScannedBarcode(
  rawCode: string,
  batches: InventoryBatch[],
  defaultDelta = 20,
): { ok: true; entry: ScannedBarcodeEntry } | { ok: false; error: string } {
  const clean = rawCode.trim().slice(0, 120);
  if (!clean) return { ok: false, error: 'Enter or scan a QR / barcode string.' };

  if (clean.includes('|')) {
    const parts = clean.split('|').map((p) => p.trim());
    const medId = parts[1];
    const facId = parts[2];
    const lotNumber = parts[3] || 'SCAN-LOT';
    const qtyRaw = parts[4] ? Number(parts[4].replace('+', '')) : defaultDelta;
    if (!medId || !facId || !Number.isFinite(qtyRaw) || qtyRaw === 0) {
      return { ok: false, error: 'Invalid QR barcode format.' };
    }
    return {
      ok: true,
      entry: {
        rawCode: clean,
        medicineId: medId,
        facilityId: facId,
        lotNumber,
        deltaUnits: Math.max(-200, Math.min(500, Math.round(qtyRaw))),
      },
    };
  }

  const [lotPart, qtyPart] = clean.split(':').map((s) => s.trim());
  const match = batches.find((b) => b.lotNumber.toLowerCase() === lotPart.toLowerCase());
  if (!match) {
    return { ok: false, error: `Lot "${lotPart}" not found.` };
  }

  const delta = qtyPart ? Number(qtyPart.replace('+', '')) : defaultDelta;
  return {
    ok: true,
    entry: {
      rawCode: clean,
      medicineId: match.medicineId,
      facilityId: match.facilityId,
      lotNumber: match.lotNumber,
      deltaUnits: Number.isFinite(delta) && delta !== 0 ? Math.max(-200, Math.min(500, Math.round(delta))) : defaultDelta,
    },
  };
}

export function computeSupplierSplitPlan(params: {
  totalQty: number;
  unitCostUsd: number;
  primaryLeadDays: number;
  primarySupplier: string;
  splitRatio: SupplierSplitRatio;
}) {
  const { totalQty, unitCostUsd, primaryLeadDays, primarySupplier, splitRatio } = params;
  const primaryPct = splitRatio === '100-0' ? 100 : splitRatio === '60-40' ? 60 : 50;
  const secondaryPct = 100 - primaryPct;
  const primaryQty = Math.round((totalQty * primaryPct) / 100);
  const secondaryQty = Math.max(0, totalQty - primaryQty);
  const backupSupplier = secondaryQty > 0 ? 'Backup Regional MedSupply' : null;
  const blendedLeadDays =
    secondaryQty > 0 ? Math.max(2, primaryLeadDays - 2) : primaryLeadDays;
  const estimatedCost = Number(
    (primaryQty * unitCostUsd + secondaryQty * unitCostUsd * 1.06).toFixed(0),
  );

  return {
    splitRatio,
    primaryPct,
    secondaryPct,
    primaryQty,
    secondaryQty,
    primarySupplier,
    backupSupplier,
    blendedLeadDays,
    estimatedCost,
  };
}

export interface ScenarioCompareMetrics {
  id: string;
  label: string;
  criticalCount: number;
  wasteUnits: number;
  transferCount: number;
  poCount: number;
  avgCoverDays: number;
}

export function buildScenarioComparison(
  liveMetrics: Omit<ScenarioCompareMetrics, 'id' | 'label'>,
): ScenarioCompareMetrics[] {
  const presets: Array<{ id: string; label: string }> = [
    { id: 'baseline', label: 'Normal Day' },
    { id: 'respiratory-surge', label: 'Flu & ICU (+45%)' },
    { id: 'supplier-delay', label: 'Delivery Delay (+6d)' },
  ];

  const rows: ScenarioCompareMetrics[] = presets.map((preset) => {
    const state = resolveScenarioPresetState(preset.id);
    const forecasts = computeCellForecasts(
      state.facilities,
      state.medicines,
      state.batches,
      state.consumption,
    );
    const expiryRisks = computeExpiryRisks(state.facilities, state.medicines, forecasts);
    const transfers = generateTransferProposals(state.facilities, state.medicines, forecasts);
    const procurement = generateProcurementPlan(
      state.facilities,
      state.medicines,
      forecasts,
      transfers,
    );
    const summary = computeSummary(forecasts, expiryRisks, transfers, procurement);
    const avgCoverDays = Number(
      (forecasts.reduce((s, c) => s + Math.min(60, c.daysOfCover), 0) / Math.max(1, forecasts.length)).toFixed(1),
    );
    return {
      id: preset.id,
      label: preset.label,
      criticalCount: summary.criticalStockoutsCount,
      wasteUnits: summary.totalExpiringWasteUnits,
      transferCount: summary.activeTransferProposals,
      poCount: summary.procurementAlertsCount,
      avgCoverDays,
    };
  });

  return [{ id: 'live', label: 'Current Live', ...liveMetrics }, ...rows];
}

export type DemandHorizonYears = 1 | 2 | 5;

export interface RegionalDemandRow {
  region: string;
  facilityCount: number;
  dailyBurnRate: number;
  projectedUnits: number;
  shareRatio: number;
  growthPct: number;
}

const HORIZON_GROWTH: Record<DemandHorizonYears, { factor: number; growthPct: number }> = {
  1: { factor: 1.0, growthPct: 0 },
  2: { factor: 1.09, growthPct: 9 },
  5: { factor: 1.28, growthPct: 28 },
};

const SEASON_FLOW_FACTOR: Record<SeasonCondition, number> = {
  monsoon: 1.06,
  'winter-flu': 1.07,
  heatwave: 1.04,
  'pollen-peak': 1.03,
};

/**
 * Computes 1-year, 2-year, and 5-year regional medicine demand flows
 * grouped by clinic region from live forecast burn rates and active season.
 */
export function computeRegionalDemandFlow(params: {
  horizonYears: DemandHorizonYears;
  facilities: Facility[];
  forecasts: CellForecast[];
  seasonId: SeasonCondition;
}): RegionalDemandRow[] {
  const { horizonYears, facilities, forecasts, seasonId } = params;
  const { factor, growthPct } = HORIZON_GROWTH[horizonYears];
  const seasonBoost = SEASON_FLOW_FACTOR[seasonId] ?? 1;

  const regionBuckets = new Map<string, { facilityIds: Set<string>; dailyBurn: number }>();
  for (const fac of facilities) {
    const key = fac.region || 'Central';
    const existing = regionBuckets.get(key) ?? { facilityIds: new Set<string>(), dailyBurn: 0 };
    existing.facilityIds.add(fac.id);
    regionBuckets.set(key, existing);
  }

  for (const cell of forecasts) {
    const fac = facilities.find((f) => f.id === cell.facilityId);
    const key = fac?.region || 'Central';
    const bucket = regionBuckets.get(key);
    if (bucket) {
      bucket.dailyBurn += cell.dailyBurnRate;
    }
  }

  const rawRows = Array.from(regionBuckets.entries()).map(([region, bucket]) => {
    const projectedUnits = Math.round(bucket.dailyBurn * 365 * horizonYears * factor * seasonBoost);
    return {
      region,
      facilityCount: bucket.facilityIds.size,
      dailyBurnRate: Number((bucket.dailyBurn * factor * seasonBoost).toFixed(1)),
      projectedUnits,
      growthPct,
    };
  });

  const totalProjected = Math.max(
    1,
    rawRows.reduce((s, r) => s + r.projectedUnits, 0),
  );

  return rawRows
    .sort((a, b) => b.projectedUnits - a.projectedUnits)
    .map((r) => ({
      ...r,
      shareRatio: Number(Math.min(1, Math.max(0.18, r.projectedUnits / totalProjected)).toFixed(2)),
    }));
}

