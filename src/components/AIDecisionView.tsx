import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Send, RefreshCw, AlertCircle, Bot } from 'lucide-react';
import type { AIDecisionBrief } from '../types/supply';

interface AIDecisionViewProps {
  brief: AIDecisionBrief | null;
  isLoadingBrief: boolean;
  briefError: string | null;
  scenarioLabel: string;
  onGenerateBrief: () => void;
  onAskQuestion: (question: string) => Promise<string>;
}

const SUGGESTED_QUESTIONS = [
  'Why will Facility A run out of Epinephrine in 4 days when Facility B has 100 units?',
  'Which transfers stop a shortage AND stop medicine from expiring?',
  'For medicines low everywhere, what happens if a supplier delivery is 3 days late?',
];

export const AIDecisionView: React.FC<AIDecisionViewProps> = ({
  brief,
  isLoadingBrief,
  briefError,
  scenarioLabel,
  onGenerateBrief,
  onAskQuestion,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string; at: string }>>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  // Smooth ~0.85s AI Bot Loading Screen whenever opening AI Supply Advisor or loading briefing
  const [introScanning, setIntroScanning] = useState(!prefersReducedMotion);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const timer = setTimeout(() => setIntroScanning(false), 850);
    return () => clearTimeout(timer);
  }, [prefersReducedMotion]);

  const showBotLoading = isLoadingBrief || introScanning;

  const submitQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isAsking) return;
    setIsAsking(true);
    setAskError(null);
    try {
      const answer = await onAskQuestion(trimmed);
      setQaHistory((prev) => [
        { q: trimmed, a: answer, at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to complete AI question.');
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Control Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs text-slate-600 flex items-center gap-2">
            <span>Scenario: {scenarioLabel}</span>
            {brief?.generatedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Updated {new Date(brief.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </>
            )}
          </div>
          <h1 className="text-lg font-semibold text-slate-900 mt-1">
            AI Supply Advisor
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Explains in plain language why shortages may happen, which clinics are affected, and which move fixes it best.
          </p>
        </div>

        <motion.button
          type="button"
          whileHover={prefersReducedMotion ? undefined : { y: -1 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          onClick={onGenerateBrief}
          disabled={isLoadingBrief}
          className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBrief ? 'animate-spin' : ''}`} aria-hidden="true" />
          {isLoadingBrief ? 'Analyzing Stock...' : brief ? 'Refresh AI Briefing' : 'Generate AI Briefing'}
        </motion.button>
      </div>

      {/* Error State */}
      {briefError && !showBotLoading && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" aria-hidden="true" />
          <div>
            <div className="font-semibold">AI Analysis Unavailable</div>
            <p className="text-xs mt-0.5 text-red-700">{briefError}</p>
          </div>
        </div>
      )}

      {/* Animated AI Supply Bot Loading Screen (~0.85s intro or live API wait) */}
      <AnimatePresence mode="wait">
        {showBotLoading ? (
          <motion.div
            key="ai-bot-loading"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
            className="bg-white border border-slate-200 rounded-lg p-8 flex flex-col items-center justify-center text-center space-y-4"
            aria-busy="true"
            aria-label="AI Supply Advisor bot scanning clinic medicine levels"
          >
            <svg viewBox="0 0 180 110" className="w-44 h-auto" aria-hidden="true">
              {/* Rotating Outer Analysis Ring */}
              <motion.circle
                cx="90"
                cy="55"
                r="42"
                fill="none"
                stroke="#CCFBF1"
                strokeWidth="3"
                strokeDasharray="16 8"
                animate={prefersReducedMotion ? undefined : { rotate: 360 }}
                transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
                style={{ transformOrigin: '90px 55px' }}
              />
              {/* Bot Head */}
              <rect x="64" y="34" width="52" height="40" rx="10" fill="#0F172A" />
              <line x1="90" y1="22" x2="90" y2="34" stroke="#0F766E" strokeWidth="2.5" />
              <motion.circle
                cx="90"
                cy="20"
                r="4.5"
                fill="#14B8A6"
                animate={prefersReducedMotion ? undefined : { scale: [1, 1.35, 1] }}
                transition={{ duration: 0.85, repeat: Infinity }}
                style={{ transformOrigin: '90px 20px' }}
              />
              {/* Bot Eyes / Scanner Visor */}
              <rect x="72" y="45" width="36" height="12" rx="6" fill="#1E293B" />
              <motion.circle
                cx="82"
                cy="51"
                r="3.2"
                fill="#2DD4BF"
                animate={prefersReducedMotion ? undefined : { opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 0.8, repeat: Infinity }}
              />
              <motion.circle
                cx="98"
                cy="51"
                r="3.2"
                fill="#2DD4BF"
                animate={prefersReducedMotion ? undefined : { opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 0.8, repeat: Infinity, delay: 0.2 }}
              />
              {/* Animated Mini Stock Bars */}
              <motion.rect
                x="74"
                y="63"
                width="8"
                height="6"
                rx="1"
                fill="#14B8A6"
                animate={prefersReducedMotion ? undefined : { scaleY: [0.6, 1.2, 0.6] }}
                transition={{ duration: 0.7, repeat: Infinity }}
                style={{ transformOrigin: '78px 69px' }}
              />
              <motion.rect
                x="86"
                y="63"
                width="8"
                height="6"
                rx="1"
                fill="#38BDF8"
                animate={prefersReducedMotion ? undefined : { scaleY: [1.2, 0.6, 1.2] }}
                transition={{ duration: 0.7, repeat: Infinity }}
                style={{ transformOrigin: '90px 69px' }}
              />
              <motion.rect
                x="98"
                y="63"
                width="8"
                height="6"
                rx="1"
                fill="#F59E0B"
                animate={prefersReducedMotion ? undefined : { scaleY: [0.8, 1.3, 0.8] }}
                transition={{ duration: 0.7, repeat: Infinity }}
                style={{ transformOrigin: '102px 69px' }}
              />
            </svg>

            <div>
              <div className="text-sm font-semibold text-slate-900">
                {isLoadingBrief ? 'AI Supply Bot is analyzing clinic stock...' : 'Waking up AI Supply Advisor...'}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Checking 14-day burn rates, shelf expiry dates, and supplier lead times across 3 facilities.
              </p>
            </div>
          </motion.div>
        ) : !brief && !briefError ? (
          <motion.div
            key="ai-empty-state"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white border border-slate-200 rounded-lg p-8 text-center"
          >
            <div className="mx-auto w-11 h-11 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center mb-3">
              <Bot className="w-5 h-5 text-teal-700" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              Get a Simple Summary of What Needs Attention
            </h2>
            <p className="text-sm text-slate-600 max-w-xl mx-auto mt-1.5">
              Click below to let the AI review stock levels across all three clinics and write a clear action plan.
            </p>
            <motion.button
              type="button"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={onGenerateBrief}
              className="mt-4 px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              Generate AI Briefing
            </motion.button>
          </motion.div>
        ) : brief ? (
          <motion.div
            key="ai-populated-brief"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <div className="text-xs font-medium text-teal-800">Summary</div>
              <h2 className="text-lg font-semibold text-slate-900 mt-1 text-balance">
                {brief.headline}
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed mt-2 max-w-4xl">
                {brief.executiveSummary}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Why Risks Happen &amp; What To Do
                </h2>
              </div>
              <div className="divide-y divide-slate-200">
                {brief.rootCauseAnalysis.map((item, idx) => (
                  <motion.div
                    key={idx}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.06 }}
                    className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-5"
                  >
                    <div className="lg:col-span-3">
                      <div className="flex items-center justify-between lg:block">
                        <div className="font-semibold text-slate-900 text-sm">
                          {item.medicineName}
                        </div>
                        <div
                          className={`text-xs font-semibold mt-1 ${
                            item.priority === 'Critical'
                              ? 'text-red-700'
                              : item.priority === 'High'
                                ? 'text-amber-800'
                                : 'text-slate-600'
                          }`}
                        >
                          {item.priority} Priority
                        </div>
                      </div>
                      <div className="text-xs text-slate-600 mt-2">
                        Clinics: {item.affectedFacilities.join(' · ')}
                      </div>
                    </div>

                    <div className="lg:col-span-5">
                      <div className="text-xs font-medium text-slate-600">Why This Could Run Out</div>
                      <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                        {item.whyShortageOccurs}
                      </p>
                    </div>

                    <div className="lg:col-span-4">
                      <div className="text-xs font-medium text-teal-800">Recommended Action &amp; Benefit</div>
                      <p className="text-sm text-slate-900 font-medium mt-1 leading-relaxed">
                        {item.recommendedAction}
                      </p>
                      <p className="text-xs text-emerald-700 mt-1.5 font-medium">
                        {item.riskReductionImpact}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <h3 className="text-xs font-semibold text-slate-900">Sharing Between Clinics</h3>
                <p className="text-xs text-slate-600 leading-relaxed mt-2">
                  {brief.redistributionGuidance}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <h3 className="text-xs font-semibold text-slate-900">Supplier Orders</h3>
                <p className="text-xs text-slate-600 leading-relaxed mt-2">
                  {brief.procurementGuidance}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <h3 className="text-xs font-semibold text-slate-900">What To Keep Watching</h3>
                <p className="text-xs text-slate-600 leading-relaxed mt-2">
                  {brief.confidenceNotes}
                </p>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Interactive Supply-Chain Q&A */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-sm font-semibold text-slate-900">
          Ask a Question About Current Stock
        </h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Ask anything about clinic stock, expiry dates, delivery times, or transfer options.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <motion.button
              key={q}
              type="button"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              onClick={() => submitQuestion(q)}
              disabled={isAsking}
              className="text-left text-xs px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md text-slate-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              {q}
            </motion.button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="mt-4 flex items-center gap-3"
        >
          <label htmlFor="ai-question-input" className="sr-only">
            Ask a supply question
          </label>
          <input
            id="ai-question-input"
            type="text"
            maxLength={500}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about any clinic, medicine batch, expiry date, or transfer..."
            className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
          <motion.button
            type="submit"
            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            disabled={isAsking || !question.trim()}
            className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <Send className={`w-3.5 h-3.5 ${isAsking ? 'animate-pulse' : ''}`} aria-hidden="true" />
            {isAsking ? 'Asking...' : 'Ask'}
          </motion.button>
        </form>

        {askError && (
          <div role="alert" className="mt-3 text-xs text-red-700 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
            {askError}
          </div>
        )}

        {qaHistory.length > 0 && (
          <div className="mt-5 divide-y divide-slate-200 border-t border-slate-200">
            {qaHistory.map((item, idx) => (
              <motion.div
                key={idx}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="py-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">{item.q}</span>
                  <span className="font-mono tabular-nums">{item.at}</span>
                </div>
                <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {item.a}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
