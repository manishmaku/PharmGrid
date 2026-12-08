import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { BrainCircuit, ArrowRight } from 'lucide-react';
import { buildInbuiltActivityDigest } from '../engine/inbuiltAiEngine';
import { useReactiveMotion } from '../hooks/useReactiveMotion';
import type {
  AIDecisionBrief,
  AgentLogEntry,
  AuditLogEntry,
  CellForecast,
  ExpiryRiskItem,
  Facility,
  Medicine,
  ProcurementRecommendation,
  SeasonCondition,
  StorageCondition,
  SupplyAnalysisSummary,
  TransferProposal,
  WeatherColdChainReport,
} from '../types/supply';
import { SupplyPictorialHero } from './overview/SupplyPictorialHero';
import { SeasonalWeatherCard } from './overview/SeasonalWeatherCard';
import { RegionalDemandFlowCard } from './overview/RegionalDemandFlowCard';
import { PictorialTabGrid } from './overview/PictorialTabGrid';
import { InventoryMatrixTable } from './overview/InventoryMatrixTable';

interface OverviewViewProps {
  facilities: Facility[];
  medicines: Medicine[];
  forecasts: CellForecast[];
  expiryRisks: ExpiryRiskItem[];
  transfers: TransferProposal[];
  procurement: ProcurementRecommendation[];
  summary: SupplyAnalysisSummary;
  auditLog: AuditLogEntry[];
  agentLogs: AgentLogEntry[];
  aiBrief: AIDecisionBrief | null;
  weatherReport: WeatherColdChainReport;
  recalledLotNumbers: string[];
  simulatedDay: number;
  agentEnabled: boolean;
  safetyBufferDays: number;
  onChangeSafetyBufferDays: (days: number) => void;
  onSelectSeason: (seasonId: SeasonCondition, applyDemand: boolean) => void;
  onToggleRecallLot: (lotNumber: string) => void;
  onInspectCell: (facilityId: string, medicineId: string) => void;
  onGoToTab: (tab: 'expiry' | 'redistribution' | 'procurement' | 'ai' | 'agent') => void;
  onImportInventory: (rawText: string) => { ok: true; count: number } | { ok: false; error: string };
  onScanBarcode: (rawCode: string) => { ok: true; summary: string } | { ok: false; error: string };
  onAddMedicine: (input: {
    nameWithDosage: string;
    unit: string;
    storage: StorageCondition;
    initialStockPerClinic: number;
    dailyUsePerClinic: number;
  }) => void;
  onAddClinic: (input: { label: string; coldChainCapable: boolean }) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  facilities,
  medicines,
  forecasts,
  expiryRisks,
  transfers,
  procurement,
  summary,
  auditLog,
  agentLogs,
  aiBrief,
  weatherReport,
  recalledLotNumbers,
  simulatedDay,
  agentEnabled,
  safetyBufferDays,
  onChangeSafetyBufferDays,
  onSelectSeason,
  onToggleRecallLot,
  onInspectCell,
  onGoToTab,
  onImportInventory,
  onScanBarcode,
  onAddMedicine,
  onAddClinic,
}) => {
  const { prefersReducedMotion, breatheScale } = useReactiveMotion();

  const digest = useMemo(
    () =>
      buildInbuiltActivityDigest({
        auditLog,
        agentLogs,
        forecasts,
        transfers,
        procurement,
        aiBrief,
      }),
    [auditLog, agentLogs, forecasts, transfers, procurement, aiBrief],
  );

  return (
    <div className="space-y-6">
      <SupplyPictorialHero
        summary={summary}
        onGoToAgent={() => onGoToTab('agent')}
      />

      <motion.button
        type="button"
        onClick={() => onGoToTab('ai')}
        style={prefersReducedMotion ? undefined : { scale: breatheScale }}
        whileHover={prefersReducedMotion ? undefined : { y: -2 }}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
        aria-label="Open full AI report for recent supply activity"
        className="w-full text-left bg-white border border-slate-200 hover:border-teal-400 rounded-lg px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
      >
        <div className="flex items-center gap-3 min-w-0">
          <BrainCircuit className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-teal-800">AI Activity Digest</div>
            <div className="text-sm font-semibold text-slate-900 truncate">
              {digest.headline}
            </div>
          </div>
        </div>
        <span className="text-xs font-medium text-teal-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
          Open AI Report <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      </motion.button>

      <SeasonalWeatherCard
        report={weatherReport}
        recalledLotNumbers={recalledLotNumbers}
        onSelectSeason={onSelectSeason}
        onToggleRecallLot={onToggleRecallLot}
      />

      <RegionalDemandFlowCard
        facilities={facilities}
        forecasts={forecasts}
        seasonId={weatherReport.seasonId}
      />

      <PictorialTabGrid
        summary={summary}
        agentEnabled={agentEnabled}
        onGoToTab={onGoToTab}
      />

      <InventoryMatrixTable
        facilities={facilities}
        medicines={medicines}
        forecasts={forecasts}
        expiryRisks={expiryRisks}
        transfers={transfers}
        procurement={procurement}
        auditLog={auditLog}
        summary={summary}
        simulatedDay={simulatedDay}
        safetyBufferDays={safetyBufferDays}
        onChangeSafetyBufferDays={onChangeSafetyBufferDays}
        onInspectCell={onInspectCell}
        onGoToTab={(tab) => onGoToTab(tab)}
        onImportInventory={onImportInventory}
        onScanBarcode={onScanBarcode}
        onAddMedicine={onAddMedicine}
        onAddClinic={onAddClinic}
      />
    </div>
  );
};
