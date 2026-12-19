import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Trash2, TrendingUp } from 'lucide-react';
import type { IncomeItem, WorkspacePayload } from '../../types/crewlife';
import { authFetch } from '../../lib/firebase';
import { formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { EmptyState } from '../ui/FeedbackStates';

interface IncomeViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function IncomeView({ workspace, onRefresh, onNotify }: IncomeViewProps) {
  const home = workspace.user.preferredCurrency;
  const dec = getCurrencyDecimals(home);
  const [statusFilter, setStatusFilter] = useState<'all' | 'received' | 'expected'>('all');

  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [categoryName, setCategoryName] = useState(workspace.incomeCategories[0]?.name || 'Basic salary');
  const [status, setStatus] = useState<'received' | 'expected'>('received');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(home);
  const [incomeDate, setIncomeDate] = useState(workspace.todayIso);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const [editing, setEditing] = useState<IncomeItem | null>(null);
  const [deleting, setDeleting] = useState<IncomeItem | null>(null);

  const filtered = useMemo(() => {
    return workspace.income.filter((i) => (statusFilter === 'all' ? true : i.status === statusFilter));
  }, [workspace.income, statusFilter]);

  const receivedTotal = workspace.income
    .filter((i) => i.status === 'received' && i.incomeDate.startsWith(workspace.currentMonth))
    .reduce((acc, i) => acc + Number(i.amountHome), 0);
  const expectedTotal = workspace.income
    .filter((i) => i.status === 'expected' && i.incomeDate.startsWith(workspace.currentMonth))
    .reduce((acc, i) => acc + Number(i.amountHome), 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || Number(amount) <= 0) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/income', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          source: source.trim(),
          categoryName,
          status,
          amount: amount.trim(),
          currency,
          incomeDate,
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save income.');
      setTitle('');
      setAmount('');
      setSource('');
      setNotes('');
      await onRefresh();
      onNotify('Income recorded.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save income.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const res = await authFetch(`/api/income/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editing.title,
          source: editing.source,
          categoryName: editing.categoryName,
          status: editing.status,
          amount: editing.amountOriginal,
          currency: editing.currencyOriginal,
          incomeDate: editing.incomeDate,
          notes: editing.notes,
        }),
      });
      if (!res.ok) throw new Error('Update failed.');
      setEditing(null);
      await onRefresh();
      onNotify('Income updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      const res = await authFetch(`/api/income/${deleting.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      setDeleting(null);
      await onRefresh();
      onNotify('Income deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    try {
      const res = await authFetch('/api/income/export.csv');
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'crewlife-income.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">Income</h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Track salary, flying hours, per diem, allowances, and reimbursements—received versus expected.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {/* Received vs Expected summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="cl-glass rounded-2xl p-5">
          <p className="text-xs text-[#B9B1C9]">Received ({workspace.currentMonth})</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-[#42C99A]">
            {formatMoneyDisplay(receivedTotal, home, dec)}
          </p>
        </div>
        <div className="cl-glass rounded-2xl p-5">
          <p className="text-xs text-[#B9B1C9]">Expected ({workspace.currentMonth})</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-[#F9D8A1]">
            {formatMoneyDisplay(expectedTotal, home, dec)}
          </p>
        </div>
      </div>

      {/* Add Income Form */}
      <form onSubmit={handleCreate} className="cl-glass rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#F5F1FC]">Record income</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="inc-title" className="block text-xs text-[#B9B1C9] mb-1">Title</label>
            <input
              id="inc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="December layover allowance"
              className="cl-input w-full px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label htmlFor="inc-amount" className="block text-xs text-[#B9B1C9] mb-1">Amount</label>
            <input
              id="inc-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1500.00"
              className="cl-input w-full px-3 py-2 text-sm font-mono-num"
              required
            />
          </div>
          <div>
            <label htmlFor="inc-currency" className="block text-xs text-[#B9B1C9] mb-1">Currency</label>
            <select
              id="inc-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="cl-input w-full px-3 py-2 text-sm"
            >
              {workspace.currencies.map((c) => (
                <option key={c.code} value={c.code}>{c.code}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inc-cat" className="block text-xs text-[#B9B1C9] mb-1">Component</label>
            <select
              id="inc-cat"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              className="cl-input w-full px-3 py-2 text-sm"
            >
              {workspace.incomeCategories.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inc-status" className="block text-xs text-[#B9B1C9] mb-1">Status</label>
            <select
              id="inc-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'received' | 'expected')}
              className="cl-input w-full px-3 py-2 text-sm"
            >
              <option value="received">Received</option>
              <option value="expected">Expected</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="inc-date" className="block text-xs text-[#B9B1C9] mb-1">Date</label>
            <input
              id="inc-date"
              type="date"
              value={incomeDate}
              onChange={(e) => setIncomeDate(e.target.value)}
              className="cl-input w-full px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label htmlFor="inc-source" className="block text-xs text-[#B9B1C9] mb-1">Source (optional)</label>
            <input
              id="inc-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Employer / payer"
              className="cl-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="inc-notes" className="block text-xs text-[#B9B1C9] mb-1">Notes (optional)</label>
            <input
              id="inc-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reference note…"
              className="cl-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className="cl-btn-primary px-5 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" />
            {busy ? 'Saving…' : 'Save income'}
          </button>
        </div>
      </form>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#171226] border border-[#342A4D] rounded-xl w-fit">
        {(['all', 'received', 'expected'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg capitalize cursor-pointer ${
              statusFilter === tab
                ? 'bg-[#211A35] text-[#F5F1FC]'
                : 'text-[#B9B1C9] hover:text-[#F5F1FC]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="cl-glass rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<TrendingUp className="w-7 h-7" />}
              title="No income entries found"
              description="Add basic salary, flying hours, per diem, or allowances above."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#B9B1C9] border-b border-[#342A4D]">
                  <th className="py-3 px-5 font-medium">Entry</th>
                  <th className="py-3 px-4 font-medium">Component</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium text-right">Amount ({home})</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#342A4D]/60">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#211A35]/60">
                    <td className="py-3 px-5">
                      <p className="font-medium text-[#F5F1FC]">{item.title}</p>
                      <p className="text-xs text-[#B9B1C9]">{item.source || '—'}</p>
                    </td>
                    <td className="py-3 px-4 text-[#B9B1C9]">{item.categoryName}</td>
                    <td className="py-3 px-4 text-xs font-medium capitalize">
                      <span className={item.status === 'received' ? 'text-[#42C99A]' : 'text-[#F9D8A1]'}>
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[#B9B1C9] whitespace-nowrap">
                      {item.incomeDate}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">
                      <span className="text-[#F5F1FC] font-medium">
                        {formatMoneyDisplay(item.amountHome, item.homeCurrency, getCurrencyDecimals(item.homeCurrency))}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditing({ ...item })}
                          aria-label={`Edit ${item.title}`}
                          className="p-2 rounded-lg text-[#B9B1C9] hover:text-[#F5F1FC] hover:bg-[#342A4D]/60 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(item)}
                          aria-label={`Delete ${item.title}`}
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
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit income">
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
                <label className="block text-xs text-[#B9B1C9] mb-1">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as 'received' | 'expected' })}
                  className="cl-input w-full px-3 py-2 text-sm"
                >
                  <option value="received">Received</option>
                  <option value="expected">Expected</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#B9B1C9] mb-1">Component</label>
                <select
                  value={editing.categoryName}
                  onChange={(e) => setEditing({ ...editing, categoryName: e.target.value })}
                  className="cl-input w-full px-3 py-2 text-sm"
                >
                  {workspace.incomeCategories.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#B9B1C9] mb-1">Date</label>
                <input
                  type="date"
                  value={editing.incomeDate}
                  onChange={(e) => setEditing({ ...editing, incomeDate: e.target.value })}
                  className="cl-input w-full px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="cl-btn-secondary px-4 py-2 text-sm">Cancel</button>
              <button type="submit" disabled={busy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">Save changes</button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={busy}
        title="Delete income record?"
        message={`This will permanently remove "${deleting?.title}".`}
      />
    </div>
  );
}
