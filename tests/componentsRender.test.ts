import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FACILITIES,
  MEDICINES,
  createInitialBatches,
  createInitialConsumption,
} from '../src/data/seedData.ts';
import {
  computeCellForecasts,
  computeExpiryRisks,
  computeSummary,
  generateProcurementPlan,
  generateTransferProposals,
} from '../src/engine/supplyEngine.ts';
import { buildWeatherColdChainReport } from '../src/engine/weatherDemandEngine.ts';
import { createDefaultAgentRules } from '../src/engine/agentEngine.ts';
import { OverviewView } from '../src/components/OverviewView.tsx';
import { ExpiryView } from '../src/components/ExpiryView.tsx';
import { RedistributionView } from '../src/components/RedistributionView.tsx';
import { ProcurementView } from '../src/components/ProcurementView.tsx';
import { AIDecisionView } from '../src/components/AIDecisionView.tsx';
import { AgentView } from '../src/components/AgentView.tsx';
import { CellInspectorDrawer } from '../src/components/CellInspectorDrawer.tsx';
import { UndoToast } from '../src/components/UndoToast.tsx';
import { ErrorBoundary } from '../src/components/ErrorBoundary.tsx';
import { RestockSplash } from '../src/components/RestockSplash.tsx';
import { MouseTrail } from '../src/components/shared/MouseTrail.tsx';
import { FloatingBarcodeScanner } from '../src/components/shared/FloatingBarcodeScanner.tsx';
import { TabFloatingAction } from '../src/components/shared/TabFloatingAction.tsx';
import { RegionalDemandFlowCard } from '../src/components/overview/RegionalDemandFlowCard.tsx';
import { AgentRuleForm } from '../src/components/agent/AgentRuleForm.tsx';
import { ToolbarDrawers } from '../src/components/overview/ToolbarDrawers.tsx';
import { CloudSyncModal } from '../src/components/shared/CloudSyncModal.tsx';
import { motionValue } from 'motion/react';

