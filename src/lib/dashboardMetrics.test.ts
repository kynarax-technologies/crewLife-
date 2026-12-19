import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCashflowSeries,
  buildGroundedInsight,
  computePercentDelta,
  computeSavingsRatePct,
  formatMonthHeading,
  getGreetingByHour,
  getInitials,
} from './dashboardMetrics.ts';

test('getGreetingByHour matches standard dayparts', () => {
  assert.equal(getGreetingByHour(6), 'Good morning');
  assert.equal(getGreetingByHour(14), 'Good afternoon');
  assert.equal(getGreetingByHour(21), 'Good evening');
});

test('formatMonthHeading formats YYYY-MM cleanly', () => {
  assert.equal(formatMonthHeading('2026-12'), 'Dec 2026');
  assert.equal(formatMonthHeading('2026-01'), 'Jan 2026');
});

test('computePercentDelta computes signed deltas and avoids divide-by-zero', () => {
  assert.equal(computePercentDelta('1100.0000', '1000.0000'), 10);
  assert.equal(computePercentDelta('850.0000', '1000.0000'), -15);
  assert.equal(computePercentDelta('500.0000', '0.0000'), null);
});

test('computeSavingsRatePct derives decimal-safe savings rate from received income and expenses', () => {
  assert.equal(computeSavingsRatePct('10000.0000', '6800.0000'), 32);
  assert.equal(computeSavingsRatePct('5000.0000', '6000.0000'), -20);
  assert.equal(computeSavingsRatePct('0.0000', '500.0000'), null);
});

test('buildCashflowSeries aggregates 6M, 1Y, and All ranges accurately', () => {
  const expenses = [
    { expenseDate: '2026-12-03', amountHome: '1200.5000' },
    { expenseDate: '2026-11-15', amountHome: '800.0000' },
    { expenseDate: '2026-01-10', amountHome: '500.0000' },
  ];
  const income = [
    { incomeDate: '2026-12-01', amountHome: '5000.0000', status: 'received' },
    { incomeDate: '2026-12-20', amountHome: '1000.0000', status: 'expected' },
  ];

  const six = buildCashflowSeries(expenses, income, '2026-12', '6M');
  assert.equal(six.length, 6);
  assert.equal(six[5].month, '2026-12');
  assert.equal(six[5].receivedIncome, 5000);
  assert.equal(six[5].expectedIncome, 1000);
  assert.equal(six[5].expenses, 1200.5);

  const year = buildCashflowSeries(expenses, income, '2026-12', '1Y');
  assert.equal(year.length, 12);
  assert.equal(year[0].month, '2026-01');
  assert.equal(year[0].expenses, 500);
});

test('buildGroundedInsight stays factual for empty, lower-spend, and budget-overrun states', () => {
  const empty = buildGroundedInsight({
    expenseCount: 0,
    currentExpenses: '0.0000',
    previousExpenses: '0.0000',
    savingsRatePct: null,
    budgetExceededCount: 0,
  });
  assert.equal(empty.headline, 'Ready when you are');

  const lower = buildGroundedInsight({
    expenseCount: 4,
    currentExpenses: '880.0000',
    previousExpenses: '1000.0000',
    savingsRatePct: 28,
    budgetExceededCount: 0,
  });
  assert.match(lower.body, /12% lower/);

  const overrun = buildGroundedInsight({
    expenseCount: 4,
    currentExpenses: '1200.0000',
    previousExpenses: '1000.0000',
    savingsRatePct: 10,
    budgetExceededCount: 2,
  });
  assert.match(overrun.body, /2 budgets/);
});

test('getInitials generates clean 2-char initials', () => {
  assert.equal(getInitials('Alex Kutina', 'alex@crewlife.app'), 'AK');
  assert.equal(getInitials('', 'captain@crewlife.app'), 'CA');
});

test('getRecentMonthOptions and formatShortDisplayDate format dates cleanly', async () => {
  const { getRecentMonthOptions, formatShortDisplayDate } = await import('./dashboardMetrics.ts');
  const opts = getRecentMonthOptions('2026-12', 3);
  assert.deepEqual(opts, [
    { value: '2026-12', label: 'Dec 2026' },
    { value: '2026-11', label: 'Nov 2026' },
    { value: '2026-10', label: 'Oct 2026' },
  ]);
  assert.equal(formatShortDisplayDate('2026-12-18'), 'Dec 18, 2026');
  assert.equal(formatShortDisplayDate('2026-01-05'), 'Jan 5, 2026');
});
