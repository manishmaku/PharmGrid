import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, X, Truck } from 'lucide-react';
import type {
  AuditLogEntry,
  Facility,
  TransferProposal,
} from '../types/supply';

interface RedistributionViewProps {
  facilities: Facility[];
  transfers: TransferProposal[];
  auditLog: AuditLogEntry[];
  onAuthorizeTransfer: (proposalId: string, finalQty: number) => void;
  onDeclineTransfer: (proposalId: string) => void;
}

export const RedistributionView: React.FC<RedistributionViewProps> = ({
  facilities,
  transfers,
  auditLog,
  onAuthorizeTransfer,
  onDeclineTransfer,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [customQtys, setCustomQtys] = useState<Record<string, number>>({});
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);

  const pendingCount = transfers.filter((t) => t.status === 'proposed').length;
  const approvedCount = transfers.filter((t) => t.status === 'dispatched').length;
  const totalWasteSaved = transfers
    .filter((t) => t.status !== 'declined')
    .reduce((s, t) => s + t.wastePreventedUnits, 0);

  const coords: Record<string, { x: number; y: number }> = {
    'FAC-A': { x: 110, y: 80 },
    'FAC-B': { x: 320, y: 150 },
    'FAC-C': { x: 530, y: 75 },
  };

  const activeRoutes = transfers.filter((t) => t.status !== 'declined');

  const handleDispatchWithAnimation = (proposalId: string, qty: number) => {
    if (prefersReducedMotion) {
      onAuthorizeTransfer(proposalId, qty);
      return;
    }
    setDispatchingId(proposalId);
    setTimeout(() => {
      onAuthorizeTransfer(proposalId, qty);
      setDispatchingId(null);
    }, 420);
  };

  return (
    <div className="space-y-6">
      {/* Top Corridor Diagram & Summary Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h1 className="text-sm font-semibold text-slate-900">
                Clinic-to-Clinic Transfer Map
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Watch live medicine deliveries move along active corridors. Hover over a transfer below to highlight its route.
              </p>
            </div>
            <span className="text-xs text-slate-600 font-mono tabular-nums">
              {activeRoutes.length} active routes
            </span>
          </div>

          <svg
            viewBox="0 0 640 210"
            className="w-full h-auto bg-slate-50 border border-slate-200 rounded-md"
            role="img"
            aria-label="Animated map showing distances and moving medicine deliveries between Facility A, Facility B, and Facility C"
          >
            <line x1="110" y1="80" x2="320" y2="150" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="320" y1="150" x2="530" y2="75" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="110" y1="80" x2="530" y2="75" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />

            <text x="200" y="132" paintOrder="stroke" stroke="#F8FAFC" strokeWidth="5" className="fill-slate-600 text-[10px] font-mono">18 km · 1.2h</text>
            <text x="418" y="132" paintOrder="stroke" stroke="#F8FAFC" strokeWidth="5" className="fill-slate-600 text-[10px] font-mono">26 km · 1.8h</text>
            <text x="295" y="64" paintOrder="stroke" stroke="#F8FAFC" strokeWidth="5" className="fill-slate-600 text-[10px] font-mono">34 km · 2.2h</text>

            {activeRoutes.map((route, idx) => {
              const from = coords[route.fromFacilityId];
              const to = coords[route.toFacilityId];
              if (!from || !to) return null;

              const isHighlighted = hoveredId === route.id || (hoveredId === null && idx === 0);
              const mx = (from.x + to.x) / 2;
              const my = (from.y + to.y) / 2 - 14 - (idx % 2) * 10;
              const strokeCol = route.status === 'dispatched' ? '#16A34A' : '#0F766E';

              // Quadratic Bezier midpoint at t=0.5 for smooth courier glide
              const midX = 0.25 * from.x + 0.5 * mx + 0.25 * to.x;
              const midY = 0.25 * from.y + 0.5 * my + 0.25 * to.y;

              return (
                <g key={route.id} opacity={hoveredId && !isHighlighted ? 0.25 : 1}>
                  <motion.path
                    d={`M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`}
                    fill="none"
                    stroke={strokeCol}
                    strokeWidth={isHighlighted ? 2.5 : 1.75}
                    initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.7, delay: idx * 0.1 }}
                  />
                  {!prefersReducedMotion && (
                    <motion.circle
                      r={isHighlighted ? 5.5 : 4}
                      fill={strokeCol}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                      animate={{
                        cx: [from.x, midX, to.x],
                        cy: [from.y, midY, to.y],
                        opacity: [0.3, 1, 0.3],
                      }}
                      transition={{
                        duration: 2.4 + idx * 0.3,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                    />
                  )}
                  <circle cx={to.x} cy={to.y} r="4" fill={strokeCol} />
                </g>
              );
            })}

            {facilities.map((fac) => {
              const p = coords[fac.id];
              if (!p) return null;
              return (
                <g key={fac.id}>
                  <rect
                    x={p.x - 78}
                    y={p.y - 24}
                    width="156"
                    height="48"
                    rx="7"
                    fill="#FFFFFF"
                    stroke="#94A3B8"
                    strokeWidth="1.25"
                  />
                  <text
                    x={p.x}
                    y={p.y - 4}
                    textAnchor="middle"
                    className="fill-slate-900 text-[11px] font-semibold"
                  >
                    {fac.code}
                  </text>
                  <text
                    x={p.x}
                    y={p.y + 12}
                    textAnchor="middle"
                    className="fill-slate-600 text-[9.5px]"
                  >
                    {fac.beds} beds · {fac.coldChainCapable ? 'Fridge Ready' : 'Room Temp'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Why Share Stock?</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Every move keeps a 14-day safety cushion at the sending clinic, matches expiry dates, and uses cold boxes when needed.
            </p>

            <div className="mt-5 space-y-4 divide-y divide-slate-100">
              <div className="pt-1 space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-600">Waiting for Approval</span>
                  <span className="text-lg font-semibold font-mono tabular-nums text-teal-800">
                    {pendingCount}
                  </span>
                </div>
                <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full bg-teal-700 origin-left"
                    animate={{ scaleX: Math.min(1, Math.max(0.1, pendingCount / 5)) }}
                    transition={{ duration: 0.45 }}
                  />
                </div>
              </div>
              <div className="pt-3 space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-600">Approved &amp; Sent</span>
                  <span className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                    {approvedCount}
                  </span>
                </div>
                <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full bg-emerald-600 origin-left"
                    animate={{ scaleX: Math.min(1, Math.max(0.08, approvedCount / 5)) }}
                    transition={{ duration: 0.45 }}
                  />
                </div>
              </div>
              <div className="pt-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-600">Units Saved from Expiry</span>
                  <span className="text-lg font-semibold font-mono tabular-nums text-emerald-700">
                    {totalWasteSaved} units
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-slate-100 text-xs text-slate-600">
            Approving a transfer immediately updates stock counts at both clinics.
          </div>
        </div>
      </div>

      {/* Transfer Proposals List */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Suggested Stock Transfers
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              You can adjust the quantity before approving the courier pickup.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {transfers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              No transfers are needed right now. All clinics either have enough stock or need a new supplier order.
            </div>
          ) : (
            transfers.map((proposal, idx) => {
              const qtyValue = customQtys[proposal.id] ?? proposal.recommendedQty;
              const isResolved = proposal.status !== 'proposed';
              const isDispatching = dispatchingId === proposal.id;

              return (
                <motion.div
                  key={proposal.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(0.25, idx * 0.05) }}
                  onMouseEnter={() => setHoveredId(proposal.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className="p-6 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="font-mono text-slate-800 font-medium">{proposal.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>Batch {proposal.lotNumber} (Expires {proposal.batchExpiryDays}d)</span>
                        <span aria-hidden="true">·</span>
                        <span>{proposal.storage}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Truck className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                          {proposal.distanceKm} km / {proposal.estimatedTransitHours}h ({proposal.transportMode})
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base font-semibold text-slate-900">
                          {proposal.medicineName} ({proposal.medicineCode})
                        </h3>
                        <span className="text-sm font-medium text-teal-800 inline-flex items-center gap-1.5">
                          {proposal.fromFacilityCode} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" /> {proposal.toFacilityCode}
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed max-w-3xl">
                        {proposal.rationale}
                      </p>

                      <div className="pt-1 flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums text-slate-700">
                        <div>
                          <span className="text-slate-600 font-sans">Receiver Supply: </span>
                          <span className="text-red-700 font-semibold">{proposal.destDaysCoverBefore}d</span>
                          {' → '}
                          <span className="text-teal-800 font-semibold">{proposal.destDaysCoverAfter}d</span>
                        </div>
                        <div>
                          <span className="text-slate-600 font-sans">Sender Supply: </span>
                          <span>{proposal.sourceDaysCoverBefore}d</span>
                          {' → '}
                          <span className="text-slate-900 font-semibold">{proposal.sourceDaysCoverAfter}d</span>
                        </div>
                        {proposal.wastePreventedUnits > 0 && (
                          <div>
                            <span className="text-slate-600 font-sans">Waste Prevented: </span>
                            <span className="text-emerald-700 font-semibold">
                              {proposal.wastePreventedUnits} {proposal.unit} (${proposal.costSavedUsd.toFixed(2)})
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
                      {!isResolved ? (
                        <>
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor={`trf-qty-${proposal.id}`}
                              className="text-xs text-slate-700 whitespace-nowrap"
                            >
                              Amount to Send ({proposal.unit}):
                            </label>
                            <input
                              id={`trf-qty-${proposal.id}`}
                              type="number"
                              min={1}
                              max={proposal.maxTransferableQty}
                              value={qtyValue}
                              onChange={(e) => {
                                const val = Math.max(
                                  1,
                                  Math.min(proposal.maxTransferableQty, Number(e.target.value) || 1),
                                );
                                setCustomQtys((prev) => ({ ...prev, [proposal.id]: val }));
                              }}
                              className="w-20 px-2.5 py-1.5 text-sm font-mono tabular-nums text-right border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <motion.button
                              type="button"
                              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                              onClick={() => onDeclineTransfer(proposal.id)}
                              disabled={isDispatching}
                              className="px-3.5 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-md hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                              Skip
                            </motion.button>
                            <motion.button
                              type="button"
                              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                              onClick={() => handleDispatchWithAnimation(proposal.id, qtyValue)}
                              disabled={isDispatching}
                              className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-70 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                            >
                              {isDispatching ? (
                                <Truck className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
                              ) : (
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              {isDispatching ? 'Sending...' : 'Approve & Send'}
                            </motion.button>
                          </div>
                        </>
                      ) : (
                        <motion.div
                          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="text-right"
                        >
                          <div
                            className={`text-xs font-semibold ${
                              proposal.status === 'dispatched' ? 'text-emerald-700' : 'text-slate-600'
                            }`}
                          >
                            {proposal.status === 'dispatched'
                              ? `Sent · ${proposal.recommendedQty} ${proposal.unit}`
                              : 'Skipped'}
                          </div>
                          {proposal.authorizedBy && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {proposal.authorizedBy} · {proposal.updatedAt}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      </section>

      {/* Authorization Audit Log */}
      {auditLog.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50">
            <h2 className="text-xs font-semibold text-slate-700">Recent Actions Log</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {auditLog.slice(0, 8).map((entry) => (
              <div key={entry.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-800">{entry.summary}</span>
                <span className="text-slate-500 font-mono tabular-nums whitespace-nowrap">
                  {entry.actor} · {entry.timestamp}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
