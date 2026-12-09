import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

// Initialize JSDOM globals BEFORE loading React / react-dom/client so React 19
// sees canUseDOM=true and registers full input/change event delegation.
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:3000/',
});
const win = dom.window;
Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  HTMLInputElement: win.HTMLInputElement,
  HTMLSelectElement: win.HTMLSelectElement,
  Element: win.Element,
  Node: win.Node,
  Event: win.Event,
  InputEvent: win.InputEvent,
  KeyboardEvent: win.KeyboardEvent,
  MouseEvent: win.MouseEvent,
  localStorage: win.localStorage,
});

if (!win.matchMedia) {
  win.matchMedia = () =>
    ({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}
try {
  Object.defineProperty(win.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async () => {} },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: win.navigator,
  });
} catch { /* ignore */ }
if (typeof win.URL.createObjectURL !== 'function') {
  win.URL.createObjectURL = () => 'blob:mock-url';
}
if (typeof win.URL.revokeObjectURL !== 'function') {
  win.URL.revokeObjectURL = () => {};
}
if (typeof globalThis.URL.createObjectURL !== 'function') {
  globalThis.URL.createObjectURL = () => 'blob:mock-url';
}
if (typeof globalThis.URL.revokeObjectURL !== 'function') {
  globalThis.URL.revokeObjectURL = () => {};
}

const ReactMod = await import('react');
const React = ReactMod.default;
const { act, useRef, useState } = ReactMod;
const { createRoot } = await import('react-dom/client');

import type { User } from 'firebase/auth';
import type { UseCloudWorkspaceDeps } from '../src/hooks/useCloudWorkspace.ts';
const { useUndoHistory } = await import('../src/hooks/useUndoHistory.ts');
const { useDebouncedSupplyStorage } = await import('../src/hooks/useDebouncedSupplyStorage.ts');
const { useSupplyAi } = await import('../src/hooks/useSupplyAi.ts');
const { useDialogFocusTrap } = await import('../src/hooks/useDialogFocusTrap.ts');
const { useCloudWorkspace } = await import('../src/hooks/useCloudWorkspace.ts');
const { useSupplyState } = await import('../src/hooks/useSupplyState.ts');
const { useSupplyAgent } = await import('../src/hooks/useSupplyAgent.ts');
const { useReactiveMotion } = await import('../src/hooks/useReactiveMotion.ts');
const { CloudSyncModal } = await import('../src/components/shared/CloudSyncModal.tsx');
const { FloatingBarcodeScanner } = await import('../src/components/shared/FloatingBarcodeScanner.tsx');
const { TabFloatingAction } = await import('../src/components/shared/TabFloatingAction.tsx');
const { MatrixToolbar } = await import('../src/components/overview/MatrixToolbar.tsx');
const { CellInspectorDrawer } = await import('../src/components/CellInspectorDrawer.tsx');
const { UndoToast } = await import('../src/components/UndoToast.tsx');
const { ErrorBoundary } = await import('../src/components/ErrorBoundary.tsx');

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
import { loadSupplyState } from '../src/store/supplyStore.ts';

function resetDomRoot(): HTMLDivElement {
  win.localStorage.clear();
  win.document.body.innerHTML = '<div id="root"></div>';
  return win.document.getElementById('root') as HTMLDivElement;
}

function setNativeInputValue(el: HTMLInputElement, val: string) {
  const tracker = (el as unknown as { _valueTracker?: { setValue: (v: string) => void } })._valueTracker;
  tracker?.setValue('__force_change__');
  const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')?.set;
  setter?.call(el, val);
  el.dispatchEvent(new win.Event('input', { bubbles: true }));
  el.dispatchEvent(new win.Event('change', { bubbles: true }));
}

