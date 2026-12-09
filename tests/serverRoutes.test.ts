import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  createApiApp,
  formatErrorResponse,
  isTransientAiOverload,
  parseModelJsonSafe,
  type AiModelsClient,
} from '../src/server/app.ts';

async function withServer(
  rateLimitMax: number,
  fn: (baseUrl: string) => Promise<void>,
  aiClientFactory?: () => AiModelsClient | null,
) {
  const app = createApiApp({ rateLimitMax, aiClientFactory });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

async function withTemporaryApiKey(tempKey: string | undefined, fn: () => Promise<void>) {
  const prev = process.env.GEMINI_API_KEY;
  if (tempKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = tempKey;
  }
  try {
    await fn();
  } finally {
    if (prev === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = prev;
    }
  }
}

test('GET /api/health returns 200 and full security headers', async () => {
  await withServer(25, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
    assert.ok(res.headers.get('content-security-policy')?.includes("object-src 'none'"));
  });
});

test('POST /api/* enforces application/json, rejects malformed JSON, and caps payload size at 256 KB', async () => {
  await withServer(25, async (baseUrl) => {
    const plainRes = await fetch(`${baseUrl}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'hello',
    });
    assert.equal(plainRes.status, 415);

    const badJsonRes = await fetch(`${baseUrl}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(badJsonRes.status, 400);

    const hugePayload = JSON.stringify({ question: 'Test', snapshot: { pad: 'x'.repeat(270_000) } });
    const tooLargeRes = await fetch(`${baseUrl}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: hugePayload,
    });
    assert.equal(tooLargeRes.status, 413);
  });
});

test('All AI endpoints handle missing GEMINI_API_KEY gracefully with 500 JSON errors', async () => {
  await withTemporaryApiKey(undefined, async () => {
    await withServer(25, async (baseUrl) => {
      for (const endpoint of ['/api/ai/decision-brief', '/api/ai/ask', '/api/ai/agent-command']) {
        const res = await fetch(`${baseUrl}${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshot: {} }),
        });
        assert.equal(res.status, 500);
        const body = (await res.json()) as { error?: string };
        assert.ok(body.error?.includes('GEMINI_API_KEY'));
      }
    });
  });
});

test('AI decision-brief, ask, and agent-command reject invalid input payloads cleanly with 400', async () => {
  await withTemporaryApiKey('test-dummy-key-validation-only', async () => {
    await withServer(25, async (baseUrl) => {
      const briefBad = await fetch(`${baseUrl}/api/ai/decision-brief`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot: { inventoryAndForecasts: [] } }),
      });
      assert.equal(briefBad.status, 400);

      const askShort = await fetch(`${baseUrl}/api/ai/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'hi', snapshot: {} }),
      });
      assert.equal(askShort.status, 400);

      const askBadSnapshot = await fetch(`${baseUrl}/api/ai/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Valid question here', snapshot: null }),
      });
      assert.equal(askBadSnapshot.status, 400);

      const cmdBad = await fetch(`${baseUrl}/api/ai/agent-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: '', snapshot: {} }),
      });
      assert.equal(cmdBad.status, 400);

      const cmdBadSnapshot = await fetch(`${baseUrl}/api/ai/agent-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: 'Auto order heparin', snapshot: { inventoryAndForecasts: [] } }),
      });
      assert.equal(cmdBadSnapshot.status, 400);
    });
  });
});

test('AI endpoints rate limit excess requests cleanly with 429 and Retry-After', async () => {
  await withServer(2, async (baseUrl) => {
    for (let i = 0; i < 2; i += 1) {
      await fetch(`${baseUrl}/api/ai/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Test question?', snapshot: {} }),
      });
    }
    const limitedRes = await fetch(`${baseUrl}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Third request', snapshot: {} }),
    });
    assert.equal(limitedRes.status, 429);
    assert.ok(limitedRes.headers.get('retry-after'));
  });
});

