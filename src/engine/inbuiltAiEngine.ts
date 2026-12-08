import type {
  AIDecisionBrief,
  AgentLogEntry,
  AuditLogEntry,
  CellForecast,
  ExpiryRiskItem,
  Facility,
  Medicine,
  ProcurementRecommendation,
  TransferProposal,
} from '../types/supply';

export interface InbuiltActivityDigest {
  headline: string;
  latestActionLabel: string;
  actionCount: number;
}

/**
 * In-app AI activity digest builder: summarizes the most recent user/agent action
 * alongside urgent stock decisions in one ultra-short headline linking to the AI tab.
 */
export function buildInbuiltActivityDigest(params: {
  auditLog: AuditLogEntry[];
  agentLogs: AgentLogEntry[];
  forecasts: CellForecast[];
  transfers: TransferProposal[];
  procurement: ProcurementRecommendation[];
  aiBrief: AIDecisionBrief | null;
}): InbuiltActivityDigest {
  const { auditLog, agentLogs, forecasts, transfers, procurement, aiBrief } = params;

  const urgentCells = forecasts.filter((f) => f.riskLevel === 'critical').length;
  const pendingTransfers = transfers.filter((t) => t.status === 'proposed').length;
  const pendingOrders = procurement.filter((p) => p.status === 'recommended').length;
  const totalNeedsAction = urgentCells + pendingTransfers + pendingOrders;

  const latestAgent = agentLogs[0];
  const latestAudit = auditLog[0];

  const latestActionLabel = latestAgent
    ? `${latestAgent.actionSummary} · ${latestAgent.timestamp}`
    : latestAudit
      ? `${latestAudit.summary} · ${latestAudit.timestamp}`
      : `${urgentCells} low · ${pendingTransfers} share · ${pendingOrders} order`;

  if (aiBrief?.headline) {
    return {
      headline: aiBrief.headline,
      latestActionLabel,
      actionCount: totalNeedsAction,
    };
  }

  const headline =
    latestAgent || latestAudit
      ? `Latest: ${latestAgent?.actionSummary ?? latestAudit?.summary}`
      : `${totalNeedsAction} actions queued across clinics`;

  return {
    headline,
    latestActionLabel,
    actionCount: totalNeedsAction,
  };
}

/**
 * Builds a plain-text / CSV shift handover summary ready for 1-click download.
 */
export function buildShiftHandoverReport(params: {
  simulatedDay: number;
  facilities: Facility[];
  medicines: Medicine[];
  forecasts: CellForecast[];
  expiryRisks: ExpiryRiskItem[];
  transfers: TransferProposal[];
  procurement: ProcurementRecommendation[];
  auditLog: AuditLogEntry[];
}): string {
  const {
    simulatedDay,
    facilities,
    medicines,
    forecasts,
    expiryRisks,
    transfers,
    procurement,
    auditLog,
  } = params;

  const facMap = new Map(facilities.map((f) => [f.id, f.code]));
  const medMap = new Map(medicines.map((m) => [m.id, m.name]));

  const lines: string[] = [
    `PHARMGRID SHIFT HANDOVER · DAY ${simulatedDay}`,
    `Generated: ${new Date().toISOString()}`,
    '',
    'URGENT STOCKOUTS (<= 5 DAYS)',
  ];

  const critical = forecasts.filter((f) => f.riskLevel === 'critical');
  if (critical.length === 0) {
    lines.push('- None');
  } else {
    for (const c of critical) {
      lines.push(
        `- ${medMap.get(c.medicineId) ?? c.medicineId} @ ${facMap.get(c.facilityId) ?? c.facilityId}: ${c.totalUnits} left (${c.daysOfCover}d)`,
      );
    }
  }

  lines.push('', 'EXPIRING AT RISK');
  const waste = expiryRisks.filter((e) => e.projectedWasteUnits > 0);
  if (waste.length === 0) {
    lines.push('- None');
  } else {
    for (const w of waste) {
      lines.push(
        `- ${w.medicineName} @ ${w.facilityCode}: ${w.projectedWasteUnits} ${w.unit} unused (${w.daysUntilExpiry}d left)`,
      );
    }
  }

  lines.push('', 'CLINIC TRANSFERS');
  if (transfers.length === 0) {
    lines.push('- None');
  } else {
    for (const t of transfers) {
      lines.push(
        `- [${t.status.toUpperCase()}] ${t.medicineName}: ${t.recommendedQty} ${t.unit} (${t.fromFacilityCode} -> ${t.toFacilityCode})`,
      );
    }
  }

  lines.push('', 'NEW ORDERS');
  if (procurement.length === 0) {
    lines.push('- None');
  } else {
    for (const p of procurement) {
      lines.push(
        `- [${p.status.toUpperCase()}] ${p.medicineName}: ${p.recommendedOrderQty} ${p.unit} (${p.leadTimeDays}d delivery)`,
      );
    }
  }

  if (auditLog.length > 0) {
    lines.push('', 'RECENT ACTIONS');
    for (const a of auditLog.slice(0, 8)) {
      lines.push(`- ${a.timestamp} · ${a.summary}`);
    }
  }

  return lines.join('\n');
}
