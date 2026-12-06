import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CalendarClock,
  ArrowLeftRight,
  ShoppingBag,
  BrainCircuit,
  Bot,
  RotateCcw,
  Menu,
  X,
} from 'lucide-react';
import {
  FACILITIES,
  MEDICINES,
  SCENARIO_PRESETS,
  applyTransferToBatches,
  computeCellForecasts,
  computeExpiryRisks,
  computeSummary,
  createInitialBatches,
  createInitialConsumption,
  generateProcurementPlan,
  generateTransferProposals,
} from './engine/supplyEngine';
import {
  advanceInventoryByDays,
  createDefaultAgentRules,
  evaluateAgentAutomation,
} from './engine/agentEngine';
import {
  clearSupplyState,
  loadSupplyState,
  saveSupplyState,
} from './store/supplyStore';
import type {
  AIDecisionBrief,
  AgentCommandPlan,
  AgentLogEntry,
  AgentRule,
  AuditLogEntry,
  ConsumptionRecord,
  InventoryBatch,
  Medicine,
  OrderedProcurementRecord,
  ResolvedTransferRecord,
} from './types/supply';
import { OverviewView } from './components/OverviewView';

// Lazy-load secondary views so low-spec devices render the initial overview faster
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
  const initial = useMemo(() => loadSupplyState(), []);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [scenarioId, setScenarioId] = useState<string>(initial.scenarioId);
  const [simulatedDay, setSimulatedDay] = useState<number>(initial.simulatedDay ?? 0);
  const [batches, setBatches] = useState<InventoryBatch[]>(initial.batches);
  const [consumption, setConsumption] = useState<ConsumptionRecord[]>(initial.consumption);
  const [medicinesState, setMedicinesState] = useState<Medicine[]>(initial.medicines);

  const [resolvedTransfers, setResolvedTransfers] = useState<Record<string, ResolvedTransferRecord>>(
    initial.resolvedTransfers,
  );
  const [orderedPOs, setOrderedPOs] = useState<Record<string, OrderedProcurementRecord>>(
    initial.orderedPOs,
  );
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(initial.auditLog);

  // Supply Agent Autopilot State
  const [agentEnabled, setAgentEnabled] = useState<boolean>(Boolean(initial.agentEnabled));
  const [agentRules, setAgentRules] = useState<AgentRule[]>(
    initial.agentRules ?? createDefaultAgentRules(),
  );
  const [agentLogs, setAgentLogs] = useState<AgentLogEntry[]>(initial.agentLogs ?? []);
  const [isRunningCommand, setIsRunningCommand] = useState(false);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [lastCommandNote, setLastCommandNote] = useState<string | null>(null);

  const [inspectedCell, setInspectedCell] = useState<{ facilityId: string; medicineId: string } | null>(
    null,
  );
  const [statusMessage, setStatusMessage] = useState<string>('');

  // AI Decision Brief State
  const [aiBrief, setAiBrief] = useState<AIDecisionBrief | null>(null);
  const [isLoadingBrief, setIsLoadingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  // Persist network database cleanly to localStorage
  useEffect(() => {
    saveSupplyState({
      schemaVersion: 1,
      scenarioId,
      simulatedDay,
      batches,
      consumption,
      medicines: medicinesState,
      resolvedTransfers,
      orderedPOs,
      auditLog,
      agentEnabled,
      agentRules,
      agentLogs,
    });
  }, [
    scenarioId,
    simulatedDay,
    batches,
    consumption,
    medicinesState,
    resolvedTransfers,
    orderedPOs,
    auditLog,
    agentEnabled,
    agentRules,
    agentLogs,
  ]);

  // Close mobile nav on Escape key
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  // Computed Supply Intelligence
  const forecasts = useMemo(
    () => computeCellForecasts(FACILITIES, medicinesState, batches, consumption),
    [medicinesState, batches, consumption],
  );

  const expiryRisks = useMemo(
    () => computeExpiryRisks(FACILITIES, medicinesState, forecasts),
    [medicinesState, forecasts],
  );

  const transfers = useMemo(() => {
    const baseProposals = generateTransferProposals(FACILITIES, medicinesState, forecasts);
    const merged = baseProposals.map((p) => {
      const override = resolvedTransfers[p.id];
      if (!override) return p;
      return {
        ...p,
        recommendedQty: override.qty,
        status: override.status,
        authorizedBy: override.actor,
        updatedAt: override.updatedAt,
      };
    });

    // Preserve completed/skipped transfers cleanly from stored snapshot (no brittle ID parsing)
    for (const [id, record] of Object.entries(resolvedTransfers)) {
      if (!merged.some((m) => m.id === id)) {
        merged.push({
          ...record.proposalSnapshot,
          recommendedQty: record.qty,
          status: record.status,
          authorizedBy: record.actor,
          updatedAt: record.updatedAt,
        });
      }
    }

    return merged;
  }, [medicinesState, forecasts, resolvedTransfers]);

  const procurement = useMemo(() => {
    const plan = generateProcurementPlan(FACILITIES, medicinesState, forecasts, transfers);
    return plan.map((po) => {
      const override = orderedPOs[po.id];
      if (!override) return po;
      const unitCost = po.estimatedCostUsd / Math.max(1, po.recommendedOrderQty);
      return {
        ...po,
        recommendedOrderQty: override.qty,
        estimatedCostUsd: Number((override.qty * unitCost).toFixed(2)),
        status: override.status,
        approvedBy: override.approvedBy,
        updatedAt: override.updatedAt,
      };
    });
  }, [medicinesState, forecasts, transfers, orderedPOs]);

  const summary = useMemo(
    () => computeSummary(forecasts, expiryRisks, transfers, procurement),
    [forecasts, expiryRisks, transfers, procurement],
  );

  const activeScenario = SCENARIO_PRESETS.find((s) => s.id === scenarioId) ?? SCENARIO_PRESETS[0];

  const applyScenarioPreset = (newScenarioId: string) => {
    setScenarioId(newScenarioId);
    const freshBatches = createInitialBatches();
    const freshCons = createInitialConsumption();
    setResolvedTransfers({});
    setOrderedPOs({});

    if (newScenarioId === 'respiratory-surge') {
      const boosted = freshCons.map((c) => {
        if (['MED-X', 'MED-Y', 'MED-S', 'MED-M'].includes(c.medicineId)) {
          return {
            ...c,
            dailyBurnRate: Number((c.dailyBurnRate * 1.45).toFixed(2)),
            trendPct: Number((c.trendPct + 45).toFixed(1)),
          };
        }
        return c;
      });
      setConsumption(boosted);
      setMedicinesState(MEDICINES);
    } else if (newScenarioId === 'supplier-delay') {
      setConsumption(freshCons);
      setMedicinesState(
        MEDICINES.map((m) => ({
          ...m,
          leadTimeDays: m.leadTimeDays + 6,
        })),
      );
    } else {
      clearSupplyState();
      setConsumption(freshCons);
      setMedicinesState(MEDICINES);
    }

    setBatches(freshBatches);
    setSimulatedDay(0);
    setAgentLogs([]);
    setLastCommandNote(null);
    setCommandError(null);
    setAiBrief(null);
    setBriefError(null);
    const presetLabel = SCENARIO_PRESETS.find((p) => p.id === newScenarioId)?.label ?? newScenarioId;
    setStatusMessage(`Loaded scenario: ${presetLabel}.`);
  };

  const runAutopilotEvaluation = (
    targetBatches: InventoryBatch[],
    targetDay: number,
    rulesToRun: AgentRule[],
    currentResolved: Record<string, ResolvedTransferRecord>,
    currentOrders: Record<string, OrderedProcurementRecord>,
  ) => {
    const result = evaluateAgentAutomation({
      facilities: FACILITIES,
      medicines: medicinesState,
      batches: targetBatches,
      consumption,
      rules: rulesToRun,
      existingResolvedTransfers: currentResolved,
      existingOrderedPOs: currentOrders,
      simulatedDay: targetDay,
    });

    setBatches(result.updatedBatches);
    setResolvedTransfers(result.newResolvedTransfers);
    setOrderedPOs(result.newOrderedPOs);

    if (result.newLogs.length > 0) {
      setAgentLogs((prev) => [...result.newLogs, ...prev]);
      const auditAdditions: AuditLogEntry[] = result.newLogs.map((l) => ({
        id: `AUD-${l.id}`,
        timestamp: l.timestamp,
        actor: 'PharmGrid Autopilot Agent',
        actionType: l.actionSummary.includes('Auto-ordered')
          ? 'procurement_approved'
          : 'transfer_approved',
        summary: l.actionSummary,
      }));
      setAuditLog((prev) => [...auditAdditions, ...prev]);
      setStatusMessage(`Autopilot took ${result.newLogs.length} automatic action(s).`);
    }

    return result;
  };

  const handleToggleAgentMode = (enabled: boolean) => {
    setAgentEnabled(enabled);
    if (enabled) {
      const res = runAutopilotEvaluation(
        batches,
        simulatedDay,
        agentRules,
        resolvedTransfers,
        orderedPOs,
      );
      setLastCommandNote(
        res.newLogs.length > 0
          ? `Autopilot activated and executed ${res.newLogs.length} pending action(s).`
          : 'Autopilot activated. Monitoring clinic stock continuously.',
      );
    } else {
      setLastCommandNote('Autopilot paused. Manual approval mode active.');
    }
  };

  const handleAdvanceDays = (days: number) => {
    const nextDay = simulatedDay + days;
    const nextBatches = advanceInventoryByDays(
      batches,
      consumption,
      FACILITIES,
      medicinesState,
      days,
    );
    setSimulatedDay(nextDay);

    if (agentEnabled) {
      const res = runAutopilotEvaluation(
        nextBatches,
        nextDay,
        agentRules,
        resolvedTransfers,
        orderedPOs,
      );
      setLastCommandNote(
        res.newLogs.length > 0
          ? `Day ${nextDay}: Autopilot detected low stock and ran ${res.newLogs.length} action(s).`
          : `Simulated to Day ${nextDay}. All rules within safe levels.`,
      );
    } else {
      setBatches(nextBatches);
      setLastCommandNote(`Simulated to Day ${nextDay} (Manual mode).`);
    }
  };

  const handleRunRulesNow = () => {
    const res = runAutopilotEvaluation(
      batches,
      simulatedDay,
      agentRules,
      resolvedTransfers,
      orderedPOs,
    );
    setLastCommandNote(
      res.newLogs.length > 0
        ? `Executed ${res.newLogs.length} automatic action(s) matching active rules.`
        : 'Checked all clinics—no new actions triggered by current rules.',
    );
  };

  const handleToggleRule = (ruleId: string) => {
    setAgentRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)),
    );
  };

  const handleAddRule = (rule: Omit<AgentRule, 'id'>) => {
    setAgentRules((prev) => [
      { ...rule, id: `RULE-${Date.now()}` },
      ...prev,
    ]);
    setStatusMessage(`Added rule: ${rule.label}`);
  };

  const handleDeleteRule = (ruleId: string) => {
    setAgentRules((prev) => prev.filter((r) => r.id !== ruleId));
  };

  const handleSendAgentCommand = async (command: string) => {
    setIsRunningCommand(true);
    setCommandError(null);
    try {
      const res = await fetch('/api/ai/agent-command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command,
          snapshot: buildNetworkSnapshot(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to process agent command.');
      }

      const plan = data as AgentCommandPlan;
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      let workingRules = [...agentRules];
      if (plan.newRules.length > 0) {
        const added: AgentRule[] = plan.newRules.map((nr, idx) => ({
          id: `RULE-AI-${Date.now()}-${idx}`,
          label: nr.label,
          medicineId: nr.medicineId,
          triggerDaysLeft: nr.triggerDaysLeft,
          policy: nr.policy,
          orderQuantityOverride: nr.orderQuantityOverride,
          enabled: true,
        }));
        workingRules = [...added, ...workingRules];
        setAgentRules(workingRules);
      }

      let nextDay = simulatedDay;
      let workingBatches = batches.map((b) => ({ ...b }));
      let workingResolved = { ...resolvedTransfers };
      let workingOrders = { ...orderedPOs };
      let nextAutopilotState = agentEnabled;
      const commandLogs: AgentLogEntry[] = [];

      for (const act of plan.immediateActions) {
        if (act.type === 'enable_autopilot') {
          nextAutopilotState = true;
        } else if (act.type === 'disable_autopilot') {
          nextAutopilotState = false;
        } else if (act.type === 'advance_days') {
          const days = Math.max(1, Math.min(14, act.days ?? 1));
          nextDay += days;
          workingBatches = advanceInventoryByDays(
            workingBatches,
            consumption,
            FACILITIES,
            medicinesState,
            days,
          );
          commandLogs.push({
            id: `AGL-CMD-${Date.now()}-${commandLogs.length}`,
            timestamp: nowTime,
            simulatedDay: nextDay,
            source: 'command',
            actionSummary: `Simulated +${days} day(s) forward (now Day ${nextDay})`,
            reason: `Requested via command: "${command}"`,
          });
        } else if (act.type === 'dispatch_transfer') {
          const liveForecasts = computeCellForecasts(
            FACILITIES,
            medicinesState,
            workingBatches,
            consumption,
          );
          const liveProposals = generateTransferProposals(FACILITIES, medicinesState, liveForecasts);
          const matching = liveProposals.filter(
            (p) =>
              !workingResolved[p.id] &&
              (!act.medicineId || act.medicineId === 'ALL' || p.medicineId === act.medicineId),
          );
          for (const prop of matching) {
            const qty = act.quantity ? Math.min(prop.maxTransferableQty, act.quantity) : prop.recommendedQty;
            const { updatedBatches, movedQty } = applyTransferToBatches(
              workingBatches,
              prop,
              qty,
              `cmd-${Date.now()}-${commandLogs.length}`,
            );
            if (movedQty > 0) {
              workingBatches = updatedBatches;
              workingResolved[prop.id] = {
                proposalSnapshot: prop,
                status: 'dispatched',
                qty: movedQty,
                actor: 'Supply Agent Command',
                updatedAt: nowTime,
              };
              commandLogs.push({
                id: `AGL-CMD-${Date.now()}-${commandLogs.length}`,
                timestamp: nowTime,
                simulatedDay: nextDay,
                source: 'command',
                actionSummary: `Sent ${movedQty} ${prop.unit} of ${prop.medicineName} (${prop.fromFacilityCode} → ${prop.toFacilityCode})`,
                reason: `Executed direct command: "${command}"`,
              });
            }
          }
        } else if (act.type === 'place_order') {
          const targetMeds = medicinesState.filter(
            (m) => act.medicineId === 'ALL' || m.id === act.medicineId,
          );
          for (const med of targetMeds) {
            const poId = `PO-${med.id}`;
            if (workingOrders[poId]) continue;
            const qty = act.quantity ?? med.minOrderQty;
            workingOrders[poId] = {
              status: 'ordered',
              qty,
              approvedBy: 'Supply Agent Command',
              updatedAt: nowTime,
            };
            commandLogs.push({
              id: `AGL-CMD-${Date.now()}-${commandLogs.length}`,
              timestamp: nowTime,
              simulatedDay: nextDay,
              source: 'command',
              actionSummary: `Ordered ${qty} ${med.unit} of ${med.name} from ${med.supplierName}`,
              reason: `Executed direct command: "${command}"`,
            });
          }
        }
      }

      setAgentEnabled(nextAutopilotState);
      setSimulatedDay(nextDay);

      if (nextAutopilotState) {
        const autoRes = evaluateAgentAutomation({
          facilities: FACILITIES,
          medicines: medicinesState,
          batches: workingBatches,
          consumption,
          rules: workingRules,
          existingResolvedTransfers: workingResolved,
          existingOrderedPOs: workingOrders,
          simulatedDay: nextDay,
        });
        workingBatches = autoRes.updatedBatches;
        workingResolved = autoRes.newResolvedTransfers;
        workingOrders = autoRes.newOrderedPOs;
        commandLogs.push(...autoRes.newLogs);
      }

      setBatches(workingBatches);
      setResolvedTransfers(workingResolved);
      setOrderedPOs(workingOrders);
      if (commandLogs.length > 0) {
        setAgentLogs((prev) => [...commandLogs, ...prev]);
      }
      setLastCommandNote(plan.explanation);
      setStatusMessage(plan.explanation);
    } catch (err) {
      setCommandError(err instanceof Error ? err.message : 'Unable to execute agent command.');
    } finally {
      setIsRunningCommand(false);
    }
  };

  const handleUpdateBatchQuantity = (batchId: string, newQty: number) => {
    setBatches((prev) =>
      prev.map((b) => (b.id === batchId ? { ...b, quantity: newQty } : b)),
    );
  };

  const handleUpdateDailyBurn = (facilityId: string, medicineId: string, newBurn: number) => {
    setConsumption((prev) =>
      prev.map((c) =>
        c.facilityId === facilityId && c.medicineId === medicineId
          ? { ...c, dailyBurnRate: newBurn }
          : c,
      ),
    );
  };

  const handleAuthorizeTransfer = (proposalId: string, finalQty: number) => {
    const proposal = transfers.find((t) => t.id === proposalId);
    if (!proposal || proposal.status !== 'proposed') return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const actor = 'Dr. Elena Rostova, PharmD';
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    let actualMoved = 0;
    setBatches((prev) => {
      const result = applyTransferToBatches(prev, proposal, finalQty, uniqueSuffix);
      actualMoved = result.movedQty;
      return result.updatedBatches;
    });

    const movedQty = actualMoved > 0 ? actualMoved : finalQty;

    setResolvedTransfers((prev) => ({
      ...prev,
      [proposalId]: {
        proposalSnapshot: proposal,
        status: 'dispatched',
        qty: movedQty,
        actor,
        updatedAt: nowTime,
      },
    }));

    const logText = `Sent ${movedQty} ${proposal.unit} of ${proposal.medicineName} from ${proposal.fromFacilityCode} to ${proposal.toFacilityCode}.`;
    setAuditLog((prev) => [
      {
        id: `AUD-${uniqueSuffix}`,
        timestamp: nowTime,
        actor,
        actionType: 'transfer_approved',
        summary: logText,
      },
      ...prev,
    ]);
    setStatusMessage(logText);
  };

  const handleDeclineTransfer = (proposalId: string) => {
    const proposal = transfers.find((t) => t.id === proposalId);
    if (!proposal) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const actor = 'Dr. Elena Rostova, PharmD';

    setResolvedTransfers((prev) => ({
      ...prev,
      [proposalId]: {
        proposalSnapshot: proposal,
        status: 'declined',
        qty: proposal.recommendedQty,
        actor,
        updatedAt: nowTime,
      },
    }));

    const logText = `Skipped transfer ${proposal.id} (${proposal.medicineName}: ${proposal.fromFacilityCode} → ${proposal.toFacilityCode}).`;
    setAuditLog((prev) => [
      {
        id: `AUD-${Date.now()}`,
        timestamp: nowTime,
        actor,
        actionType: 'transfer_declined',
        summary: logText,
      },
      ...prev,
    ]);
    setStatusMessage(logText);
  };

  const handleApproveOrder = (poId: string, orderQty: number) => {
    const po = procurement.find((p) => p.id === poId);
    if (!po) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const actor = 'Supply Director';

    setOrderedPOs((prev) => ({
      ...prev,
      [poId]: { status: 'ordered', qty: orderQty, approvedBy: actor, updatedAt: nowTime },
    }));

    const logText = `Placed supplier order ${po.id} for ${orderQty} ${po.unit} of ${po.medicineName} (${po.leadTimeDays}d delivery).`;
    setAuditLog((prev) => [
      {
        id: `AUD-${Date.now()}`,
        timestamp: nowTime,
        actor,
        actionType: 'procurement_approved',
        summary: logText,
      },
      ...prev,
    ]);
    setStatusMessage(logText);
  };

  const buildNetworkSnapshot = () => ({
    facilities: FACILITIES.map((f) => ({ id: f.id, code: f.code, name: f.name, beds: f.beds })),
    inventoryAndForecasts: forecasts.map((f) => {
      const med = medicinesState.find((m) => m.id === f.medicineId);
      const fac = FACILITIES.find((fa) => fa.id === f.facilityId);
      return {
        facility: fac?.code,
        medicine: `${med?.name} (${med?.code})`,
        storage: med?.storage,
        leadTimeDays: med?.leadTimeDays,
        totalUnits: f.totalUnits,
        unit: med?.unit,
        dailyBurnRate: f.dailyBurnRate,
        daysOfCover: f.daysOfCover,
        riskLevel: f.riskLevel,
        projectedWasteUnits: f.projectedWasteUnits,
        earliestExpiryDays: f.earliestExpiryDays,
      };
    }),
    expiryRisks: expiryRisks.slice(0, 8),
    transferProposals: transfers.map((t) => ({
      id: t.id,
      medicine: t.medicineName,
      from: t.fromFacilityCode,
      to: t.toFacilityCode,
      lotNumber: t.lotNumber,
      batchExpiryDays: t.batchExpiryDays,
      qty: t.recommendedQty,
      status: t.status,
      destCoverBefore: t.destDaysCoverBefore,
      destCoverAfter: t.destDaysCoverAfter,
      wastePreventedUnits: t.wastePreventedUnits,
    })),
    procurementRecommendations: procurement.map((p) => ({
      id: p.id,
      medicine: p.medicineName,
      supplier: p.supplierName,
      leadTimeDays: p.leadTimeDays,
      networkStock: p.totalNetworkStock,
      networkDailyBurn: p.networkDailyBurn,
      networkDaysOfCover: p.networkDaysOfCover,
      recommendedOrderQty: p.recommendedOrderQty,
      urgency: p.urgency,
      status: p.status,
    })),
  });

  const handleRequestAIAnalysis = async () => {
    setActiveTab('ai');
    setIsLoadingBrief(true);
    setBriefError(null);
    try {
      const res = await fetch('/api/ai/decision-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioLabel: activeScenario.label,
          snapshot: buildNetworkSnapshot(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI decision briefing.');
      }
      setAiBrief(data as AIDecisionBrief);
      setStatusMessage('AI briefing updated from current clinic stock.');
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Unable to reach AI advisor.');
    } finally {
      setIsLoadingBrief(false);
    }
  };

  const handleAskQuestion = async (question: string): Promise<string> => {
    const res = await fetch('/api/ai/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        scenarioLabel: activeScenario.label,
        snapshot: buildNetworkSnapshot(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to get AI response.');
    }
    return data.answer as string;
  };

  const inspectedFacility = inspectedCell
    ? FACILITIES.find((f) => f.id === inspectedCell.facilityId) ?? null
    : null;
  const inspectedMedicine = inspectedCell
    ? medicinesState.find((m) => m.id === inspectedCell.medicineId) ?? null
    : null;
  const inspectedForecast = inspectedCell
    ? forecasts.find(
        (f) =>
          f.facilityId === inspectedCell.facilityId && f.medicineId === inspectedCell.medicineId,
      ) ?? null
    : null;
  const inspectedTransfers = inspectedCell
    ? transfers.filter((t) => t.medicineId === inspectedCell.medicineId)
    : [];

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Stock Overview';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-teal-700 focus:text-white focus:rounded-md focus:text-xs focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Screen-reader live region for action confirmations */}
      <div className="sr-only" role="status" aria-live="polite">
        {statusMessage}
      </div>

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            PharmGrid
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'redistribution'
                ? summary.activeTransferProposals
                : item.id === 'procurement'
                  ? summary.procurementAlertsCount
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                  active
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                  <Icon className={`w-4 h-4 ${active ? 'text-teal-700' : 'text-slate-500'}`} aria-hidden="true" />
                  {item.label}
                </span>
                {badgeCount !== null && badgeCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <div className="text-xs font-semibold text-slate-700">Connected Clinics</div>
          <div className="space-y-2">
            {FACILITIES.map((fac) => (
              <div key={fac.id} className="text-xs">
                <div className="font-medium text-slate-800">{fac.code}</div>
                <div className="text-[11px] text-slate-500 truncate">
                  {fac.name} · {fac.beds} beds
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/35"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="w-64 bg-white h-full border-r border-slate-200 p-4 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <span className="text-lg font-bold text-slate-900 font-display">PharmGrid</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-600 hover:text-slate-900 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <nav className="mt-4 space-y-1" aria-label="Mobile workspace navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                      active ? 'bg-slate-100 text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Workspace Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="text-sm text-slate-600 truncate flex items-center gap-2">
              <span className="hidden sm:inline">Hospital Network</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <select
              aria-label="Test scenario"
              value={scenarioId}
              onChange={(e) => applyScenarioPreset(e.target.value)}
              className="text-xs font-medium bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700 cursor-pointer"
            >
              {SCENARIO_PRESETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => applyScenarioPreset('baseline')}
              title="Reset all simulated clinic data to the starting sample"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>

            <button
              type="button"
              onClick={handleRequestAIAnalysis}
              disabled={isLoadingBrief}
              className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              {isLoadingBrief ? 'Analyzing...' : 'Ask AI'}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main id="main-content" className="flex-1 p-6 max-w-[1320px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              facilities={FACILITIES}
              medicines={medicinesState}
              forecasts={forecasts}
              transfers={transfers}
              procurement={procurement}
              summary={summary}
              aiBrief={aiBrief}
              onInspectCell={(facilityId, medicineId) =>
                setInspectedCell({ facilityId, medicineId })
              }
              onGoToTab={(tab) => setActiveTab(tab)}
              onRequestAIAnalysis={handleRequestAIAnalysis}
            />
          )}

          <Suspense
            fallback={
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-600">
                Loading view...
              </div>
            }
          >
            {activeTab === 'expiry' && (
              <ExpiryView
                expiryRisks={expiryRisks}
                transfers={transfers}
                onGoToRedistribution={() => setActiveTab('redistribution')}
                onInspectCell={(facilityId, medicineId) =>
                  setInspectedCell({ facilityId, medicineId })
                }
              />
            )}

            {activeTab === 'redistribution' && (
              <RedistributionView
                facilities={FACILITIES}
                transfers={transfers}
                auditLog={auditLog}
                onAuthorizeTransfer={handleAuthorizeTransfer}
                onDeclineTransfer={handleDeclineTransfer}
              />
            )}

            {activeTab === 'procurement' && (
              <ProcurementView
                procurement={procurement}
                onApproveOrder={handleApproveOrder}
              />
            )}

            {activeTab === 'ai' && (
              <AIDecisionView
                brief={aiBrief}
                isLoadingBrief={isLoadingBrief}
                briefError={briefError}
                scenarioLabel={activeScenario.label}
                onGenerateBrief={handleRequestAIAnalysis}
                onAskQuestion={handleAskQuestion}
              />
            )}

            {activeTab === 'agent' && (
              <AgentView
                agentEnabled={agentEnabled}
                simulatedDay={simulatedDay}
                rules={agentRules}
                logs={agentLogs}
                medicines={medicinesState}
                isRunningCommand={isRunningCommand}
                commandError={commandError}
                lastCommandNote={lastCommandNote}
                onToggleAgentMode={handleToggleAgentMode}
                onAdvanceDays={handleAdvanceDays}
                onRunRulesNow={handleRunRulesNow}
                onSendCommand={handleSendAgentCommand}
                onToggleRule={handleToggleRule}
                onAddRule={handleAddRule}
                onDeleteRule={handleDeleteRule}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Slide-over Cell Inspector */}
      {inspectedCell && (
        <Suspense fallback={null}>
          <CellInspectorDrawer
            facility={inspectedFacility}
            medicine={inspectedMedicine}
            forecast={inspectedForecast}
            matchingTransfers={inspectedTransfers}
            onClose={() => setInspectedCell(null)}
            onUpdateBatchQuantity={handleUpdateBatchQuantity}
            onUpdateDailyBurn={handleUpdateDailyBurn}
            onNavigateToRedistribution={() => setActiveTab('redistribution')}
          />
        </Suspense>
      )}
    </div>
  );
}
