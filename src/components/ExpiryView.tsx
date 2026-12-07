import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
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
  const prefersReducedMotion = useReducedMotion();
  const [actionFilter, setActionFilter] = useState<'all' | 'waste'>('all');

  const items =
    actionFilter === 'waste'
      ? expiryRisks.filter((e) => e.projectedWasteUnits > 0)
      : expiryRisks;

  const totalAtRiskUnits = expiryRisks.reduce((s, e) => s + e.projectedWasteUnits, 0);
  const totalAtRiskValue = expiryRisks.reduce((s, e) => s + e.estimatedWasteValueUsd, 0);
  const nearTermLotsCount = expiryRisks.filter((e) => e.daysUntilExpiry <= 30).length;
  const topLots = [...expiryRisks]
    .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry)
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Pictorial Stock-Expiry & Shelf Rotation Visual */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
      >
        <div className="lg:col-span-5 space-y-2">
          <div className="text-xs font-semibold text-amber-800">Oldest-First Shelf Rotation</div>
          <h1 className="text-base font-semibold text-slate-900">
            Spot Expiring Medicine Batches Before They Go to Waste
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Medicines closest to expiry are placed at the front of each clinic shelf. If a clinic cannot use a batch in time, PharmGrid moves the spare units to a busier clinic nearby.
          </p>
          <div className="pt-1">
            <motion.button
              type="button"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
              onClick={onGoToRedistribution}
              className="px-3.5 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 transition-colors inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              Send Expiring Stock to Clinics <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </motion.button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
          <svg
            viewBox="0 0 520 130"
            className="w-full h-auto"
            role="img"
            aria-label="Pictorial pharmacy shelf showing medicine batches ordered by earliest expiry date and saved via clinic transfer"
          >
            <text x="16" y="20" className="fill-slate-700 text-[9.5px] font-semibold">
              SHELF ORDER (EARLIEST EXPIRY FIRST)
            </text>
            <text x="504" y="20" textAnchor="end" className="fill-teal-800 text-[9.5px] font-mono font-semibold">
              {totalAtRiskUnits} UNITS AT RISK
            </text>

            {/* Shelf Line */}
            <line x1="16" y1="102" x2="365" y2="102" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />

            {/* Animated Shelf Batches */}
            {topLots.map((lot, idx) => {
              const x = 22 + idx * 86;
              const isWaste = lot.projectedWasteUnits > 0;
              const strokeCol = isWaste ? '#D97706' : '#0F766E';
              const fillCol = isWaste ? '#FEF3C7' : '#CCFBF1';
              const shortMed = lot.medicineName.split(' ')[0].slice(0, 8);

              return (
                <motion.g
                  key={lot.batchId}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: isWaste ? [0, -3, 0] : 0 }}
                  transition={
                    isWaste && !prefersReducedMotion
                      ? { delay: idx * 0.1, duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
                      : { delay: idx * 0.08, duration: 0.35 }
                  }
                >
                  <rect x={x + 22} y="34" width="26" height="6" rx="2" fill="#475569" />
                  <rect
                    x={x}
                    y="40"
                    width="70"
                    height="60"
                    rx="6"
                    fill="#FFFFFF"
                    stroke={strokeCol}
                    strokeWidth="1.5"
                  />
                  <rect x={x + 4} y="66" width="62" height="30" rx="3" fill={fillCol} />
                  <text x={x + 35} y="56" textAnchor="middle" className="fill-slate-900 text-[9px] font-semibold">
                    {shortMed}
                  </text>
                  <text x={x + 35} y="79" textAnchor="middle" className="fill-slate-900 text-[9.5px] font-mono font-bold">
                    {lot.daysUntilExpiry}d left
                  </text>
                  <text x={x + 35} y="91" textAnchor="middle" className="fill-slate-600 text-[8px]">
                    {lot.facilityCode}
                  </text>
                </motion.g>
              );
            })}

            {/* Rescue Arrow -> Transfer Crate */}
            <motion.path
              d="M 372 70 L 410 70"
              fill="none"
              stroke="#0F766E"
              strokeWidth="2.5"
              strokeDasharray="4 3"
              initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.8 }}
            />
            <rect x="414" y="38" width="92" height="64" rx="8" fill="#0F766E" />
            <text x="460" y="58" textAnchor="middle" className="fill-teal-100 text-[8.5px] font-semibold">
              RESCUE TRANSFER
            </text>
            <text x="460" y="75" textAnchor="middle" className="fill-white text-[12px] font-mono font-bold">
              ${Math.round(totalAtRiskValue)}
            </text>
            <text x="460" y="90" textAnchor="middle" className="fill-teal-100 text-[8px]">
              value protected
            </text>
          </svg>
        </div>
      </motion.section>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Units Likely to Expire Unused</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-amber-800 mt-1.5">
            {totalAtRiskUnits}{' '}
            <span className="text-xs font-sans font-normal text-slate-600">units</span>
          </div>
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <motion.div
              className="h-full bg-amber-600 origin-left"
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: Math.min(1, Math.max(0.08, totalAtRiskUnits / 100)) }}
              transition={{ duration: 0.55 }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Stock left over after that clinic&apos;s normal daily use</p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Value You Can Save</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            ${totalAtRiskValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <motion.div
              className="h-full bg-teal-700 origin-left"
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: Math.min(1, Math.max(0.08, totalAtRiskValue / 1500)) }}
              transition={{ duration: 0.55, delay: 0.08 }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Saved by sharing with busier clinics or returning early</p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Batches Expiring Within 30 Days</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            {nearTermLotsCount}
          </div>
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <motion.div
              className="h-full bg-slate-700 origin-left"
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: Math.min(1, Math.max(0.08, nearTermLotsCount / 6)) }}
              transition={{ duration: 0.55, delay: 0.16 }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Batches marked to use first on pharmacy shelves</p>
        </div>
      </div>

      {/* Batch Expiry Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Medicines Approaching Expiry
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Compares each batch&apos;s expiry date against how fast that clinic uses it, so nothing goes to waste.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start" role="group" aria-label="Filter expiring batches">
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={() => setActionFilter('all')}
              aria-pressed={actionFilter === 'all'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                actionFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Soon-Expiring ({expiryRisks.length})
            </motion.button>
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={() => setActionFilter('waste')}
              aria-pressed={actionFilter === 'waste'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                actionFilter === 'waste' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Waste Risk Only
            </motion.button>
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
                items.map((item, idx) => {
                  const linkedTransfer = transfers.find(
                    (t) =>
                      t.medicineId === item.medicineId &&
                      t.fromFacilityId === item.facilityId &&
                      t.lotNumber === item.lotNumber &&
                      t.status !== 'declined',
                  );

                  return (
                    <motion.tr
                      key={item.batchId}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: Math.min(0.3, idx * 0.04) }}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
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
                          <motion.button
                            type="button"
                            whileHover={prefersReducedMotion ? undefined : { x: 2 }}
                            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                            onClick={onGoToRedistribution}
                            className="mt-1 text-xs font-medium text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
                          >
                            Send {linkedTransfer.recommendedQty} {item.unit} via Transfer Queue
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </motion.button>
                        ) : (
                          <div className="text-xs text-slate-600 mt-0.5">
                            Use Batch {item.lotNumber} first during daily dispensing
                          </div>
                        )}
                      </td>
                    </motion.tr>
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
