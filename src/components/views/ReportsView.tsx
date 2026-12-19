import { useMemo, useState } from 'react';
import { Download, FileBarChart2 } from 'lucide-react';
import type { WorkspacePayload } from '../../types/crewlife';
import { buildCsv } from '../../lib/calculations';
import { formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';

interface ReportsViewProps {
  workspace: WorkspacePayload;
}

export function ReportsView({ workspace }: ReportsViewProps) {
  const home = workspace.user.preferredCurrency;
  const dec = getCurrencyDecimals(home);
  const fmt = (val: string | number) => formatMoneyDisplay(val, home, dec);

  const [fromMonth, setFromMonth] = useState(`${workspace.todayIso.slice(0, 4)}-01`);
  const [toMonth, setToMonth] = useState(workspace.currentMonth);

  const expensesInRange = useMemo(
    () =>
      workspace.expenses.filter((e) => {
        const m = e.expenseDate.slice(0, 7);
        return m >= fromMonth && m <= toMonth;
      }),
    [workspace.expenses, fromMonth, toMonth],
  );

  const incomeInRange = useMemo(
    () =>
      workspace.income.filter((i) => {
        const m = i.incomeDate.slice(0, 7);
        return m >= fromMonth && m <= toMonth;
      }),
    [workspace.income, fromMonth, toMonth],
  );

  const totalExp = expensesInRange.reduce((s, e) => s + Number(e.amountHome), 0);
  const totalIncReceived = incomeInRange
    .filter((i) => i.status === 'received')
    .reduce((s, i) => s + Number(i.amountHome), 0);
  const totalIncExpected = incomeInRange
    .filter((i) => i.status === 'expected')
    .reduce((s, i) => s + Number(i.amountHome), 0);

  const downloadCsv = (filename: string, headers: string[], rows: Array<Array<unknown>>) => {
    const csv = buildCsv(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">Reports</h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Filter financial periods and download safe CSV summaries across all CrewLife modules.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input type="month" aria-label="Report start month" value={fromMonth} onChange={(e) => setFromMonth(e.target.value)} className="cl-input px-3 py-2 text-xs" />
          <span className="text-xs text-[#B9B1C9]">to</span>
          <input type="month" aria-label="Report end month" value={toMonth} onChange={(e) => setToMonth(e.target.value)} className="cl-input px-3 py-2 text-xs" />
        </div>
      </div>

      {/* Period Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="cl-glass rounded-2xl p-5">
          <p className="text-xs text-[#B9B1C9]">Received income</p>
          <p className="mt-1.5 font-mono-num text-xl font-semibold text-[#42C99A]">{fmt(totalIncReceived)}</p>
          <p className="mt-1 text-xs text-[#B9B1C9]">Pending expected: {fmt(totalIncExpected)}</p>
        </div>
        <div className="cl-glass rounded-2xl p-5">
          <p className="text-xs text-[#B9B1C9]">Total expenses</p>
          <p className="mt-1.5 font-mono-num text-xl font-semibold text-[#F5F1FC]">{fmt(totalExp)}</p>
          <p className="mt-1 text-xs text-[#B9B1C9]">{expensesInRange.length} transactions</p>
        </div>
        <div className="cl-glass rounded-2xl p-5">
          <p className="text-xs text-[#B9B1C9]">Net actual cash flow</p>
          <p className={`mt-1.5 font-mono-num text-xl font-semibold ${totalIncReceived - totalExp < 0 ? 'text-[#F07183]' : 'text-[#F5F1FC]'}`}>
            {fmt(totalIncReceived - totalExp)}
          </p>
          <p className="mt-1 text-xs text-[#B9B1C9]">{fromMonth} → {toMonth}</p>
        </div>
      </div>

      {/* Exportable Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          {
            title: 'Expenses report',
            desc: `${expensesInRange.length} expenses including original currencies and historical rates.`,
            onDownload: () =>
              downloadCsv(
                `crewlife-expenses-${fromMonth}-${toMonth}.csv`,
                ['Date', 'Title', 'Category', 'Original', 'Currency', 'Rate', 'Converted', 'Home Currency'],
                expensesInRange.map((e) => [
                  e.expenseDate, e.title, e.categoryName, e.amountOriginal, e.currencyOriginal, e.exchangeRate, e.amountHome, e.homeCurrency,
                ]),
              ),
          },
          {
            title: 'Income report',
            desc: `${incomeInRange.length} income entries separating received and expected payouts.`,
            onDownload: () =>
              downloadCsv(
                `crewlife-income-${fromMonth}-${toMonth}.csv`,
                ['Date', 'Title', 'Component', 'Status', 'Original', 'Currency', 'Converted', 'Home Currency'],
                incomeInRange.map((i) => [
                  i.incomeDate, i.title, i.categoryName, i.status, i.amountOriginal, i.currencyOriginal, i.amountHome, i.homeCurrency,
                ]),
              ),
          },
          {
            title: 'Budget performance',
            desc: `${workspace.budgets.length} budgets with spent, remaining, and utilisation percentages.`,
            onDownload: () =>
              downloadCsv(
                'crewlife-budgets.csv',
                ['Name', 'Type', 'Month', 'Limit', 'Spent', 'Remaining', 'Utilised %', 'Currency'],
                workspace.budgets.map((b) => [
                  b.name, b.budgetType, b.periodMonth, b.limitAmount, b.metrics.spent, b.metrics.remaining, b.metrics.utilisedPct, b.currency,
                ]),
              ),
          },
          {
            title: 'Savings goals report',
            desc: `${workspace.savingsGoals.length} savings goals with target dates and pace.`,
            onDownload: () =>
              downloadCsv(
                'crewlife-savings.csv',
                ['Name', 'Type', 'Saved', 'Target', 'Remaining', 'Progress %', 'Currency', 'Target Date'],
                workspace.savingsGoals.map((g) => [
                  g.name, g.goalType, g.currentAmount, g.targetAmount, g.metrics.remaining, g.metrics.progressPct, g.currency, g.targetDate,
                ]),
              ),
          },
          {
            title: 'Trip spending report',
            desc: `${workspace.trips.length} trips comparing estimated versus actual spend.`,
            onDownload: () =>
              downloadCsv(
                'crewlife-trips.csv',
                ['Name', 'Destination', 'Departure', 'Return', 'Estimated (Home)', 'Actual Spent (Home)', 'Home Currency'],
                workspace.trips.map((t) => [
                  t.name, t.destination, t.departureDate, t.returnDate, t.estimatedBudgetHome, t.actualSpentHome, t.homeCurrency,
                ]),
              ),
          },
          {
            title: 'Recurring commitments',
            desc: `${workspace.recurringCommitments.length} scheduled recurring bills and obligations.`,
            onDownload: () =>
              downloadCsv(
                'crewlife-commitments.csv',
                ['Title', 'Amount', 'Currency', 'Frequency', 'Next Due Date', 'Active'],
                workspace.recurringCommitments.map((c) => [
                  c.title, c.amount, c.currency, c.frequency, c.nextDueDate, c.isActive ? 'yes' : 'no',
                ]),
              ),
          },
        ].map((rep) => (
          <div key={rep.title} className="cl-glass rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div>
              <FileBarChart2 className="w-5 h-5 text-[#9A60EC] mb-2.5" />
              <h2 className="text-base font-semibold text-[#F5F1FC]">{rep.title}</h2>
              <p className="mt-1 text-xs text-[#B9B1C9] leading-relaxed">{rep.desc}</p>
            </div>
            <button
              type="button"
              onClick={rep.onDownload}
              className="cl-btn-secondary px-3.5 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
