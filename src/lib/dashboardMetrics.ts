import { subtractMoney, toAmountBigInt, toNumber } from './money.ts';
import type { ExpenseRecord, IncomeRecord } from './calculations.ts';

export type CashflowRange = '6M' | '1Y' | 'All';

export interface CashflowPoint {
  month: string;
  label: string;
  receivedIncome: number;
  expectedIncome: number;
  expenses: number;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function getGreetingByHour(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function formatMonthHeading(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    return yearMonth;
  }
  return `${MONTH_SHORT[m - 1]} ${y}`;
}

export function formatMonthShort(yearMonth: string): string {
  const [, mStr] = yearMonth.split('-');
  const m = Number(mStr);
  if (!Number.isInteger(m) || m < 1 || m > 12) return yearMonth;
  return MONTH_SHORT[m - 1];
}

export function shiftMonthKey(yearMonth: string, offsetMonths: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const total = Number(yStr) * 12 + (Number(mStr) - 1) + offsetMonths;
  const nextY = Math.floor(total / 12);
  const nextM = (total % 12) + 1;
  return `${nextY}-${String(nextM).padStart(2, '0')}`;
}

/**
 * Returns rounded 1-decimal percentage change from previous -> current,
 * or null if previous is zero (avoiding fabricated deltas).
 */
export function computePercentDelta(current: string, previous: string): number | null {
  const currBig = toAmountBigInt(current);
  const prevBig = toAmountBigInt(previous);
  if (prevBig === 0n) return null;
  const absPrev = prevBig < 0n ? -prevBig : prevBig;
  const diff = currBig - prevBig;
  // Scale by 1000 for 1 decimal place percentage (e.g. 52 -> 5.2%)
  const scaled = (diff * 1000n) / absPrev;
  return Number(scaled) / 10;
}

/**
 * Savings rate = (receivedIncome - totalExpenses) / receivedIncome as whole-ish %.
 * Returns null if no income has been received this period.
 */
export function computeSavingsRatePct(receivedIncome: string, totalExpenses: string): number | null {
  const incBig = toAmountBigInt(receivedIncome);
  if (incBig <= 0n) return null;
  const netBig = toAmountBigInt(subtractMoney(receivedIncome, totalExpenses));
  const scaled = (netBig * 1000n) / incBig;
  return Math.round(Number(scaled)) / 10;
}

export function buildCashflowSeries(
  expensesList: Pick<ExpenseRecord, 'expenseDate' | 'amountHome'>[],
  incomeList: Pick<IncomeRecord, 'incomeDate' | 'amountHome' | 'status'>[],
  currentMonth: string,
  range: CashflowRange,
): CashflowPoint[] {
  const buckets = new Map<string, { rec: bigint; expInc: bigint; spend: bigint }>();

  const ensureBucket = (month: string) => {
    let b = buckets.get(month);
    if (!b) {
      b = { rec: 0n, expInc: 0n, spend: 0n };
      buckets.set(month, b);
    }
    return b;
  };

  for (const e of expensesList) {
    const m = e.expenseDate.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(m)) {
      ensureBucket(m).spend += toAmountBigInt(e.amountHome);
    }
  }
  for (const i of incomeList) {
    const m = i.incomeDate.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(m)) {
      const b = ensureBucket(m);
      if (i.status === 'received') {
        b.rec += toAmountBigInt(i.amountHome);
      } else {
        b.expInc += toAmountBigInt(i.amountHome);
      }
    }
  }

  let months: string[] = [];
  if (range === '6M') {
    for (let offset = -5; offset <= 0; offset++) {
      months.push(shiftMonthKey(currentMonth, offset));
    }
  } else if (range === '1Y') {
    for (let offset = -11; offset <= 0; offset++) {
      months.push(shiftMonthKey(currentMonth, offset));
    }
  } else {
    const sorted = Array.from(buckets.keys()).sort();
    if (sorted.length === 0) {
      for (let offset = -5; offset <= 0; offset++) {
        months.push(shiftMonthKey(currentMonth, offset));
      }
    } else {
      const earliest = sorted[0] < shiftMonthKey(currentMonth, -5) ? sorted[0] : shiftMonthKey(currentMonth, -5);
      const latest = sorted[sorted.length - 1] > currentMonth ? sorted[sorted.length - 1] : currentMonth;
      let cursor = earliest;
      let guard = 0;
      while (cursor <= latest && guard < 48) {
        months.push(cursor);
        cursor = shiftMonthKey(cursor, 1);
        guard += 1;
      }
    }
  }

  return months.map((m) => {
    const b = buckets.get(m);
    const scaleToNum = (v: bigint) => toNumber((Number(v) / 10000).toFixed(4));
    const hasMultiYear = months.length > 12;
    return {
      month: m,
      label: hasMultiYear ? `${formatMonthShort(m)} '${m.slice(2, 4)}` : formatMonthShort(m),
      receivedIncome: b ? scaleToNum(b.rec) : 0,
      expectedIncome: b ? scaleToNum(b.expInc) : 0,
      expenses: b ? scaleToNum(b.spend) : 0,
    };
  });
}

