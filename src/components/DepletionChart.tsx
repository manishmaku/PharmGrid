import React from 'react';
import type { CellForecast } from '../types/supply';

interface DepletionChartProps {
  forecast: CellForecast;
  safetyBufferDays: number;
  unit: string;
  postTransferAddedUnits?: number;
}

export const DepletionChart: React.FC<DepletionChartProps> = ({
  forecast,
  safetyBufferDays,
  unit,
  postTransferAddedUnits = 0,
}) => {
  const width = 520;
  const height = 210;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 32;

  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const projectionDays = 21;
  const startUnits = forecast.totalUnits;
  const afterTransferUnits = startUnits + postTransferAddedUnits;
  const safetyThresholdUnits = forecast.dailyBurnRate * safetyBufferDays;

  const maxStockValue = Math.max(
    startUnits,
    afterTransferUnits,
    safetyThresholdUnits * 1.15,
    forecast.dailyBurnRate * 10,
    10,
  );

  const yScale = (val: number) =>
    padTop + plotHeight - Math.min(1, Math.max(0, val / maxStockValue)) * plotHeight;

  const xScale = (day: number) =>
    padLeft + (day / projectionDays) * plotWidth;

  const currentPoints: string[] = [];
  const transferPoints: string[] = [];

  for (let d = 0; d <= projectionDays; d++) {
    const remaining = Math.max(0, startUnits - forecast.dailyBurnRate * d);
    currentPoints.push(`${xScale(d).toFixed(1)},${yScale(remaining).toFixed(1)}`);

    if (postTransferAddedUnits > 0) {
      const remainingAfter = Math.max(0, afterTransferUnits - forecast.dailyBurnRate * d);
      transferPoints.push(`${xScale(d).toFixed(1)},${yScale(remainingAfter).toFixed(1)}`);
    }
  }

  const stockoutDayClamped =
    forecast.daysOfCover <= projectionDays ? forecast.daysOfCover : null;

  const strokeColor =
    forecast.riskLevel === 'critical'
      ? '#DC2626'
      : forecast.riskLevel === 'warning'
        ? '#D97706'
        : '#0F766E';

  const yTicks = [0, Math.round(maxStockValue * 0.5), Math.round(maxStockValue)];
  const xTicks = [0, 7, 14, 21];

  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
        <span className="font-medium">21-Day Projection ({unit})</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: strokeColor }} />
            Current
          </span>
          {postTransferAddedUnits > 0 && (
            <span className="inline-flex items-center gap-1.5 text-teal-800 font-medium">
              <span className="w-3 h-0.5 inline-block bg-teal-600 border-t border-dashed border-teal-600" />
              +{postTransferAddedUnits}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 inline-block border-t border-dashed border-slate-500" />
            14d Min
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto bg-slate-50 border border-slate-200 rounded-md"
        role="img"
        aria-label="21-day projected stock chart"
      >
        {yTicks.map((tick) => {
          const y = yScale(tick);
          return (
            <g key={tick}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E2E8F0" strokeWidth="1" />
              <text x={padLeft - 6} y={y + 3} textAnchor="end" className="fill-slate-600 text-[10px] font-mono">
                {tick}
              </text>
            </g>
          );
        })}

        {xTicks.map((day) => {
          const x = xScale(day);
          return (
            <g key={day}>
              <line x1={x} y1={padTop} x2={x} y2={height - padBottom} stroke="#F1F5F9" strokeWidth="1" />
              <text x={x} y={height - 12} textAnchor="middle" className="fill-slate-600 text-[10px] font-mono">
                {day === 0 ? 'Today' : `Day ${day}`}
              </text>
            </g>
          );
        })}

        {safetyThresholdUnits <= maxStockValue && (
          <line
            x1={padLeft}
            y1={yScale(safetyThresholdUnits)}
            x2={width - padRight}
            y2={yScale(safetyThresholdUnits)}
            stroke="#94A3B8"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
        )}

        {postTransferAddedUnits > 0 && (
          <polyline fill="none" stroke="#0D9488" strokeWidth="2" strokeDasharray="5 3" points={transferPoints.join(' ')} />
        )}

        <polyline fill="none" stroke={strokeColor} strokeWidth="2.5" points={currentPoints.join(' ')} />

        {stockoutDayClamped !== null && (
          <g>
            <circle cx={xScale(stockoutDayClamped)} cy={yScale(0)} r="4.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.5" />
            <text x={Math.min(xScale(stockoutDayClamped) + 6, width - 85)} y={yScale(0) - 8} className="fill-red-700 text-[10px] font-mono font-semibold">
              Out {stockoutDayClamped.toFixed(1)}d
            </text>
          </g>
        )}
      </svg>

      {/* Accessible 14-Day History Bars */}
      <div className="mt-3 pt-3 border-t border-slate-200">
        <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
          <span className="font-medium">14-Day History</span>
          <span className="font-mono tabular-nums text-slate-800">
            {forecast.dailyBurnRate.toFixed(2)} {unit}/day
          </span>
        </div>
        <div
          role="list"
          aria-label="14-day daily usage history"
          className="grid grid-cols-14 gap-1 items-end h-10 bg-slate-50 border border-slate-200 rounded px-2 py-1.5"
        >
          {forecast.dailyHistory.map((val, idx) => {
            const maxH = Math.max(...forecast.dailyHistory, 1);
            const pct = Math.max(15, Math.round((val / maxH) * 100));
            return (
              <div
                key={idx}
                role="listitem"
                tabIndex={0}
                aria-label={`Day minus ${14 - idx}: ${val} ${unit}`}
                title={`Day -${14 - idx}: ${val} ${unit}`}
                className="flex flex-col items-center justify-end h-full focus:outline-none focus:ring-1 focus:ring-teal-700 rounded-xs"
              >
                <div className="w-full bg-slate-500 rounded-xs transition-all" style={{ height: `${pct}%` }} />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
