import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import type { SupplyAnalysisSummary } from '../types/supply';

interface RestockSplashProps {
  visible: boolean;
  summary: SupplyAnalysisSummary;
  onFinish: () => void;
}

const SHELF_VIALS = [
  { id: 'v1', x: 46, color: '#0F766E', label: 'EPI', delay: 0.05 },
  { id: 'v2', x: 78, color: '#0F766E', label: 'EPI', delay: 0.12 },
  { id: 'v3', x: 110, color: '#0F766E', label: 'EPI', delay: 0.19 },
  { id: 'v4', x: 164, color: '#0284C7', label: 'INS', delay: 0.26 },
  { id: 'v5', x: 196, color: '#0284C7', label: 'INS', delay: 0.33 },
  { id: 'v6', x: 250, color: '#0D9488', label: 'CEF', delay: 0.4 },
  { id: 'v7', x: 282, color: '#0D9488', label: 'CEF', delay: 0.47 },
];

export const RestockSplash: React.FC<RestockSplashProps> = ({
  visible,
  summary,
  onFinish,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [progress, setProgress] = useState(0);
  const finishTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!visible) return;

    const clearPendingFinish = () => {
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
    };

    if (prefersReducedMotion) {
      setProgress(100);
      finishTimerRef.current = window.setTimeout(onFinish, 120);
      return clearPendingFinish;
    }

    setProgress(0);
    let frame = 0;
    const start = performance.now();
    const duration = 1200;

    const tick = (now: number) => {
      const pct = Math.min(100, Math.round(((now - start) / duration) * 100));
      setProgress(pct);
      if (pct < 100) {
        frame = requestAnimationFrame(tick);
      } else {
        finishTimerRef.current = window.setTimeout(onFinish, 160);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      clearPendingFinish();
    };
  }, [visible, prefersReducedMotion, onFinish]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="restock-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-center px-6 py-8"
          role="status"
          aria-label="Restocking pharmacy shelves"
        >
          <div className="w-full max-w-md space-y-5">
            <div className="text-center space-y-1">
              <div className="text-xs font-semibold text-teal-800 tracking-wide uppercase">
                Medicine Supply Intelligence
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-display">
                PharmGrid
              </h1>
            </div>

            {/* Animated Pharmacy Shelf Restocking Visual */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <svg
                viewBox="0 0 360 176"
                className="w-full h-auto"
                role="img"
                aria-label="Medicine vials restocking clinic pharmacy shelves"
              >
                <rect x="16" y="12" width="328" height="152" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                <text x="32" y="32" className="fill-slate-800 text-[10px] font-semibold">
                  SHELF RESTOCKING
                </text>
                <text x="328" y="32" textAnchor="end" className="fill-teal-800 text-[9.5px] font-mono font-semibold">
                  OLDEST FIRST
                </text>

                <line x1="30" y1="86" x2="330" y2="86" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />

                {SHELF_VIALS.map((vial) => (
                  <motion.g
                    key={vial.id}
                    initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: vial.delay,
                      type: 'spring',
                      stiffness: 290,
                      damping: 20,
                    }}
                  >
                    <rect x={vial.x + 5} y="43" width="14" height="5" rx="1.5" fill="#475569" />
                    <rect x={vial.x} y="49" width="24" height="35" rx="4" fill="#F8FAFC" stroke={vial.color} strokeWidth="1.75" />
                    <motion.rect
                      x={vial.x + 2}
                      y="61"
                      width="20"
                      height="21"
                      rx="2"
                      fill={vial.color}
                      initial={prefersReducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ delay: vial.delay + 0.1, duration: 0.35 }}
                      style={{ transformOrigin: `${vial.x + 12}px 82px` }}
                    />
                    <text x={vial.x + 12} y="75" textAnchor="middle" className="fill-white text-[7.5px] font-mono font-bold">
                      {vial.label}
                    </text>
                  </motion.g>
                ))}

                <text x="32" y="108" className="fill-slate-800 text-[9.5px] font-semibold">
                  Epinephrine 1mg/mL
                </text>
                <text x="328" y="108" textAnchor="end" className="fill-teal-800 text-[9.5px] font-mono font-semibold">
                  Restocked
                </text>
                <rect x="32" y="114" width="296" height="8" rx="4" fill="#FEE2E2" />
                <motion.rect
                  x="32"
                  y="114"
                  width="296"
                  height="8"
                  rx="4"
                  fill="#0F766E"
                  initial={prefersReducedMotion ? { scaleX: 0.85 } : { scaleX: 0.1 }}
                  animate={{ scaleX: 0.85 }}
                  transition={{ delay: 0.18, duration: 0.85, ease: 'easeOut' }}
                  style={{ transformOrigin: '32px 118px' }}
                />

                <text x="32" y="138" className="fill-slate-800 text-[9.5px] font-semibold">
                  Insulin Glargine 100U/mL
                </text>
                <text x="328" y="138" textAnchor="end" className="fill-sky-700 text-[9.5px] font-mono font-semibold">
                  Cold-Box Ready
                </text>
                <rect x="32" y="144" width="296" height="8" rx="4" fill="#FEF3C7" />
                <motion.rect
                  x="32"
                  y="144"
                  width="296"
                  height="8"
                  rx="4"
                  fill="#0284C7"
                  initial={prefersReducedMotion ? { scaleX: 0.78 } : { scaleX: 0.16 }}
                  animate={{ scaleX: 0.78 }}
                  transition={{ delay: 0.28, duration: 0.85, ease: 'easeOut' }}
                  style={{ transformOrigin: '32px 148px' }}
                />
              </svg>
            </div>

            {/* Key Stock Headlines */}
            <div className="grid grid-cols-3 gap-3 bg-white border border-slate-200 rounded-lg p-3.5 text-center">
              <div>
                <div className="text-[11px] text-slate-600 font-medium">Total Stock</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {summary.totalNetworkUnits.toLocaleString()}u
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-600 font-medium">Low Alerts</div>
                <div className="text-base font-semibold font-mono tabular-nums text-red-700 mt-0.5">
                  {summary.criticalStockoutsCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-600 font-medium">Expiry Risk</div>
                <div className="text-base font-semibold font-mono tabular-nums text-amber-800 mt-0.5">
                  {summary.totalExpiringWasteUnits}u
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                <div
                  className="h-full bg-teal-700 transition-transform duration-100 origin-left"
                  style={{ transform: `scaleX(${progress / 100})` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
                <span>Syncing 3 clinics</span>
                <button
                  type="button"
                  onClick={onFinish}
                  className="font-sans font-medium text-teal-800 hover:text-teal-950 underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded px-1"
                >
                  Skip ({progress}%)
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
