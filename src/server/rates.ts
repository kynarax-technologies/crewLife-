import { and, desc, eq, isNull, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { exchangeRates } from '../db/schema.ts';
import { fromRateBigInt, parseScaled, formatScaled } from '../lib/money.ts';
import { DEFAULT_USD_RATES } from '../db/seed.ts';

export interface ResolvedRate {
  rate: string; // 8-decimal string: 1 baseCurrency = rate targetCurrency
  source: string;
  timestamp: Date;
}

/**
 * Resolves exact exchange rate to convert 1 unit of `fromCurrency` into `toCurrency`.
 * Priority:
 * 1. Same currency -> 1.00000000
 * 2. Explicit manual override supplied for this transaction
 * 3. User's saved pair override
 * 4. Global direct pair or inverse pair
 * 5. Cross-rate via USD reference table
 */
export async function resolveExchangeRate(
  userId: number,
  fromCurrency: string,
  toCurrency: string,
  manualOverride?: string,
): Promise<ResolvedRate> {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();

  if (from === to) {
    return {
      rate: '1.00000000',
      source: 'Same Currency',
      timestamp: new Date(),
    };
  }

  if (manualOverride && Number(manualOverride) > 0) {
    return {
      rate: fromRateBigInt(parseScaled(manualOverride, 8)),
      source: 'Manual transaction rate',
      timestamp: new Date(),
    };
  }

  // Fetch user overrides and global rates involving either currency or USD
  const rows = await db
    .select()
    .from(exchangeRates)
    .where(or(eq(exchangeRates.userId, userId), isNull(exchangeRates.userId)))
    .orderBy(desc(exchangeRates.effectiveAt));

  // Direct user override
  const directUser = rows.find(
    (r) => r.userId === userId && r.baseCurrency === from && r.targetCurrency === to,
  );
  if (directUser) {
    return {
      rate: directUser.rate,
      source: directUser.source || 'User manual rate',
      timestamp: directUser.effectiveAt,
    };
  }

  // Inverse user override
  const inverseUser = rows.find(
    (r) => r.userId === userId && r.baseCurrency === to && r.targetCurrency === from,
  );
  if (inverseUser) {
    const inv = invertRate(inverseUser.rate);
    return {
      rate: inv,
      source: `${inverseUser.source || 'User manual rate'} (inverse)`,
      timestamp: inverseUser.effectiveAt,
    };
  }

  // Cross-rate using USD base (prefers user's USD->X rate over global USD->X rate)
  const findUsdRate = (code: string): { rate: string; source: string; timestamp: Date } | null => {
    if (code === 'USD') {
      return { rate: '1.00000000', source: 'USD Base', timestamp: new Date() };
    }
    const userRate = rows.find(
      (r) => r.userId === userId && r.baseCurrency === 'USD' && r.targetCurrency === code,
    );
    if (userRate) {
      return { rate: userRate.rate, source: userRate.source, timestamp: userRate.effectiveAt };
    }
    const globalRate = rows.find(
      (r) => r.userId === null && r.baseCurrency === 'USD' && r.targetCurrency === code,
    );
    if (globalRate) {
      return { rate: globalRate.rate, source: globalRate.source, timestamp: globalRate.effectiveAt };
    }
    if (DEFAULT_USD_RATES[code]) {
      return {
        rate: DEFAULT_USD_RATES[code],
        source: 'CrewLife Reference Rate',
        timestamp: new Date(),
      };
    }
    return null;
  };

  const usdToFrom = findUsdRate(from);
  const usdToTo = findUsdRate(to);

  if (usdToFrom && usdToTo) {
    // 1 from = (usdToTo / usdToFrom) to
    const rTo = parseScaled(usdToTo.rate, 8);
    const rFrom = parseScaled(usdToFrom.rate, 8);
    const scale = 10n ** 8n;
    const cross = (rTo * scale + rFrom / 2n) / rFrom;
    return {
      rate: formatScaled(cross, 8),
      source:
        usdToFrom.source === usdToTo.source ? usdToFrom.source : `${usdToFrom.source} / ${usdToTo.source}`,
      timestamp: usdToFrom.timestamp > usdToTo.timestamp ? usdToFrom.timestamp : usdToTo.timestamp,
    };
  }

  throw new Error(`No exchange rate available for ${from} to ${to}. Please enter a manual rate.`);
}

function invertRate(rateStr: string): string {
  const r = parseScaled(rateStr, 8);
  if (r <= 0n) throw new Error('Exchange rate must be greater than zero.');
  const scale = 10n ** 16n;
  const inv = (scale + r / 2n) / r;
  return formatScaled(inv, 8);
}

export async function listEffectiveRates(userId: number) {
  return db
    .select()
    .from(exchangeRates)
    .where(or(eq(exchangeRates.userId, userId), isNull(exchangeRates.userId)))
    .orderBy(desc(exchangeRates.effectiveAt));
}

export interface LiveUsdRatesResult {
  rates: Record<string, string>; // 1 USD = X <CODE> as 8-decimal strings
  updatedAt: string;
  source: string;
}

const LIVE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const LIVE_REFRESH_COOLDOWN_MS = 60 * 1000; // 1 minute minimum between upstream calls
let liveCache: { data: LiveUsdRatesResult; fetchedAt: number } | null = null;

/**
 * Fetches public USD reference exchange rates from open.er-api.com (no API key required).
 * Uses a 1-hour in-memory cache and 4-second timeout; returns null on failure so callers
 * fall back cleanly to persisted PostgreSQL exchange rates.
 */
export async function getLiveUsdRates(forceRefresh = false): Promise<LiveUsdRatesResult | null> {
  const now = Date.now();
  if (liveCache) {
    const ageMs = now - liveCache.fetchedAt;
    if (!forceRefresh && ageMs < LIVE_CACHE_TTL_MS) {
      return liveCache.data;
    }
    if (forceRefresh && ageMs < LIVE_REFRESH_COOLDOWN_MS) {
      return liveCache.data;
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return liveCache?.data ?? null;

    const json = (await res.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: Record<string, unknown>;
    };

    if (json.result !== 'success' || !json.rates || typeof json.rates !== 'object') {
      return liveCache?.data ?? null;
    }

    const normalized: Record<string, string> = {};
    for (const [rawCode, rawVal] of Object.entries(json.rates)) {
      const code = rawCode.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(code)) continue;
      if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal <= 0) continue;
      normalized[code] = fromRateBigInt(parseScaled(rawVal, 8));
    }

    if (!normalized['USD']) {
      normalized['USD'] = '1.00000000';
    }

    let updatedAt = new Date().toISOString();
    if (typeof json.time_last_update_utc === 'string') {
      const parsedDate = new Date(json.time_last_update_utc);
      if (!Number.isNaN(parsedDate.getTime())) {
        updatedAt = parsedDate.toISOString();
      }
    }

    const data: LiveUsdRatesResult = {
      rates: normalized,
      updatedAt,
      source: 'Live FX (open.er-api.com)',
    };
    liveCache = { data, fetchedAt: now };
    return data;
  } catch {
    return liveCache?.data ?? null;
  } finally {
    clearTimeout(timeout);
  }
}

