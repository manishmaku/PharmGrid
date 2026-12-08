import React from 'react';
import { motion, useTransform } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { useReactiveMotion } from '../../hooks/useReactiveMotion';
import type { SupplyAnalysisSummary } from '../../types/supply';

interface PictorialTabGridProps {
  summary: SupplyAnalysisSummary;
  agentEnabled: boolean;
  onGoToTab: (tab: 'expiry' | 'redistribution' | 'procurement' | 'ai' | 'agent') => void;
}

export const PictorialTabGrid: React.FC<PictorialTabGridProps> = ({
  summary,
  agentEnabled,
  onGoToTab,
}) => {
  const {
    prefersReducedMotion,
    breatheScale,
    breatheY,
    breatheTilt,
    travelProgress,
    barBoost,
  } = useReactiveMotion();

  const vialShiftY = useTransform(travelProgress, [0, 1], [2, -6]);
  const sharePacketX = useTransform(travelProgress, [0, 1], [-16, 20]);
  const shareBarScale = useTransform(barBoost, (b) => Math.min(1, 0.52 + b * 1.6));
  const orderBarScale = useTransform(barBoost, (b) => Math.min(1, 0.5 + b * 1.6));
  const aiRingRotate = useTransform(travelProgress, [0, 1], [0, 180]);
  const agentBarScale = useTransform(barBoost, (b) => Math.min(1, 0.56 + b * 1.5));

  return (
    <section aria-label="Workspace tools">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <motion.button
          type="button"
          onClick={() => onGoToTab('expiry')}
          style={prefersReducedMotion ? undefined : { scale: breatheScale, rotate: breatheTilt }}
          whileHover={prefersReducedMotion ? undefined : { y: -3 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
          className="text-left bg-white border border-slate-200 hover:border-amber-400 rounded-lg p-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          <svg viewBox="0 0 180 72" className="w-full h-auto bg-amber-50/40 border border-slate-100 rounded mb-2.5" aria-hidden="true">
            <line x1="14" y1="56" x2="166" y2="56" stroke="#CBD5E1" strokeWidth="2" />
            <motion.rect x="24" y="22" width="24" height="32" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" style={prefersReducedMotion ? undefined : { y: vialShiftY }} />
            <text x="36" y="42" textAnchor="middle" className="fill-amber-900 text-[8px] font-mono font-bold">21d</text>
            <rect x="58" y="26" width="24" height="28" rx="4" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.5" />
            <text x="70" y="44" textAnchor="middle" className="fill-teal-900 text-[8px] font-mono font-bold">68d</text>
            <rect x="92" y="26" width="24" height="28" rx="4" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.5" />
            <text x="104" y="44" textAnchor="middle" className="fill-slate-700 text-[8px] font-mono font-bold">115d</text>
            <rect x="124" y="28" width="44" height="18" rx="4" fill="#FFFFFF" stroke="#F59E0B" />
            <text x="146" y="40" textAnchor="middle" className="fill-amber-900 text-[7.5px] font-semibold">USE 1ST</text>
          </svg>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">Expiring Stock</span>
            <span className="text-xs font-mono font-semibold text-amber-800">{summary.totalExpiringWasteUnits}u</span>
          </div>
          <div className="mt-1 text-[11px] font-medium text-amber-800 inline-flex items-center gap-1">
            Open <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </div>
        </motion.button>

        <motion.button
          type="button"
          onClick={() => onGoToTab('redistribution')}
          style={prefersReducedMotion ? undefined : { scale: breatheScale, y: breatheY }}
          whileHover={prefersReducedMotion ? undefined : { y: -3 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
          className="text-left bg-white border border-slate-200 hover:border-teal-500 rounded-lg p-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          <svg viewBox="0 0 180 72" className="w-full h-auto bg-teal-50/40 border border-slate-100 rounded mb-2.5" aria-hidden="true">
            <rect x="12" y="16" width="42" height="40" rx="5" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
            <rect x="18" y="34" width="30" height="8" rx="4" fill="#0F766E" />
            <line x1="58" y1="36" x2="122" y2="36" stroke="#99F6E4" strokeWidth="2.5" />
            <motion.rect x="78" y="28" width="20" height="16" rx="4" fill="#0F766E" style={prefersReducedMotion ? undefined : { x: sharePacketX }} />
            <rect x="126" y="16" width="42" height="40" rx="5" fill="#FFFFFF" stroke="#DC2626" strokeWidth="1.5" />
            <rect x="132" y="34" width="30" height="8" rx="4" fill="#FEE2E2" />
            <motion.rect x="132" y="34" width="30" height="8" rx="4" fill="#0F766E" style={prefersReducedMotion ? { scaleX: 0.72, transformOrigin: '132px 38px' } : { scaleX: shareBarScale, transformOrigin: '132px 38px' }} />
          </svg>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">Share Stock</span>
            <span className="text-xs font-mono font-semibold text-teal-800">{summary.activeTransferProposals}</span>
          </div>
          <div className="mt-1 text-[11px] font-medium text-teal-800 inline-flex items-center gap-1">
            Open <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </div>
        </motion.button>

        <motion.button
          type="button"
          onClick={() => onGoToTab('procurement')}
          style={prefersReducedMotion ? undefined : { scale: breatheScale, rotate: breatheTilt }}
          whileHover={prefersReducedMotion ? undefined : { y: -3 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
          className="text-left bg-white border border-slate-200 hover:border-slate-400 rounded-lg p-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          <svg viewBox="0 0 180 72" className="w-full h-auto bg-slate-50 border border-slate-100 rounded mb-2.5" aria-hidden="true">
            <rect x="14" y="18" width="36" height="36" rx="5" fill="#0F172A" />
            <text x="32" y="40" textAnchor="middle" className="fill-white text-[9px] font-mono font-bold">PO</text>
            <rect x="62" y="24" width="104" height="9" rx="4.5" fill="#E2E8F0" />
            <motion.rect x="62" y="24" width="104" height="9" rx="4.5" fill="#0F172A" style={prefersReducedMotion ? { scaleX: 0.65, transformOrigin: '62px 28.5px' } : { scaleX: orderBarScale, transformOrigin: '62px 28.5px' }} />
            <rect x="62" y="42" width="76" height="14" rx="4" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="100" y="52" textAnchor="middle" className="fill-slate-800 text-[7.5px] font-semibold">RESTOCK</text>
          </svg>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">New Orders</span>
            <span className="text-xs font-mono font-semibold text-slate-900">{summary.procurementAlertsCount}</span>
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1">
            Open <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </div>
        </motion.button>

        <motion.button
          type="button"
          onClick={() => onGoToTab('ai')}
          style={prefersReducedMotion ? undefined : { scale: breatheScale, y: breatheY }}
          whileHover={prefersReducedMotion ? undefined : { y: -3 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
          className="text-left bg-white border border-slate-200 hover:border-sky-400 rounded-lg p-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          <svg viewBox="0 0 180 72" className="w-full h-auto bg-sky-50/40 border border-slate-100 rounded mb-2.5" aria-hidden="true">
            <motion.circle cx="90" cy="36" r="24" fill="none" stroke="#0284C7" strokeWidth="1.5" strokeDasharray="8 5" style={prefersReducedMotion ? { transformOrigin: '90px 36px' } : { rotate: aiRingRotate, transformOrigin: '90px 36px' }} />
            <rect x="70" y="21" width="40" height="30" rx="7" fill="#0F172A" />
            <circle cx="83" cy="34" r="3" fill="#38BDF8" />
            <circle cx="97" cy="34" r="3" fill="#38BDF8" />
          </svg>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">AI Advisor</span>
            <span className="text-[11px] font-mono font-semibold text-sky-700">Ready</span>
          </div>
          <div className="mt-1 text-[11px] font-medium text-sky-800 inline-flex items-center gap-1">
            Open <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </div>
        </motion.button>

        <motion.button
          type="button"
          onClick={() => onGoToTab('agent')}
          style={prefersReducedMotion ? undefined : { scale: breatheScale, rotate: breatheTilt }}
          whileHover={prefersReducedMotion ? undefined : { y: -3 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
          className="text-left bg-white border border-slate-200 hover:border-teal-500 rounded-lg p-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          <svg viewBox="0 0 180 72" className="w-full h-auto bg-slate-900 rounded mb-2.5" aria-hidden="true">
            <text x="14" y="20" className="fill-teal-300 text-[8px] font-mono font-bold">AGENT</text>
            <rect x="14" y="28" width="152" height="9" rx="4.5" fill="#1E293B" />
            <motion.rect x="14" y="28" width="152" height="9" rx="4.5" fill="#14B8A6" style={prefersReducedMotion ? { scaleX: 0.72, transformOrigin: '14px 32.5px' } : { scaleX: agentBarScale, transformOrigin: '14px 32.5px' }} />
            <rect x="14" y="45" width="152" height="16" rx="4" fill="#0F766E" />
            <text x="90" y="56" textAnchor="middle" className="fill-white text-[8px] font-semibold">
              {agentEnabled ? 'AUTO MODE ON' : 'AUTO RULES'}
            </text>
          </svg>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">Supply Agent</span>
            <span className="text-[11px] font-mono font-semibold text-teal-800">{agentEnabled ? 'ON' : 'Ready'}</span>
          </div>
          <div className="mt-1 text-[11px] font-medium text-teal-800 inline-flex items-center gap-1">
            Open <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </div>
        </motion.button>
      </div>
    </section>
  );
};
