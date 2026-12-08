import React, { useState } from 'react';
import type { AgentActionPolicy, AgentRule, Medicine } from '../../types/supply';

interface AgentRuleFormProps {
  medicines: Medicine[];
  onAddRule: (rule: Omit<AgentRule, 'id'>) => void;
  onCancel: () => void;
}

export const AgentRuleForm: React.FC<AgentRuleFormProps> = ({
  medicines,
  onAddRule,
  onCancel,
}) => {
  const [newMedId, setNewMedId] = useState('ALL');
  const [newDays, setNewDays] = useState(7);
  const [newPolicy, setNewPolicy] = useState<AgentActionPolicy>('transfer_then_order');
  const [newOrderQty, setNewOrderQty] = useState<number>(100);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const medName =
      newMedId === 'ALL'
        ? 'All Medicines'
        : medicines.find((m) => m.id === newMedId)?.name ?? newMedId;
    onAddRule({
      label:
        newPolicy === 'auto_order'
          ? `Order ${newOrderQty}u ${medName} < ${newDays}d`
          : `${medName} < ${newDays}d`,
      medicineId: newMedId,
      triggerDaysLeft: Math.max(1, Math.min(60, newDays)),
      policy: newPolicy,
      orderQuantityOverride: newPolicy === 'auto_transfer' ? undefined : newOrderQty,
      enabled: true,
    });
    onCancel();
  };

  return (
    <form onSubmit={handleCreate} className="p-4 bg-slate-50 border-b border-slate-200 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="rule-med" className="block text-xs font-medium text-slate-700 mb-1">Medicine</label>
          <select id="rule-med" value={newMedId} onChange={(e) => setNewMedId(e.target.value)} className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md">
            <option value="ALL">All Medicines</option>
            {medicines.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="rule-days" className="block text-xs font-medium text-slate-700 mb-1">Threshold (days)</label>
          <input id="rule-days" type="number" min={1} max={60} value={newDays} onChange={(e) => setNewDays(Math.max(1, Number(e.target.value) || 1))} className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md" />
        </div>
        <div>
          <label htmlFor="rule-policy" className="block text-xs font-medium text-slate-700 mb-1">Policy</label>
          <select id="rule-policy" value={newPolicy} onChange={(e) => setNewPolicy(e.target.value as AgentActionPolicy)} className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md">
            <option value="transfer_then_order">Share then order</option>
            <option value="auto_transfer">Share only</option>
            <option value="auto_order">Order only</option>
          </select>
        </div>
        {newPolicy !== 'auto_transfer' && (
          <div>
            <label htmlFor="rule-qty" className="block text-xs font-medium text-slate-700 mb-1">Order Qty</label>
            <input id="rule-qty" type="number" min={10} max={2000} step={10} value={newOrderQty} onChange={(e) => setNewOrderQty(Math.max(10, Number(e.target.value) || 10))} className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md" />
          </div>
        )}
      </div>
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-3 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer">Cancel</button>
        <button type="submit" className="px-3.5 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer">Save</button>
      </div>
    </form>
  );
};
