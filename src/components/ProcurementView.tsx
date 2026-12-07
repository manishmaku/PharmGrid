import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Check, AlertTriangle, PackageCheck, Truck } from 'lucide-react';
import type { ProcurementRecommendation } from '../types/supply';

interface ProcurementViewProps {
  procurement: ProcurementRecommendation[];
  onApproveOrder: (poId: string, orderQty: number) => void;
}

export const ProcurementView: React.FC<ProcurementViewProps> = ({
  procurement,
  onApproveOrder,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [customOrderQtys, setCustomOrderQtys] = useState<Record<string, number>>({});
  const [placingOrder, setPlacingOrder] = useState<{
    poId: string;
    medicineName: string;
    supplierName: string;
    qty: number;
    unit: string;
  } | null>(null);

  const pendingOrders = procurement.filter((p) => p.status === 'recommended');
  const totalEstimatedSpend = pendingOrders.reduce((s, p) => {
    const qty = customOrderQtys[p.id] ?? p.recommendedOrderQty;
    const unitCost = p.estimatedCostUsd / Math.max(1, p.recommendedOrderQty);
    return s + qty * unitCost;
  }, 0);

  const handlePlaceOrderAnimated = (po: ProcurementRecommendation, qty: number) => {
    if (prefersReducedMotion) {
      onApproveOrder(po.id, qty);
      return;
    }

    setPlacingOrder({
      poId: po.id,
      medicineName: po.medicineName,
      supplierName: po.supplierName,
      qty,
      unit: po.unit,
    });

    setTimeout(() => {
      onApproveOrder(po.id, qty);
      setPlacingOrder(null);
    }, 700);
  };

  return (
    <div className="space-y-6 relative">
      {/* Order Placement Loading Screen Overlay */}
      <AnimatePresence>
        {placingOrder && (
          <motion.div
            key="order-loading-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center px-6"
            role="status"
            aria-label={`Placing order for ${placingOrder.medicineName}`}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-lg"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                  <PackageCheck className="w-5 h-5 text-teal-700" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-teal-800">Confirming Supplier Order</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {placingOrder.qty} {placingOrder.unit} · {placingOrder.medicineName}
                  </div>
                </div>
              </div>

              {/* Animated Crate & Shipment Progress */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                <svg viewBox="0 0 320 46" className="w-full h-auto" aria-hidden="true">
                  <line x1="20" y1="30" x2="300" y2="30" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="4 4" />
                  <motion.g
                    initial={{ x: 20 }}
                    animate={{ x: 256 }}
                    transition={{ duration: 0.65, ease: 'easeInOut' }}
                  >
                    <rect x="0" y="10" width="38" height="22" rx="4" fill="#0F766E" />
                    <text x="19" y="24" textAnchor="middle" className="fill-white text-[8px] font-mono font-bold">
                      ORDER
                    </text>
                  </motion.g>
                </svg>
                <div className="text-[11px] text-slate-600 text-center">
                  Sending restock order to {placingOrder.supplierName}...
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Suggested New Orders</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            {pendingOrders.length}
          </div>
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <motion.div
              className="h-full bg-slate-800 origin-left"
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: Math.min(1, Math.max(0.1, pendingOrders.length / 5)) }}
              transition={{ duration: 0.5 }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Needed when combined stock will run low before delivery arrives</p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Urgent Orders</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-red-700 mt-1.5">
            {pendingOrders.filter((p) => p.urgency === 'expedited').length}
          </div>
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <motion.div
              className="h-full bg-red-600 origin-left"
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{
                scaleX: Math.min(
                  1,
                  Math.max(0.08, pendingOrders.filter((p) => p.urgency === 'expedited').length / 4),
                ),
              }}
              transition={{ duration: 0.5, delay: 0.08 }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">No clinic has extra stock to share internally</p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Estimated Order Cost</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            ${totalEstimatedSpend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <motion.div
              className="h-full bg-teal-700 origin-left"
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: Math.min(1, Math.max(0.08, totalEstimatedSpend / 10000)) }}
              transition={{ duration: 0.5, delay: 0.16 }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Refills clinics for 30 days after shipment arrives</p>
        </div>
      </div>

      {/* Procurement Recommendations List */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h1 className="text-base font-semibold text-slate-900">
            Supplier Orders Needed
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Suggests how much to buy based on daily usage across all clinics and supplier delivery wait times.
          </p>
        </div>

        <div className="divide-y divide-slate-200">
          {procurement.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              All medicines currently have enough stock across the network. No new supplier orders needed.
            </div>
          ) : (
            procurement.map((po, idx) => {
              const qty = customOrderQtys[po.id] ?? po.recommendedOrderQty;
              const unitCost = po.estimatedCostUsd / Math.max(1, po.recommendedOrderQty);
              const adjustedCost = qty * unitCost;
              const isOrdered = po.status === 'ordered';
              const coverPct = Math.min(1, Math.max(0.08, po.networkDaysOfCover / (po.leadTimeDays + 20)));

              return (
                <motion.div
                  key={po.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(0.25, idx * 0.05) }}
                  className="p-6 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
                    <div className="space-y-2.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="font-mono text-slate-800 font-medium">{po.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>{po.supplierName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{po.leadTimeDays}d delivery wait</span>
                        <span aria-hidden="true">·</span>
                        <span>Deliver to: {po.primaryFacilityCode}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-base font-semibold text-slate-900">
                          {po.medicineName} ({po.medicineCode})
                        </h2>
                        <span
                          className={`text-xs font-semibold inline-flex items-center gap-1 ${
                            po.urgency === 'expedited'
                              ? 'text-red-700'
                              : po.urgency === 'standard'
                                ? 'text-amber-800'
                                : 'text-slate-700'
                          }`}
                        >
                          {po.urgency === 'expedited' && <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}
                          {po.urgency === 'expedited'
                            ? 'Urgent Order'
                            : po.urgency === 'standard'
                              ? 'Standard Order'
                              : 'Planned Order'}
                        </span>
                      </div>

                      {/* Animated Stock-Order Tag & Replenishment Bar on Every Order Card */}
                      <div className="max-w-md bg-slate-50 border border-slate-200 rounded-md px-3 py-2 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-medium text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                            {isOrdered
                              ? `Order Confirmed · ${po.recommendedOrderQty} ${po.unit} in transit`
                              : `Restock Tag · ${qty} ${po.unit} refills 30d supply`}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {po.leadTimeDays}d wait
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <motion.div
                            className={`h-full origin-left ${
                              isOrdered
                                ? 'bg-emerald-600'
                                : po.urgency === 'expedited'
                                  ? 'bg-red-600'
                                  : 'bg-teal-700'
                            }`}
                            animate={
                              prefersReducedMotion
                                ? { scaleX: isOrdered ? 1 : coverPct }
                                : isOrdered
                                  ? { scaleX: 1 }
                                  : { scaleX: [coverPct, Math.min(1, coverPct + 0.14), coverPct] }
                            }
                            transition={
                              isOrdered || prefersReducedMotion
                                ? { duration: 0.4 }
                                : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
                            }
                          />
                        </div>
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed max-w-3xl">
                        {po.rationale}
                      </p>

                      <div className="pt-1 flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums text-slate-700">
                        <div>
                          <span className="text-slate-600 font-sans">Combined Stock: </span>
                          <strong className="text-slate-900">{po.totalNetworkStock} {po.unit}</strong>
                        </div>
                        <div>
                          <span className="text-slate-600 font-sans">Total Used/Day: </span>
                          <strong className="text-slate-900">{po.networkDailyBurn}/day</strong>
                        </div>
                        <div>
                          <span className="text-slate-600 font-sans">Supply Left: </span>
                          <strong className={po.networkDaysOfCover <= po.leadTimeDays ? 'text-red-700' : 'text-slate-900'}>
                            {po.networkDaysOfCover}d
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
                      {!isOrdered ? (
                        <>
                          <div className="flex items-center gap-2">
                            <label htmlFor={`po-qty-${po.id}`} className="text-xs text-slate-700 whitespace-nowrap">
                              Order Amount ({po.unit}):
                            </label>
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
                              className="w-24 px-2.5 py-1.5 text-sm font-mono tabular-nums text-right border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
                            />
                          </div>

                          <div className="text-xs font-mono tabular-nums text-slate-600">
                            Est. Cost:{' '}
                            <strong className="text-slate-900">
                              ${adjustedCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </strong>
                          </div>

                          <motion.button
                            type="button"
                            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                            onClick={() => handlePlaceOrderAnimated(po, qty)}
                            disabled={Boolean(placingOrder)}
                            className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Place Order
                          </motion.button>
                        </>
                      ) : (
                        <motion.div
                          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="text-right"
                        >
                          <div className="text-xs font-semibold text-emerald-700">
                            Order Placed · {po.recommendedOrderQty} {po.unit}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Arrives in {po.leadTimeDays} days · {po.approvedBy}
                          </div>
                        </motion.div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
