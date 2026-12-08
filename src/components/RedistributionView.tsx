import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useTransform, type MotionValue } from 'motion/react';
import { ArrowRight, Check, X, Truck } from 'lucide-react';
import { useReactiveMotion } from '../hooks/useReactiveMotion';
import { ScrollFillBar } from './shared/KpiMeterStrip';
import type { AuditLogEntry, Facility, TransferProposal } from '../types/supply';

interface RedistributionViewProps {
  facilities: Facility[];
  transfers: TransferProposal[];
  auditLog: AuditLogEntry[];
  maxDistanceKm: number;
  onChangeMaxDistanceKm: (km: number) => void;
  onAuthorizeTransfer: (proposalId: string, finalQty: number) => void;
  onDeclineTransfer: (proposalId: string) => void;
}

const ScrollCourierRoute: React.FC<{
  from: { x: number; y: number };
  to: { x: number; y: number };
  idx: number;
  isHighlighted: boolean;
  isDimmed: boolean;
  strokeCol: string;
  travelProgress: MotionValue<number>;
  prefersReducedMotion: boolean;
}> = ({ from, to, idx, isHighlighted, isDimmed, strokeCol, travelProgress, prefersReducedMotion }) => {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2 - 14 - (idx % 2) * 10;
  const courierCx = useTransform(travelProgress, [0, 1], [from.x, to.x]);
  const courierCy = useTransform(travelProgress, [0, 1], [from.y, to.y]);

  return (
    <g opacity={isDimmed ? 0.25 : 1}>
      <motion.path
        d={`M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`}
        fill="none"
        stroke={strokeCol}
        strokeWidth={isHighlighted ? 2.5 : 1.75}
        style={prefersReducedMotion ? undefined : { pathLength: travelProgress }}
      />
      {!prefersReducedMotion ? (
        <motion.circle
          cx={courierCx}
          cy={courierCy}
          r={isHighlighted ? 5.5 : 4}
          fill={strokeCol}
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />
      ) : (
        <circle cx={(from.x + to.x) / 2} cy={(from.y + to.y) / 2} r={4.5} fill={strokeCol} stroke="#FFFFFF" strokeWidth="1.5" />
      )}
      <circle cx={to.x} cy={to.y} r="4" fill={strokeCol} />
    </g>
  );
};

