import net from 'node:net';
import tls from 'node:tls';
import type { Duplex } from 'node:stream';

export interface RateLimitDecision {
  count: number;
  retryAfterSec: number;
}

export interface RateLimitStore {
  readonly kind: 'memory' | 'upstash-rest' | 'redis-tcp';
  increment(key: string, windowMs: number): Promise<RateLimitDecision>;
}

const KEY_PREFIX = 'pharmgrid:rl:';

export function createInMemoryRateLimitStore(): RateLimitStore {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return {
    kind: 'memory',
    async increment(key: string, windowMs: number): Promise<RateLimitDecision> {
      const now = Date.now();
      const existing = hits.get(key);

      if (!existing || now > existing.resetAt) {
        hits.set(key, { count: 1, resetAt: now + windowMs });
        if (hits.size > 500) {
          for (const [entryKey, val] of hits.entries()) {
            if (now > val.resetAt) hits.delete(entryKey);
          }
        }
        return {
          count: 1,
          retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)),
        };
      }

      existing.count += 1;
      return {
        count: existing.count,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    },
  };
}

export function createUpstashRestRateLimitStore(options: {
  url: string;
  token: string;
  fetchImpl?: typeof fetch;
}): RateLimitStore {
  const parsed = new URL(options.url.trim());
  if (parsed.protocol !== 'https:') {
    throw new Error('UPSTASH_REDIS_REST_URL must use https://');
  }
  const baseUrl = parsed.origin + parsed.pathname.replace(/\/+$/, '');
  const fetchFn = options.fetchImpl ?? fetch;

  async function runPipeline(commands: string[][]): Promise<Array<{ result?: unknown; error?: string }>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    try {
      const res = await fetchFn(`${baseUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${options.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(commands),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Upstash Redis HTTP ${res.status}`);
      }
      const data = (await res.json()) as Array<{ result?: unknown; error?: string }>;
      if (!Array.isArray(data)) {
        throw new Error('Invalid Upstash Redis pipeline response');
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    kind: 'upstash-rest',
    async increment(key: string, windowMs: number): Promise<RateLimitDecision> {
      const fullKey = `${KEY_PREFIX}${key}`;
      const results = await runPipeline([
        ['INCR', fullKey],
        ['PTTL', fullKey],
      ]);
      if (results[0]?.error) throw new Error(results[0].error);
      const count = Number(results[0]?.result ?? 1);
      const pttl = Number(results[1]?.result ?? -1);

      if (count <= 1 || pttl <= 0) {
        await runPipeline([['PEXPIRE', fullKey, String(windowMs)]]);
        return {
          count,
          retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)),
        };
      }

      return {
        count,
        retryAfterSec: Math.max(1, Math.ceil(pttl / 1000)),
      };
    },
  };
}

function encodeRespCommand(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const bytes = Buffer.byteLength(arg, 'utf8');
    out += `$${bytes}\r\n${arg}\r\n`;
  }
  return out;
}

export function parseRespValues(buffer: string): Array<string | number | null> {
  const values: Array<string | number | null> = [];
  let cursor = 0;

  while (cursor < buffer.length) {
    const prefix = buffer[cursor];
    const lineEnd = buffer.indexOf('\r\n', cursor);
    if (lineEnd === -1) break;
    const line = buffer.slice(cursor + 1, lineEnd);

    if (prefix === '+' || prefix === '-') {
      if (prefix === '-') {
        throw new Error(`Redis error: ${line}`);
      }
      values.push(line);
      cursor = lineEnd + 2;
    } else if (prefix === ':') {
      values.push(Number(line));
      cursor = lineEnd + 2;
    } else if (prefix === '$') {
      const len = Number(line);
      if (len < 0) {
        values.push(null);
        cursor = lineEnd + 2;
      } else {
        const start = lineEnd + 2;
        if (buffer.length < start + len + 2) break;
        values.push(buffer.slice(start, start + len));
        cursor = start + len + 2;
      }
    } else {
      throw new Error(`Unsupported RESP type: ${prefix}`);
    }
  }

  return values;
}

export type RedisSocketFactory = (opts: {
  host: string;
  port: number;
  useTls: boolean;
}) => Duplex;

