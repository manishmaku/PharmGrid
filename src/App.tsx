import React, { Suspense, lazy, useRef, useState } from 'react';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  CalendarClock,
  ArrowLeftRight,
  ShoppingBag,
  BrainCircuit,
  Bot,
  RotateCcw,
} from 'lucide-react';
import { SCENARIO_PRESETS } from './engine/supplyEngine';
import { useSupplyState } from './hooks/useSupplyState';
import { useSupplyAgent } from './hooks/useSupplyAgent';
import { OverviewView } from './components/OverviewView';
import { RestockSplash } from './components/RestockSplash';
import { UndoToast } from './components/UndoToast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MouseTrail } from './components/shared/MouseTrail';
import { FloatingBarcodeScanner } from './components/shared/FloatingBarcodeScanner';
import { TabFloatingAction } from './components/shared/TabFloatingAction';
import { CloudSyncModal } from './components/shared/CloudSyncModal';

const ExpiryView = lazy(() =>
  import('./components/ExpiryView').then((m) => ({ default: m.ExpiryView })),
);
const RedistributionView = lazy(() =>
  import('./components/RedistributionView').then((m) => ({ default: m.RedistributionView })),
);
const ProcurementView = lazy(() =>
  import('./components/ProcurementView').then((m) => ({ default: m.ProcurementView })),
);
const AIDecisionView = lazy(() =>
  import('./components/AIDecisionView').then((m) => ({ default: m.AIDecisionView })),
);
const AgentView = lazy(() =>
  import('./components/AgentView').then((m) => ({ default: m.AgentView })),
);
const CellInspectorDrawer = lazy(() =>
  import('./components/CellInspectorDrawer').then((m) => ({ default: m.CellInspectorDrawer })),
);

type NavTab = 'overview' | 'expiry' | 'redistribution' | 'procurement' | 'ai' | 'agent';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Stock Overview', icon: Activity },
  { id: 'expiry', label: 'Expiring Stock', icon: CalendarClock },
  { id: 'redistribution', label: 'Share Between Clinics', icon: ArrowLeftRight },
  { id: 'procurement', label: 'New Orders', icon: ShoppingBag },
  { id: 'ai', label: 'AI Supply Advisor', icon: BrainCircuit },
  { id: 'agent', label: 'Supply Agent', icon: Bot },
];

