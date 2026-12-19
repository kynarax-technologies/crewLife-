import {
  addMoney,
  computePercent,
  convertCurrency,
  divideByCount,
  fromAmountBigInt,
  multiplyAndDivideByCount,
  subtractMoney,
  sumMoney,
  toAmountBigInt,
  toNumber,
} from './money.ts';

export interface ExpenseRecord {
  id: number;
  title: string;
  amountOriginal: string;
  currencyOriginal: string;
  exchangeRate: string;
  amountHome: string;
  homeCurrency: string;
  categoryName: string;
  expenseDate: string;
  tripId: number | null;
  isRecurring: boolean;
}

export interface IncomeRecord {
  id: number;
  title: string;
  status: string; // 'received' | 'expected'
  amountOriginal: string;
  currencyOriginal: string;
  amountHome: string;
  homeCurrency: string;
  categoryName: string;
  incomeDate: string;
}

export interface BudgetRecord {
  id: number;
  name: string;
  budgetType: string;
  categoryName: string;
  tripId: number | null;
  periodMonth: string;
  limitAmount: string;
  currency: string;
  alertThresholdPct: number;
}

export interface SavingsGoalRecord {
  id: number;
  name: string;
  goalType: string;
  targetAmount: string;
  currentAmount: string;
  currency: string;
  targetDate: string;
  contributionFrequency: string;
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getDaysInMonth(yearMonth: string): number {
  const [y, m] = yearMonth.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function computeMonthlySummary(
  expensesList: ExpenseRecord[],
  incomeList: IncomeRecord[],
  monthKey: string,
) {
  const monthExpenses = expensesList.filter((e) => getMonthKey(e.expenseDate) === monthKey);
  const monthIncome = incomeList.filter((i) => getMonthKey(i.incomeDate) === monthKey);

  const totalExpenses = sumMoney(monthExpenses.map((e) => e.amountHome));
  const receivedIncome = sumMoney(
    monthIncome.filter((i) => i.status === 'received').map((i) => i.amountHome),
  );
  const expectedIncome = sumMoney(
    monthIncome.filter((i) => i.status === 'expected').map((i) => i.amountHome),
  );
  const actualBalance = subtractMoney(receivedIncome, totalExpenses);
  const projectedBalance = subtractMoney(addMoney(receivedIncome, expectedIncome), totalExpenses);

  return {
    monthKey,
    totalExpenses,
    receivedIncome,
    expectedIncome,
    actualBalance,
    projectedBalance,
    expenseCount: monthExpenses.length,
    incomeCount: monthIncome.length,
  };
}

export function computeCategoryBreakdown(expensesList: ExpenseRecord[], monthKey?: string) {
  const filtered = monthKey
    ? expensesList.filter((e) => getMonthKey(e.expenseDate) === monthKey)
    : expensesList;

  const totals = new Map<string, bigint>();
  let grandTotal = 0n;

  for (const exp of filtered) {
    const val = toAmountBigInt(exp.amountHome);
    const key = exp.categoryName || 'Other';
    totals.set(key, (totals.get(key) ?? 0n) + val);
    grandTotal += val;
  }

  return Array.from(totals.entries())
    .map(([category, amt]) => ({
      category,
      amount: fromAmountBigInt(amt),
      numericAmount: toNumber(fromAmountBigInt(amt)),
      sharePct: computePercent(fromAmountBigInt(amt), fromAmountBigInt(grandTotal)),
    }))
    .sort((a, b) => (toAmountBigInt(b.amount) > toAmountBigInt(a.amount) ? 1 : -1));
}

export function computeBudgetUtilisation(
  budget: BudgetRecord,
  expensesList: ExpenseRecord[],
  todayIso: string, // YYYY-MM-DD
  rateToBudgetCurrency = '1',
) {
  const matching = expensesList.filter((exp) => {
    if (budget.budgetType === 'trip' && budget.tripId) {
      return exp.tripId === budget.tripId;
    }
    if (getMonthKey(exp.expenseDate) !== budget.periodMonth) {
      return false;
    }
    if (budget.budgetType === 'category' && budget.categoryName) {
      return exp.categoryName.toLowerCase() === budget.categoryName.toLowerCase();
    }
    if (budget.budgetType === 'family') {
      return ['family support', 'remittances'].includes(exp.categoryName.toLowerCase());
    }
    if (budget.budgetType === 'lifestyle') {
      return ['shopping', 'entertainment', 'food and dining', 'personal care'].includes(
        exp.categoryName.toLowerCase(),
      );
    }
    return true;
  });

  const spentHome = sumMoney(matching.map((m) => m.amountHome));
  const spentInBudgetCurrency = convertCurrency(spentHome, rateToBudgetCurrency);
  const remaining = subtractMoney(budget.limitAmount, spentInBudgetCurrency);
  const utilisedPct = computePercent(spentInBudgetCurrency, budget.limitAmount);

  // Projected end-of-month spending (linear run-rate estimate)
  const todayMonth = getMonthKey(todayIso);
  let projectedSpend = spentInBudgetCurrency;
  if (budget.periodMonth === todayMonth && budget.budgetType !== 'trip') {
    const dayOfMonth = Math.max(1, Number(todayIso.slice(8, 10)));
    const daysInMonth = getDaysInMonth(todayMonth);
    projectedSpend = multiplyAndDivideByCount(spentInBudgetCurrency, daysInMonth, dayOfMonth);
  }

  let status: 'healthy' | 'approaching' | 'exceeded' = 'healthy';
  if (toAmountBigInt(spentInBudgetCurrency) > toAmountBigInt(budget.limitAmount)) {
    status = 'exceeded';
  } else if (utilisedPct >= budget.alertThresholdPct) {
    status = 'approaching';
  }

  return {
    budgetId: budget.id,
    spent: spentInBudgetCurrency,
    remaining,
    utilisedPct,
    projectedSpend,
    status,
    matchingCount: matching.length,
  };
}

export function computeSavingsGoalMetrics(goal: SavingsGoalRecord, todayIso: string) {
  const remaining = subtractMoney(goal.targetAmount, goal.currentAmount);
  const isComplete = toAmountBigInt(remaining) <= 0n;
  const progressPct = Math.min(100, computePercent(goal.currentAmount, goal.targetAmount));

  const today = new Date(`${todayIso}T00:00:00Z`).getTime();
  const target = new Date(`${goal.targetDate}T00:00:00Z`).getTime();
  const daysLeft = Math.max(0, Math.ceil((target - today) / (1000 * 60 * 60 * 24)));

  let periodsLeft = 1;
  if (goal.contributionFrequency === 'weekly') {
    periodsLeft = Math.max(1, Math.ceil(daysLeft / 7));
  } else if (goal.contributionFrequency === 'biweekly') {
    periodsLeft = Math.max(1, Math.ceil(daysLeft / 14));
  } else {
    periodsLeft = Math.max(1, Math.ceil(daysLeft / 30.4375));
  }

  const requiredPerPeriod = isComplete ? '0.0000' : divideByCount(remaining, periodsLeft);

  return {
    goalId: goal.id,
    remaining: isComplete ? '0.0000' : remaining,
    progressPct,
    isComplete,
    daysLeft,
    periodsLeft,
    requiredPerPeriod,
  };
}

/**
 * Neutralize spreadsheet formula injection when exporting CSV files.
 * Any field beginning with =, +, -, @, \t, or \r gets a leading single quote.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}

export function estimateEndOfMonthForecast(
  summary: {
    receivedIncome: string;
    expectedIncome: string;
    totalExpenses: string;
  },
  upcomingCommitmentsTotal: string,
  dayOfMonth: number,
  daysInMonth: number,
) {
  const clampedDay = Math.max(1, Math.min(dayOfMonth, daysInMonth));
  const dailySpend = divideByCount(summary.totalExpenses, clampedDay);
  const projectedVariableExpenses = multiplyAndDivideByCount(
    summary.totalExpenses,
    daysInMonth,
    clampedDay,
  );
  const projectedTotalExpenses = addMoney(projectedVariableExpenses, upcomingCommitmentsTotal);
  const totalAvailableIncome = addMoney(summary.receivedIncome, summary.expectedIncome);
  const estimatedEndBalance = subtractMoney(totalAvailableIncome, projectedTotalExpenses);

  return {
    dailySpendPace: dailySpend,
    projectedVariableExpenses,
    upcomingCommitmentsTotal,
    projectedTotalExpenses,
    estimatedEndBalance,
    assumptions: `Estimate based on ${clampedDay} of ${daysInMonth} days elapsed, plus pending expected income and scheduled recurring commitments.`,
  };
}
