import React, { useEffect, useRef } from 'react';
import { X, ArrowRight, RotateCcw } from 'lucide-react';
import type {
  CellForecast,
  Facility,
  Medicine,
  TransferProposal,
} from '../types/supply';
import { DepletionChart } from './DepletionChart';

interface CellInspectorDrawerProps {
  facility: Facility | null;
  medicine: Medicine | null;
  forecast: CellForecast | null;
  matchingTransfers: TransferProposal[];
  onClose: () => void;
  onUpdateBatchQuantity: (batchId: string, newQty: number) => void;
  onUpdateDailyBurn: (facilityId: string, medicineId: string, newBurn: number) => void;
  onNavigateToRedistribution: () => void;
}

export const CellInspectorDrawer: React.FC<CellInspectorDrawerProps> = ({
  facility,
  medicine,
  forecast,
  matchingTransfers,
  onClose,
  onUpdateBatchQuantity,
  onUpdateDailyBurn,
  onNavigateToRedistribution,
}) => {
  const drawerRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!facility || !medicine) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [facility, medicine, onClose]);

  if (!facility || !medicine || !forecast) return null;

  const incomingProposal = matchingTransfers.find(
    (t) => t.toFacilityId === facility.id && t.status !== 'declined',
  );

  const riskLabelMap = {
    critical: { label: 'Urgent', color: 'text-red-700' },
    warning: { label: 'Low', color: 'text-amber-800' },
    surplus: { label: 'Extra', color: 'text-teal-800' },
    nominal: { label: 'OK', color: 'text-emerald-700' },
  };

  const riskInfo = riskLabelMap[forecast.riskLevel];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35" onClick={onClose}>
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspector-drawer-title"
        className="w-full max-w-xl bg-white h-full border-l border-slate-200 overflow-y-auto flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-600">{facility.code}</div>
            <h2 id="inspector-drawer-title" className="text-lg font-semibold text-slate-900 mt-0.5">
              {medicine.name}
            </h2>
            <p className={`text-xs font-semibold mt-0.5 ${riskInfo.color}`}>{riskInfo.label}</p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            aria-label="Close stock details"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5 flex-1">
          <div className="grid grid-cols-3 gap-4 border border-slate-200 rounded-lg p-4 bg-slate-50">
            <div>
              <div className="text-xs text-slate-600">Stock</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {forecast.totalUnits}{' '}
                <span className="text-xs font-sans font-normal text-slate-600">{medicine.unit}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-600">Daily Use</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {forecast.dailyBurnRate.toFixed(1)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-600">Days Left</div>
              <div
                className={`text-xl font-semibold font-mono tabular-nums mt-0.5 ${
                  forecast.daysOfCover <= 5
                    ? 'text-red-700'
                    : forecast.daysOfCover <= 14
                      ? 'text-amber-800'
                      : 'text-slate-900'
                }`}
              >
                {forecast.daysOfCover >= 999 ? '∞' : `${forecast.daysOfCover.toFixed(1)}d`}
              </div>
            </div>
          </div>

          <DepletionChart
            forecast={forecast}
            safetyBufferDays={medicine.safetyBufferDays}
            unit={medicine.unit}
            postTransferAddedUnits={incomingProposal ? incomingProposal.recommendedQty : 0}
          />

          <div className="border border-slate-200 rounded-lg p-4">
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="burn-rate-slider" className="text-slate-800 font-semibold">
                Daily Use ({medicine.unit}/day)
              </label>
              <span className="font-mono tabular-nums text-slate-900 font-semibold">
                {forecast.dailyBurnRate.toFixed(2)}
              </span>
            </div>
            <input
              id="burn-rate-slider"
              type="range"
              min={0.5}
              max={10}
              step={0.25}
              value={forecast.dailyBurnRate}
              onChange={(e) =>
                onUpdateDailyBurn(facility.id, medicine.id, Number(e.target.value))
              }
              className="w-full accent-teal-700 cursor-pointer"
            />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Stock Quantities</h3>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
              {forecast.batches.length === 0 ? (
                <div className="p-4 text-sm text-slate-600 flex items-center justify-between">
                  <span>Empty</span>
                  <RotateCcw className="w-4 h-4 text-slate-600" aria-hidden="true" />
                </div>
              ) : (
                forecast.batches.map((batch) => (
                  <div key={batch.id} className="p-3.5 flex items-center justify-between gap-4">
                    <div className="text-xs text-slate-700 font-mono">
                      Expires{' '}
                      <span className={batch.daysUntilExpiry <= 30 ? 'text-amber-800 font-semibold' : 'text-slate-900 font-semibold'}>
                        {batch.daysUntilExpiry}d
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label htmlFor={`qty-${batch.id}`} className="text-xs text-slate-600">
                        Qty:
                      </label>
                      <input
                        id={`qty-${batch.id}`}
                        type="number"
                        min={0}
                        max={500}
                        value={batch.quantity}
                        onChange={(e) =>
                          onUpdateBatchQuantity(batch.id, Math.max(0, Number(e.target.value) || 0))
                        }
                        className="w-20 px-2.5 py-1 text-sm font-mono tabular-nums text-right border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {incomingProposal && (
            <div className="border border-teal-200 bg-teal-50/50 rounded-lg p-4 flex items-center justify-between gap-3">
              <div className="text-xs font-semibold text-teal-900">
                {incomingProposal.fromFacilityCode} &rarr; {incomingProposal.toFacilityCode} ({incomingProposal.recommendedQty} {medicine.unit})
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToRedistribution();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                Transfer <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
