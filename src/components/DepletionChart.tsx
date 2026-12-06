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
      <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
        <span>21-Day Projected Stock Trajectory ({unit})</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: strokeColor }} />
            Current Stock
          </span>
          {postTransferAddedUnits > 0 && (
            <span className="inline-flex items-center gap-1.5 text-teal-700 font-medium">
              <span className="w-3 h-0.5 inline-block bg-teal-600 border-t border-dashed border-teal-600" />
              With Transfer (+{postTransferAddedUnits})
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 inline-block border-t border-dashed border-slate-400" />
            14d Safety Min
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto bg-slate-50 border border-slate-200 rounded-md"
        role="img"
        aria-label="21-day projected inventory depletion chart"
      >
        {/* Horizontal Grid Lines */}
        {yTicks.map((tick) => {
          const y = yScale(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* X Axis Ticks */}
        {xTicks.map((day) => {
          const x = xScale(day);
          return (
            <g key={day}>
              <line
                x1={x}
                y1={padTop}
                x2={x}
                y2={height - padBottom}
                stroke="#F1F5F9"
                strokeWidth="1"
              />
              <text
                x={x}
                y={height - 12}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {day === 0 ? 'Today' : `Day ${day}`}
              </text>
            </g>
          );
        })}

        {/* Safety Threshold Dashed Line */}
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

        {/* Post-Transfer Projection Line */}
        {postTransferAddedUnits > 0 && (
          <polyline
            fill="none"
            stroke="#0D9488"
            strokeWidth="2"
            strokeDasharray="5 3"
            points={transferPoints.join(' ')}
          />
        )}

        {/* Current Stock Projection Line */}
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.5"
          points={currentPoints.join(' ')}
        />

        {/* Stockout Marker */}
        {stockoutDayClamped !== null && (
          <g>
            <circle
              cx={xScale(stockoutDayClamped)}
              cy={yScale(0)}
              r="4.5"
              fill="#DC2626"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
            <text
              x={Math.min(xScale(stockoutDayClamped) + 6, width - 85)}
              y={yScale(0) - 8}
              className="fill-red-700 text-[10px] font-mono font-semibold"
            >
              Out Day {stockoutDayClamped.toFixed(1)}
            </text>
          </g>
        )}
      </svg>

      {/* 14-Day Historical Burn Sparkbars */}
      <div className="mt-3 pt-3 border-t border-slate-200">
        <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
          <span>14-Day Historical Daily Consumption</span>
          <span className="font-mono tabular-nums text-slate-700">
            Avg {forecast.dailyBurnRate.toFixed(2)} {unit}/day
            {forecast.trendPct !== 0 && (
              <span className={forecast.trendPct > 0 ? 'text-amber-700 ml-2' : 'text-teal-700 ml-2'}>
                ({forecast.trendPct > 0 ? '+' : ''}{forecast.trendPct}% recent trend)
              </span>
            )}
          </span>
        </div>
        <div className="grid grid-cols-14 gap-1 items-end h-10 bg-slate-50 border border-slate-200 rounded px-2 py-1.5">
          {forecast.dailyHistory.map((val, idx) => {
            const maxH = Math.max(...forecast.dailyHistory, 1);
            const pct = Math.max(15, Math.round((val / maxH) * 100));
            return (
              <div key={idx} className="flex flex-col items-center justify-end h-full" title={`Day -${14 - idx}: ${val} ${unit}`}>
                <div
                  className="w-full bg-slate-400 rounded-xs transition-all"
                  style={{ height: `${pct}%` }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
