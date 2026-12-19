import { useState } from 'react';
import { Plane, Plus, Trash2 } from 'lucide-react';
import type { TripItem, WorkspacePayload } from '../../types/crewlife';
import { authFetch } from '../../lib/firebase';
import { formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { EmptyState } from '../ui/FeedbackStates';

interface TripsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function TripsView({ workspace, onRefresh, onNotify }: TripsViewProps) {
  const home = workspace.user.preferredCurrency;
  const dec = getCurrencyDecimals(home);
  const [modalOpen, setModalOpen] = useState(false);
  const [expenseTrip, setExpenseTrip] = useState<TripItem | null>(null);
  const [deleting, setDeleting] = useState<TripItem | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [departureDate, setDepartureDate] = useState(workspace.todayIso);
  const [returnDate, setReturnDate] = useState(workspace.todayIso);
  const [purpose, setPurpose] = useState('Leisure');
  const [estimatedBudget, setEstimatedBudget] = useState('');
  const [currency, setCurrency] = useState(home);
  const [accommodation, setAccommodation] = useState('');
  const [transport, setTransport] = useState('');
  const [notes, setNotes] = useState('');

  // Quick trip expense state
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCurrency, setExpCurrency] = useState(home);
  const [expDate, setExpDate] = useState(workspace.todayIso);

  const upcoming = workspace.trips.filter((t) => t.returnDate >= workspace.todayIso);
  const previous = workspace.trips.filter((t) => t.returnDate < workspace.todayIso);

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authFetch('/api/trips', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          destination: destination.trim(),
          departureDate,
          returnDate,
          purpose,
          estimatedBudget: estimatedBudget.trim() || '0',
          currency,
          accommodation: accommodation.trim(),
          transport: transport.trim(),
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create trip.');
      setModalOpen(false);
      setName('');
      setDestination('');
      setEstimatedBudget('');
      setAccommodation('');
      setTransport('');
      setNotes('');
      await onRefresh();
      onNotify('Trip planned.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create trip.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTripExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseTrip) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          title: expTitle.trim(),
          amount: expAmount.trim(),
          currency: expCurrency,
          categoryName: 'Travel',
          expenseDate: expDate,
          tripId: expenseTrip.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not add travel expense.');
      setExpenseTrip(null);
      setExpTitle('');
      setExpAmount('');
      await onRefresh();
      onNotify('Travel expense added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save expense.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await authFetch(`/api/trips/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await onRefresh();
      onNotify('Trip deleted.');
    } catch {
      onNotify('Unable to delete trip.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const renderTripCard = (t: TripItem) => {
    const budgetHomeNum = Number(t.estimatedBudgetHome);
    const spentHomeNum = Number(t.actualSpentHome);
    const remainingHome = budgetHomeNum - spentHomeNum;
    const pct = budgetHomeNum > 0 ? Math.min(100, Math.round((spentHomeNum / budgetHomeNum) * 100)) : 0;
    const over = remainingHome < 0;

    return (
      <div key={t.id} className="cl-glass rounded-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[#F9D8A1]">
              {t.destination} · {t.purpose}
            </p>
            <h3 className="mt-0.5 text-lg font-semibold text-[#F5F1FC]">{t.name}</h3>
            <p className="mt-0.5 text-xs text-[#B9B1C9]">
              {t.departureDate} → {t.returnDate}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeleting(t)}
            aria-label={`Delete ${t.name}`}
            className="p-2 rounded-lg text-[#B9B1C9] hover:text-[#F07183] hover:bg-[#F07183]/15 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs pt-2">
          <div>
            <p className="text-[#B9B1C9]">Estimated</p>
            <p className="mt-0.5 font-mono-num text-sm font-medium text-[#F5F1FC]">
              {formatMoneyDisplay(t.estimatedBudgetHome, home, dec)}
            </p>
          </div>
          <div>
            <p className="text-[#B9B1C9]">Actual spent</p>
            <p className="mt-0.5 font-mono-num text-sm font-medium text-[#F5F1FC]">
              {formatMoneyDisplay(t.actualSpentHome, home, dec)}
            </p>
          </div>
          <div>
            <p className="text-[#B9B1C9]">Remaining</p>
            <p className={`mt-0.5 font-mono-num text-sm font-medium ${over ? 'text-[#F07183]' : 'text-[#42C99A]'}`}>
              {formatMoneyDisplay(remainingHome, home, dec)}
            </p>
          </div>
        </div>

        <div className="h-2 rounded-full bg-[#0E0A1D] overflow-hidden">
          <div
            className="h-full rounded-full"
            style={{ width: `${pct}%`, backgroundColor: over ? '#F07183' : '#9A60EC' }}
          />
        </div>

        {(t.accommodation || t.transport) && (
          <div className="text-xs text-[#B9B1C9] space-y-1">
            {t.accommodation && <p>Stay: {t.accommodation}</p>}
            {t.transport && <p>Transport: {t.transport}</p>}
          </div>
        )}

        <div className="pt-3 border-t border-[#342A4D]/70 flex items-center justify-between text-xs">
          <span className="text-[#B9B1C9]">{t.expenseCount} linked {t.expenseCount === 1 ? 'expense' : 'expenses'}</span>
          <button
            type="button"
            onClick={() => {
              setExpenseTrip(t);
              setExpCurrency(t.currency);
            }}
            className="cl-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
          >
            Add travel expense
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">Trips & Travel</h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Organise personal trips, link travel expenses, and compare estimated versus actual costs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="cl-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          Plan a trip
        </button>
      </div>

      {workspace.trips.length === 0 ? (
        <EmptyState
          icon={<Plane className="w-8 h-8" />}
          title="No personal trips planned"
          description="Create a trip budget to track accommodation, dining, and transport costs together."
          action={
            <button type="button" onClick={() => setModalOpen(true)} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">
              Plan your first trip
            </button>
          }
        />
      ) : (
        <div className="space-y-8">
          <section className="space-y-4">
            <h2 className="text-base font-semibold text-[#F5F1FC]">Upcoming & active ({upcoming.length})</h2>
            {upcoming.length === 0 ? (
              <p className="text-sm text-[#B9B1C9]">No upcoming trips scheduled.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">{upcoming.map(renderTripCard)}</div>
            )}
          </section>

          {previous.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-[#B9B1C9]">Previous trips ({previous.length})</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">{previous.map(renderTripCard)}</div>
            </section>
          )}
        </div>
      )}

      {/* Plan Trip Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Plan personal trip">
        <form onSubmit={handleCreateTrip} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Trip name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Istanbul Getaway" className="cl-input w-full px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Destination</label>
              <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Istanbul, Turkey" className="cl-input w-full px-3 py-2 text-sm" required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Departure date</label>
              <input type="date" value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Return date</label>
              <input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Estimated budget</label>
              <input type="number" step="0.01" min="0" value={estimatedBudget} onChange={(e) => setEstimatedBudget(e.target.value)} placeholder="3000" className="cl-input w-full px-3 py-2 text-sm font-mono-num" required />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Currency</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Purpose</label>
              <input value={purpose} onChange={(e) => setPurpose(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Accommodation (optional)</label>
              <input value={accommodation} onChange={(e) => setAccommodation(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Transport (optional)</label>
              <input value={transport} onChange={(e) => setTransport(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Notes</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="cl-btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={busy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">Save trip</button>
          </div>
        </form>
      </Modal>

      {/* Add Travel Expense Modal */}
      <Modal open={!!expenseTrip} onClose={() => setExpenseTrip(null)} title={`Add expense · ${expenseTrip?.name ?? ''}`}>
        <form onSubmit={handleAddTripExpense} className="space-y-4">
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Description</label>
            <input value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="Airport transfer" className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Amount</label>
              <input type="number" step="0.01" min="0.01" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} className="cl-input w-full px-3 py-2 text-sm font-mono-num" required />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Currency</label>
              <select value={expCurrency} onChange={(e) => setExpCurrency(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Date</label>
            <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setExpenseTrip(null)} className="cl-btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={busy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">Save expense</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={busy}
        title="Delete trip?"
        message={`This removes "${deleting?.name}". Any linked expenses remain in your Expenses ledger.`}
      />
    </div>
  );
}
