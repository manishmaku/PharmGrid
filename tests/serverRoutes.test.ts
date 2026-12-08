import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  createApiApp,
  formatErrorResponse,
  isTransientAiOverload,
  parseModelJsonSafe,
} from '../src/server/app.ts';

async function withServer(
  rateLimitMax: number,
  fn: (baseUrl: string) => Promise<void>,
) {
  const app = createApiApp({ rateLimitMax });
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
  assert.equal(formatted.status, 503);
  assert.ok(!formatted.message.includes('{'));
  assert.ok(formatted.message.includes('temporarily busy'));
});

test('parseModelJsonSafe strips markdown fences and unknown /api routes return clean JSON 404', async () => {
  const parsed = parseModelJsonSafe('```json\n{"headline":"Ready","newRules":[]}\n```');
  assert.equal(parsed.headline, 'Ready');

  await withServer(25, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/non-existent`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { error?: string };
    assert.ok(body.error?.includes('not found'));
  });
});


