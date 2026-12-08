import React from 'react';
import { motion, useTransform } from 'motion/react';
import { CloudRain, ThermometerSnowflake, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useReactiveMotion } from '../../hooks/useReactiveMotion';
import type { SeasonCondition, WeatherColdChainReport } from '../../types/supply';

interface SeasonalWeatherCardProps {
  report: WeatherColdChainReport;
  recalledLotNumbers: string[];
  onSelectSeason: (seasonId: SeasonCondition, applyDemand: boolean) => void;
  onToggleRecallLot: (lotNumber: string) => void;
}

const SEASONS: Array<{ id: SeasonCondition; label: string }> = [
  { id: 'monsoon', label: 'Monsoon' },
  { id: 'winter-flu', label: 'Winter Flu' },
  { id: 'heatwave', label: 'Heatwave' },
  { id: 'pollen-peak', label: 'Pollen' },
];

export const SeasonalWeatherCard: React.FC<SeasonalWeatherCardProps> = ({
  report,
  recalledLotNumbers,
  onSelectSeason,
  onToggleRecallLot,
}) => {
  const { prefersReducedMotion, breatheScale, breatheY, travelProgress, barBoost } = useReactiveMotion();
  const gaugeFill = useTransform(barBoost, (b) => Math.min(1, Math.max(0.55, 0.55 + Math.max(0, b) * 1.4)));
  const curveDraw = useTransform(travelProgress, [0, 1], [0.25, 1]);

  return (
    <motion.section
      aria-label="Seasonal weather and cold-chain report"
      style={prefersReducedMotion ? undefined : { scale: breatheScale }}
      className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CloudRain className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              AI Weather &amp; Fridge Stock Forecast
            </h2>
            <p className="text-xs text-slate-600">{report.headline}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Season selector">
            {SEASONS.map((s) => (
              <motion.button
                key={s.id}
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                onClick={() => onSelectSeason(s.id, false)}
                aria-pressed={report.seasonId === s.id}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                  report.seasonId === s.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s.label}
              </motion.button>
            ))}
          </div>

          <motion.button
            type="button"
            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            onClick={() => onSelectSeason(report.seasonId, true)}
            className="px-3 py-1.5 bg-sky-700 text-white text-xs font-medium rounded-md hover:bg-sky-800 transition-colors cursor-pointer"
          >
            Apply Weather Shift
          </motion.button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Scroll-Reactive Weather & Disease Demand Pictorial */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: breatheY }}
          className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-md p-3 flex flex-col justify-between"
        >
          <svg viewBox="0 0 240 84" className="w-full h-auto" aria-hidden="true">
            <text x="10" y="16" className="fill-slate-700 text-[9px] font-mono font-semibold">
              {report.ambientTempC}°C · {report.humidityPct}% RH
            </text>
            <text x="230" y="16" textAnchor="end" className="fill-sky-700 text-[9px] font-mono font-semibold">
              {report.seasonLabel.split(' ')[0].toUpperCase()}
            </text>
            <motion.path
              d="M 10 62 Q 65 24, 120 44 T 230 28"
              fill="none"
              stroke="#0284C7"
              strokeWidth="2.5"
              strokeLinecap="round"
              style={prefersReducedMotion ? undefined : { pathLength: curveDraw }}
            />
            <rect x="10" y="70" width="220" height="6" rx="3" fill="#E0F2FE" />
            <motion.rect
              x="10"
              y="70"
              width="220"
              height="6"
              rx="3"
              fill="#0284C7"
              style={
                prefersReducedMotion
                  ? { scaleX: 0.72, transformOrigin: '10px 73px' }
                  : { scaleX: gaugeFill, transformOrigin: '10px 73px' }
              }
            />
          </svg>
        </motion.div>

        {/* Medicine Demand Shifts Due to Seasonal Illness */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {report.demandShifts.slice(0, 4).map((shift) => (
            <div
              key={shift.medicineId}
              className="border border-slate-200 bg-slate-50/70 rounded-md px-3 py-2 flex flex-col justify-between"
            >
              <div className="text-xs font-semibold text-slate-900 truncate">
                {shift.medicineName}
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px]">
                <span className="text-slate-600 truncate">{shift.diseaseDriver}</span>
                <span className="font-mono font-semibold text-sky-800 ml-2 shrink-0">
                  +{shift.demandChangePct}%
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Real-Time Cold-Chain Batch Lot Recall Monitor */}
        <div className="lg:col-span-3 border border-slate-200 bg-slate-50 rounded-md p-3 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
            <span className="inline-flex items-center gap-1.5">
              <ThermometerSnowflake className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
              Fridge Batches
            </span>
            <span className="font-mono text-[11px] text-amber-800">
              {recalledLotNumbers.length} recalled
            </span>
          </div>

          {report.coldChainAlerts.length === 0 ? (
            <div className="text-[11px] text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> 2–8°C Fridge OK
            </div>
          ) : (
            <div className="space-y-1.5">
              {report.coldChainAlerts.slice(0, 2).map((alert) => (
                <div key={alert.batchId} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-slate-800 truncate">
                    {alert.lotNumber} · {alert.tempExcursionC}°C
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleRecallLot(alert.lotNumber)}
                    className={`px-2 py-0.5 rounded font-medium cursor-pointer shrink-0 inline-flex items-center gap-1 ${
                      alert.recalled
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'bg-red-100 text-red-800 hover:bg-red-200'
                    }`}
                  >
                    <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                    {alert.recalled ? 'Restore' : 'Recall'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
};