test('All primary views and drawers render valid accessible markup without throwing', () => {
  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const expiryRisks = computeExpiryRisks(FACILITIES, MEDICINES, forecasts);
  const transfers = generateTransferProposals(FACILITIES, MEDICINES, forecasts);
  const procurement = generateProcurementPlan(FACILITIES, MEDICINES, forecasts, transfers);
  const summary = computeSummary(forecasts, expiryRisks, transfers, procurement);
  const weatherReport = buildWeatherColdChainReport({
    seasonId: 'monsoon',
    facilities: FACILITIES,
    medicines: MEDICINES,
    batches,
    consumption,
    recalledLotNumbers: [],
  });

  const noop = () => {};

  const overviewHtml = renderToStaticMarkup(
    React.createElement(OverviewView, {
      facilities: FACILITIES,
      medicines: MEDICINES,
      forecasts,
      expiryRisks,
      transfers,
      procurement,
      summary,
      auditLog: [],
      agentLogs: [],
      aiBrief: null,
      weatherReport,
      recalledLotNumbers: [],
      simulatedDay: 0,
      agentEnabled: false,
      safetyBufferDays: 14,
      onChangeSafetyBufferDays: noop,
      onSelectSeason: noop,
      onToggleRecallLot: noop,
      onInspectCell: noop,
      onGoToTab: noop,
      onImportInventory: () => ({ ok: true as const, count: 1 }),
      onScanBarcode: () => ({ ok: true as const, summary: 'ok' }),
      onAddMedicine: noop,
      onAddClinic: noop,
    }),
  );
  assert.ok(overviewHtml.includes('Clinic Supply Balance'));
  assert.ok(overviewHtml.includes('AI Weather'));
  assert.ok(overviewHtml.includes('Epinephrine 1mg/mL'));

  const expiryHtml = renderToStaticMarkup(
    React.createElement(ExpiryView, {
      expiryRisks,
      transfers,
      onGoToRedistribution: noop,
      onInspectCell: noop,
    }),
  );
  assert.ok(expiryHtml.includes('Oldest-First Shelf Rotation'));

  const redHtml = renderToStaticMarkup(
    React.createElement(RedistributionView, {
      facilities: FACILITIES,
      transfers,
      auditLog: [],
      maxDistanceKm: 50,
      onChangeMaxDistanceKm: noop,
      onAuthorizeTransfer: noop,
      onDeclineTransfer: noop,
    }),
  );
  assert.ok(redHtml.includes('Clinic Transfer Map'));

  const procHtml = renderToStaticMarkup(
    React.createElement(ProcurementView, {
      procurement,
      supplierSplits: {},
      onChangeSupplierSplit: noop,
      onApproveOrder: noop,
    }),
  );
  assert.ok(procHtml.includes('60 / 40 Split'));

  const aiHtml = renderToStaticMarkup(
    React.createElement(AIDecisionView, {
      brief: null,
      isLoadingBrief: false,
      briefError: null,
      scenarioLabel: 'Normal Day',
      onGenerateBrief: noop,
      onAskQuestion: async () => 'ok',
    }),
  );
  assert.ok(aiHtml.includes('AI Supply Advisor'));

  const aiLoadingHtml = renderToStaticMarkup(
    React.createElement(AIDecisionView, {
      brief: null,
      isLoadingBrief: true,
      briefError: null,
      scenarioLabel: 'Normal Day',
      onGenerateBrief: noop,
      onAskQuestion: async () => 'ok',
    }),
  );
  assert.ok(aiLoadingHtml.includes('Analyzing'));

  const aiPopulatedHtml = renderToStaticMarkup(
    React.createElement(AIDecisionView, {
      brief: {
        generatedAt: '2026-12-08T05:00:00Z',
        headline: 'Epinephrine low at Facility A',
        executiveSummary: 'Transfer from Facility B avoids shortage.',
        rootCauseAnalysis: [
          {
            medicineName: 'Epinephrine 1mg/mL',
            affectedFacilities: ['Facility A'],
            whyShortageOccurs: 'Usage exceeded shelf stock.',
            recommendedAction: 'Move 30 vials from Facility B.',
            riskReductionImpact: 'Extends cover by 18 days.',
            priority: 'Critical',
          },
        ],
        redistributionGuidance: 'Prioritize oldest-expiry transfers.',
        procurementGuidance: 'Order Insulin Glargine now.',
        confidenceNotes: 'Based on 14-day averages.',
      },
      isLoadingBrief: false,
      briefError: 'Temporary network hiccup',
      scenarioLabel: 'Normal Day',
      onGenerateBrief: noop,
      onAskQuestion: async () => 'ok',
    }),
  );
  assert.ok(aiPopulatedHtml.includes('Epinephrine low at Facility A'));
  assert.ok(aiPopulatedHtml.includes('Retry'));

  const agentHtml = renderToStaticMarkup(
    React.createElement(AgentView, {
      agentEnabled: true,
      simulatedDay: 1,
      rules: createDefaultAgentRules(),
      logs: [
        {
          id: 'L1',
          simulatedDay: 1,
          timestamp: '05:00',
          source: 'autopilot',
          actionSummary: 'Moved 20u Epinephrine',
          reason: 'Safety threshold reached',
        },
      ],
      medicines: MEDICINES,
      isRunningCommand: false,
      commandError: 'Check retry',
      lastCommandNote: 'Rule applied cleanly',
      onToggleAgentMode: noop,
      onAdvanceDays: noop,
      onRunRulesNow: noop,
      onSendCommand: async () => {},
      onToggleRule: noop,
      onAddRule: noop,
      onDeleteRule: noop,
    }),
  );
  assert.ok(agentHtml.includes('Automated Supply Agent'));
  assert.ok(agentHtml.includes('Moved 20u Epinephrine'));
  assert.ok(agentHtml.includes('Check retry'));

  const ruleFormHtml = renderToStaticMarkup(
    React.createElement(AgentRuleForm, {
      medicines: MEDICINES,
      onAddRule: noop,
      onCancel: noop,
    }),
  );
  assert.ok(ruleFormHtml.includes('Share then order'));

  const travel = motionValue(0.5);
  for (const drawerType of ['qr', 'compare', 'medicine', 'clinic'] as const) {
    const drawerMarkup = renderToStaticMarkup(
      React.createElement(ToolbarDrawers, {
        activeDrawer: drawerType,
        prefersReducedMotion: true,
        travelProgress: travel,
        scenarioComparison: [
          {
            id: 'live',
            label: 'Current Live',
            criticalCount: 1,
            wasteUnits: 20,
            transferCount: 2,
            poCount: 1,
            avgCoverDays: 14,
          },
        ],
        onCloseDrawer: noop,
        onChangeFilter: noop,
        onScanBarcode: () => ({ ok: true as const, summary: 'ok' }),
        onStatusUpdate: noop,
        onAddMedicine: noop,
        onAddClinic: noop,
      }),
    );
    assert.ok(drawerMarkup.length > 20);
  }

  const drawerHtml = renderToStaticMarkup(
    React.createElement(CellInspectorDrawer, {
      facility: FACILITIES[0],
      medicine: MEDICINES[0],
      forecast: forecasts[0],
      matchingTransfers: transfers,
      onClose: noop,
      onUpdateBatchQuantity: noop,
      onUpdateDailyBurn: noop,
      onNavigateToRedistribution: noop,
    }),
  );
  assert.ok(drawerHtml.includes('role="dialog"'));
  assert.ok(drawerHtml.includes('Epinephrine 1mg/mL'));

  const toastHtml = renderToStaticMarkup(
    React.createElement(UndoToast, {
      snapshot: { id: 'U1', label: 'Moved 10u', batches, resolvedTransfers: {}, orderedPOs: {}, auditLog: [] },
      onUndo: noop,
      onDismiss: noop,
    }),
  );
  assert.ok(toastHtml.includes('Undo'));

  const splashHtml = renderToStaticMarkup(
    React.createElement(RestockSplash, { visible: true, summary, onFinish: noop }),
  );
  assert.ok(splashHtml.includes('PharmGrid'));

  const boundaryHtml = renderToStaticMarkup(
    React.createElement(ErrorBoundary, { children: React.createElement('span', null, 'healthy') }),
  );
  assert.ok(boundaryHtml.includes('healthy'));
  const derivedErr = ErrorBoundary.getDerivedStateFromError(new Error('Boom'));
  assert.equal(derivedErr.hasError, true);

  assert.ok(overviewHtml.includes('Regional Demand Flow'));
  assert.ok(overviewHtml.includes('1 Yr'));
  assert.ok(overviewHtml.includes('5 Yr'));

  const regionalHtml = renderToStaticMarkup(
    React.createElement(RegionalDemandFlowCard, {
      facilities: FACILITIES,
      forecasts,
      seasonId: 'monsoon',
    }),
  );
  assert.ok(regionalHtml.includes('Central Region'));

  const trailHtml = renderToStaticMarkup(React.createElement(MouseTrail));
  assert.equal(trailHtml, '');

  const scannerShown = renderToStaticMarkup(
    React.createElement(FloatingBarcodeScanner, {
      visible: true,
      onScanBarcode: () => ({ ok: true as const, summary: 'ok' }),
    }),
  );
  assert.ok(scannerShown.includes('Open barcode scanner'));
  assert.ok(scannerShown.includes('Scan Stock'));
  assert.ok(scannerShown.includes('rounded-full'));

  const scannerHidden = renderToStaticMarkup(
    React.createElement(FloatingBarcodeScanner, {
      visible: false,
      onScanBarcode: () => ({ ok: true as const, summary: 'ok' }),
    }),
  );
  assert.equal(scannerHidden, '');

  const expectedTitles = [
    ['redistribution', 'Share Stock'],
    ['procurement', 'Quick Order'],
    ['ai', 'Run AI Brief'],
    ['agent', 'Check Stock'],
  ] as const;

  for (const [tab, expectedTitle] of expectedTitles) {
    const html = renderToStaticMarkup(
      React.createElement(TabFloatingAction, {
        activeTab: tab,
        pendingTransfers: transfers,
        pendingOrders: procurement,
        isLoadingBrief: false,
        onAuthorizeTransfer: noop,
        onApproveOrder: noop,
        onGenerateBrief: noop,
        onRunRulesNow: noop,
      }),
    );
    assert.ok(html.includes(expectedTitle));
    assert.ok(html.includes('rounded-full'));
  }

  const overviewFabHidden = renderToStaticMarkup(
    React.createElement(TabFloatingAction, {
      activeTab: 'overview',
      pendingTransfers: transfers,
      pendingOrders: procurement,
      isLoadingBrief: false,
      onAuthorizeTransfer: noop,
      onApproveOrder: noop,
      onGenerateBrief: noop,
      onRunRulesNow: noop,
    }),
  );
  assert.equal(overviewFabHidden, '');

  const signedOutCloudHtml = renderToStaticMarkup(
    React.createElement(CloudSyncModal, {
      isConfigured: true,
      authReady: true,
      user: null,
      workspaceMeta: null,
      memberCount: 1,
      myRole: 'pharmacist',
      cloudBusy: false,
      cloudError: null,
      onSignIn: async () => {},
      onSignOut: async () => {},
      onCreateSharedGrid: async () => {},
      onJoinSharedGrid: async () => {},
      onLeaveGrid: noop,
    }),
  );
  assert.ok(signedOutCloudHtml.includes('Staff Sign In'));

  const syncedCloudHtml = renderToStaticMarkup(
    React.createElement(CloudSyncModal, {
      isConfigured: true,
      authReady: true,
      user: { uid: 'U1', displayName: 'Dr. Shah', email: 'shah@clinic.org' } as never,
      workspaceMeta: {
        id: 'WS-1',
        name: 'Metro Hospitals',
        ownerId: 'U1',
        joinCode: 'PG-ABC123',
        seasonId: 'monsoon',
        simulatedDay: 0,
        globalSafetyBufferDays: 14,
        agentEnabled: false,
      },
      memberCount: 3,
      myRole: 'director',
      cloudBusy: false,
      cloudError: null,
      onSignIn: async () => {},
      onSignOut: async () => {},
      onCreateSharedGrid: async () => {},
      onJoinSharedGrid: async () => {},
      onLeaveGrid: noop,
    }),
  );
  assert.ok(syncedCloudHtml.includes('Live Sync (3)'));

  const boundaryFallback = new ErrorBoundary({ children: null });
  boundaryFallback.state = ErrorBoundary.getDerivedStateFromError(new Error('Boom'));
  const fallbackHtml = renderToStaticMarkup(boundaryFallback.render() as React.ReactElement);
  assert.ok(fallbackHtml.includes('Something went wrong'));
  assert.ok(fallbackHtml.includes('Reload View'));
  assert.ok(fallbackHtml.includes('Boom'));

  const unconfiguredCloudHtml = renderToStaticMarkup(
    React.createElement(CloudSyncModal, {
      isConfigured: false,
      authReady: true,
      user: null,
      workspaceMeta: null,
      memberCount: 1,
      myRole: 'pharmacist',
      cloudBusy: false,
      cloudError: null,
      onSignIn: async () => {},
      onSignOut: async () => {},
      onCreateSharedGrid: async () => {},
      onJoinSharedGrid: async () => {},
      onLeaveGrid: noop,
    }),
  );
  assert.equal(unconfiguredCloudHtml, '');

  // Accessibility assertions across rendered views and modals
  assert.ok(overviewHtml.includes('<table'));
  assert.ok(overviewHtml.includes('aria-label='));
  assert.ok(drawerHtml.includes('aria-modal="true"'));
  assert.ok(aiPopulatedHtml.includes('role="alert"') || agentHtml.includes('role="alert"'));
  assert.ok(signedOutCloudHtml.includes('aria-haspopup="dialog"'));
});



