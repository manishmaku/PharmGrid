import express from 'express';
import { GoogleGenAI, type GenerateContentParameters } from '@google/genai';
import {
  buildAgentCommandRequest,
  buildAskRequest,
  buildDecisionBriefRequest,
} from './aiPrompts.ts';
import {
  createRateLimiter,
  requireJsonContentType,
  sanitizeAgentCommandPlan,
  sanitizeDecisionBrief,
  sanitizeText,
  securityHeadersMiddleware,
  validateQuestion,
  validateSnapshot,
} from './security.ts';
import { createEnvRateLimitStore, type RateLimitStore } from './rateLimitStore.ts';

export interface AiModelsClient {
  models: {
    generateContent: GoogleGenAI['models']['generateContent'];
  };
}

function getGeminiClient(): AiModelsClient | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function waitMs(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('503 AI request timed out. Please tap Retry.'));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function extractReadableErrorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unexpected server error calling AI service.');
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: { message?: string }; message?: string };
      if (parsed?.error?.message) return parsed.error.message;
      if (parsed?.message) return parsed.message;
    } catch {
      // Keep raw string when partial JSON cannot be parsed cleanly
    }
  }
  return raw;
}

export function parseModelJsonSafe(rawText: string): Record<string, unknown> {
  let clean = rawText.trim();
  if (clean.startsWith('```')) {
    clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }
  if (!clean.startsWith('{')) {
    const firstBrace = clean.indexOf('{');
    const lastBrace = clean.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      clean = clean.slice(firstBrace, lastBrace + 1);
    }
  }
  if (!clean) {
    throw new Error('503 Empty response from AI service.');
  }
  const parsed = JSON.parse(clean);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('503 Unexpected response shape from AI service.');
  }
  return parsed as Record<string, unknown>;
}

export function isQuotaExhaustedError(err: unknown): boolean {
  const msg = extractReadableErrorText(err).toUpperCase();
  return msg.includes('RESOURCE_EXHAUSTED') || msg.includes('QUOTA EXCEEDED') || msg.includes('429');
}

export function isTransientAiOverload(err: unknown): boolean {
  const msg = extractReadableErrorText(err).toUpperCase();
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('OVERLOADED') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('QUOTA EXCEEDED') ||
    msg.includes('429') ||
    msg.includes('TIMED OUT') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET')
  );
}

/**
 * Calls `gemini-4-hydrogen` with a fast backoff retry on transient overload (skipping retry
 * if daily/minute quota is exhausted), then tries `gemini-3.1-flash-lite` up to 2 attempts.
 */
export async function generateContentResilient(
  ai: AiModelsClient,
  request: Omit<GenerateContentParameters, 'model'>,
) {
  let primaryError: unknown;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await withTimeout(
        ai.models.generateContent({
          ...request,
          model: 'gemini-4-hydrogen',
        }),
        9_000,
      );
    } catch (err) {
      primaryError = err;
      if (!isTransientAiOverload(err)) {
        throw err;
      }
      if (isQuotaExhaustedError(err)) {
        break;
      }
      if (attempt === 0) {
        await waitMs(220);
      }
    }
  }

  const fallbackConfig = request.config ? { ...request.config } : undefined;
  if (fallbackConfig && 'thinkingConfig' in fallbackConfig) {
    delete fallbackConfig.thinkingConfig;
  }

  let fallbackError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await withTimeout(
        ai.models.generateContent({
          ...request,
          config: fallbackConfig,
          model: 'gemini-3.1-flash-lite',
        }),
        9_000,
      );
    } catch (err) {
      fallbackError = err;
      if (!isTransientAiOverload(err) || attempt === 1) {
        break;
      }
      await waitMs(350);
    }
  }

  if (isQuotaExhaustedError(primaryError) && fallbackError && isTransientAiOverload(fallbackError)) {
    throw primaryError;
  }
  throw fallbackError ?? primaryError;
}

