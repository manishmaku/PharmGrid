import type {
  AgentLogEntry,
  AgentRule,
  CellForecast,
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
  OrderedProcurementRecord,
  ProcurementRecommendation,
  ResolvedTransferRecord,
  TransferProposal,
} from '../types/supply';
import {
  applyTransferToBatches,
  computeCellForecasts,
  generateProcurementPlan,
  generateTransferProposals,
} from './supplyEngine';

let agentSeqCounter = 0;
function nextAgentStepId(prefix: string): string {
  agentSeqCounter += 1;
  return `${prefix}-${Date.now()}-${agentSeqCounter}`;
}

export function createDefaultAgentRules(): AgentRule[] {
  return [
    {
      id: 'RULE-SHARE-LOW',
      label: 'Share stock below 6d',
      medicineId: 'ALL',
      triggerDaysLeft: 6,
      policy: 'auto_transfer',
      enabled: true,
    },
    {
      id: 'RULE-REORDER-DEFICIT',
      label: 'Auto-order below 14d',
      medicineId: 'ALL',
      triggerDaysLeft: 14,
      policy: 'auto_order',
      enabled: true,
    },
    {
      id: 'RULE-INSULIN-GUARD',
      label: 'Insulin 100U/mL below 8d',
      medicineId: 'MED-Z',
      triggerDaysLeft: 8,
      policy: 'transfer_then_order',
      orderQuantityOverride: 80,
      enabled: true,
    },
  ];
}

/**
 * Simulates `days` passing across all facilities:
 * - Consumes dailyBurnRate * days from oldest-expiry batches first (FEFO)
 * - Decrements daysUntilExpiry by `days`
 * - Drops depleted or expired batches cleanly
 */
export function advanceInventoryByDays(
  batches: InventoryBatch[],
  consumption: ConsumptionRecord[],
  facilities: Facility[],
  medicines: Medicine[],
  days: number,
): InventoryBatch[] {
  const safeDays = Math.max(1, Math.min(30, Math.floor(days)));
  const consMap = new Map<string, number>();
  for (const c of consumption) {
    consMap.set(`${c.facilityId}::${c.medicineId}`, c.dailyBurnRate);
  }

  const nextBatches: InventoryBatch[] = [];

  for (const med of medicines) {
    for (const fac of facilities) {
      const burn = consMap.get(`${fac.id}::${med.id}`) ?? 1;
      let toConsume = Math.round(burn * safeDays);

      const cellBatches = batches
        .filter((b) => b.facilityId === fac.id && b.medicineId === med.id && b.quantity > 0)
        .map((b) => ({ ...b }))
        .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

      for (const batch of cellBatches) {
        const used = Math.min(batch.quantity, toConsume);
        batch.quantity -= used;
        toConsume -= used;
        batch.daysUntilExpiry -= safeDays;

        if (batch.quantity > 0 && batch.daysUntilExpiry > 0) {
          nextBatches.push(batch);
        }
      }
    }
  }

  return nextBatches;
}

/**
 * Delivers any placed supplier purchase orders whose `expectedDeliveryDay <= newDay`
 * directly into clinic inventory batches, clearing delivered POs so future reorders work.
 */
export function processOrderArrivals(params: {
  batches: InventoryBatch[];
  orderedPOs: Record<string, OrderedProcurementRecord>;
  medicines: Medicine[];
  facilities: Facility[];
  newDay: number;
}): {
  updatedBatches: InventoryBatch[];
  remainingOrderedPOs: Record<string, OrderedProcurementRecord>;
  deliveryLogs: AgentLogEntry[];
} {
  const { orderedPOs, medicines, facilities, newDay } = params;
  const updatedBatches = params.batches.map((b) => ({ ...b }));
  const remainingOrderedPOs: Record<string, OrderedProcurementRecord> = {};
  const deliveryLogs: AgentLogEntry[] = [];
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  for (const [poId, order] of Object.entries(orderedPOs)) {
    const medId = poId.replace(/^PO-/, '');
    const med = medicines.find((m) => m.id === medId);

    if (
      order.status === 'ordered' &&
      typeof order.expectedDeliveryDay === 'number' &&
      newDay >= order.expectedDeliveryDay &&
      med
    ) {
      const targetFac =
        facilities.find((f) => f.id === order.deliveryFacilityId) ?? facilities[1] ?? facilities[0];

      if (targetFac) {
        updatedBatches.push({
          id: nextAgentStepId(`DELIV-${med.id}`),
          facilityId: targetFac.id,
          medicineId: med.id,
          lotNumber: `SUP-${newDay}-${med.id.replace('MED-', '')}`,
          quantity: order.qty,
          daysUntilExpiry: 180,
        });
        deliveryLogs.push({
          id: nextAgentStepId('AGL-DELIV'),
          timestamp: nowTime,
          simulatedDay: newDay,
          source: 'autopilot',
          actionSummary: `Delivered ${order.qty} ${med.unit} of ${med.name} → ${targetFac.code}`,
          reason: `Day ${newDay} arrival`,
        });
        continue;
      }
    }

    remainingOrderedPOs[poId] = order;
  }

  return { updatedBatches, remainingOrderedPOs, deliveryLogs };
}

export interface AutopilotRunResult {
  updatedBatches: InventoryBatch[];
  newResolvedTransfers: Record<string, ResolvedTransferRecord>;
  newOrderedPOs: Record<string, OrderedProcurementRecord>;
  newLogs: AgentLogEntry[];
}

