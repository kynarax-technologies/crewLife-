import { formatScaled, parseScaled } from './money.ts';

export interface SimpleRateRow {
  userId: number | null;
  baseCurrency: string;
  targetCurrency: string;
  rate: string;
  source: string;
  isManual: boolean;
  effectiveAt: string;
}

export interface ResolvedUsdDisplayRate {
  targetCurrency: string;
  rate: string; // 8-decimal string: 1 USD = rate targetCurrency
  inverseRate: string; // 8-decimal string: 1 targetCurrency = inverseRate USD
  source: string;
  updatedAt: string;
  isManual: boolean;
  isLive: boolean;
  liveMarketRate: string | null;
}

/**
 * Computes exact inverse (1 / rate) rounded half-up to 8 decimal places.
 */
export function invertExchangeRate(rateStr: string): string {
  const r = parseScaled(rateStr, 8);
  if (r <= 0n) {
    throw new Error('Exchange rate must be greater than zero.');
  }
  const scale = 10n ** 16n;
  const inv = (scale + r / 2n) / r;
  return formatScaled(inv, 8);
}

/**
 * Selects the default target currency to compare against USD.
 * Uses the user's preferred currency, or EUR when preferredCurrency is already USD.
 */
export function getDefaultUsdTarget(preferredCurrency: string, override?: string | null): string {
  const cleanedOverride = override?.trim().toUpperCase();
  if (cleanedOverride && /^[A-Z]{3}$/.test(cleanedOverride) && cleanedOverride !== 'USD') {
    return cleanedOverride;
  }
  const pref = preferredCurrency.trim().toUpperCase();
  if (pref && pref !== 'USD') return pref;
  return 'EUR';
}

/**
 * Formats an 8-decimal exchange rate string cleanly for compact UI display.
 * Preserves 4 decimals for small rates (< 1) and trims trailing zeroes beyond 2 decimals.
 */
export function formatExchangeRateDisplay(rateStr: string): string {
  const num = Number(rateStr);
  if (!Number.isFinite(num) || num <= 0) return '—';
  const decimals = num < 2 ? 4 : num >= 100 ? 2 : 4;
  const fixed = num.toFixed(decimals);
  // Keep at least 2 decimal places while trimming redundant trailing zeros (e.g. 3.6400 -> 3.64)
  return fixed.replace(/(\.\d{2,}?)0+$/, '$1');
}

/**
 * Resolves the USD -> target rate for the top-bar currency forecast readout.
 * Priority:
 * 1. User's explicit manual override (USD -> target or inverse target -> USD)
 * 2. Live upstream USD rate (when available)
 * 3. Global persisted reference rate from PostgreSQL
 */
export function resolveUsdDisplayFromSources(
  targetCurrency: string,
  userId: number,
  persistedRates: SimpleRateRow[],
  liveRates: Record<string, string> | null,
  liveUpdatedAt: string | null,
  liveSource = 'Live FX (open.er-api.com)',
): ResolvedUsdDisplayRate | null {
  const target = targetCurrency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(target)) return null;

  if (target === 'USD') {
    return {
      targetCurrency: 'USD',
      rate: '1.00000000',
      inverseRate: '1.00000000',
      source: 'Base Currency',
      updatedAt: new Date().toISOString(),
      isManual: false,
      isLive: false,
      liveMarketRate: '1.00000000',
    };
  }

  const liveMarketRate = liveRates?.[target] ?? null;

  const userDirect = persistedRates.find(
    (r) => r.userId === userId && r.baseCurrency === 'USD' && r.targetCurrency === target,
  );
  if (userDirect) {
    return {
      targetCurrency: target,
      rate: userDirect.rate,
      inverseRate: invertExchangeRate(userDirect.rate),
      source: userDirect.source || 'Custom rate',
      updatedAt: userDirect.effectiveAt,
      isManual: true,
      isLive: false,
      liveMarketRate,
    };
  }

  const userInverse = persistedRates.find(
    (r) => r.userId === userId && r.baseCurrency === target && r.targetCurrency === 'USD',
  );
  if (userInverse) {
    const inv = invertExchangeRate(userInverse.rate);
    return {
      targetCurrency: target,
      rate: inv,
      inverseRate: userInverse.rate,
      source: `${userInverse.source || 'Custom rate'} (inverse)`,
      updatedAt: userInverse.effectiveAt,
      isManual: true,
      isLive: false,
      liveMarketRate,
    };
  }

  if (liveMarketRate) {
    return {
      targetCurrency: target,
      rate: liveMarketRate,
      inverseRate: invertExchangeRate(liveMarketRate),
      source: liveSource,
      updatedAt: liveUpdatedAt || new Date().toISOString(),
      isManual: false,
      isLive: true,
      liveMarketRate,
    };
  }

  const globalDirect = persistedRates.find(
    (r) => r.userId === null && r.baseCurrency === 'USD' && r.targetCurrency === target,
  );
  if (globalDirect) {
    return {
      targetCurrency: target,
      rate: globalDirect.rate,
      inverseRate: invertExchangeRate(globalDirect.rate),
      source: globalDirect.source || 'CrewLife Reference Rate',
      updatedAt: globalDirect.effectiveAt,
      isManual: false,
      isLive: false,
      liveMarketRate: null,
    };
  }

  return null;
}