export function createRedisTcpRateLimitStore(options: {
  redisUrl: string;
  connectFn?: RedisSocketFactory;
}): RateLimitStore {
  const parsed = new URL(options.redisUrl.trim());
  if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
    throw new Error('REDIS_URL must start with redis:// or rediss://');
  }
  const useTls = parsed.protocol === 'rediss:';
  const host = parsed.hostname || '127.0.0.1';
  const port = Number(parsed.port || 6379);
  const password = parsed.password ? decodeURIComponent(parsed.password) : undefined;
  const username = parsed.username ? decodeURIComponent(parsed.username) : undefined;
  const dbIndex = parsed.pathname.replace(/^\//, '').trim();

  const openSocket: RedisSocketFactory =
    options.connectFn ??
    ((cfg) =>
      cfg.useTls
        ? tls.connect({ host: cfg.host, port: cfg.port })
        : net.connect({ host: cfg.host, port: cfg.port }));

  async function sendCommands(commands: string[][]): Promise<Array<string | number | null>> {
    return new Promise((resolve, reject) => {
      const socket = openSocket({ host, port, useTls });
      let chunks = '';
      let settled = false;

      const finish = (err: Error | null, res?: Array<string | number | null>) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        if (err) reject(err);
        else resolve(res ?? []);
      };

      const timer = setTimeout(() => {
        finish(new Error('Redis TCP request timed out'));
      }, 600);

      socket.on('error', (err: Error) => finish(err));
      socket.on('data', (chunk: Buffer | string) => {
        chunks += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
        try {
          const parsedResponses = parseRespValues(chunks);
          if (parsedResponses.length >= commands.length) {
            finish(null, parsedResponses.slice(0, commands.length));
          }
        } catch (err) {
          finish(err instanceof Error ? err : new Error(String(err)));
        }
      });

      const payload = commands.map(encodeRespCommand).join('');
      socket.write(payload);
    });
  }

  return {
    kind: 'redis-tcp',
    async increment(key: string, windowMs: number): Promise<RateLimitDecision> {
      const fullKey = `${KEY_PREFIX}${key}`;
      const prefixCmds: string[][] = [];
      if (password) {
        prefixCmds.push(username ? ['AUTH', username, password] : ['AUTH', password]);
      }
      if (dbIndex && /^\d+$/.test(dbIndex) && dbIndex !== '0') {
        prefixCmds.push(['SELECT', dbIndex]);
      }

      const cmds = [...prefixCmds, ['INCR', fullKey], ['PTTL', fullKey]];
      const responses = await sendCommands(cmds);
      const count = Number(responses[prefixCmds.length] ?? 1);
      const pttl = Number(responses[prefixCmds.length + 1] ?? -1);

      if (count <= 1 || pttl <= 0) {
        await sendCommands([...prefixCmds, ['PEXPIRE', fullKey, String(windowMs)]]);
        return {
          count,
          retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)),
        };
      }

      return {
        count,
        retryAfterSec: Math.max(1, Math.ceil(pttl / 1000)),
      };
    },
  };
}

export function createResilientRateLimitStore(
  primary: RateLimitStore,
  fallback: RateLimitStore = createInMemoryRateLimitStore(),
): RateLimitStore {
  return {
    kind: primary.kind,
    async increment(key: string, windowMs: number): Promise<RateLimitDecision> {
      try {
        return await primary.increment(key, windowMs);
      } catch {
        return fallback.increment(key, windowMs);
      }
    },
  };
}

export function createEnvRateLimitStore(
  env: Record<string, string | undefined> = process.env,
): RateLimitStore {
  const memoryFallback = createInMemoryRateLimitStore();
  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (upstashUrl && upstashToken) {
    try {
      return createResilientRateLimitStore(
        createUpstashRestRateLimitStore({ url: upstashUrl, token: upstashToken }),
        memoryFallback,
      );
    } catch {
      return memoryFallback;
    }
  }

  const redisUrl = env.REDIS_URL?.trim();
  if (redisUrl) {
    try {
      return createResilientRateLimitStore(
        createRedisTcpRateLimitStore({ redisUrl }),
        memoryFallback,
      );
    } catch {
      return memoryFallback;
    }
  }

  return memoryFallback;
}