test('formatErrorResponse unwraps raw 503 UNAVAILABLE JSON errors cleanly for users', () => {
  const rawJsonErr = new Error(
    '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}',
  );
  assert.equal(isTransientAiOverload(rawJsonErr), true);
  const formatted = formatErrorResponse(rawJsonErr);
  assert.equal(formatted.status, 500);
  assert.ok(!formatted.message.includes('{'));
  assert.ok(formatted.message.includes('temporarily busy'));

  assert.equal(formatErrorResponse(new Error('API_KEY_INVALID')).status, 401);
  assert.equal(formatErrorResponse(new Error('RESOURCE_EXHAUSTED')).status, 429);
  assert.equal(formatErrorResponse(new SyntaxError('Unexpected token in JSON')).status, 500);
  assert.equal(formatErrorResponse(new Error('Unexpected upstream crash')).status, 500);
});

test('parseModelJsonSafe strips markdown fences and unknown /api routes return clean JSON 404', async () => {
  const parsed = parseModelJsonSafe('```json\n{"headline":"Ready","newRules":[]}\n```');
  assert.equal(parsed.headline, 'Ready');
  assert.throws(() => parseModelJsonSafe('   '), /Empty response/);
  assert.throws(() => parseModelJsonSafe('[1,2,3]'), /Unexpected response shape/);

  await withServer(25, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/non-existent`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { error?: string };
    assert.ok(body.error?.includes('not found'));
  });
});

test('AI routes succeed, retry transient 503s onto fallback model, and guard empty or malformed responses', async () => {
  const validSnapshot = {
    facilities: [{ id: 'FAC-A', code: 'Clinic A', name: 'Central Clinic' }],
    inventoryAndForecasts: [
      { facility: 'Clinic A', medicine: 'Zinc 20mg (MED-C42)', totalUnits: 12, daysOfCover: 3 },
    ],
  };

  let callModels: string[] = [];
  let capturedPrompts: string[] = [];
  const stubClient: AiModelsClient = {
    models: {
      generateContent: (async (params: { model: string; contents: string }) => {
        callModels.push(params.model);
        capturedPrompts.push(String(params.contents));
        if (callModels.length <= 2) {
          throw new Error('503 UNAVAILABLE');
        }
        if (String(params.contents).includes('rootCauseAnalysis') || String(params.contents).includes('Active Simulation Scenario')) {
          return {
            text: JSON.stringify({
              headline: 'Clinic A needs Zinc soon',
              executiveSummary: 'Move stock from Clinic B.',
              rootCauseAnalysis: [
                {
                  medicineName: 'Zinc 20mg',
                  affectedFacilities: ['Clinic A'],
                  whyShortageOccurs: 'Only 3 days left.',
                  recommendedAction: 'Send 20 packs.',
                  riskReductionImpact: 'Covers 15 days.',
                  priority: 'Critical',
                },
              ],
              redistributionGuidance: 'Transfer oldest batch first.',
              procurementGuidance: 'Order 100 units.',
              confidenceNotes: 'Based on 14-day averages.',
            }),
          };
        }
        if (String(params.contents).includes('<user_command>')) {
          return {
            text: JSON.stringify({
              explanation: 'Added Zinc threshold rule.',
              newRules: [
                {
                  label: 'Reorder Zinc below 7 days',
                  medicineId: 'MED-C42',
                  triggerDaysLeft: 7,
                  policy: 'transfer_then_order',
                },
              ],
              immediateActions: [{ type: 'place_order', medicineId: 'MED-C42', quantity: 60 }],
            }),
          };
        }
        return { text: 'Clinic A has 3 days of Zinc left.' };
      }) as never,
    },
  };

  await withServer(25, async (baseUrl) => {
    const briefRes = await fetch(`${baseUrl}/api/ai/decision-brief`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenarioLabel: 'Monsoon', snapshot: validSnapshot }),
    });
    assert.equal(briefRes.status, 200);
    const briefBody = (await briefRes.json()) as { headline: string; generatedAt: string };
    assert.equal(briefBody.headline, 'Clinic A needs Zinc soon');
    assert.ok(briefBody.generatedAt);
    assert.deepEqual(callModels, ['gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite']);

    const askRes = await fetch(`${baseUrl}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'How much Zinc is left?', snapshot: validSnapshot }),
    });
    assert.equal(askRes.status, 200);
    const askBody = (await askRes.json()) as { answer: string };
    assert.equal(askBody.answer, 'Clinic A has 3 days of Zinc left.');

    const cmdRes = await fetch(`${baseUrl}/api/ai/agent-command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: 'Keep Zinc stocked', snapshot: validSnapshot }),
    });
    assert.equal(cmdRes.status, 200);
    const cmdBody = (await cmdRes.json()) as { newRules: Array<{ medicineId: string }> };
    assert.equal(cmdBody.newRules[0].medicineId, 'MED-C42');
    assert.ok(capturedPrompts.some((p) => p.includes('Zinc 20mg (MED-C42)')));
  }, () => stubClient);

  const emptyClient: AiModelsClient = {
    models: {
      generateContent: (async () => ({ text: '   ' })) as never,
    },
  };
  await withServer(25, async (baseUrl) => {
    const emptyAskRes = await fetch(`${baseUrl}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Status check?', snapshot: validSnapshot }),
    });
    assert.equal(emptyAskRes.status, 500);
  }, () => emptyClient);

  const quotaThenFallbackCalls: string[] = [];
  const quotaFallbackClient: AiModelsClient = {
    models: {
      generateContent: (async (params: { model: string }) => {
        quotaThenFallbackCalls.push(params.model);
        if (params.model === 'gemini-4-hydrogen') {
          throw new Error('429 RESOURCE_EXHAUSTED');
        }
        if (quotaThenFallbackCalls.length === 2) {
          throw new Error('503 UNAVAILABLE');
        }
        return { text: 'Recovered on lite fallback retry.' };
      }) as never,
    },
  };
  await withServer(25, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Check status?', snapshot: validSnapshot }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { answer: string };
    assert.equal(body.answer, 'Recovered on lite fallback retry.');
    assert.deepEqual(quotaThenFallbackCalls, [
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
      'gemini-3.1-flash-lite',
    ]);
  }, () => quotaFallbackClient);
});