export const RedistributionView: React.FC<RedistributionViewProps> = ({
  facilities,
  transfers,
  auditLog,
  maxDistanceKm,
  onChangeMaxDistanceKm,
  onAuthorizeTransfer,
  onDeclineTransfer,
}) => {
  const { prefersReducedMotion, breatheScale, breatheY, travelProgress, barBoost } = useReactiveMotion();
  const [customQtys, setCustomQtys] = useState<Record<string, number>>({});
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const pendingCount = transfers.filter((t) => t.status === 'proposed').length;
  const approvedCount = transfers.filter((t) => t.status === 'dispatched').length;
  const totalNetSavings = transfers
    .filter((t) => t.status !== 'declined')
    .reduce((s, t) => s + t.costSavedUsd, 0);

  const coords = useMemo(() => {
    const map: Record<string, { x: number; y: number }> = {
      'FAC-A': { x: 110, y: 72 },
      'FAC-B': { x: 320, y: 144 },
      'FAC-C': { x: 530, y: 72 },
    };
    facilities.forEach((fac, idx) => {
      if (!map[fac.id]) {
        map[fac.id] = { x: Math.min(540, 140 + ((idx - 3) % 3) * 180), y: 34 };
      }
    });
    return map;
  }, [facilities]);

  const activeRoutes = transfers.filter((t) => t.status !== 'declined');

  const handleDispatchWithAnimation = (proposalId: string, qty: number) => {
    if (prefersReducedMotion) {
      onAuthorizeTransfer(proposalId, qty);
      return;
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setDispatchingId(proposalId);
    timerRef.current = window.setTimeout(() => {
      onAuthorizeTransfer(proposalId, qty);
      setDispatchingId(null);
      timerRef.current = null;
    }, 360);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <motion.div
          style={prefersReducedMotion ? undefined : { scale: breatheScale }}
          className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h1 className="text-sm font-semibold text-slate-900">Clinic Transfer Map</h1>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Maximum transfer distance">
              {[
                { km: 50, label: 'All Routes' },
                { km: 30, label: '≤ 30 km' },
                { km: 20, label: '≤ 20 km' },
              ].map((opt) => (
                <button
                  key={opt.km}
                  type="button"
                  onClick={() => onChangeMaxDistanceKm(opt.km)}
                  aria-pressed={maxDistanceKm === opt.km}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    maxDistanceKm === opt.km ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <svg viewBox="0 0 640 202" className="w-full h-auto bg-slate-50 border border-slate-200 rounded-md" role="img" aria-label="Clinic transfer map showing courier routes between facilities">
            <line x1="110" y1="72" x2="320" y2="144" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="320" y1="144" x2="530" y2="72" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="110" y1="72" x2="530" y2="72" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
            <text x="200" y="128" paintOrder="stroke" stroke="#F8FAFC" strokeWidth="5" className="fill-slate-600 text-[10px] font-mono">18 km</text>
            <text x="418" y="128" paintOrder="stroke" stroke="#F8FAFC" strokeWidth="5" className="fill-slate-600 text-[10px] font-mono">26 km</text>
            <text x="302" y="60" paintOrder="stroke" stroke="#F8FAFC" strokeWidth="5" className="fill-slate-600 text-[10px] font-mono">34 km</text>

            {activeRoutes.map((route, idx) => {
              const from = coords[route.fromFacilityId];
              const to = coords[route.toFacilityId];
              if (!from || !to) return null;
              const isHighlighted = hoveredId === route.id || (hoveredId === null && idx === 0);
              return (
                <ScrollCourierRoute
                  key={route.id}
                  from={from}
                  to={to}
                  idx={idx}
                  isHighlighted={isHighlighted}
                  isDimmed={Boolean(hoveredId && !isHighlighted)}
                  strokeCol={route.status === 'dispatched' ? '#16A34A' : '#0F766E'}
                  travelProgress={travelProgress}
                  prefersReducedMotion={prefersReducedMotion}
                />
              );
            })}

            {facilities.map((fac) => {
              const p = coords[fac.id];
              if (!p) return null;
              return (
                <g key={fac.id}>
                  <rect x={p.x - 68} y={p.y - 20} width="136" height="40" rx="7" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.25" />
                  <text x={p.x} y={p.y + 4} textAnchor="middle" className="fill-slate-900 text-[11px] font-semibold">{fac.code}</text>
                </g>
              );
            })}
          </svg>
        </motion.div>

        <motion.div
          style={prefersReducedMotion ? undefined : { scale: breatheScale, y: breatheY }}
          className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">Transfer Summary</h2>
          <div className="space-y-4 divide-y divide-slate-100">
            <div className="pt-1 space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-600">Pending</span>
                <span className="text-lg font-semibold font-mono tabular-nums text-teal-800">{pendingCount}</span>
              </div>
              <ScrollFillBar
                baseRatio={pendingCount / 5}
                barClassName="bg-teal-700"
                scrollPulse={barBoost}
                prefersReducedMotion={prefersReducedMotion}
              />
            </div>
            <div className="pt-3 space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-600">Sent</span>
                <span className="text-lg font-semibold font-mono tabular-nums text-slate-900">{approvedCount}</span>
              </div>
              <ScrollFillBar
                baseRatio={approvedCount / 5}
                barClassName="bg-emerald-600"
                scrollPulse={barBoost}
                prefersReducedMotion={prefersReducedMotion}
              />
            </div>
            <div className="pt-3 flex items-baseline justify-between">
              <span className="text-xs text-slate-600">Net Savings</span>
              <span className="text-lg font-semibold font-mono tabular-nums text-emerald-700">${totalNetSavings.toFixed(0)}</span>
            </div>
          </div>
        </motion.div>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Stock Transfers</h2>
        </div>

        <div className="divide-y divide-slate-200">
          {transfers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">No transfers match the current filter.</div>
          ) : (
            transfers.map((proposal) => {
              const qtyValue = customQtys[proposal.id] ?? proposal.recommendedQty;
              const isResolved = proposal.status !== 'proposed';
              const isDispatching = dispatchingId === proposal.id;

              return (
                <div key={proposal.id} onMouseEnter={() => setHoveredId(proposal.id)} onMouseLeave={() => setHoveredId(null)} className="p-5 hover:bg-slate-50/60 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-2.5 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="text-base font-semibold text-slate-900">{proposal.medicineName}</h3>
                        <span className="text-sm font-medium text-teal-800 inline-flex items-center gap-1.5">
                          {proposal.fromFacilityCode} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" /> {proposal.toFacilityCode}
                        </span>
                      </div>

                      <div className="max-w-md bg-slate-50 border border-slate-200 rounded-md px-3 py-2 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-700">
                          <span>{proposal.fromFacilityCode}: {proposal.sourceDaysCoverBefore}d &rarr; {proposal.sourceDaysCoverAfter}d</span>
                          <span className="text-teal-800 font-semibold">{proposal.toFacilityCode}: {proposal.destDaysCoverBefore}d &rarr; {proposal.destDaysCoverAfter}d</span>
                        </div>
                        <ScrollFillBar
                          baseRatio={isResolved ? 1 : Math.min(1, Math.max(0.25, proposal.destDaysCoverAfter / 30))}
                          barClassName={proposal.status === 'dispatched' ? 'bg-emerald-600' : 'bg-teal-700'}
                          scrollPulse={barBoost}
                          prefersReducedMotion={Boolean(prefersReducedMotion || isResolved)}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums text-slate-600">
                        <span>{proposal.distanceKm} km · {proposal.estimatedTransitHours}h</span>
                        <span>Transport: ${proposal.transportCostUsd.toFixed(0)}</span>
                        {proposal.wastePreventedUnits > 0 && (
                          <span className="text-emerald-700 font-semibold">Saves {proposal.wastePreventedUnits} {proposal.unit}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {!isResolved ? (
                        <>
                          <label htmlFor={`trf-qty-${proposal.id}`} className="sr-only">Quantity for {proposal.medicineName}</label>
                          <input
                            id={`trf-qty-${proposal.id}`}
                            type="number"
                            min={1}
                            max={proposal.maxTransferableQty}
                            value={qtyValue}
                            onChange={(e) => {
                              const val = Math.max(1, Math.min(proposal.maxTransferableQty, Number(e.target.value) || 1));
                              setCustomQtys((prev) => ({ ...prev, [proposal.id]: val }));
                            }}
                            className="w-20 px-2.5 py-1.5 text-sm font-mono tabular-nums text-right border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
                          />
                          <span className="text-xs text-slate-600">{proposal.unit}</span>
                          <motion.button type="button" whileHover={prefersReducedMotion ? undefined : { y: -1 }} whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }} onClick={() => onDeclineTransfer(proposal.id)} disabled={isDispatching} className="px-3 py-1.5 border border-slate-300 text-slate-700 text-xs font-medium rounded-md hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer">
                            <X className="w-3.5 h-3.5" aria-hidden="true" /> Skip
                          </motion.button>
                          <motion.button type="button" whileHover={prefersReducedMotion ? undefined : { y: -1 }} whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }} onClick={() => handleDispatchWithAnimation(proposal.id, qtyValue)} disabled={isDispatching} className="px-3.5 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-70 inline-flex items-center gap-1.5 cursor-pointer">
                            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                            {isDispatching ? 'Sending...' : 'Approve & Send'}
                          </motion.button>
                        </>
                      ) : (
                        <div className={`text-xs font-semibold inline-flex items-center gap-1 ${proposal.status === 'dispatched' ? 'text-emerald-700' : 'text-slate-600'}`}>
                          {proposal.status === 'dispatched' && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                          {proposal.status === 'dispatched' ? `Sent · ${proposal.recommendedQty} ${proposal.unit}` : 'Skipped'}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {auditLog.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-xs font-semibold text-slate-700">Recent Actions</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {auditLog.slice(0, 6).map((entry) => (
              <div key={entry.id} className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-800">{entry.summary}</span>
                <span className="text-slate-600 font-mono tabular-nums whitespace-nowrap">{entry.timestamp}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
