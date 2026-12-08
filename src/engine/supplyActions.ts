import {
  DISTANCE_MATRIX,
  FACILITIES,
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../data/seedData';
import type {
  CellForecast,
  ConsumptionRecord,
  ExpiryRiskItem,
  Facility,
  InventoryBatch,
  Medicine,
  ProcurementRecommendation,
  StorageCondition,
  TransferProposal,
} from '../types/supply';

export interface CustomMedicineInput {
  nameWithDosage: string;
  unit: string;
  storage: StorageCondition;
  initialStockPerClinic: number;
  dailyUsePerClinic: number;
  safetyBufferDays: number;
  idSeed?: string;
}

export function getFacilityDistance(fromId: string, toId: string): { km: number; hours: number } {
  return DISTANCE_MATRIX[fromId]?.[toId] ?? { km: 25, hours: 1.5 };
}

export function createCustomMedicineEntities(
  input: CustomMedicineInput,
  facilities: Facility[],
): { medicine: Medicine; batches: InventoryBatch[]; consumption: ConsumptionRecord[] } {
  const cleanName = input.nameWithDosage.trim().slice(0, 60);
  const seed = input.idSeed ?? Date.now().toString().slice(-4);
  const medId = `MED-C${seed}`;
  const unit = input.unit.trim() || 'vials';
  const qty = Math.max(0, Math.min(500, Math.round(input.initialStockPerClinic)));
  const burn = Math.max(0.5, Math.min(20, Number(input.dailyUsePerClinic) || 2));

  const medicine: Medicine = {
    id: medId,
    code: cleanName,
    name: cleanName,
    genericClass: cleanName,
    unit,
    storage: input.storage,
    unitCostUsd: 12,
    leadTimeDays: 7,
    minOrderQty: 80,
    safetyBufferDays: input.safetyBufferDays,
    supplierName: 'Regional Supplier',
    isEssential: true,
  };

  const batches: InventoryBatch[] = facilities.map((fac, idx) => ({
    id: `B-${medId}-${fac.id}-${idx + 1}`,
    facilityId: fac.id,
    medicineId: medId,
    lotNumber: `CUS-${100 + idx}`,
    quantity: idx === 0 ? Math.max(2, Math.round(qty * 0.3)) : qty,
    daysUntilExpiry: idx === 1 ? 28 : 95,
  }));

  const consumption: ConsumptionRecord[] = facilities.map((fac) => ({
    facilityId: fac.id,
    medicineId: medId,
    dailyHistory: Array(14).fill(burn),
    dailyBurnRate: burn,
    trendPct: 0,
  }));

  return { medicine, batches, consumption };
}

export function createCustomClinicEntities(
  input: { label: string; coldChainCapable: boolean; idSeed?: string },
  medicines: Medicine[],
): { facility: Facility; batches: InventoryBatch[]; consumption: ConsumptionRecord[] } {
  const cleanLabel = input.label.trim().slice(0, 32);
  const seed = input.idSeed ?? Date.now().toString().slice(-4);
  const facId = `FAC-${seed}`;

  const facility: Facility = {
    id: facId,
    code: cleanLabel,
    name: cleanLabel,
    type: 'Clinic',
    beds: 180,
    region: 'Local',
    coldChainCapable: input.coldChainCapable,
  };

  const batches: InventoryBatch[] = medicines.map((med, idx) => ({
    id: `B-${med.id}-${facId}-${idx + 1}`,
    facilityId: facId,
    medicineId: med.id,
    lotNumber: `CLN-${200 + idx}`,
    quantity: idx % 2 === 0 ? 12 : 45,
    daysUntilExpiry: 85,
  }));

  const consumption: ConsumptionRecord[] = medicines.map((med) => ({
    facilityId: facId,
    medicineId: med.id,
    dailyHistory: Array(14).fill(2),
    dailyBurnRate: 2,
    trendPct: 0,
  }));

  return { facility, batches, consumption };
}

export function resolveScenarioPresetState(scenarioId: string): {
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  consumption: ConsumptionRecord[];
  isBaseline: boolean;
} {
  const freshBatches = createInitialBatches();
  const freshCons = createInitialConsumption();

  if (scenarioId === 'respiratory-surge') {
    return {
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches: freshBatches,
      consumption: freshCons.map((c) =>
        ['MED-X', 'MED-Y', 'MED-S', 'MED-M'].includes(c.medicineId)
          ? {
              ...c,
              dailyBurnRate: Number((c.dailyBurnRate * 1.45).toFixed(2)),
              trendPct: Number((c.trendPct + 45).toFixed(1)),
            }
          : c,
      ),
      isBaseline: false,
    };
  }

  if (scenarioId === 'supplier-delay') {
    return {
      facilities: FACILITIES,
      medicines: MEDICINES.map((m) => ({ ...m, leadTimeDays: m.leadTimeDays + 6 })),
      batches: freshBatches,
      consumption: freshCons,
      isBaseline: false,
    };
  }

  return {
    facilities: FACILITIES,
    medicines: MEDICINES,
    batches: freshBatches,
    consumption: freshCons,
    isBaseline: true,
  };
}

export function serializeNetworkSnapshot(params: {
  facilities: Facility[];
  medicines: Medicine[];
  forecasts: CellForecast[];
  expiryRisks: ExpiryRiskItem[];
  transfers: TransferProposal[];
  procurement: ProcurementRecommendation[];
}) {
  const { facilities, medicines, forecasts, expiryRisks, transfers, procurement } = params;
  const medMap = new Map(medicines.map((m) => [m.id, m]));
  const facMap = new Map(facilities.map((f) => [f.id, f]));

  return {
    facilities: facilities.map((f) => ({ id: f.id, code: f.code, name: f.name, beds: f.beds })),
    inventoryAndForecasts: forecasts.map((f) => {
      const med = medMap.get(f.medicineId);
      const fac = facMap.get(f.facilityId);
      return {
        facility: fac?.code,
        medicine: med?.name,
        storage: med?.storage,
        leadTimeDays: med?.leadTimeDays,
        totalUnits: f.totalUnits,
        unit: med?.unit,
        dailyBurnRate: f.dailyBurnRate,
        daysOfCover: f.daysOfCover,
        riskLevel: f.riskLevel,
        projectedWasteUnits: f.projectedWasteUnits,
        earliestExpiryDays: f.earliestExpiryDays,
      };
    }),
    expiryRisks: expiryRisks.slice(0, 8),
    transferProposals: transfers.map((t) => ({
      id: t.id,
      medicine: t.medicineName,
      from: t.fromFacilityCode,
      to: t.toFacilityCode,
      lotNumber: t.lotNumber,
      batchExpiryDays: t.batchExpiryDays,
      qty: t.recommendedQty,
      status: t.status,
      destCoverBefore: t.destDaysCoverBefore,
      destCoverAfter: t.destDaysCoverAfter,
      wastePreventedUnits: t.wastePreventedUnits,
    })),
    procurementRecommendations: procurement.map((p) => ({
      id: p.id,
      medicine: p.medicineName,
      supplier: p.supplierName,
      leadTimeDays: p.leadTimeDays,
      networkStock: p.totalNetworkStock,
      networkDailyBurn: p.networkDailyBurn,
      networkDaysOfCover: p.networkDaysOfCover,
      recommendedOrderQty: p.recommendedOrderQty,
      urgency: p.urgency,
      status: p.status,
    })),
  };
}