export default function App() {
  const prefersReducedMotion = useReducedMotion();
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [inspectedCell, setInspectedCell] = useState<{ facilityId: string; medicineId: string } | null>(null);
  const tabRefs = useRef<Record<NavTab, HTMLButtonElement | null>>({
    overview: null,
    expiry: null,
    redistribution: null,
    procurement: null,
    ai: null,
    agent: null,
  });

  const supply = useSupplyState();
  const agent = useSupplyAgent({
    facilities: supply.facilities,
    simulatedDay: supply.simulatedDay,
    setSimulatedDay: supply.setSimulatedDay,
    batches: supply.batches,
    setBatches: supply.setBatches,
    consumption: supply.consumption,
    medicinesState: supply.medicinesState,
    resolvedTransfers: supply.resolvedTransfers,
    setResolvedTransfers: supply.setResolvedTransfers,
    orderedPOs: supply.orderedPOs,
    setOrderedPOs: supply.setOrderedPOs,
    setAuditLog: supply.setAuditLog,
    agentEnabled: supply.agentEnabled,
    setAgentEnabled: supply.setAgentEnabled,
    agentRules: supply.agentRules,
    setAgentRules: supply.setAgentRules,
    setAgentLogs: supply.setAgentLogs,
    setStatusMessage: supply.setStatusMessage,
    buildNetworkSnapshot: supply.buildNetworkSnapshot,
    onCloudSync: {
      pushWorkspacePatch: supply.cloud.pushWorkspacePatch,
      pushBatchChange: supply.cloud.pushBatchChange,
      pushAuditEntry: supply.cloud.pushAuditEntry,
    },
  });

  const switchTab = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % NAV_ITEMS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = NAV_ITEMS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = NAV_ITEMS[nextIdx].id;
      switchTab(targetTab);
      tabRefs.current[targetTab]?.focus();
    }
  };

  const handleRequestAIAnalysis = async () => {
    switchTab('ai');
    await supply.requestAIAnalysis();
  };

  const handleOpenAgentFromHeader = () => {
    switchTab('agent');
    tabRefs.current.agent?.focus();
  };

  const inspectedFacility = inspectedCell
    ? supply.facilities.find((f) => f.id === inspectedCell.facilityId) ?? null
    : null;
  const inspectedMedicine = inspectedCell
    ? supply.medicinesState.find((m) => m.id === inspectedCell.medicineId) ?? null
    : null;
  const inspectedForecast = inspectedCell
    ? supply.forecasts.find(
        (f) => f.facilityId === inspectedCell.facilityId && f.medicineId === inspectedCell.medicineId,
      ) ?? null
    : null;
  const inspectedTransfers = inspectedCell
    ? supply.transfers.filter((t) => t.medicineId === inspectedCell.medicineId)
    : [];

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <RestockSplash
        visible={showSplash}
        summary={supply.summary}
        onFinish={() => setShowSplash(false)}
      />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-teal-700 focus:text-white focus:rounded-md focus:text-xs focus:font-medium"
      >
        Skip to main content
      </a>

      <div className="sr-only" role="status" aria-live="polite">
        {supply.statusMessage}
      </div>

      {/* Sticky Top Header & Keyboard-Accessible Horizontal Tab Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => switchTab('overview')}
              className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
            >
              PharmGrid
            </button>
            <span className="hidden md:inline text-xs font-mono text-slate-600 truncate">
              {supply.summary.totalNetworkUnits.toLocaleString()} units
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Test scenario"
              value={supply.scenarioId}
              onChange={(e) => {
                supply.applyScenarioPreset(e.target.value);
                agent.setLastCommandNote(null);
                agent.setCommandError(null);
              }}
              className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700 cursor-pointer"
            >
              {SCENARIO_PRESETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>

            <motion.button
              type="button"
              title="Reset all clinics back to Normal Day starting stock"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={() => {
                supply.applyScenarioPreset('baseline');
                agent.setLastCommandNote(null);
                agent.setCommandError(null);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-slate-700 text-xs font-medium rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </motion.button>

            <CloudSyncModal
              isConfigured={supply.cloud.isConfigured}
              authReady={supply.cloud.authReady}
              user={supply.cloud.user}
              workspaceMeta={supply.cloud.workspaceMeta}
              memberCount={supply.cloud.memberCount}
              myRole={supply.cloud.myRole}
              cloudBusy={supply.cloud.cloudBusy}
              cloudError={supply.cloud.cloudError}
              onSignIn={supply.cloud.handleSignIn}
              onSignOut={supply.cloud.handleSignOut}
              onCreateSharedGrid={supply.cloud.handleCreateSharedGrid}
              onJoinSharedGrid={supply.cloud.handleJoinSharedGrid}
              onLeaveGrid={supply.cloud.leaveSharedGrid}
            />

            <motion.button
              type="button"
              title="Open automated clinic restock rules and simulation"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={handleOpenAgentFromHeader}
              aria-pressed={activeTab === 'agent'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                activeTab === 'agent' || supply.agentEnabled
                  ? 'bg-teal-50 border-teal-300 text-teal-900'
                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Bot className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
              {supply.agentEnabled ? 'Agent: ON' : 'Agent Mode'}
            </motion.button>

            <motion.button
              type="button"
              title="Open AI Supply Advisor and generate a stock action briefing"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={handleRequestAIAnalysis}
              disabled={supply.isLoadingBrief}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <BrainCircuit className="w-3.5 h-3.5" aria-hidden="true" />
              {supply.isLoadingBrief ? 'Analyzing...' : 'Ask AI'}
            </motion.button>
          </div>
        </div>

        <div className="border-t border-slate-100 bg-white">
          <nav
            className="max-w-[1320px] mx-auto px-4 sm:px-6 flex items-center gap-1 sm:gap-2 overflow-x-auto"
            role="tablist"
            aria-label="Workspace tabs"
          >
            {NAV_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const badgeCount =
                item.id === 'redistribution'
                  ? supply.summary.activeTransferProposals
                  : item.id === 'procurement'
                    ? supply.summary.procurementAlertsCount
                    : null;

              return (
                <motion.button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[item.id] = el;
                  }}
                  id={`tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`panel-${item.id}`}
                  tabIndex={active ? 0 : -1}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                  onClick={() => switchTab(item.id)}
                  className={`relative inline-flex items-center gap-2 px-3 py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                    active
                      ? 'text-teal-900 bg-teal-50/40'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${active ? 'text-teal-700' : 'text-slate-600'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  {badgeCount !== null && badgeCount > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-teal-800 font-semibold">
                      ({badgeCount})
                    </span>
                  )}
                  {item.id === 'agent' && supply.agentEnabled && (
                    <span className="text-[10px] font-semibold text-teal-800">
                      · Auto
                    </span>
                  )}
                  {active && (
                    <motion.div
                      layoutId="active-workspace-tab"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-teal-700"
                    />
                  )}
                </motion.button>
              );
            })}
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        className="flex-1 p-4 sm:p-6 max-w-[1320px] w-full mx-auto"
      >
        <ErrorBoundary>
          {activeTab === 'overview' && (
            <OverviewView
              facilities={supply.facilities}
              medicines={supply.medicinesState}
              forecasts={supply.forecasts}
              expiryRisks={supply.expiryRisks}
              transfers={supply.transfers}
              procurement={supply.procurement}
              summary={supply.summary}
              auditLog={supply.auditLog}
              agentLogs={supply.agentLogs}
              aiBrief={supply.aiBrief}
              weatherReport={supply.weatherReport}
              recalledLotNumbers={supply.recalledLotNumbers}
              simulatedDay={supply.simulatedDay}
              agentEnabled={supply.agentEnabled}
              safetyBufferDays={supply.globalSafetyBufferDays}
              onChangeSafetyBufferDays={supply.setGlobalSafetyBufferDays}
              onSelectSeason={supply.handleSelectSeasonAndApply}
              onToggleRecallLot={supply.handleToggleRecallLot}
              onInspectCell={(facilityId, medicineId) =>
                setInspectedCell({ facilityId, medicineId })
              }
              onGoToTab={(tab) => switchTab(tab)}
              onImportInventory={supply.handleImportInventory}
              onScanBarcode={supply.handleScanBarcode}
              onAddMedicine={supply.handleAddMedicine}
              onAddClinic={supply.handleAddClinic}
            />
          )}

          <Suspense
            fallback={
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-600">
                Loading...
              </div>
            }
          >
            {activeTab === 'expiry' && (
              <ExpiryView
                expiryRisks={supply.expiryRisks}
                transfers={supply.transfers}
                onGoToRedistribution={() => switchTab('redistribution')}
                onInspectCell={(facilityId, medicineId) =>
                  setInspectedCell({ facilityId, medicineId })
                }
              />
            )}

            {activeTab === 'redistribution' && (
              <RedistributionView
                facilities={supply.facilities}
                transfers={supply.transfers}
                auditLog={supply.auditLog}
                maxDistanceKm={supply.maxDistanceKm}
                onChangeMaxDistanceKm={supply.setMaxDistanceKm}
                onAuthorizeTransfer={supply.handleAuthorizeTransfer}
                onDeclineTransfer={supply.handleDeclineTransfer}
              />
            )}

            {activeTab === 'procurement' && (
              <ProcurementView
                procurement={supply.procurement}
                supplierSplits={supply.supplierSplits}
                onChangeSupplierSplit={supply.handleSetSupplierSplit}
                onApproveOrder={supply.handleApproveOrder}
              />
            )}

            {activeTab === 'ai' && (
              <AIDecisionView
                brief={supply.aiBrief}
                isLoadingBrief={supply.isLoadingBrief}
                briefError={supply.briefError}
                scenarioLabel={supply.activeScenario.label}
                onGenerateBrief={handleRequestAIAnalysis}
                onAskQuestion={supply.askQuestion}
              />
            )}

            {activeTab === 'agent' && (
              <AgentView
                agentEnabled={supply.agentEnabled}
                simulatedDay={supply.simulatedDay}
                rules={supply.agentRules}
                logs={supply.agentLogs}
                medicines={supply.medicinesState}
                isRunningCommand={agent.isRunningCommand}
                commandError={agent.commandError}
                lastCommandNote={agent.lastCommandNote}
                onToggleAgentMode={agent.handleToggleAgentMode}
                onAdvanceDays={agent.handleAdvanceDays}
                onRunRulesNow={agent.handleRunRulesNow}
                onSendCommand={agent.handleSendAgentCommand}
                onToggleRule={agent.handleToggleRule}
                onAddRule={agent.handleAddRule}
                onDeleteRule={agent.handleDeleteRule}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>

      <MouseTrail />

      <FloatingBarcodeScanner
        visible={activeTab === 'overview' || activeTab === 'expiry'}
        onScanBarcode={supply.handleScanBarcode}
      />

      <TabFloatingAction
        activeTab={activeTab}
        pendingTransfers={supply.transfers.filter((t) => t.status === 'proposed')}
        pendingOrders={supply.procurement.filter((p) => p.status === 'recommended')}
        isLoadingBrief={supply.isLoadingBrief}
        onAuthorizeTransfer={supply.handleAuthorizeTransfer}
        onApproveOrder={supply.handleApproveOrder}
        onGenerateBrief={handleRequestAIAnalysis}
        onRunRulesNow={agent.handleRunRulesNow}
      />

      <UndoToast
        snapshot={supply.undoSnapshot}
        onUndo={supply.handleUndoLastAction}
        onDismiss={supply.dismissUndoSnapshot}
      />

      {inspectedCell && (
        <Suspense fallback={null}>
          <CellInspectorDrawer
            facility={inspectedFacility}
            medicine={inspectedMedicine}
            forecast={inspectedForecast}
            matchingTransfers={inspectedTransfers}
            onClose={() => setInspectedCell(null)}
            onUpdateBatchQuantity={supply.handleUpdateBatchQuantity}
            onUpdateDailyBurn={supply.handleUpdateDailyBurn}
            onNavigateToRedistribution={() => switchTab('redistribution')}
          />
        </Suspense>
      )}
    </div>
    </MotionConfig>
  );
}