export function evaluateAgentAutomation(params: {
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  consumption: ConsumptionRecord[];
  rules: AgentRule[];
  existingResolvedTransfers: Record<string, ResolvedTransferRecord>;
  existingOrderedPOs: Record<string, OrderedProcurementRecord>;
  simulatedDay: number;
}): AutopilotRunResult {
  const {
    facilities,
    medicines,
    consumption,
    rules,
    existingResolvedTransfers,
    existingOrderedPOs,
    simulatedDay,
  } = params;

  let workingBatches = params.batches.map((b) => ({ ...b }));
  const newResolvedTransfers: Record<string, ResolvedTransferRecord> = {
    ...existingResolvedTransfers,
  };
  const newOrderedPOs: Record<string, OrderedProcurementRecord> = {
    ...existingOrderedPOs,
  };
  const newLogs: AgentLogEntry[] = [];
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const activeRules = rules.filter((r) => r.enabled);
  if (activeRules.length === 0) {
    return { updatedBatches: workingBatches, newResolvedTransfers, newOrderedPOs, newLogs };
  }

  let stepSeq = 0;

  const forecastsAfterCheck1: CellForecast[] = computeCellForecasts(
    facilities,
    medicines,
    workingBatches,
    consumption,
  );
  const transferProposals: TransferProposal[] = generateTransferProposals(
    facilities,
    medicines,
    forecastsAfterCheck1,
  );

  for (const proposal of transferProposals) {
    if (newResolvedTransfers[proposal.id]) continue;

    const matchingRule = activeRules.find(
      (r) =>
        (r.medicineId === 'ALL' || r.medicineId === proposal.medicineId) &&
        (r.policy === 'auto_transfer' || r.policy === 'transfer_then_order') &&
        proposal.destDaysCoverBefore <= r.triggerDaysLeft,
    );

    if (!matchingRule) continue;

    stepSeq += 1;
    const { updatedBatches, movedQty } = applyTransferToBatches(
      workingBatches,
      proposal,
      proposal.recommendedQty,
      nextAgentStepId(`auto-${stepSeq}`),
    );

    if (movedQty > 0) {
      workingBatches = updatedBatches;
      newResolvedTransfers[proposal.id] = {
        proposalSnapshot: proposal,
        status: 'dispatched',
        qty: movedQty,
        actor: 'Supply Agent',
        updatedAt: nowTime,
      };
      newLogs.push({
        id: nextAgentStepId('AGL'),
        timestamp: nowTime,
        simulatedDay,
        source: 'autopilot',
        actionSummary: `Sent ${movedQty} ${proposal.unit} · ${proposal.medicineName} (${proposal.fromFacilityCode} → ${proposal.toFacilityCode})`,
        reason: `${proposal.destDaysCoverBefore}d left`,
      });
    }
  }

  const forecastsAfterTransfers = computeCellForecasts(
    facilities,
    medicines,
    workingBatches,
    consumption,
  );
  const resolvedList = Object.entries(newResolvedTransfers).map(([, rec]) => ({
    ...rec.proposalSnapshot,
    status: rec.status,
  }));
  const updatedProposals = generateTransferProposals(facilities, medicines, forecastsAfterTransfers);
  const combinedTransfers = [...updatedProposals, ...resolvedList];

  const procurementList: ProcurementRecommendation[] = generateProcurementPlan(
    facilities,
    medicines,
    forecastsAfterTransfers,
    combinedTransfers,
  );

  for (const med of medicines) {
    const poId = `PO-${med.id}`;
    if (newOrderedPOs[poId]) continue;

    const medCells = forecastsAfterTransfers.filter((f) => f.medicineId === med.id);
    const totalStock = medCells.reduce((s, c) => s + c.totalUnits, 0);
    const totalBurn = medCells.reduce((s, c) => s + c.dailyBurnRate, 0);
    const networkDays = totalBurn > 0 ? Number((totalStock / totalBurn).toFixed(1)) : 999;
    const lowestCellDays = Math.min(...medCells.map((c) => c.daysOfCover));
    const lowestCell = [...medCells].sort((a, b) => a.daysOfCover - b.daysOfCover)[0];

    const existingPO = procurementList.find((p) => p.medicineId === med.id);

    const matchingOrderRule = activeRules.find((r) => {
      if (r.medicineId !== 'ALL' && r.medicineId !== med.id) return false;
      if (r.policy !== 'auto_order' && r.policy !== 'transfer_then_order') return false;
      if (r.medicineId !== 'ALL') {
        return lowestCellDays <= r.triggerDaysLeft || networkDays <= r.triggerDaysLeft;
      }
      return networkDays <= r.triggerDaysLeft && Boolean(existingPO);
    });

    if (!matchingOrderRule) continue;

    if (
      matchingOrderRule.policy === 'transfer_then_order' &&
      lowestCellDays > matchingOrderRule.triggerDaysLeft &&
      networkDays > matchingOrderRule.triggerDaysLeft
    ) {
      continue;
    }

    const orderQty =
      matchingOrderRule.orderQuantityOverride && matchingOrderRule.orderQuantityOverride >= 10
        ? matchingOrderRule.orderQuantityOverride
        : existingPO?.recommendedOrderQty ?? med.minOrderQty;

    stepSeq += 1;
    newOrderedPOs[poId] = {
      status: 'ordered',
      qty: orderQty,
      approvedBy: 'Supply Agent',
      updatedAt: nowTime,
      expectedDeliveryDay: simulatedDay + med.leadTimeDays,
      deliveryFacilityId: lowestCell?.facilityId ?? facilities[1]?.id,
    };

    newLogs.push({
      id: nextAgentStepId('AGL'),
      timestamp: nowTime,
      simulatedDay,
      source: 'autopilot',
      actionSummary: `Auto-ordered ${orderQty} ${med.unit} · ${med.name}`,
      reason: `${networkDays}d network left`,
    });
  }

  return {
    updatedBatches: workingBatches,
    newResolvedTransfers,
    newOrderedPOs,
    newLogs,
  };
}
