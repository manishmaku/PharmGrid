import React, { useEffect, useRef, useState } from 'react';
import { motion, useTransform } from 'motion/react';
import {
  Bot,
  Play,
  FastForward,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { useReactiveMotion } from '../hooks/useReactiveMotion';
import { AgentRuleForm } from './agent/AgentRuleForm';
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
  'Order 150 Heparin Sodium 5000U/mL below 10d',
  'Keep Epinephrine 1mg/mL above 12d',
  'Send transfers now and advance 2 days',
];

const POLICY_LABELS: Record<AgentActionPolicy, string> = {
  auto_transfer: 'Share only',
  auto_order: 'Order only',
  transfer_then_order: 'Share then order',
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
  const { prefersReducedMotion, breatheScale, breatheY, breatheTilt, travelProgress, barBoost } = useReactiveMotion();
  const [commandInput, setCommandInput] = useState('');
  const [lastAttemptedCommand, setLastAttemptedCommand] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);
  const [isCheckingNow, setIsCheckingNow] = useState(false);
  const checkTimerRef = useRef<number | null>(null);

  const ringRotate = useTransform(travelProgress, [0, 1], [0, 260]);
  const agentMeterScale = useTransform(barBoost, (b) =>
    Math.min(1, Math.max(0.55, 0.55 + Math.max(0, b) * 1.4)),
  );

  useEffect(() => {
    return () => {
      if (checkTimerRef.current !== null) window.clearTimeout(checkTimerRef.current);
    };
  }, []);

  const handleSubmitCommand = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isRunningCommand) return;
    setLastAttemptedCommand(trimmed);
    await onSendCommand(trimmed);
    setCommandInput('');
  };

  const handleAnimatedRunCheck = () => {
    if (isCheckingNow) return;
    if (prefersReducedMotion) {
      onRunRulesNow();
      return;
    }
    if (checkTimerRef.current !== null) window.clearTimeout(checkTimerRef.current);
    setIsCheckingNow(true);
    checkTimerRef.current = window.setTimeout(() => {
      onRunRulesNow();
      setIsCheckingNow(false);
      checkTimerRef.current = null;
    }, 520);
  };

  const isScanning = agentEnabled || isCheckingNow || isRunningCommand;

  return (
    <div className="space-y-6">
      <motion.section
        style={prefersReducedMotion ? undefined : { scale: breatheScale, rotate: breatheTilt }}
        className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
      >
        <div className="lg:col-span-3 flex items-center justify-center bg-slate-50 border border-slate-200 rounded-lg p-3">
          <svg viewBox="0 0 180 112" className="w-40 h-auto" role="img" aria-label="Supply Agent monitor">
            <motion.circle
              cx="90"
              cy="44"
              r="34"
              fill="none"
              stroke={isScanning ? '#14B8A6' : '#CBD5E1'}
              strokeWidth="1.5"
              strokeDasharray="10 6"
              style={prefersReducedMotion ? { transformOrigin: '90px 44px' } : { rotate: ringRotate, transformOrigin: '90px 44px' }}
            />
            <motion.g style={prefersReducedMotion ? undefined : { y: breatheY }}>
              <line x1="90" y1="12" x2="90" y2="22" stroke="#0F766E" strokeWidth="2.5" />
              <circle cx="90" cy="10" r="3.5" fill={isScanning ? '#14B8A6' : '#94A3B8'} />
              <rect x="62" y="22" width="56" height="40" rx="9" fill="#0F172A" />
              <rect x="72" y="31" width="36" height="12" rx="6" fill="#1E293B" />
              <circle cx="82" cy="37" r="2.8" fill={isScanning ? '#2DD4BF' : '#64748B'} />
              <circle cx="98" cy="37" r="2.8" fill={isScanning ? '#2DD4BF' : '#64748B'} />
              <rect x="76" y="49" width="28" height="4" rx="2" fill="#0F766E" />
            </motion.g>
            <rect x="20" y="78" width="140" height="22" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
            <text x="28" y="92" className="fill-slate-800 text-[8.5px] font-semibold">
              {isCheckingNow ? 'SCANNING' : agentEnabled ? 'AUTO ON' : 'STANDBY'}
            </text>
            <rect x="94" y="85" width="56" height="8" rx="4" fill="#E2E8F0" />
            <motion.rect
              x="94"
              y="85"
              width="56"
              height="8"
              rx="4"
              fill={isCheckingNow ? '#F59E0B' : '#0F766E'}
              style={prefersReducedMotion ? { scaleX: 0.72, transformOrigin: '94px 89px' } : { scaleX: agentMeterScale, transformOrigin: '94px 89px' }}
            />
          </svg>
        </div>

        <div className="lg:col-span-9 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-semibold text-slate-900">Automated Supply Agent</h1>
            <div className="text-xs font-mono text-slate-700 flex items-center gap-3">
              <span>Day {simulatedDay}</span>
              <span className={agentEnabled ? 'text-teal-800 font-semibold' : 'text-slate-600'}>
                {agentEnabled ? 'Auto Mode ON' : 'Manual'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Agent mode">
              <motion.button type="button" title="Require manual approval before transfers or orders" whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }} onClick={() => onToggleAgentMode(false)} aria-pressed={!agentEnabled} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${!agentEnabled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                Manual
              </motion.button>
              <motion.button type="button" title="Automatically share and reorder low medicines using your rules" whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }} onClick={() => onToggleAgentMode(true)} aria-pressed={agentEnabled} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${agentEnabled ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                Auto Mode
              </motion.button>
            </div>

            <motion.button type="button" title="Simulate 1 day of clinic usage and arrivals" whileHover={prefersReducedMotion ? undefined : { y: -1 }} whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }} onClick={() => onAdvanceDays(1)} className="px-3.5 py-1.5 border border-slate-300 text-slate-800 text-xs font-medium rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer">
              <Play className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" /> +1 Day
            </motion.button>
            <motion.button type="button" title="Simulate 3 days of clinic usage and arrivals" whileHover={prefersReducedMotion ? undefined : { y: -1 }} whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }} onClick={() => onAdvanceDays(3)} className="px-3.5 py-1.5 border border-slate-300 text-slate-800 text-xs font-medium rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer">
              <FastForward className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" /> +3 Days
            </motion.button>
            <motion.button type="button" title="Check all clinics and apply active rules right now" whileHover={prefersReducedMotion ? undefined : { y: -1, scale: 1.02 }} whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }} onClick={handleAnimatedRunCheck} disabled={isCheckingNow} className="px-4 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 disabled:opacity-80 inline-flex items-center gap-1.5 cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingNow ? 'animate-spin text-teal-300' : ''}`} aria-hidden="true" />
              {isCheckingNow ? 'Checking...' : 'Run Check Now'}
            </motion.button>
          </div>
        </div>
      </motion.section>

      <motion.section style={prefersReducedMotion ? undefined : { scale: breatheScale }} className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-teal-700" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900">Agent Command</h2>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_COMMANDS.map((cmd) => (
            <motion.button key={cmd} type="button" whileHover={prefersReducedMotion ? undefined : { y: -1 }} whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }} disabled={isRunningCommand} onClick={() => handleSubmitCommand(cmd)} className="text-left text-xs px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md text-slate-700 transition-colors cursor-pointer">
              {cmd}
            </motion.button>
          ))}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); handleSubmitCommand(commandInput); }} className="mt-3 flex items-center gap-2.5">
          <label htmlFor="agent-command-input" className="sr-only">Command for supply agent</label>
          <input id="agent-command-input" type="text" maxLength={500} value={commandInput} onChange={(e) => setCommandInput(e.target.value)} placeholder="Command: e.g. Auto-order 120 Epinephrine 1mg/mL below 10d..." className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700" />
          <motion.button type="submit" whileHover={prefersReducedMotion ? undefined : { y: -1 }} whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }} disabled={isRunningCommand || !commandInput.trim()} className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-50 cursor-pointer">
            {isRunningCommand ? 'Running...' : 'Run'}
          </motion.button>
        </form>

        {commandError && (
          <div role="alert" className="mt-3 text-xs text-red-700 flex items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> {commandError}
            </span>
            {lastAttemptedCommand && (
              <button
                type="button"
                onClick={() => handleSubmitCommand(lastAttemptedCommand)}
                disabled={isRunningCommand}
                className="px-2.5 py-0.5 bg-white border border-red-300 text-red-800 font-semibold rounded hover:bg-red-100 shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}
        {lastCommandNote && !commandError && (
          <div role="status" className="mt-3 text-xs text-teal-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> {lastCommandNote}
          </div>
        )}
      </motion.section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Rules ({rules.filter((r) => r.enabled).length} active)</h2>
            <motion.button type="button" whileHover={prefersReducedMotion ? undefined : { y: -1 }} whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }} onClick={() => setShowManualForm((v) => !v)} className="px-3 py-1 border border-slate-300 text-slate-700 text-xs font-medium rounded-md hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Rule
            </motion.button>
          </div>

          {showManualForm && (
            <AgentRuleForm medicines={medicines} onAddRule={onAddRule} onCancel={() => setShowManualForm(false)} />
          )}

          <div className="divide-y divide-slate-200">
            {rules.map((rule) => {
              const medLabel =
                rule.medicineId === 'ALL'
                  ? 'All Medicines'
                  : medicines.find((m) => m.id === rule.medicineId)?.name ?? rule.medicineId;
              return (
                <div key={rule.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-900">{medLabel}</div>
                    <div className="text-xs text-slate-600 font-mono mt-0.5">
                      &le;{rule.triggerDaysLeft}d · {POLICY_LABELS[rule.policy]}
                      {rule.orderQuantityOverride ? ` · ${rule.orderQuantityOverride}u` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <motion.button type="button" whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }} onClick={() => onToggleRule(rule.id)} aria-pressed={rule.enabled} className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${rule.enabled ? 'bg-teal-50 border-teal-200 text-teal-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                      {rule.enabled ? 'Active' : 'Paused'}
                    </motion.button>
                    <button type="button" onClick={() => onDeleteRule(rule.id)} aria-label={`Remove rule ${medLabel}`} className="p-1.5 text-slate-600 hover:text-red-700 rounded-md cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Agent Activity ({logs.length})</h2>
          </div>
          <div className="divide-y divide-slate-200 max-h-[420px] overflow-y-auto">
            {logs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">No actions yet. Click Run Check Now or turn Auto Mode On.</div>
            ) : (
              logs.map((entry) => (
                <div key={entry.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-900">{entry.actionSummary}</div>
                    <div className="text-xs font-mono text-slate-600 mt-0.5">Day {entry.simulatedDay} · {entry.reason}</div>
                  </div>
                  <span className="text-xs text-slate-600 font-mono shrink-0">{entry.timestamp}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
