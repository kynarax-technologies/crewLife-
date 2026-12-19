import { desc, eq, isNull, or, asc } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  announcements,
  budgets,
  calendarEvents,
  currencies,
  expenseCategories,
  expenses,
  income,
  incomeCategories,
  notes,
  notifications,
  recurringCommitments,
  savingsContributions,
  savingsGoals,
  trips,
} from '../db/schema.ts';
import {
  computeBudgetUtilisation,
  computeCategoryBreakdown,
  computeMonthlySummary,
  computeSavingsGoalMetrics,
  estimateEndOfMonthForecast,
  getDaysInMonth,
  getMonthKey,
} from '../lib/calculations.ts';
import { addMoney, sumMoney } from '../lib/money.ts';
import { listEffectiveRates } from './rates.ts';
import type { AuthenticatedUser } from '../middleware/auth.ts';
import type { AIUserFinancialContext } from './gemini.ts';

export function getTodayIsoForTimezone(tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export async function loadUserWorkspace(user: AuthenticatedUser) {
  const todayIso = getTodayIsoForTimezone(user.timezone);
  const currentMonth = getMonthKey(todayIso);
  const prevMonth = getPreviousMonthKey(currentMonth);

  const [
    currencyRows,
    expCatRows,
    incCatRows,
    rateRows,
    expenseRows,
    incomeRows,
    budgetRows,
    goalRows,
    contribRows,
    tripRows,
    eventRows,
    commitmentRows,
    notificationRows,
    announcementRows,
    noteRows,
  ] = await Promise.all([
    db.select().from(currencies).orderBy(asc(currencies.code)),
    db
      .select()
      .from(expenseCategories)
      .where(or(isNull(expenseCategories.userId), eq(expenseCategories.userId, user.id)))
      .orderBy(asc(expenseCategories.name)),
    db
      .select()
      .from(incomeCategories)
      .where(or(isNull(incomeCategories.userId), eq(incomeCategories.userId, user.id)))
      .orderBy(asc(incomeCategories.name)),
    listEffectiveRates(user.id),
    db
      .select()
      .from(expenses)
      .where(eq(expenses.userId, user.id))
      .orderBy(desc(expenses.expenseDate), desc(expenses.id)),
    db
      .select()
      .from(income)
      .where(eq(income.userId, user.id))
      .orderBy(desc(income.incomeDate), desc(income.id)),
    db
      .select()
      .from(budgets)
      .where(eq(budgets.userId, user.id))
      .orderBy(desc(budgets.periodMonth), asc(budgets.name)),
    db
      .select()
      .from(savingsGoals)
      .where(eq(savingsGoals.userId, user.id))
      .orderBy(asc(savingsGoals.targetDate), desc(savingsGoals.id)),
    db
      .select()
      .from(savingsContributions)
      .where(eq(savingsContributions.userId, user.id))
      .orderBy(desc(savingsContributions.contributionDate), desc(savingsContributions.id)),
    db
      .select()
      .from(trips)
      .where(eq(trips.userId, user.id))
      .orderBy(asc(trips.departureDate), desc(trips.id)),
    db
      .select()
      .from(calendarEvents)
      .where(eq(calendarEvents.userId, user.id))
      .orderBy(asc(calendarEvents.startAt)),
    db
      .select()
      .from(recurringCommitments)
      .where(eq(recurringCommitments.userId, user.id))
      .orderBy(asc(recurringCommitments.nextDueDate)),
    db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50),
    db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(5),
    db
      .select()
      .from(notes)
      .where(eq(notes.userId, user.id))
      .orderBy(desc(notes.updatedAt), desc(notes.id)),
  ]);

  const currentSummary = computeMonthlySummary(expenseRows, incomeRows, currentMonth);
  const previousSummary = computeMonthlySummary(expenseRows, incomeRows, prevMonth);
  const categoryBreakdown = computeCategoryBreakdown(expenseRows, currentMonth);

  // Build 6-month trend for charts
  const monthlyTrend: Array<{
    month: string;
    label: string;
    receivedIncome: number;
    expectedIncome: number;
    expenses: number;
  }> = [];
  for (let i = 5; i >= 0; i--) {
    const [y, m] = currentMonth.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    const s = computeMonthlySummary(expenseRows, incomeRows, key);
    monthlyTrend.push({
      month: key,
      label,
      receivedIncome: Number(s.receivedIncome),
      expectedIncome: Number(s.expectedIncome),
      expenses: Number(s.totalExpenses),
    });
  }

  const budgetInsights = budgetRows.map((b) => ({
    ...b,
    metrics: computeBudgetUtilisation(b, expenseRows, todayIso, '1'),
  }));

  const goalInsights = goalRows.map((g) => ({
    ...g,
    metrics: computeSavingsGoalMetrics(g, todayIso),
  }));

  const tripInsights = tripRows.map((t) => {
    const linkedExpenses = expenseRows.filter((e) => e.tripId === t.id);
    const actualSpentHome = sumMoney(linkedExpenses.map((e) => e.amountHome));
    return {
      ...t,
      actualSpentHome,
      expenseCount: linkedExpenses.length,
    };
  });

  const upcomingCommitmentsThisMonth = commitmentRows.filter(
    (c) => c.isActive && c.nextDueDate >= todayIso && c.nextDueDate.slice(0, 7) === currentMonth,
  );
  const upcomingCommitmentsTotal = sumMoney(upcomingCommitmentsThisMonth.map((c) => c.amountHome));

  const dayOfMonth = Number(todayIso.slice(8, 10));
  const daysInMonth = getDaysInMonth(currentMonth);
  const forecast = estimateEndOfMonthForecast(
    currentSummary,
    upcomingCommitmentsTotal,
    dayOfMonth,
    daysInMonth,
  );

  // Sync threshold & upcoming notifications idempotently
  await generateActionableAlerts(user, budgetInsights, commitmentRows, tripRows, todayIso).catch(
    (err) => console.error('Non-fatal alert sync error:', err),
  );

  const totalSaved = goalRows.reduce((acc, g) => addMoney(acc, g.currentAmount), '0.0000');
  const totalSavingsTarget = goalRows.reduce((acc, g) => addMoney(acc, g.targetAmount), '0.0000');

  return {
    todayIso,
    currentMonth,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      country: user.country,
      preferredCurrency: user.preferredCurrency,
      timezone: user.timezone,
      aviationProfession: user.aviationProfession,
      airline: user.airline,
      avatarUrl: user.avatarUrl,
      notificationPrefs: user.notificationPrefs,
      createdAt: user.createdAt,
    },
    currencies: currencyRows.filter((c) => c.isEnabled),
    allCurrencies: currencyRows,
    expenseCategories: expCatRows.filter((c) => c.isEnabled),
    incomeCategories: incCatRows.filter((c) => c.isEnabled),
    exchangeRates: rateRows,
    expenses: expenseRows,
    income: incomeRows,
    budgets: budgetInsights,
    savingsGoals: goalInsights,
    savingsContributions: contribRows,
    trips: tripInsights,
    calendarEvents: eventRows,
    recurringCommitments: commitmentRows,
    notifications: notificationRows,
    announcements: announcementRows,
    notes: noteRows,
    dashboard: {
      currentSummary,
      previousSummary,
      categoryBreakdown,
      monthlyTrend,
      totalSaved,
      totalSavingsTarget,
      forecast,
      upcomingTrips: tripInsights.filter((t) => t.returnDate >= todayIso).slice(0, 4),
      upcomingCommitments: commitmentRows
        .filter((c) => c.isActive && c.nextDueDate >= todayIso)
        .slice(0, 5),
    },
  };
}

