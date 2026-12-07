import React, { useMemo, useRef, useState } from 'react';
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from 'motion/react';
import { Search, ArrowRight, AlertTriangle, TrendingUp } from 'lucide-react';
import type {
  AIDecisionBrief,
  CellForecast,
  Facility,
  Medicine,
  ProcurementRecommendation,
  SupplyAnalysisSummary,
  TransferProposal,
} from '../types/supply';

interface OverviewViewProps {
  facilities: Facility[];
  medicines: Medicine[];
  forecasts: CellForecast[];
  transfers: TransferProposal[];
  procurement: ProcurementRecommendation[];
  summary: SupplyAnalysisSummary;
  aiBrief: AIDecisionBrief | null;
  agentEnabled: boolean;
  onInspectCell: (facilityId: string, medicineId: string) => void;
  onGoToTab: (tab: 'expiry' | 'redistribution' | 'procurement' | 'ai' | 'agent') => void;
  onRequestAIAnalysis: () => void;
}

type MatrixFilter = 'all' | 'critical' | 'expiring' | 'surplus';

export const OverviewView: React.FC<OverviewViewProps> = ({
  facilities,
  medicines,
  forecasts,
  transfers,
  procurement,
  summary,
  aiBrief,
  agentEnabled,
  onInspectCell,
  onGoToTab,
  onRequestAIAnalysis,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<MatrixFilter>('all');

  const storyContainerRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: storyContainerRef,
    offset: ['start center', 'end center'],
  });

  // Scroll-driven medicine stock & transfer animations (GPU compositor-friendly)
  const routeDrawProgress = useTransform(scrollYProgress, [0.18, 0.72], [0, 1]);
  const epiPacketX = useTransform(scrollYProgress, [0.22, 0.72], [270, 108]);
  const epiPacketY = useTransform(scrollYProgress, [0.22, 0.72], [182, 74]);
  const insPacketX = useTransform(scrollYProgress, [0.3, 0.78], [432, 270]);
  const insPacketY = useTransform(scrollYProgress, [0.3, 0.78], [74, 182]);
  const packetOpacity = useTransform(scrollYProgress, [0.16, 0.28, 0.78, 0.92], [0, 1, 1, 0.35]);
  const facAStockScale = useTransform(scrollYProgress, [0.24, 0.75], [0.18, 0.85]);
  const facBStockScale = useTransform(scrollYProgress, [0.24, 0.75], [0.92, 0.68]);
  const facCStockScale = useTransform(scrollYProgress, [0.3, 0.78], [0.95, 0.72]);

  const filteredMedicines = useMemo(() => {
    return medicines.filter((med) => {
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !med.name.toLowerCase().includes(q) &&
        !med.code.toLowerCase().includes(q) &&
        !med.genericClass.toLowerCase().includes(q)
      ) {
        return false;
      }

      const medCells = forecasts.filter((f) => f.medicineId === med.id);
      if (filter === 'critical') {
        return medCells.some((c) => c.riskLevel === 'critical' || c.riskLevel === 'warning');
      }
      if (filter === 'expiring') {
        return medCells.some((c) => c.projectedWasteUnits > 0 || (c.earliestExpiryDays ?? 999) <= 35);
      }
      if (filter === 'surplus') {
        return medCells.some((c) => c.riskLevel === 'surplus');
      }
      return true;
    });
  }, [medicines, forecasts, searchQuery, filter]);

  const topTransfer = transfers.find((t) => t.status === 'proposed') ?? transfers[0];
  const topProcurement = procurement.find((p) => p.status === 'recommended') ?? procurement[0];

  const getCellStyle = (riskLevel: CellForecast['riskLevel']) => {
    switch (riskLevel) {
      case 'critical':
        return {
          bg: 'bg-red-50/75 hover:bg-red-50',
          label: 'Urgent',
          labelColor: 'text-red-700',
          metricColor: 'text-red-800',
        };
      case 'warning':
        return {
          bg: 'bg-amber-50/75 hover:bg-amber-50',
          label: 'Low',
          labelColor: 'text-amber-800',
          metricColor: 'text-amber-900',
        };
      case 'surplus':
        return {
          bg: 'bg-teal-50/50 hover:bg-teal-50',
          label: 'Extra Stock',
          labelColor: 'text-teal-800',
          metricColor: 'text-teal-900',
        };
      default:
        return {
          bg: 'bg-white hover:bg-slate-50',
          label: 'Healthy',
          labelColor: 'text-emerald-700',
          metricColor: 'text-slate-900',
        };
    }
  };

  return (
    <div className="space-y-10">
      {/* 1. Minimal Scroll-Animated Problem -> Prediction -> Sharing Stock Showcase */}
      <section
        ref={storyContainerRef}
        aria-label="How medicine supply sharing works"
        className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Minimal 3-Step Story */}
          <div className="lg:col-span-5 space-y-6">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.35 }}
              className="pb-5 border-b border-slate-100"
            >
              <div className="text-xs font-semibold text-red-700">01. The Problem</div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1 text-balance">
                Shortages happen right next to unused stock.
              </h1>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Facility A has only <strong>5 units of Epinephrine</strong> (4 days left), while Facility B holds <strong>100 units</strong>—with 17u nearing expiry.
              </p>
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.35, delay: 0.05 }}
              className="pb-5 border-b border-slate-100"
            >
              <div className="text-xs font-semibold text-teal-800">02. Early Prediction</div>
              <h2 className="text-base font-semibold text-slate-900 mt-1">
                Spots low stock &amp; expiry dates days ahead.
              </h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Tracks 14-day daily usage and oldest-first shelf batches across all 3 clinics so nothing runs out or expires unnoticed.
              </p>
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.35, delay: 0.1 }}
            >
              <div className="text-xs font-semibold text-teal-800">03. Smart Restocking &amp; Sharing</div>
              <h2 className="text-base font-semibold text-slate-900 mt-1">
                Moves extra vials safely &amp; auto-orders when needed.
              </h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Scroll to watch surplus Epinephrine (B &rarr; A) and refrigerated Insulin (C &rarr; B) rebalance clinic stock bars automatically.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <motion.a
                  whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  href="#live-stock-matrix"
                  className="px-3.5 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  Jump to Live Stock Grid <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </motion.a>
                <motion.button
                  type="button"
                  whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  onClick={() => onGoToTab('agent')}
                  className="px-3.5 py-2 border border-slate-300 text-slate-800 text-xs font-medium rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Open Supply Agent
                </motion.button>
              </div>
            </motion.div>
          </div>

          {/* Sticky Scroll-Animated Medicine Stock Visual Stage (Fixed generous box widths, zero overflow) */}
          <div className="lg:col-span-7 lg:sticky lg:top-32">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <div className="flex items-center justify-between text-xs text-slate-600 mb-3">
                <span className="font-semibold text-slate-900">
                  Live Medicine Stock Rebalance (Scroll View)
                </span>
                <span className="font-mono tabular-nums text-teal-800 font-medium">
                  18 km &amp; 26 km Corridors
                </span>
              </div>

              <svg
                viewBox="0 0 540 260"
                className="w-full h-auto bg-white border border-slate-200 rounded-md"
                role="img"
                aria-label="Animated diagram showing Facility B sharing Epinephrine with Facility A and Facility C sharing refrigerated Insulin with Facility B"
              >
                {/* Static dashed guide routes */}
                <line x1="108" y1="74" x2="270" y2="182" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
                <line x1="432" y1="74" x2="270" y2="182" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
                <line x1="108" y1="74" x2="432" y2="74" stroke="#E2E8F0" strokeWidth="1.5" strokeDasharray="4 4" />

                {/* Animated active transfer corridors */}
                <motion.path
                  d="M 270 182 L 108 74"
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="2.5"
                  style={prefersReducedMotion ? undefined : { pathLength: routeDrawProgress }}
                />
                <motion.path
                  d="M 432 74 L 270 182"
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="2.5"
                  style={prefersReducedMotion ? undefined : { pathLength: routeDrawProgress }}
                />

                {/* Animated Medicine Capsules / Cold Boxes in Transit */}
                {!prefersReducedMotion && (
                  <motion.g style={{ opacity: packetOpacity }}>
                    <motion.g style={{ x: epiPacketX, y: epiPacketY }}>
                      <circle cx="0" cy="0" r="9" fill="#0F766E" stroke="#FFFFFF" strokeWidth="2" />
                      <text x="0" y="3" textAnchor="middle" className="fill-white text-[7px] font-mono font-bold">
                        EPI
                      </text>
                    </motion.g>
                    <motion.g style={{ x: insPacketX, y: insPacketY }}>
                      <rect x="-10" y="-8" width="20" height="16" rx="4" fill="#0284C7" stroke="#FFFFFF" strokeWidth="2" />
                      <text x="0" y="3" textAnchor="middle" className="fill-white text-[7px] font-mono font-bold">
                        INS
                      </text>
                    </motion.g>
                  </motion.g>
                )}

                {/* Facility A Box (x: 24..192, width: 168 — plenty of room) */}
                <g>
                  <rect x="24" y="28" width="168" height="90" rx="8" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
                  <text x="38" y="48" className="fill-slate-900 text-[11px] font-semibold">
                    Facility A
                  </text>
                  <text x="178" y="48" textAnchor="end" className="fill-red-700 text-[9.5px] font-mono font-semibold">
                    4.0d &rarr; 21d+
                  </text>
                  <text x="38" y="64" className="fill-slate-600 text-[9.5px]">
                    5u Epinephrine (Low)
                  </text>
                  <text x="38" y="78" className="fill-slate-500 text-[9px]">
                    80u Ceftriaxone · 20u Insulin
                  </text>
                  <rect x="38" y="92" width="140" height="9" rx="4.5" fill="#FEE2E2" />
                  <motion.rect
                    x="38"
                    y="92"
                    width="140"
                    height="9"
                    rx="4.5"
                    fill="#0F766E"
                    style={
                      prefersReducedMotion
                        ? { scaleX: 0.75, transformOrigin: '38px 96.5px' }
                        : { scaleX: facAStockScale, transformOrigin: '38px 96.5px' }
                    }
                  />
                </g>

                {/* Facility C Box (x: 348..516, width: 168 — multi-line clean layout) */}
                <g>
                  <rect x="348" y="28" width="168" height="90" rx="8" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.5" />
                  <text x="362" y="48" className="fill-slate-900 text-[11px] font-semibold">
                    Facility C
                  </text>
                  <text x="502" y="48" textAnchor="end" className="fill-sky-700 text-[9.5px] font-mono font-semibold">
                    Cold 2-8°C
                  </text>
                  <text x="362" y="64" className="fill-slate-700 text-[9.5px]">
                    120u Insulin (Surplus)
                  </text>
                  <text x="362" y="78" className="fill-slate-500 text-[9px]">
                    20u Epinephrine · 15u Ceftriaxone
                  </text>
                  <rect x="362" y="92" width="140" height="9" rx="4.5" fill="#E0F2FE" />
                  <motion.rect
                    x="362"
                    y="92"
                    width="140"
                    height="9"
                    rx="4.5"
                    fill="#0284C7"
                    style={
                      prefersReducedMotion
                        ? { scaleX: 0.72, transformOrigin: '362px 96.5px' }
                        : { scaleX: facCStockScale, transformOrigin: '362px 96.5px' }
                    }
                  />
                </g>

                {/* Facility B Box (x: 180..360, width: 180 — fixed! Two clean stock lines inside box) */}
                <g>
                  <rect x="180" y="148" width="180" height="94" rx="8" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
                  <text x="194" y="168" className="fill-slate-900 text-[11px] font-semibold">
                    Facility B (Main Hub)
                  </text>
                  <text x="194" y="184" className="fill-teal-800 text-[9.5px] font-medium">
                    100u Epinephrine (17u expiring)
                  </text>
                  <text x="194" y="198" className="fill-amber-800 text-[9.5px] font-medium">
                    15u Insulin · 10u Ceftriaxone (Low)
                  </text>
                  <rect x="194" y="212" width="152" height="9" rx="4.5" fill="#CCFBF1" />
                  <motion.rect
                    x="194"
                    y="212"
                    width="152"
                    height="9"
                    rx="4.5"
                    fill="#0F766E"
                    style={
                      prefersReducedMotion
                        ? { scaleX: 0.68, transformOrigin: '194px 216.5px' }
                        : { scaleX: facBStockScale, transformOrigin: '194px 216.5px' }
                    }
                  />
                </g>
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Pictorial Representation of Core Tabs (Scroll-Revealed Interactive Cards) */}
      <section aria-label="Visual guide to workspace tools">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Visual Guide to Your Supply Tools
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Click any card below to jump straight into that tab.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Expiring Stock Pictorial */}
          <motion.button
            type="button"
            onClick={() => onGoToTab('expiry')}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.3 }}
            className="text-left bg-white border border-slate-200 hover:border-amber-400 rounded-lg p-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 flex flex-col justify-between"
          >
            <div>
              <svg viewBox="0 0 220 92" className="w-full h-auto bg-amber-50/40 border border-slate-100 rounded-md mb-3" aria-hidden="true">
                {/* Shelf & Vials with Expiry Countdown */}
                <line x1="18" y1="70" x2="202" y2="70" stroke="#CBD5E1" strokeWidth="2" />
                <motion.rect
                  x="28"
                  y="32"
                  width="24"
                  height="36"
                  rx="4"
                  fill="#FEF3C7"
                  stroke="#D97706"
                  strokeWidth="1.5"
                  animate={prefersReducedMotion ? undefined : { y: [0, -3, 0] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                />
                <text x="40" y="54" textAnchor="middle" className="fill-amber-900 text-[8px] font-mono font-bold">21d</text>
                <rect x="62" y="36" width="24" height="32" rx="4" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.5" />
                <text x="74" y="56" textAnchor="middle" className="fill-teal-900 text-[8px] font-mono font-bold">68d</text>
                <rect x="96" y="36" width="24" height="32" rx="4" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.5" />
                <text x="108" y="56" textAnchor="middle" className="fill-slate-700 text-[8px] font-mono font-bold">115d</text>
                {/* Use-First Arrow */}
                <path d="M 134 48 L 194 48" stroke="#D97706" strokeWidth="1.5" strokeDasharray="3 3" />
                <rect x="136" y="24" width="66" height="20" rx="4" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="1" />
                <text x="169" y="37" textAnchor="middle" className="fill-amber-900 text-[8px] font-semibold">USE FIRST</text>
              </svg>
              <div className="text-sm font-semibold text-slate-900">Expiring Stock</div>
              <p className="text-xs text-slate-600 mt-0.5">
                {summary.totalExpiringWasteUnits} units at risk of expiring before use.
              </p>
            </div>
            <div className="mt-3 text-xs font-medium text-amber-800 inline-flex items-center gap-1">
              Check expiry dates <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </div>
          </motion.button>

          {/* Card 2: Share Between Clinics Pictorial */}
          <motion.button
            type="button"
            onClick={() => onGoToTab('redistribution')}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.3, delay: 0.05 }}
            className="text-left bg-white border border-slate-200 hover:border-teal-500 rounded-lg p-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 flex flex-col justify-between"
          >
            <div>
              <svg viewBox="0 0 220 92" className="w-full h-auto bg-teal-50/40 border border-slate-100 rounded-md mb-3" aria-hidden="true">
                {/* Sender Bar -> Moving Pack -> Receiver Bar */}
                <rect x="16" y="22" width="54" height="48" rx="6" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
                <text x="43" y="38" textAnchor="middle" className="fill-slate-800 text-[8.5px] font-semibold">Surplus</text>
                <rect x="24" y="46" width="38" height="8" rx="4" fill="#0F766E" />

                <line x1="74" y1="46" x2="146" y2="46" stroke="#99F6E4" strokeWidth="2.5" />
                <motion.rect
                  x="96"
                  y="37"
                  width="26"
                  height="18"
                  rx="4"
                  fill="#0F766E"
                  animate={prefersReducedMotion ? undefined : { x: [-16, 18, -16] }}
                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                />

                <rect x="150" y="22" width="54" height="48" rx="6" fill="#FFFFFF" stroke="#DC2626" strokeWidth="1.5" />
                <text x="177" y="38" textAnchor="middle" className="fill-slate-800 text-[8.5px] font-semibold">Low Stock</text>
                <rect x="158" y="46" width="38" height="8" rx="4" fill="#FEE2E2" />
                <motion.rect
                  x="158"
                  y="46"
                  width="38"
                  height="8"
                  rx="4"
                  fill="#0F766E"
                  animate={prefersReducedMotion ? undefined : { scaleX: [0.2, 0.8, 0.2] }}
                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                  style={{ transformOrigin: '158px 50px' }}
                />
              </svg>
              <div className="text-sm font-semibold text-slate-900">Share Between Clinics</div>
              <p className="text-xs text-slate-600 mt-0.5">
                {summary.activeTransferProposals} transfer moves ready for approval.
              </p>
            </div>
            <div className="mt-3 text-xs font-medium text-teal-800 inline-flex items-center gap-1">
              Open transfer queue <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </div>
          </motion.button>

          {/* Card 3: New Orders Pictorial */}
          <motion.button
            type="button"
            onClick={() => onGoToTab('procurement')}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="text-left bg-white border border-slate-200 hover:border-slate-400 rounded-lg p-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 flex flex-col justify-between"
          >
            <div>
              <svg viewBox="0 0 220 92" className="w-full h-auto bg-slate-50 border border-slate-100 rounded-md mb-3" aria-hidden="true">
                {/* Supplier Box & Lead-Time Delivery Bar */}
                <rect x="20" y="20" width="44" height="36" rx="5" fill="#0F172A" />
                <text x="42" y="42" textAnchor="middle" className="fill-white text-[8.5px] font-mono font-bold">PO</text>
                <rect x="76" y="24" width="124" height="10" rx="5" fill="#E2E8F0" />
                <motion.rect
                  x="76"
                  y="24"
                  width="124"
                  height="10"
                  rx="5"
                  fill="#0F172A"
                  animate={prefersReducedMotion ? undefined : { scaleX: [0.3, 0.95, 0.3] }}
                  transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                  style={{ transformOrigin: '76px 29px' }}
                />
                <text x="76" y="50" className="fill-slate-600 text-[8.5px]">Supplier Lead Time (6-12d)</text>
                <rect x="76" y="60" width="90" height="16" rx="4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
                <text x="121" y="71" textAnchor="middle" className="fill-slate-800 text-[8px] font-semibold">30-DAY REFILL</text>
              </svg>
              <div className="text-sm font-semibold text-slate-900">New Orders</div>
              <p className="text-xs text-slate-600 mt-0.5">
                {summary.procurementAlertsCount} medicines need new supplier orders.
              </p>
            </div>
            <div className="mt-3 text-xs font-medium text-slate-800 inline-flex items-center gap-1">
              Review purchase orders <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </div>
          </motion.button>

          {/* Card 4: Automated Supply Agent Pictorial */}
          <motion.button
            type="button"
            onClick={() => onGoToTab('agent')}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.3, delay: 0.15 }}
            className="text-left bg-white border border-slate-200 hover:border-teal-500 rounded-lg p-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 flex flex-col justify-between"
          >
            <div>
              <svg viewBox="0 0 220 92" className="w-full h-auto bg-slate-900 rounded-md mb-3" aria-hidden="true">
                {/* Threshold Monitor & Auto-Order Pill */}
                <text x="16" y="24" className="fill-teal-300 text-[8.5px] font-mono font-bold">AUTOPILOT MONITOR</text>
                <rect x="16" y="34" width="188" height="10" rx="5" fill="#1E293B" />
                <motion.rect
                  x="16"
                  y="34"
                  width="188"
                  height="10"
                  rx="5"
                  fill="#14B8A6"
                  animate={prefersReducedMotion ? undefined : { scaleX: [0.85, 0.28, 0.9] }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                  style={{ transformOrigin: '16px 39px' }}
                />
                <line x1="84" y1="30" x2="84" y2="48" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="2 2" />
                <rect x="16" y="56" width="188" height="22" rx="5" fill="#0F766E" />
                <text x="110" y="70" textAnchor="middle" className="fill-white text-[8.5px] font-semibold">
                  Auto-Share &amp; Auto-Order Active
                </text>
              </svg>
              <div className="text-sm font-semibold text-slate-900">Supply Agent</div>
              <p className="text-xs text-slate-600 mt-0.5">
                {agentEnabled ? 'Autopilot is ON and watching stock.' : 'Set rules or give plain-English commands.'}
              </p>
            </div>
            <div className="mt-3 text-xs font-medium text-teal-800 inline-flex items-center gap-1">
              Open Supply Agent <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </div>
          </motion.button>
        </div>
      </section>

      {/* 3. Live Stock Information at the End of Scrolling / Main Starting Workspace */}
      <div id="live-stock-matrix" className="scroll-mt-32 space-y-6">
        {/* 4-Column Flat KPI Summary Strip with Smooth Stock Bars */}
        <section
          aria-label="Network Supply Summary"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
        >
          <div className="p-5">
            <div className="text-xs font-medium text-slate-600">Running Out Soon (&le;5 days)</div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold font-mono tabular-nums text-red-700">
                {summary.criticalStockoutsCount}
              </span>
              <span className="text-xs text-slate-600 font-mono tabular-nums">
                +{summary.warningStockoutsCount} getting low
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2.5">
              <motion.div
                className="h-full bg-red-600 origin-left"
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                animate={{ scaleX: Math.min(1, Math.max(0.08, summary.criticalStockoutsCount / 6)) }}
                transition={{ duration: 0.6 }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-2">Clinics that will run out of a medicine within 5 days</p>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600">May Expire Unused</div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold font-mono tabular-nums text-amber-800">
                {summary.totalExpiringWasteUnits}{' '}
                <span className="text-xs font-sans font-normal">units</span>
              </span>
              <span className="text-xs text-amber-800 font-mono tabular-nums font-medium">
                ${summary.totalValueAtRiskUsd.toLocaleString()}
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2.5">
              <motion.div
                className="h-full bg-amber-600 origin-left"
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                animate={{ scaleX: Math.min(1, Math.max(0.08, summary.totalExpiringWasteUnits / 100)) }}
                transition={{ duration: 0.6, delay: 0.08 }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-2">Stock that expires before that clinic can use it</p>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600">Ready to Share</div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold font-mono tabular-nums text-teal-800">
                {summary.activeTransferProposals}
              </span>
              <button
                type="button"
                onClick={() => onGoToTab('redistribution')}
                className="text-xs font-medium text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded px-1 py-0.5"
              >
                Review transfers <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2.5">
              <motion.div
                className="h-full bg-teal-700 origin-left"
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                animate={{ scaleX: Math.min(1, Math.max(0.08, summary.activeTransferProposals / 5)) }}
                transition={{ duration: 0.6, delay: 0.16 }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-2">Suggested moves from clinics with extra stock</p>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600">Supplier Orders Needed</div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {summary.procurementAlertsCount}
              </span>
              <button
                type="button"
                onClick={() => onGoToTab('procurement')}
                className="text-xs font-medium text-slate-700 hover:text-slate-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded px-1 py-0.5"
              >
                View orders <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2.5">
              <motion.div
                className="h-full bg-slate-800 origin-left"
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                animate={{ scaleX: Math.min(1, Math.max(0.08, summary.procurementAlertsCount / 5)) }}
                transition={{ duration: 0.6, delay: 0.24 }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-2">Medicines low everywhere that must be bought new</p>
          </div>
        </section>

        {/* Cross-Facility Matrix */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Medicine Stock Across All Clinics ({summary.totalNetworkUnits.toLocaleString()} total units)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Click any clinic box below to see its daily usage chart, check batch expiry dates, or test &ldquo;what-if&rdquo; changes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Filter medicines by status">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'critical', label: 'Low / Urgent' },
                    { id: 'expiring', label: 'Expiring Soon' },
                    { id: 'surplus', label: 'Extra Stock' },
                  ] as const
                ).map((tab) => (
                  <motion.button
                    key={tab.id}
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    onClick={() => setFilter(tab.id)}
                    aria-pressed={filter === tab.id}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                      filter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </motion.button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <label htmlFor="medicine-search" className="sr-only">
                  Search medicines
                </label>
                <input
                  id="medicine-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search medicine..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-48 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th scope="col" className="py-3 px-5 min-w-[230px]">Medicine</th>
                  {facilities.map((fac) => (
                    <th scope="col" key={fac.id} className="py-3 px-4 min-w-[185px]">
                      <div className="text-slate-900 font-semibold">{fac.code}</div>
                      <div className="text-[11px] text-slate-500 font-normal truncate max-w-[180px]">
                        {fac.name}
                      </div>
                    </th>
                  ))}
                  <th scope="col" className="py-3 px-5 min-w-[220px]">Suggested Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredMedicines.length === 0 ? (
                  <tr>
                    <td colSpan={facilities.length + 2} className="py-10 text-center text-sm text-slate-600">
                      No medicines match this filter.{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setFilter('all');
                          setSearchQuery('');
                        }}
                        className="text-teal-800 font-medium underline cursor-pointer"
                      >
                        Show all medicines
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredMedicines.map((med) => {
                    const rowTransfer = transfers.find(
                      (t) => t.medicineId === med.id && t.status !== 'declined',
                    );
                    const rowPO = procurement.find(
                      (p) => p.medicineId === med.id && p.status !== 'ordered',
                    );

                    return (
                      <tr key={med.id}>
                        <th scope="row" className="py-3.5 px-5 align-top bg-white font-normal text-left">
                          <div className="font-semibold text-slate-900">{med.name}</div>
                          <div className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span className="font-medium text-slate-700">{med.code}</span>
                            <span aria-hidden="true">·</span>
                            <span>{med.storage}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{med.leadTimeDays}d delivery</span>
                          </div>
                        </th>

                        {facilities.map((fac) => {
                          const cell = forecasts.find(
                            (f) => f.facilityId === fac.id && f.medicineId === med.id,
                          );
                          if (!cell) return <td key={fac.id} />;
                          const style = getCellStyle(cell.riskLevel);

                          return (
                            <td key={fac.id} className="p-1.5 align-top">
                              <button
                                type="button"
                                onClick={() => onInspectCell(fac.id, med.id)}
                                aria-label={`Inspect ${med.name} at ${fac.code}: ${cell.totalUnits} ${med.unit}, ${cell.daysOfCover} days left, status ${style.label}`}
                                className={`w-full text-left p-3 rounded-md border border-slate-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${style.bg}`}
                              >
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className={`text-base font-semibold font-mono tabular-nums ${style.metricColor}`}>
                                    {cell.totalUnits}{' '}
                                    <span className="text-[11px] font-sans font-normal text-slate-600">
                                      {med.unit}
                                    </span>
                                  </span>
                                  <span className={`text-[11px] font-semibold ${style.labelColor}`}>
                                    {style.label}
                                  </span>
                                </div>

                                <div className="mt-1.5 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
                                  <span>{cell.dailyBurnRate.toFixed(1)}/day used</span>
                                  <span className={cell.daysOfCover <= 5 ? 'text-red-700 font-semibold' : ''}>
                                    {cell.daysOfCover >= 999 ? '∞' : `${cell.daysOfCover.toFixed(1)}d left`}
                                  </span>
                                </div>

                                {cell.projectedWasteUnits > 0 ? (
                                  <div className="mt-1.5 text-[11px] text-amber-800 font-medium">
                                    {cell.projectedWasteUnits}u may expire · {cell.earliestExpiryDays}d
                                  </div>
                                ) : cell.trendPct >= 10 ? (
                                  <div className="mt-1.5 text-[11px] text-slate-600 inline-flex items-center gap-1">
                                    <TrendingUp className="w-3 h-3 text-amber-700" aria-hidden="true" />
                                    +{cell.trendPct}% higher usage
                                  </div>
                                ) : (
                                  <div className="mt-1.5 text-[11px] text-slate-500">
                                    Next expiry {cell.earliestExpiryDays ?? '—'}d
                                  </div>
                                )}
                              </button>
                            </td>
                          );
                        })}

                        <td className="py-3.5 px-5 align-top bg-white">
                          {rowTransfer ? (
                            <div>
                              <div className="text-xs font-semibold text-teal-800">
                                Move {rowTransfer.recommendedQty} {med.unit}
                              </div>
                              <div className="text-xs text-slate-600 mt-0.5">
                                {rowTransfer.fromFacilityCode} &rarr; {rowTransfer.toFacilityCode}
                                {rowTransfer.wastePreventedUnits > 0 && (
                                  <span className="text-amber-800">
                                    {' '}· saves {rowTransfer.wastePreventedUnits}u expiry
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => onGoToTab('redistribution')}
                                className="mt-2 text-xs font-medium text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
                              >
                                {rowTransfer.status === 'proposed' ? 'Approve move' : `Status: ${rowTransfer.status}`}
                                <ArrowRight className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          ) : rowPO ? (
                            <div>
                              <div className="text-xs font-semibold text-red-700 inline-flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                Order {rowPO.recommendedOrderQty} {med.unit}
                              </div>
                              <div className="text-xs text-slate-600 mt-0.5">
                                No spare stock · {rowPO.leadTimeDays}d delivery
                              </div>
                              <button
                                type="button"
                                onClick={() => onGoToTab('procurement')}
                                className="mt-2 text-xs font-medium text-slate-800 hover:text-slate-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
                              >
                                Review order <ArrowRight className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <div className="text-xs text-slate-600">Balanced across clinics</div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom 2-Column Decision Strip */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Top Suggested Stock Move
                </h2>
                {topTransfer && (
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    {topTransfer.distanceKm} km · {topTransfer.estimatedTransitHours}h drive
                  </span>
                )}
              </div>
              {topTransfer ? (
                <div className="mt-3 space-y-2">
                  <div className="text-sm font-medium text-slate-900">
                    Send {topTransfer.recommendedQty} {topTransfer.unit} of {topTransfer.medicineName} ({topTransfer.fromFacilityCode} &rarr; {topTransfer.toFacilityCode})
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{topTransfer.rationale}</p>
                  <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
                    <span>
                      Receiver supply: <strong className="text-red-700">{topTransfer.destDaysCoverBefore}d</strong> &rarr;{' '}
                      <strong className="text-teal-800">{topTransfer.destDaysCoverAfter}d</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Waste avoided: <strong className="text-slate-900">{topTransfer.wastePreventedUnits} {topTransfer.unit}</strong>
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-600 mt-3">
                  All suggested clinic-to-clinic moves have been completed.
                  {topProcurement && ` Next step: order ${topProcurement.medicineName} from supplier.`}
                </p>
              )}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-600">Needs pharmacist approval</span>
              <motion.button
                type="button"
                whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                onClick={() => onGoToTab('redistribution')}
                className="px-3.5 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                Open Transfer Queue
              </motion.button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  AI Plain-Language Briefing
                </h2>
                <span className="text-xs text-slate-600">
                  {aiBrief ? 'Updated from live stock' : 'Ready when you are'}
                </span>
              </div>

              {aiBrief ? (
                <div className="mt-3 space-y-2">
                  <div className="text-sm font-medium text-slate-900">{aiBrief.headline}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{aiBrief.executiveSummary}</p>
                </div>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed mt-3">
                  Click below to have AI explain in plain English why Facility A is running out of Epinephrine in 4 days, which batches at Facility B and C are close to expiring, and which actions fix it fastest.
                </p>
              )}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <motion.button
                type="button"
                whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                onClick={onRequestAIAnalysis}
                className="px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                {aiBrief ? 'Refresh AI Briefing' : 'Explain with AI'}
              </motion.button>
              <button
                type="button"
                onClick={() => onGoToTab('ai')}
                className="text-xs font-medium text-slate-700 hover:text-slate-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded px-1 py-0.5"
              >
                Open AI Advisor <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Connected Clinics Network Reference Strip */}
        <section aria-label="Connected Healthcare Facilities" className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {facilities.map((fac) => (
            <div key={fac.id} className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900">{fac.code} · {fac.name}</div>
                <div className="text-[11px] text-slate-500 truncate">{fac.type} · {fac.region}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-mono tabular-nums font-medium text-slate-800">{fac.beds} beds</div>
                <div className="text-[11px] text-teal-800">{fac.coldChainCapable ? '2-8°C Ready' : 'Ambient'}</div>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