test('Hooks: useUndoHistory, useDebouncedSupplyStorage, useSupplyAi, useReactiveMotion, and useDialogFocusTrap work interactively', async () => {
  const container = resetDomRoot();
  const root = createRoot(container);

  let latestUndo: ReturnType<typeof useUndoHistory> | null = null;
  let latestAi: ReturnType<typeof useSupplyAi> | null = null;
  let latestMotion: ReturnType<typeof useReactiveMotion> | null = null;
  const statusMessages: string[] = [];

  const origFetch = globalThis.fetch;
  let failAi = false;
  globalThis.fetch = (async (url: string) => {
    if (failAi) {
      return new Response(JSON.stringify({ error: 'Quota exceeded' }), { status: 429 });
    }
    if (String(url).includes('decision-brief')) {
      return new Response(
        JSON.stringify({
          headline: 'Brief ready',
          executiveSummary: 'Stable',
          rootCauseAnalysis: [],
          redistributionGuidance: 'None',
          procurementGuidance: 'None',
          confidenceNotes: 'Good',
        }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ answer: 'Stock is stable.' }), { status: 200 });
  }) as typeof fetch;

  function Harness({ day }: { day: number }) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const initialFocusRef = useRef<HTMLButtonElement | null>(null);

    latestUndo = useUndoHistory();
    latestMotion = useReactiveMotion();
    latestAi = useSupplyAi(
      () => 'Normal Day',
      () => ({ facilities: [], inventoryAndForecasts: [] }),
      (m) => statusMessages.push(m),
    );
    const baseState = loadSupplyState();
    useDebouncedSupplyStorage({ ...baseState, simulatedDay: day }, 20);
    useDialogFocusTrap({
      open,
      dialogRef,
      triggerRef,
      initialFocusRef,
      onClose: () => setOpen(false),
    });

    return React.createElement(
      'div',
      null,
      React.createElement(
        'button',
        { ref: triggerRef, 'data-testid': 'open-trap', onClick: () => setOpen(true) },
        'Open',
      ),
      open &&
        React.createElement(
          'div',
          { ref: dialogRef, role: 'dialog' },
          React.createElement('button', { ref: initialFocusRef, 'data-testid': 'first-btn' }, 'First'),
          React.createElement('button', { 'data-testid': 'last-btn' }, 'Last'),
        ),
    );
  }

  try {
    await act(async () => {
      root.render(React.createElement(Harness, { day: 1 }));
    });
    assert.ok(latestMotion);

    // Trigger scroll down & up listeners safely
    await act(async () => {
      Object.defineProperty(win, 'scrollY', { configurable: true, value: 120 });
      win.dispatchEvent(new win.Event('scroll'));
      Object.defineProperty(win, 'scrollY', { configurable: true, value: 0 });
      win.dispatchEvent(new win.Event('scroll'));
    });

    await act(async () => {
      latestUndo!.queueUndoSnapshot('Test Move', {
        batches: createInitialBatches(),
        resolvedTransfers: {},
        orderedPOs: {},
        auditLog: [],
      });
    });
    assert.equal(latestUndo!.undoSnapshot?.label, 'Test Move');

    await act(async () => {
      latestUndo!.dismissUndoSnapshot();
    });
    assert.equal(latestUndo!.undoSnapshot, null);

    await act(async () => {
      await latestAi!.requestAIAnalysis();
    });
    assert.equal(latestAi!.aiBrief?.headline, 'Brief ready');
    assert.equal(await latestAi!.askQuestion('Status?'), 'Stock is stable.');

    failAi = true;
    await act(async () => {
      await latestAi!.requestAIAnalysis();
    });
    assert.ok(latestAi!.briefError);
    await assert.rejects(() => latestAi!.askQuestion('Fail?'));
    failAi = false;

    await act(async () => {
      latestAi!.resetAiState();
    });
    assert.equal(latestAi!.aiBrief, null);

    await new Promise((r) => setTimeout(r, 40));
    assert.equal(loadSupplyState().simulatedDay, 1);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="open-trap"]')!.click();
    });
    await new Promise((r) => setTimeout(r, 15));
    const first = container.querySelector<HTMLButtonElement>('[data-testid="first-btn"]')!;
    const last = container.querySelector<HTMLButtonElement>('[data-testid="last-btn"]')!;
    assert.equal(document.activeElement, first);

    last.focus();
    await act(async () => {
      win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    assert.equal(document.activeElement, first);

    await act(async () => {
      win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
    });
    assert.equal(document.activeElement, last);

    await act(async () => {
      win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    assert.equal(container.querySelector('[role="dialog"]'), null);
  } finally {
    globalThis.fetch = origFetch;
    await act(async () => {
      root.unmount();
    });
  }
});

test('useCloudWorkspace covers auth lifecycle, create/join workspace, remote updates, pushes, errors, and sign out', async () => {
  const container = resetDomRoot();
  const root = createRoot(container);

  let authCallback: ((u: User | null) => Promise<void> | void) | null = null;
  let signedInCalled = false;
  let signedOutCalled = false;
  let syncedSettings = 0;
  let unsubSubCalled = false;
  let throwOnCreate = false;

  const mockDeps: UseCloudWorkspaceDeps = {
    isConfigured: true,
    loadAuthModule: async () => ({
      onAuthStateChanged: ((_auth: unknown, cb: (u: User | null) => void) => {
        authCallback = cb;
        return () => {};
      }) as never,
    }),
    loadFirebaseAuth: async () =>
      ({
        auth: {} as never,
        getFirebaseInitError: () => null,
        verifyFirestoreConnection: async () => null,
        signInWithGooglePopup: (async () => {
          signedInCalled = true;
          return {} as never;
        }) as never,
        signOutStaff: async () => {
          signedOutCalled = true;
        },
      }) as never,
    loadCloudSync: async () =>
      ({
        upsertPrivateUserProfile: async () => {},
        loadDefaultWorkspaceId: async () => 'WS-DEFAULT',
        createSharedWorkspace: async () => {
          if (throwOnCreate) throw new Error('Permission denied');
          return { workspaceId: 'WS-CREATED', joinCode: 'PG-999999' };
        },
        joinSharedWorkspace: async () => 'WS-JOINED',
        subscribeSharedWorkspace: (_wsId: string, _uid: string, cbs: {
          onWorkspace: (w: unknown) => void;
          onMembersInfo: (n: number, r: 'director' | 'pharmacist') => void;
          onFacilities: (f: unknown[]) => void;
          onMedicines: (m: unknown[]) => void;
          onBatches: (b: unknown[], r: string[]) => void;
          onConsumption: (c: unknown[]) => void;
          onAuditLogs: (a: unknown[]) => void;
        }) => {
          cbs.onWorkspace({
            id: 'WS-DEFAULT',
            name: 'City Grid',
            ownerId: 'U1',
            joinCode: 'PG-111111',
            seasonId: 'heatwave',
            simulatedDay: 3,
            globalSafetyBufferDays: 16,
            agentEnabled: true,
          });
          cbs.onMembersInfo(4, 'director');
          cbs.onFacilities(FACILITIES);
          cbs.onMedicines(MEDICINES);
          cbs.onBatches([], []);
          cbs.onConsumption([]);
          cbs.onAuditLogs([]);
          return () => {
            unsubSubCalled = true;
          };
        },
        syncWorkspaceSettings: async () => { syncedSettings += 1; },
        syncBatchUpsert: async () => {},
        syncBatchQtyOrRecall: async () => {},
        syncDailyConsumption: async () => {},
        syncAuditEntry: async () => {},
        syncFacilityCreate: async () => {},
        syncMedicineCreate: async () => {},
      }) as never,
  };

  let cloudApi: ReturnType<typeof useCloudWorkspace> | null = null;
  let remoteApplied = false;

  function CloudHarness() {
    cloudApi = useCloudWorkspace(
      {
        getSnapshotForSeed: () => ({
          name: 'Test Grid',
          seasonId: 'monsoon',
          simulatedDay: 0,
          globalSafetyBufferDays: 14,
          agentEnabled: false,
          facilities: FACILITIES,
          medicines: MEDICINES,
          batches: createInitialBatches(),
          consumption: createInitialConsumption(),
        }),
        applyRemoteWorkspace: () => { remoteApplied = true; },
        applyRemoteFacilities: () => {},
        applyRemoteMedicines: () => {},
        applyRemoteBatches: () => {},
        applyRemoteConsumption: () => {},
        applyRemoteAuditLogs: () => {},
      },
      mockDeps,
    );
    return React.createElement('div', null, cloudApi.workspaceMeta?.name ?? 'local');
  }

  try {
    await act(async () => {
      root.render(React.createElement(CloudHarness));
    });
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(authCallback);

    await act(async () => {
      await authCallback!({ uid: 'U1', displayName: 'Dr. Shah', email: 's@h.org' } as unknown as User);
    });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(cloudApi!.activeWorkspaceId, 'WS-DEFAULT');
    assert.equal(cloudApi!.memberCount, 4);
    assert.equal(cloudApi!.myRole, 'director');
    assert.equal(remoteApplied, true);

    await act(async () => {
      await cloudApi!.handleSignIn();
      cloudApi!.pushWorkspacePatch({ simulatedDay: 4 });
      cloudApi!.pushBatchChange(createInitialBatches()[0], false);
      cloudApi!.pushBatchQty('B1', { quantity: 10 });
      cloudApi!.pushConsumptionChange('FAC-A', 'MED-X', 5);
      cloudApi!.pushAuditEntry(
        { id: 'A1', timestamp: '10:00', actor: 'Dr', actionType: 'transfer_approved', summary: 'Ok' },
        4,
      );
      cloudApi!.pushFacilityCreate(FACILITIES[0], [], []);
      cloudApi!.pushMedicineCreate(MEDICINES[0], [], []);
      await cloudApi!.handleCreateSharedGrid('Metro Network');
    });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(signedInCalled, true);
    assert.equal(syncedSettings, 1);
    assert.equal(cloudApi!.activeWorkspaceId, 'WS-CREATED');

    throwOnCreate = true;
    await act(async () => {
      await cloudApi!.handleCreateSharedGrid('Fail Network');
    });
    assert.equal(cloudApi!.cloudError, 'Permission denied');
    throwOnCreate = false;

    await act(async () => {
      await cloudApi!.handleJoinSharedGrid('WS-JOINED', 'PG-222222');
    });
    assert.equal(cloudApi!.activeWorkspaceId, 'WS-JOINED');

    await act(async () => {
      cloudApi!.leaveSharedGrid();
    });
    assert.equal(cloudApi!.activeWorkspaceId, null);

    await act(async () => {
      await cloudApi!.handleSignOut();
    });
    assert.equal(signedOutCalled, true);
    assert.equal(unsubSubCalled, true);
  } finally {
    await act(async () => {
      root.unmount();
    });
  }
});

test('useSupplyState + useSupplyAgent execute clinic operations, transfers, decline, import, autopilot, day advance, and AI command', async () => {
  const container = resetDomRoot();
  const root = createRoot(container);

  let supplyApi: ReturnType<typeof useSupplyState> | null = null;
  let agentApi: ReturnType<typeof useSupplyAgent> | null = null;

  const origFetch = globalThis.fetch;
  let failCommand = false;
  globalThis.fetch = (async () => {
    if (failCommand) {
      return new Response(JSON.stringify({ error: 'Command rejected' }), { status: 400 });
    }
    return new Response(
      JSON.stringify({
        explanation: 'Activated Heparin protection.',
        newRules: [
          { label: 'Guard Heparin', medicineId: 'MED-H', triggerDaysLeft: 10, policy: 'transfer_then_order' },
        ],
        immediateActions: [
          { type: 'advance_days', days: 1 },
          { type: 'dispatch_transfer', medicineId: 'ALL' },
          { type: 'place_order', medicineId: 'MED-H' },
        ],
      }),
      { status: 200 },
    );
  }) as typeof fetch;

  function StateHarness() {
    supplyApi = useSupplyState();
    agentApi = useSupplyAgent({
      facilities: supplyApi.facilities,
      simulatedDay: supplyApi.simulatedDay,
      setSimulatedDay: supplyApi.setSimulatedDay,
      batches: supplyApi.batches,
      setBatches: supplyApi.setBatches,
      consumption: supplyApi.consumption,
      medicinesState: supplyApi.medicinesState,
      resolvedTransfers: supplyApi.resolvedTransfers,
      setResolvedTransfers: supplyApi.setResolvedTransfers,
      orderedPOs: supplyApi.orderedPOs,
      setOrderedPOs: supplyApi.setOrderedPOs,
      setAuditLog: supplyApi.setAuditLog,
      agentEnabled: supplyApi.agentEnabled,
      setAgentEnabled: supplyApi.setAgentEnabled,
      agentRules: supplyApi.agentRules,
      setAgentRules: supplyApi.setAgentRules,
      setAgentLogs: supplyApi.setAgentLogs,
      setStatusMessage: supplyApi.setStatusMessage,
      buildNetworkSnapshot: supplyApi.buildNetworkSnapshot,
    });
    return React.createElement('div', null, `day:${supplyApi.simulatedDay}`);
  }

  try {
    await act(async () => {
      root.render(React.createElement(StateHarness));
    });

    await act(async () => {
      supplyApi!.setGlobalSafetyBufferDays(18);
      supplyApi!.handleSelectSeasonAndApply('winter-flu', true);
      supplyApi!.handleToggleRecallLot('INS-1970');
      supplyApi!.handleSetSupplierSplit('PO-1', '60-40');
      const scanOk = supplyApi!.handleScanBarcode('PG|MED-X|FAC-A|EPX-4104|+12');
      assert.equal(scanOk.ok, true);
      const scanBad = supplyApi!.handleScanBarcode('NOT-VALID');
      assert.equal(scanBad.ok, false);
      supplyApi!.handleUpdateBatchQuantity(supplyApi!.batches[0].id, 99);
      supplyApi!.handleUpdateDailyBurn(FACILITIES[0].id, MEDICINES[0].id, 4.5);
      supplyApi!.handleAddMedicine({
        nameWithDosage: 'Zinc 20mg',
        unit: 'tablets',
        storage: '15-25°C Ambient',
        initialStockPerClinic: 50,
        dailyUsePerClinic: 2,
      });
      supplyApi!.handleAddClinic({ label: 'Clinic D', coldChainCapable: true });
    });
    assert.equal(supplyApi!.globalSafetyBufferDays, 18);
    assert.ok(supplyApi!.facilities.length >= 4);
    assert.ok(supplyApi!.medicinesState.some((m) => m.name === 'Zinc 20mg'));

    const proposed = supplyApi!.transfers.find((t) => t.status === 'proposed');
    assert.ok(proposed);
    await act(async () => {
      supplyApi!.handleAuthorizeTransfer(proposed!.id, proposed!.recommendedQty);
    });
    assert.ok(supplyApi!.undoSnapshot);

    await act(async () => {
      supplyApi!.handleUndoLastAction();
    });
    assert.equal(supplyApi!.undoSnapshot, null);

    await act(async () => {
      supplyApi!.handleDeclineTransfer(proposed!.id);
    });
    assert.equal(supplyApi!.resolvedTransfers[proposed!.id]?.status, 'declined');

    const po = supplyApi!.procurement[0];
    if (po) {
      await act(async () => {
        supplyApi!.handleApproveOrder(po.id, po.recommendedOrderQty);
      });
    }

    // Exercise agent sequentially across renders so closures reflect each updated state
    await act(async () => {
      agentApi!.handleAdvanceDays(1); // autopilot off path
    });
    assert.equal(supplyApi!.simulatedDay, 1);

    await act(async () => {
      agentApi!.handleToggleAgentMode(true);
    });
    await act(async () => {
      agentApi!.handleAdvanceDays(2); // autopilot on path -> Day 3
    });
    assert.equal(supplyApi!.simulatedDay, 3);

    await act(async () => {
      agentApi!.handleRunRulesNow();
      agentApi!.handleAddRule({
        label: 'Watch X',
        medicineId: 'MED-X',
        triggerDaysLeft: 9,
        policy: 'auto_order',
        enabled: true,
      });
    });
    const addedRuleId = supplyApi!.agentRules[0]?.id;
    if (addedRuleId) {
      await act(async () => {
        agentApi!.handleToggleRule(addedRuleId);
        agentApi!.handleDeleteRule(addedRuleId);
      });
    }

    await act(async () => {
      await agentApi!.handleSendAgentCommand('Protect Heparin below 10 days');
    });
    assert.equal(supplyApi!.simulatedDay, 4);
    assert.equal(agentApi!.commandError, null);
    assert.ok(agentApi!.lastCommandNote);

    failCommand = true;
    await act(async () => {
      await agentApi!.handleSendAgentCommand('Failing prompt');
    });
    assert.ok(agentApi!.commandError);
    failCommand = false;

    let impRes: { ok: true; count: number } | { ok: false; error: string } = { ok: false, error: 'not-run' };
    await act(async () => {
      impRes = supplyApi!.handleImportInventory(
        JSON.stringify({
          batches: [{ facilityId: 'FAC-A', medicineId: 'MED-X', lotNumber: 'IMP-1', quantity: 40, daysUntilExpiry: 90 }],
        }),
      );
    });
    assert.equal(impRes.ok, true);

    await act(async () => {
      supplyApi!.applyScenarioPreset('baseline');
    });
    assert.equal(supplyApi!.simulatedDay, 0);
  } finally {
    globalThis.fetch = origFetch;
    await act(async () => {
      root.unmount();
    });
  }
});

test('Interactive DOM: CloudSyncModal, FloatingBarcodeScanner, TabFloatingAction, MatrixToolbar, CellInspectorDrawer, UndoToast, and ErrorBoundary', async () => {
  const container = resetDomRoot();
  const root = createRoot(container);

  const batches = createInitialBatches();
  const consumption = createInitialConsumption();
  const forecasts = computeCellForecasts(FACILITIES, MEDICINES, batches, consumption);
  const expiryRisks = computeExpiryRisks(FACILITIES, MEDICINES, forecasts);
  const transfers = generateTransferProposals(FACILITIES, MEDICINES, forecasts);
  const orders = generateProcurementPlan(FACILITIES, MEDICINES, forecasts, transfers);
  const summary = computeSummary(forecasts, expiryRisks, transfers, orders);

  let dispatchedCount = 0;
  let orderedCount = 0;
  let aiBriefClicks = 0;
  let runRulesClicks = 0;
  let searchFilter = '';
  let statusFilter = 'all';
  let bufferDays = 14;
  let signedInClicks = 0;
  let createdName = '';
  let joinedPair: [string, string] | null = null;
  let scannedRaw = '';
  let undone = false;
  let dismissed = false;
  let addedMedName = '';
  let addedClinicName = '';
  let dailyBurnChanged = 0;
  let batchQtyChanged = 0;

  try {
    // 1. CloudSyncModal interactions (sign in -> create -> join -> synced view)
    await act(async () => {
      root.render(
        React.createElement(CloudSyncModal, {
          isConfigured: true,
          authReady: true,
          user: null,
          workspaceMeta: null,
          memberCount: 1,
          myRole: 'pharmacist',
          cloudBusy: false,
          cloudError: null,
          onSignIn: async () => { signedInClicks += 1; },
          onSignOut: async () => {},
          onCreateSharedGrid: async () => {},
          onJoinSharedGrid: async () => {},
          onLeaveGrid: () => {},
        }),
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button')!.click();
    });
    const signInBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Sign in with Google'),
    )!;
    await act(async () => {
      signInBtn.click();
    });
    assert.equal(signedInClicks, 1);

    await act(async () => {
      root.render(
        React.createElement(CloudSyncModal, {
          isConfigured: true,
          authReady: true,
          user: { uid: 'U1', displayName: 'Dr. Shah', email: 's@h.org' } as never,
          workspaceMeta: null,
          memberCount: 1,
          myRole: 'director',
          cloudBusy: false,
          cloudError: null,
          onSignIn: async () => {},
          onSignOut: async () => {},
          onCreateSharedGrid: async (n) => { createdName = n; },
          onJoinSharedGrid: async (id, code) => { joinedPair = [id, code]; },
          onLeaveGrid: () => {},
        }),
      );
    });
    const gridInput = container.querySelector<HTMLInputElement>('#create-grid-name')!;
    await act(async () => {
      setNativeInputValue(gridInput, 'Metro Grid');
    });
    await act(async () => {
      gridInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    });
    assert.equal(createdName, 'Metro Grid');

    const wsInput = container.querySelector<HTMLInputElement>('input[aria-label="Workspace ID"]')!;
    const codeInput = container.querySelector<HTMLInputElement>('input[aria-label="Join Code"]')!;
    await act(async () => {
      setNativeInputValue(wsInput, 'WS-77');
      setNativeInputValue(codeInput, 'pg-abc123');
    });
    await act(async () => {
      wsInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    });
    assert.deepEqual(joinedPair, ['WS-77', 'PG-ABC123']);

    await act(async () => {
      root.render(
        React.createElement(CloudSyncModal, {
          isConfigured: true,
          authReady: true,
          user: { uid: 'U1', displayName: 'Dr. Shah', email: 's@h.org' } as never,
          workspaceMeta: {
            id: 'WS-77',
            name: 'Metro Grid',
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
          onLeaveGrid: () => {},
        }),
      );
    });
    const copyBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Copy Invite'),
    )!;
    await act(async () => {
      copyBtn.click();
      await Promise.resolve();
    });
    assert.ok(container.textContent?.includes('Copied'));

    // 2. FloatingBarcodeScanner open + valid + invalid + quick sample
    await act(async () => {
      root.render(
        React.createElement(FloatingBarcodeScanner, {
          visible: true,
          onScanBarcode: (code) => {
            scannedRaw = code;
            return code.includes('BAD')
              ? { ok: false, error: 'Unknown barcode format' }
              : { ok: true, summary: 'Scanned +10 units' };
          },
        }),
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Open barcode scanner"]')!.click();
    });
    const scanInput = container.querySelector<HTMLInputElement>('#floating-barcode-input')!;
    await act(async () => {
      setNativeInputValue(scanInput, 'PG|MED-X|FAC-A|LOT-1|+10');
    });
    await act(async () => {
      scanInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    });
    assert.equal(scannedRaw, 'PG|MED-X|FAC-A|LOT-1|+10');
    assert.ok(container.textContent?.includes('Scanned +10 units'));

    await act(async () => {
      setNativeInputValue(scanInput, 'BAD-CODE');
    });
    await act(async () => {
      scanInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    });
    assert.ok(container.textContent?.includes('Unknown barcode format'));

    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Start camera scan"]')!.click();
    });
    await new Promise((r) => setTimeout(r, 10));

    // 3. TabFloatingAction across all floating tabs
    await act(async () => {
      root.render(
        React.createElement(TabFloatingAction, {
          activeTab: 'redistribution',
          pendingTransfers: transfers,
          pendingOrders: orders,
          isLoadingBrief: false,
          onAuthorizeTransfer: () => { dispatchedCount += 1; },
          onApproveOrder: () => { orderedCount += 1; },
          onGenerateBrief: () => { aiBriefClicks += 1; },
          onRunRulesNow: () => { runRulesClicks += 1; },
        }),
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Open quick clinic transfer dispatch"]')!.click();
    });
    const sendAllBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Send All Ready'),
    )!;
    await act(async () => {
      sendAllBtn.click();
    });
    assert.equal(dispatchedCount, transfers.length);

    await act(async () => {
      root.render(
        React.createElement(TabFloatingAction, {
          activeTab: 'procurement',
          pendingTransfers: transfers,
          pendingOrders: orders,
          isLoadingBrief: false,
          onAuthorizeTransfer: () => {},
          onApproveOrder: () => { orderedCount += 1; },
          onGenerateBrief: () => {},
          onRunRulesNow: () => {},
        }),
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Open quick supplier order summary"]')!.click();
    });
    const placeBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Place Urgent Orders Now'),
    )!;
    await act(async () => {
      placeBtn.click();
    });
    assert.ok(orderedCount >= 1);

    await act(async () => {
      root.render(
        React.createElement(TabFloatingAction, {
          activeTab: 'ai',
          pendingTransfers: transfers,
          pendingOrders: orders,
          isLoadingBrief: false,
          onAuthorizeTransfer: () => {},
          onApproveOrder: () => {},
          onGenerateBrief: () => { aiBriefClicks += 1; },
          onRunRulesNow: () => {},
        }),
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Generate live AI supply briefing"]')!.click();
    });
    assert.equal(aiBriefClicks, 1);

    await act(async () => {
      root.render(
        React.createElement(TabFloatingAction, {
          activeTab: 'agent',
          pendingTransfers: transfers,
          pendingOrders: orders,
          isLoadingBrief: false,
          onAuthorizeTransfer: () => {},
          onApproveOrder: () => {},
          onGenerateBrief: () => {},
          onRunRulesNow: () => { runRulesClicks += 1; },
        }),
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Run automated supply rules now"]')!.click();
    });
    assert.equal(runRulesClicks, 1);

    // 4. MatrixToolbar search, filter buttons, slider, drawers, and CSV/Handover exports
    await act(async () => {
      root.render(
        React.createElement(MatrixToolbar, {
          facilities: FACILITIES,
          medicines: MEDICINES,
          forecasts,
          expiryRisks,
          transfers,
          procurement: orders,
          auditLog: [],
          summary,
          simulatedDay: 1,
          safetyBufferDays: 14,
          filter: 'all',
          searchQuery: '',
          onChangeSearch: (v) => { searchFilter = v; },
          onChangeFilter: (v) => { statusFilter = v; },
          onChangeSafetyBufferDays: (v) => { bufferDays = v; },
          onImportInventory: () => ({ ok: true as const, count: 1 }),
          onScanBarcode: (code) => ({ ok: true as const, summary: `OK:${code}` }),
          onAddMedicine: (m) => { addedMedName = m.nameWithDosage; },
          onAddClinic: (c) => { addedClinicName = c.label; },
        }),
      );
    });
    const searchEl = container.querySelector<HTMLInputElement>('#medicine-search')!;
    const rangeEl = container.querySelector<HTMLInputElement>('#safety-buffer-slider')!;
    const lowBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Low')!;
    await act(async () => {
      setNativeInputValue(searchEl, 'Epinephrine');
      setNativeInputValue(rangeEl, '21');
      lowBtn.click();
    });
    assert.equal(searchFilter, 'Epinephrine');
    assert.equal(bufferDays, 21);
    assert.equal(statusFilter, 'critical');

    // Open toolbar drawers, submit Add Medicine / Add Clinic / Box Scan, and trigger CSV/Handover exports
    const addMedBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Add Medicine'))!;
    await act(async () => { addMedBtn.click(); });
    const newMedInput = container.querySelector<HTMLInputElement>('#new-med-name')!;
    await act(async () => { setNativeInputValue(newMedInput, 'Meropenem 1g'); });
    await act(async () => { newMedInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click(); });
    assert.equal(addedMedName, 'Meropenem 1g');

    const addClinicBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Add Clinic'))!;
    await act(async () => { addClinicBtn.click(); });
    const newClinicInput = container.querySelector<HTMLInputElement>('#new-clinic-name')!;
    await act(async () => { setNativeInputValue(newClinicInput, 'West Clinic'); });
    await act(async () => { newClinicInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click(); });
    assert.equal(addedClinicName, 'West Clinic');

    const boxScanBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Box Scan'))!;
    await act(async () => { boxScanBtn.click(); });
    const qrInput = container.querySelector<HTMLInputElement>('#qr-barcode-input')!;
    await act(async () => { setNativeInputValue(qrInput, 'EPX-4104:+15'); });
    await act(async () => { qrInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click(); });
    assert.ok(container.textContent?.includes('OK:EPX-4104:+15'));

    for (const label of ['Compare', 'Sample CSV', 'Handover']) {
      const btn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes(label));
      if (btn) {
        await act(async () => {
          btn.click();
        });
      }
    }

    // 5. CellInspectorDrawer + UndoToast + ErrorBoundary interactions
    const targetForecast = forecasts.find((f) => f.batches.length > 0)!;
    const targetFacility = FACILITIES.find((f) => f.id === targetForecast.facilityId)!;
    const targetMedicine = MEDICINES.find((m) => m.id === targetForecast.medicineId)!;

    await act(async () => {
      root.render(
        React.createElement(CellInspectorDrawer, {
          facility: targetFacility,
          medicine: targetMedicine,
          forecast: targetForecast,
          matchingTransfers: transfers,
          onClose: () => {},
          onUpdateBatchQuantity: (_id, qty) => { batchQtyChanged = qty; },
          onUpdateDailyBurn: (_f, _m, burn) => { dailyBurnChanged = burn; },
          onNavigateToRedistribution: () => {},
        }),
      );
    });
    assert.ok(container.querySelector('[role="dialog"]'));
    const burnSlider = container.querySelector<HTMLInputElement>('#burn-rate-slider')!;
    const qtyInput = container.querySelector<HTMLInputElement>(`#qty-${targetForecast.batches[0].id}`)!;
    await act(async () => {
      setNativeInputValue(burnSlider, '5.5');
      setNativeInputValue(qtyInput, '88');
    });
    assert.equal(dailyBurnChanged, 5.5);
    assert.equal(batchQtyChanged, 88);

    await act(async () => {
      root.render(
        React.createElement(UndoToast, {
          snapshot: { id: 'U1', label: 'Sent 10 vials', batches, resolvedTransfers: {}, orderedPOs: {}, auditLog: [] },
          onUndo: () => { undone = true; },
          onDismiss: () => { dismissed = true; },
        }),
      );
    });
    await act(async () => {
      Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Undo'))!.click();
      Array.from(container.querySelectorAll('button')).find((b) => b.getAttribute('aria-label')?.includes('Dismiss'))!.click();
    });
    assert.equal(undone, true);
    assert.equal(dismissed, true);

    const origConsoleErr = console.error;
    console.error = () => {};
    try {
      let shouldThrow = true;
      function CrashChild() {
        if (shouldThrow) throw new Error('Test crash');
        return React.createElement('div', null, 'Recovered');
      }
      await act(async () => {
        root.render(
          React.createElement(ErrorBoundary, null, React.createElement(CrashChild)),
        );
      });
      assert.ok(container.textContent?.includes('Something went wrong'));
      shouldThrow = false;
      const reloadBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Reload View'),
      )!;
      await act(async () => {
        reloadBtn.click();
      });
      assert.ok(container.textContent?.includes('Recovered'));
    } finally {
      console.error = origConsoleErr;
    }
  } finally {
    await act(async () => {
      root.unmount();
    });
  }
});
