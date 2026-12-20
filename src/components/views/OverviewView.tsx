import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Calendar,
  Car,
  ChevronDown,
  Home,
  Lightbulb,
  PieChart as PieChartIcon,
  PiggyBank,
  Plane,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
import {
  computeCategoryBreakdown,
  computeMonthlySummary,
} from '../../lib/calculations';
import {
  buildCashflowSeries,
  buildGroundedInsight,
  computePercentDelta,
  computeSavingsRatePct,
  formatShortDisplayDate,
  getGreetingByHour,
  getRecentMonthOptions,
  shiftMonthKey,
  type CashflowRange,
} from '../../lib/dashboardMetrics';
import {
  resolveDestinationMeta,
  resolveOriginFromCountry,
} from '../../lib/tripLandmarks';
import { DestinationLandmark } from '../ui/DestinationLandmark';
import { EmptyState } from '../ui/FeedbackStates';
import { useTheme } from '../../lib/theme';

const QATAR_SKYLINE_BANNER = '/src/assets/images/qatar_skyline_banner_1797723398362.jpg';

// Palette inspired by the Overview design with Wine accents for category graphs
const DONUT_COLORS = [
  '#9A60EC', // Soft Violet
  '#F4C87A', // Warm Gold
  '#3B9EE6', // Sky Blue
  '#42C99A', // Emerald
  '#A8325D', // Wine Berry
  '#7B2246', // Deep Merlot
];

