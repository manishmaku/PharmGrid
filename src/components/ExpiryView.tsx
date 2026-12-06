import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { ExpiryRiskItem, TransferProposal } from '../types/supply';

interface ExpiryViewProps {
  expiryRisks: ExpiryRiskItem[];
  transfers: TransferProposal[];
  onGoToRedistribution: () => void;
  onInspectCell: (facilityId: string, medicineId: string) => void;
}

export const ExpiryView: React.FC<ExpiryViewProps> = ({
  expiryRisks,
  transfers,
  onGoToRedistribution,
  onInspectCell,
}) => {
  const [actionFilter, setActionFilter] = useState<'all' | 'waste'>('all');

  const items =
    actionFilter === 'waste'
      ? expiryRisks.filter((e) => e.projectedWasteUnits > 0)
      : expiryRisks;

  const totalAtRiskUnits = expiryRisks.reduce((s, e) => s + e.projectedWasteUnits, 0);
  const totalAtRiskValue = expiryRisks.reduce((s, e) => s + e.estimatedWasteValueUsd, 0);
  const nearTermLotsCount = expiryRisks.filter((e) => e.daysUntilExpiry <= 30).length;

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Units Likely to Expire Unused</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-amber-800 mt-1.5">
            {totalAtRiskUnits}{' '}
            <span className="text-xs font-sans font-normal text-slate-600">units</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Stock left over after that clinic&apos;s normal daily use</p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Value You Can Save</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            ${totalAtRiskValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-xs text-slate-500 mt-1">Saved by sharing with busier clinics or returning early</p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Batches Expiring Within 30 Days</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            {nearTermLotsCount}
          </div>
          <p className="text-xs text-slate-500 mt-1">Batches marked to use first on pharmacy shelves</p>
        </div>
      </div>

      {/* Batch Expiry Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Medicines Approaching Expiry
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Compares each batch&apos;s expiry date against how fast that clinic uses it, so nothing goes to waste.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start" role="group" aria-label="Filter expiring batches">
            <button
              type="button"
              onClick={() => setActionFilter('all')}
              aria-pressed={actionFilter === 'all'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                actionFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Soon-Expiring ({expiryRisks.length})
            </button>
            <button
              type="button"
              onClick={() => setActionFilter('waste')}
              aria-pressed={actionFilter === 'waste'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                actionFilter === 'waste' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Waste Risk Only
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th scope="col" className="py-3 px-5">Medicine &amp; Batch</th>
                <th scope="col" className="py-3 px-4">Clinic</th>
                <th scope="col" className="py-3 px-4 text-right">Batch Size</th>
                <th scope="col" className="py-3 px-4 text-right">Expires In</th>
                <th scope="col" className="py-3 px-4 text-right">Used Before Expiry</th>
                <th scope="col" className="py-3 px-4 text-right">May Go to Waste</th>
                <th scope="col" className="py-3 px-5">What To Do</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-600">
                    Great news—no batches are projected to expire unused right now.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const linkedTransfer = transfers.find(
                    (t) =>
                      t.medicineId === item.medicineId &&
                      t.fromFacilityId === item.facilityId &&
                      t.lotNumber === item.lotNumber &&
                      t.status !== 'declined',
                  );

                  return (
                    <tr key={item.batchId} className="hover:bg-slate-50/70 transition-colors">
                      <th scope="row" className="py-3.5 px-5 font-normal text-left">
                        <div className="font-semibold text-slate-900">{item.medicineName}</div>
                        <div className="text-xs text-slate-600 font-mono mt-0.5">
                          Batch {item.lotNumber}
                        </div>
                      </th>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onInspectCell(item.facilityId, item.medicineId)}
                          className="text-left hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
                        >
                          <div className="font-medium text-slate-900">{item.facilityCode}</div>
                          <div className="text-xs text-slate-500">{item.facilityName}</div>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {item.quantity}{' '}
                        <span className="text-xs font-sans text-slate-600">{item.unit}</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <span
                          className={
                            item.daysUntilExpiry <= 25
                              ? 'text-red-700 font-semibold'
                              : item.daysUntilExpiry <= 35
                                ? 'text-amber-800 font-semibold'
                                : 'text-slate-700'
                          }
                        >
                          {item.daysUntilExpiry}d
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {item.projectedConsumedBeforeExpiry} {item.unit}
                        <div className="text-[11px] text-slate-500">
                          {item.dailyBurnRate.toFixed(1)}/day used
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {item.projectedWasteUnits > 0 ? (
                          <div>
                            <span className="text-amber-800 font-semibold">
                              {item.projectedWasteUnits} {item.unit}
                            </span>
                            <div className="text-[11px] text-slate-600">
                              ${item.estimatedWasteValueUsd.toFixed(2)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-emerald-700 text-xs font-sans font-medium">
                            0 (Used in time)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="text-xs font-semibold text-slate-900">
                          {item.recommendedAction}
                          {item.targetFacilityCode ? ` → ${item.targetFacilityCode}` : ''}
                        </div>
                        {linkedTransfer ? (
                          <button
                            type="button"
                            onClick={onGoToRedistribution}
                            className="mt-1 text-xs font-medium text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
                          >
                            Send {linkedTransfer.recommendedQty} {item.unit} via Transfer Queue
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </button>
                        ) : (
                          <div className="text-xs text-slate-600 mt-0.5">
                            Use Batch {item.lotNumber} first during daily dispensing
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
