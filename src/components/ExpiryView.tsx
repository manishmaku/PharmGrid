import React, { useState } from 'react';
import { motion, useTransform } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { useReactiveMotion } from '../hooks/useReactiveMotion';
import { KpiMeterStrip } from './shared/KpiMeterStrip';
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
  const { prefersReducedMotion, breatheScale, breatheTilt, travelProgress } = useReactiveMotion();
  const [actionFilter, setActionFilter] = useState<'all' | 'waste'>('all');

  const vialShiftY = useTransform(travelProgress, [0, 1], [3, -8]);
  const shelfPulse = useTransform(travelProgress, [0, 1], [0.25, 1]);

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
      <motion.section
        style={prefersReducedMotion ? undefined : { scale: breatheScale, rotate: breatheTilt }}
        className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
      >
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs font-semibold text-amber-800">Expiring Stock</div>
          <h1 className="text-lg font-semibold text-slate-900">
            Oldest-First Shelf Rotation
          </h1>
          <motion.button
            type="button"
            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            onClick={onGoToRedistribution}
            className="px-3.5 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 transition-colors inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            Share Expiring Stock <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </motion.button>
        </div>

        <div className="lg:col-span-8 bg-slate-50 border border-slate-200 rounded-lg p-3">
          <svg
            viewBox="0 0 520 124"
            className="w-full h-auto"
            role="img"
            aria-label="Pharmacy shelf ordered by earliest expiry date"
          >
            <text x="16" y="18" className="fill-slate-700 text-[9.5px] font-semibold">SHELF ORDER</text>
            <text x="504" y="18" textAnchor="end" className="fill-teal-800 text-[9.5px] font-mono font-semibold">
              {totalAtRiskUnits}u AT RISK
            </text>
            <line x1="16" y1="98" x2="365" y2="98" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />

            {topLots.map((lot, idx) => {
              const x = 22 + idx * 86;
              const isWaste = lot.projectedWasteUnits > 0;
              const strokeCol = isWaste ? '#D97706' : '#0F766E';
              const fillCol = isWaste ? '#FEF3C7' : '#CCFBF1';
              const shortMed = lot.medicineName.split(' ')[0].slice(0, 8);

              return (
                <motion.g
                  key={lot.batchId}
                  style={
                    prefersReducedMotion
                      ? undefined
                      : { y: vialShiftY }
                  }
                >
                  <rect x={x + 22} y="30" width="26" height="6" rx="2" fill="#475569" />
                  <rect x={x} y="36" width="70" height="60" rx="6" fill="#FFFFFF" stroke={strokeCol} strokeWidth="1.5" />
                  <rect x={x + 4} y="62" width="62" height="30" rx="3" fill={fillCol} />
                  <text x={x + 35} y="52" textAnchor="middle" className="fill-slate-900 text-[9px] font-semibold">{shortMed}</text>
                  <text x={x + 35} y="75" textAnchor="middle" className="fill-slate-900 text-[9.5px] font-mono font-bold">{lot.daysUntilExpiry}d</text>
                  <text x={x + 35} y="87" textAnchor="middle" className="fill-slate-700 text-[8px]">{lot.facilityCode}</text>
                </motion.g>
              );
            })}

            <motion.line
              x1="372"
              y1="66"
              x2="410"
              y2="66"
              stroke="#0F766E"
              strokeWidth="2.5"
              strokeDasharray="4 3"
              style={prefersReducedMotion ? undefined : { pathLength: shelfPulse }}
            />
            <rect x="414" y="34" width="92" height="64" rx="8" fill="#0F766E" />
            <text x="460" y="54" textAnchor="middle" className="fill-teal-100 text-[8.5px] font-semibold">VALUE SAVED</text>
            <text x="460" y="73" textAnchor="middle" className="fill-white text-[12px] font-mono font-bold">${Math.round(totalAtRiskValue)}</text>
          </svg>
        </div>
      </motion.section>

      <KpiMeterStrip
        ariaLabel="Expiring Stock Summary"
        items={[
          {
            label: 'Expiring Unused',
            value: `${totalAtRiskUnits}u`,
            valueClassName: 'text-amber-800',
            barClassName: 'bg-amber-600',
            ratio: totalAtRiskUnits / 100,
          },
          {
            label: 'Value At Risk',
            value: `$${totalAtRiskValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            barClassName: 'bg-teal-700',
            ratio: totalAtRiskValue / 1500,
          },
          {
            label: '≤30 Days Batches',
            value: String(nearTermLotsCount),
            barClassName: 'bg-slate-700',
            ratio: nearTermLotsCount / 6,
          },
        ]}
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">Expiring Medicines</h2>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start" role="group" aria-label="Filter expiring stock">
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={() => setActionFilter('all')}
              aria-pressed={actionFilter === 'all'}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                actionFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({expiryRisks.length})
            </motion.button>
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={() => setActionFilter('waste')}
              aria-pressed={actionFilter === 'waste'}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                actionFilter === 'waste' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              At Risk
            </motion.button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th scope="col" className="py-3 px-5">Medicine &amp; Dosage</th>
                <th scope="col" className="py-3 px-4">Clinic</th>
                <th scope="col" className="py-3 px-4 text-right">Stock</th>
                <th scope="col" className="py-3 px-4 text-right">Expires</th>
                <th scope="col" className="py-3 px-4 text-right">Waste Risk</th>
                <th scope="col" className="py-3 px-5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-600">No expiring waste risk right now.</td>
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
                      <th scope="row" className="py-3.5 px-5 font-semibold text-slate-900 text-left">{item.medicineName}</th>
                      <td className="py-3.5 px-4">
                        <button type="button" onClick={() => onInspectCell(item.facilityId, item.medicineId)} className="font-medium text-slate-800 hover:underline cursor-pointer rounded">
                          {item.facilityCode}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {item.quantity} <span className="text-xs font-sans text-slate-600">{item.unit}</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <span className={item.daysUntilExpiry <= 25 ? 'text-red-700 font-semibold' : 'text-amber-800 font-semibold'}>
                          {item.daysUntilExpiry}d
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {item.projectedWasteUnits > 0 ? (
                          <span className="text-amber-800 font-semibold">{item.projectedWasteUnits} {item.unit}</span>
                        ) : (
                          <span className="text-emerald-700 text-xs font-sans font-medium">0</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5">
                        {linkedTransfer ? (
                          <motion.button
                            type="button"
                            whileHover={prefersReducedMotion ? undefined : { x: 2 }}
                            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                            onClick={onGoToRedistribution}
                            className="text-xs font-semibold text-teal-800 hover:underline inline-flex items-center gap-1 cursor-pointer rounded"
                          >
                            Send {linkedTransfer.recommendedQty} &rarr; {linkedTransfer.toFacilityCode}
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </motion.button>
                        ) : (
                          <span className="text-xs font-medium text-slate-700">{item.recommendedAction}</span>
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
