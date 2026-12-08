import React, { useMemo, useState } from 'react';
import { motion, useTransform } from 'motion/react';
import { TrendingUp } from 'lucide-react';
import {
  computeRegionalDemandFlow,
  type DemandHorizonYears,
} from '../../engine/weatherDemandEngine';
import { useReactiveMotion } from '../../hooks/useReactiveMotion';
import { ScrollFillBar } from '../shared/KpiMeterStrip';
import type { CellForecast, Facility, SeasonCondition } from '../../types/supply';

interface RegionalDemandFlowCardProps {
  facilities: Facility[];
  forecasts: CellForecast[];
  seasonId: SeasonCondition;
}

const HORIZONS: Array<{ years: DemandHorizonYears; label: string }> = [
  { years: 1, label: '1 Yr' },
  { years: 2, label: '2 Yr' },
  { years: 5, label: '5 Yr' },
];

const BAR_COLORS: Record<string, string> = {
  Central: 'bg-teal-700',
  North: 'bg-sky-600',
  East: 'bg-amber-600',
};

export const RegionalDemandFlowCard: React.FC<RegionalDemandFlowCardProps> = ({
  facilities,
  forecasts,
  seasonId,
}) => {
  const { prefersReducedMotion, breatheScale, breatheY, travelProgress, barBoost } =
    useReactiveMotion();
  const [horizonYears, setHorizonYears] = useState<DemandHorizonYears>(1);

  const flowPacketX = useTransform(travelProgress, [0, 1], [44, 212]);
  const arcDraw = useTransform(travelProgress, [0, 1], [0.22, 1]);

  const rows = useMemo(
    () =>
      computeRegionalDemandFlow({
        horizonYears,
        facilities,
        forecasts,
        seasonId,
      }),
    [horizonYears, facilities, forecasts, seasonId],
  );

  const networkTotal = rows.reduce((s, r) => s + r.projectedUnits, 0);

  return (
    <motion.section
      aria-label="Regional multi-year demand flow"
      style={prefersReducedMotion ? undefined : { scale: breatheScale }}
      className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <TrendingUp className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Regional Demand Flow ({horizonYears}-Year Forecast)
            </h2>
            <p className="text-xs font-mono text-slate-600">
              {networkTotal.toLocaleString()} total projected units across {rows.length} regions
            </p>
          </div>
        </div>

        <div
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          role="group"
          aria-label="Demand projection horizon"
        >
          {HORIZONS.map((item) => (
            <motion.button
              key={item.years}
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
              onClick={() => setHorizonYears(item.years)}
              aria-pressed={horizonYears === item.years}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                horizonYears === item.years
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </motion.button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Scroll-Reactive Regional Flow Diagram */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: breatheY }}
          className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-md p-3"
        >
          <svg viewBox="0 0 260 88" className="w-full h-auto" aria-hidden="true">
            <motion.path
              d="M 40 44 Q 128 14, 218 44"
              fill="none"
              stroke="#0F766E"
              strokeWidth="2.2"
              strokeDasharray="5 4"
              style={prefersReducedMotion ? undefined : { pathLength: arcDraw }}
            />
            <motion.path
              d="M 40 44 Q 128 74, 218 44"
              fill="none"
              stroke="#0284C7"
              strokeWidth="2"
              strokeDasharray="4 4"
              style={prefersReducedMotion ? undefined : { pathLength: arcDraw }}
            />
            <motion.circle
              cx={flowPacketX}
              cy="44"
              r="4.5"
              fill="#0F766E"
            />
            <rect x="10" y="28" width="58" height="32" rx="6" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
            <text x="39" y="42" textAnchor="middle" className="fill-slate-900 text-[8.5px] font-semibold">CENTRAL</text>
            <text x="39" y="53" textAnchor="middle" className="fill-teal-800 text-[8px] font-mono">{horizonYears}YR HUB</text>

            <rect x="102" y="10" width="56" height="24" rx="5" fill="#F0F9FF" stroke="#0284C7" strokeWidth="1.2" />
            <text x="130" y="25" textAnchor="middle" className="fill-sky-900 text-[8.5px] font-semibold">NORTH</text>

            <rect x="192" y="28" width="58" height="32" rx="6" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.5" />
            <text x="221" y="42" textAnchor="middle" className="fill-slate-900 text-[8.5px] font-semibold">EAST</text>
            <text x="221" y="53" textAnchor="middle" className="fill-amber-800 text-[8px] font-mono">
              +{rows[0]?.growthPct ?? 0}%
            </text>
          </svg>
        </motion.div>

        {/* Region Flow Bars (locked strictly at real % share floor via ScrollFillBar) */}
        <div className="lg:col-span-7 space-y-3">
          {rows.map((row) => (
            <div key={row.region} className="space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <div className="font-semibold text-slate-900">
                  {row.region} Region{' '}
                  <span className="font-normal text-slate-600">
                    ({row.facilityCount} {row.facilityCount === 1 ? 'clinic' : 'clinics'})
                  </span>
                </div>
                <div className="font-mono tabular-nums text-slate-800 shrink-0">
                  {row.projectedUnits.toLocaleString()} u · {Math.round(row.shareRatio * 100)}%
                </div>
              </div>
              <ScrollFillBar
                baseRatio={row.shareRatio}
                barClassName={BAR_COLORS[row.region] ?? 'bg-teal-700'}
                scrollPulse={barBoost}
                prefersReducedMotion={prefersReducedMotion}
                heightClassName="h-2"
              />
            </div>
          ))}
        </div>
      </div>
    </motion.section>
  );
};
