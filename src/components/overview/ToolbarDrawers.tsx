import React, { useState } from 'react';
import { motion, type MotionValue, useTransform } from 'motion/react';
import type { ScenarioCompareMetrics } from '../../engine/weatherDemandEngine';
import type { StorageCondition } from '../../types/supply';
import type { MatrixFilter } from './MatrixToolbar';

const SAMPLE_BARCODES = [
  'PG|MED-X|FAC-A|EPX-4104|+25',
  'PG|MED-Z|FAC-B|INS-2189|+30',
  'PG|MED-H|FAC-A|HEP-5510|+20',
];

export type ToolbarDrawerType = 'none' | 'medicine' | 'clinic' | 'qr' | 'compare';

interface ToolbarDrawersProps {
  activeDrawer: ToolbarDrawerType;
  prefersReducedMotion: boolean | null;
  travelProgress: MotionValue<number>;
  scenarioComparison: ScenarioCompareMetrics[];
  onCloseDrawer: () => void;
  onChangeFilter: (f: MatrixFilter) => void;
  onScanBarcode: (rawCode: string) => { ok: true; summary: string } | { ok: false; error: string };
  onStatusUpdate: (msg: { ok: boolean; text: string }) => void;
  onAddMedicine: (input: {
    nameWithDosage: string;
    unit: string;
    storage: StorageCondition;
    initialStockPerClinic: number;
    dailyUsePerClinic: number;
  }) => void;
  onAddClinic: (input: { label: string; coldChainCapable: boolean }) => void;
}

