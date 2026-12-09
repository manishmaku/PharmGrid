import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Search,
  Upload,
  Download,
  Plus,
  FileText,
  QrCode,
  Columns2,
} from 'lucide-react';
import { buildSampleInventoryCsv } from '../../engine/csvImport';
import { buildShiftHandoverReport } from '../../engine/inbuiltAiEngine';
import { buildScenarioComparison } from '../../engine/weatherDemandEngine';
import { useReactiveMotion } from '../../hooks/useReactiveMotion';
import { ToolbarDrawers, type ToolbarDrawerType } from './ToolbarDrawers';
import type {
  AuditLogEntry,
  CellForecast,
  ExpiryRiskItem,
  Facility,
  Medicine,
  ProcurementRecommendation,
  StorageCondition,
  SupplyAnalysisSummary,
  TransferProposal,
} from '../../types/supply';

export type MatrixFilter = 'action' | 'all' | 'critical' | 'expiring' | 'surplus';

interface MatrixToolbarProps {
  facilities: Facility[];
  medicines: Medicine[];
  forecasts: CellForecast[];
  expiryRisks: ExpiryRiskItem[];
  transfers: TransferProposal[];
  procurement: ProcurementRecommendation[];
  auditLog: AuditLogEntry[];
  summary: SupplyAnalysisSummary;
  simulatedDay: number;
  safetyBufferDays: number;
  filter: MatrixFilter;
  searchQuery: string;
  onChangeFilter: (f: MatrixFilter) => void;
  onChangeSearch: (q: string) => void;
  onChangeSafetyBufferDays: (days: number) => void;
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

export const MatrixToolbar: React.FC<MatrixToolbarProps> = ({
  facilities,
  medicines,
  forecasts,
  expiryRisks,
  transfers,
  procurement,
  auditLog,
  summary,
  simulatedDay,
  safetyBufferDays,
  filter,
  searchQuery,
  onChangeFilter,
  onChangeSearch,
  onChangeSafetyBufferDays,
  onImportInventory,
  onScanBarcode,
  onAddMedicine,
  onAddClinic,
}) => {
  const { prefersReducedMotion, travelProgress } = useReactiveMotion();
  const [activeDrawer, setActiveDrawer] = useState<ToolbarDrawerType>('none');
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const scenarioComparison = useMemo(() => {
    if (activeDrawer !== 'compare') return [];
    const avgCoverDays = Number(
      (forecasts.reduce((s, c) => s + Math.min(60, c.daysOfCover), 0) / Math.max(1, forecasts.length)).toFixed(1),
    );
    return buildScenarioComparison({
      criticalCount: summary.criticalStockoutsCount,
      wasteUnits: summary.totalExpiringWasteUnits,
      transferCount: summary.activeTransferProposals,
      poCount: summary.procurementAlertsCount,
      avgCoverDays,
    });
  }, [activeDrawer, forecasts, summary]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2_000_000) {
      setStatusMsg({ ok: false, text: 'File exceeds the 2 MB import limit.' });
      return;
    }
    try {
      const text = await file.text();
      const res = onImportInventory(text);
      if (res.ok) {
        setStatusMsg({ ok: true, text: `Loaded ${res.count} rows` });
        onChangeFilter('all');
      } else {
        setStatusMsg({ ok: false, text: res.error });
      }
    } catch {
      setStatusMsg({ ok: false, text: 'Unable to read the selected file.' });
    }
  };

  const handleDownloadSample = () => {
    const csv = buildSampleInventoryCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'pharmgrid-sample-stock.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHandover = () => {
    const report = buildShiftHandoverReport({
      simulatedDay,
      facilities,
      medicines,
      forecasts,
      expiryRisks,
      transfers,
      procurement,
      auditLog,
    });
    const blob = new Blob([report], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pharmgrid-handover-day-${simulatedDay}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-base font-semibold text-slate-900 mr-1">Clinic Stock Table</h2>

          {[
            { id: 'medicine' as const, label: 'Add Medicine', title: 'Add a new medicine to clinic tracking', Icon: Plus },
            { id: 'clinic' as const, label: 'Add Clinic', title: 'Add a new clinic location', Icon: Plus },
            { id: 'qr' as const, label: 'Box Scan', title: 'Scan a medicine box barcode to update stock', Icon: QrCode },
            { id: 'compare' as const, label: 'Compare', title: 'Compare normal day vs surge scenarios', Icon: Columns2 },
          ].map(({ id, label, title, Icon }) => (
            <button
              key={id}
              type="button"
              title={title}
              onClick={() => setActiveDrawer((d) => (d === id ? 'none' : id))}
              aria-pressed={activeDrawer === id}
              className={`inline-flex items-center gap-1 px-2.5 py-1 border rounded-md text-xs font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                activeDrawer === id
                  ? 'bg-teal-50 border-teal-400 text-teal-900'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3 h-3" aria-hidden="true" />
              {label}
            </button>
          ))}

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Import CSV or JSON stock file"
          />
          <button
            type="button"
            title="Upload stock counts from a CSV or JSON file"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Upload className="w-3 h-3" aria-hidden="true" /> Import
          </button>
          <button
            type="button"
            title="Download a sample CSV template to fill in stock"
            onClick={handleDownloadSample}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-teal-800 hover:underline cursor-pointer"
          >
            <Download className="w-3 h-3" aria-hidden="true" /> Sample CSV
          </button>
          <button
            type="button"
            title="Download a plain-text shift handover summary"
            onClick={handleExportHandover}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileText className="w-3 h-3" aria-hidden="true" /> Handover
          </button>
          {statusMsg && (
            <span className={`text-xs font-medium ${statusMsg.ok ? 'text-emerald-700' : 'text-red-700'}`}>
              {statusMsg.text}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1">
            <label htmlFor="safety-buffer-slider" className="text-[11px] font-medium text-slate-700 whitespace-nowrap">
              Backup Days: <span className="font-mono font-semibold text-teal-800">{safetyBufferDays}d</span>
            </label>
            <input
              id="safety-buffer-slider"
              type="range"
              min={5}
              max={30}
              step={1}
              value={safetyBufferDays}
              onChange={(e) => onChangeSafetyBufferDays(Number(e.target.value))}
              className="w-20 accent-teal-700 cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Filter medicines">
            {(
              [
                { id: 'action', label: 'Needs Action' },
                { id: 'all', label: 'All' },
                { id: 'critical', label: 'Low' },
                { id: 'expiring', label: 'Expiring' },
                { id: 'surplus', label: 'Extra' },
              ] as const
            ).map((tab) => (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                onClick={() => onChangeFilter(tab.id)}
                aria-pressed={filter === tab.id}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </motion.button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <label htmlFor="medicine-search" className="sr-only">Search medicines</label>
            <input
              id="medicine-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Search medicine..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-40 focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
        </div>
      </div>

      <ToolbarDrawers
        activeDrawer={activeDrawer}
        prefersReducedMotion={prefersReducedMotion}
        travelProgress={travelProgress}
        scenarioComparison={scenarioComparison}
        onCloseDrawer={() => setActiveDrawer('none')}
        onChangeFilter={onChangeFilter}
        onScanBarcode={onScanBarcode}
        onStatusUpdate={setStatusMsg}
        onAddMedicine={onAddMedicine}
        onAddClinic={onAddClinic}
      />
    </div>
  );
};
