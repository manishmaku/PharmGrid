import type {
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
  ScenarioPreset,
} from '../types/supply';

export const FACILITIES: Facility[] = [
  {
    id: 'FAC-A',
    code: 'Facility A',
    name: 'St. Jude Regional Hospital',
    type: 'Acute & Trauma',
    beds: 420,
    region: 'North',
    coldChainCapable: true,
  },
  {
    id: 'FAC-B',
    code: 'Facility B',
    name: 'Metro Central Medical Center',
    type: 'Main Hub',
    beds: 680,
    region: 'Central',
    coldChainCapable: true,
  },
  {
    id: 'FAC-C',
    code: 'Facility C',
    name: 'Valley Community Clinic',
    type: 'Outpatient',
    beds: 140,
    region: 'East',
    coldChainCapable: true,
  },
];

export const DISTANCE_MATRIX: Record<string, Record<string, { km: number; hours: number }>> = {
  'FAC-A': {
    'FAC-A': { km: 0, hours: 0 },
    'FAC-B': { km: 18, hours: 1.2 },
    'FAC-C': { km: 34, hours: 2.2 },
  },
  'FAC-B': {
    'FAC-A': { km: 18, hours: 1.2 },
    'FAC-B': { km: 0, hours: 0 },
    'FAC-C': { km: 26, hours: 1.8 },
  },
  'FAC-C': {
    'FAC-A': { km: 34, hours: 2.2 },
    'FAC-B': { km: 26, hours: 1.8 },
    'FAC-C': { km: 0, hours: 0 },
  },
};

export const MEDICINES: Medicine[] = [
  {
    id: 'MED-X',
    code: '1mg/mL',
    name: 'Epinephrine 1mg/mL',
    genericClass: '1mg/mL',
    unit: 'ampoules',
    storage: '15-25°C Ambient',
    unitCostUsd: 14.5,
    leadTimeDays: 9,
    minOrderQty: 100,
    safetyBufferDays: 14,
    supplierName: 'Vanguard BioPharma',
    isEssential: true,
  },
  {
    id: 'MED-Y',
    code: '1g IV',
    name: 'Ceftriaxone 1g IV',
    genericClass: '1g IV',
    unit: 'vials',
    storage: '15-25°C Ambient',
    unitCostUsd: 8.2,
    leadTimeDays: 7,
    minOrderQty: 120,
    safetyBufferDays: 14,
    supplierName: 'MedCore Generics',
    isEssential: true,
  },
  {
    id: 'MED-Z',
    code: '100U/mL',
    name: 'Insulin Glargine 100U/mL',
    genericClass: '100U/mL',
    unit: 'pens',
    storage: '2-8°C Refrigerated',
    unitCostUsd: 32.0,
    leadTimeDays: 11,
    minOrderQty: 80,
    safetyBufferDays: 14,
    supplierName: 'Nordic ColdChain Rx',
    isEssential: true,
  },
  {
    id: 'MED-H',
    code: '5000U/mL',
    name: 'Heparin Sodium 5000U/mL',
    genericClass: '5000U/mL',
    unit: 'vials',
    storage: '15-25°C Ambient',
    unitCostUsd: 11.4,
    leadTimeDays: 6,
    minOrderQty: 100,
    safetyBufferDays: 14,
    supplierName: 'Vanguard BioPharma',
    isEssential: true,
  },
  {
    id: 'MED-M',
    code: '1g IV',
    name: 'Meropenem 1g IV',
    genericClass: '1g IV',
    unit: 'vials',
    storage: '15-25°C Ambient',
    unitCostUsd: 27.5,
    leadTimeDays: 12,
    minOrderQty: 60,
    safetyBufferDays: 14,
    supplierName: 'Apex Critical Care',
    isEssential: true,
  },
  {
    id: 'MED-S',
    code: '100mcg',
    name: 'Salbutamol 100mcg',
    genericClass: '100mcg',
    unit: 'inhalers',
    storage: '15-25°C Ambient',
    unitCostUsd: 9.8,
    leadTimeDays: 8,
    minOrderQty: 90,
    safetyBufferDays: 14,
    supplierName: 'RespiraPharma',
    isEssential: false,
  },
  {
    id: 'MED-O',
    code: '4mg/2mL',
    name: 'Ondansetron 4mg/2mL',
    genericClass: '4mg/2mL',
    unit: 'ampoules',
    storage: '15-25°C Ambient',
    unitCostUsd: 4.6,
    leadTimeDays: 5,
    minOrderQty: 150,
    safetyBufferDays: 14,
    supplierName: 'MedCore Generics',
    isEssential: false,
  },
];

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'baseline',
    label: 'Normal Day',
    description: 'Reference clinic stock',
  },
  {
    id: 'respiratory-surge',
    label: 'Flu & ICU Surge (+45%)',
    description: 'Higher daily usage',
  },
  {
    id: 'supplier-delay',
    label: 'Delivery Delay (+6d)',
    description: 'Longer delivery times',
  },
];

