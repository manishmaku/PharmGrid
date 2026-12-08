import { useEffect } from 'react';
import {
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';

/**
 * Low-sensitivity vertical page-scroll reactive motion hook.
 * - Driven strictly by vertical page scroll (`window.scrollY`).
 * - Flowcharts smoothly advance & retract bidirectionally via `travelProgress`.
 * - Progress bars lock at their real minimum (`>= baseRatio`) via `barBoost` ([0, 0.22]),
 *   growing further while scrolling down and retracting smoothly back down to `baseRatio` on scroll up.
 */
export function useReactiveMotion() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { scrollY, scrollYProgress } = useScroll();

  const rawPhase = useMotionValue(0.32);
  const rawActivity = useMotionValue(0);
  const rawBarBoost = useMotionValue(0);

  const smoothPhase = useSpring(rawPhase, { stiffness: 95, damping: 26, mass: 0.55 });
  const smoothActivity = useSpring(rawActivity, { stiffness: 110, damping: 26, mass: 0.5 });
  const smoothBarBoost = useSpring(rawBarBoost, { stiffness: 120, damping: 24, mass: 0.45 });

  useEffect(() => {
    if (prefersReducedMotion || typeof window === 'undefined') return;

    let restTimer: number | null = null;
    let lastScrollY = window.scrollY;

    const onScroll = () => {
      const currentY = window.scrollY;
      const deltaY = currentY - lastScrollY;
      lastScrollY = currentY;

      if (Math.abs(deltaY) < 0.5) return;

      // Reduced ~65% sensitivity for smooth, composed vertical page scroll motion
      const step = Math.max(-0.16, Math.min(0.16, deltaY / 290));
      rawPhase.set(rawPhase.get() + step);
      rawActivity.set(1);

      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const scrollRatio = Math.min(1, Math.max(0, currentY / maxScroll));

      if (deltaY > 0) {
        // Grow upward beyond base percentage as the user scrolls down
        const nextBoost = Math.min(1, Math.max(rawBarBoost.get(), scrollRatio * 0.85 + 0.35));
        rawBarBoost.set(nextBoost);
      } else {
        // Smoothly retract back down toward base lock floor (0 -> never below baseRatio)
        const nextBoost = currentY <= 4 ? 0 : Math.min(rawBarBoost.get(), scrollRatio * 0.9);
        rawBarBoost.set(Math.max(0, nextBoost));
      }

      if (restTimer !== null) {
        window.clearTimeout(restTimer);
      }
      restTimer = window.setTimeout(() => {
        rawActivity.set(0);
        restTimer = null;
      }, 220);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (restTimer !== null) {
        window.clearTimeout(restTimer);
      }
    };
  }, [prefersReducedMotion, rawPhase, rawActivity, rawBarBoost]);

  const breatheScale = useTransform(smoothActivity, (act) =>
    prefersReducedMotion ? 1 : 1 + Math.min(1, Math.max(0, act)) * 0.014,
  );

  const breatheY = useTransform(
    [smoothPhase, smoothActivity],
    (values: number[]) => {
      if (prefersReducedMotion) return 0;
      const phase = values[0] ?? 0;
      const act = Math.min(1, Math.max(0, values[1] ?? 0));
      return Math.sin(phase * Math.PI * 1.4) * 2.6 * act;
    },
  );

  const breatheTilt = useTransform(
    [smoothPhase, smoothActivity],
    (values: number[]) => {
      if (prefersReducedMotion) return 0;
      const phase = values[0] ?? 0;
      const act = Math.min(1, Math.max(0, values[1] ?? 0));
      return Math.cos(phase * Math.PI * 1.2) * 0.75 * act;
    },
  );

  // Reversible smooth flowchart / SVG route progress (retracts cleanly on upward scroll)
  const travelProgress = useTransform(
    [smoothPhase, scrollYProgress],
    (values: number[]) => {
      if (prefersReducedMotion) return 0.5;
      const phase = values[0] ?? 0;
      const sy = values[1] ?? 0;
      const wave = 0.5 + 0.34 * Math.sin((phase * 0.85 + sy * 1.1) * Math.PI);
      return Math.min(0.94, Math.max(0.14, wave));
    },
  );

  // Strictly non-negative bar extension [0 .. 0.22] so bars never shrink below their real % floor
  const barBoost = useTransform(smoothBarBoost, (b) =>
    prefersReducedMotion ? 0 : Math.min(0.22, Math.max(0, b * 0.22)),
  );

  return {
    prefersReducedMotion,
    scrollY,
    scrollYProgress,
    breatheScale,
    breatheY,
    breatheTilt,
    travelProgress,
    barBoost,
  };
}
