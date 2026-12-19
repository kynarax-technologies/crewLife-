import { useState } from 'react';
import { Camera, Download, Moon, Plus, Sun, Trash2 } from 'lucide-react';
import type { WorkspacePayload } from '../../types/crewlife';
import { authFetch, logOut } from '../../lib/firebase';
import { useTheme } from '../../lib/theme';
import { ConfirmDialog } from '../ui/Modal';
import { UserAvatar } from '../ui/UserAvatar';

interface SettingsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onOpenAvatarModal?: () => void;
}

export function SettingsView({
  workspace,
  onRefresh,
  onNotify,
  onOpenAvatarModal,
}: SettingsViewProps) {
  const { user } = workspace;
  const { theme, setTheme } = useTheme();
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
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-cl-text">Settings</h1>
        <p className="mt-1 text-sm text-cl-muted">
          Manage your appearance, profile, preferred home currency, custom categories, exchange rates, and privacy controls.
        </p>
      </div>

      {/* Appearance Theme Selector */}
      <section className="cl-glass rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-cl-text">Appearance</h2>
          <p className="text-xs text-cl-muted mt-0.5">
            Switch seamlessly between CrewLife Midnight Purple dark mode and Pearl Lavender light mode. Your choice is saved on this device.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Theme preference">
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'dark'}
            onClick={() => {
              setTheme('dark');
              onNotify('Switched to dark mode.');
            }}
            className={`flex items-center gap-3.5 p-4 rounded-xl border text-left cursor-pointer ${
              theme === 'dark'
                ? 'bg-cl-plum border-cl-purple/70 text-cl-text'
                : 'bg-cl-surface/60 border-cl-border text-cl-muted hover:border-cl-lavender'
            }`}
          >
            <span className="w-10 h-10 rounded-lg bg-[#0E0A1D] border border-[#342A4D] flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4 text-[#9A60EC]" />
            </span>
            <div>
              <p className="text-sm font-semibold text-cl-text">Dark mode</p>
              <p className="text-xs text-cl-muted">CrewLife Midnight Purple</p>
            </div>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'light'}
            onClick={() => {
              setTheme('light');
              onNotify('Switched to light mode.');
            }}
            className={`flex items-center gap-3.5 p-4 rounded-xl border text-left cursor-pointer ${
              theme === 'light'
                ? 'bg-cl-plum border-cl-purple/70 text-cl-text'
                : 'bg-cl-surface/60 border-cl-border text-cl-muted hover:border-cl-lavender'
            }`}
          >
            <span className="w-10 h-10 rounded-lg bg-[#F6F4FB] border border-[#DDD4ED] flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4 text-[#783AD6]" />
            </span>
            <div>
              <p className="text-sm font-semibold text-cl-text">Light mode</p>
              <p className="text-xs text-cl-muted">Airy Pearl Lavender</p>
            </div>
          </button>
        </div>
      </section>

      {/* Profile Form */}
      <form onSubmit={handleSaveProfile} className="cl-glass rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-cl-border/60">
          <div className="flex items-center gap-4">
            <UserAvatar
              avatarUrl={user.avatarUrl}
              fullName={user.fullName}
              email={user.email}
              size="lg"
              showOnlineDot
            />
            <div>
              <h2 className="text-base font-semibold text-cl-text">Profile & preferences</h2>
              <p className="text-xs text-cl-muted mt-0.5">
                Your photo syncs automatically from your sign-in account or you can upload a custom picture.
              </p>
            </div>
          </div>
          {onOpenAvatarModal && (
            <button
              type="button"
              onClick={onOpenAvatarModal}
              className="cl-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-cl-purple" />
              <span>Change photo</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-cl-muted mb-1">Full name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs text-cl-muted mb-1">Email</label>
            <input value={user.email} disabled className="cl-input w-full px-3 py-2 text-sm opacity-60" />
          </div>
          <div>
            <label className="block text-xs text-cl-muted mb-1">Country of residence</label>
            <input value={country} onChange={(e) => setCountry(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs text-cl-muted mb-1">Preferred home currency</label>
            <select value={preferredCurrency} onChange={(e) => setPreferredCurrency(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
              {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-cl-muted mb-1">Timezone</label>
            <input value={timezone} onChange={(e) => setTimezone(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs text-cl-muted mb-1">Aviation profession (optional)</label>
            <input value={aviationProfession} onChange={(e) => setAviationProfession(e.target.value)} placeholder="Cabin crew, First officer…" className="cl-input w-full px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-cl-muted mb-1">Airline / employer (optional)</label>
            <input value={airline} onChange={(e) => setAirline(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" />
          </div>
        </div>

        <div className="pt-4 border-t border-cl-border/60 space-y-2.5">
          <h3 className="text-sm font-medium text-cl-text">Notification preferences</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-cl-muted">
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
                  className="accent-cl-purple"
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
          <h2 className="text-sm font-semibold text-cl-text">Custom expense categories</h2>
          <div className="flex gap-2">
            <input value={newExpCat} onChange={(e) => setNewExpCat(e.target.value)} placeholder="e.g. Crew uniforms" className="cl-input flex-1 px-3 py-2 text-sm" />
            <button type="button" onClick={() => addCategory('expense', newExpCat)} className="cl-btn-secondary px-3 py-2 text-sm cursor-pointer">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
            {workspace.expenseCategories.filter((c) => !c.isSystem).map((c) => (
              <div key={c.id} className="flex items-center justify-between py-1 px-2 rounded bg-cl-elevated">
                <span className="text-cl-text">{c.name}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch(`/api/categories/expense/${c.id}`, { method: 'DELETE' });
                    await onRefresh();
                  }}
                  aria-label={`Delete ${c.name}`}
                  className="text-cl-muted hover:text-cl-error cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="cl-glass rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-cl-text">Custom income categories</h2>
          <div className="flex gap-2">
            <input value={newIncCat} onChange={(e) => setNewIncCat(e.target.value)} placeholder="e.g. Training pay" className="cl-input flex-1 px-3 py-2 text-sm" />
            <button type="button" onClick={() => addCategory('income', newIncCat)} className="cl-btn-secondary px-3 py-2 text-sm cursor-pointer">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
            {workspace.incomeCategories.filter((c) => !c.isSystem).map((c) => (
              <div key={c.id} className="flex items-center justify-between py-1 px-2 rounded bg-cl-elevated">
                <span className="text-cl-text">{c.name}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch(`/api/categories/income/${c.id}`, { method: 'DELETE' });
                    await onRefresh();
                  }}
                  aria-label={`Delete ${c.name}`}
                  className="text-cl-muted hover:text-cl-error cursor-pointer"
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
          <h2 className="text-base font-semibold text-cl-text">Manual exchange rate override</h2>
          <p className="text-xs text-cl-muted">Past transactions keep their original rate; new entries will use your saved rate.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs text-cl-muted mb-1">From</label>
            <select value={rateBase} onChange={(e) => setRateBase(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
              {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-cl-muted mb-1">To</label>
            <select value={rateTarget} onChange={(e) => setRateTarget(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
              {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-cl-muted mb-1">Rate</label>
            <input type="number" step="0.0001" value={rateVal} onChange={(e) => setRateVal(e.target.value)} placeholder="3.95" className="cl-input w-full px-3 py-2 text-sm font-mono-num" required />
          </div>
          <button type="submit" className="cl-btn-secondary px-4 py-2 text-sm cursor-pointer">Save rate</button>
        </div>
      </form>

      {/* Privacy & Account Actions */}
      <div className="cl-glass rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-cl-text">Privacy & data controls</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleExportJson} className="cl-btn-secondary px-4 py-2 text-sm inline-flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" />
            Export all personal data (JSON)
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="px-4 py-2 text-sm font-medium rounded-[0.625rem] border border-cl-error/50 text-cl-error hover:bg-cl-error/15 cursor-pointer"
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
