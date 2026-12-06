import React, { useMemo, useState } from 'react';
import { Search, ArrowRight, AlertTriangle, TrendingUp } from 'lucide-react';
import type {
  AIDecisionBrief,
  CellForecast,
  Facility,
  Medicine,
  ProcurementRecommendation,
  SupplyAnalysisSummary,
  TransferProposal,
} from '../types/supply';

interface OverviewViewProps {
  facilities: Facility[];
  medicines: Medicine[];
  forecasts: CellForecast[];
  transfers: TransferProposal[];
  procurement: ProcurementRecommendation[];
  summary: SupplyAnalysisSummary;
  aiBrief: AIDecisionBrief | null;
  onInspectCell: (facilityId: string, medicineId: string) => void;
  onGoToTab: (tab: 'expiry' | 'redistribution' | 'procurement' | 'ai') => void;
  onRequestAIAnalysis: () => void;
}

type MatrixFilter = 'all' | 'critical' | 'expiring' | 'surplus';

export const OverviewView: React.FC<OverviewViewProps> = ({
  facilities,
  medicines,
  forecasts,
  transfers,
  procurement,
  summary,
  aiBrief,
  onInspectCell,
  onGoToTab,
  onRequestAIAnalysis,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<MatrixFilter>('all');

  const filteredMedicines = useMemo(() => {
    return medicines.filter((med) => {
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !med.name.toLowerCase().includes(q) &&
        !med.code.toLowerCase().includes(q) &&
        !med.genericClass.toLowerCase().includes(q)
      ) {
        return false;
      }

      const medCells = forecasts.filter((f) => f.medicineId === med.id);
      if (filter === 'critical') {
        return medCells.some((c) => c.riskLevel === 'critical' || c.riskLevel === 'warning');
      }
      if (filter === 'expiring') {
        return medCells.some((c) => c.projectedWasteUnits > 0 || (c.earliestExpiryDays ?? 999) <= 35);
      }
      if (filter === 'surplus') {
        return medCells.some((c) => c.riskLevel === 'surplus');
      }
      return true;
    });
  }, [medicines, forecasts, searchQuery, filter]);

  const topTransfer = transfers.find((t) => t.status === 'proposed') ?? transfers[0];
  const topProcurement = procurement.find((p) => p.status === 'recommended') ?? procurement[0];

  const getCellStyle = (riskLevel: CellForecast['riskLevel']) => {
    switch (riskLevel) {
      case 'critical':
        return {
          bg: 'bg-red-50/75 hover:bg-red-50',
          label: 'Urgent',
          labelColor: 'text-red-700',
          metricColor: 'text-red-800',
        };
      case 'warning':
        return {
          bg: 'bg-amber-50/75 hover:bg-amber-50',
          label: 'Low',
          labelColor: 'text-amber-800',
          metricColor: 'text-amber-900',
        };
      case 'surplus':
        return {
          bg: 'bg-teal-50/50 hover:bg-teal-50',
          label: 'Extra Stock',
          labelColor: 'text-teal-800',
          metricColor: 'text-teal-900',
        };
      default:
        return {
          bg: 'bg-white hover:bg-slate-50',
          label: 'Healthy',
          labelColor: 'text-emerald-700',
          metricColor: 'text-slate-900',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-Column Flat KPI Summary Strip */}
      <section
        aria-label="Network Supply Summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Running Out Soon (&le;5 days)</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-red-700">
              {summary.criticalStockoutsCount}
            </span>
            <span className="text-xs text-slate-600 font-mono tabular-nums">
              +{summary.warningStockoutsCount} getting low
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Clinics that will run out of a medicine within 5 days</p>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">May Expire Unused</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-amber-800">
              {summary.totalExpiringWasteUnits}{' '}
              <span className="text-xs font-sans font-normal">units</span>
            </span>
            <span className="text-xs text-amber-800 font-mono tabular-nums font-medium">
              ${summary.totalValueAtRiskUsd.toLocaleString()}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Stock that expires before that clinic can use it</p>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Ready to Share</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-teal-800">
              {summary.activeTransferProposals}
            </span>
            <button
              type="button"
              onClick={() => onGoToTab('redistribution')}
              className="text-xs font-medium text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded px-1 py-0.5"
            >
              Review transfers <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Suggested moves from clinics with extra stock</p>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Supplier Orders Needed</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {summary.procurementAlertsCount}
            </span>
            <button
              type="button"
              onClick={() => onGoToTab('procurement')}
              className="text-xs font-medium text-slate-700 hover:text-slate-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded px-1 py-0.5"
            >
              View orders <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Medicines low everywhere that must be bought new</p>
        </div>
      </section>

      {/* Cross-Facility Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Medicine Stock Across All Clinics
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Click any clinic box below to see its daily usage chart, check batch expiry dates, or test &ldquo;what-if&rdquo; changes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Filter medicines by status">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'critical', label: 'Low / Urgent' },
                  { id: 'expiring', label: 'Expiring Soon' },
                  { id: 'surplus', label: 'Extra Stock' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  aria-pressed={filter === tab.id}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                    filter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <label htmlFor="medicine-search" className="sr-only">
                Search medicines
              </label>
              <input
                id="medicine-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search medicine..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-48 focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th scope="col" className="py-3 px-5 min-w-[230px]">Medicine</th>
                {facilities.map((fac) => (
                  <th scope="col" key={fac.id} className="py-3 px-4 min-w-[185px]">
                    <div className="text-slate-900 font-semibold">{fac.code}</div>
                    <div className="text-[11px] text-slate-500 font-normal truncate max-w-[180px]">
                      {fac.name}
                    </div>
                  </th>
                ))}
                <th scope="col" className="py-3 px-5 min-w-[220px]">Suggested Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredMedicines.length === 0 ? (
                <tr>
                  <td colSpan={facilities.length + 2} className="py-10 text-center text-sm text-slate-600">
                    No medicines match this filter.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setFilter('all');
                        setSearchQuery('');
                      }}
                      className="text-teal-800 font-medium underline cursor-pointer"
                    >
                      Show all medicines
                    </button>
                  </td>
                </tr>
              ) : (
                filteredMedicines.map((med) => {
                  const rowTransfer = transfers.find(
                    (t) => t.medicineId === med.id && t.status !== 'declined',
                  );
                  const rowPO = procurement.find(
                    (p) => p.medicineId === med.id && p.status !== 'ordered',
                  );

                  return (
                    <tr key={med.id}>
                      <th scope="row" className="py-3.5 px-5 align-top bg-white font-normal text-left">
                        <div className="font-semibold text-slate-900">{med.name}</div>
                        <div className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium text-slate-700">{med.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{med.storage}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{med.leadTimeDays}d delivery</span>
                        </div>
                      </th>

                      {facilities.map((fac) => {
                        const cell = forecasts.find(
                          (f) => f.facilityId === fac.id && f.medicineId === med.id,
                        );
                        if (!cell) return <td key={fac.id} />;
                        const style = getCellStyle(cell.riskLevel);

                        return (
                          <td key={fac.id} className="p-1.5 align-top">
                            <button
                              type="button"
                              onClick={() => onInspectCell(fac.id, med.id)}
                              aria-label={`Inspect ${med.name} at ${fac.code}: ${cell.totalUnits} ${med.unit}, ${cell.daysOfCover} days left, status ${style.label}`}
                              className={`w-full text-left p-3 rounded-md border border-slate-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${style.bg}`}
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <span className={`text-base font-semibold font-mono tabular-nums ${style.metricColor}`}>
                                  {cell.totalUnits}{' '}
                                  <span className="text-[11px] font-sans font-normal text-slate-600">
                                    {med.unit}
                                  </span>
                                </span>
                                <span className={`text-[11px] font-semibold ${style.labelColor}`}>
                                  {style.label}
                                </span>
                              </div>

                              <div className="mt-1.5 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
                                <span>{cell.dailyBurnRate.toFixed(1)}/day used</span>
                                <span className={cell.daysOfCover <= 5 ? 'text-red-700 font-semibold' : ''}>
                                  {cell.daysOfCover >= 999 ? '∞' : `${cell.daysOfCover.toFixed(1)}d left`}
                                </span>
                              </div>

                              {cell.projectedWasteUnits > 0 ? (
                                <div className="mt-1.5 text-[11px] text-amber-800 font-medium">
                                  {cell.projectedWasteUnits}u may expire · {cell.earliestExpiryDays}d
                                </div>
                              ) : cell.trendPct >= 10 ? (
                                <div className="mt-1.5 text-[11px] text-slate-600 inline-flex items-center gap-1">
                                  <TrendingUp className="w-3 h-3 text-amber-700" aria-hidden="true" />
                                  +{cell.trendPct}% higher usage
                                </div>
                              ) : (
                                <div className="mt-1.5 text-[11px] text-slate-500">
                                  Next expiry {cell.earliestExpiryDays ?? '—'}d
                                </div>
                              )}
                            </button>
                          </td>
                        );
                      })}

                      <td className="py-3.5 px-5 align-top bg-white">
                        {rowTransfer ? (
                          <div>
                            <div className="text-xs font-semibold text-teal-800">
                              Move {rowTransfer.recommendedQty} {med.unit}
                            </div>
                            <div className="text-xs text-slate-600 mt-0.5">
                              {rowTransfer.fromFacilityCode} &rarr; {rowTransfer.toFacilityCode}
                              {rowTransfer.wastePreventedUnits > 0 && (
                                <span className="text-amber-800">
                                  {' '}· saves {rowTransfer.wastePreventedUnits}u expiry
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onGoToTab('redistribution')}
                              className="mt-2 text-xs font-medium text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
                            >
                              {rowTransfer.status === 'proposed' ? 'Approve move' : `Status: ${rowTransfer.status}`}
                              <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        ) : rowPO ? (
                          <div>
                            <div className="text-xs font-semibold text-red-700 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              Order {rowPO.recommendedOrderQty} {med.unit}
                            </div>
                            <div className="text-xs text-slate-600 mt-0.5">
                              No spare stock · {rowPO.leadTimeDays}d delivery
                            </div>
                            <button
                              type="button"
                              onClick={() => onGoToTab('procurement')}
                              className="mt-2 text-xs font-medium text-slate-800 hover:text-slate-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
                            >
                              Review order <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <div className="text-xs text-slate-600">Balanced across clinics</div>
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

      {/* Bottom 2-Column Decision Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Top Suggested Stock Move
              </h2>
              {topTransfer && (
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  {topTransfer.distanceKm} km · {topTransfer.estimatedTransitHours}h drive
                </span>
              )}
            </div>
            {topTransfer ? (
              <div className="mt-3 space-y-2">
                <div className="text-sm font-medium text-slate-900">
                  Send {topTransfer.recommendedQty} {topTransfer.unit} of {topTransfer.medicineName} ({topTransfer.fromFacilityCode} &rarr; {topTransfer.toFacilityCode})
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{topTransfer.rationale}</p>
                <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
                  <span>
                    Receiver supply: <strong className="text-red-700">{topTransfer.destDaysCoverBefore}d</strong> &rarr;{' '}
                    <strong className="text-teal-800">{topTransfer.destDaysCoverAfter}d</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Waste avoided: <strong className="text-slate-900">{topTransfer.wastePreventedUnits} {topTransfer.unit}</strong>
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600 mt-3">
                All suggested clinic-to-clinic moves have been completed.
                {topProcurement && ` Next step: order ${topProcurement.medicineName} from supplier.`}
              </p>
            )}
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-600">Needs pharmacist approval</span>
            <button
              type="button"
              onClick={() => onGoToTab('redistribution')}
              className="px-3.5 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              Open Transfer Queue
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                AI Plain-Language Briefing
              </h2>
              <span className="text-xs text-slate-600">
                {aiBrief ? 'Updated from live stock' : 'Ready when you are'}
              </span>
            </div>

            {aiBrief ? (
              <div className="mt-3 space-y-2">
                <div className="text-sm font-medium text-slate-900">{aiBrief.headline}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{aiBrief.executiveSummary}</p>
              </div>
            ) : (
              <p className="text-xs text-slate-600 leading-relaxed mt-3">
                Click below to have AI explain in plain English why Facility A is running out of Epinephrine in 4 days, which batches at Facility B and C are close to expiring, and which actions fix it fastest.
              </p>
            )}
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onRequestAIAnalysis}
              className="px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              {aiBrief ? 'Refresh AI Briefing' : 'Explain with AI'}
            </button>
            <button
              type="button"
              onClick={() => onGoToTab('ai')}
              className="text-xs font-medium text-slate-700 hover:text-slate-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded px-1 py-0.5"
            >
              Open AI Advisor <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
