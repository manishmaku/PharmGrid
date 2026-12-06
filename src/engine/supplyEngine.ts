import {
  DISTANCE_MATRIX,
  FACILITIES,
  MEDICINES,
  SCENARIO_PRESETS,
  createInitialBatches,
  createInitialConsumption,
} from '../data/seedData';
import type {
  CellForecast,
  ConsumptionRecord,
  ExpiryActionType,
  ExpiryRiskItem,
  Facility,
  InventoryBatch,
  Medicine,
  ProcurementRecommendation,
  RiskLevel,
  SupplyAnalysisSummary,
  TransferProposal,
} from '../types/supply';

export {
  DISTANCE_MATRIX,
  FACILITIES,
  MEDICINES,
  SCENARIO_PRESETS,
  createInitialBatches,
  createInitialConsumption,
};

export function classifyRiskLevel(daysOfCover: number, projectedWasteUnits: number): RiskLevel {
  if (daysOfCover <= 5) return 'critical';
  if (daysOfCover <= 14) return 'warning';
  if (daysOfCover >= 28 || projectedWasteUnits > 0) return 'surplus';
  return 'nominal';
}

export function computeCellForecasts(
  facilities: Facility[],
  medicines: Medicine[],
  batches: InventoryBatch[],
  consumption: ConsumptionRecord[],
): CellForecast[] {
  // Pre-index batches and consumption in O(B + C) so lookup is O(1) per cell
  const batchMap = new Map<string, InventoryBatch[]>();
  for (const b of batches) {
    if (b.quantity <= 0) continue;
    const key = `${b.facilityId}::${b.medicineId}`;
    const list = batchMap.get(key);
    if (list) list.push(b);
    else batchMap.set(key, [b]);
  }

  const consMap = new Map<string, ConsumptionRecord>();
  for (const c of consumption) {
    consMap.set(`${c.facilityId}::${c.medicineId}`, c);
  }

  const results: CellForecast[] = [];

  for (const med of medicines) {
    for (const fac of facilities) {
      const key = `${fac.id}::${med.id}`;
      const cellBatches = [...(batchMap.get(key) ?? [])].sort(
        (a, b) => a.daysUntilExpiry - b.daysUntilExpiry,
      );

      const totalUnits = cellBatches.reduce((sum, b) => sum + b.quantity, 0);
      const cons = consMap.get(key);
      const dailyBurnRate = cons ? Math.max(0.1, cons.dailyBurnRate) : 1.0;
      const trendPct = cons ? cons.trendPct : 0;
      const dailyHistory = cons ? cons.dailyHistory : Array(14).fill(1);

      const daysOfCover = Number((totalUnits / dailyBurnRate).toFixed(1));
      const projectedStockoutDay =
        totalUnits === 0 ? 0 : daysOfCover <= 60 ? Math.ceil(daysOfCover) : null;

      let cumulativeConsumedBeforeBatch = 0;
      let expiringSoonUnits = 0;
      let projectedWasteUnits = 0;

      for (const batch of cellBatches) {
        if (batch.daysUntilExpiry <= 45) {
          expiringSoonUnits += batch.quantity;
        }
        const totalCanConsumeByExpiry = Math.floor(batch.daysUntilExpiry * dailyBurnRate);
        const remainingCapacity = Math.max(0, totalCanConsumeByExpiry - cumulativeConsumedBeforeBatch);
        const wasteFromBatch = Math.max(0, batch.quantity - remainingCapacity);
        projectedWasteUnits += wasteFromBatch;
        cumulativeConsumedBeforeBatch += Math.min(batch.quantity, remainingCapacity);
      }

      const earliestExpiryDays = cellBatches.length > 0 ? cellBatches[0].daysUntilExpiry : null;
      const riskLevel = classifyRiskLevel(daysOfCover, projectedWasteUnits);

      results.push({
        facilityId: fac.id,
        medicineId: med.id,
        totalUnits,
        dailyBurnRate,
        trendPct,
        daysOfCover,
        projectedStockoutDay,
        riskLevel,
        expiringSoonUnits,
        projectedWasteUnits,
        earliestExpiryDays,
        batches: cellBatches,
        dailyHistory,
      });
    }
  }

  return results;
}