export const ToolbarDrawers: React.FC<ToolbarDrawersProps> = ({
  activeDrawer,
  prefersReducedMotion,
  travelProgress,
  scenarioComparison,
  onCloseDrawer,
  onChangeFilter,
  onScanBarcode,
  onStatusUpdate,
  onAddMedicine,
  onAddClinic,
}) => {
  const scanBeamX = useTransform(travelProgress, [0, 1], [10, 158]);
  const [qrInput, setQrInput] = useState('');
  const [newMedName, setNewMedName] = useState('');
  const [newMedUnit, setNewMedUnit] = useState('vials');
  const [newMedStorage, setNewMedStorage] = useState<StorageCondition>('15-25°C Ambient');
  const [newMedStock, setNewMedStock] = useState(25);
  const [newMedBurn, setNewMedBurn] = useState(3);
  const [newClinicName, setNewClinicName] = useState('');
  const [newClinicCold, setNewClinicCold] = useState(true);

  if (activeDrawer === 'none') return null;

  const runQrScan = (raw: string) => {
    const res = onScanBarcode(raw);
    if (res.ok) {
      onStatusUpdate({ ok: true, text: res.summary });
      setQrInput('');
    } else {
      onStatusUpdate({ ok: false, text: res.error });
    }
  };

  if (activeDrawer === 'qr') {
    return (
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-3 bg-white border border-slate-200 rounded p-2">
            <svg viewBox="0 0 180 56" className="w-full h-auto" aria-hidden="true">
              {[18, 28, 34, 46, 54, 62, 74, 86, 94, 108, 118, 128, 138, 148].map((bx, i) => (
                <rect key={bx} x={bx} y="10" width={i % 3 === 0 ? 5 : 3} height="36" fill="#0F172A" />
              ))}
              <motion.line
                x1="0"
                y1="6"
                x2="0"
                y2="50"
                stroke="#0F766E"
                strokeWidth="2.5"
                style={prefersReducedMotion ? { x: 84 } : { x: scanBeamX }}
              />
            </svg>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runQrScan(qrInput);
            }}
            className="md:col-span-9 flex flex-wrap items-center gap-2"
          >
            <label htmlFor="qr-barcode-input" className="sr-only">QR or lot barcode</label>
            <input
              id="qr-barcode-input"
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Scan or enter box code (e.g. EPX-4104:+20)"
              className="flex-1 min-w-[210px] px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
            />
            <button type="submit" className="px-3.5 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer">
              Apply Scan
            </button>
            <div className="w-full flex flex-wrap gap-1.5">
              {SAMPLE_BARCODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => runQrScan(code)}
                  className="px-2 py-0.5 bg-white border border-slate-300 rounded text-[11px] font-mono text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {code}
                </button>
              ))}
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (activeDrawer === 'compare') {
    return (
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              <th className="py-1.5 pr-4 font-semibold">Scenario</th>
              <th className="py-1.5 px-3 font-semibold text-right">Urgent (&le;5d)</th>
              <th className="py-1.5 px-3 font-semibold text-right">Expiring</th>
              <th className="py-1.5 px-3 font-semibold text-right">Transfers</th>
              <th className="py-1.5 px-3 font-semibold text-right">Orders</th>
              <th className="py-1.5 pl-3 font-semibold text-right">Avg Days Left</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {scenarioComparison.map((row) => (
              <tr key={row.id} className={row.id === 'live' ? 'bg-teal-50/70 font-semibold' : ''}>
                <td className="py-1.5 pr-4 text-slate-900">{row.label}</td>
                <td className="py-1.5 px-3 text-right font-mono text-red-700">{row.criticalCount}</td>
                <td className="py-1.5 px-3 text-right font-mono text-amber-800">{row.wasteUnits}u</td>
                <td className="py-1.5 px-3 text-right font-mono text-teal-800">{row.transferCount}</td>
                <td className="py-1.5 px-3 text-right font-mono text-slate-900">{row.poCount}</td>
                <td className="py-1.5 pl-3 text-right font-mono text-slate-900">{row.avgCoverDays}d</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (activeDrawer === 'medicine') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!newMedName.trim()) return;
          onAddMedicine({
            nameWithDosage: newMedName,
            unit: newMedUnit,
            storage: newMedStorage,
            initialStockPerClinic: newMedStock,
            dailyUsePerClinic: newMedBurn,
          });
          setNewMedName('');
          onCloseDrawer();
          onChangeFilter('all');
        }}
        className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-end gap-3"
      >
        <div>
          <label htmlFor="new-med-name" className="block text-[11px] font-medium text-slate-700 mb-1">Medicine &amp; Dosage</label>
          <input id="new-med-name" type="text" required value={newMedName} onChange={(e) => setNewMedName(e.target.value)} placeholder="e.g. Vancomycin 1g IV" className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-48" />
        </div>
        <div>
          <label htmlFor="new-med-unit" className="block text-[11px] font-medium text-slate-700 mb-1">Unit</label>
          <input id="new-med-unit" type="text" value={newMedUnit} onChange={(e) => setNewMedUnit(e.target.value)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-24" />
        </div>
        <div>
          <label htmlFor="new-med-storage" className="block text-[11px] font-medium text-slate-700 mb-1">Storage</label>
          <select id="new-med-storage" value={newMedStorage} onChange={(e) => setNewMedStorage(e.target.value as StorageCondition)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md">
            <option value="15-25°C Ambient">Ambient</option>
            <option value="2-8°C Refrigerated">2-8°C Fridge</option>
          </select>
        </div>
        <div>
          <label htmlFor="new-med-stock" className="block text-[11px] font-medium text-slate-700 mb-1">Stock/Clinic</label>
          <input id="new-med-stock" type="number" min={0} max={500} value={newMedStock} onChange={(e) => setNewMedStock(Number(e.target.value) || 0)} className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md w-20" />
        </div>
        <div>
          <label htmlFor="new-med-burn" className="block text-[11px] font-medium text-slate-700 mb-1">Use/Day</label>
          <input id="new-med-burn" type="number" min={0.5} max={20} step={0.5} value={newMedBurn} onChange={(e) => setNewMedBurn(Number(e.target.value) || 1)} className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md w-20" />
        </div>
        <button type="submit" className="px-3.5 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer">Save Medicine</button>
        <button type="button" onClick={onCloseDrawer} className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer">Cancel</button>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!newClinicName.trim()) return;
        onAddClinic({ label: newClinicName, coldChainCapable: newClinicCold });
        setNewClinicName('');
        onCloseDrawer();
        onChangeFilter('all');
      }}
      className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-end gap-3"
    >
      <div>
        <label htmlFor="new-clinic-name" className="block text-[11px] font-medium text-slate-700 mb-1">Clinic Name</label>
        <input id="new-clinic-name" type="text" required value={newClinicName} onChange={(e) => setNewClinicName(e.target.value)} placeholder="e.g. Clinic D" className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-48" />
      </div>
      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 pb-1.5 cursor-pointer">
        <input type="checkbox" checked={newClinicCold} onChange={(e) => setNewClinicCold(e.target.checked)} className="accent-teal-700" />
        Has Medicine Fridge
      </label>
      <button type="submit" className="px-3.5 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer">Save Clinic</button>
      <button type="button" onClick={onCloseDrawer} className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer">Cancel</button>
    </form>
  );
};
