import { useMemo, useState } from 'react';
import {
  SCENARIO_PRESETS,
  applyTransferToBatches,
  computeCellForecasts,
  computeExpiryRisks,
  computeSummary,
  generateProcurementPlan,
  generateTransferProposals,
} from '../engine/supplyEngine';
import {
  createCustomClinicEntities,
  createCustomMedicineEntities,
  resolveScenarioPresetState,
  serializeNetworkSnapshot,
} from '../engine/supplyActions';
import {
  SEASON_PROFILES,
  applySeasonalDemandShifts,
  buildWeatherColdChainReport,
  filterRecalledBatches,
  parseScannedBarcode,
} from '../engine/weatherDemandEngine';
import { createDefaultAgentRules } from '../engine/agentEngine';
import { parseInventoryImport } from '../engine/csvImport';
import { clearSupplyState, loadSupplyState } from '../store/supplyStore';
import {
  applyBarcodeScanToBatches,
  mergeProcurementWithOverrides,
  mergeTransfersWithOverrides,
  nextUiId,
} from '../engine/supplyStateHelpers';
import { useCloudWorkspace } from './useCloudWorkspace';
import { useUndoHistory } from './useUndoHistory';
import { useDebouncedSupplyStorage } from './useDebouncedSupplyStorage';
import { useSupplyAi } from './useSupplyAi';
import type {
  AgentLogEntry,
  AgentRule,
  AuditLogEntry,
  ConsumptionRecord,
  Facility,
  InventoryBatch,
  Medicine,
  OrderedProcurementRecord,
  ResolvedTransferRecord,
  SeasonCondition,
  StorageCondition,
  SupplierSplitRatio,
} from '../types/supply';

export { nextUiId };