test('Shared distributed RateLimitStore enforces limit across multiple server instances', async () => {
  const { createInMemoryRateLimitStore } = await import('../src/server/rateLimitStore.ts');
  const sharedStore = createInMemoryRateLimitStore();

  const appA = createApiApp({ rateLimitMax: 2, rateLimitStore: sharedStore });
  const appB = createApiApp({ rateLimitMax: 2, rateLimitStore: sharedStore });
  const serverA = http.createServer(appA);
  const serverB = http.createServer(appB);

  await new Promise<void>((r) => serverA.listen(0, '127.0.0.1', () => r()));
  await new Promise<void>((r) => serverB.listen(0, '127.0.0.1', () => r()));

  const portA = (serverA.address() as { port: number }).port;
  const portB = (serverB.address() as { port: number }).port;

  try {
    const healthRes = await fetch(`http://127.0.0.1:${portA}/api/health`);
    const healthBody = (await healthRes.json()) as { ok: boolean; rateLimitStore: string };
    assert.equal(healthBody.ok, true);
    assert.equal(healthBody.rateLimitStore, 'memory');

    await fetch(`http://127.0.0.1:${portA}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'One', snapshot: {} }),
    });
    const res2 = await fetch(`http://127.0.0.1:${portB}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Two', snapshot: {} }),
    });
    assert.notEqual(res2.status, 429);

    const res3 = await fetch(`http://127.0.0.1:${portA}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Three', snapshot: {} }),
    });
    assert.equal(res3.status, 429);
    assert.ok(res3.headers.get('retry-after'));
  } finally {
    await new Promise<void>((r) => serverA.close(() => r()));
    await new Promise<void>((r) => serverB.close(() => r()));
  }
});
