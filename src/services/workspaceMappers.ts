import { FACILITIES, MEDICINES, createInitialConsumption } from '../data/seedData';
import type {
  AuditLogEntry,
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
  SeasonCondition,
} from '../types/supply';

const SEED_CONSUMPTION = createInitialConsumption();
const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export interface WorkspaceMetadata {
  id: string;
  name: string;
  ownerId: string;
  joinCode: string;
  seasonId: SeasonCondition;
  simulatedDay: number;
  globalSafetyBufferDays: number;
  agentEnabled: boolean;
}

export function safeId(raw: string, fallbackPrefix: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
  if (clean && VALID_ID_REGEX.test(clean)) return clean;
  return `${fallbackPrefix}-${Date.now()}`;
}

export function clampStr(raw: string, minLen: number, maxLen: number, fallback: string): string {
  const cleaned = String(raw || '').replace(/[\x00-\x1F\x7F]/g, '').trim();
  if (cleaned.length < minLen) return fallback.slice(0, maxLen);
  return cleaned.slice(0, maxLen);
}

export function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function generateJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'PG-';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function mapRemoteWorkspace(id: string, d: Record<string, unknown>): WorkspaceMetadata {
  return {
    id,
    name: String(d.name ?? 'Shared Clinic Network'),
    ownerId: String(d.ownerId ?? ''),
    joinCode: String(d.joinCode ?? ''),
    seasonId: (d.seasonId as SeasonCondition) ?? 'monsoon',
    simulatedDay: Number(d.simulatedDay ?? 0),
    globalSafetyBufferDays: Number(d.globalSafetyBufferDays ?? 14),
    agentEnabled: Boolean(d.agentEnabled),
  };
}

export function mapRemoteFacility(id: string, data: Record<string, unknown>): Facility {
  const seedFac = FACILITIES.find((f) => f.id === id);
  return {
    id,
    code: String(data.code ?? id),
    name: String(data.name ?? data.code ?? id),
    type: seedFac?.type ?? 'Clinic',
    beds: seedFac?.beds ?? 40,
    region: seedFac?.region ?? 'Central Region',
    coldChainCapable: Boolean(data.coldChainCapable),
  };
}

export function mapRemoteMedicine(id: string, data: Record<string, unknown>): Medicine {
  const seedMed = MEDICINES.find((m) => m.id === id);
  return {
    id,
    code: id,
    name: String(data.name ?? 'Medicine'),
    genericClass: seedMed?.genericClass ?? 'Essential Medicine',
    unit: String(data.unit ?? 'units'),
    storage: data.storage === '2-8°C Refrigerated' ? '2-8°C Refrigerated' : '15-25°C Ambient',
    unitCostUsd: Number(data.unitCostUsd ?? 25),
    leadTimeDays: Number(data.leadTimeDays ?? 5),
    minOrderQty: seedMed?.minOrderQty ?? 20,
    safetyBufferDays: Number(data.safetyBufferDays ?? 14),
    supplierName: seedMed?.supplierName ?? 'MedCore Wholesale',
    isEssential: seedMed?.isEssential ?? true,
  };
}

export function mapRemoteBatches(
  docs: Array<{ id: string; data: Record<string, unknown> }>,
): { batches: InventoryBatch[]; recalledLots: string[] } {
  const batches: InventoryBatch[] = [];
  const recalled = new Set<string>();
  for (const docItem of docs) {
    const data = docItem.data;
    const lotNumber = String(data.lotNumber ?? docItem.id);
    if (data.recalled === true) recalled.add(lotNumber);
    batches.push({
      id: docItem.id,
      facilityId: String(data.facilityId ?? ''),
      medicineId: String(data.medicineId ?? ''),
      lotNumber,
      quantity: Number(data.quantity ?? 0),
      daysUntilExpiry: Number(data.daysUntilExpiry ?? 60),
    });
  }
  return { batches, recalledLots: Array.from(recalled) };
}

export function mapRemoteConsumption(data: Record<string, unknown>): ConsumptionRecord {
  const facilityId = String(data.facilityId ?? '');
  const medicineId = String(data.medicineId ?? '');
  const dailyBurnRate = Number(data.dailyBurnRate ?? 1);
  const seedRec = SEED_CONSUMPTION.find(
    (r) => r.facilityId === facilityId && r.medicineId === medicineId,
  );
  return {
    facilityId,
    medicineId,
    dailyHistory: seedRec?.dailyHistory ?? Array.from({ length: 14 }, () => Math.round(dailyBurnRate)),
    dailyBurnRate,
    trendPct: seedRec?.trendPct ?? 0,
  };
}

export function mapRemoteAuditLog(id: string, data: Record<string, unknown>): AuditLogEntry {
  return {
    id,
    timestamp: 'Synced',
    actor: String(data.actor ?? 'Staff'),
    actionType: (data.actionType as AuditLogEntry['actionType']) ?? 'simulation_updated',
    summary: String(data.summary ?? ''),
  };
}

export function toFacilityPayload(fac: Facility, ownerId: string) {
  return {
    code: clampStr(fac.code, 1, 60, fac.id),
    name: clampStr(fac.name, 1, 120, fac.code),
    coldChainCapable: Boolean(fac.coldChainCapable),
    ownerId,
  };
}

export function toMedicinePayload(med: Medicine, ownerId: string) {
  return {
    name: clampStr(med.name, 1, 140, 'Medicine'),
    unit: clampStr(med.unit, 1, 32, 'units'),
    storage: med.storage === '2-8°C Refrigerated' ? '2-8°C Refrigerated' : '15-25°C Ambient',
    safetyBufferDays: clampNum(Math.round(med.safetyBufferDays), 5, 30),
    unitCostUsd: clampNum(med.unitCostUsd, 0, 50000),
    leadTimeDays: clampNum(Math.round(med.leadTimeDays), 1, 60),
    ownerId,
  };
}

export function toBatchPayload(item: InventoryBatch, updatedBy: string, recalled = false) {
  return {
    facilityId: safeId(item.facilityId, 'FAC'),
    medicineId: safeId(item.medicineId, 'MED'),
    lotNumber: clampStr(item.lotNumber, 1, 64, 'LOT-1'),
    quantity: clampNum(Math.round(item.quantity), 0, 100000),
    daysUntilExpiry: clampNum(Math.round(item.daysUntilExpiry), -365, 3650),
    recalled,
    updatedBy,
  };
}

export function toConsumptionPayload(facilityId: string, medicineId: string, dailyBurnRate: number, updatedBy: string) {
  return {
    facilityId: safeId(facilityId, 'FAC'),
    medicineId: safeId(medicineId, 'MED'),
    dailyBurnRate: clampNum(dailyBurnRate, 0.1, 500),
    updatedBy,
  };
}

