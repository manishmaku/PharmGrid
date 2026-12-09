import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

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
  PointerEvent: win.MouseEvent,
  localStorage: win.localStorage,
});

// Standard motion preference (false) to exercise non-reduced interactive animation & MouseTrail paths
win.matchMedia = () =>
  ({
    matches: false,
    media: '(prefers-reduced-motion: reduce)',
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;

const ReactMod = await import('react');
const React = ReactMod.default;
const { act } = ReactMod;
const { createRoot } = await import('react-dom/client');

const { MouseTrail } = await import('../src/components/shared/MouseTrail.tsx');
const { OverviewView } = await import('../src/components/OverviewView.tsx');
const { RedistributionView } = await import('../src/components/RedistributionView.tsx');
const { ProcurementView } = await import('../src/components/ProcurementView.tsx');
const { AIDecisionView } = await import('../src/components/AIDecisionView.tsx');
const { AgentView } = await import('../src/components/AgentView.tsx');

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
import { createDefaultAgentRules } from '../src/engine/agentEngine.ts';
import { buildWeatherColdChainReport } from '../src/engine/weatherDemandEngine.ts';

function resetRoot(): HTMLDivElement {
  win.document.body.innerHTML = '<div id="root"></div>';
  return win.document.getElementById('root') as HTMLDivElement;
}

function setInputVal(el: HTMLInputElement | HTMLSelectElement, val: string) {
  const proto =
    el.tagName === 'SELECT'
      ? win.HTMLSelectElement.prototype
      : win.HTMLInputElement.prototype;
  const tracker = (el as unknown as { _valueTracker?: { setValue: (v: string) => void } })._valueTracker;
  tracker?.setValue('__force_change__');
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, val);
  el.dispatchEvent(new win.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}

test('Interactive views & MouseTrail exercise user controls, forms, timers, and navigation callbacks', async () => {
  const container = resetRoot();
  const root = createRoot(container);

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

  try {
    // 1. MouseTrail pointermove + idle fade cleanup
    await act(async () => {
      root.render(React.createElement(MouseTrail));
    });
    await act(async () => {
      const ev1 = new win.MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true });
      const ev2 = new win.MouseEvent('pointermove', { clientX: 90, clientY: 60, bubbles: true });
      win.dispatchEvent(ev1);
      win.dispatchEvent(ev2);
    });
    assert.ok(container.querySelector('[aria-hidden="true"]'));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 270));
    });
    assert.equal(container.querySelector('[aria-hidden="true"]'), null);

    // 2. OverviewView actions (digest nav, season pick, recall lot toggle)
    let navigatedTab = '';
    let seasonPicked = '';
    let toggledLot = '';
    await act(async () => {
      root.render(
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
          onChangeSafetyBufferDays: () => {},
          onSelectSeason: (s) => { seasonPicked = s; },
          onToggleRecallLot: (lot) => { toggledLot = lot; },
          onInspectCell: () => {},
          onGoToTab: (t) => { navigatedTab = t; },
          onImportInventory: () => ({ ok: true as const, count: 1 }),
          onScanBarcode: () => ({ ok: true as const, summary: 'Ok' }),
          onAddMedicine: () => {},
          onAddClinic: () => {},
        }),
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Open full AI report for recent supply activity"]')!.click();
    });
    assert.equal(navigatedTab, 'ai');
    const heatBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Heatwave'),
    );
    if (heatBtn) {
      await act(async () => { heatBtn.click(); });
      assert.equal(seasonPicked, 'heatwave');
    }
    const recallBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Recall'),
    );
    if (recallBtn) {
      await act(async () => { recallBtn.click(); });
      assert.ok(toggledLot.length > 0);
    }

    // 3. RedistributionView qty edit, Skip, Approve & Send timer
    let skippedId = '';
    let sentTransferId = '';
    const firstTransfer = transfers[0];
    await act(async () => {
      root.render(
        React.createElement(RedistributionView, {
          facilities: FACILITIES,
          transfers,
          auditLog: [{ id: 'A1', timestamp: '09:00', actor: 'Dr', actionType: 'transfer_approved', summary: 'Prior transfer' }],
          maxDistanceKm: 50,
          onChangeMaxDistanceKm: () => {},
          onAuthorizeTransfer: (id) => { sentTransferId = id; },
          onDeclineTransfer: (id) => { skippedId = id; },
        }),
      );
    });
    const trfQtyInput = container.querySelector<HTMLInputElement>(`#trf-qty-${firstTransfer.id}`)!;
    await act(async () => {
      setInputVal(trfQtyInput, String(Math.max(1, firstTransfer.recommendedQty - 1)));
    });
    const skipBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Skip'))!;
    await act(async () => { skipBtn.click(); });
    assert.equal(skippedId, firstTransfer.id);

    const approveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Approve & Send'),
    )!;
    await act(async () => {
      approveBtn.click();
      await new Promise((r) => setTimeout(r, 400));
    });
    assert.equal(sentTransferId, firstTransfer.id);

    // 4. ProcurementView split select, custom qty, animated Place Order
    let splitChosen = '';
    let orderedId = '';
    const firstPo = procurement[0];
    await act(async () => {
      root.render(
        React.createElement(ProcurementView, {
          procurement,
          supplierSplits: {},
          onChangeSupplierSplit: (_id, ratio) => { splitChosen = ratio; },
          onApproveOrder: (id) => { orderedId = id; },
        }),
      );
    });
    const splitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('60 / 40'),
    )!;
    await act(async () => { splitBtn.click(); });
    assert.equal(splitChosen, '60-40');
    const poQtyInput = container.querySelector<HTMLInputElement>(`#po-qty-${firstPo.id}`)!;
    await act(async () => { setInputVal(poQtyInput, '120'); });
    const placeOrderBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Place Order'),
    )!;
    await act(async () => {
      placeOrderBtn.click();
      await new Promise((r) => setTimeout(r, 640));
    });
    assert.equal(orderedId, firstPo.id);

    // 5. AIDecisionView briefing + Q&A submit + error state
    let briefCount = 0;
    let askedQ = '';
    await act(async () => {
      root.render(
        React.createElement(AIDecisionView, {
          brief: null,
          isLoadingBrief: false,
          briefError: 'Temp error',
          scenarioLabel: 'Baseline',
          onGenerateBrief: () => { briefCount += 1; },
          onAskQuestion: async (q) => {
            askedQ = q;
            return 'Send 12 vials to Clinic A.';
          },
        }),
      );
    });
    const genBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Generate Briefing'),
    )!;
    await act(async () => { genBtn.click(); });
    assert.equal(briefCount, 1);
    const askInput = container.querySelector<HTMLInputElement>('input[type="text"]')!;
    await act(async () => { setInputVal(askInput, 'What is low?'); });
    await act(async () => {
      askInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      await Promise.resolve();
    });
    assert.equal(askedQ, 'What is low?');
    assert.ok(container.textContent?.includes('Send 12 vials to Clinic A.'));

    // 6. AgentView + AgentRuleForm controls, command form, rule add/toggle/delete
    let toggledAgent = false;
    let advancedDays = 0;
    let ranRules = 0;
    let cmdSent = '';
    let ruleAddedCount = 0;
    let ruleToggledId = '';
    let ruleDeletedId = '';
    const rules = createDefaultAgentRules();

    await act(async () => {
      root.render(
        React.createElement(AgentView, {
          agentEnabled: false,
          simulatedDay: 2,
          rules,
          logs: [{ id: 'L1', simulatedDay: 2, timestamp: '09:30', source: 'autopilot', actionSummary: 'Moved stock', reason: 'Low cover' }],
          medicines: MEDICINES,
          isRunningCommand: false,
          commandError: 'Sample error',
          lastCommandNote: null,
          onToggleAgentMode: () => { toggledAgent = true; },
          onAdvanceDays: (d) => { advancedDays += d; },
          onRunRulesNow: () => { ranRules += 1; },
          onSendCommand: async (c) => { cmdSent = c; },
          onToggleRule: (id) => { ruleToggledId = id; },
          onAddRule: () => { ruleAddedCount += 1; },
          onDeleteRule: (id) => { ruleDeletedId = id; },
        }),
      );
    });

    const autoBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Auto Mode')!;
    const dayBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('+1 Day'))!;
    const runCheckBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Run Check Now'),
    )!;
    await act(async () => {
      autoBtn.click();
      dayBtn.click();
      runCheckBtn.click();
      await new Promise((r) => setTimeout(r, 560));
    });
    assert.equal(toggledAgent, true);
    assert.equal(advancedDays, 1);
    assert.equal(ranRules, 1);

    const cmdInput = container.querySelector<HTMLInputElement>('#agent-command-input')!;
    await act(async () => { setInputVal(cmdInput, 'Protect Heparin'); });
    await act(async () => {
      cmdInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      await Promise.resolve();
    });
    assert.equal(cmdSent, 'Protect Heparin');

    const addRuleBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Add Rule'))!;
    await act(async () => { addRuleBtn.click(); });
    const ruleDaysInput = container.querySelector<HTMLInputElement>('#rule-days')!;
    const rulePolicySelect = container.querySelector<HTMLSelectElement>('#rule-policy')!;
    await act(async () => {
      setInputVal(ruleDaysInput, '12');
      setInputVal(rulePolicySelect, 'auto_order');
    });
    await act(async () => {
      ruleDaysInput.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    });
    assert.equal(ruleAddedCount, 1);

    const activeBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Active')!;
    const delBtn = container.querySelector<HTMLButtonElement>('button[aria-label^="Remove rule"]')!;
    await act(async () => {
      activeBtn.click();
      delBtn.click();
    });
    assert.equal(ruleToggledId, rules[0].id);
    assert.equal(ruleDeletedId, rules[0].id);
  } finally {
    await act(async () => {
      root.unmount();
    });
  }
});
