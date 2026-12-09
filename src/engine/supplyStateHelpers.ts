import type {
  AIDecisionBrief,
  AgentCommandPlan,
  InventoryBatch,
  OrderedProcurementRecord,
  ProcurementRecommendation,
  ResolvedTransferRecord,
  TransferProposal,
} from '../types/supply';

let uiSeq = 0;

export function nextUiId(prefix: string): string {
  uiSeq += 1;
  return `${prefix}-${Date.now()}-${uiSeq}`;
}

export async function readJsonSafely<T>(
  res: Response,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const raw = await res.text();
  if (!raw || !raw.trim()) {
    return { ok: false, error: 'AI service did not send data back. Please tap Retry.' };
  }
  try {
    const parsed = JSON.parse(raw) as T & { error?: string };
    if (!res.ok) {
      return { ok: false, error: parsed?.error || 'AI service is temporarily busy. Please tap Retry.' };
    }
    return { ok: true, data: parsed };
  } catch {
    if (raw.includes('Starting Server') || raw.trimStart().startsWith('<')) {
      return {
        ok: false,
        error: 'Server is warming up or AI gateway is temporarily busy. Please tap Retry in a few seconds.',
      };
    }
    return { ok: false, error: 'AI service returned an unreadable response. Please tap Retry.' };
  }
}

export function applyBarcodeScanToBatches(
  batches: InventoryBatch[],
  entry: {
    facilityId: string;
    medicineId: string;
    lotNumber: string;
    deltaUnits: number;
  },
): InventoryBatch[] {
  const idx = batches.findIndex(
    (b) =>
      b.facilityId === entry.facilityId &&
      b.medicineId === entry.medicineId &&
      b.lotNumber === entry.lotNumber,
  );
  if (idx >= 0) {
    return batches.map((b, i) =>
      i === idx ? { ...b, quantity: Math.max(0, b.quantity + entry.deltaUnits) } : b,
    );
  }
  return [
    ...batches,
    {
      id: nextUiId('SCAN'),
      facilityId: entry.facilityId,
      medicineId: entry.medicineId,
      lotNumber: entry.lotNumber,
      quantity: Math.max(1, entry.deltaUnits),
      daysUntilExpiry: 120,
    },
  ];
}

export function mergeTransfersWithOverrides(
  baseProposals: TransferProposal[],
  resolvedTransfers: Record<string, ResolvedTransferRecord>,
): TransferProposal[] {
  const merged = baseProposals.map((p) => {
    const override = resolvedTransfers[p.id];
    return override
      ? {
          ...p,
          recommendedQty: override.qty,
          status: override.status,
          authorizedBy: override.actor,
          updatedAt: override.updatedAt,
        }
      : p;
  });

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
}

export function mergeProcurementWithOverrides(
  plan: ProcurementRecommendation[],
  orderedPOs: Record<string, OrderedProcurementRecord>,
): ProcurementRecommendation[] {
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
      expectedDeliveryDay: override.expectedDeliveryDay,
    };
  });
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  payload: unknown,
  timeoutMs = 25_000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const parsed = await readJsonSafely<T>(res);
    if (!parsed.ok) throw new Error(parsed.error);
    return parsed.data;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('AI request took too long to respond. Please tap Retry.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAiDecisionBrief(
  scenarioLabel: string,
  snapshot: unknown,
): Promise<AIDecisionBrief> {
  return fetchJsonWithTimeout<AIDecisionBrief>('/api/ai/decision-brief', {
    scenarioLabel,
    snapshot,
  });
}

export async function fetchAiQuestionAnswer(
  question: string,
  scenarioLabel: string,
  snapshot: unknown,
): Promise<string> {
  const data = await fetchJsonWithTimeout<{ answer?: string }>('/api/ai/ask', {
    question,
    scenarioLabel,
    snapshot,
  });
  return data.answer ?? '';
}

export async function fetchAiAgentCommand(
  command: string,
  snapshot: unknown,
): Promise<AgentCommandPlan> {
  return fetchJsonWithTimeout<AgentCommandPlan>('/api/ai/agent-command', {
    command,
    snapshot,
  });
}
