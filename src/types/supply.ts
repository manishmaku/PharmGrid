export type StorageCondition = '15-25°C Ambient' | '2-8°C Refrigerated';

export type RiskLevel = 'critical' | 'warning' | 'nominal' | 'surplus';

export type ExpiryActionType =
  | 'Send to Another Clinic'
  | 'Use First Locally'
  | 'Return to Supplier';

export type TransferStatus = 'proposed' | 'dispatched' | 'declined';

export type ProcurementStatus = 'recommended' | 'ordered';

export interface Facility {
  id: string;
  code: string;
  name: string;
  type: string;
  beds: number;
  region: string;
  coldChainCapable: boolean;
}

export interface Medicine {
  id: string;
  code: string;
  name: string;
  genericClass: string;
  unit: string;
  storage: StorageCondition;
  unitCostUsd: number;
  leadTimeDays: number;
  minOrderQty: number;
  safetyBufferDays: number;
  supplierName: string;
  isEssential: boolean;
}

export interface InventoryBatch {
  id: string;
  facilityId: string;
  medicineId: string;
  lotNumber: string;
  quantity: number;
  daysUntilExpiry: number;
}

export interface ConsumptionRecord {
  facilityId: string;
  medicineId: string;
  /** 14 daily historical consumption figures (oldest -> yesterday) */
  dailyHistory: number[];
  /** Weighted & trend-adjusted daily usage rate */
  dailyBurnRate: number;
  /** % change comparing last 5 days vs prior 9 days */
  trendPct: number;
}

export interface CellForecast {
  facilityId: string;
  medicineId: string;
  totalUnits: number;
  dailyBurnRate: number;
  trendPct: number;
  daysOfCover: number;
  projectedStockoutDay: number | null;
  riskLevel: RiskLevel;
  expiringSoonUnits: number;
  projectedWasteUnits: number;
  earliestExpiryDays: number | null;
  batches: InventoryBatch[];
  dailyHistory: number[];
}

export interface ExpiryRiskItem {
  batchId: string;
  lotNumber: string;
  facilityId: string;
  facilityCode: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  quantity: number;
  daysUntilExpiry: number;
  dailyBurnRate: number;
  projectedConsumedBeforeExpiry: number;
  projectedWasteUnits: number;
  estimatedWasteValueUsd: number;
  recommendedAction: ExpiryActionType;
  targetFacilityId?: string;
  targetFacilityCode?: string;
}

export interface TransferProposal {
  id: string;
  medicineId: string;
  medicineName: string;
  medicineCode: string;
  unit: string;
  storage: StorageCondition;
  fromFacilityId: string;
  fromFacilityCode: string;
  fromFacilityName: string;
  toFacilityId: string;
  toFacilityCode: string;
  toFacilityName: string;
  lotNumber: string;
  batchExpiryDays: number;
  recommendedQty: number;
  maxTransferableQty: number;
  distanceKm: number;
  estimatedTransitHours: number;
  transportMode: string;
  transportCostUsd: number;
  sourceDaysCoverBefore: number;
  sourceDaysCoverAfter: number;
  destDaysCoverBefore: number;
  destDaysCoverAfter: number;
  wastePreventedUnits: number;
  costSavedUsd: number;
  rationale: string;
  status: TransferStatus;
  authorizedBy?: string;
  updatedAt?: string;
}

export interface ProcurementRecommendation {
  id: string;
  medicineId: string;
  medicineName: string;
  medicineCode: string;
  unit: string;
  supplierName: string;
  leadTimeDays: number;
  totalNetworkStock: number;
  networkDailyBurn: number;
  networkDaysOfCover: number;
  recommendedOrderQty: number;
  estimatedCostUsd: number;
  urgency: 'expedited' | 'standard' | 'scheduled';
  primaryFacilityId: string;
  primaryFacilityCode: string;
  rationale: string;
  status: ProcurementStatus;
  approvedBy?: string;
  updatedAt?: string;
  expectedDeliveryDay?: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actionType: 'transfer_approved' | 'transfer_declined' | 'procurement_approved' | 'simulation_updated';
  summary: string;
}

export interface ScenarioPreset {
  id: string;
  label: string;
  description: string;
}