function getCategoryVisual(category: string): {
  icon: typeof Wallet;
  colorClass: string;
  bgClass: string;
} {
  const c = category.toLowerCase();
  if (c.includes('travel') || c.includes('flight') || c.includes('trip')) {
    return {
      icon: Plane,
      colorClass: 'text-[#60A5FA]',
      bgClass: 'bg-[#60A5FA]/15',
    };
  }
  if (c.includes('shop') || c.includes('personal')) {
    return {
      icon: ShoppingBag,
      colorClass: 'text-[#F4937A]',
      bgClass: 'bg-[#F4937A]/15',
    };
  }
  if (c.includes('food') || c.includes('dining') || c.includes('grocer')) {
    return {
      icon: Utensils,
      colorClass: 'text-[#CF4B7B]',
      bgClass: 'bg-[#9E2A54]/22',
    };
  }
  if (c.includes('bill') || c.includes('util') || c.includes('accomm') || c.includes('rent')) {
    return {
      icon: Home,
      colorClass: 'text-[#7AA9F4]',
      bgClass: 'bg-[#3B82F6]/16',
    };
  }
  if (c.includes('transport')) {
    return {
      icon: Car,
      colorClass: 'text-[#42C99A]',
      bgClass: 'bg-[#42C99A]/15',
    };
  }
  return {
    icon: Wallet,
    colorClass: 'text-cl-purple',
    bgClass: 'bg-cl-purple/15',
  };
}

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
}: OverviewViewProps) {
  const { user, dashboard, budgets, expenses, income, announcements } = workspace;
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [selectedMonth, setSelectedMonth] = useState(workspace.currentMonth);
  const [range, setRange] = useState<CashflowRange>('6M');

  const home = user.preferredCurrency;
  const dec = getCurrencyDecimals(home);
  const fmt = (val: string | number) => formatMoneyDisplay(val, home, dec);

  const monthOptions = useMemo(
    () => getRecentMonthOptions(workspace.currentMonth, 12),
    [workspace.currentMonth],
  );

  // Recompute real monthly summary, previous month summary, and donut breakdown for the chosen month
  const summary = useMemo(
    () =>
      selectedMonth === workspace.currentMonth
        ? dashboard.currentSummary
        : computeMonthlySummary(expenses, income, selectedMonth),
    [selectedMonth, workspace.currentMonth, dashboard.currentSummary, expenses, income],
  );

  const prevSummary = useMemo(
    () =>
      selectedMonth === workspace.currentMonth
        ? dashboard.previousSummary
        : computeMonthlySummary(expenses, income, shiftMonthKey(selectedMonth, -1)),
    [selectedMonth, workspace.currentMonth, dashboard.previousSummary, expenses, income],
  );

  const categoryBreakdown = useMemo(
    () =>
      selectedMonth === workspace.currentMonth
        ? dashboard.categoryBreakdown
        : computeCategoryBreakdown(expenses, selectedMonth),
    [selectedMonth, workspace.currentMonth, dashboard.categoryBreakdown, expenses],
  );

  const cashflowData = useMemo(
    () => buildCashflowSeries(expenses, income, selectedMonth, range),
    [expenses, income, selectedMonth, range],
  );

  const greeting = getGreetingByHour(new Date().getHours());
  const firstName = user.fullName ? user.fullName.trim().split(/\s+/)[0] : '';

  const balanceDelta = computePercentDelta(summary.actualBalance, prevSummary.actualBalance);
  const incomeDelta = computePercentDelta(summary.receivedIncome, prevSummary.receivedIncome);
  const expenseDelta = computePercentDelta(summary.totalExpenses, prevSummary.totalExpenses);
  const savingsRatePct = computeSavingsRatePct(summary.receivedIncome, summary.totalExpenses);
  const prevSavingsRatePct = computeSavingsRatePct(prevSummary.receivedIncome, prevSummary.totalExpenses);
  const savingsGoalPct = computePercent(dashboard.totalSaved, dashboard.totalSavingsTarget);

  const exceededBudgetCount = budgets.filter(
    (b) => b.periodMonth === selectedMonth && b.metrics.status === 'exceeded',
  ).length;

  const aiInsight = buildGroundedInsight({
    expenseCount: summary.expenseCount,
    currentExpenses: summary.totalExpenses,
    previousExpenses: prevSummary.totalExpenses,
    topCategory: categoryBreakdown[0] ?? null,
    savingsRatePct,
    budgetExceededCount: exceededBudgetCount,
  });

  const nextTrip = dashboard.upcomingTrips[0] ?? null;
  const nextTripPct = nextTrip
    ? Math.min(100, computePercent(nextTrip.actualSpentHome, nextTrip.estimatedBudgetHome))
    : 0;
  const originMeta = useMemo(
    () => resolveOriginFromCountry(user.country),
    [user.country],
  );
  const destinationMeta = useMemo(
    () => (nextTrip ? resolveDestinationMeta(nextTrip.destination) : null),
    [nextTrip],
  );

  const recentExpenses = useMemo(
    () =>
      expenses
        .filter((e) => (selectedMonth === workspace.currentMonth ? true : e.expenseDate.startsWith(selectedMonth)))
        .slice(0, 4),
    [expenses, selectedMonth, workspace.currentMonth],
  );

  const donutSlices = categoryBreakdown.slice(0, 5);

  return (
    <div className="space-y-5">
      {/* Admin announcements only when present */}
      {announcements.length > 0 && (
        <div className="space-y-2">
          {announcements.slice(0, 2).map((a) => (
            <div
              key={a.id}
              className="cl-glass rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm"
            >
              <div>
                <span
                  className={
                    a.severity === 'warning' ? 'text-cl-warning font-semibold' : 'text-cl-gold font-semibold'
                  }
                >
                  {a.title}
                </span>
                <span className="mx-2 text-cl-lavender" aria-hidden="true">·</span>
                <span className="text-cl-muted">{a.message}</span>
              </div>
              <span className="text-xs text-cl-muted whitespace-nowrap shrink-0 tabular-nums">
                {a.createdAt.slice(0, 10)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Band 1: Good Morning Hero Banner with Qatar Skyscraper Skyline */}
      <header className="relative overflow-hidden rounded-[20px] border border-cl-border px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_14px_34px_-22px_rgba(14,10,29,0.75)]">
        <img
          src={QATAR_SKYLINE_BANNER}
          alt="Doha, Qatar skyline at twilight"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-[50%_46%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDark
              ? 'linear-gradient(96deg, rgba(14, 10, 29, 0.90) 0%, rgba(23, 18, 38, 0.72) 48%, rgba(23, 18, 38, 0.30) 100%)'
              : 'linear-gradient(96deg, rgba(246, 244, 251, 0.94) 0%, rgba(246, 244, 251, 0.80) 48%, rgba(236, 229, 250, 0.32) 100%)',
          }}
        />

        <div className="relative z-10">
          <h1
            className={`font-display text-[28px] sm:text-[32px] font-bold tracking-tight leading-tight ${
              isDark ? 'text-white drop-shadow-[0_2px_12px_rgba(10,6,22,0.7)]' : 'text-[#1A122E]'
            }`}
          >
            {greeting}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p
            className={`mt-1 text-sm font-medium ${
              isDark ? 'text-[#DDD5EE] drop-shadow-[0_1px_8px_rgba(10,6,22,0.7)]' : 'text-[#3F3559]'
            }`}
          >
            Here&apos;s your financial overview
          </p>
        </div>

        <div className="relative z-10 self-start sm:self-auto shrink-0">
          <Calendar className="w-4 h-4 text-cl-muted pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
          <select
            aria-label="Select overview month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="appearance-none cl-glass-elevated rounded-full pl-9 pr-9 py-2 text-xs sm:text-sm font-medium text-cl-text outline-none cursor-pointer hover:border-cl-purple/60 focus:border-cl-purple"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-cl-surface text-cl-text">
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-cl-muted pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
        </div>
      </header>

      {/* Band 2: Exact 4 KPI Cards Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Featured Total Balance Gradient Card */}
        <div
          className="relative overflow-hidden rounded-[20px] p-5 text-white border border-[#B285FA]/40 shadow-[0_18px_40px_-20px_rgba(124,58,237,0.75)] flex flex-col justify-between min-h-[132px]"
          style={{
            background: 'linear-gradient(135deg, #6D28D9 0%, #8C47E8 52%, #5220A8 100%)',
          }}
        >
          {/* Subtle decorative curve accent echoing reference */}
          <svg
            viewBox="0 0 180 90"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 -bottom-4 w-36 h-20 opacity-30"
          >
            <path d="M0 80 C55 72, 105 32, 180 12" stroke="#FFFFFF" strokeWidth="2" />
            <path d="M18 90 C70 76, 120 44, 180 28" stroke="#F9D8A1" strokeWidth="1.5" />
          </svg>

          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/18 border border-white/20 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-white/85 font-medium">Total Balance</p>
              <p className="mt-0.5 font-mono-num text-[22px] sm:text-2xl font-bold tracking-tight truncate">
                {fmt(summary.actualBalance)}
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-3 text-xs pl-[62px]">
            {balanceDelta !== null ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#7CECC4] tabular-nums">
                {balanceDelta >= 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                {balanceDelta >= 0 ? '+' : ''}
                {balanceDelta}%
                <span className="font-normal text-white/80 ml-0.5">vs last month</span>
              </span>
            ) : (
              <span className="text-white/80 tabular-nums">
                Est. {fmt(dashboard.forecast.estimatedEndBalance)}
              </span>
            )}
          </div>
        </div>

        {/* Card 2: Monthly Income */}
        <div className="cl-glass rounded-[20px] p-5 flex flex-col justify-between min-h-[132px]">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#38BDF8]/18 border border-[#38BDF8]/25 flex items-center justify-center shrink-0">
              <ArrowDown className="w-5 h-5 text-[#5CC8F2]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-cl-muted font-medium">Monthly Income</p>
              <p className="mt-0.5 font-mono-num text-[22px] sm:text-2xl font-bold text-cl-text truncate">
                {fmt(summary.receivedIncome)}
              </p>
            </div>
          </div>

          <div className="mt-3 text-xs pl-[62px]">
            {incomeDelta !== null ? (
              <span
                className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                  incomeDelta >= 0 ? 'text-cl-success' : 'text-cl-wine-bright'
                }`}
              >
                {incomeDelta >= 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                {incomeDelta >= 0 ? '+' : ''}
                {incomeDelta}%
              </span>
            ) : (
              <span className="text-cl-muted truncate tabular-nums">
                Expected {fmt(summary.expectedIncome)}
              </span>
            )}
          </div>
        </div>

        {/* Card 3: Monthly Expenses (Wine circular icon badge) */}
        <div className="cl-glass rounded-[20px] p-5 flex flex-col justify-between min-h-[132px]">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-cl-wine/25 border border-cl-wine-bright/30 flex items-center justify-center shrink-0">
              <ArrowUp className="w-5 h-5 text-cl-wine-bright" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-cl-muted font-medium">Monthly Expenses</p>
              <p className="mt-0.5 font-mono-num text-[22px] sm:text-2xl font-bold text-cl-text truncate">
                {fmt(summary.totalExpenses)}
              </p>
            </div>
          </div>

          <div className="mt-3 text-xs pl-[62px]">
            {expenseDelta !== null ? (
              <span
                className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                  expenseDelta <= 0 ? 'text-cl-warning' : 'text-cl-wine-bright'
                }`}
              >
                {expenseDelta <= 0 ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />}
                {expenseDelta > 0 ? '+' : ''}
                {expenseDelta}%
              </span>
            ) : (
              <span className="text-cl-muted tabular-nums">
                {summary.expenseCount} {summary.expenseCount === 1 ? 'entry' : 'entries'}
              </span>
            )}
          </div>
        </div>

        {/* Card 4: Savings Rate */}
        <div className="cl-glass rounded-[20px] p-5 flex flex-col justify-between min-h-[132px]">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#F9D8A1]/18 border border-[#F9D8A1]/30 flex items-center justify-center shrink-0">
              <PiggyBank className="w-5 h-5 text-cl-gold" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-cl-muted font-medium">
                {savingsRatePct !== null ? 'Savings Rate' : 'Tracked Savings'}
              </p>
              <p className="mt-0.5 font-mono-num text-[22px] sm:text-2xl font-bold text-cl-text truncate">
                {savingsRatePct !== null ? `${savingsRatePct}%` : fmt(dashboard.totalSaved)}
              </p>
            </div>
          </div>

          <div className="mt-3 text-xs pl-[62px]">
            {savingsRatePct !== null && prevSavingsRatePct !== null ? (
              <span
                className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                  savingsRatePct >= prevSavingsRatePct ? 'text-cl-success' : 'text-cl-wine-bright'
                }`}
              >
                {savingsRatePct >= prevSavingsRatePct ? (
                  <ArrowUp className="w-3 h-3" />
                ) : (
                  <ArrowDown className="w-3 h-3" />
                )}
                {savingsRatePct - prevSavingsRatePct >= 0 ? '+' : ''}
                {Math.round((savingsRatePct - prevSavingsRatePct) * 10) / 10}%
              </span>
            ) : dashboard.totalSavingsTarget !== '0.0000' ? (
              <span className="text-cl-muted tabular-nums">
                {savingsGoalPct}% of goal
              </span>
            ) : (
              <span className="text-cl-muted tabular-nums">
                Saved {fmt(dashboard.totalSaved)}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Band 3: Exact 2-Column Charts Row (Cashflow Overview + Spending Breakdown) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Cashflow Overview (7 cols) — Purple Income + Wine Expenses */}
        <div className="lg:col-span-7 cl-glass rounded-[20px] p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="w-4 h-4 text-cl-purple" />
              <h2 className="text-base font-semibold text-cl-text">Cashflow Overview</h2>
            </div>

            <div
              role="tablist"
              aria-label="Cashflow timeframe"
              className="flex items-center p-1 rounded-full bg-cl-elevated/85 border border-cl-border"
            >
              {(['6M', '1Y', 'All'] as CashflowRange[]).map((opt) => {
                const active = range === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setRange(opt)}
                    className={`px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                      active
                        ? 'bg-cl-purple text-white shadow-sm'
                        : 'text-cl-muted hover:text-cl-text'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-2.5 mb-3 flex items-center justify-end gap-4 text-xs text-cl-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#9A60EC]" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cl-wine-bright" />
              Expenses
            </span>
          </div>

          <div className="h-[235px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cashflowData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="cl-cash-inc-v2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#9A60EC" stopOpacity={0.34} />
                    <stop offset="95%" stopColor="#9A60EC" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="cl-cash-wine" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--cl-wine)" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="var(--cl-wine)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--cl-border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="var(--cl-text-secondary)"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="var(--cl-text-secondary)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={54}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--cl-elevated)',
                    border: '1px solid var(--cl-border)',
                    borderRadius: '12px',
                    color: 'var(--cl-text-primary)',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => fmt(Number(value))}
                />
                <Area
                  type="monotone"
                  dataKey="receivedIncome"
                  name="Income"
                  stroke="#9A60EC"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#9A60EC', strokeWidth: 0 }}
                  activeDot={{ r: 5.5, fill: '#FFFFFF', stroke: '#9A60EC', strokeWidth: 2 }}
                  fill="url(#cl-cash-inc-v2)"
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses"
                  stroke="var(--cl-wine-bright)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: 'var(--cl-wine-bright)', strokeWidth: 0 }}
                  activeDot={{ r: 5.5, fill: '#FFFFFF', stroke: 'var(--cl-wine)', strokeWidth: 2 }}
                  fill="url(#cl-cash-wine)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Spending Breakdown (5 cols) — Horizontal Donut + Right Percentage Legend */}
        <div className="lg:col-span-5 cl-glass rounded-[20px] p-5 sm:p-6 flex flex-col">
          <div className="flex items-center gap-2.5 mb-4">
            <PieChartIcon className="w-4 h-4 text-cl-purple" />
            <h2 className="text-base font-semibold text-cl-text">Spending Breakdown</h2>
          </div>

          {donutSlices.length === 0 ? (
            <EmptyState
              icon={<Wallet className="w-7 h-7" />}
              title="No expenses for this month"
              description="Log an expense to view your category share breakdown."
              action={
                <button
                  type="button"
                  onClick={onOpenQuickExpense}
                  className="cl-btn-primary px-4 py-2 text-xs cursor-pointer"
                >
                  Add expense
                </button>
              }
            />
          ) : (
            <div className="flex-1 flex flex-col sm:flex-row items-center justify-center gap-6">
              <div className="relative w-44 h-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutSlices}
                      dataKey="numericAmount"
                      nameKey="category"
                      innerRadius={54}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {donutSlices.map((entry, idx) => (
                        <Cell key={entry.category} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--cl-elevated)',
                        border: '1px solid var(--cl-border)',
                        borderRadius: '10px',
                        color: 'var(--cl-text-primary)',
                        fontSize: '12px',
                      }}
                      formatter={(value: unknown) => fmt(Number(value))}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                  <span className="text-[11px] font-medium text-cl-muted tracking-wide">
                    {home}
                  </span>
                  <span className="font-mono-num text-lg font-bold text-cl-text leading-tight">
                    {Math.round(Number(summary.totalExpenses) || 0).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-3">
                {donutSlices.map((cat, idx) => (
                  <div key={cat.category} className="flex items-center justify-between gap-3 text-xs sm:text-[13px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      <span className="truncate text-cl-text font-medium">{cat.category}</span>
                    </div>
                    <span className="font-mono-num font-semibold text-cl-text shrink-0">
                      {cat.sharePct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Band 4: Exact 3-Column Bottom Row (Recent Transactions + CrewLife AI + Upcoming Trip) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-[1.68fr_1fr_1.05fr] gap-5">
        {/* Recent Transactions */}
        <div className="lg:col-span-2 xl:col-span-1 cl-glass rounded-[20px] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-cl-text">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="group text-xs font-semibold text-cl-muted hover:text-cl-text inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          {recentExpenses.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-cl-muted">No transactions recorded yet for this period.</p>
              <button
                type="button"
                onClick={onOpenQuickExpense}
                className="mt-3 cl-btn-primary px-4 py-2 text-xs cursor-pointer"
              >
                Add expense
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-cl-border/65 text-[11px] text-cl-muted">
                    <th className="pb-2.5 pr-3 font-medium">Merchant / Category</th>
                    <th className="pb-2.5 px-3 font-medium hidden sm:table-cell">Date</th>
                    <th className="pb-2.5 px-3 font-medium text-right">Amount</th>
                    <th className="pb-2.5 pl-3 font-medium text-right hidden sm:table-cell">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border/45">
                  {recentExpenses.map((e) => {
                    const vis = getCategoryVisual(e.categoryName);
                    const CatIcon = vis.icon;
                    const statusText = e.isRecurring ? 'Recurring' : e.tripId ? 'Trip' : 'Paid';
                    const statusBadgeClass = e.isRecurring
                      ? 'bg-[#F2B95D]/18 border-[#F2B95D]/40 text-cl-warning'
                      : e.tripId
                        ? 'bg-[#9A60EC]/18 border-[#9A60EC]/40 text-cl-purple'
                        : 'bg-[#42C99A]/18 border-[#42C99A]/40 text-cl-success';
                    return (
                      <tr key={e.id} className="hover:bg-cl-elevated/35 transition-colors">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${vis.bgClass}`}
                            >
                              <CatIcon className={`w-4 h-4 ${vis.colorClass}`} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-cl-text truncate max-w-[165px] sm:max-w-[210px]">
                                {e.title}
                              </p>
                              <p className="text-[11px] text-cl-muted truncate">
                                {e.categoryName}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-cl-muted whitespace-nowrap hidden sm:table-cell tabular-nums">
                          {formatShortDisplayDate(e.expenseDate)}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <p className="font-mono-num text-[13px] font-semibold text-cl-text">
                            -{formatMoneyDisplay(e.amountHome, e.homeCurrency, getCurrencyDecimals(e.homeCurrency))}
                          </p>
                          {e.currencyOriginal !== e.homeCurrency && (
                            <p className="font-mono-num text-[10px] text-cl-muted">
                              {formatMoneyDisplay(
                                e.amountOriginal,
                                e.currencyOriginal,
                                getCurrencyDecimals(e.currencyOriginal),
                              )}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap hidden sm:table-cell">
                          <span
                            className={`inline-flex items-center justify-center rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeClass}`}
                          >
                            {statusText}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* CrewLife AI Spotlight Card */}
        <div
          className="relative overflow-hidden rounded-[20px] p-5 sm:p-6 flex flex-col justify-between text-white border border-[#A274F5]/40 shadow-[0_18px_40px_-20px_rgba(124,58,237,0.7)]"
          style={{
            background: 'linear-gradient(155deg, #271257 0%, #4E22A0 56%, #6D28D9 100%)',
          }}
        >
          {/* Subtle ascending flight trail line with tiny jet silhouette matching reference */}
          <svg
            viewBox="0 0 220 140"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -bottom-2 w-48 h-28 opacity-45"
          >
            <path d="M20 132 C85 110, 145 68, 190 28" stroke="#FFFFFF" strokeWidth="2" />
            <path
              d="M36 138 C100 116, 152 78, 196 40"
              stroke="#CF4B7B"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <g transform="translate(178 8) rotate(36) scale(0.82)">
              <path
                d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
                fill="#FFFFFF"
                fillOpacity="0.92"
              />
            </g>
          </svg>

          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-5">
              <Sparkles className="w-5 h-5 text-[#F9D8A1]" />
              <h2 className="text-base font-semibold tracking-tight">CrewLife AI</h2>
            </div>

            <div className="flex items-start gap-2.5">
              <Lightbulb className="w-4 h-4 text-[#F9D8A1] shrink-0 mt-0.5" />
              <p className="text-sm leading-relaxed text-[#F1EAFF]">
                {aiInsight.body}
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-6">
            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="group px-4 py-2 rounded-full text-xs font-semibold bg-white/14 hover:bg-white/24 border border-white/25 text-white inline-flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <span>View Insights</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>

        {/* Upcoming Trip Card */}
        <div className="cl-glass rounded-[20px] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Plane className="w-4 h-4 text-cl-purple" />
                <h2 className="text-base font-semibold text-cl-text">Upcoming Trip</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('trips')}
                className="group text-xs font-medium text-cl-muted hover:text-cl-text inline-flex items-center gap-1 cursor-pointer"
              >
                <span>View Trip</span>
                <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            {!nextTrip ? (
              <div className="py-5 space-y-2">
                <p className="text-sm font-semibold text-cl-text">No upcoming trips</p>
                <p className="text-xs text-cl-muted leading-relaxed">
                  Plan a layover or holiday to compare estimated vs actual trip spending.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Route + Landmark Thumbnail matching exact reference bottom-right layout */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-cl-text leading-tight truncate">
                          {originMeta.cityLabel}
                        </p>
                        {originMeta.iataCode && (
                          <p className="text-[11px] font-medium text-cl-muted uppercase tracking-wider mt-0.5 tabular-nums">
                            {originMeta.iataCode}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0 px-0.5" aria-hidden="true">
                        <span className="h-[2px] w-3.5 rounded-full bg-cl-purple/60" />
                        <Plane className="w-4 h-4 text-cl-purple rotate-45" />
                        <span className="h-[2px] w-2 rounded-full bg-cl-purple/60" />
                      </div>

                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-cl-text leading-tight truncate">
                          {destinationMeta?.cityLabel || nextTrip.destination}
                        </p>
                        {destinationMeta?.iataCode && (
                          <p className="text-[11px] font-medium text-cl-muted uppercase tracking-wider mt-0.5 tabular-nums">
                            {destinationMeta.iataCode}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-cl-muted tabular-nums">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>{formatShortDisplayDate(nextTrip.departureDate)}</span>
                    </div>
                  </div>

                  <DestinationLandmark
                    destination={nextTrip.destination}
                    className="w-[96px] h-[68px] sm:w-[104px] sm:h-[72px] shrink-0"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-cl-muted">Trip Budget Progress</span>
                    <span className="font-mono-num font-semibold text-cl-text">{nextTripPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-cl-elevated overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${nextTripPct}%`,
                        background:
                          nextTripPct > 100
                            ? 'var(--cl-wine-bright)'
                            : 'linear-gradient(90deg, #9A60EC 0%, var(--cl-wine-bright) 100%)',
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('trips')}
            className={`mt-5 w-full px-3.5 py-2.5 rounded-xl text-xs font-medium border flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              nextTrip
                ? nextTripPct > 100
                  ? 'border-cl-wine-bright/35 bg-cl-wine/15 text-cl-wine-bright'
                  : 'border-cl-border bg-cl-elevated/70 text-cl-text hover:border-cl-purple/50'
                : 'cl-btn-secondary'
            }`}
          >
            {nextTrip ? (
              <>
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    nextTripPct > 100 ? 'text-cl-wine-bright' : 'text-cl-success'
                  }`}
                />
                <span>
                  {nextTripPct > 100 ? 'Over trip budget — Review' : 'On track with your budget!'}
                </span>
              </>
            ) : (
              <>
                <Plane className="w-3.5 h-3.5" />
                <span>Plan a Trip</span>
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
