import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import type { SupplyAnalysisSummary } from '../types/supply';

interface RestockSplashProps {
  visible: boolean;
  summary: SupplyAnalysisSummary;
  onFinish: () => void;
}

const SHELF_VIALS = [
  { id: 'v1', x: 46, color: '#0F766E', label: 'EPI', delay: 0.08 },
  { id: 'v2', x: 78, color: '#0F766E', label: 'EPI', delay: 0.18 },
  { id: 'v3', x: 110, color: '#0F766E', label: 'EPI', delay: 0.28 },
  { id: 'v4', x: 164, color: '#0284C7', label: 'INS', delay: 0.36 },
  { id: 'v5', x: 196, color: '#0284C7', label: 'INS', delay: 0.46 },
  { id: 'v6', x: 250, color: '#0D9488', label: 'CEF', delay: 0.56 },
  { id: 'v7', x: 282, color: '#0D9488', label: 'CEF', delay: 0.66 },
];

export const RestockSplash: React.FC<RestockSplashProps> = ({
  visible,
  summary,
  onFinish,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!visible) return;
    if (prefersReducedMotion) {
      setProgress(100);
      const timer = setTimeout(onFinish, 150);
      return () => clearTimeout(timer);
    }

    setProgress(0);
    let frame = 0;
    const start = performance.now();
    const duration = 1750;

    const tick = (now: number) => {
      const pct = Math.min(100, Math.round(((now - start) / duration) * 100));
      setProgress(pct);
      if (pct < 100) {
        frame = requestAnimationFrame(tick);
      } else {
        setTimeout(onFinish, 220);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, prefersReducedMotion, onFinish]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="restock-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-center px-6 py-8"
          role="status"
          aria-label="Restocking clinic pharmacy shelves and loading live medicine intelligence"
        >
          <div className="w-full max-w-lg space-y-6">
            {/* Brand Title */}
            <div className="text-center space-y-1.5">
              <div className="text-xs font-semibold text-teal-800 tracking-wide uppercase">
                Medicine Supply Intelligence
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-display">
                PharmGrid
              </h1>
              <p className="text-sm text-slate-600">
                Checking shelf batches, preventing expiry waste &amp; restocking low clinics...
              </p>
            </div>

            {/* Animated Pharmacy Shelf Restocking Scene (Not a network flowchart) */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
              <svg
                viewBox="0 0 360 190"
                className="w-full h-auto"
                role="img"
                aria-label="Animation of medicine vials and refrigerated pens restocking low pharmacy shelves"
              >
                {/* Pharmacy Cabinet Frame */}
                <rect
                  x="18"
                  y="14"
                  width="324"
                  height="162"
                  rx="10"
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                  strokeWidth="1.5"
                />

                {/* Top Shelf Header */}
                <text x="34" y="34" className="fill-slate-700 text-[10px] font-semibold">
                  PHARMACY SHELF RESTOCKING
                </text>
                <text x="326" y="34" textAnchor="end" className="fill-teal-800 text-[9.5px] font-mono font-semibold">
                  OLDEST-EXPIRY FIRST
                </text>

                {/* Top Shelf Platform */}
                <line x1="32" y1="92" x2="328" y2="92" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />

                {/* Animated Vials & Cold-Chain Packs Dropping/Sliding Onto Shelf */}
                {SHELF_VIALS.map((vial) => (
                  <motion.g
                    key={vial.id}
                    initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -22 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: vial.delay,
                      type: 'spring',
                      stiffness: 260,
                      damping: 18,
                    }}
                  >
                    {/* Bottle / Vial Cap */}
                    <rect x={vial.x + 5} y="48" width="14" height="5" rx="1.5" fill="#475569" />
                    {/* Vial Body */}
                    <rect
                      x={vial.x}
                      y="54"
                      width="24"
                      height="36"
                      rx="4"
                      fill="#F8FAFC"
                      stroke={vial.color}
                      strokeWidth="1.75"
                    />
                    {/* Liquid Level Inside Vial */}
                    <motion.rect
                      x={vial.x + 2}
                      y="66"
                      width="20"
                      height="22"
                      rx="2"
                      fill={vial.color}
                      initial={prefersReducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ delay: vial.delay + 0.15, duration: 0.45 }}
                      style={{ transformOrigin: `${vial.x + 12}px 88px` }}
                    />
                    <text
                      x={vial.x + 12}
                      y="80"
                      textAnchor="middle"
                      className="fill-white text-[7.5px] font-mono font-bold"
                    >
                      {vial.label}
                    </text>
                  </motion.g>
                ))}

                {/* Bottom Shelf: Live Clinic Stock Gauge Bars Refilling */}
                <text x="34" y="114" className="fill-slate-700 text-[9.5px] font-semibold">
                  Facility A (Epinephrine)
                </text>
                <text x="326" y="114" textAnchor="end" className="fill-teal-800 text-[9.5px] font-mono">
                  5u &rarr; Restocked
                </text>
                <rect x="34" y="120" width="292" height="9" rx="4.5" fill="#FEE2E2" />
                <motion.rect
                  x="34"
                  y="120"
                  width="292"
                  height="9"
                  rx="4.5"
                  fill="#0F766E"
                  initial={prefersReducedMotion ? { scaleX: 0.82 } : { scaleX: 0.08 }}
                  animate={{ scaleX: 0.82 }}
                  transition={{ delay: 0.25, duration: 1.1, ease: 'easeOut' }}
                  style={{ transformOrigin: '34px 124.5px' }}
                />

                <text x="34" y="146" className="fill-slate-700 text-[9.5px] font-semibold">
                  Facility B (Insulin 2-8°C)
                </text>
                <text x="326" y="146" textAnchor="end" className="fill-sky-700 text-[9.5px] font-mono">
                  15u &rarr; Cold-Box Replenished
                </text>
                <rect x="34" y="152" width="292" height="9" rx="4.5" fill="#FEF3C7" />
                <motion.rect
                  x="34"
                  y="152"
                  width="292"
                  height="9"
                  rx="4.5"
                  fill="#0284C7"
                  initial={prefersReducedMotion ? { scaleX: 0.76 } : { scaleX: 0.16 }}
                  animate={{ scaleX: 0.76 }}
                  transition={{ delay: 0.4, duration: 1.1, ease: 'easeOut' }}
                  style={{ transformOrigin: '34px 156.5px' }}
                />
              </svg>
            </div>

            {/* Live Stock Snapshot Right on Loading Screen */}
            <div className="grid grid-cols-3 gap-3 bg-white border border-slate-200 rounded-lg p-3.5 text-center">
              <div>
                <div className="text-[11px] text-slate-500">Total Stock</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {summary.totalNetworkUnits.toLocaleString()}u
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Shortage Alerts</div>
                <div className="text-base font-semibold font-mono tabular-nums text-red-700 mt-0.5">
                  {summary.criticalStockoutsCount} clinics
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Expiry At Risk</div>
                <div className="text-base font-semibold font-mono tabular-nums text-amber-800 mt-0.5">
                  {summary.totalExpiringWasteUnits}u
                </div>
              </div>
            </div>

            {/* Progress Bar + Skip Action */}
            <div className="space-y-2.5">
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                <div
                  className="h-full bg-teal-700 transition-transform duration-100 origin-left"
                  style={{ transform: `scaleX(${progress / 100})` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                <span>Syncing 3 clinics &amp; 7 medicines</span>
                <span>{progress}%</span>
              </div>
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={onFinish}
                  className="text-xs font-medium text-teal-800 hover:text-teal-950 underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded px-2 py-1"
                >
                  Skip intro &amp; view stock now
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
