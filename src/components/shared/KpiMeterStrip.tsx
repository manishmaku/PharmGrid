import React from 'react';
import { motion, useTransform, type MotionValue } from 'motion/react';
import { useReactiveMotion } from '../../hooks/useReactiveMotion';

export interface ScrollFillBarProps {
  baseRatio: number;
  barClassName: string;
  scrollPulse: MotionValue<number>;
  prefersReducedMotion: boolean;
  heightClassName?: string;
}

/**
 * Progress bar locked strictly at its real percentage floor (`baseRatio`):
 * never retracts below `baseRatio`, extends forward when scrolling down, and
 * smoothly retracts back down to `baseRatio` when scrolling upward.
 */
export const ScrollFillBar: React.FC<ScrollFillBarProps> = ({
  baseRatio,
  barClassName,
  scrollPulse,
  prefersReducedMotion,
  heightClassName = 'h-1.5',
}) => {
  const floorRatio = Math.min(1, Math.max(0.08, baseRatio));
  const animatedScale = useTransform(scrollPulse, (boost) => {
    const positiveBoost = Math.max(0, boost);
    return Math.min(1, Math.max(floorRatio, floorRatio + (1 - floorRatio) * positiveBoost * 1.4));
  });

  return (
    <div className={`${heightClassName} bg-slate-100 rounded-full overflow-hidden`}>
      <motion.div
        className={`h-full origin-left ${barClassName}`}
        style={{ scaleX: prefersReducedMotion ? floorRatio : animatedScale }}
      />
    </div>
  );
};

export interface KpiMeterItem {
  label: string;
  value: string;
  subValue?: React.ReactNode;
  valueClassName?: string;
  barClassName: string;
  ratio: number;
}

interface KpiMeterStripProps {
  ariaLabel: string;
  items: KpiMeterItem[];
  columnsClassName?: string;
}

export const KpiMeterStrip: React.FC<KpiMeterStripProps> = ({
  ariaLabel,
  items,
  columnsClassName,
}) => {
  const { prefersReducedMotion, breatheScale, breatheY, barBoost } = useReactiveMotion();
  const cols =
    columnsClassName ??
    (items.length === 4 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3');

  return (
    <motion.section
      aria-label={ariaLabel}
      style={prefersReducedMotion ? undefined : { scale: breatheScale }}
      className={`grid ${cols} bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200`}
    >
      {items.map((item, idx) => (
        <motion.div
          key={item.label}
          style={prefersReducedMotion ? undefined : { y: idx % 2 === 0 ? breatheY : undefined }}
          className="p-4"
        >
          <div className="text-xs font-medium text-slate-600">{item.label}</div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                item.valueClassName ?? 'text-slate-900'
              }`}
            >
              {item.value}
            </span>
            {item.subValue && <div>{item.subValue}</div>}
          </div>
          <div className="mt-2">
            <ScrollFillBar
              baseRatio={item.ratio}
              barClassName={item.barClassName}
              scrollPulse={barBoost}
              prefersReducedMotion={prefersReducedMotion}
            />
          </div>
        </motion.div>
      ))}
    </motion.section>
  );
};