async function generateActionableAlerts(
  user: AuthenticatedUser,
  budgetInsights: Array<{
    id: number;
    name: string;
    periodMonth: string;
    metrics: { status: string; utilisedPct: number };
  }>,
  commitments: Array<{ id: number; title: string; nextDueDate: string; isActive: boolean }>,
  tripList: Array<{ id: number; name: string; destination: string; departureDate: string }>,
  todayIso: string,
) {
  const newAlerts: Array<{
    userId: number;
    type: string;
    title: string;
    message: string;
    dedupeKey: string;
  }> = [];

  if (user.notificationPrefs.budgetThresholds) {
    for (const b of budgetInsights) {
      if (b.metrics.status === 'exceeded') {
        newAlerts.push({
          userId: user.id,
          type: 'budget',
          title: `Budget exceeded: ${b.name}`,
          message: `You have reached ${b.metrics.utilisedPct}% of your ${b.name} limit for ${b.periodMonth}.`,
          dedupeKey: `budget-exceeded-${b.id}-${b.periodMonth}`,
        });
      } else if (b.metrics.status === 'approaching') {
        newAlerts.push({
          userId: user.id,
          type: 'budget',
          title: `Approaching budget limit: ${b.name}`,
          message: `${b.name} is at ${b.metrics.utilisedPct}% utilisation for ${b.periodMonth}.`,
          dedupeKey: `budget-warn-${b.id}-${b.periodMonth}`,
        });
      }
    }
  }

  const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();
  if (user.notificationPrefs.billReminders) {
    for (const c of commitments) {
      if (!c.isActive) continue;
      const dueMs = new Date(`${c.nextDueDate}T00:00:00Z`).getTime();
      const daysAway = Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24));
      if (daysAway >= 0 && daysAway <= 7) {
        newAlerts.push({
          userId: user.id,
          type: 'bill',
          title: `Upcoming commitment: ${c.title}`,
          message: `Due in ${daysAway === 0 ? 'today' : `${daysAway} day${daysAway === 1 ? '' : 's'}`} (${c.nextDueDate}).`,
          dedupeKey: `bill-${c.id}-${c.nextDueDate}`,
        });
      }
    }
  }

  if (user.notificationPrefs.tripReminders) {
    for (const t of tripList) {
      const depMs = new Date(`${t.departureDate}T00:00:00Z`).getTime();
      const daysAway = Math.round((depMs - todayMs) / (1000 * 60 * 60 * 24));
      if (daysAway >= 0 && daysAway <= 14) {
        newAlerts.push({
          userId: user.id,
          type: 'trip',
          title: `Trip coming up: ${t.name}`,
          message: `${t.destination} begins on ${t.departureDate}. Review your trip budget before departure.`,
          dedupeKey: `trip-${t.id}-${t.departureDate}`,
        });
      }
    }
  }

  if (newAlerts.length > 0) {
    await db
      .insert(notifications)
      .values(newAlerts)
      .onConflictDoNothing({ target: [notifications.userId, notifications.dedupeKey] });
  }
}