export function createInitialBatches(): InventoryBatch[] {
  return [
    { id: 'B-X-A1', facilityId: 'FAC-A', medicineId: 'MED-X', lotNumber: 'EPX-4104', quantity: 5, daysUntilExpiry: 68 },
    { id: 'B-X-B1', facilityId: 'FAC-B', medicineId: 'MED-X', lotNumber: 'EPX-3901', quantity: 60, daysUntilExpiry: 24 },
    { id: 'B-X-B2', facilityId: 'FAC-B', medicineId: 'MED-X', lotNumber: 'EPX-4210', quantity: 40, daysUntilExpiry: 112 },
    { id: 'B-X-C1', facilityId: 'FAC-C', medicineId: 'MED-X', lotNumber: 'EPX-4088', quantity: 20, daysUntilExpiry: 82 },

    { id: 'B-Y-A1', facilityId: 'FAC-A', medicineId: 'MED-Y', lotNumber: 'CEF-8812', quantity: 50, daysUntilExpiry: 26 },
    { id: 'B-Y-A2', facilityId: 'FAC-A', medicineId: 'MED-Y', lotNumber: 'CEF-9040', quantity: 30, daysUntilExpiry: 95 },
    { id: 'B-Y-B1', facilityId: 'FAC-B', medicineId: 'MED-Y', lotNumber: 'CEF-8921', quantity: 10, daysUntilExpiry: 54 },
    { id: 'B-Y-C1', facilityId: 'FAC-C', medicineId: 'MED-Y', lotNumber: 'CEF-8995', quantity: 15, daysUntilExpiry: 72 },

    { id: 'B-Z-A1', facilityId: 'FAC-A', medicineId: 'MED-Z', lotNumber: 'INS-2204', quantity: 20, daysUntilExpiry: 64 },
    { id: 'B-Z-B1', facilityId: 'FAC-B', medicineId: 'MED-Z', lotNumber: 'INS-2189', quantity: 15, daysUntilExpiry: 48 },
    { id: 'B-Z-C1', facilityId: 'FAC-C', medicineId: 'MED-Z', lotNumber: 'INS-1970', quantity: 70, daysUntilExpiry: 29 },
    { id: 'B-Z-C2', facilityId: 'FAC-C', medicineId: 'MED-Z', lotNumber: 'INS-2311', quantity: 50, daysUntilExpiry: 115 },

    { id: 'B-H-A1', facilityId: 'FAC-A', medicineId: 'MED-H', lotNumber: 'HEP-5510', quantity: 14, daysUntilExpiry: 90 },
    { id: 'B-H-B1', facilityId: 'FAC-B', medicineId: 'MED-H', lotNumber: 'HEP-5512', quantity: 28, daysUntilExpiry: 85 },
    { id: 'B-H-C1', facilityId: 'FAC-C', medicineId: 'MED-H', lotNumber: 'HEP-5520', quantity: 18, daysUntilExpiry: 102 },

    { id: 'B-M-A1', facilityId: 'FAC-A', medicineId: 'MED-M', lotNumber: 'MER-7102', quantity: 9, daysUntilExpiry: 75 },
    { id: 'B-M-B1', facilityId: 'FAC-B', medicineId: 'MED-M', lotNumber: 'MER-7109', quantity: 18, daysUntilExpiry: 88 },
    { id: 'B-M-C1', facilityId: 'FAC-C', medicineId: 'MED-M', lotNumber: 'MER-7115', quantity: 12, daysUntilExpiry: 94 },

    { id: 'B-S-A1', facilityId: 'FAC-A', medicineId: 'MED-S', lotNumber: 'SAL-3011', quantity: 45, daysUntilExpiry: 21 },
    { id: 'B-S-A2', facilityId: 'FAC-A', medicineId: 'MED-S', lotNumber: 'SAL-3190', quantity: 25, daysUntilExpiry: 130 },
    { id: 'B-S-B1', facilityId: 'FAC-B', medicineId: 'MED-S', lotNumber: 'SAL-3110', quantity: 62, daysUntilExpiry: 108 },
    { id: 'B-S-C1', facilityId: 'FAC-C', medicineId: 'MED-S', lotNumber: 'SAL-3155', quantity: 14, daysUntilExpiry: 77 },

    { id: 'B-O-A1', facilityId: 'FAC-A', medicineId: 'MED-O', lotNumber: 'OND-6102', quantity: 95, daysUntilExpiry: 140 },
    { id: 'B-O-B1', facilityId: 'FAC-B', medicineId: 'MED-O', lotNumber: 'OND-6108', quantity: 130, daysUntilExpiry: 155 },
    { id: 'B-O-C1', facilityId: 'FAC-C', medicineId: 'MED-O', lotNumber: 'OND-6120', quantity: 64, daysUntilExpiry: 128 },
  ];
}

