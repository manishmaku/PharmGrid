import React, { useState } from 'react';
import { Check, AlertTriangle } from 'lucide-react';
import type { ProcurementRecommendation } from '../types/supply';

interface ProcurementViewProps {
  procurement: ProcurementRecommendation[];
  onApproveOrder: (poId: string, orderQty: number) => void;
}

export const ProcurementView: React.FC<ProcurementViewProps> = ({
  procurement,
  onApproveOrder,
}) => {
  const [customOrderQtys, setCustomOrderQtys] = useState<Record<string, number>>({});

  const pendingOrders = procurement.filter((p) => p.status === 'recommended');
  const totalEstimatedSpend = pendingOrders.reduce((s, p) => {
    const qty = customOrderQtys[p.id] ?? p.recommendedOrderQty;
    const unitCost = p.estimatedCostUsd / Math.max(1, p.recommendedOrderQty);
    return s + qty * unitCost;
  }, 0);

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Suggested New Orders</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            {pendingOrders.length}
          </div>
          <p className="text-xs text-slate-500 mt-1">Needed when combined stock will run low before delivery arrives</p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Urgent Orders</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-red-700 mt-1.5">
            {pendingOrders.filter((p) => p.urgency === 'expedited').length}
          </div>
          <p className="text-xs text-slate-500 mt-1">No clinic has extra stock to share internally</p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-600">Estimated Order Cost</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            ${totalEstimatedSpend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-xs text-slate-500 mt-1">Refills clinics for 30 days after shipment arrives</p>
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
            procurement.map((po) => {
              const qty = customOrderQtys[po.id] ?? po.recommendedOrderQty;
              const unitCost = po.estimatedCostUsd / Math.max(1, po.recommendedOrderQty);
              const adjustedCost = qty * unitCost;
              const isOrdered = po.status === 'ordered';

              return (
                <div key={po.id} className="p-6 hover:bg-slate-50/60 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
                    <div className="space-y-2 flex-1">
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

                          <button
                            type="button"
                            onClick={() => onApproveOrder(po.id, qty)}
                            className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Place Order
                          </button>
                        </>
                      ) : (
                        <div className="text-right">
                          <div className="text-xs font-semibold text-emerald-700">
                            Order Placed · {po.recommendedOrderQty} {po.unit}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Arrives in {po.leadTimeDays} days · {po.approvedBy}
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