export async function buildAIContextForUser(user: AuthenticatedUser): Promise<AIUserFinancialContext> {
  const ws = await loadUserWorkspace(user);
  return {
    homeCurrency: user.preferredCurrency,
    todayIso: ws.todayIso,
    timezone: user.timezone,
    monthlySummary: ws.dashboard.currentSummary,
    previousMonthSummary: {
      monthKey: ws.dashboard.previousSummary.monthKey,
      totalExpenses: ws.dashboard.previousSummary.totalExpenses,
      receivedIncome: ws.dashboard.previousSummary.receivedIncome,
    },
    categoryBreakdown: ws.dashboard.categoryBreakdown.slice(0, 10).map((c) => ({
      category: c.category,
      amount: c.amount,
      sharePct: c.sharePct,
    })),
    budgets: ws.budgets.map((b) => ({
      name: b.name,
      limitAmount: b.limitAmount,
      currency: b.currency,
      spent: b.metrics.spent,
      remaining: b.metrics.remaining,
      utilisedPct: b.metrics.utilisedPct,
      status: b.metrics.status,
    })),
    savingsGoals: ws.savingsGoals.map((g) => ({
      name: g.name,
      targetAmount: g.targetAmount,
      currentAmount: g.currentAmount,
      currency: g.currency,
      targetDate: g.targetDate,
      requiredPerPeriod: g.metrics.requiredPerPeriod,
      contributionFrequency: g.contributionFrequency,
    })),
    upcomingTrips: ws.dashboard.upcomingTrips.map((t) => ({
      name: t.name,
      destination: t.destination,
      departureDate: t.departureDate,
      returnDate: t.returnDate,
      estimatedBudget: t.estimatedBudget,
      currency: t.currency,
    })),
    recurringCommitments: ws.recurringCommitments
      .filter((c) => c.isActive)
      .slice(0, 12)
      .map((c) => ({
        title: c.title,
        amount: c.amount,
        currency: c.currency,
        frequency: c.frequency,
        nextDueDate: c.nextDueDate,
      })),
    recentExpenses: ws.expenses.slice(0, 15).map((e) => ({
      title: e.title,
      amountOriginal: e.amountOriginal,
      currencyOriginal: e.currencyOriginal,
      amountHome: e.amountHome,
      categoryName: e.categoryName,
      expenseDate: e.expenseDate,
    })),
    savedNotes: ws.notes.slice(0, 15).map((n) => ({
      title: n.title,
      category: n.category,
      content: n.content.slice(0, 280),
      source: n.source,
    })),
    expenseCategories: ws.expenseCategories.map((c) => c.name),
    incomeCategories: ws.incomeCategories.map((c) => c.name),
    forecast: {
      projectedTotalExpenses: ws.dashboard.forecast.projectedTotalExpenses,
      estimatedEndBalance: ws.dashboard.forecast.estimatedEndBalance,
      assumptions: ws.dashboard.forecast.assumptions,
    },
  };
}
