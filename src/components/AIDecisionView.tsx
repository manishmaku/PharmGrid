import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, RefreshCw, AlertCircle, Bot } from 'lucide-react';
import { useReactiveMotion } from '../hooks/useReactiveMotion';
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
  'Why is Facility A low on Epinephrine 1mg/mL?',
  'Which transfers stop shortages and expiry waste?',
  'What needs an urgent supplier order today?',
];

export const AIDecisionView: React.FC<AIDecisionViewProps> = ({
  brief,
  isLoadingBrief,
  briefError,
  scenarioLabel,
  onGenerateBrief,
  onAskQuestion,
}) => {
  const { prefersReducedMotion, breatheScale, breatheY } = useReactiveMotion();
  const [question, setQuestion] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string; at: string }>>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const showBotLoading = isLoadingBrief;

  const submitQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isAsking) return;
    setLastQuestion(trimmed);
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
    <motion.div
      style={prefersReducedMotion ? undefined : { scale: breatheScale, y: breatheY }}
      className="space-y-6 pb-16"
    >
      {/* Header Control Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs text-slate-600 flex items-center gap-2 font-mono">
            <span>{scenarioLabel}</span>
            {brief?.generatedAt && (
              <span>
                · {new Date(brief.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
          <h1 className="text-lg font-semibold text-slate-900 mt-0.5">
            AI Supply Advisor
          </h1>
        </div>

        <motion.button
          type="button"
          whileHover={prefersReducedMotion ? undefined : { y: -1 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          onClick={onGenerateBrief}
          disabled={isLoadingBrief}
          title="Build an AI summary of low stock, sharing, and orders"
          className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBrief ? 'animate-spin' : ''}`} aria-hidden="true" />
          {isLoadingBrief ? 'Analyzing...' : brief ? 'Refresh Briefing' : 'Generate Briefing'}
        </motion.button>
      </div>

      {briefError && !showBotLoading && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between gap-3 text-xs text-red-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{briefError}</span>
          </div>
          <button
            type="button"
            onClick={onGenerateBrief}
            className="px-3 py-1 bg-white border border-red-300 text-red-800 font-semibold rounded-md hover:bg-red-100 shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Animated AI Supply Bot Loading Screen (Shown strictly while actively analyzing) */}
      <AnimatePresence mode="wait">
        {showBotLoading ? (
          <motion.div
            key="ai-bot-loading"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="bg-white border border-slate-200 rounded-lg p-7 flex flex-col items-center justify-center text-center space-y-3"
            aria-busy="true"
            aria-label="AI Supply Bot scanning clinic stock"
          >
            <svg viewBox="0 0 180 104" className="w-40 h-auto" aria-hidden="true">
              <motion.circle
                cx="90"
                cy="52"
                r="40"
                fill="none"
                stroke="#CCFBF1"
                strokeWidth="3"
                strokeDasharray="16 8"
                animate={prefersReducedMotion ? undefined : { rotate: 360 }}
                transition={{ duration: 2.6, repeat: Infinity, ease: 'linear' }}
                style={{ transformOrigin: '90px 52px' }}
              />
              <rect x="64" y="32" width="52" height="38" rx="10" fill="#0F172A" />
              <line x1="90" y1="20" x2="90" y2="32" stroke="#0F766E" strokeWidth="2.5" />
              <motion.circle
                cx="90"
                cy="18"
                r="4"
                fill="#14B8A6"
                animate={prefersReducedMotion ? undefined : { scale: [1, 1.35, 1] }}
                transition={{ duration: 0.75, repeat: Infinity }}
                style={{ transformOrigin: '90px 18px' }}
              />
              <rect x="72" y="42" width="36" height="12" rx="6" fill="#1E293B" />
              <motion.circle
                cx="82"
                cy="48"
                r="3"
                fill="#2DD4BF"
                animate={prefersReducedMotion ? undefined : { opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 0.7, repeat: Infinity }}
              />
              <motion.circle
                cx="98"
                cy="48"
                r="3"
                fill="#2DD4BF"
                animate={prefersReducedMotion ? undefined : { opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 0.7, repeat: Infinity, delay: 0.2 }}
              />
              <motion.rect
                x="74"
                y="59"
                width="8"
                height="6"
                rx="1"
                fill="#14B8A6"
                animate={prefersReducedMotion ? undefined : { scaleY: [0.6, 1.25, 0.6] }}
                transition={{ duration: 0.65, repeat: Infinity }}
                style={{ transformOrigin: '78px 65px' }}
              />
              <motion.rect
                x="86"
                y="59"
                width="8"
                height="6"
                rx="1"
                fill="#38BDF8"
                animate={prefersReducedMotion ? undefined : { scaleY: [1.25, 0.6, 1.25] }}
                transition={{ duration: 0.65, repeat: Infinity }}
                style={{ transformOrigin: '90px 65px' }}
              />
              <motion.rect
                x="98"
                y="59"
                width="8"
                height="6"
                rx="1"
                fill="#F59E0B"
                animate={prefersReducedMotion ? undefined : { scaleY: [0.8, 1.3, 0.8] }}
                transition={{ duration: 0.65, repeat: Infinity }}
                style={{ transformOrigin: '102px 65px' }}
              />
            </svg>

            <div className="text-sm font-semibold text-slate-900">
              {isLoadingBrief ? 'Analyzing Clinic Stock...' : 'AI Supply Advisor Ready'}
            </div>
          </motion.div>
        ) : !brief && !briefError ? (
          <motion.div
            key="ai-empty-state"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white border border-slate-200 rounded-lg p-7 text-center space-y-3"
          >
            <div className="mx-auto w-10 h-10 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center">
              <Bot className="w-5 h-5 text-teal-700" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              Live Stock Action Plan
            </h2>
            <motion.button
              type="button"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={onGenerateBrief}
              className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              Generate Briefing
            </motion.button>
          </motion.div>
        ) : brief ? (
          <motion.div
            key="ai-populated-brief"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs font-medium text-teal-800">Headline</div>
              <h2 className="text-base font-semibold text-slate-900 mt-1 text-balance">
                {brief.headline}
              </h2>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">Priority Actions</h2>
              </div>
              <div className="divide-y divide-slate-200">
                {brief.rootCauseAnalysis.map((item, idx) => (
                  <motion.div
                    key={idx}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                  >
                    <div className="lg:col-span-4">
                      <div className="font-semibold text-slate-900 text-sm">{item.medicineName}</div>
                      <div
                        className={`text-xs font-semibold mt-0.5 ${
                          item.priority === 'Critical'
                            ? 'text-red-700'
                            : item.priority === 'High'
                              ? 'text-amber-800'
                              : 'text-slate-600'
                        }`}
                      >
                        {item.priority} · {item.affectedFacilities.join(', ')}
                      </div>
                    </div>
                    <div className="lg:col-span-5 text-sm font-medium text-slate-900">
                      {item.recommendedAction}
                    </div>
                    <div className="lg:col-span-3 text-xs font-medium text-emerald-700 lg:text-right">
                      {item.riskReductionImpact}
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Interactive Supply Q&A */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900">Ask AI</h2>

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
          className="mt-3 flex items-center gap-2.5"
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
            placeholder="Ask about stock, expiry, or transfers..."
            className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
          <motion.button
            type="submit"
            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            disabled={isAsking || !question.trim()}
            className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <Send className={`w-3.5 h-3.5 ${isAsking ? 'animate-pulse' : ''}`} aria-hidden="true" />
            {isAsking ? 'Asking...' : 'Ask'}
          </motion.button>
        </form>

        {askError && (
          <div role="alert" className="mt-3 text-xs text-red-700 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {askError}
            </span>
            {lastQuestion && (
              <button
                type="button"
                onClick={() => submitQuestion(lastQuestion)}
                className="px-2.5 py-0.5 bg-red-50 border border-red-200 text-red-800 font-semibold rounded hover:bg-red-100 shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {qaHistory.length > 0 && (
          <div className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
            {qaHistory.map((item, idx) => (
              <motion.div
                key={idx}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="py-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs text-slate-600">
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
    </motion.div>
  );
};