/**
 * Computes weighted daily burn rate incorporating positive demand acceleration slope
 * so rising consumption spikes are surfaced earlier before stockouts hit.
 */
export function buildConsumption(
  facilityId: string,
  medicineId: string,
  dailyHistory: number[],
): ConsumptionRecord {
  const recentSlice = dailyHistory.slice(-5);
  const priorSlice = dailyHistory.slice(0, 9);
  const recentAvg = recentSlice.reduce((a, b) => a + b, 0) / Math.max(1, recentSlice.length);
  const priorAvg = priorSlice.reduce((a, b) => a + b, 0) / Math.max(1, priorSlice.length);
  const surgeBoost = Math.max(0, (recentAvg - priorAvg) * 0.25);
  const dailyBurnRate = Number((recentAvg * 0.65 + priorAvg * 0.35 + surgeBoost).toFixed(2));
  const trendPct = priorAvg > 0 ? Number((((recentAvg - priorAvg) / priorAvg) * 100).toFixed(1)) : 0;
  return { facilityId, medicineId, dailyHistory, dailyBurnRate, trendPct };
}

export function createInitialConsumption(): ConsumptionRecord[] {
  return [
    buildConsumption('FAC-A', 'MED-X', [1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 2, 1, 2]),
    buildConsumption('FAC-B', 'MED-X', [2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 2, 1, 2, 2]),
    buildConsumption('FAC-C', 'MED-X', [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),

    buildConsumption('FAC-A', 'MED-Y', [2, 1, 2, 2, 1, 2, 1, 2, 1, 2, 2, 1, 2, 1]),
    buildConsumption('FAC-B', 'MED-Y', [3, 3, 2, 3, 3, 3, 3, 4, 3, 3, 3, 4, 3, 3]),
    buildConsumption('FAC-C', 'MED-Y', [2, 2, 3, 2, 2, 3, 2, 2, 3, 3, 2, 3, 2, 3]),

    buildConsumption('FAC-A', 'MED-Z', [2, 2, 3, 2, 2, 2, 3, 2, 2, 3, 2, 3, 2, 2]),
    buildConsumption('FAC-B', 'MED-Z', [3, 3, 3, 3, 4, 3, 3, 3, 4, 3, 3, 4, 3, 4]),
    buildConsumption('FAC-C', 'MED-Z', [1, 2, 1, 1, 2, 1, 2, 1, 1, 1, 2, 1, 2, 1]),

    buildConsumption('FAC-A', 'MED-H', [3, 2, 3, 3, 2, 3, 3, 2, 3, 3, 3, 3, 3, 3]),
    buildConsumption('FAC-B', 'MED-H', [3, 4, 3, 3, 4, 3, 4, 3, 4, 3, 4, 4, 3, 4]),
    buildConsumption('FAC-C', 'MED-H', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]),

    buildConsumption('FAC-A', 'MED-M', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 2, 3]),
    buildConsumption('FAC-B', 'MED-M', [2, 2, 3, 2, 2, 3, 2, 3, 2, 3, 2, 3, 3, 2]),
    buildConsumption('FAC-C', 'MED-M', [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 2, 1]),

    buildConsumption('FAC-A', 'MED-S', [1, 1, 2, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2]),
    buildConsumption('FAC-B', 'MED-S', [2, 3, 2, 2, 3, 2, 2, 3, 2, 2, 3, 2, 2, 3]),
    buildConsumption('FAC-C', 'MED-S', [2, 2, 2, 2, 2, 3, 2, 2, 3, 2, 3, 2, 3, 2]),

    buildConsumption('FAC-A', 'MED-O', [3, 3, 4, 3, 3, 4, 3, 3, 4, 3, 3, 4, 3, 4]),
    buildConsumption('FAC-B', 'MED-O', [4, 5, 4, 4, 5, 4, 5, 4, 4, 5, 4, 5, 4, 4]),
    buildConsumption('FAC-C', 'MED-O', [2, 2, 3, 2, 2, 2, 3, 2, 2, 2, 3, 2, 2, 2]),
  ];
}
