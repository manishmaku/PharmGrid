import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface TrailPill {
  id: number;
  x: number;
  y: number;
  angleDeg: number;
}

const TRAIL_SIZES = [
  { width: 22, height: 9, opacity: 0.42 },
  { width: 18, height: 8, opacity: 0.34 },
  { width: 15, height: 7, opacity: 0.25 },
  { width: 12, height: 6, opacity: 0.17 },
  { width: 9, height: 5, opacity: 0.1 },
];

/**
 * Pill-shaped mouse tail overlay active strictly during pointer motion.
 * Stops rendering / fades cleanly within 240ms when pointer is idle.
 */
export const MouseTrail: React.FC = () => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [pills, setPills] = useState<TrailPill[]>([]);
  const lastPosRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    if (prefersReducedMotion || typeof window === 'undefined') return;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;

      const now = performance.now();
      const prev = lastPosRef.current;
      if (prev) {
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10 && now - prev.time < 28) return;
        const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        seqRef.current += 1;
        const point: TrailPill = {
          id: seqRef.current,
          x: e.clientX,
          y: e.clientY,
          angleDeg: Number.isFinite(angleDeg) ? angleDeg : 0,
        };
        setPills((cur) => [point, ...cur].slice(0, TRAIL_SIZES.length));
      }

      lastPosRef.current = { x: e.clientX, y: e.clientY, time: now };

      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = window.setTimeout(() => {
        setPills([]);
        idleTimerRef.current = null;
      }, 240);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [prefersReducedMotion]);

  if (prefersReducedMotion || pills.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      {pills.map((pill, idx) => {
        const spec = TRAIL_SIZES[idx] ?? TRAIL_SIZES[TRAIL_SIZES.length - 1];
        return (
          <motion.span
            key={pill.id}
            initial={{ opacity: spec.opacity, scale: 1 }}
            animate={{ opacity: 0, scale: 0.72 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            style={{
              left: pill.x - spec.width / 2,
              top: pill.y - spec.height / 2,
              width: spec.width,
              height: spec.height,
              transform: `rotate(${pill.angleDeg}deg)`,
            }}
            className="fixed rounded-full bg-teal-600/80 ring-1 ring-teal-300/60"
          />
        );
      })}
    </div>
  );
};
