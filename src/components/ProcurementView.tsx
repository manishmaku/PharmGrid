import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, AlertTriangle, PackageCheck, Truck } from 'lucide-react';
import { computeSupplierSplitPlan } from '../engine/weatherDemandEngine';
import { useReactiveMotion } from '../hooks/useReactiveMotion';
import { KpiMeterStrip, ScrollFillBar } from './shared/KpiMeterStrip';
import type { ProcurementRecommendation, SupplierSplitRatio } from '../types/supply';

interface ProcurementViewProps {
  procurement: ProcurementRecommendation[];
  supplierSplits: Record<string, SupplierSplitRatio>;
  onChangeSupplierSplit: (poId: string, ratio: SupplierSplitRatio) => void;
  onApproveOrder: (poId: string, orderQty: number) => void;
}

const SPLIT_OPTIONS: Array<{ value: SupplierSplitRatio; label: string }> = [
  { value: '100-0', label: '100% Primary' },
  { value: '60-40', label: '60 / 40 Split' },
  { value: '50-50', label: '50 / 50 Split' },
];

export const ProcurementView: React.FC<ProcurementViewProps> = ({
  procurement,
  supplierSplits,
  onChangeSupplierSplit,
  onApproveOrder,
}) => {
  const { prefersReducedMotion, breatheScale, barBoost } = useReactiveMotion();
  const [customOrderQtys, setCustomOrderQtys] = useState<Record<string, number>>({});
  const [placingOrder, setPlacingOrder] = useState<{
    poId: string;
    medicineName: string;
    qty: number;
    unit: string;
  } | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const pendingOrders = procurement.filter((p) => p.status === 'recommended');
  const totalEstimatedSpend = pendingOrders.reduce((s, p) => {
    const qty = customOrderQtys[p.id] ?? p.recommendedOrderQty;
    const unitCost = p.estimatedCostUsd / Math.max(1, p.recommendedOrderQty);
    const plan = computeSupplierSplitPlan({
      totalQty: qty,
      unitCostUsd: unitCost,
      primaryLeadDays: p.leadTimeDays,
      primarySupplier: p.supplierName,
      splitRatio: supplierSplits[p.id] ?? '100-0',
    });
    return s + plan.estimatedCost;
  }, 0);

  const handlePlaceOrderAnimated = (po: ProcurementRecommendation, qty: number) => {
    if (prefersReducedMotion) {
      onApproveOrder(po.id, qty);
      return;
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setPlacingOrder({ poId: po.id, medicineName: po.medicineName, qty, unit: po.unit });
    timerRef.current = window.setTimeout(() => {
      onApproveOrder(po.id, qty);
      setPlacingOrder(null);
      timerRef.current = null;
    }, 600);
  };

  return (
    <div className="space-y-6 relative">
      <AnimatePresence>
        {placingOrder && (
          <motion.div
            key="order-loading-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center px-6"
            role="dialog"
            aria-modal="true"
            aria-label={`Placing order for ${placingOrder.medicineName}`}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-lg"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                  <PackageCheck className="w-5 h-5 text-teal-700" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-teal-800">Placing Order</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {placingOrder.medicineName} · {placingOrder.qty} {placingOrder.unit}
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <svg viewBox="0 0 320 42" className="w-full h-auto" aria-hidden="true">
                  <line x1="20" y1="26" x2="300" y2="26" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="4 4" />
                  <motion.g initial={{ x: 20 }} animate={{ x: 256 }} transition={{ duration: 0.55, ease: 'easeInOut' }}>
                    <rect x="0" y="8" width="38" height="20" rx="4" fill="#0F766E" />
                    <text x="19" y="21" textAnchor="middle" className="fill-white text-[8px] font-mono font-bold">PO</text>
                  </motion.g>
                </svg>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <KpiMeterStrip
        ariaLabel="New Orders Headlines"
        items={[
          {
            label: 'Orders Needed',
            value: String(pendingOrders.length),
            barClassName: 'bg-slate-800',
            ratio: pendingOrders.length / 5,
          },
          {
            label: 'Urgent Orders',
            value: String(pendingOrders.filter((p) => p.urgency === 'expedited').length),
            valueClassName: 'text-red-700',
            barClassName: 'bg-red-600',
            ratio: pendingOrders.filter((p) => p.urgency === 'expedited').length / 4,
          },
          {
            label: 'Order Total',
            value: `$${totalEstimatedSpend.toLocaleString()}`,
            barClassName: 'bg-teal-700',
            ratio: totalEstimatedSpend / 10000,
          },
        ]}
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h1 className="text-base font-semibold text-slate-900">New Orders</h1>
        </div>

        <div className="divide-y divide-slate-200">
          {procurement.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">All clinics sufficiently stocked.</div>
          ) : (
            procurement.map((po) => {
              const qty = customOrderQtys[po.id] ?? po.recommendedOrderQty;
              const unitCost = po.estimatedCostUsd / Math.max(1, po.recommendedOrderQty);
              const splitRatio = supplierSplits[po.id] ?? '100-0';
              const splitPlan = computeSupplierSplitPlan({
                totalQty: qty,
                unitCostUsd: unitCost,
                primaryLeadDays: po.leadTimeDays,
                primarySupplier: po.supplierName,
                splitRatio,
              });
              const isOrdered = po.status === 'ordered';
              const coverPct = Math.min(1, Math.max(0.12, po.networkDaysOfCover / (splitPlan.blendedLeadDays + 20)));

              return (
                <div key={po.id} className="p-5 hover:bg-slate-50/60 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-2.5 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-base font-semibold text-slate-900">{po.medicineName}</h2>
                        <span
                          className={`text-xs font-semibold inline-flex items-center gap-1 ${
                            po.urgency === 'expedited' ? 'text-red-700' : po.urgency === 'standard' ? 'text-amber-800' : 'text-slate-700'
                          }`}
                        >
                          {po.urgency === 'expedited' && <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}
                          {po.urgency === 'expedited' ? 'Urgent' : po.urgency === 'standard' ? 'Standard' : 'Planned'}
                        </span>
                      </div>

                      <div className="max-w-lg bg-slate-50 border border-slate-200 rounded-md px-3 py-2 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                            {isOrdered
                              ? `Ordered · ${po.recommendedOrderQty} ${po.unit}`
                              : `${po.primaryFacilityCode} · ${po.networkDaysOfCover}d left`}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {splitPlan.blendedLeadDays}d delivery
                          </span>
                        </div>

                        <motion.div style={prefersReducedMotion ? undefined : { scaleY: breatheScale }}>
                          <ScrollFillBar
                            baseRatio={isOrdered ? 1 : coverPct}
                            barClassName={isOrdered ? 'bg-emerald-600' : po.urgency === 'expedited' ? 'bg-red-600' : 'bg-teal-700'}
                            scrollPulse={barBoost}
                            prefersReducedMotion={Boolean(prefersReducedMotion || isOrdered)}
                          />
                        </motion.div>

                        {!isOrdered && (
                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1" role="group" aria-label={`Supplier split for ${po.medicineName}`}>
                              {SPLIT_OPTIONS.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => onChangeSupplierSplit(po.id, opt.value)}
                                  aria-pressed={splitRatio === opt.value}
                                  className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                                    splitRatio === opt.value
                                      ? 'bg-teal-700 text-white border-teal-700'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                            <span className="font-mono text-slate-700">
                              {splitPlan.primaryQty}u {splitPlan.primarySupplier.split(' ')[0]}
                              {splitPlan.secondaryQty > 0 ? ` + ${splitPlan.secondaryQty}u Backup` : ''}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums text-slate-600">
                        <span>Stock: <strong className="text-slate-900">{po.totalNetworkStock} {po.unit}</strong></span>
                        <span>Use: <strong className="text-slate-900">{po.networkDailyBurn}/d</strong></span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      {!isOrdered ? (
                        <>
                          <label htmlFor={`po-qty-${po.id}`} className="sr-only">Order quantity for {po.medicineName}</label>
                          <input
                            id={`po-qty-${po.id}`}
                            type="number"
                            min={10}
                            max={2000}
                            step={10}
                            value={qty}
                            onChange={(e) =>
                              setCustomOrderQtys((prev) => ({
                                ...prev,
                                [po.id]: Math.max(10, Number(e.target.value) || 10),
                              }))
                            }
                            className="w-22 px-2.5 py-1.5 text-sm font-mono tabular-nums text-right border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
                          />
                          <span className="text-xs font-mono tabular-nums text-slate-900 font-semibold">
                            ${splitPlan.estimatedCost.toLocaleString()}
                          </span>
                          <motion.button
                            type="button"
                            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                            onClick={() => handlePlaceOrderAnimated(po, qty)}
                            disabled={Boolean(placingOrder)}
                            className="px-4 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Place Order
                          </motion.button>
                        </>
                      ) : (
                        <div className="text-right">
                          <div className="text-xs font-semibold text-emerald-700">Ordered · {po.recommendedOrderQty} {po.unit}</div>
                          <div className="text-[11px] font-mono text-slate-600 mt-0.5">
                            {typeof po.expectedDeliveryDay === 'number' ? `Arrives Day ${po.expectedDeliveryDay}` : `${po.leadTimeDays}d delivery`}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
