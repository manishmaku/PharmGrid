import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, AlertTriangle } from 'lucide-react';
import { useReactiveMotion } from '../../hooks/useReactiveMotion';
import { KpiMeterStrip, ScrollFillBar } from '../shared/KpiMeterStrip';
import { MatrixToolbar, type MatrixFilter } from './MatrixToolbar';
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

interface InventoryMatrixTableProps {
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
  onChangeSafetyBufferDays: (days: number) => void;
  onInspectCell: (facilityId: string, medicineId: string) => void;
  onGoToTab: (tab: 'redistribution' | 'procurement') => void;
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

export const InventoryMatrixTable: React.FC<InventoryMatrixTableProps> = ({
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
  onChangeSafetyBufferDays,
  onInspectCell,
  onGoToTab,
  onImportInventory,
  onScanBarcode,
  onAddMedicine,
  onAddClinic,
}) => {
  const { prefersReducedMotion, barBoost } = useReactiveMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<MatrixFilter>('action');

  const { cellMap, cellsByMed, transferByMed, poByMed } = useMemo(() => {
    const cMap = new Map<string, CellForecast>();
    const byMed = new Map<string, CellForecast[]>();
    for (const f of forecasts) {
      cMap.set(`${f.facilityId}:${f.medicineId}`, f);
      const list = byMed.get(f.medicineId);
      if (list) list.push(f);
      else byMed.set(f.medicineId, [f]);
    }
    const tMap = new Map<string, TransferProposal>();
    for (const t of transfers) {
      if (t.status !== 'declined' && !tMap.has(t.medicineId)) {
        tMap.set(t.medicineId, t);
      }
    }
    const pMap = new Map<string, ProcurementRecommendation>();
    for (const p of procurement) {
      if (p.status !== 'ordered' && !pMap.has(p.medicineId)) {
        pMap.set(p.medicineId, p);
      }
    }
    return { cellMap: cMap, cellsByMed: byMed, transferByMed: tMap, poByMed: pMap };
  }, [forecasts, transfers, procurement]);

  const filteredMedicines = useMemo(
    () =>
      medicines.filter((med) => {
        const q = searchQuery.trim().toLowerCase();
        if (q && !med.name.toLowerCase().includes(q)) return false;

        const medCells = cellsByMed.get(med.id) ?? [];
        const hasTransfer = transferByMed.has(med.id);
        const hasPO = poByMed.has(med.id);

        if (filter === 'action') {
          return (
            hasTransfer ||
            hasPO ||
            medCells.some((c) => c.riskLevel === 'critical' || c.riskLevel === 'warning' || c.projectedWasteUnits > 0)
          );
        }
        if (filter === 'critical') return medCells.some((c) => c.riskLevel === 'critical' || c.riskLevel === 'warning');
        if (filter === 'expiring') return medCells.some((c) => c.projectedWasteUnits > 0 || (c.earliestExpiryDays ?? 999) <= 35);
        if (filter === 'surplus') return medCells.some((c) => c.riskLevel === 'surplus');
        return true;
      }),
    [medicines, searchQuery, filter, cellsByMed, transferByMed, poByMed],
  );

  const getCellStyle = (riskLevel: CellForecast['riskLevel']) => {
    switch (riskLevel) {
      case 'critical':
        return { bg: 'bg-red-50/75 hover:bg-red-50', bar: 'bg-red-600', label: 'Urgent', labelColor: 'text-red-700', metricColor: 'text-red-800' };
      case 'warning':
        return { bg: 'bg-amber-50/75 hover:bg-amber-50', bar: 'bg-amber-600', label: 'Low', labelColor: 'text-amber-800', metricColor: 'text-amber-900' };
      case 'surplus':
        return { bg: 'bg-teal-50/50 hover:bg-teal-50', bar: 'bg-teal-700', label: 'Extra', labelColor: 'text-teal-800', metricColor: 'text-teal-900' };
      default:
        return { bg: 'bg-white hover:bg-slate-50', bar: 'bg-emerald-600', label: 'OK', labelColor: 'text-emerald-700', metricColor: 'text-slate-900' };
    }
  };

  return (
    <div id="live-stock-matrix" className="scroll-mt-32 space-y-5">
      <KpiMeterStrip
        ariaLabel="Stock Headlines"
        items={[
          {
            label: 'Running Out (≤5d)',
            value: String(summary.criticalStockoutsCount),
            subValue: <span className="text-xs text-slate-600 font-mono">+{summary.warningStockoutsCount} low</span>,
            valueClassName: 'text-red-700',
            barClassName: 'bg-red-600',
            ratio: summary.criticalStockoutsCount / 6,
          },
          {
            label: 'Expiring Unused',
            value: `${summary.totalExpiringWasteUnits}u`,
            subValue: <span className="text-xs text-amber-800 font-mono font-medium">${summary.totalValueAtRiskUsd.toLocaleString()}</span>,
            valueClassName: 'text-amber-800',
            barClassName: 'bg-amber-600',
            ratio: summary.totalExpiringWasteUnits / 100,
          },
          {
            label: 'Ready to Share',
            value: String(summary.activeTransferProposals),
            subValue: (
              <button type="button" onClick={() => onGoToTab('redistribution')} className="text-xs font-medium text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer">
                Share <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            ),
            valueClassName: 'text-teal-800',
            barClassName: 'bg-teal-700',
            ratio: summary.activeTransferProposals / 5,
          },
          {
            label: 'Orders Needed',
            value: String(summary.procurementAlertsCount),
            subValue: (
              <button type="button" onClick={() => onGoToTab('procurement')} className="text-xs font-medium text-slate-700 hover:text-slate-950 inline-flex items-center gap-1 cursor-pointer">
                Order <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            ),
            barClassName: 'bg-slate-800',
            ratio: summary.procurementAlertsCount / 5,
          },
        ]}
      />

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <MatrixToolbar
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
          filter={filter}
          searchQuery={searchQuery}
          onChangeFilter={setFilter}
          onChangeSearch={setSearchQuery}
          onChangeSafetyBufferDays={onChangeSafetyBufferDays}
          onImportInventory={onImportInventory}
          onScanBarcode={onScanBarcode}
          onAddMedicine={onAddMedicine}
          onAddClinic={onAddClinic}
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th scope="col" className="py-3 px-5 min-w-[200px]">Medicine &amp; Dosage</th>
                {facilities.map((fac) => (
                  <th scope="col" key={fac.id} className="py-3 px-4 min-w-[165px]">
                    <span className="text-slate-900 font-semibold">{fac.code}</span>
                  </th>
                ))}
                <th scope="col" className="py-3 px-5 min-w-[190px]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredMedicines.length === 0 ? (
                <tr>
                  <td colSpan={facilities.length + 2} className="py-8 text-center text-sm text-slate-600">
                    No matching medicines.{' '}
                    <button type="button" onClick={() => { setFilter('all'); setSearchQuery(''); }} className="text-teal-800 font-medium underline cursor-pointer">
                      Show all
                    </button>
                  </td>
                </tr>
              ) : (
                filteredMedicines.map((med) => {
                  const rowTransfer = transferByMed.get(med.id);
                  const rowPO = poByMed.get(med.id);

                  return (
                    <tr key={med.id}>
                      <th scope="row" className="py-3.5 px-5 align-middle bg-white font-semibold text-slate-900 text-left">
                        {med.name}
                      </th>
                      {facilities.map((fac) => {
                        const cell = cellMap.get(`${fac.id}:${med.id}`);
                        if (!cell) return <td key={fac.id} />;
                        const style = getCellStyle(cell.riskLevel);
                        const coverRatio = Math.min(1, Math.max(0.08, cell.daysOfCover / 28));

                        return (
                          <td key={fac.id} className="p-1.5 align-middle">
                            <motion.button
                              type="button"
                              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                              onClick={() => onInspectCell(fac.id, med.id)}
                              aria-label={`${med.name} at ${fac.code}: ${cell.totalUnits} ${med.unit}, ${cell.daysOfCover} days left`}
                              className={`w-full text-left p-2.5 rounded-md border border-slate-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${style.bg}`}
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <span className={`text-sm font-semibold font-mono tabular-nums ${style.metricColor}`}>
                                  {cell.totalUnits} <span className="text-[11px] font-sans font-normal text-slate-600">{med.unit}</span>
                                </span>
                                <span className={`text-[11px] font-semibold ${style.labelColor}`}>{style.label}</span>
                              </div>
                              <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
                                <span>{cell.dailyBurnRate.toFixed(1)}/d</span>
                                <span className={cell.daysOfCover <= 5 ? 'text-red-700 font-semibold' : ''}>
                                  {cell.daysOfCover >= 999 ? '∞' : `${cell.daysOfCover.toFixed(1)}d`}
                                </span>
                              </div>
                              <div className="mt-1.5">
                                <ScrollFillBar
                                  baseRatio={coverRatio}
                                  barClassName={style.bar}
                                  scrollPulse={barBoost}
                                  prefersReducedMotion={prefersReducedMotion}
                                  heightClassName="h-1"
                                />
                              </div>
                            </motion.button>
                          </td>
                        );
                      })}
                      <td className="py-3 px-5 align-middle bg-white">
                        {rowTransfer ? (
                          <button type="button" onClick={() => onGoToTab('redistribution')} className="text-left group cursor-pointer rounded">
                            <div className="text-xs font-semibold text-teal-800 group-hover:underline">
                              Move {rowTransfer.recommendedQty} {med.unit}
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5 inline-flex items-center gap-1">
                              {rowTransfer.fromFacilityCode} &rarr; {rowTransfer.toFacilityCode}
                              <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </div>
                          </button>
                        ) : rowPO ? (
                          <button type="button" onClick={() => onGoToTab('procurement')} className="text-left group cursor-pointer rounded">
                            <div className="text-xs font-semibold text-red-700 inline-flex items-center gap-1 group-hover:underline">
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              Order {rowPO.recommendedOrderQty} {med.unit}
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5">{rowPO.leadTimeDays}d delivery</div>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-600 font-medium">Balanced</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
