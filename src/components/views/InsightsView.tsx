import { ArrowRight, Info, TrendingUp } from 'lucide-react';
import type { NavSection, WorkspacePayload } from '../../types/crewlife';
import { formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';

interface InsightsViewProps {
  workspace: WorkspacePayload;
  onNavigate: (section: NavSection) => void;
}

export function InsightsView({ workspace, onNavigate }: InsightsViewProps) {
  const home = workspace.user.preferredCurrency;
  const dec = getCurrencyDecimals(home);
  const fmt = (val: string | number) => formatMoneyDisplay(val, home, dec);

  const cur = workspace.dashboard.currentSummary;
  const prev = workspace.dashboard.previousSummary;
  const fc = workspace.dashboard.forecast;

  const spendDelta = Number(cur.totalExpenses) - Number(prev.totalExpenses);
  const topCategory = workspace.dashboard.categoryBreakdown[0];
  const recurringMonthlySum = workspace.recurringCommitments
    .filter((c) => c.isActive && c.frequency === 'monthly')
    .reduce((acc, c) => acc + Number(c.amountHome), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-cl-text">
            Financial Insights
          </h1>
          <p className="mt-1 text-sm text-cl-muted">
            Calculated directly from your recorded transactions—projections are clearly marked as estimates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('ai')}
          className="cl-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          Discuss with CrewLife AI
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Key Forecast Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="cl-glass rounded-2xl p-6">
          <p className="text-xs text-cl-gold">Estimate · End-of-month balance</p>
          <p className={`mt-2 font-mono-num text-2xl font-semibold ${Number(fc.estimatedEndBalance) < 0 ? 'text-cl-error' : 'text-cl-text'}`}>
            {fmt(fc.estimatedEndBalance)}
          </p>
          <p className="mt-2 text-xs text-cl-muted">
            Projected total spend: <span className="font-mono-num text-cl-text">{fmt(fc.projectedTotalExpenses)}</span>
          </p>
        </div>

        <div className="cl-glass rounded-2xl p-6">
          <p className="text-xs text-cl-muted">Month-over-month spending</p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-cl-text">
            {spendDelta >= 0 ? '+' : ''}{fmt(spendDelta)}
          </p>
          <p className="mt-2 text-xs text-cl-muted">
            {cur.monthKey}: {fmt(cur.totalExpenses)} vs {prev.monthKey}: {fmt(prev.totalExpenses)}
          </p>
        </div>

        <div className="cl-glass rounded-2xl p-6">
          <p className="text-xs text-cl-muted">Top spending category</p>
          <p className="mt-2 font-display text-xl font-semibold text-cl-text truncate">
            {topCategory ? topCategory.category : 'No spending yet'}
          </p>
          <p className="mt-2 text-xs text-cl-muted">
            {topCategory
              ? `${topCategory.sharePct}% of monthly spend (${fmt(topCategory.amount)})`
              : 'Log expenses to reveal your spending pattern.'}
          </p>
        </div>
      </div>

      {/* Assumptions Box */}
      <div className="cl-glass rounded-2xl p-5 flex items-start gap-3">
        <Info className="w-5 h-5 text-cl-purple shrink-0 mt-0.5" />
        <div className="text-sm text-cl-muted leading-relaxed">
          <p className="font-medium text-cl-text">How this estimate is calculated</p>
          <p className="mt-1">{fc.assumptions}</p>
          <p className="mt-1 text-xs">
            Daily spend pace: <span className="font-mono-num text-cl-text">{fmt(fc.dailySpendPace)}</span> ·
            Upcoming commitments this month: <span className="font-mono-num text-cl-text">{fmt(fc.upcomingCommitmentsTotal)}</span> ·
            Monthly recurring baseline: <span className="font-mono-num text-cl-text">{fmt(recurringMonthlySum)}</span>
          </p>
        </div>
      </div>

      {/* Category Table */}
      <div className="cl-glass rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-cl-purple" />
          <h2 className="text-base font-semibold text-cl-text">Category concentration ({cur.monthKey})</h2>
        </div>
        {workspace.dashboard.categoryBreakdown.length === 0 ? (
          <p className="text-sm text-cl-muted">No expense categories recorded this month yet.</p>
        ) : (
          <div className="space-y-3.5">
            {workspace.dashboard.categoryBreakdown.map((c) => (
              <div key={c.category}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-cl-text font-medium">{c.category}</span>
                  <span className="font-mono-num text-cl-muted">
                    {fmt(c.amount)} · {c.sharePct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-cl-midnight overflow-hidden">
                  <div
                    className="h-full rounded-full bg-cl-purple"
                    style={{ width: `${Math.min(100, c.sharePct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