export function computeExpiryRisks(
  facilities: Facility[],
  medicines: Medicine[],
  forecasts: CellForecast[],
): ExpiryRiskItem[] {
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const items: ExpiryRiskItem[] = [];

  for (const med of medicines) {
    const medForecasts = forecasts.filter((f) => f.medicineId === med.id);

    for (const cell of medForecasts) {
      const fac = facilityMap.get(cell.facilityId);
      if (!fac) continue;

      let cumulativeConsumed = 0;
      for (const batch of cell.batches) {
        const capacityByExpiry = Math.floor(batch.daysUntilExpiry * cell.dailyBurnRate);
        const absorbedByLocal = Math.min(
          batch.quantity,
          Math.max(0, capacityByExpiry - cumulativeConsumed),
        );
        const wasteUnits = Math.max(0, batch.quantity - absorbedByLocal);
        cumulativeConsumed += absorbedByLocal;

        if (batch.daysUntilExpiry <= 45 || wasteUnits > 0) {
          const needyPeer = medForecasts
            .filter((other) => other.facilityId !== fac.id && other.daysOfCover < 16)
            .sort((a, b) => a.daysOfCover - b.daysOfCover)[0];

          let recommendedAction: ExpiryActionType = 'Use First Locally';
          if (wasteUnits > 0 && needyPeer) {
            recommendedAction = 'Send to Another Clinic';
          } else if (wasteUnits > 0 && batch.daysUntilExpiry <= 30) {
            recommendedAction = 'Return to Supplier';
          }

          const targetFacility = needyPeer ? facilityMap.get(needyPeer.facilityId) : undefined;

          items.push({
            batchId: batch.id,
            lotNumber: batch.lotNumber,
            facilityId: fac.id,
            facilityCode: fac.code,
            facilityName: fac.name,
            medicineId: med.id,
            medicineName: med.name,
            unit: med.unit,
            quantity: batch.quantity,
            daysUntilExpiry: batch.daysUntilExpiry,
            dailyBurnRate: cell.dailyBurnRate,
            projectedConsumedBeforeExpiry: absorbedByLocal,
            projectedWasteUnits: wasteUnits,
            estimatedWasteValueUsd: Number((wasteUnits * med.unitCostUsd).toFixed(2)),
            recommendedAction,
            targetFacilityId: targetFacility?.id,
            targetFacilityCode: targetFacility?.code,
          });
        }
      }
    }
  }

  return items.sort(
    (a, b) => b.projectedWasteUnits - a.projectedWasteUnits || a.daysUntilExpiry - b.daysUntilExpiry,
  );
}

