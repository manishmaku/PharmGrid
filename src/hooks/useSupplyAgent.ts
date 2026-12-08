import { useState } from 'react';
import {
  applyTransferToBatches,
  computeCellForecasts,
  generateTransferProposals,
} from '../engine/supplyEngine';
import {
  advanceInventoryByDays,
  evaluateAgentAutomation,
  processOrderArrivals,
} from '../engine/agentEngine';
import type {
  AgentCommandPlan,
  AgentLogEntry,
  AgentRule,
  AuditLogEntry,
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
  OrderedProcurementRecord,
  ResolvedTransferRecord,
} from '../types/supply';
import { nextUiId } from './useSupplyState';

interface UseSupplyAgentParams {
  facilities: Facility[];
  simulatedDay: number;
  setSimulatedDay: (day: number) => void;
  batches: InventoryBatch[];
  setBatches: (batches: InventoryBatch[]) => void;
  consumption: ConsumptionRecord[];
  medicinesState: Medicine[];
  resolvedTransfers: Record<string, ResolvedTransferRecord>;
  setResolvedTransfers: (val: Record<string, ResolvedTransferRecord>) => void;
  orderedPOs: Record<string, OrderedProcurementRecord>;
  setOrderedPOs: (val: Record<string, OrderedProcurementRecord>) => void;
  setAuditLog: React.Dispatch<React.SetStateAction<AuditLogEntry[]>>;
  agentEnabled: boolean;
  setAgentEnabled: (val: boolean) => void;
  agentRules: AgentRule[];
  setAgentRules: React.Dispatch<React.SetStateAction<AgentRule[]>>;
  setAgentLogs: React.Dispatch<React.SetStateAction<AgentLogEntry[]>>;
  setStatusMessage: (msg: string) => void;
  buildNetworkSnapshot: () => Record<string, unknown>;
}

