import React, { useRef } from 'react';
import { motion, useTransform } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { useReactiveMotion } from '../../hooks/useReactiveMotion';
import { ScrollFillBar } from '../shared/KpiMeterStrip';
import type { SupplyAnalysisSummary } from '../../types/supply';

interface SupplyPictorialHeroProps {
  summary: SupplyAnalysisSummary;
  onGoToAgent: () => void;
}

export const SupplyPictorialHero: React.FC<SupplyPictorialHeroProps> = ({
  summary,
  onGoToAgent,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const {
    prefersReducedMotion,
    breatheScale,
    breatheY,
    breatheTilt,
    travelProgress,
    barBoost,
  } = useReactiveMotion();

  const epiPacketX = useTransform(travelProgress, [0, 1], [280, 112]);
  const epiPacketY = useTransform(travelProgress, [0, 1], [168, 68]);
  const insPacketX = useTransform(travelProgress, [0, 1], [448, 280]);
  const insPacketY = useTransform(travelProgress, [0, 1], [68, 168]);
  const epiBarScale = useTransform(barBoost, (b) => Math.min(1, 0.72 + b * 1.1));
  const facCBarScale = useTransform(barBoost, (b) => Math.min(1, 0.75 + b * 0.9));
  const insBarScale = useTransform(barBoost, (b) => Math.min(1, 0.68 + b * 1.1));

  const urgentRatio = Math.min(1, Math.max(0.14, summary.criticalStockoutsCount / 6));
  const wasteRatio = Math.min(1, Math.max(0.14, summary.totalExpiringWasteUnits / 100));
  const transferRatio = Math.min(1, Math.max(0.14, summary.activeTransferProposals / 5));

  return (
    <section
      ref={stageRef}
      aria-label="Clinic supply rebalance"
      className="bg-white border border-slate-200 rounded-xl p-5 lg:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
            Clinic Supply Balance
          </h1>
          <span className="text-xs font-mono tabular-nums font-semibold text-teal-800">
            {summary.totalNetworkUnits.toLocaleString()} units
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <motion.a
            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            href="#live-stock-matrix"
            className="px-3.5 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            Needs Action <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </motion.a>
          <motion.button
            type="button"
            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            onClick={onGoToAgent}
            className="px-3.5 py-1.5 border border-slate-300 text-slate-800 text-xs font-medium rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            Supply Agent
          </motion.button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <motion.div
          style={prefersReducedMotion ? undefined : { scale: breatheScale, rotate: breatheTilt }}
          className="lg:col-span-8 bg-slate-50 border border-slate-200 rounded-lg p-3"
        >
          <svg
            viewBox="0 0 560 236"
            className="w-full h-auto bg-white border border-slate-200 rounded-md"
            role="img"
            aria-label="Scroll-reactive rebalance of Epinephrine 1mg/mL and Insulin Glargine 100U/mL across 3 clinics"
          >
            <line x1="112" y1="68" x2="280" y2="168" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="448" y1="68" x2="280" y2="168" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="112" y1="68" x2="448" y2="68" stroke="#E2E8F0" strokeWidth="1.5" strokeDasharray="4 4" />

            <motion.path
              d="M 280 168 Q 160 135 112 68"
              fill="none"
              stroke="#0F766E"
              strokeWidth="2.5"
              style={prefersReducedMotion ? undefined : { pathLength: travelProgress }}
            />
            <motion.path
              d="M 448 68 Q 400 135 280 168"
              fill="none"
              stroke="#0284C7"
              strokeWidth="2.5"
              style={prefersReducedMotion ? undefined : { pathLength: travelProgress }}
            />

            {!prefersReducedMotion && (
              <>
                <motion.g style={{ x: epiPacketX, y: epiPacketY }}>
                  <circle cx="0" cy="0" r="10" fill="#0F766E" stroke="#FFFFFF" strokeWidth="2" />
                  <text x="0" y="3" textAnchor="middle" className="fill-white text-[7px] font-mono font-bold">
                    EPI
                  </text>
                </motion.g>

                <motion.g style={{ x: insPacketX, y: insPacketY }}>
                  <rect x="-11" y="-8" width="22" height="16" rx="4" fill="#0284C7" stroke="#FFFFFF" strokeWidth="2" />
                  <text x="0" y="3" textAnchor="middle" className="fill-white text-[7px] font-mono font-bold">
                    INS
                  </text>
                </motion.g>
              </>
            )}

            <g>
              <rect x="20" y="22" width="184" height="84" rx="8" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
              <text x="34" y="42" className="fill-slate-900 text-[11px] font-semibold">Facility A</text>
              <text x="190" y="42" textAnchor="end" className="fill-red-700 text-[9.5px] font-mono font-semibold">4.0d &rarr; 24d</text>
              <text x="34" y="60" className="fill-slate-800 text-[9.5px] font-medium">Epinephrine 1mg/mL · 5u</text>
              <text x="34" y="74" className="fill-slate-600 text-[9px]">Ceftriaxone 1g IV · 80u</text>
              <rect x="34" y="86" width="156" height="8" rx="4" fill="#FEE2E2" />
              <motion.rect
                x="34"
                y="86"
                width="156"
                height="8"
                rx="4"
                fill="#0F766E"
                style={prefersReducedMotion ? { scaleX: 0.78, transformOrigin: '34px 90px' } : { scaleX: epiBarScale, transformOrigin: '34px 90px' }}
              />
            </g>

            <g>
              <rect x="356" y="22" width="184" height="84" rx="8" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.5" />
              <text x="370" y="42" className="fill-slate-900 text-[11px] font-semibold">Facility C</text>
              <text x="526" y="42" textAnchor="end" className="fill-sky-700 text-[9.5px] font-mono font-semibold">Surplus</text>
              <text x="370" y="60" className="fill-slate-800 text-[9.5px] font-medium">Insulin 100U/mL · 120u</text>
              <text x="370" y="74" className="fill-slate-600 text-[9px]">Epinephrine 1mg/mL · 20u</text>
              <rect x="370" y="86" width="156" height="8" rx="4" fill="#E0F2FE" />
              <motion.rect
                x="370"
                y="86"
                width="156"
                height="8"
                rx="4"
                fill="#0284C7"
                style={prefersReducedMotion ? { scaleX: 0.75, transformOrigin: '370px 90px' } : { scaleX: facCBarScale, transformOrigin: '370px 90px' }}
              />
            </g>

            <g>
              <rect x="180" y="132" width="200" height="88" rx="8" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
              <text x="194" y="152" className="fill-slate-900 text-[11px] font-semibold">Facility B</text>
              <text x="366" y="152" textAnchor="end" className="fill-teal-800 text-[9.5px] font-mono font-semibold">Hub</text>
              <text x="194" y="169" className="fill-teal-800 text-[9.5px] font-medium">Epinephrine 1mg/mL · 100u</text>
              <text x="194" y="183" className="fill-amber-800 text-[9px] font-medium">Insulin 100U · 15u · Ceftriaxone 1g · 10u</text>
              <rect x="194" y="196" width="172" height="8" rx="4" fill="#CCFBF1" />
              <motion.rect
                x="194"
                y="196"
                width="172"
                height="8"
                rx="4"
                fill="#0F766E"
                style={prefersReducedMotion ? { scaleX: 0.72, transformOrigin: '194px 200px' } : { scaleX: insBarScale, transformOrigin: '194px 200px' }}
              />
            </g>
          </svg>
        </motion.div>

        <motion.div
          style={prefersReducedMotion ? undefined : { y: breatheY, scale: breatheScale }}
          className="lg:col-span-4 space-y-3"
        >
          {[
            { label: '01 Stockout Alerts', val: `${summary.criticalStockoutsCount} urgent`, valCls: 'text-red-700', bar: 'bg-red-600', ratio: urgentRatio },
            { label: '02 Expiring Stock', val: `${summary.totalExpiringWasteUnits}u`, valCls: 'text-amber-800', bar: 'bg-amber-600', ratio: wasteRatio },
            { label: '03 Clinic Transfers', val: `${summary.activeTransferProposals} ready`, valCls: 'text-teal-800', bar: 'bg-teal-700', ratio: transferRatio },
          ].map((card) => (
            <div key={card.label} className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                <span>{card.label}</span>
                <span className={`font-mono ${card.valCls}`}>{card.val}</span>
              </div>
              <div className="mt-2">
                <ScrollFillBar
                  baseRatio={card.ratio}
                  barClassName={card.bar}
                  scrollPulse={barBoost}
                  prefersReducedMotion={prefersReducedMotion}
                  heightClassName="h-2"
                />
              </div>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};