export function useSupplyState() {
  const initial = useMemo(() => loadSupplyState(), []);

  const [scenarioId, setScenarioId] = useState<string>(initial.scenarioId);
  const [seasonId, setSeasonId] = useState<SeasonCondition>(initial.seasonId ?? 'monsoon');
  const [simulatedDay, setSimulatedDay] = useState<number>(initial.simulatedDay ?? 0);
  const [globalSafetyBufferDays, setGlobalSafetyBufferDays] = useState<number>(
    initial.globalSafetyBufferDays ?? 14,
  );
  const [recalledLotNumbers, setRecalledLotNumbers] = useState<string[]>(
    initial.recalledLotNumbers ?? [],
  );
  const [supplierSplits, setSupplierSplits] = useState<Record<string, SupplierSplitRatio>>(
    initial.supplierSplits ?? {},
  );
  const [facilitiesState, setFacilitiesState] = useState<Facility[]>(
    initial.facilities ?? resolveScenarioPresetState('baseline').facilities,
  );
  const [batches, setBatches] = useState<InventoryBatch[]>(initial.batches);
  const [consumption, setConsumption] = useState<ConsumptionRecord[]>(initial.consumption);
  const [medicinesState, setMedicinesState] = useState<Medicine[]>(initial.medicines);
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(50);

  const [resolvedTransfers, setResolvedTransfers] = useState<Record<string, ResolvedTransferRecord>>(
    initial.resolvedTransfers,
  );
  const [orderedPOs, setOrderedPOs] = useState<Record<string, OrderedProcurementRecord>>(
    initial.orderedPOs,
  );
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(initial.auditLog);

  const [agentEnabled, setAgentEnabled] = useState<boolean>(Boolean(initial.agentEnabled));
  const [agentRules, setAgentRules] = useState<AgentRule[]>(
    initial.agentRules ?? createDefaultAgentRules(),
  );
  const [agentLogs, setAgentLogs] = useState<AgentLogEntry[]>(initial.agentLogs ?? []);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const { undoSnapshot, queueUndoSnapshot, dismissUndoSnapshot } = useUndoHistory();

  const cloud = useCloudWorkspace({
    getSnapshotForSeed: () => ({
      name: 'Shared Clinic Network',
      seasonId,
      simulatedDay,
      globalSafetyBufferDays,
      agentEnabled,
      facilities: facilitiesState,
      medicines: medicinesState,
      batches,
      consumption,
    }),
    applyRemoteWorkspace: (ws) => {
      setSeasonId(ws.seasonId);
      setSimulatedDay(ws.simulatedDay);
      setGlobalSafetyBufferDays(ws.globalSafetyBufferDays);
      setAgentEnabled(ws.agentEnabled);
    },
    applyRemoteFacilities: (items) => setFacilitiesState(items),
    applyRemoteMedicines: (items) => setMedicinesState(items),
    applyRemoteBatches: (items, recalled) => {
      setBatches(items);
      setRecalledLotNumbers(recalled);
    },
    applyRemoteConsumption: (rates) => setConsumption(rates),
    applyRemoteAuditLogs: (logs) => {
      if (logs.length > 0) setAuditLog(logs);
    },
  });

  const persistedPayload = useMemo(
    () => ({
      schemaVersion: 1 as const,
      scenarioId,
      seasonId,
      simulatedDay,
      globalSafetyBufferDays,
      recalledLotNumbers,
      supplierSplits,
      facilities: facilitiesState,
      batches,
      consumption,
      medicines: medicinesState,
      resolvedTransfers,
      orderedPOs,
      auditLog,
      agentEnabled,
      agentRules,
      agentLogs,
    }),
    [
      scenarioId,
      seasonId,
      simulatedDay,
      globalSafetyBufferDays,
      recalledLotNumbers,
      supplierSplits,
      facilitiesState,
      batches,
      consumption,
      medicinesState,
      resolvedTransfers,
      orderedPOs,
      auditLog,
      agentEnabled,
      agentRules,
      agentLogs,
    ],
  );
  useDebouncedSupplyStorage(persistedPayload, 250);

  const effectiveMedicines = useMemo(
    () => medicinesState.map((m) => ({ ...m, safetyBufferDays: globalSafetyBufferDays })),
    [medicinesState, globalSafetyBufferDays],
  );

  const activeBatches = useMemo(
    () => filterRecalledBatches(batches, recalledLotNumbers),
    [batches, recalledLotNumbers],
  );

  const forecasts = useMemo(
    () => computeCellForecasts(facilitiesState, effectiveMedicines, activeBatches, consumption),
    [facilitiesState, effectiveMedicines, activeBatches, consumption],
  );

  const expiryRisks = useMemo(
    () => computeExpiryRisks(facilitiesState, effectiveMedicines, forecasts),
    [facilitiesState, effectiveMedicines, forecasts],
  );

  const transfers = useMemo(
    () =>
      mergeTransfersWithOverrides(
        generateTransferProposals(facilitiesState, effectiveMedicines, forecasts, { maxDistanceKm }),
        resolvedTransfers,
      ),
    [facilitiesState, effectiveMedicines, forecasts, resolvedTransfers, maxDistanceKm],
  );

  const procurement = useMemo(
    () =>
      mergeProcurementWithOverrides(
        generateProcurementPlan(facilitiesState, effectiveMedicines, forecasts, transfers),
        orderedPOs,
      ),
    [facilitiesState, effectiveMedicines, forecasts, transfers, orderedPOs],
  );

  const summary = useMemo(
    () => computeSummary(forecasts, expiryRisks, transfers, procurement),
    [forecasts, expiryRisks, transfers, procurement],
  );

  const weatherReport = useMemo(
    () =>
      buildWeatherColdChainReport({
        seasonId,
        facilities: facilitiesState,
        medicines: effectiveMedicines,
        batches,
        consumption,
        recalledLotNumbers,
      }),
    [seasonId, facilitiesState, effectiveMedicines, batches, consumption, recalledLotNumbers],
  );

  const activeScenario = SCENARIO_PRESETS.find((s) => s.id === scenarioId) ?? SCENARIO_PRESETS[0];

  const buildNetworkSnapshot = () =>
    serializeNetworkSnapshot({
      facilities: facilitiesState,
      medicines: effectiveMedicines,
      forecasts,
      expiryRisks,
      transfers,
      procurement,
    });

  const { aiBrief, isLoadingBrief, briefError, resetAiState, requestAIAnalysis, askQuestion } =
    useSupplyAi(
      () => `${activeScenario.label} · ${weatherReport.seasonLabel}`,
      buildNetworkSnapshot,
      setStatusMessage,
    );

  const appendAuditEntry = (
    actor: string,
    actionType: AuditLogEntry['actionType'],
    summaryText: string,
  ) => {
    const entry: AuditLogEntry = {
      id: nextUiId('AUD'),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      actor,
      actionType,
      summary: summaryText,
    };
    setAuditLog((prev) => [entry, ...prev]);
    cloud.pushAuditEntry(entry, simulatedDay);
  };

  const handleSetSafetyBufferDays = (days: number) => {
    setGlobalSafetyBufferDays(days);
    cloud.pushWorkspacePatch({ globalSafetyBufferDays: days });
  };

  const handleUndoLastAction = () => {
    if (!undoSnapshot) return;
    setBatches(undoSnapshot.batches);
    setResolvedTransfers(undoSnapshot.resolvedTransfers);
    setOrderedPOs(undoSnapshot.orderedPOs);
    setAuditLog(undoSnapshot.auditLog);
    setStatusMessage(`Undid: ${undoSnapshot.label}`);
    dismissUndoSnapshot();
  };

  const applyScenarioPreset = (newScenarioId: string) => {
    setScenarioId(newScenarioId);
    const next = resolveScenarioPresetState(newScenarioId);
    setFacilitiesState(next.facilities);
    setMedicinesState(next.medicines);
    setBatches(next.batches);
    setConsumption(next.consumption);
    setResolvedTransfers({});
    setOrderedPOs({});
    setRecalledLotNumbers([]);
    setSupplierSplits({});
    dismissUndoSnapshot();

    if (next.isBaseline) {
      clearSupplyState();
      setSeasonId('monsoon');
      setGlobalSafetyBufferDays(14);
      setAgentEnabled(false);
      setAgentRules(createDefaultAgentRules());
      setAuditLog([]);
    }

    setSimulatedDay(0);
    setAgentLogs([]);
    resetAiState();
    const presetLabel = SCENARIO_PRESETS.find((p) => p.id === newScenarioId)?.label ?? newScenarioId;
    setStatusMessage(`Loaded: ${presetLabel}`);
  };

  const handleSelectSeasonAndApply = (nextSeason: SeasonCondition, applyDemand: boolean) => {
    setSeasonId(nextSeason);
    cloud.pushWorkspacePatch({ seasonId: nextSeason });
    if (!applyDemand) {
      setStatusMessage(`Weather: ${SEASON_PROFILES[nextSeason].label}`);
      return;
    }
    const baseConsumption = resolveScenarioPresetState('baseline').consumption;
    const shifted = applySeasonalDemandShifts(baseConsumption, nextSeason);
    setConsumption(shifted);
    for (const c of shifted) {
      cloud.pushConsumptionChange(c.facilityId, c.medicineId, c.dailyBurnRate);
    }
    appendAuditEntry(
      'Weather AI',
      'simulation_updated',
      `Applied ${SEASON_PROFILES[nextSeason].label} seasonal demand shifts`,
    );
    setStatusMessage(`Applied ${SEASON_PROFILES[nextSeason].label} demand forecast`);
  };

  const handleToggleRecallLot = (lotNumber: string) => {
    const isCurrentlyRecalled = recalledLotNumbers.includes(lotNumber);
    setRecalledLotNumbers((prev) =>
      isCurrentlyRecalled ? prev.filter((l) => l !== lotNumber) : [lotNumber, ...prev],
    );
    for (const b of batches) {
      if (b.lotNumber === lotNumber) {
        cloud.pushBatchQty(b.id, { recalled: !isCurrentlyRecalled });
      }
    }
    const actionLabel = isCurrentlyRecalled ? `Cleared recall for ${lotNumber}` : `Recalled cold-chain lot ${lotNumber}`;
    appendAuditEntry('Fridge Alert', 'simulation_updated', actionLabel);
    setStatusMessage(actionLabel);
  };

  const handleSetSupplierSplit = (poId: string, ratio: SupplierSplitRatio) => {
    setSupplierSplits((prev) => ({ ...prev, [poId]: ratio }));
  };

  const handleScanBarcode = (rawCode: string): { ok: true; summary: string } | { ok: false; error: string } => {
    const parsed = parseScannedBarcode(rawCode, batches);
    if (!parsed.ok) return parsed;
    const { entry } = parsed;
    const med = effectiveMedicines.find((m) => m.id === entry.medicineId);
    const fac = facilitiesState.find((f) => f.id === entry.facilityId);
    if (!med || !fac) {
      return { ok: false, error: 'Barcode clinic or medicine not found.' };
    }

    queueUndoSnapshot(
      `Scanned ${entry.lotNumber} (${entry.deltaUnits > 0 ? `+${entry.deltaUnits}` : entry.deltaUnits})`,
      { batches, resolvedTransfers, orderedPOs, auditLog },
    );
    const updatedList = applyBarcodeScanToBatches(batches, entry);
    setBatches(updatedList);
    const touched = updatedList.find(
      (b) => b.facilityId === entry.facilityId && b.medicineId === entry.medicineId && b.lotNumber === entry.lotNumber,
    );
    if (touched) {
      cloud.pushBatchChange(touched, recalledLotNumbers.includes(touched.lotNumber));
    }

    const summaryText = `QR ${entry.lotNumber}: ${entry.deltaUnits > 0 ? `+${entry.deltaUnits}` : entry.deltaUnits} ${med.unit} @ ${fac.code}`;
    appendAuditEntry('QR Scanner', 'simulation_updated', summaryText);
    setStatusMessage(summaryText);
    return { ok: true, summary: summaryText };
  };

  const handleImportInventory = (rawText: string): { ok: true; count: number } | { ok: false; error: string } => {
    const result = parseInventoryImport(rawText, facilitiesState, effectiveMedicines);
    if (!result.ok) return result;
    setBatches(result.batches);
    setResolvedTransfers({});
    setOrderedPOs({});
    setRecalledLotNumbers([]);
    dismissUndoSnapshot();
    setSimulatedDay(0);
    setStatusMessage(`Imported ${result.count} stock rows.`);
    return { ok: true, count: result.count };
  };

  const handleAddMedicine = (input: {
    nameWithDosage: string;
    unit: string;
    storage: StorageCondition;
    initialStockPerClinic: number;
    dailyUsePerClinic: number;
  }) => {
    if (!input.nameWithDosage.trim()) return;
    const created = createCustomMedicineEntities(
      { ...input, safetyBufferDays: globalSafetyBufferDays },
      facilitiesState,
    );
    setMedicinesState((prev) => [...prev, created.medicine]);
    setBatches((prev) => [...prev, ...created.batches]);
    setConsumption((prev) => [...prev, ...created.consumption]);
    cloud.pushMedicineCreate(created.medicine, created.batches, created.consumption);
    setStatusMessage(`Added ${created.medicine.name}`);
  };

  const handleAddClinic = (input: { label: string; coldChainCapable: boolean }) => {
    if (!input.label.trim()) return;
    const created = createCustomClinicEntities(input, medicinesState);
    setFacilitiesState((prev) => [...prev, created.facility]);
    setBatches((prev) => [...prev, ...created.batches]);
    setConsumption((prev) => [...prev, ...created.consumption]);
    cloud.pushFacilityCreate(created.facility, created.batches, created.consumption);
    setStatusMessage(`Added ${created.facility.code}`);
  };

  const handleUpdateBatchQuantity = (batchId: string, newQty: number) => {
    setBatches((prev) => prev.map((b) => (b.id === batchId ? { ...b, quantity: newQty } : b)));
    cloud.pushBatchQty(batchId, { quantity: newQty });
  };

  const handleUpdateDailyBurn = (facilityId: string, medicineId: string, newBurn: number) => {
    setConsumption((prev) =>
      prev.map((c) =>
        c.facilityId === facilityId && c.medicineId === medicineId ? { ...c, dailyBurnRate: newBurn } : c,
      ),
    );
    cloud.pushConsumptionChange(facilityId, medicineId, newBurn);
  };

  const handleAuthorizeTransfer = (proposalId: string, finalQty: number) => {
    const proposal = transfers.find((t) => t.id === proposalId);
    if (!proposal || proposal.status !== 'proposed') return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const { updatedBatches, movedQty } = applyTransferToBatches(activeBatches, proposal, finalQty, nextUiId('trf'));
    if (movedQty <= 0) return;

    queueUndoSnapshot(`Sent ${movedQty} ${proposal.unit} · ${proposal.medicineName}`, {
      batches,
      resolvedTransfers,
      orderedPOs,
      auditLog,
    });
    setBatches(updatedBatches);
    for (const b of updatedBatches) {
      const prev = batches.find((old) => old.id === b.id);
      if (!prev || prev.quantity !== b.quantity) {
        cloud.pushBatchChange(b, recalledLotNumbers.includes(b.lotNumber));
      }
    }
    setResolvedTransfers((prev) => ({
      ...prev,
      [proposalId]: {
        proposalSnapshot: proposal,
        status: 'dispatched',
        qty: movedQty,
        actor: cloud.user?.displayName || 'Pharmacist',
        updatedAt: nowTime,
      },
    }));

    const logText = `Sent ${movedQty} ${proposal.unit} · ${proposal.medicineName} (${proposal.fromFacilityCode} → ${proposal.toFacilityCode})`;
    appendAuditEntry(cloud.user?.displayName || 'Pharmacist', 'transfer_approved', logText);
    setStatusMessage(logText);
  };

  const handleDeclineTransfer = (proposalId: string) => {
    const proposal = transfers.find((t) => t.id === proposalId);
    if (!proposal) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setResolvedTransfers((prev) => ({
      ...prev,
      [proposalId]: {
        proposalSnapshot: proposal,
        status: 'declined',
        qty: proposal.recommendedQty,
        actor: 'Pharmacist',
        updatedAt: nowTime,
      },
    }));

    const logText = `Skipped ${proposal.medicineName} (${proposal.fromFacilityCode} → ${proposal.toFacilityCode})`;
    appendAuditEntry(cloud.user?.displayName || 'Pharmacist', 'transfer_declined', logText);
    setStatusMessage(logText);
  };

  const handleApproveOrder = (poId: string, orderQty: number) => {
    const po = procurement.find((p) => p.id === poId);
    if (!po) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const split = supplierSplits[poId] ?? '100-0';

    queueUndoSnapshot(`Ordered ${orderQty} ${po.unit} · ${po.medicineName}`, {
      batches,
      resolvedTransfers,
      orderedPOs,
      auditLog,
    });
    setOrderedPOs((prev) => ({
      ...prev,
      [poId]: {
        status: 'ordered',
        qty: orderQty,
        approvedBy: cloud.user?.displayName || 'Director',
        updatedAt: nowTime,
        expectedDeliveryDay: simulatedDay + (split === '100-0' ? po.leadTimeDays : Math.max(2, po.leadTimeDays - 2)),
        deliveryFacilityId: po.primaryFacilityId,
      },
    }));

    const splitNote = split === '100-0' ? `${po.leadTimeDays}d` : `Split ${split}`;
    const logText = `Ordered ${orderQty} ${po.unit} · ${po.medicineName} (${splitNote})`;
    appendAuditEntry(cloud.user?.displayName || 'Director', 'procurement_approved', logText);
    setStatusMessage(logText);
  };

  return {
    facilities: facilitiesState,
    scenarioId,
    activeScenario,
    seasonId,
    weatherReport,
    recalledLotNumbers,
    supplierSplits,
    simulatedDay,
    setSimulatedDay,
    globalSafetyBufferDays,
    setGlobalSafetyBufferDays: handleSetSafetyBufferDays,
    batches,
    setBatches,
    consumption,
    medicinesState: effectiveMedicines,
    maxDistanceKm,
    setMaxDistanceKm,
    resolvedTransfers,
    setResolvedTransfers,
    orderedPOs,
    setOrderedPOs,
    auditLog,
    setAuditLog,
    agentEnabled,
    setAgentEnabled,
    agentRules,
    setAgentRules,
    agentLogs,
    setAgentLogs,
    statusMessage,
    setStatusMessage,
    undoSnapshot,
    handleUndoLastAction,
    dismissUndoSnapshot,
    forecasts,
    expiryRisks,
    transfers,
    procurement,
    summary,
    aiBrief,
    isLoadingBrief,
    briefError,
    applyScenarioPreset,
    handleSelectSeasonAndApply,
    handleToggleRecallLot,
    handleSetSupplierSplit,
    handleScanBarcode,
    handleImportInventory,
    handleAddMedicine,
    handleAddClinic,
    handleUpdateBatchQuantity,
    handleUpdateDailyBurn,
    handleAuthorizeTransfer,
    handleDeclineTransfer,
    handleApproveOrder,
    buildNetworkSnapshot,
    requestAIAnalysis,
    askQuestion,
    cloud,
  };
}
