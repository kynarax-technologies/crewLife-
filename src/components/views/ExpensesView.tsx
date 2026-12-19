import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { ExpenseItem, NavSection, WorkspacePayload } from '../../types/crewlife';
import { authFetch } from '../../lib/firebase';
import { formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { EmptyState } from '../ui/FeedbackStates';

interface ExpensesViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onNavigate: (section: NavSection) => void;
}

export function ExpensesView({ workspace, onRefresh, onNotify, onNavigate }: ExpensesViewProps) {
  const home = workspace.user.preferredCurrency;
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterCurrency, setFilterCurrency] = useState('all');
  const [filterMonth, setFilterMonth] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  // Quick-add state
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(home);
  const [categoryName, setCategoryName] = useState(workspace.expenseCategories[0]?.name || 'Food and Dining');
  const [expenseDate, setExpenseDate] = useState(workspace.todayIso);
  const [showMore, setShowMore] = useState(false);
  const [merchant, setMerchant] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [tripId, setTripId] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringInterval, setRecurringInterval] = useState<'monthly' | 'weekly' | 'quarterly' | 'yearly'>('monthly');
  const [manualRate, setManualRate] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Edit / delete state
  const [editing, setEditing] = useState<ExpenseItem | null>(null);
  const [deleting, setDeleting] = useState<ExpenseItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = workspace.expenses.filter((e) => {
      if (q && !`${e.title} ${e.merchant} ${e.categoryName} ${e.notes}`.toLowerCase().includes(q)) {
        return false;
      }
      if (filterCategory !== 'all' && e.categoryName !== filterCategory) return false;
      if (filterCurrency !== 'all' && e.currencyOriginal !== filterCurrency) return false;
      if (filterMonth && !e.expenseDate.startsWith(filterMonth)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'amount') return Number(b.amountHome) - Number(a.amountHome);
      return b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id;
    });
  }, [workspace.expenses, search, filterCategory, filterCurrency, filterMonth, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const filteredTotalHome = filtered.reduce((acc, e) => acc + Number(e.amountHome), 0);

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim() || !amount.trim() || Number(amount) <= 0) {
      setFormError('Please enter a title and a positive amount.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          amount: amount.trim(),
          currency,
          categoryName,
          expenseDate,
          merchant: merchant.trim(),
          paymentMethod: paymentMethod.trim(),
          tripId: tripId ? Number(tripId) : null,
          isRecurring,
          recurringInterval: isRecurring ? recurringInterval : '',
          manualExchangeRate: manualRate.trim() || undefined,
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save expense.');
      setTitle('');
      setAmount('');
      setMerchant('');
      setNotes('');
      setManualRate('');
      setTripId('');
      setIsRecurring(false);
      await onRefresh();
      onNotify('Expense saved.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save expense.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/expenses/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editing.title,
          amount: editing.amountOriginal,
          currency: editing.currencyOriginal,
          categoryName: editing.categoryName,
          expenseDate: editing.expenseDate,
          merchant: editing.merchant,
          paymentMethod: editing.paymentMethod,
          tripId: editing.tripId,
          isRecurring: editing.isRecurring,
          recurringInterval: editing.isRecurring ? editing.recurringInterval || 'monthly' : '',
          notes: editing.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update expense.');
      setEditing(null);
      await onRefresh();
      onNotify('Expense updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const res = await authFetch(`/api/expenses/${deleting.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Unable to delete expense.');
      setDeleting(null);
      await onRefresh();
      onNotify('Expense deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await authFetch('/api/expenses/export.csv');
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'crewlife-expenses.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not export CSV.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">Expenses</h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Log multi-currency purchases quickly while preserving historical exchange rates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquareText className="w-4 h-4 text-[#9A60EC]" />
            Log with AI
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Quick Expense Entry */}
      <form onSubmit={handleQuickCreate} className="cl-glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F5F1FC]">Quick add expense</h2>
          <button
            type="button"
            onClick={() => setShowMore((s) => !s)}
            className="text-xs text-[#9A60EC] hover:text-[#F5F1FC] inline-flex items-center gap-1 cursor-pointer"
          >
            {showMore ? 'Fewer fields' : 'More details'}
            {showMore ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="exp-title" className="block text-xs text-[#B9B1C9] mb-1">Title</label>
            <input
              id="exp-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Dinner in Paris"
              className="cl-input w-full px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label htmlFor="exp-amount" className="block text-xs text-[#B9B1C9] mb-1">Amount</label>
            <input
              id="exp-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="45.00"
              className="cl-input w-full px-3 py-2 text-sm font-mono-num"
              required
            />
          </div>
          <div>
            <label htmlFor="exp-currency" className="block text-xs text-[#B9B1C9] mb-1">Currency</label>
            <select
              id="exp-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="cl-input w-full px-3 py-2 text-sm"
            >
              {workspace.currencies.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="exp-cat" className="block text-xs text-[#B9B1C9] mb-1">Category</label>
            <select
              id="exp-cat"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              className="cl-input w-full px-3 py-2 text-sm"
            >
              {workspace.expenseCategories.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="exp-date" className="block text-xs text-[#B9B1C9] mb-1">Date</label>
            <input
              id="exp-date"
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="cl-input w-full px-3 py-2 text-sm"
              required
            />
          </div>
        </div>

        {showMore && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#342A4D]/60">
            <div>
              <label htmlFor="exp-merchant" className="block text-xs text-[#B9B1C9] mb-1">Merchant / location</label>
              <input
                id="exp-merchant"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="CDG Terminal 2"
                className="cl-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="exp-method" className="block text-xs text-[#B9B1C9] mb-1">Payment method</label>
              <input
                id="exp-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                placeholder="Card, cash…"
                className="cl-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="exp-trip" className="block text-xs text-[#B9B1C9] mb-1">Link to trip (optional)</label>
              <select
                id="exp-trip"
                value={tripId}
                onChange={(e) => setTripId(e.target.value)}
                className="cl-input w-full px-3 py-2 text-sm"
              >
                <option value="">No trip</option>
                {workspace.trips.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} ({t.destination})</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exp-rate" className="block text-xs text-[#B9B1C9] mb-1">
                Manual rate (1 {currency} → {home})
              </label>
              <input
                id="exp-rate"
                type="number"
                step="0.0001"
                value={manualRate}
                onChange={(e) => setManualRate(e.target.value)}
                placeholder="Auto"
                className="cl-input w-full px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="exp-notes" className="block text-xs text-[#B9B1C9] mb-1">Notes</label>
              <input
                id="exp-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note…"
                className="cl-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end gap-3 sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-sm text-[#F5F1FC] py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="rounded border-[#342A4D] accent-[#9A60EC]"
                />
                Recurring expense
              </label>
              {isRecurring && (
                <select
                  value={recurringInterval}
                  onChange={(e) =>
                    setRecurringInterval(e.target.value as 'weekly' | 'monthly' | 'quarterly' | 'yearly')
                  }
                  className="cl-input px-3 py-2 text-sm"
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          {formError ? (
            <p role="alert" className="text-xs text-[#F07183]">{formError}</p>
          ) : (
            <span className="text-xs text-[#B9B1C9]">
              Converted automatically into {home} and stored with exchange-rate metadata.
            </span>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="cl-btn-primary px-5 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            {submitting ? 'Saving…' : 'Save expense'}
          </button>
        </div>
      </form>

      {/* Filters */}
      <div className="cl-glass rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#B9B1C9] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            aria-label="Search expenses"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search title, merchant, category, or notes…"
            className="cl-input w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={filterCategory}
          onChange={(e) => {
            setFilterCategory(e.target.value);
            setPage(1);
          }}
          className="cl-input px-3 py-2 text-sm"
        >
          <option value="all">All categories</option>
          {workspace.expenseCategories.map((c) => (
            <option key={c.id} value={c.name}>{c.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter by currency"
          value={filterCurrency}
          onChange={(e) => {
            setFilterCurrency(e.target.value);
            setPage(1);
          }}
          className="cl-input px-3 py-2 text-sm"
        >
          <option value="all">All currencies</option>
          {workspace.currencies.map((c) => (
            <option key={c.code} value={c.code}>{c.code}</option>
          ))}
        </select>
        <input
          type="month"
          aria-label="Filter by month"
          value={filterMonth}
          onChange={(e) => {
            setFilterMonth(e.target.value);
            setPage(1);
          }}
          className="cl-input px-3 py-2 text-sm"
        />
        <select
          aria-label="Sort expenses"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'date' | 'amount')}
          className="cl-input px-3 py-2 text-sm"
        >
          <option value="date">Newest first</option>
          <option value="amount">Highest amount</option>
        </select>
      </div>

      {/* Expense Ledger Table */}
      <div className="cl-glass rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#342A4D] flex items-center justify-between text-xs text-[#B9B1C9]">
          <span>{filtered.length} matching {filtered.length === 1 ? 'record' : 'records'}</span>
          <span className="font-mono-num text-[#F5F1FC]">
            Total: {formatMoneyDisplay(filteredTotalHome, home, getCurrencyDecimals(home))}
          </span>
        </div>

        {paginated.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Wallet className="w-7 h-7" />}
              title="No matching expenses"
              description="Adjust your filters or add a new expense using the form above."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#B9B1C9] border-b border-[#342A4D]">
                  <th className="py-3 px-5 font-medium">Expense</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium text-right">Original</th>
                  <th className="py-3 px-4 font-medium text-right">Converted ({home})</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#342A4D]/60">
                {paginated.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#211A35]/60">
                    <td className="py-3 px-5">
                      <p className="font-medium text-[#F5F1FC]">{exp.title}</p>
                      <p className="text-xs text-[#B9B1C9]">
                        {[exp.merchant, exp.isRecurring ? `Recurring (${exp.recurringInterval || 'monthly'})` : '']
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#B9B1C9]">{exp.categoryName}</td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[#B9B1C9] whitespace-nowrap">
                      {exp.expenseDate}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right text-[#B9B1C9] whitespace-nowrap">
                      {formatMoneyDisplay(
                        exp.amountOriginal,
                        exp.currencyOriginal,
                        getCurrencyDecimals(exp.currencyOriginal),
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <p className="font-mono-num font-medium text-[#F5F1FC]">
                        {formatMoneyDisplay(exp.amountHome, exp.homeCurrency, getCurrencyDecimals(exp.homeCurrency))}
                      </p>
                      {exp.currencyOriginal !== exp.homeCurrency && (
                        <p className="font-mono-num text-[11px] text-[#B9B1C9]">
                          Rate {Number(exp.exchangeRate).toFixed(4)}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditing({ ...exp })}
                          aria-label={`Edit ${exp.title}`}
                          className="p-2 rounded-lg text-[#B9B1C9] hover:text-[#F5F1FC] hover:bg-[#342A4D]/60 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(exp)}
                          aria-label={`Delete ${exp.title}`}
                          className="p-2 rounded-lg text-[#B9B1C9] hover:text-[#F07183] hover:bg-[#F07183]/15 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-[#342A4D] flex items-center justify-between text-xs text-[#B9B1C9]">
            <span>Page {page} of {totalPages}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="cl-btn-secondary px-3 py-1.5 text-xs disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="cl-btn-secondary px-3 py-1.5 text-xs disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit expense">
        {editing && (
          <form onSubmit={handleUpdate} className="space-y-4">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Title</label>
              <input
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="cl-input w-full px-3 py-2 text-sm"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#B9B1C9] mb-1">Amount</label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.amountOriginal}
                  onChange={(e) => setEditing({ ...editing, amountOriginal: e.target.value })}
                  className="cl-input w-full px-3 py-2 text-sm font-mono-num"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-[#B9B1C9] mb-1">Currency</label>
                <select
                  value={editing.currencyOriginal}
                  onChange={(e) => setEditing({ ...editing, currencyOriginal: e.target.value })}
                  className="cl-input w-full px-3 py-2 text-sm"
                >
                  {workspace.currencies.map((c) => (
                    <option key={c.code} value={c.code}>{c.code}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#B9B1C9] mb-1">Category</label>
                <select
                  value={editing.categoryName}
                  onChange={(e) => setEditing({ ...editing, categoryName: e.target.value })}
                  className="cl-input w-full px-3 py-2 text-sm"
                >
                  {workspace.expenseCategories.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#B9B1C9] mb-1">Date</label>
                <input
                  type="date"
                  value={editing.expenseDate}
                  onChange={(e) => setEditing({ ...editing, expenseDate: e.target.value })}
                  className="cl-input w-full px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Notes</label>
              <input
                value={editing.notes}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                className="cl-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="cl-btn-secondary px-4 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">
                {submitting ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleConfirmDelete}
        loading={deleteBusy}
        title="Delete expense?"
        message={`This will permanently remove "${deleting?.title}" and recalculate your dashboard totals.`}
      />
    </div>
  );
}
