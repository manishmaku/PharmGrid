import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Truck, ShoppingBag, BrainCircuit, RefreshCw, X, Check } from 'lucide-react';
import { useReactiveMotion } from '../../hooks/useReactiveMotion';
import type { ProcurementRecommendation, TransferProposal } from '../../types/supply';

export type FloatingActionTab = 'redistribution' | 'procurement' | 'ai' | 'agent';

interface TabFloatingActionProps {
  activeTab: 'overview' | 'expiry' | FloatingActionTab;
  pendingTransfers: TransferProposal[];
  pendingOrders: ProcurementRecommendation[];
  isLoadingBrief: boolean;
  onAuthorizeTransfer: (proposalId: string, finalQty: number) => void;
  onApproveOrder: (poId: string, orderQty: number) => void;
  onGenerateBrief: () => void;
  onRunRulesNow: () => void;
}

const TAB_CONFIG: Record<
  FloatingActionTab,
  {
    topTitle: string;
    buttonLabel: string;
    tooltip: string;
    bgClass: string;
  }
> = {
  redistribution: {
    topTitle: 'Share Stock',
    buttonLabel: 'Open quick clinic transfer dispatch',
    tooltip: 'Approve and send ready medicine transfers between clinics',
    bgClass: 'bg-teal-700 hover:bg-teal-800',
  },
  procurement: {
    topTitle: 'Quick Order',
    buttonLabel: 'Open quick supplier order summary',
    tooltip: 'Review and place urgent medicine orders in one click',
    bgClass: 'bg-slate-900 hover:bg-slate-800',
  },
  ai: {
    topTitle: 'Run AI Brief',
    buttonLabel: 'Generate live AI supply briefing',
    tooltip: 'Generate or refresh an AI plan for low stock and orders',
    bgClass: 'bg-teal-700 hover:bg-teal-800',
  },
  agent: {
    topTitle: 'Check Stock',
    buttonLabel: 'Run automated supply rules now',
    tooltip: 'Run all active automation rules across every clinic now',
    bgClass: 'bg-slate-900 hover:bg-slate-800',
  },
};

export const TabFloatingAction: React.FC<TabFloatingActionProps> = ({
  activeTab,
  pendingTransfers,
  pendingOrders,
  isLoadingBrief,
  onAuthorizeTransfer,
  onApproveOrder,
  onGenerateBrief,
  onRunRulesNow,
}) => {
  const { prefersReducedMotion } = useReactiveMotion();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [flashDone, setFlashDone] = useState<string | null>(null);

  useEffect(() => {
    setDrawerOpen(false);
    setFlashDone(null);
  }, [activeTab]);

  if (activeTab === 'overview' || activeTab === 'expiry') {
    return null;
  }

  const cfg = TAB_CONFIG[activeTab];

  const handlePrimaryTap = () => {
    setFlashDone(null);
    if (activeTab === 'ai') {
      onGenerateBrief();
      return;
    }
    if (activeTab === 'agent') {
      onRunRulesNow();
      setFlashDone('Checked rules');
      return;
    }
    setDrawerOpen((v) => !v);
  };

  const handleSendAllReady = () => {
    pendingTransfers.forEach((t) => onAuthorizeTransfer(t.id, t.recommendedQty));
    setFlashDone(`Sent ${pendingTransfers.length} transfer(s)`);
    setDrawerOpen(false);
  };

  const handlePlacePendingOrders = () => {
    const urgent = pendingOrders.filter((p) => p.urgency === 'expedited');
    const batch = urgent.length > 0 ? urgent : pendingOrders;
    batch.forEach((po) => onApproveOrder(po.id, po.recommendedOrderQty));
    setFlashDone(`Placed ${batch.length} order(s)`);
    setDrawerOpen(false);
  };

  const IconComponent =
    activeTab === 'redistribution'
      ? Truck
      : activeTab === 'procurement'
        ? ShoppingBag
        : activeTab === 'ai'
          ? BrainCircuit
          : RefreshCw;

  return (
    <>
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-center gap-1.5">
        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-semibold tracking-tight shadow-sm pointer-events-none whitespace-nowrap">
          {flashDone ?? cfg.topTitle}
        </span>

        <motion.button
          type="button"
          title={cfg.tooltip}
          aria-label={cfg.buttonLabel}
          disabled={activeTab === 'ai' && isLoadingBrief}
          onClick={handlePrimaryTap}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
          className={`w-14 h-14 rounded-full text-white shadow-lg border-2 border-white flex items-center justify-center cursor-pointer disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-700 ${cfg.bgClass}`}
        >
          <IconComponent
            className={`w-6 h-6 ${activeTab === 'ai' && isLoadingBrief ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </motion.button>
      </div>

      <AnimatePresence>
        {drawerOpen && (activeTab === 'redistribution' || activeTab === 'procurement') && (
          <motion.div
            key="tab-quick-drawer"
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 12, scale: 0.96 }}
            animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-label={cfg.buttonLabel}
            className="fixed bottom-28 right-5 z-40 w-80 bg-white border border-slate-200 rounded-xl shadow-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900">{cfg.topTitle}</div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close quick action panel"
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {activeTab === 'redistribution' && (
              <>
                <p className="text-xs text-slate-700">
                  {pendingTransfers.length === 0
                    ? 'All clinic transfers are already sent or skipped.'
                    : `${pendingTransfers.length} ready clinic-to-clinic medicine transfer(s).`}
                </p>
                {pendingTransfers.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSendAllReady}
                    className="w-full px-3.5 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Send All Ready ({pendingTransfers.length})
                  </button>
                )}
              </>
            )}

            {activeTab === 'procurement' && (
              <>
                <p className="text-xs text-slate-700">
                  {pendingOrders.length === 0
                    ? 'All supplier orders have already been placed.'
                    : `${pendingOrders.length} recommended order(s) waiting ($${pendingOrders.reduce((s, p) => s + p.estimatedCostUsd, 0).toLocaleString()}).`}
                </p>
                {pendingOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={handlePlacePendingOrders}
                    className="w-full px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Place Urgent Orders Now
                  </button>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
