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
import {
  aiProposedActionSchema,
  expenseSchema,
  noteSchema,
  speakTextSchema,
  transcribeAudioSchema,
} from './validators.ts';
import {
  formatExchangeRateDisplay,
  getDefaultUsdTarget,
  invertExchangeRate,
  resolveUsdDisplayFromSources,
} from './rateDisplay.ts';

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

test('noteSchema and save_note AI action validate personal notes accurately', () => {
  const validNote = noteSchema.safeParse({
    title: 'Layover pharmacy reminder',
    content: 'Buy travel adapter and ibuprofen before Frankfurt flight.',
    category: 'travel',
    source: 'voice',
  });
  assert.equal(validNote.success, true);

  const emptyNote = noteSchema.safeParse({ title: '   ', content: '' });
  assert.equal(emptyNote.success, false);

  const aiNoteAction = aiProposedActionSchema.safeParse({
    type: 'save_note',
    title: 'Per diem follow-up',
    content: 'Check November layover allowance on payroll portal.',
    category: 'finance',
  });
  assert.equal(aiNoteAction.success, true);
});

test('audio transcription strips codec suffix and enforces MIME allowlist & TTS bounds', () => {
  const webmWithCodec = transcribeAudioSchema.safeParse({
    audioBase64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEA',
    mimeType: 'audio/webm;codecs=opus',
  });
  assert.equal(webmWithCodec.success, true);
  if (webmWithCodec.success) {
    assert.equal(webmWithCodec.data.mimeType, 'audio/webm');
  }

  const badMime = transcribeAudioSchema.safeParse({
    audioBase64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEA',
    mimeType: 'application/javascript',
  });
  assert.equal(badMime.success, false);

  const goodSpeak = speakTextSchema.safeParse({ text: 'Welcome aboard. Your monthly spend is 840 QAR.', voice: 'Kore' });
  assert.equal(goodSpeak.success, true);

  const tooLongSpeak = speakTextSchema.safeParse({ text: 'a'.repeat(1600) });
  assert.equal(tooLongSpeak.success, false);
});

test('USD exchange rate display helper respects manual overrides, live FX, and formatting', () => {
  assert.equal(invertExchangeRate('3.64000000'), '0.27472527');
  assert.equal(getDefaultUsdTarget('QAR'), 'QAR');
  assert.equal(getDefaultUsdTarget('USD'), 'EUR');
  assert.equal(getDefaultUsdTarget('USD', 'GBP'), 'GBP');
  assert.equal(formatExchangeRateDisplay('3.64000000'), '3.64');
  assert.equal(formatExchangeRateDisplay('0.92150000'), '0.9215');
  assert.equal(formatExchangeRateDisplay('154.00000000'), '154.00');

  const persisted = [
    {
      userId: null,
      baseCurrency: 'USD',
      targetCurrency: 'QAR',
      rate: '3.64000000',
      source: 'CrewLife Reference Rate',
      isManual: false,
      effectiveAt: '2026-12-01T00:00:00.000Z',
    },
    {
      userId: 7,
      baseCurrency: 'USD',
      targetCurrency: 'EUR',
      rate: '0.95000000',
      source: 'Manual entry',
      isManual: true,
      effectiveAt: '2026-12-10T00:00:00.000Z',
    },
  ];
  const live = { QAR: '3.64100000', EUR: '0.92000000' };

  // User manual override wins over live FX, while keeping liveMarketRate for comparison
  const eurRes = resolveUsdDisplayFromSources('EUR', 7, persisted, live, '2026-12-19T12:00:00Z');
  assert.equal(eurRes?.rate, '0.95000000');
  assert.equal(eurRes?.isManual, true);
  assert.equal(eurRes?.liveMarketRate, '0.92000000');

  // Without user override, live FX wins over global reference rate
  const qarRes = resolveUsdDisplayFromSources('QAR', 7, persisted, live, '2026-12-19T12:00:00Z');
  assert.equal(qarRes?.rate, '3.64100000');
  assert.equal(qarRes?.isLive, true);

  // Without live FX, falls back cleanly to global reference rate
  const fallbackRes = resolveUsdDisplayFromSources('QAR', 7, persisted, null, null);
  assert.equal(fallbackRes?.rate, '3.64000000');
  assert.equal(fallbackRes?.isLive, false);
});