export function generateTransferProposals(
  facilities: Facility[],
  medicines: Medicine[],
  forecasts: CellForecast[],
): TransferProposal[] {
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const proposals: TransferProposal[] = [];

  for (const med of medicines) {
    const medCells = forecasts.filter((f) => f.medicineId === med.id);
    const needyCells = medCells
      .filter((c) => c.daysOfCover <= 10)
      .sort((a, b) => a.daysOfCover - b.daysOfCover);

    const donorCells = medCells
      .filter((c) => {
        const minReserve = Math.ceil(c.dailyBurnRate * med.safetyBufferDays);
        return c.totalUnits > minReserve + 5 || c.projectedWasteUnits > 0;
      })
      .sort((a, b) => b.projectedWasteUnits - a.projectedWasteUnits || b.daysOfCover - a.daysOfCover);

    const donorRemaining = new Map<string, number>();
    for (const d of donorCells) {
      const safetyUnits = Math.ceil(d.dailyBurnRate * med.safetyBufferDays);
      donorRemaining.set(d.facilityId, Math.max(0, d.totalUnits - safetyUnits));
    }

    for (const dest of needyCells) {
      const destFac = facilityMap.get(dest.facilityId);
      if (!destFac) continue;

      const targetCoverDays = 21;
      const desiredUnits = Math.max(5, Math.ceil(dest.dailyBurnRate * targetCoverDays - dest.totalUnits));

      for (const donor of donorCells) {
        if (donor.facilityId === dest.facilityId) continue;
        const available = donorRemaining.get(donor.facilityId) ?? 0;
        if (available < 4) continue;

        const srcFac = facilityMap.get(donor.facilityId);
        if (!srcFac) continue;

        if (med.storage === '2-8°C Refrigerated' && (!srcFac.coldChainCapable || !destFac.coldChainCapable)) {
          continue;
        }

        const candidateBatch =
          donor.batches.find(
            (b) => b.quantity > 0 && Math.floor(b.daysUntilExpiry * dest.dailyBurnRate) >= 8,
          ) ?? donor.batches[0];
        if (!candidateBatch) continue;

        const maxConsumableBeforeExpiry = Math.floor(candidateBatch.daysUntilExpiry * dest.dailyBurnRate);
        const qty = Math.min(available, desiredUnits, candidateBatch.quantity, maxConsumableBeforeExpiry);
        if (qty < 4) continue;

        const dist = DISTANCE_MATRIX[srcFac.id]?.[destFac.id] ?? { km: 25, hours: 1.5 };
        const sourceAfterUnits = donor.totalUnits - qty;
        const destAfterUnits = dest.totalUnits + qty;
        const sourceDaysAfter = Number((sourceAfterUnits / donor.dailyBurnRate).toFixed(1));
        const destDaysAfter = Number((destAfterUnits / dest.dailyBurnRate).toFixed(1));

        const wastePrevented = Math.min(qty, donor.projectedWasteUnits);
        const costSaved = Number((wastePrevented * med.unitCostUsd).toFixed(2));

        donorRemaining.set(donor.facilityId, available - qty);

        proposals.push({
          id: `TRF-${med.id}-${srcFac.id}-${destFac.id}`,
          medicineId: med.id,
          medicineName: med.name,
          medicineCode: med.code,
          unit: med.unit,
          storage: med.storage,
          fromFacilityId: srcFac.id,
          fromFacilityCode: srcFac.code,
          fromFacilityName: srcFac.name,
          toFacilityId: destFac.id,
          toFacilityCode: destFac.code,
          toFacilityName: destFac.name,
          lotNumber: candidateBatch.lotNumber,
          batchExpiryDays: candidateBatch.daysUntilExpiry,
          recommendedQty: qty,
          maxTransferableQty: Math.min(available, candidateBatch.quantity),
          distanceKm: dist.km,
          estimatedTransitHours: dist.hours,
          transportMode:
            med.storage === '2-8°C Refrigerated'
              ? 'Cold-Box Van (2-8°C)'
              : 'Hospital Courier Van',
          sourceDaysCoverBefore: donor.daysOfCover,
          sourceDaysCoverAfter: sourceDaysAfter,
          destDaysCoverBefore: dest.daysOfCover,
          destDaysCoverAfter: destDaysAfter,
          wastePreventedUnits: wastePrevented,
          costSavedUsd: costSaved,
          rationale:
            wastePrevented > 0
              ? `${destFac.code} will run out in ${dest.daysOfCover} days, while ${srcFac.code} has ${donor.totalUnits} ${med.unit} with ${wastePrevented} ${med.unit} expiring soon (Batch ${candidateBatch.lotNumber}, ${candidateBatch.daysUntilExpiry}d left).`
              : `${destFac.code} will run out in ${dest.daysOfCover} days. ${srcFac.code} has ${donor.daysOfCover} days of supply and can safely spare ${qty} ${med.unit}.`,
          status: 'proposed',
        });

        break;
      }
    }
  }

  return proposals.sort((a, b) => a.destDaysCoverBefore - b.destDaysCoverBefore);
}

/**
 * Atomically moves `requestedQty` units from source facility FEFO batches to destination facility.
 * Guarantees no negative batch quantities and creates collision-free transferred batch IDs.
 */
export function applyTransferToBatches(
  batches: InventoryBatch[],
  proposal: Pick<TransferProposal, 'fromFacilityId' | 'toFacilityId' | 'medicineId'>,
  requestedQty: number,
  uniqueSuffix: string,
): { updatedBatches: InventoryBatch[]; movedQty: number } {
  const clampedRequest = Math.max(0, Math.floor(requestedQty));
  if (clampedRequest === 0) {
    return { updatedBatches: batches, movedQty: 0 };
  }

  const clone = batches.map((b) => ({ ...b }));
  const sourceBatches = clone
    .filter(
      (b) =>
        b.facilityId === proposal.fromFacilityId &&
        b.medicineId === proposal.medicineId &&
        b.quantity > 0,
    )
    .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

  let remaining = clampedRequest;
  let movedQty = 0;
  let seq = 0;

  for (const srcBatch of sourceBatches) {
    if (remaining <= 0) break;
    const deduct = Math.min(srcBatch.quantity, remaining);
    if (deduct <= 0) continue;

    srcBatch.quantity -= deduct;
    remaining -= deduct;
    movedQty += deduct;
    seq += 1;

    clone.push({
      id: `TRF-${srcBatch.id}-${uniqueSuffix}-${seq}`,
      facilityId: proposal.toFacilityId,
      medicineId: proposal.medicineId,
      lotNumber: `${srcBatch.lotNumber} (Moved)`,
      quantity: deduct,
      daysUntilExpiry: srcBatch.daysUntilExpiry,
    });
  }

  return { updatedBatches: clone, movedQty };
}

