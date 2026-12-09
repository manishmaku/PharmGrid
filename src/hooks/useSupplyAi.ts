import { useState } from 'react';
import { fetchAiDecisionBrief, fetchAiQuestionAnswer } from '../engine/supplyStateHelpers';
import type { AIDecisionBrief } from '../types/supply';

export function useSupplyAi(
  getScenarioLabel: () => string,
  buildNetworkSnapshot: () => Record<string, unknown>,
  onStatusMessage: (msg: string) => void,
) {
  const [aiBrief, setAiBrief] = useState<AIDecisionBrief | null>(null);
  const [isLoadingBrief, setIsLoadingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const resetAiState = () => {
    setAiBrief(null);
    setBriefError(null);
  };

  const requestAIAnalysis = async () => {
    setIsLoadingBrief(true);
    setBriefError(null);
    try {
      const brief = await fetchAiDecisionBrief(getScenarioLabel(), buildNetworkSnapshot());
      setAiBrief(brief);
      onStatusMessage('AI briefing updated.');
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Unable to reach AI advisor.');
    } finally {
      setIsLoadingBrief(false);
    }
  };

  const askQuestion = async (question: string): Promise<string> =>
    fetchAiQuestionAnswer(question, getScenarioLabel(), buildNetworkSnapshot());

  return {
    aiBrief,
    isLoadingBrief,
    briefError,
    resetAiState,
    requestAIAnalysis,
    askQuestion,
  };
}
