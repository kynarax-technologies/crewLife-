import { useState } from 'react';
import { PiggyBank, Plus, Trash2 } from 'lucide-react';
import type { SavingsGoalItem, WorkspacePayload } from '../../types/crewlife';
import { authFetch } from '../../lib/firebase';
import { formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { EmptyState } from '../ui/FeedbackStates';

interface SavingsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const GOAL_TYPES = [
  'Emergency fund',
  'Holiday',
  'Education',
  'Family support',
  'Personal purchase',
  'Home deposit',
  'General savings',
  'Other',
];

export function SavingsView({ workspace, onRefresh, onNotify }: SavingsViewProps) {
  const home = workspace.user.preferredCurrency;
  const [goalModal, setGoalModal] = useState(false);
  const [contribGoal, setContribGoal] = useState<SavingsGoalItem | null>(null);
  const [deleting, setDeleting] = useState<SavingsGoalItem | null>(null);
  const [busy, setBusy] = useState(false);

  // Create Goal form
  const [name, setName] = useState('');
  const [goalType, setGoalType] = useState(GOAL_TYPES[0]);
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [currency, setCurrency] = useState(home);
  const [targetDate, setTargetDate] = useState('2027-06-30');
  const [frequency, setFrequency] = useState<'weekly' | 'biweekly' | 'monthly'>('monthly');

  // Contribution form
  const [cAmount, setCAmount] = useState('');
  const [cCurrency, setCCurrency] = useState(home);
  const [cDate, setCDate] = useState(workspace.todayIso);
  const [cNotes, setCNotes] = useState('');

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authFetch('/api/savings-goals', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          goalType,
          targetAmount: targetAmount.trim(),
          currentAmount: currentAmount.trim() || '0',
          currency,
          targetDate,
          contributionFrequency: frequency,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create goal.');
      setName('');
      setTargetAmount('');
      setCurrentAmount('0');
      setGoalModal(false);
      await onRefresh();
      onNotify('Savings goal created.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create goal.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    setBusy(true);
    try {
      const res = await authFetch(`/api/savings-goals/${contribGoal.id}/contributions`, {
        method: 'POST',
        body: JSON.stringify({
          amount: cAmount.trim(),
          currency: cCurrency,
          contributionDate: cDate,
          notes: cNotes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not record contribution.');
      setContribGoal(null);
      setCAmount('');
      setCNotes('');
      await onRefresh();
      onNotify('Contribution recorded.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to record contribution.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await authFetch(`/api/savings-goals/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await onRefresh();
      onNotify('Savings goal deleted.');
    } catch {
      onNotify('Unable to delete goal.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">Savings Goals</h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Tracked savings recorded manually inside CrewLife—separate from verified external bank balances.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setGoalModal(true)}
          className="cl-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          New goal
        </button>
      </div>

      {workspace.savingsGoals.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="w-8 h-8" />}
          title="No savings goals yet"
          description="Set a target for an emergency fund, holiday, education, or home deposit and track required contributions."
          action={
            <button type="button" onClick={() => setGoalModal(true)} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">
              Create your first goal
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {workspace.savingsGoals.map((g) => {
            const dec = getCurrencyDecimals(g.currency);
            return (
              <div key={g.id} className="cl-glass rounded-2xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#F9D8A1]">{g.goalType} · Target {g.targetDate}</p>
                    <h2 className="mt-0.5 text-lg font-semibold text-[#F5F1FC]">{g.name}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleting(g)}
                    aria-label={`Delete ${g.name}`}
                    className="p-2 rounded-lg text-[#B9B1C9] hover:text-[#F07183] hover:bg-[#F07183]/15 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono-num text-2xl font-semibold text-[#F5F1FC]">
                    {formatMoneyDisplay(g.currentAmount, g.currency, dec)}
                  </span>
                  <span className="font-mono-num text-xs text-[#B9B1C9]">
                    of {formatMoneyDisplay(g.targetAmount, g.currency, dec)} ({g.metrics.progressPct}%)
                  </span>
                </div>

                <div className="h-2.5 rounded-full bg-[#0E0A1D] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#42C99A] transition-all"
                    style={{ width: `${Math.min(100, g.metrics.progressPct)}%` }}
                  />
                </div>

                <div className="pt-2 border-t border-[#342A4D]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="text-[#B9B1C9]">
                    {g.metrics.isComplete ? (
                      <span className="text-[#42C99A] font-medium">Goal reached</span>
                    ) : (
                      <>
                        Required pace:{' '}
                        <span className="font-mono-num text-[#F5F1FC]">
                          {formatMoneyDisplay(g.metrics.requiredPerPeriod, g.currency, dec)}
                        </span>{' '}
                        /{g.contributionFrequency} ({g.metrics.daysLeft} days left)
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setContribGoal(g);
                      setCCurrency(g.currency);
                    }}
                    className="cl-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap cursor-pointer"
                  >
                    Record contribution
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Goal Modal */}
      <Modal open={goalModal} onClose={() => setGoalModal(false)} title="Create savings goal">
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Goal name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Six-month reserve"
              className="cl-input w-full px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Category</label>
              <select value={goalType} onChange={(e) => setGoalType(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {GOAL_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Currency</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {workspace.currencies.map((c) => (
                  <option key={c.code} value={c.code}>{c.code}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Target amount</label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="cl-input w-full px-3 py-2 text-sm font-mono-num"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Already saved</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                className="cl-input w-full px-3 py-2 text-sm font-mono-num"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Target date</label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="cl-input w-full px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Contribution frequency</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as 'weekly' | 'biweekly' | 'monthly')}
                className="cl-input w-full px-3 py-2 text-sm"
              >
                <option value="weekly">Weekly</option>
                <option value="biweekly">Biweekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setGoalModal(false)} className="cl-btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={busy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">Save goal</button>
          </div>
        </form>
      </Modal>

      {/* Record Contribution Modal */}
      <Modal
        open={!!contribGoal}
        onClose={() => setContribGoal(null)}
        title={`Add contribution · ${contribGoal?.name ?? ''}`}
      >
        <form onSubmit={handleContribute} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Amount</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={cAmount}
                onChange={(e) => setCAmount(e.target.value)}
                className="cl-input w-full px-3 py-2 text-sm font-mono-num"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Currency</label>
              <select value={cCurrency} onChange={(e) => setCCurrency(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {workspace.currencies.map((c) => (
                  <option key={c.code} value={c.code}>{c.code}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Date</label>
            <input type="date" value={cDate} onChange={(e) => setCDate(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Notes (optional)</label>
            <input value={cNotes} onChange={(e) => setCNotes(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setContribGoal(null)} className="cl-btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={busy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">Record</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={busy}
        title="Delete savings goal?"
        message={`This removes "${deleting?.name}" and its tracked contribution log.`}
      />
    </div>
  );
}