export interface SupplyAnalysisSummary {
  criticalStockoutsCount: number;
  warningStockoutsCount: number;
  totalExpiringWasteUnits: number;
  totalValueAtRiskUsd: number;
  activeTransferProposals: number;
  procurementAlertsCount: number;
  totalNetworkUnits: number;
}

export interface AIDecisionBrief {
  generatedAt: string;
  headline: string;
  executiveSummary: string;
  rootCauseAnalysis: Array<{
    medicineName: string;
    affectedFacilities: string[];
    whyShortageOccurs: string;
    recommendedAction: string;
    riskReductionImpact: string;
    priority: 'Critical' | 'High' | 'Moderate';
  }>;
  redistributionGuidance: string;
  procurementGuidance: string;
  confidenceNotes: string;
}

export interface ResolvedTransferRecord {
  proposalSnapshot: TransferProposal;
  status: 'dispatched' | 'declined';
  qty: number;
  actor: string;
  updatedAt: string;
}

export interface OrderedProcurementRecord {
  status: 'ordered';
  qty: number;
  approvedBy: string;
  updatedAt: string;
  expectedDeliveryDay?: number;
  deliveryFacilityId?: string;
}

export type AgentActionPolicy = 'auto_transfer' | 'auto_order' | 'transfer_then_order';

export interface AgentRule {
  id: string;
  label: string;
  medicineId: string;
  triggerDaysLeft: number;
  policy: AgentActionPolicy;
  orderQuantityOverride?: number;
  enabled: boolean;
}

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  simulatedDay: number;
  source: 'autopilot' | 'command';
  actionSummary: string;
  reason: string;
}

export interface AgentCommandPlan {
  explanation: string;
  newRules: Array<{
    label: string;
    medicineId: string;
    triggerDaysLeft: number;
    policy: AgentActionPolicy;
    orderQuantityOverride?: number;
  }>;
  immediateActions: Array<{
    type: 'dispatch_transfer' | 'place_order' | 'advance_days' | 'enable_autopilot' | 'disable_autopilot';
    medicineId?: string;
    quantity?: number;
    days?: number;
  }>;
}

export interface UndoActionSnapshot {
  id: string;
  label: string;
  batches: InventoryBatch[];
  resolvedTransfers: Record<string, ResolvedTransferRecord>;
  orderedPOs: Record<string, OrderedProcurementRecord>;
  auditLog: AuditLogEntry[];
}

export type SeasonCondition = 'monsoon' | 'winter-flu' | 'heatwave' | 'pollen-peak';

export interface WeatherDemandShift {
  medicineId: string;
  medicineName: string;
  diseaseDriver: string;
  demandChangePct: number;
  adjustedDailyBurn: number;
}

export interface ColdChainRecallAlert {
  batchId: string;
  lotNumber: string;
  facilityId: string;
  facilityCode: string;
  medicineId: string;
  medicineName: string;
  quantity: number;
  unit: string;
  tempExcursionC: number;
  recalled: boolean;
}

export interface WeatherColdChainReport {
  seasonId: SeasonCondition;
  seasonLabel: string;
  ambientTempC: number;
  humidityPct: number;
  headline: string;
  demandShifts: WeatherDemandShift[];
  coldChainAlerts: ColdChainRecallAlert[];
}

export type SupplierSplitRatio = '100-0' | '60-40' | '50-50';

export interface ScannedBarcodeEntry {
  rawCode: string;
  medicineId: string;
  facilityId: string;
  lotNumber: string;
  deltaUnits: number;
}

export interface PersistedSupplyState {
  schemaVersion: 1;
  scenarioId: string;
  seasonId?: SeasonCondition;
  simulatedDay?: number;
  globalSafetyBufferDays?: number;
  recalledLotNumbers?: string[];
  supplierSplits?: Record<string, SupplierSplitRatio>;
  facilities?: Facility[];
  batches: InventoryBatch[];
  consumption: ConsumptionRecord[];
  medicines: Medicine[];
  resolvedTransfers: Record<string, ResolvedTransferRecord>;
  orderedPOs: Record<string, OrderedProcurementRecord>;
  auditLog: AuditLogEntry[];
  agentEnabled?: boolean;
  agentRules?: AgentRule[];
  agentLogs?: AgentLogEntry[];
}
