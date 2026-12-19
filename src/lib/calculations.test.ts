import test from 'node:test';
import assert from 'node:assert/strict';
import { addMoney, convertCurrency, subtractMoney, sumMoney, computePercent } from './money.ts';
import {
  buildCsv,
  computeBudgetUtilisation,
  computeCategoryBreakdown,
  computeMonthlySummary,
  computeSavingsGoalMetrics,
  escapeCsvCell,
  estimateEndOfMonthForecast,
} from './calculations.ts';
import { aiProposedActionSchema, expenseSchema } from './validators.ts';

test('decimal-safe arithmetic avoids IEEE-754 floating point drift', () => {
  assert.equal(addMoney('0.1', '0.2'), '0.3000');
  assert.equal(subtractMoney('1000.00', '333.33'), '666.6700');
  assert.equal(sumMoney(['19.99', '0.01', '120.50']), '140.5000');
});

test('multi-currency conversion preserves precision and rounds half-up', () => {
  // 45 EUR * 3.9450 QAR/EUR = 177.5250 QAR
  assert.equal(convertCurrency('45', '3.9450'), '177.5250');
  // 100 USD * 3.6400 QAR/USD = 364.0000 QAR
  assert.equal(convertCurrency('100', '3.64'), '364.0000');
  // Reject non-positive exchange rates
  assert.throws(() => convertCurrency('100', '0'));
});

test('monthly summary strictly separates received and expected income', () => {
  const summary = computeMonthlySummary(
    [
      {
        id: 1,
        title: 'Dinner in Paris',
        amountOriginal: '45',
        currencyOriginal: 'EUR',
        exchangeRate: '3.95',
        amountHome: '177.7500',
        homeCurrency: 'QAR',
        categoryName: 'Food and Dining',
        expenseDate: '2026-12-05',
        tripId: null,
        isRecurring: false,
      },
      {
        id: 2,
        title: 'Old November item',
        amountOriginal: '50',
        currencyOriginal: 'QAR',
        exchangeRate: '1',
        amountHome: '50.0000',
        homeCurrency: 'QAR',
        categoryName: 'Groceries',
        expenseDate: '2026-11-28',
        tripId: null,
        isRecurring: false,
      },
    ],
    [
      {
        id: 1,
        title: 'Basic salary',
        status: 'received',
        amountOriginal: '12000',
        currencyOriginal: 'QAR',
        amountHome: '12000.0000',
        homeCurrency: 'QAR',
        categoryName: 'Basic salary',
        incomeDate: '2026-12-01',
      },
      {
        id: 2,
        title: 'Expected layover allowance',
        status: 'expected',
        amountOriginal: '1500',
        currencyOriginal: 'QAR',
        amountHome: '1500.0000',
        homeCurrency: 'QAR',
        categoryName: 'Layover allowances',
        incomeDate: '2026-12-28',
      },
    ],
    '2026-12',
  );

  assert.equal(summary.receivedIncome, '12000.0000');
  assert.equal(summary.expectedIncome, '1500.0000');
  assert.equal(summary.totalExpenses, '177.7500');
  assert.equal(summary.actualBalance, '11822.2500');
  assert.equal(summary.projectedBalance, '13322.2500');
});

test('category breakdown sorts descending and totals 100%', () => {
  const breakdown = computeCategoryBreakdown([
    {
      id: 1,
      title: 'Groceries',
      amountOriginal: '250',
      currencyOriginal: 'QAR',
      exchangeRate: '1',
      amountHome: '250.0000',
      homeCurrency: 'QAR',
      categoryName: 'Groceries',
      expenseDate: '2026-12-02',
      tripId: null,
      isRecurring: false,
    },
    {
      id: 2,
      title: 'Rent',
      amountOriginal: '750',
      currencyOriginal: 'QAR',
      exchangeRate: '1',
      amountHome: '750.0000',
      homeCurrency: 'QAR',
      categoryName: 'Accommodation',
      expenseDate: '2026-12-01',
      tripId: null,
      isRecurring: true,
    },
  ]);

  assert.equal(breakdown[0].category, 'Accommodation');
  assert.equal(breakdown[0].sharePct, 75);
  assert.equal(breakdown[1].category, 'Groceries');
  assert.equal(breakdown[1].sharePct, 25);
});

test('budget utilisation detects approaching and exceeded limits', () => {
  const budget = {
    id: 10,
    name: 'Food Budget',
    budgetType: 'category',
    categoryName: 'Food and Dining',
    tripId: null,
    periodMonth: '2026-12',
    limitAmount: '1000.0000',
    currency: 'QAR',
    alertThresholdPct: 80,
  };
  const util = computeBudgetUtilisation(
    budget,
    [
      {
        id: 1,
        title: 'Bistro',
        amountOriginal: '850',
        currencyOriginal: 'QAR',
        exchangeRate: '1',
        amountHome: '850.0000',
        homeCurrency: 'QAR',
        categoryName: 'Food and Dining',
        expenseDate: '2026-12-10',
        tripId: null,
        isRecurring: false,
      },
    ],
    '2026-12-15',
  );
  assert.equal(util.status, 'approaching');
  assert.equal(util.utilisedPct, 85);
  assert.equal(util.remaining, '150.0000');
  assert.equal(util.projectedSpend, '1756.6667');
});

test('savings goal metrics calculate required monthly contribution', () => {
  const metrics = computeSavingsGoalMetrics(
    {
      id: 1,
      name: 'Emergency fund',
      goalType: 'Emergency fund',
      targetAmount: '12000.0000',
      currentAmount: '3000.0000',
      currency: 'QAR',
      targetDate: '2027-06-19',
      contributionFrequency: 'monthly',
    },
    '2026-12-19',
  );
  assert.equal(metrics.remaining, '9000.0000');
  assert.equal(metrics.progressPct, 25);
  assert.equal(metrics.isComplete, false);
  assert.equal(metrics.periodsLeft, 6);
  assert.equal(metrics.requiredPerPeriod, '1500.0000');
});

test('CSV export neutralizes formula injection payloads', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+cmd'), "'+cmd");
  assert.equal(escapeCsvCell('Coffee, "Tall"'), '"Coffee, ""Tall"""');
  const csv = buildCsv(['Title', 'Amount'], [['=1+1', '12.50']]);
  assert.equal(csv, "Title,Amount\r\n'=1+1,12.50");
});

test('forecast estimate returns clearly explained assumptions', () => {
  const fc = estimateEndOfMonthForecast(
    { receivedIncome: '10000', expectedIncome: '2000', totalExpenses: '1500' },
    '500',
    15,
    30,
  );
  assert.equal(fc.dailySpendPace, '100.0000');
  assert.equal(fc.projectedVariableExpenses, '3000.0000');
  assert.equal(fc.projectedTotalExpenses, '3500.0000');
  assert.equal(fc.estimatedEndBalance, '8500.0000');
  assert.ok(fc.assumptions.includes('15 of 30 days'));
});

test('Zod validation rejects invalid expense amounts and accepts AI action payloads', () => {
  const bad = expenseSchema.safeParse({
    title: 'Taxi',
    amount: '-50',
    currency: 'EUR',
    expenseDate: '2026-12-19',
  });
  assert.equal(bad.success, false);

  const action = aiProposedActionSchema.safeParse({
    type: 'create_expense',
    title: 'Dinner in Paris',
    amount: '45',
    currency: 'EUR',
    categoryName: 'Food and Dining',
    expenseDate: '2026-12-18',
  });
  assert.equal(action.success, true);
  assert.equal(computePercent('1', '4'), 25);
});
