/**
 * Decimal-safe monetary arithmetic using scaled BigInt integers.
 * Amounts are stored with 4 decimal places (SCALE_AMOUNT = 10_000n).
 * Exchange rates are stored with 8 decimal places (SCALE_RATE = 100_000_000n).
 * Avoids IEEE-754 floating-point drift on all balance calculations.
 */

const AMOUNT_DECIMALS = 4;
const RATE_DECIMALS = 8;
const AMOUNT_SCALE = 10n ** BigInt(AMOUNT_DECIMALS);
const RATE_SCALE = 10n ** BigInt(RATE_DECIMALS);

export function parseScaled(input: string | number, decimals: number): bigint {
  const raw = typeof input === 'number' ? input.toFixed(decimals) : input.trim();
  if (!raw || !/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid decimal value: ${raw}`);
  }
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPart, fracPart = ''] = unsigned.split('.');
  const padded = (fracPart + '0'.repeat(decimals + 1)).slice(0, decimals + 1);
  const kept = padded.slice(0, decimals);
  const roundDigit = Number(padded[decimals]);
  let scaled = BigInt(intPart) * 10n ** BigInt(decimals) + BigInt(kept || '0');
  if (roundDigit >= 5) {
    scaled += 1n;
  }
  return negative ? -scaled : scaled;
}

export function formatScaled(value: bigint, decimals: number): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const scale = 10n ** BigInt(decimals);
  const intPart = abs / scale;
  const fracPart = (abs % scale).toString().padStart(decimals, '0');
  return `${negative ? '-' : ''}${intPart.toString()}.${fracPart}`;
}

export function toAmountBigInt(input: string | number): bigint {
  return parseScaled(input, AMOUNT_DECIMALS);
}

export function fromAmountBigInt(value: bigint): string {
  return formatScaled(value, AMOUNT_DECIMALS);
}

export function toRateBigInt(input: string | number): bigint {
  return parseScaled(input, RATE_DECIMALS);
}

export function fromRateBigInt(value: bigint): string {
  return formatScaled(value, RATE_DECIMALS);
}

/** Add two decimal strings safely with 4-decimal precision. */
export function addMoney(a: string | number, b: string | number): string {
  return fromAmountBigInt(toAmountBigInt(a) + toAmountBigInt(b));
}

/** Subtract b from a safely with 4-decimal precision. */
export function subtractMoney(a: string | number, b: string | number): string {
  return fromAmountBigInt(toAmountBigInt(a) - toAmountBigInt(b));
}

/** Sum an array of decimal strings safely. */
export function sumMoney(values: Array<string | number>): string {
  let total = 0n;
  for (const v of values) {
    total += toAmountBigInt(v);
  }
  return fromAmountBigInt(total);
}

/**
 * Convert an amount using an exact exchange rate (amount * rate),
 * rounded half-up to 4 decimal places.
 */
export function convertCurrency(amount: string | number, exchangeRate: string | number): string {
  const amt = toAmountBigInt(amount);
  const rate = toRateBigInt(exchangeRate);
  if (rate <= 0n) {
    throw new Error('Exchange rate must be greater than zero.');
  }
  const negative = amt < 0n;
  const absProduct = (negative ? -amt : amt) * rate;
  const half = RATE_SCALE / 2n;
  const rounded = (absProduct + half) / RATE_SCALE;
  return fromAmountBigInt(negative ? -rounded : rounded);
}

/** Compute percentage (part / whole) * 100 rounded to 1 decimal place. */
export function computePercent(part: string | number, whole: string | number): number {
  const p = toAmountBigInt(part);
  const w = toAmountBigInt(whole);
  if (w <= 0n) return 0;
  // Scale by 1000 for 1 decimal place (basis points * 10)
  const scaled = (p * 1000n + w / 2n) / w;
  return Number(scaled) / 10;
}

/** Normalize a decimal string for display (e.g., "1234.5600" -> 1234.56). */
export function toNumber(amount: string | number): number {
  return Number(formatScaled(toAmountBigInt(amount), AMOUNT_DECIMALS));
}

/** Divide amount by positive integer count rounded half-up to 4 decimals. */
export function divideByCount(amount: string | number, count: number): string {
  if (!Number.isFinite(count) || count <= 0) {
    return fromAmountBigInt(toAmountBigInt(amount));
  }
  const scaledCount = parseScaled(count, 4);
  if (scaledCount <= 0n) return '0.0000';
  const amt = toAmountBigInt(amount);
  const negative = amt < 0n;
  const num = (negative ? -amt : amt) * AMOUNT_SCALE;
  const rounded = (num + scaledCount / 2n) / scaledCount;
  return fromAmountBigInt(negative ? -rounded : rounded);
}

/** Exact (amount * multiplier) / divisor with a single half-up round to 4 decimals. */
export function multiplyAndDivideByCount(
  amount: string | number,
  multiplier: number,
  divisor: number,
): string {
  if (!Number.isFinite(divisor) || divisor <= 0) {
    return fromAmountBigInt(toAmountBigInt(amount));
  }
  const amt = toAmountBigInt(amount);
  const negative = amt < 0n;
  const num = (negative ? -amt : amt) * BigInt(Math.round(multiplier));
  const den = BigInt(Math.round(divisor));
  if (den <= 0n) return '0.0000';
  const rounded = (num + den / 2n) / den;
  return fromAmountBigInt(negative ? -rounded : rounded);
}

export function formatMoneyDisplay(
  amount: string | number,
  currencyCode: string,
  currencyDecimals = 2,
): string {
  try {
    const val = toNumber(amount);
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: currencyDecimals,
      maximumFractionDigits: currencyDecimals,
    }).format(val);
  } catch {
    return `${currencyCode} ${toNumber(amount).toFixed(currencyDecimals)}`;
  }
}

export function getCurrencyDecimals(code: string): number {
  const zeroDecimal = new Set(['JPY', 'KRW', 'VND']);
  const threeDecimal = new Set(['BHD', 'KWD', 'OMR', 'JOD']);
  if (zeroDecimal.has(code)) return 0;
  if (threeDecimal.has(code)) return 3;
  return 2;
}
