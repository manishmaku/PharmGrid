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
  const isProd = process.env.NODE_ENV === 'production';
  const scriptSrc = isProd
    ? "script-src 'self' https://apis.google.com https://nomadic-baton-rg33w.firebaseapp.com"
    : "script-src 'self' 'unsafe-inline' https://apis.google.com https://nomadic-baton-rg33w.firebaseapp.com";

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Origin-Agent-Cluster', '?1');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  // Iframe-compatible Content Security Policy (permits AI Studio preview & Firebase Auth popup)
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; ${scriptSrc}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://lh3.googleusercontent.com; connect-src 'self' ws: wss: https://*.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://www.googleapis.com; frame-src 'self' https://nomadic-baton-rg33w.firebaseapp.com https://*.firebaseapp.com https://accounts.google.com; form-action 'self'; object-src 'none'; base-uri 'self'`,
  );
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
}

export function requireJsonContentType(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (req.method === 'POST' && !req.is('application/json')) {
    res.status(415).json({ error: 'Content-Type must be application/json.' });
    return;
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
      if (hits.size > 500) {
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

const MEDICINE_ID_PATTERN = /^MED-([XYZHMOS]|C[0-9]{1,8})$/;
function isAllowedMedicineId(val: unknown): val is string {
  return typeof val === 'string' && (val === 'ALL' || MEDICINE_ID_PATTERN.test(val));
}
const ALLOWED_POLICIES = new Set(['auto_transfer', 'auto_order', 'transfer_then_order']);
const ALLOWED_ACTION_TYPES = new Set([
  'dispatch_transfer',
  'place_order',
  'advance_days',
  'enable_autopilot',
  'disable_autopilot',
]);

export function sanitizeAgentCommandPlan(raw: unknown) {
  const obj = isPlainObject(raw) ? raw : {};
  const explanation =
    sanitizeText(obj.explanation, 500) ||
    'Updated automation plan based on your command.';

  const rawRules = Array.isArray(obj.newRules) ? obj.newRules.slice(0, 5) : [];
  const newRules = rawRules
    .filter(isPlainObject)
    .map((r) => {
      const medId = isAllowedMedicineId(r.medicineId) ? r.medicineId : 'ALL';
      const policy = typeof r.policy === 'string' && ALLOWED_POLICIES.has(r.policy)
        ? r.policy
        : 'transfer_then_order';
      const rawDays = typeof r.triggerDaysLeft === 'number' && Number.isFinite(r.triggerDaysLeft)
        ? r.triggerDaysLeft
        : 7;
      const triggerDaysLeft = Math.max(1, Math.min(60, Math.round(rawDays)));
      const orderQty =
        typeof r.orderQuantityOverride === 'number' && Number.isFinite(r.orderQuantityOverride)
          ? Math.max(10, Math.min(2000, Math.round(r.orderQuantityOverride)))
          : undefined;
      return {
        label: sanitizeText(r.label, 120) || `Keep ${medId} above ${triggerDaysLeft} days`,
        medicineId: medId,
        triggerDaysLeft,
        policy,
        ...(orderQty !== undefined ? { orderQuantityOverride: orderQty } : {}),
      };
    });

  const rawActions = Array.isArray(obj.immediateActions) ? obj.immediateActions.slice(0, 6) : [];
  const immediateActions = rawActions
    .filter(isPlainObject)
    .filter((a) => typeof a.type === 'string' && ALLOWED_ACTION_TYPES.has(a.type))
    .map((a) => ({
      type: a.type as string,
      ...(isAllowedMedicineId(a.medicineId)
        ? { medicineId: a.medicineId }
        : {}),
      ...(typeof a.quantity === 'number' && Number.isFinite(a.quantity)
        ? { quantity: Math.max(1, Math.min(2000, Math.round(a.quantity))) }
        : {}),
      ...(typeof a.days === 'number' && Number.isFinite(a.days)
        ? { days: Math.max(1, Math.min(14, Math.round(a.days))) }
        : {}),
    }));

  return { explanation, newRules, immediateActions };
}

const ALLOWED_PRIORITIES = new Set(['Critical', 'High', 'Moderate']);

export function sanitizeDecisionBrief(raw: unknown) {
  const obj = isPlainObject(raw) ? raw : {};
  const rawCauses = Array.isArray(obj.rootCauseAnalysis) ? obj.rootCauseAnalysis.slice(0, 8) : [];

  const rootCauseAnalysis = rawCauses.filter(isPlainObject).map((item) => ({
    medicineName: sanitizeText(item.medicineName, 120) || 'Essential Medicine',
    affectedFacilities: Array.isArray(item.affectedFacilities)
      ? item.affectedFacilities
          .slice(0, 10)
          .map((f) => sanitizeText(f, 80))
          .filter(Boolean)
      : [],
    whyShortageOccurs: sanitizeText(item.whyShortageOccurs, 400) || 'Daily usage exceeds remaining shelf stock.',
    recommendedAction: sanitizeText(item.recommendedAction, 400) || 'Review transfer or supplier order.',
    riskReductionImpact: sanitizeText(item.riskReductionImpact, 240) || 'Prevents near-term stockout risk.',
    priority: (typeof item.priority === 'string' && ALLOWED_PRIORITIES.has(item.priority)
      ? item.priority
      : 'Moderate') as 'Critical' | 'High' | 'Moderate',
  }));

  return {
    headline: sanitizeText(obj.headline, 240) || 'Supply intelligence briefing ready.',
    executiveSummary: sanitizeText(obj.executiveSummary, 800) || 'Review critical clinics and expiring batches below.',
    rootCauseAnalysis,
    redistributionGuidance: sanitizeText(obj.redistributionGuidance, 600) || 'Prioritize oldest-expiry clinic transfers.',
    procurementGuidance: sanitizeText(obj.procurementGuidance, 600) || 'Order medicines without internal surplus.',
    confidenceNotes: sanitizeText(obj.confidenceNotes, 400) || 'Monitor 14-day consumption trends and lead times.',
  };
}
