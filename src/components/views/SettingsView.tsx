import { useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import type { WorkspacePayload } from '../../types/crewlife';
import { authFetch, logOut } from '../../lib/firebase';
import { ConfirmDialog } from '../ui/Modal';

interface SettingsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function SettingsView({ workspace, onRefresh, onNotify }: SettingsViewProps) {
  const { user } = workspace;
  const [fullName, setFullName] = useState(user.fullName);
  const [country, setCountry] = useState(user.country);
  const [preferredCurrency, setPreferredCurrency] = useState(user.preferredCurrency);
  const [timezone, setTimezone] = useState(user.timezone);
  const [aviationProfession, setAviationProfession] = useState(user.aviationProfession);
  const [airline, setAirline] = useState(user.airline);
  const [prefs, setPrefs] = useState(user.notificationPrefs);
  const [busy, setBusy] = useState(false);

  const [newExpCat, setNewExpCat] = useState('');
  const [newIncCat, setNewIncCat] = useState('');

  const [rateBase, setRateBase] = useState('EUR');
  const [rateTarget, setRateTarget] = useState(user.preferredCurrency);
  const [rateVal, setRateVal] = useState('');

  const [deleteOpen, setDeleteOpen] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          country: country.trim(),
          preferredCurrency,
          timezone: timezone.trim(),
          aviationProfession: aviationProfession.trim(),
          airline: airline.trim(),
          notificationPrefs: prefs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update profile.');
      await onRefresh();
      onNotify('Profile and preferences saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const addCategory = async (kind: 'expense' | 'income', name: string) => {
    if (!name.trim()) return;
    try {
      const res = await authFetch(`/api/categories/${kind}`, {
        method: 'POST',
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!res.ok) throw new Error('Could not add category.');
      if (kind === 'expense') setNewExpCat('');
      else setNewIncCat('');
      await onRefresh();
      onNotify(`Custom ${kind} category added.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error adding category.', 'error');
    }
  };

  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rateVal.trim()) return;
    try {
      const res = await authFetch('/api/exchange-rates', {
        method: 'POST',
        body: JSON.stringify({
          baseCurrency: rateBase,
          targetCurrency: rateTarget,
          rate: rateVal.trim(),
          source: 'User manual rate',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save rate.');
      setRateVal('');
      await onRefresh();
      onNotify('Manual exchange rate saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rate save failed.', 'error');
    }
  };

  const handleExportJson = async () => {
    try {
      const res = await authFetch('/api/me/export');
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'crewlife-personal-data.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">Settings</h1>
        <p className="mt-1 text-sm text-[#B9B1C9]">
          Manage your profile, preferred home currency, custom categories, exchange rates, and privacy controls.
        </p>
      </div>

      {/* Profile Form */}
      <form onSubmit={handleSaveProfile} className="cl-glass rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#F5F1FC]">Profile & preferences</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Full name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Email</label>
            <input value={user.email} disabled className="cl-input w-full px-3 py-2 text-sm opacity-60" />
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Country of residence</label>
            <input value={country} onChange={(e) => setCountry(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Preferred home currency</label>
            <select value={preferredCurrency} onChange={(e) => setPreferredCurrency(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
              {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Timezone</label>
            <input value={timezone} onChange={(e) => setTimezone(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Aviation profession (optional)</label>
            <input value={aviationProfession} onChange={(e) => setAviationProfession(e.target.value)} placeholder="Cabin crew, First officer…" className="cl-input w-full px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-[#B9B1C9] mb-1">Airline / employer (optional)</label>
            <input value={airline} onChange={(e) => setAirline(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" />
          </div>
        </div>

        <div className="pt-4 border-t border-[#342A4D]/60 space-y-2.5">
          <h3 className="text-sm font-medium text-[#F5F1FC]">Notification preferences</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[#B9B1C9]">
            {[
              ['billReminders', 'Upcoming bill reminders'],
              ['budgetThresholds', 'Budget threshold alerts'],
              ['savingsReminders', 'Savings reminders'],
              ['tripReminders', 'Upcoming trip reminders'],
              ['personalEvents', 'Personal events'],
              ['announcements', 'Platform announcements'],
            ].map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs[key as keyof typeof prefs]}
                  onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                  className="accent-[#9A60EC]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={busy} className="cl-btn-primary px-5 py-2 text-sm cursor-pointer">
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>

      {/* Custom Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="cl-glass rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#F5F1FC]">Custom expense categories</h2>
          <div className="flex gap-2">
            <input value={newExpCat} onChange={(e) => setNewExpCat(e.target.value)} placeholder="e.g. Crew uniforms" className="cl-input flex-1 px-3 py-2 text-sm" />
            <button type="button" onClick={() => addCategory('expense', newExpCat)} className="cl-btn-secondary px-3 py-2 text-sm cursor-pointer">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
            {workspace.expenseCategories.filter((c) => !c.isSystem).map((c) => (
              <div key={c.id} className="flex items-center justify-between py-1 px-2 rounded bg-[#211A35]">
                <span className="text-[#F5F1FC]">{c.name}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch(`/api/categories/expense/${c.id}`, { method: 'DELETE' });
                    await onRefresh();
                  }}
                  aria-label={`Delete ${c.name}`}
                  className="text-[#B9B1C9] hover:text-[#F07183] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="cl-glass rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#F5F1FC]">Custom income categories</h2>
          <div className="flex gap-2">
            <input value={newIncCat} onChange={(e) => setNewIncCat(e.target.value)} placeholder="e.g. Training pay" className="cl-input flex-1 px-3 py-2 text-sm" />
            <button type="button" onClick={() => addCategory('income', newIncCat)} className="cl-btn-secondary px-3 py-2 text-sm cursor-pointer">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
            {workspace.incomeCategories.filter((c) => !c.isSystem).map((c) => (
              <div key={c.id} className="flex items-center justify-between py-1 px-2 rounded bg-[#211A35]">
                <span className="text-[#F5F1FC]">{c.name}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch(`/api/categories/income/${c.id}`, { method: 'DELETE' });
                    await onRefresh();
                  }}
                  aria-label={`Delete ${c.name}`}
                  className="text-[#B9B1C9] hover:text-[#F07183] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Manual Exchange Rates */}
      <form onSubmit={handleSaveRate} className="cl-glass rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#F5F1FC]">Manual exchange rate override</h2>
          <p className="text-xs text-[#B9B1C9]">Past transactions keep their original rate; new entries will use your saved rate.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">From</label>
            <select value={rateBase} onChange={(e) => setRateBase(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
              {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">To</label>
            <select value={rateTarget} onChange={(e) => setRateTarget(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
              {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#B9B1C9] mb-1">Rate</label>
            <input type="number" step="0.0001" value={rateVal} onChange={(e) => setRateVal(e.target.value)} placeholder="3.95" className="cl-input w-full px-3 py-2 text-sm font-mono-num" required />
          </div>
          <button type="submit" className="cl-btn-secondary px-4 py-2 text-sm cursor-pointer">Save rate</button>
        </div>
      </form>

      {/* Privacy & Account Actions */}
      <div className="cl-glass rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#F5F1FC]">Privacy & data controls</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleExportJson} className="cl-btn-secondary px-4 py-2 text-sm inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" />
            Export all personal data (JSON)
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="px-4 py-2 text-sm font-medium rounded-[0.625rem] border border-[#F07183]/50 text-[#F07183] hover:bg-[#F07183]/15 cursor-pointer"
          >
            Delete account
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        confirmLabel="Permanently delete account"
        title="Delete your CrewLife account?"
        message="This permanently removes your profile, expenses, income, budgets, goals, trips, calendar entries, and private AI conversations."
        onConfirm={async () => {
          const res = await authFetch('/api/me', { method: 'DELETE' });
          if (res.ok) {
            await logOut();
          } else {
            onNotify('Unable to delete account.', 'error');
          }
        }}
      />
    </div>
  );
}
