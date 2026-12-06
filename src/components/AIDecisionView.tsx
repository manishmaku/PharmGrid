import React, { useState } from 'react';
import { Send, RefreshCw, AlertCircle } from 'lucide-react';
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
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string; at: string }>>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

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

        <button
          type="button"
          onClick={onGenerateBrief}
          disabled={isLoadingBrief}
          className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBrief ? 'animate-spin' : ''}`} aria-hidden="true" />
          {isLoadingBrief ? 'Analyzing Stock...' : brief ? 'Refresh AI Briefing' : 'Generate AI Briefing'}
        </button>
      </div>

      {/* Error State */}
      {briefError && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" aria-hidden="true" />
          <div>
            <div className="font-semibold">AI Analysis Unavailable</div>
            <p className="text-xs mt-0.5 text-red-700">{briefError}</p>
          </div>
        </div>
      )}

      {/* Loading Skeleton State */}
      {isLoadingBrief && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 animate-pulse" aria-busy="true" aria-label="Generating AI decision briefing">
          <div className="h-5 bg-slate-200 rounded w-2/3" />
          <div className="h-4 bg-slate-100 rounded w-full" />
          <div className="h-4 bg-slate-100 rounded w-5/6" />
          <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-28 bg-slate-100 rounded" />
            <div className="h-28 bg-slate-100 rounded" />
          </div>
        </div>
      )}

      {/* Empty State */}
      {!isLoadingBrief && !brief && !briefError && (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            Get a Simple Summary of What Needs Attention
          </h2>
          <p className="text-sm text-slate-600 max-w-xl mx-auto mt-1.5">
            Click below to let the AI review stock levels across all three clinics and write a clear action plan.
          </p>
          <button
            type="button"
            onClick={onGenerateBrief}
            className="mt-4 px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            Generate AI Briefing
          </button>
        </div>
      )}

      {/* Populated Brief */}
      {!isLoadingBrief && brief && (
        <div className="space-y-6">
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
                <div key={idx} className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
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
                </div>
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
        </div>
      )}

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
            <button
              key={q}
              type="button"
              onClick={() => submitQuestion(q)}
              disabled={isAsking}
              className="text-left text-xs px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md text-slate-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              {q}
            </button>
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
          <button
            type="submit"
            disabled={isAsking || !question.trim()}
            className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            {isAsking ? 'Asking...' : 'Ask'}
          </button>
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
              <div key={idx} className="py-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">{item.q}</span>
                  <span className="font-mono tabular-nums">{item.at}</span>
                </div>
                <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {item.a}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