export function formatErrorResponse(err: unknown) {
  const message = extractReadableErrorText(err);
  const upper = message.toUpperCase();
  if (upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
    return {
      status: 401,
      message: 'AI key check failed. Please verify your API key in Settings > Secrets.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA EXCEEDED') || upper.includes('429')) {
    return {
      status: 429,
      message:
        'Free-tier AI request limit reached on this key. Select a billing-enabled key in Settings > Secrets or retry later.',
    };
  }
  if (
    upper.includes('503') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('TIMED OUT')
  ) {
    return {
      status: 500,
      message: 'AI servers are temporarily busy due to high traffic. Please tap Retry in a few seconds.',
    };
  }
  if (upper.includes('JSON') || upper.includes('PATTERN') || upper.includes('SYNTAX')) {
    return {
      status: 500,
      message: 'AI reply could not be read cleanly. Please tap Retry.',
    };
  }
  return { status: 500, message };
}

export function createApiApp(
  options: {
    rateLimitMax?: number;
    rateLimitStore?: RateLimitStore;
    aiClientFactory?: () => AiModelsClient | null;
  } = {},
) {
  const resolveAiClient = options.aiClientFactory ?? getGeminiClient;
  const rateLimitStore = options.rateLimitStore ?? createEnvRateLimitStore();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use('/api', requireJsonContentType);
  app.use(express.json({ limit: '256kb' }));

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ error: 'Malformed JSON request body.' });
        return;
      }
      if (
        typeof err === 'object' &&
        err !== null &&
        'type' in err &&
        (err as { type?: string }).type === 'entity.too.large'
      ) {
        res.status(413).json({ error: 'Request payload exceeds the 256 KB limit.' });
        return;
      }
      next(err);
    },
  );

  const aiRateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: options.rateLimitMax ?? 25,
    store: rateLimitStore,
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rateLimitStore: rateLimitStore.kind });
  });

  app.post('/api/ai/decision-brief', aiRateLimiter, async (req, res) => {
    const ai = resolveAiClient();
    if (!ai) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate live AI briefings.',
      });
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      const snapshotCheck = validateSnapshot(body?.snapshot);
      if (!snapshotCheck.ok) {
        res.status(400).json({ error: snapshotCheck.error });
        return;
      }

      const scenarioLabel = sanitizeText(body?.scenarioLabel, 80) || 'Normal Day';
      const response = await generateContentResilient(
        ai,
        buildDecisionBriefRequest(snapshotCheck.data, scenarioLabel),
      );

      const parsed = parseModelJsonSafe(response.text ?? '{}');
      res.json({
        ...sanitizeDecisionBrief(parsed),
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatErrorResponse(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/ask', aiRateLimiter, async (req, res) => {
    const ai = resolveAiClient();
    if (!ai) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to use AI Supply Advisor.',
      });
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      const qCheck = validateQuestion(body?.question);
      if (!qCheck.ok) {
        res.status(400).json({ error: qCheck.error });
        return;
      }

      const snapshotCheck = validateSnapshot(body?.snapshot);
      if (!snapshotCheck.ok) {
        res.status(400).json({ error: snapshotCheck.error });
        return;
      }

      const scenarioLabel = sanitizeText(body?.scenarioLabel, 80) || 'Normal Day';
      const response = await generateContentResilient(
        ai,
        buildAskRequest(qCheck.question, snapshotCheck.data, scenarioLabel),
      );

      const answerText = (response.text ?? '').trim();
      if (!answerText) {
        throw new Error('503 Empty response from AI service.');
      }

      res.json({
        answer: answerText,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatErrorResponse(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/agent-command', aiRateLimiter, async (req, res) => {
    const ai = resolveAiClient();
    if (!ai) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run AI agent commands.',
      });
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      const cmdCheck = validateQuestion(body?.command);
      if (!cmdCheck.ok) {
        res.status(400).json({ error: cmdCheck.error });
        return;
      }

      const snapshotCheck = validateSnapshot(body?.snapshot);
      if (!snapshotCheck.ok) {
        res.status(400).json({ error: snapshotCheck.error });
        return;
      }

      const response = await generateContentResilient(
        ai,
        buildAgentCommandRequest(cmdCheck.question, snapshotCheck.data),
      );

      const parsed = parseModelJsonSafe(response.text ?? '{}');
      res.json(sanitizeAgentCommandPlan(parsed));
    } catch (err) {
      const formatted = formatErrorResponse(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Never let unknown /api routes fall through to SPA index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}