export function useSupplyAgent(params: UseSupplyAgentParams) {
  const {
    facilities,
    simulatedDay,
    setSimulatedDay,
    batches,
    setBatches,
    consumption,
    medicinesState,
    resolvedTransfers,
    setResolvedTransfers,
    orderedPOs,
    setOrderedPOs,
    setAuditLog,
    agentEnabled,
    setAgentEnabled,
    agentRules,
    setAgentRules,
    setAgentLogs,
    setStatusMessage,
    buildNetworkSnapshot,
  } = params;

  const [isRunningCommand, setIsRunningCommand] = useState(false);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [lastCommandNote, setLastCommandNote] = useState<string | null>(null);

  const runAutopilotEvaluation = (
    targetBatches: InventoryBatch[],
    targetDay: number,
    rulesToRun: AgentRule[],
    currentResolved: Record<string, ResolvedTransferRecord>,
    currentOrders: Record<string, OrderedProcurementRecord>,
    extraLogs: AgentLogEntry[] = [],
  ) => {
    const result = evaluateAgentAutomation({
      facilities,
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

    const combinedLogs = [...result.newLogs, ...extraLogs];
    if (combinedLogs.length > 0) {
      setAgentLogs((prev) => [...combinedLogs, ...prev]);
      const auditAdditions: AuditLogEntry[] = combinedLogs.map((l) => ({
        id: `AUD-${l.id}`,
        timestamp: l.timestamp,
        actor: 'Supply Agent',
        actionType: l.actionSummary.includes('ordered') ? 'procurement_approved' : 'transfer_approved',
        summary: l.actionSummary,
      }));
      setAuditLog((prev) => [...auditAdditions, ...prev]);
      setStatusMessage(`${combinedLogs.length} action(s) completed.`);
    }

    return { ...result, combinedLogs };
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
          ? `Auto Mode ON · ${res.newLogs.length} action(s) run`
          : 'Auto Mode ON · Watching stock',
      );
    } else {
      setLastCommandNote('Auto Mode paused');
    }
  };

  const handleAdvanceDays = (days: number) => {
    const nextDay = simulatedDay + days;
    const consumedBatches = advanceInventoryByDays(
      batches,
      consumption,
      facilities,
      medicinesState,
      days,
    );
    const arrival = processOrderArrivals({
      batches: consumedBatches,
      orderedPOs,
      medicines: medicinesState,
      facilities,
      newDay: nextDay,
    });

    setSimulatedDay(nextDay);

    if (agentEnabled) {
      const res = runAutopilotEvaluation(
        arrival.updatedBatches,
        nextDay,
        agentRules,
        resolvedTransfers,
        arrival.remainingOrderedPOs,
        arrival.deliveryLogs,
      );
      setLastCommandNote(
        res.combinedLogs.length > 0
          ? `Day ${nextDay} · ${res.combinedLogs.length} update(s)`
          : `Day ${nextDay} · All safe`,
      );
    } else {
      setBatches(arrival.updatedBatches);
      setOrderedPOs(arrival.remainingOrderedPOs);
      if (arrival.deliveryLogs.length > 0) {
        setAgentLogs((prev) => [...arrival.deliveryLogs, ...prev]);
      }
      setLastCommandNote(
        arrival.deliveryLogs.length > 0
          ? `Day ${nextDay} · ${arrival.deliveryLogs.length} order(s) delivered`
          : `Day ${nextDay}`,
      );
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
        ? `${res.newLogs.length} action(s) executed`
        : 'All clinics within rules',
    );
  };

  const handleToggleRule = (ruleId: string) => {
    setAgentRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)),
    );
  };

  const handleAddRule = (rule: Omit<AgentRule, 'id'>) => {
    setAgentRules((prev) => [{ ...rule, id: nextUiId('RULE') }, ...prev]);
    setStatusMessage(`Added rule: ${rule.label}`);
  };

  const handleDeleteRule = (ruleId: string) => {
    setAgentRules((prev) => prev.filter((r) => r.id !== ruleId));
    setStatusMessage('Rule removed.');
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
      const rawText = await res.text();
      if (!rawText || !rawText.trim()) {
        throw new Error('Agent service returned an empty reply. Please tap Retry.');
      }
      let data: Partial<AgentCommandPlan> & { error?: string };
      try {
        data = JSON.parse(rawText) as Partial<AgentCommandPlan> & { error?: string };
      } catch {
        throw new Error('Agent service reply could not be read. Please tap Retry.');
      }
      if (!res.ok) {
        throw new Error(data.error || 'Unable to process agent command.');
      }

      const plan = data as AgentCommandPlan;
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      let workingRules = [...agentRules];
      if (plan.newRules.length > 0) {
        const added: AgentRule[] = plan.newRules.map((nr) => ({
          id: nextUiId('RULE-AI'),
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
            facilities,
            medicinesState,
            days,
          );
          const arrival = processOrderArrivals({
            batches: workingBatches,
            orderedPOs: workingOrders,
            medicines: medicinesState,
            facilities: facilities,
            newDay: nextDay,
          });
          workingBatches = arrival.updatedBatches;
          workingOrders = arrival.remainingOrderedPOs;
          commandLogs.push(...arrival.deliveryLogs, {
            id: nextUiId('AGL-CMD'),
            timestamp: nowTime,
            simulatedDay: nextDay,
            source: 'command',
            actionSummary: `Simulated +${days}d (Day ${nextDay})`,
            reason: command,
          });
        } else if (act.type === 'dispatch_transfer') {
          const liveForecasts = computeCellForecasts(
            facilities,
            medicinesState,
            workingBatches,
            consumption,
          );
          const liveProposals = generateTransferProposals(facilities, medicinesState, liveForecasts);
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
              nextUiId('cmd'),
            );
            if (movedQty > 0) {
              workingBatches = updatedBatches;
              workingResolved[prop.id] = {
                proposalSnapshot: prop,
                status: 'dispatched',
                qty: movedQty,
                actor: 'Agent Command',
                updatedAt: nowTime,
              };
              commandLogs.push({
                id: nextUiId('AGL-CMD'),
                timestamp: nowTime,
                simulatedDay: nextDay,
                source: 'command',
                actionSummary: `Sent ${movedQty} ${prop.unit} · ${prop.medicineName} (${prop.fromFacilityCode} → ${prop.toFacilityCode})`,
                reason: command,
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
              approvedBy: 'Agent Command',
              updatedAt: nowTime,
              expectedDeliveryDay: nextDay + med.leadTimeDays,
              deliveryFacilityId: facilities[1]?.id,
            };
            commandLogs.push({
              id: nextUiId('AGL-CMD'),
              timestamp: nowTime,
              simulatedDay: nextDay,
              source: 'command',
              actionSummary: `Ordered ${qty} ${med.unit} · ${med.name}`,
              reason: command,
            });
          }
        }
      }

      setAgentEnabled(nextAutopilotState);
      setSimulatedDay(nextDay);

      if (nextAutopilotState) {
        const autoRes = evaluateAgentAutomation({
          facilities: facilities,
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

  return {
    isRunningCommand,
    commandError,
    lastCommandNote,
    setLastCommandNote,
    setCommandError,
    handleToggleAgentMode,
    handleAdvanceDays,
    handleRunRulesNow,
    handleToggleRule,
    handleAddRule,
    handleDeleteRule,
    handleSendAgentCommand,
  };
}
