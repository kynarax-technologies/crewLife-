import { useState } from 'react';
import { AlertTriangle, CheckCircle2, PieChart, Plus, Trash2 } from 'lucide-react';
import type { BudgetItem, WorkspacePayload } from '../../types/crewlife';
import { authFetch } from '../../lib/firebase';
import { formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { EmptyState } from '../ui/FeedbackStates';

interface BudgetsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function BudgetsView({ workspace, onRefresh, onNotify }: BudgetsViewProps) {
  const home = workspace.user.preferredCurrency;
  const [modalOpen, setModalOpen] = useState(false);
  const [deleting, setDeleting] = useState<BudgetItem | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [budgetType, setBudgetType] = useState<'monthly' | 'category' | 'trip' | 'family' | 'lifestyle'>('category');
  const [categoryName, setCategoryName] = useState(workspace.expenseCategories[0]?.name || 'Food and Dining');
  const [tripId, setTripId] = useState('');
  const [periodMonth, setPeriodMonth] = useState(workspace.currentMonth);
  const [limitAmount, setLimitAmount] = useState('');
  const [alertThresholdPct, setAlertThresholdPct] = useState('80');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authFetch('/api/budgets', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          budgetType,
          categoryName: budgetType === 'category' ? categoryName : '',
          tripId: budgetType === 'trip' && tripId ? Number(tripId) : null,
          periodMonth,
          limitAmount: limitAmount.trim(),
          currency: home,
          alertThresholdPct: Number(alertThresholdPct) || 80,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create budget.');
      setName('');
      setLimitAmount('');
      setModalOpen(false);
      await onRefresh();
      onNotify('Budget created.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create budget.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await authFetch(`/api/budgets/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await onRefresh();
      onNotify('Budget deleted.');
    } catch {
      onNotify('Unable to delete budget.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">Budgets</h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Flexible monthly, category, trip, family-support, and lifestyle spending limits adapted for variable crew income.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="cl-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          Create budget
        </button>
      </div>

      {workspace.budgets.length === 0 ? (
        <EmptyState
          icon={<PieChart className="w-8 h-8" />}
          title="No budgets yet"
          description="Create your first spending limit to track remaining allowance and projected month-end pace."
          action={
            <button type="button" onClick={() => setModalOpen(true)} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">
              Create budget
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {workspace.budgets.map((b) => {
            const dec = getCurrencyDecimals(b.currency);
            const barColor =
              b.metrics.status === 'exceeded'
                ? '#F07183'
                : b.metrics.status === 'approaching'
                  ? '#F2B95D'
                  : '#42C99A';
            const statusText =
              b.metrics.status === 'exceeded'
                ? 'Limit exceeded'
                : b.metrics.status === 'approaching'
                  ? 'Approaching limit'
                  : 'On track';
            return (
              <div key={b.id} className="cl-glass rounded-2xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#B9B1C9] capitalize">
                      {b.budgetType} · {b.periodMonth}
                      {b.categoryName ? ` · ${b.categoryName}` : ''}
                    </p>
                    <h2 className="mt-0.5 text-lg font-semibold text-[#F5F1FC]">{b.name}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleting(b)}
                    aria-label={`Delete ${b.name}`}
                    className="p-2 rounded-lg text-[#B9B1C9] hover:text-[#F07183] hover:bg-[#F07183]/15 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="font-mono-num text-[#F5F1FC] font-semibold">
                    {formatMoneyDisplay(b.metrics.spent, b.currency, dec)} spent
                  </span>
                  <span className="font-mono-num text-[#B9B1C9]">
                    of {formatMoneyDisplay(b.limitAmount, b.currency, dec)}
                  </span>
                </div>

                <div className="h-2.5 rounded-full bg-[#0E0A1D] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, b.metrics.utilisedPct)}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: barColor }}>
                    {b.metrics.status === 'healthy' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {statusText} · {b.metrics.utilisedPct}% used
                  </span>
                  <span className="font-mono-num text-[#B9B1C9]">
                    Remaining: {formatMoneyDisplay(b.metrics.remaining, b.currency, dec)}
                  </span>
                </div>

                <p className="pt-3 border-t border-[#342A4D]/70 text-xs text-[#B9B1C9]">
                  Estimated end-of-month spend:{' '}
                  <span className="font-mono-num text-[#F5F1FC]">
                    {formatMoneyDisplay(b.metrics.projectedSpend, b.currency, dec)}
                  </span>{' '}
                  (estimate from current daily pace)
                </p>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create budget">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Budget name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Dining & coffee"
              className="cl-input w-full px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Type</label>
              <select
                value={budgetType}
                onChange={(e) => setBudgetType(e.target.value as typeof budgetType)}
                className="cl-input w-full px-3 py-2 text-sm"
              >
                <option value="monthly">Monthly overall</option>
                <option value="category">Category-specific</option>
                <option value="trip">Trip budget</option>
                <option value="family">Family support</option>
                <option value="lifestyle">Shopping & lifestyle</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Month</label>
              <input
                type="month"
                value={periodMonth}
                onChange={(e) => setPeriodMonth(e.target.value)}
                className="cl-input w-full px-3 py-2 text-sm"
                required
              />
            </div>
          </div>

          {budgetType === 'category' && (
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Category</label>
              <select
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                className="cl-input w-full px-3 py-2 text-sm"
              >
                {workspace.expenseCategories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          {budgetType === 'trip' && (
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Trip</label>
              <select
                value={tripId}
                onChange={(e) => setTripId(e.target.value)}
                className="cl-input w-full px-3 py-2 text-sm"
                required
              >
                <option value="">Select trip…</option>
                {workspace.trips.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Limit ({home})</label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={limitAmount}
                onChange={(e) => setLimitAmount(e.target.value)}
                placeholder="1500"
                className="cl-input w-full px-3 py-2 text-sm font-mono-num"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Alert threshold (%)</label>
              <input
                type="number"
                min="10"
                max="100"
                value={alertThresholdPct}
                onChange={(e) => setAlertThresholdPct(e.target.value)}
                className="cl-input w-full px-3 py-2 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="cl-btn-secondary px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">
              {busy ? 'Creating…' : 'Create budget'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={busy}
        title="Delete budget?"
        message={`This removes the "${deleting?.name}" budget limit without affecting your transactions.`}
      />
    </div>
  );
}
