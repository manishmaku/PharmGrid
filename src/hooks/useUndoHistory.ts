import { useCallback, useEffect, useRef, useState } from 'react';
import { nextUiId } from '../engine/supplyStateHelpers';
import type {
  AuditLogEntry,
  InventoryBatch,
  OrderedProcurementRecord,
  ResolvedTransferRecord,
  UndoActionSnapshot,
} from '../types/supply';

export function useUndoHistory() {
  const [undoSnapshot, setUndoSnapshot] = useState<UndoActionSnapshot | null>(null);
  const timerRef = useRef<number | null>(null);

  const dismissUndoSnapshot = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setUndoSnapshot(null);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const queueUndoSnapshot = useCallback(
    (
      label: string,
      snapshotData: {
        batches: InventoryBatch[];
        resolvedTransfers: Record<string, ResolvedTransferRecord>;
        orderedPOs: Record<string, OrderedProcurementRecord>;
        auditLog: AuditLogEntry[];
      },
    ) => {
      dismissUndoSnapshot();
      setUndoSnapshot({
        id: nextUiId('UNDO'),
        label,
        batches: snapshotData.batches.map((b) => ({ ...b })),
        resolvedTransfers: { ...snapshotData.resolvedTransfers },
        orderedPOs: { ...snapshotData.orderedPOs },
        auditLog: [...snapshotData.auditLog],
      });
      timerRef.current = window.setTimeout(() => {
        setUndoSnapshot(null);
        timerRef.current = null;
      }, 5000);
    },
    [dismissUndoSnapshot],
  );

  return {
    undoSnapshot,
    queueUndoSnapshot,
    dismissUndoSnapshot,
  };
}
