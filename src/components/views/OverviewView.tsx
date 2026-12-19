import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  MessageSquareText,
  PiggyBank,
  Plane,
  Plus,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { NavSection, WorkspacePayload } from '../../types/crewlife';
import { computePercent, formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';
import { EmptyState } from '../ui/FeedbackStates';

const CHART_COLORS = [
  '#9A60EC',
  '#F9D8A1',
  '#42C99A',
  '#6E5F92',
  '#F2B95D',
  '#552D9C',
  '#F07183',
];

interface OverviewViewProps {
  workspace: WorkspacePayload;
  onNavigate: (section: NavSection) => void;
  onOpenQuickExpense: () => void;
  onOpenQuickIncome: () => void;
}

export function OverviewView({
  workspace,
  onNavigate,
  onOpenQuickExpense,
  onOpenQuickIncome,
}: OverviewViewProps) {
  const { user, dashboard, budgets, expenses, announcements } = workspace;
  const home = user.preferredCurrency;
  const dec = getCurrencyDecimals(home);
  const fmt = (val: string | number) => formatMoneyDisplay(val, home, dec);

  const summary = dashboard.currentSummary;
  const savingsPct = computePercent(dashboard.totalSaved, dashboard.totalSavingsTarget);
  const totalBudgetLimit = budgets
    .filter((b) => b.periodMonth === workspace.currentMonth && b.currency === home)
    .reduce((sum, b) => sum + Number(b.limitAmount), 0);
  const totalBudgetSpent = budgets
    .filter((b) => b.periodMonth === workspace.currentMonth && b.currency === home)
    .reduce((sum, b) => sum + Number(b.metrics.spent), 0);
  const overallBudgetPct =
    totalBudgetLimit > 0 ? Math.min(999, Math.round((totalBudgetSpent / totalBudgetLimit) * 1000) / 10) : 0;

  const recentExpenses = expenses.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Platform announcements */}
      {announcements.length > 0 && (
        <div className="space-y-2">
          {announcements.slice(0, 2).map((a) => (
            <div
              key={a.id}
              className="cl-glass rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
            >
              <div>
                <span
                  className={
                    a.severity === 'warning' ? 'text-[#F2B95D] font-medium' : 'text-[#F9D8A1] font-medium'
                  }
                >
                  {a.title}
                </span>
                <span className="mx-2 text-[#6E5F92]" aria-hidden="true">·</span>
                <span className="text-[#B9B1C9]">{a.message}</span>
              </div>
              <span className="text-xs text-[#B9B1C9] whitespace-nowrap shrink-0">
                {a.createdAt.slice(0, 10)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Header + Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#B9B1C9]">
            {summary.monthKey} · Consolidated in {home}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">
            Welcome back{user.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenQuickExpense}
            className="cl-btn-primary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add expense
          </button>
          <button
            type="button"
            onClick={onOpenQuickIncome}
            className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4 text-[#42C99A]" />
            Add income
          </button>
          <button
            type="button"
            onClick={() => onNavigate('budgets')}
            className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            Create budget
          </button>
          <button
            type="button"
            onClick={() => onNavigate('savings')}
            className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            New goal
          </button>
          <button
            type="button"
            onClick={() => onNavigate('trips')}
            className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            Plan trip
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-[#9A60EC]/45 text-[#F5F1FC] cursor-pointer"
          >
            <MessageSquareText className="w-4 h-4 text-[#9A60EC]" />
            Ask AI
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="cl-glass rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#B9B1C9]">
            <span>Received income</span>
            <ArrowUpRight className="w-4 h-4 text-[#42C99A]" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-[#F5F1FC]">
            {fmt(summary.receivedIncome)}
          </p>
          <p className="mt-1.5 text-xs text-[#B9B1C9]">
            Expected: <span className="font-mono-num text-[#F9D8A1]">{fmt(summary.expectedIncome)}</span>
          </p>
        </div>

        <div className="cl-glass rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#B9B1C9]">
            <span>Expenses this month</span>
            <ArrowDownRight className="w-4 h-4 text-[#F07183]" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-[#F5F1FC]">
            {fmt(summary.totalExpenses)}
          </p>
          <p className="mt-1.5 text-xs text-[#B9B1C9]">
            {summary.expenseCount} recorded {summary.expenseCount === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <div className="cl-glass rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#B9B1C9]">
            <span>Available balance</span>
            <Wallet className="w-4 h-4 text-[#9A60EC]" />
          </div>
          <p
            className={`mt-2 font-mono-num text-2xl font-semibold ${
              Number(summary.actualBalance) < 0 ? 'text-[#F07183]' : 'text-[#F5F1FC]'
            }`}
          >
            {fmt(summary.actualBalance)}
          </p>
          <p className="mt-1.5 text-xs text-[#B9B1C9]">
            Est. month-end:{' '}
            <span className="font-mono-num text-[#F5F1FC]">
              {fmt(dashboard.forecast.estimatedEndBalance)}
            </span>
          </p>
        </div>

        <div className="cl-glass rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#B9B1C9]">
            <span>Tracked savings</span>
            <PiggyBank className="w-4 h-4 text-[#F9D8A1]" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-[#F5F1FC]">
            {fmt(dashboard.totalSaved)}
          </p>
          <p className="mt-1.5 text-xs text-[#B9B1C9]">
            {dashboard.totalSavingsTarget !== '0.0000'
              ? `${savingsPct}% of ${fmt(dashboard.totalSavingsTarget)} target`
              : 'No savings goals yet'}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Income vs Expenses 6-month Bar Chart */}
        <div className="lg:col-span-7 cl-glass rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#F5F1FC]">Income vs expenses</h2>
              <p className="text-xs text-[#B9B1C9]">
                Last 6 months · Received income compared to spending ({home})
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#9A60EC]" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard.monthlyTrend} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#342A4D" vertical={false} />
                <XAxis dataKey="label" stroke="#B9B1C9" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#B9B1C9" fontSize={11} tickLine={false} axisLine={false} width={58} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#211A35',
                    border: '1px solid #342A4D',
                    borderRadius: '10px',
                    color: '#F5F1FC',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => fmt(Number(value))}
                />
                <Bar dataKey="receivedIncome" name="Received income" fill="#42C99A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#9A60EC" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Expense Breakdown by Category */}
        <div className="lg:col-span-5 cl-glass rounded-2xl p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#F5F1FC]">Spending by category</h2>
            <p className="text-xs text-[#B9B1C9]">{summary.monthKey} breakdown</p>
          </div>
          {dashboard.categoryBreakdown.length === 0 ? (
            <EmptyState
              icon={<Wallet className="w-7 h-7" />}
              title="No expenses logged this month"
              description="Record your first expense to see how spending is distributed across categories."
              action={
                <button type="button" onClick={onOpenQuickExpense} className="cl-btn-primary px-4 py-2 text-xs cursor-pointer">
                  Add expense
                </button>
              }
            />
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
              <div className="w-44 h-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dashboard.categoryBreakdown.slice(0, 6)}
                      dataKey="numericAmount"
                      nameKey="category"
                      innerRadius={44}
                      outerRadius={70}
                      paddingAngle={2}
                    >
                      {dashboard.categoryBreakdown.slice(0, 6).map((entry, idx) => (
                        <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#211A35',
                        border: '1px solid #342A4D',
                        borderRadius: '10px',
                        color: '#F5F1FC',
                        fontSize: '12px',
                      }}
                      formatter={(value: unknown) => fmt(Number(value))}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 w-full space-y-2.5">
                {dashboard.categoryBreakdown.slice(0, 5).map((cat, idx) => (
                  <div key={cat.category} className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="truncate text-[#F5F1FC]">{cat.category}</span>
                    </div>
                    <span className="font-mono-num text-[#B9B1C9] shrink-0">
                      {cat.sharePct}% · {fmt(cat.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Spending Trend + Budget Utilisation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 cl-glass rounded-2xl p-5">
          <h2 className="text-base font-semibold text-[#F5F1FC]">Monthly spending trend</h2>
          <p className="text-xs text-[#B9B1C9] mb-4">6-month pace ({home})</p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dashboard.monthlyTrend}>
                <defs>
                  <linearGradient id="cl-spend-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#9A60EC" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#9A60EC" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#342A4D" vertical={false} />
                <XAxis dataKey="label" stroke="#B9B1C9" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#B9B1C9" fontSize={11} tickLine={false} axisLine={false} width={58} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#211A35',
                    border: '1px solid #342A4D',
                    borderRadius: '10px',
                    color: '#F5F1FC',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => fmt(Number(value))}
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name="Spending"
                  stroke="#9A60EC"
                  strokeWidth={2}
                  fill="url(#cl-spend-grad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 cl-glass rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#F5F1FC]">Budget utilisation</h2>
              <p className="text-xs text-[#B9B1C9]">
                {totalBudgetLimit > 0
                  ? `${overallBudgetPct}% overall utilisation across ${workspace.currentMonth} budgets`
                  : 'Track limits and receive early warnings'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="text-xs font-medium text-[#9A60EC] hover:text-[#F5F1FC] whitespace-nowrap cursor-pointer"
            >
              Manage budgets
            </button>
          </div>
          {budgets.length === 0 ? (
            <EmptyState
              icon={<Wallet className="w-6 h-6" />}
              title="No budgets created"
              description="Set a monthly or category budget to track your remaining spending allowance."
            />
          ) : (
            <div className="space-y-4">
              {budgets.slice(0, 4).map((b) => {
                const barColor =
                  b.metrics.status === 'exceeded'
                    ? '#F07183'
                    : b.metrics.status === 'approaching'
                      ? '#F2B95D'
                      : '#42C99A';
                const statusLabel =
                  b.metrics.status === 'exceeded'
                    ? 'Exceeded'
                    : b.metrics.status === 'approaching'
                      ? 'Approaching limit'
                      : 'On track';
                return (
                  <div key={b.id}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-[#F5F1FC] truncate">{b.name}</span>
                      <span className="font-mono-num text-[#B9B1C9] shrink-0">
                        {formatMoneyDisplay(b.metrics.spent, b.currency, getCurrencyDecimals(b.currency))} /{' '}
                        {formatMoneyDisplay(b.limitAmount, b.currency, getCurrencyDecimals(b.currency))} ·{' '}
                        <span style={{ color: barColor }}>{statusLabel}</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0E0A1D] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, b.metrics.utilisedPct)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Recent Transactions, Upcoming Trips, Upcoming Commitments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 cl-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#F5F1FC]">Recent transactions</h2>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-[#9A60EC] hover:text-[#F5F1FC] cursor-pointer"
            >
              View all
            </button>
          </div>
          {recentExpenses.length === 0 ? (
            <p className="text-sm text-[#B9B1C9] py-6">No transactions recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#342A4D]/70">
              {recentExpenses.map((e) => (
                <div key={e.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#F5F1FC] truncate">{e.title}</p>
                    <p className="text-xs text-[#B9B1C9]">
                      {e.categoryName} · {e.expenseDate}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono-num text-sm font-medium text-[#F5F1FC]">
                      {formatMoneyDisplay(e.amountHome, e.homeCurrency, getCurrencyDecimals(e.homeCurrency))}
                    </p>
                    {e.currencyOriginal !== e.homeCurrency && (
                      <p className="font-mono-num text-[11px] text-[#B9B1C9]">
                        {formatMoneyDisplay(
                          e.amountOriginal,
                          e.currencyOriginal,
                          getCurrencyDecimals(e.currencyOriginal),
                        )}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-3 cl-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#F5F1FC]">Upcoming trips</h2>
            <Plane className="w-4 h-4 text-[#F9D8A1]" />
          </div>
          {dashboard.upcomingTrips.length === 0 ? (
            <p className="text-sm text-[#B9B1C9] py-4">No upcoming personal trips planned.</p>
          ) : (
            <div className="space-y-3">
              {dashboard.upcomingTrips.map((t) => (
                <div key={t.id} className="pb-3 border-b border-[#342A4D]/60 last:border-b-0 last:pb-0">
                  <p className="text-sm font-medium text-[#F5F1FC] truncate">{t.name}</p>
                  <p className="text-xs text-[#B9B1C9]">{t.destination} · {t.departureDate}</p>
                  <p className="mt-1 font-mono-num text-xs text-[#F9D8A1]">
                    Budget: {formatMoneyDisplay(t.estimatedBudget, t.currency, getCurrencyDecimals(t.currency))}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-3 cl-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#F5F1FC]">Commitments</h2>
            <CalendarClock className="w-4 h-4 text-[#9A60EC]" />
          </div>
          {dashboard.upcomingCommitments.length === 0 ? (
            <p className="text-sm text-[#B9B1C9] py-4">No upcoming recurring bills added.</p>
          ) : (
            <div className="space-y-3">
              {dashboard.upcomingCommitments.map((c) => (
                <div key={c.id} className="pb-3 border-b border-[#342A4D]/60 last:border-b-0 last:pb-0">
                  <p className="text-sm font-medium text-[#F5F1FC] truncate">{c.title}</p>
                  <p className="text-xs text-[#B9B1C9]">Due {c.nextDueDate} · {c.frequency}</p>
                  <p className="mt-1 font-mono-num text-xs text-[#F5F1FC]">
                    {formatMoneyDisplay(c.amount, c.currency, getCurrencyDecimals(c.currency))}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
