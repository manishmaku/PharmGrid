import type { Request, Response, NextFunction } from 'express';

export interface ValidatedSnapshot {
  facilities: Array<{ id?: string; code?: string; name?: string; beds?: number }>;
  inventoryAndForecasts: Array<Record<string, unknown>>;
  expiryRisks: Array<Record<string, unknown>>;
  transferProposals: Array<Record<string, unknown>>;
  procurementRecommendations: Array<Record<string, unknown>>;
}

export function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  // Strip ASCII control characters except standard newline/tab
  const cleaned = input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
  return cleaned.slice(0, maxLen);
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function sanitizeRecordArray(
  arr: unknown,
  allowedKeys: string[],
  maxItems: number,
): Array<Record<string, unknown>> {
  if (!Array.isArray(arr)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (const item of arr.slice(0, maxItems)) {
    if (!isPlainObject(item)) continue;
    const cleanItem: Record<string, unknown> = {};
    for (const key of allowedKeys) {
      const v = item[key];
      if (typeof v === 'string') {
        cleanItem[key] = sanitizeText(v, 160);
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        cleanItem[key] = v;
      } else if (typeof v === 'boolean') {
        cleanItem[key] = v;
      }
    }
    out.push(cleanItem);
  }
  return out;
}

export function validateSnapshot(raw: unknown): { ok: true; data: ValidatedSnapshot } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Invalid network snapshot format.' };
  }

  const facilities = sanitizeRecordArray(raw.facilities, ['id', 'code', 'name', 'beds'], 20);
  const inventoryAndForecasts = sanitizeRecordArray(
    raw.inventoryAndForecasts,
    [
      'facility',
      'medicine',
      'storage',
      'leadTimeDays',
      'totalUnits',
      'unit',
      'dailyBurnRate',
      'daysOfCover',
      'riskLevel',
      'projectedWasteUnits',
      'earliestExpiryDays',
    ],
    100,
  );
  const expiryRisks = sanitizeRecordArray(
    raw.expiryRisks,
    [
      'lotNumber',
      'facilityCode',
      'medicineName',
      'quantity',
      'daysUntilExpiry',
      'projectedWasteUnits',
      'recommendedAction',
      'targetFacilityCode',
    ],
    50,
  );
  const transferProposals = sanitizeRecordArray(
    raw.transferProposals,
    [
      'id',
      'medicine',
      'from',
      'to',
      'lotNumber',
      'batchExpiryDays',
      'qty',
      'status',
      'destCoverBefore',
      'destCoverAfter',
      'wastePreventedUnits',
    ],
    50,
  );
  const procurementRecommendations = sanitizeRecordArray(
    raw.procurementRecommendations,
    [
      'id',
      'medicine',
      'supplier',
      'leadTimeDays',
      'networkStock',
      'networkDailyBurn',
      'networkDaysOfCover',
      'recommendedOrderQty',
      'urgency',
      'status',
    ],
    50,
  );

  if (inventoryAndForecasts.length === 0) {
    return { ok: false, error: 'Network snapshot must include inventory forecast records.' };
  }

  return {
    ok: true,
    data: {
      facilities,
      inventoryAndForecasts,
      expiryRisks,
      transferProposals,
      procurementRecommendations,
    },
  };
}

export function validateQuestion(raw: unknown): { ok: true; question: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Question must be plain text.' };
  }
  const cleaned = sanitizeText(raw, 500);
  if (cleaned.length < 3) {
    return { ok: false, error: 'Please enter a question with at least 3 characters.' };
  }
  return { ok: true, question: cleaned };
}

export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
}

export function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const record = hits.get(ip);

    if (!record || now > record.resetAt) {
      hits.set(ip, { count: 1, resetAt: now + options.windowMs });
      // Bound map growth under heavy churn
      if (hits.size > 1000) {
        for (const [key, val] of hits.entries()) {
          if (now > val.resetAt) hits.delete(key);
        }
      }
      next();
      return;
    }

    if (record.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Too many AI requests. Please wait ${retryAfterSec} seconds before trying again.`,
      });
      return;
    }

    record.count += 1;
    next();
  };
}