export function generateProcurementPlan(
  facilities: Facility[],
  medicines: Medicine[],
  forecasts: CellForecast[],
  transfers: TransferProposal[],
): ProcurementRecommendation[] {
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const recs: ProcurementRecommendation[] = [];

  for (const med of medicines) {
    const medCells = forecasts.filter((f) => f.medicineId === med.id);
    const totalStock = medCells.reduce((s, c) => s + c.totalUnits, 0);
    const totalBurn = Number(medCells.reduce((s, c) => s + c.dailyBurnRate, 0).toFixed(2));
    const networkDaysOfCover = totalBurn > 0 ? Number((totalStock / totalBurn).toFixed(1)) : 999;

    const lowestCell = [...medCells].sort((a, b) => a.daysOfCover - b.daysOfCover)[0];
    const hasTransferCoverage = transfers.some(
      (t) =>
        t.medicineId === med.id &&
        t.toFacilityId === lowestCell?.facilityId &&
        t.status !== 'declined',
    );

    const reorderThresholdDays = med.leadTimeDays + med.safetyBufferDays;
    if (
      networkDaysOfCover < reorderThresholdDays ||
      (!hasTransferCoverage && (lowestCell?.daysOfCover ?? 99) < med.leadTimeDays + 5)
    ) {
      const targetDaysSupply = med.leadTimeDays + 30;
      const rawDeficit = Math.max(0, Math.ceil(totalBurn * targetDaysSupply - totalStock));
      const recommendedOrderQty = Math.max(med.minOrderQty, Math.ceil(rawDeficit / 10) * 10);

      const urgency: 'expedited' | 'standard' | 'scheduled' =
        networkDaysOfCover <= med.leadTimeDays + 2 ||
        (!hasTransferCoverage && (lowestCell?.daysOfCover ?? 99) <= 6)
          ? 'expedited'
          : networkDaysOfCover <= reorderThresholdDays
            ? 'standard'
            : 'scheduled';

      const primaryFacility = facilityMap.get(lowestCell?.facilityId ?? '') ?? facilities[1];

      recs.push({
        id: `PO-${med.id}`,
        medicineId: med.id,
        medicineName: med.name,
        medicineCode: med.code,
        unit: med.unit,
        supplierName: med.supplierName,
        leadTimeDays: med.leadTimeDays,
        totalNetworkStock: totalStock,
        networkDailyBurn: totalBurn,
        networkDaysOfCover,
        recommendedOrderQty,
        estimatedCostUsd: Number((recommendedOrderQty * med.unitCostUsd).toFixed(2)),
        urgency,
        primaryFacilityId: primaryFacility.id,
        primaryFacilityCode: primaryFacility.code,
        rationale:
          urgency === 'expedited'
            ? `All clinics combined only have ${networkDaysOfCover} days of supply left (${totalStock} ${med.unit}), while delivery takes ${med.leadTimeDays} days. No clinic has spare stock to share with ${primaryFacility.code}.`
            : `Combined supply (${networkDaysOfCover} days) is below the ${reorderThresholdDays}-day reorder point (${med.leadTimeDays}d delivery + ${med.safetyBufferDays}d safety buffer).`,
        status: 'recommended',
      });
    }
  }

  const urgencyRank = { expedited: 0, standard: 1, scheduled: 2 };
  return recs.sort((a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency]);
}

export function computeSummary(
  forecasts: CellForecast[],
  expiryRisks: ExpiryRiskItem[],
  transfers: TransferProposal[],
  procurement: ProcurementRecommendation[],
): SupplyAnalysisSummary {
  const criticalStockoutsCount = forecasts.filter((f) => f.riskLevel === 'critical').length;
  const warningStockoutsCount = forecasts.filter((f) => f.riskLevel === 'warning').length;
  const totalExpiringWasteUnits = expiryRisks.reduce((s, e) => s + e.projectedWasteUnits, 0);
  const totalValueAtRiskUsd = Number(
    expiryRisks.reduce((s, e) => s + e.estimatedWasteValueUsd, 0).toFixed(2),
  );
  const activeTransferProposals = transfers.filter((t) => t.status === 'proposed').length;
  const procurementAlertsCount = procurement.filter((p) => p.status === 'recommended').length;
  const totalNetworkUnits = forecasts.reduce((s, f) => s + f.totalUnits, 0);

  return {
    criticalStockoutsCount,
    warningStockoutsCount,
    totalExpiringWasteUnits,
    totalValueAtRiskUsd,
    activeTransferProposals,
    procurementAlertsCount,
    totalNetworkUnits,
  };
}
