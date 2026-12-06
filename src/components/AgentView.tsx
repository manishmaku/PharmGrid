import React, { useState } from 'react';
import {
  Bot,
  Play,
  FastForward,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type {
  AgentActionPolicy,
  AgentLogEntry,
  AgentRule,
  Medicine,
} from '../types/supply';

interface AgentViewProps {
  agentEnabled: boolean;
  simulatedDay: number;
  rules: AgentRule[];
  logs: AgentLogEntry[];
  medicines: Medicine[];
  isRunningCommand: boolean;
  commandError: string | null;
  lastCommandNote: string | null;
  onToggleAgentMode: (enabled: boolean) => void;
  onAdvanceDays: (days: number) => void;
  onRunRulesNow: () => void;
  onSendCommand: (command: string) => Promise<void>;
  onToggleRule: (ruleId: string) => void;
  onAddRule: (rule: Omit<AgentRule, 'id'>) => void;
  onDeleteRule: (ruleId: string) => void;
}

const QUICK_COMMANDS = [
  'Turn on Autopilot and automatically order 150 vials of Heparin whenever stock drops below 10 days',
  'Keep Epinephrine above 12 days at every clinic by sharing first, then ordering',
  'Send all urgent clinic transfers now and advance 2 days to check for new shortages',
];

const POLICY_LABELS: Record<AgentActionPolicy, string> = {
  auto_transfer: 'Share between clinics only',
  auto_order: 'Order new stock from supplier',
  transfer_then_order: 'Share first, then order if needed',
};

export const AgentView: React.FC<AgentViewProps> = ({
  agentEnabled,
  simulatedDay,
  rules,
  logs,
  medicines,
  isRunningCommand,
  commandError,
  lastCommandNote,
  onToggleAgentMode,
  onAdvanceDays,
  onRunRulesNow,
  onSendCommand,
  onToggleRule,
  onAddRule,
  onDeleteRule,
}) => {
  const [commandInput, setCommandInput] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);

  const [newMedId, setNewMedId] = useState('ALL');
  const [newDays, setNewDays] = useState(7);
  const [newPolicy, setNewPolicy] = useState<AgentActionPolicy>('transfer_then_order');
  const [newOrderQty, setNewOrderQty] = useState<number>(100);

  const handleSubmitCommand = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isRunningCommand) return;
    await onSendCommand(trimmed);
    setCommandInput('');
  };

  const handleCreateManualRule = (e: React.FormEvent) => {
    e.preventDefault();
    const medName =
      newMedId === 'ALL'
        ? 'all medicines'
        : medicines.find((m) => m.id === newMedId)?.name ?? newMedId;
    onAddRule({
      label:
        newPolicy === 'auto_order'
          ? `Auto-order ${newOrderQty} units of ${medName} below ${newDays} days left`
          : `Protect ${medName} below ${newDays} days left`,
      medicineId: newMedId,
      triggerDaysLeft: Math.max(1, Math.min(60, newDays)),
      policy: newPolicy,
      orderQuantityOverride: newPolicy === 'auto_transfer' ? undefined : newOrderQty,
      enabled: true,
    });
    setShowManualForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Autopilot Mode & Time Simulator Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div>
          <div className="text-xs text-slate-600 flex items-center gap-2">
            <span>Simulated Day: <strong className="font-mono tabular-nums text-slate-900">Day {simulatedDay}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Mode: <strong className={agentEnabled ? 'text-teal-800' : 'text-slate-700'}>{agentEnabled ? 'Autopilot Active' : 'Manual Approval'}</strong></span>
          </div>
          <h1 className="text-lg font-semibold text-slate-900 mt-1">
            Automated Supply Agent
          </h1>
          <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
            Give plain-English commands or set stock rules. When Autopilot is active, the agent watches clinic stock as days pass and automatically shares stock or places supplier orders before shortages happen.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Segmented Mode Control */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Agent automation mode">
            <button
              type="button"
              onClick={() => onToggleAgentMode(false)}
              aria-pressed={!agentEnabled}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                !agentEnabled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Manual
            </button>
            <button
              type="button"
              onClick={() => onToggleAgentMode(true)}
              aria-pressed={agentEnabled}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                agentEnabled ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Autopilot On
            </button>
          </div>

          <button
            type="button"
            onClick={() => onAdvanceDays(1)}
            className="px-3.5 py-2 border border-slate-300 text-slate-800 text-xs font-medium rounded-md hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <Play className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
            Simulate +1 Day
          </button>

          <button
            type="button"
            onClick={() => onAdvanceDays(3)}
            className="px-3.5 py-2 border border-slate-300 text-slate-800 text-xs font-medium rounded-md hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <FastForward className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
            +3 Days
          </button>

          <button
            type="button"
            onClick={onRunRulesNow}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            Run Check Now
          </button>
        </div>
      </section>

      {/* Natural Language Command Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-teal-700" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900">
            Give a Command to the Agent
          </h2>
        </div>
        <p className="text-xs text-slate-600 mt-0.5">
          Tell the agent what stock levels to maintain, when to automatically order units, or what transfers to execute now.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              disabled={isRunningCommand}
              onClick={() => handleSubmitCommand(cmd)}
              className="text-left text-xs px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md text-slate-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              {cmd}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmitCommand(commandInput);
          }}
          className="mt-4 flex items-center gap-3"
        >
          <label htmlFor="agent-command-input" className="sr-only">
            Command for supply agent
          </label>
          <input
            id="agent-command-input"
            type="text"
            maxLength={500}
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="Example: Automatically order 120 units of Epinephrine whenever supply drops below 10 days..."
            className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
          <button
            type="submit"
            disabled={isRunningCommand || !commandInput.trim()}
            className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            {isRunningCommand ? 'Running...' : 'Run Command'}
          </button>
        </form>

        {commandError && (
          <div role="alert" className="mt-3 text-xs text-red-700 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {commandError}
          </div>
        )}

        {lastCommandNote && !commandError && (
          <div role="status" className="mt-3 text-xs text-teal-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {lastCommandNote}
          </div>
        )}
      </section>

      {/* Rules & Activity 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Automation Rules */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Automation Rules ({rules.filter((r) => r.enabled).length} active)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Watched automatically whenever stock changes or a day passes in Autopilot mode.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="px-3 py-1.5 border border-slate-300 text-slate-700 text-xs font-medium rounded-md hover:bg-slate-50 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Rule
            </button>
          </div>

          {showManualForm && (
            <form onSubmit={handleCreateManualRule} className="p-5 bg-slate-50 border-b border-slate-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rule-med" className="block text-xs font-medium text-slate-700 mb-1">
                    Medicine
                  </label>
                  <select
                    id="rule-med"
                    value={newMedId}
                    onChange={(e) => setNewMedId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="ALL">All Medicines</option>
                    {medicines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="rule-days" className="block text-xs font-medium text-slate-700 mb-1">
                    Trigger When Supply Drops Below (days)
                  </label>
                  <input
                    id="rule-days"
                    type="number"
                    min={1}
                    max={60}
                    value={newDays}
                    onChange={(e) => setNewDays(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label htmlFor="rule-policy" className="block text-xs font-medium text-slate-700 mb-1">
                    Automatic Action
                  </label>
                  <select
                    id="rule-policy"
                    value={newPolicy}
                    onChange={(e) => setNewPolicy(e.target.value as AgentActionPolicy)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="transfer_then_order">Share first, then order if needed</option>
                    <option value="auto_transfer">Share between clinics only</option>
                    <option value="auto_order">Order new stock from supplier</option>
                  </select>
                </div>
                {newPolicy !== 'auto_transfer' && (
                  <div>
                    <label htmlFor="rule-qty" className="block text-xs font-medium text-slate-700 mb-1">
                      Order Amount (units)
                    </label>
                    <input
                      id="rule-qty"
                      type="number"
                      min={10}
                      max={2000}
                      step={10}
                      value={newOrderQty}
                      onChange={(e) => setNewOrderQty(Math.max(10, Number(e.target.value) || 10))}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                )}
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowManualForm(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer"
                >
                  Save Rule
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-200">
            {rules.map((rule) => {
              const medLabel =
                rule.medicineId === 'ALL'
                  ? 'All Medicines'
                  : medicines.find((m) => m.id === rule.medicineId)?.name ?? rule.medicineId;
              return (
                <div key={rule.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-sm font-medium text-slate-900">{rule.label}</div>
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                      <span>{medLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">&le; {rule.triggerDaysLeft}d left</span>
                      <span aria-hidden="true">·</span>
                      <span>{POLICY_LABELS[rule.policy]}</span>
                      {rule.orderQuantityOverride && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Order {rule.orderQuantityOverride}u</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleRule(rule.id)}
                      aria-pressed={rule.enabled}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                        rule.enabled
                          ? 'bg-teal-50 border-teal-200 text-teal-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {rule.enabled ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      aria-label={`Remove rule ${rule.label}`}
                      className="p-1.5 text-slate-500 hover:text-red-700 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Agent Activity Feed */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Automatic Actions Taken ({logs.length})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Every transfer or supplier order executed automatically by the Supply Agent.
            </p>
          </div>

          <div className="divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
            {logs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">
                No automatic actions yet. Switch to <strong>Autopilot On</strong> or click <strong>Run Check Now</strong> to let the agent act on low stock.
              </div>
            ) : (
              logs.map((entry) => (
                <div key={entry.id} className="p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums">
                      Day {entry.simulatedDay} · {entry.timestamp}
                    </span>
                    <span className="text-teal-800 font-medium">
                      {entry.source === 'command' ? 'Direct Command' : 'Autopilot Rule'}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-900">{entry.actionSummary}</div>
                  <p className="text-xs text-slate-600">{entry.reason}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
