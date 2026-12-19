import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Repeat, Trash2 } from 'lucide-react';
import type { CalendarEventItem, RecurringCommitmentItem, WorkspacePayload } from '../../types/crewlife';
import { authFetch } from '../../lib/firebase';
import { formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';
import { ConfirmDialog, Modal } from '../ui/Modal';

interface CalendarViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const EVENT_TYPE_COLORS: Record<string, string> = {
  duty: '#9A60EC',
  rest: '#42C99A',
  personal: '#B9B1C9',
  family: '#F9D8A1',
  birthday: '#F9D8A1',
  bill: '#F07183',
  savings: '#42C99A',
  trip: '#F2B95D',
};

export function CalendarView({ workspace, onRefresh, onNotify }: CalendarViewProps) {
  const home = workspace.user.preferredCurrency;
  const tz = workspace.user.timezone;
  const [view, setView] = useState<'month' | 'week' | 'agenda'>('month');
  const [cursor, setCursor] = useState(() => new Date(`${workspace.todayIso}T12:00:00Z`));
  const [eventModal, setEventModal] = useState(false);
  const [commitmentModal, setCommitmentModal] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState<CalendarEventItem | null>(null);
  const [deletingCommitment, setDeletingCommitment] = useState<RecurringCommitmentItem | null>(null);
  const [busy, setBusy] = useState(false);

  // Event form
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<CalendarEventItem['eventType']>('duty');
  const [date, setDate] = useState(workspace.todayIso);
  const [time, setTime] = useState('09:00');
  const [allDay, setAllDay] = useState(true);
  const [recurrence, setRecurrence] = useState<'none' | 'weekly' | 'monthly' | 'yearly'>('none');
  const [notes, setNotes] = useState('');

  // Recurring commitment form
  const [cTitle, setCTitle] = useState('');
  const [cAmount, setCAmount] = useState('');
  const [cCurrency, setCCurrency] = useState(home);
  const [cFreq, setCFreq] = useState<'weekly' | 'monthly' | 'quarterly' | 'yearly'>('monthly');
  const [cDueDate, setCDueDate] = useState(workspace.todayIso);

  const monthLabel = cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  const formatLocalDay = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  };

  const monthGrid = useMemo(() => {
    const year = cursor.getUTCFullYear();
    const month = cursor.getUTCMonth();
    const first = new Date(Date.UTC(year, month, 1));
    const startOffset = first.getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ iso: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        day: d,
      });
    }
    return cells;
  }, [cursor]);

  const weekDays = useMemo(() => {
    const start = new Date(cursor);
    start.setUTCDate(cursor.getUTCDate() - cursor.getUTCDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setUTCDate(start.getUTCDate() + i);
      return {
        iso: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }),
      };
    });
  }, [cursor]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of workspace.calendarEvents) {
      const key = formatLocalDay(ev.startAt);
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [workspace.calendarEvents, tz]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const startIso = allDay ? `${date}T00:00:00.000Z` : `${date}T${time}:00.000Z`;
      const endIso = allDay ? `${date}T23:59:59.000Z` : `${date}T${time}:00.000Z`;
      const res = await authFetch('/api/calendar-events', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          eventType,
          startAt: startIso,
          endAt: endIso,
          allDay,
          recurrence,
          notes: notes.trim(),
        }),
      });
      if (!res.ok) throw new Error('Could not save event.');
      setEventModal(false);
      setTitle('');
      setNotes('');
      await onRefresh();
      onNotify('Event added to calendar.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save event.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCommitment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authFetch('/api/commitments', {
        method: 'POST',
        body: JSON.stringify({
          title: cTitle.trim(),
          amount: cAmount.trim(),
          currency: cCurrency,
          frequency: cFreq,
          nextDueDate: cDueDate,
        }),
      });
      if (!res.ok) throw new Error('Could not save commitment.');
      setCommitmentModal(false);
      setCTitle('');
      setCAmount('');
      await onRefresh();
      onNotify('Recurring commitment added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save commitment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">
            Calendar & Commitments
          </h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Manually coordinate duty dates, rest days, bills, savings reminders, and personal commitments ({tz}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setCommitmentModal(true)} className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer">
            <Repeat className="w-4 h-4 text-[#F9D8A1]" />
            Add recurring bill
          </button>
          <button type="button" onClick={() => setEventModal(true)} className="cl-btn-primary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" />
            Add event
          </button>
        </div>
      </div>

      {/* View Switcher & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#171226] border border-[#342A4D] rounded-xl w-fit">
          {(['month', 'week', 'agenda'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg capitalize cursor-pointer ${
                view === v ? 'bg-[#211A35] text-[#F5F1FC]' : 'text-[#B9B1C9] hover:text-[#F5F1FC]'
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous period"
            onClick={() => {
              const d = new Date(cursor);
              if (view === 'week') d.setUTCDate(d.getUTCDate() - 7);
              else d.setUTCMonth(d.getUTCMonth() - 1);
              setCursor(d);
            }}
            className="cl-btn-secondary p-2 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-medium text-[#F5F1FC] min-w-[140px] text-center">{monthLabel}</span>
          <button
            type="button"
            aria-label="Next period"
            onClick={() => {
              const d = new Date(cursor);
              if (view === 'week') d.setUTCDate(d.getUTCDate() + 7);
              else d.setUTCMonth(d.getUTCMonth() + 1);
              setCursor(d);
            }}
            className="cl-btn-secondary p-2 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Calendar Views */}
      <div className="cl-glass rounded-2xl p-4 sm:p-5">
        {view === 'month' && (
          <div>
            <div className="grid grid-cols-7 text-center text-xs text-[#B9B1C9] pb-2 border-b border-[#342A4D]">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 pt-2">
              {monthGrid.map((cell, idx) => {
                const dayEvents = cell.iso ? eventsByDay.get(cell.iso) ?? [] : [];
                const isToday = cell.iso === workspace.todayIso;
                return (
                  <div
                    key={idx}
                    className={`min-h-[82px] rounded-xl p-1.5 border ${
                      cell.iso
                        ? isToday
                          ? 'border-[#9A60EC] bg-[#27154F]/45'
                          : 'border-[#342A4D]/50 bg-[#0E0A1D]/30'
                        : 'border-transparent'
                    }`}
                  >
                    {cell.day && (
                      <>
                        <p className={`text-[11px] font-mono-num mb-1 ${isToday ? 'text-[#F9D8A1] font-semibold' : 'text-[#B9B1C9]'}`}>
                          {cell.day}
                        </p>
                        <div className="space-y-1">
                          {dayEvents.slice(0, 2).map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => setDeletingEvent(ev)}
                              className="w-full text-left text-[10px] truncate rounded px-1 py-0.5 bg-[#211A35] text-[#F5F1FC] hover:bg-[#342A4D] cursor-pointer"
                              style={{ borderLeft: `2px solid ${EVENT_TYPE_COLORS[ev.eventType] || '#9A60EC'}` }}
                            >
                              {ev.title}
                            </button>
                          ))}
                          {dayEvents.length > 2 && (
                            <p className="text-[10px] text-[#B9B1C9]">+{dayEvents.length - 2} more</p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {view === 'week' && (
          <div className="grid grid-cols-1 sm:grid-cols-7 gap-3">
            {weekDays.map((day) => {
              const items = eventsByDay.get(day.iso) ?? [];
              return (
                <div key={day.iso} className="rounded-xl border border-[#342A4D]/60 bg-[#0E0A1D]/35 p-3 min-h-[140px]">
                  <p className="text-xs font-medium text-[#F9D8A1] mb-2">{day.label}</p>
                  {items.length === 0 ? (
                    <p className="text-[11px] text-[#B9B1C9]/60">Clear</p>
                  ) : (
                    <div className="space-y-1.5">
                      {items.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setDeletingEvent(ev)}
                          className="w-full text-left text-xs p-1.5 rounded-lg bg-[#211A35] text-[#F5F1FC] hover:bg-[#342A4D] cursor-pointer"
                        >
                          <p className="font-medium truncate">{ev.title}</p>
                          <p className="text-[10px] text-[#B9B1C9] capitalize">{ev.eventType}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {view === 'agenda' && (
          <div className="divide-y divide-[#342A4D]/60">
            {workspace.calendarEvents.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#B9B1C9]">
                <CalendarDays className="w-6 h-6 mx-auto mb-2 text-[#9A60EC]" />
                No events recorded yet. Add your first duty day, rest day, or personal reminder.
              </div>
            ) : (
              workspace.calendarEvents.map((ev) => (
                <div key={ev.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#F5F1FC]">{ev.title}</p>
                    <p className="text-xs text-[#B9B1C9] capitalize">
                      {formatLocalDay(ev.startAt)} · {ev.eventType}
                      {ev.recurrence !== 'none' ? ` · repeats ${ev.recurrence}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeletingEvent(ev)}
                    aria-label={`Delete ${ev.title}`}
                    className="p-2 rounded-lg text-[#B9B1C9] hover:text-[#F07183] hover:bg-[#F07183]/15 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Recurring Commitments */}
      <section className="cl-glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F5F1FC]">Recurring commitments</h2>
            <p className="text-xs text-[#B9B1C9]">Bills, rent, subscriptions, and regular obligations included in your forecast.</p>
          </div>
        </div>
        {workspace.recurringCommitments.length === 0 ? (
          <p className="text-sm text-[#B9B1C9] py-3">No recurring commitments added yet.</p>
        ) : (
          <div className="divide-y divide-[#342A4D]/60">
            {workspace.recurringCommitments.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[#F5F1FC]">{c.title}</p>
                  <p className="text-xs text-[#B9B1C9] capitalize">Next due {c.nextDueDate} · {c.frequency}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-num text-sm text-[#F5F1FC]">
                    {formatMoneyDisplay(c.amount, c.currency, getCurrencyDecimals(c.currency))}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeletingCommitment(c)}
                    aria-label={`Delete ${c.title}`}
                    className="p-2 rounded-lg text-[#B9B1C9] hover:text-[#F07183] hover:bg-[#F07183]/15 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add Event Modal */}
      <Modal open={eventModal} onClose={() => setEventModal(false)} title="Add calendar event">
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="DXB standby / Family dinner" className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Event type</label>
              <select value={eventType} onChange={(e) => setEventType(e.target.value as CalendarEventItem['eventType'])} className="cl-input w-full px-3 py-2 text-sm">
                <option value="duty">Duty date (manual)</option>
                <option value="rest">Rest day</option>
                <option value="personal">Personal appointment</option>
                <option value="family">Family commitment</option>
                <option value="birthday">Birthday / important date</option>
                <option value="bill">Bill-payment reminder</option>
                <option value="savings">Savings reminder</option>
                <option value="trip">Trip date</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Recurrence</label>
              <select value={recurrence} onChange={(e) => setRecurrence(e.target.value as typeof recurrence)} className="cl-input w-full px-3 py-2 text-sm">
                <option value="none">Does not repeat</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Date</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
            </div>
            <div className="flex flex-col justify-end">
              <label className="inline-flex items-center gap-2 text-sm text-[#F5F1FC] py-2 cursor-pointer">
                <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="accent-[#9A60EC]" />
                All day
              </label>
            </div>
          </div>
          {!allDay && (
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Start time (UTC stored)</label>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" />
            </div>
          )}
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Notes (optional)</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setEventModal(false)} className="cl-btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={busy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">Save event</button>
          </div>
        </form>
      </Modal>

      {/* Add Recurring Commitment Modal */}
      <Modal open={commitmentModal} onClose={() => setCommitmentModal(false)} title="Add recurring commitment">
        <form onSubmit={handleCreateCommitment} className="space-y-4">
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Title</label>
            <input value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="Apartment rent" className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Amount</label>
              <input type="number" step="0.01" min="0.01" value={cAmount} onChange={(e) => setCAmount(e.target.value)} className="cl-input w-full px-3 py-2 text-sm font-mono-num" required />
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Currency</label>
              <select value={cCurrency} onChange={(e) => setCCurrency(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Frequency</label>
              <select value={cFreq} onChange={(e) => setCFreq(e.target.value as typeof cFreq)} className="cl-input w-full px-3 py-2 text-sm">
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Next due date</label>
              <input type="date" value={cDueDate} onChange={(e) => setCDueDate(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setCommitmentModal(false)} className="cl-btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={busy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">Save commitment</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deletingEvent}
        onClose={() => setDeletingEvent(null)}
        onConfirm={async () => {
          if (!deletingEvent) return;
          await authFetch(`/api/calendar-events/${deletingEvent.id}`, { method: 'DELETE' });
          setDeletingEvent(null);
          await onRefresh();
          onNotify('Event removed.');
        }}
        title="Delete calendar event?"
        message={`Remove "${deletingEvent?.title}" from your calendar?`}
      />

      <ConfirmDialog
        open={!!deletingCommitment}
        onClose={() => setDeletingCommitment(null)}
        onConfirm={async () => {
          if (!deletingCommitment) return;
          await authFetch(`/api/commitments/${deletingCommitment.id}`, { method: 'DELETE' });
          setDeletingCommitment(null);
          await onRefresh();
          onNotify('Recurring commitment removed.');
        }}
        title="Delete commitment?"
        message={`Remove "${deletingCommitment?.title}" from your recurring commitments?`}
      />
    </div>
  );
}