export function buildGroundedInsight(input: {
  expenseCount: number;
  currentExpenses: string;
  previousExpenses: string;
  topCategory?: { category: string; sharePct: number } | null;
  savingsRatePct: number | null;
  budgetExceededCount: number;
}): { headline: string; body: string } {
  if (input.expenseCount === 0 && input.savingsRatePct === null) {
    return {
      headline: 'Ready when you are',
      body: 'Log your first expense or income entry to unlock tailored monthly trends and budget guidance.',
    };
  }

  if (input.budgetExceededCount > 0) {
    return {
      headline: 'Budget check-in',
      body: `${input.budgetExceededCount} ${input.budgetExceededCount === 1 ? 'budget has' : 'budgets have'} exceeded its limit this month. Review details to stay aligned with your goals.`,
    };
  }

  const expDelta = computePercentDelta(input.currentExpenses, input.previousExpenses);
  if (expDelta !== null && expDelta < -1) {
    return {
      headline: 'Spending is trending down',
      body: `Your spending is ${Math.abs(expDelta)}% lower than last month.${
        input.savingsRatePct !== null && input.savingsRatePct > 0
          ? ` You are keeping ${input.savingsRatePct}% of received income.`
          : ''
      }`,
    };
  }

  if (expDelta !== null && expDelta > 10) {
    return {
      headline: 'Higher monthly pace',
      body: `Spending is ${expDelta}% higher than last month${
        input.topCategory ? `, led by ${input.topCategory.category} (${input.topCategory.sharePct}%)` : ''
      }.`,
    };
  }

  if (input.topCategory) {
    return {
      headline: 'Monthly snapshot',
      body: `${input.topCategory.category} accounts for ${input.topCategory.sharePct}% of this month's spending.${
        input.savingsRatePct !== null ? ` Current net savings rate: ${input.savingsRatePct}%.` : ''
      }`,
    };
  }

  return {
    headline: 'On steady footing',
    body: 'All recorded items are consolidated in your preferred currency. Ask CrewLife AI for deeper comparisons anytime.',
  };
}

export function getInitials(name: string, email: string): string {
  const source = name.trim() || email.trim();
  if (!source) return 'CL';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function getRecentMonthOptions(currentMonth: string, count = 12): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [];
  for (let offset = 0; offset < count; offset++) {
    const value = shiftMonthKey(currentMonth, -offset);
    options.push({ value, label: formatMonthHeading(value) });
  }
  return options;
}

export function formatShortDisplayDate(isoDate: string): string {
  const [yStr, mStr, dStr] = isoDate.slice(0, 10).split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d) || m < 1 || m > 12) {
    return isoDate;
  }
  return `${MONTH_SHORT[m - 1]} ${d}, ${y}`;
}
