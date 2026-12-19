import { useEffect, useState } from 'react';
import { Megaphone, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';

interface AdminOverviewData {
  stats: {
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    newRegistrations7d: number;
    aiCalls30d: number;
    aiSuccess30d: number;
    aiErrors30d: number;
  };
  users: Array<{
    id: number;
    email: string;
    fullName: string;
    role: string;
    status: string;
    country: string;
    preferredCurrency: string;
    createdAt: string;
  }>;
  currencies: Array<{ code: string; name: string; isEnabled: boolean }>;
  globalExpenseCategories: Array<{ id: number; name: string }>;
  aiConfig: {
    enabled: boolean;
    model: 'gemini-helium' | 'gemini-3.5-flash-lite';
    dailyMessageLimitPerUser: number;
    requireConfirmationForWrites: boolean;
  };
  aiUsage: Array<{ id: number; model: string; feature: string; status: string; latencyMs: number; createdAt: string }>;
  auditLogs: Array<{ id: number; actorEmail: string; action: string; targetType: string; details: string; createdAt: string }>;
  announcements: Array<{ id: number; title: string; message: string; severity: string; createdAt: string }>;
}

export function AdminView({ onNotify }: { onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [newCat, setNewCat] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [annSev, setAnnSev] = useState<'info' | 'warning'>('info');

  const load = async () => {
    try {
      const res = await authFetch('/api/admin/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Access denied.');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (error) {
    return (
      <div role="alert" className="cl-glass rounded-2xl p-6 text-sm text-[#F07183]">
        {error}
      </div>
    );
  }
  if (!data) {
    return <div className="text-sm text-[#B9B1C9]">Loading platform administration…</div>;
  }

  const filteredUsers = data.users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (q && !`${u.email} ${u.fullName}`.toLowerCase().includes(q)) return false;
    if (statusFilter !== 'all' && u.status !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">Admin Console</h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Platform accounts, currencies, categories, AI limits, and audit logs. Private user financial records and AI chats are never exposed here.
          </p>
        </div>
        <ShieldCheck className="w-6 h-6 text-[#F9D8A1] shrink-0" />
      </div>

      {/* Platform Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="cl-glass rounded-2xl p-5">
          <p className="text-xs text-[#B9B1C9]">Registered users</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-[#F5F1FC]">{data.stats.totalUsers}</p>
          <p className="mt-1 text-xs text-[#B9B1C9]">{data.stats.newRegistrations7d} new (7d)</p>
        </div>
        <div className="cl-glass rounded-2xl p-5">
          <p className="text-xs text-[#B9B1C9]">Active accounts</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-[#42C99A]">{data.stats.activeUsers}</p>
          <p className="mt-1 text-xs text-[#B9B1C9]">{data.stats.inactiveUsers} suspended/inactive</p>
        </div>
        <div className="cl-glass rounded-2xl p-5">
          <p className="text-xs text-[#B9B1C9]">AI calls (30d)</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-[#F5F1FC]">{data.stats.aiCalls30d}</p>
          <p className="mt-1 text-xs text-[#B9B1C9]">{data.stats.aiSuccess30d} successful</p>
        </div>
        <div className="cl-glass rounded-2xl p-5">
          <p className="text-xs text-[#B9B1C9]">AI errors (30d)</p>
          <p className={`mt-1.5 font-mono-num text-2xl font-semibold ${data.stats.aiErrors30d > 0 ? 'text-[#F2B95D]' : 'text-[#42C99A]'}`}>
            {data.stats.aiErrors30d}
          </p>
          <p className="mt-1 text-xs text-[#B9B1C9]">No prompt content logged</p>
        </div>
      </div>

      {/* User Management */}
      <section className="cl-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#F5F1FC]">Users & access</h2>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#B9B1C9] absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search email or name" className="cl-input pl-8 pr-3 py-1.5 text-xs" />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="cl-input px-3 py-1.5 text-xs">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[#B9B1C9] border-b border-[#342A4D]">
                <th className="py-2.5 pr-4 font-medium">User</th>
                <th className="py-2.5 px-3 font-medium">Role</th>
                <th className="py-2.5 px-3 font-medium">Currency</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 pl-3 font-medium text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#342A4D]/60">
              {filteredUsers.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-4">
                    <p className="text-[#F5F1FC] font-medium">{u.fullName || 'Crew Member'}</p>
                    <p className="text-[#B9B1C9]">{u.email}</p>
                  </td>
                  <td className="py-2.5 px-3 capitalize text-[#F9D8A1]">{u.role}</td>
                  <td className="py-2.5 px-3 font-mono-num text-[#B9B1C9]">{u.preferredCurrency}</td>
                  <td className="py-2.5 px-3 capitalize">
                    <span className={u.status === 'active' ? 'text-[#42C99A]' : 'text-[#F07183]'}>{u.status}</span>
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-2">
                    <select
                      aria-label={`Set status for ${u.email}`}
                      value={u.status}
                      onChange={async (e) => {
                        const res = await authFetch(`/api/admin/users/${u.id}/status`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: e.target.value }),
                        });
                        if (res.ok) {
                          onNotify('User status updated.');
                          load();
                        } else {
                          const d = await res.json();
                          onNotify(d.error || 'Failed.', 'error');
                        }
                      }}
                      className="cl-input px-2 py-1 text-xs"
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                      <option value="deactivated">Deactivated</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* AI Settings + Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="cl-glass rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#F5F1FC]">AI configuration & limits</h2>
          <div className="space-y-3 text-sm">
            <label className="inline-flex items-center gap-2 text-[#F5F1FC] cursor-pointer">
              <input
                type="checkbox"
                checked={data.aiConfig.enabled}
                onChange={async (e) => {
                  await authFetch('/api/admin/settings/ai', {
                    method: 'PATCH',
                    body: JSON.stringify({ ...data.aiConfig, enabled: e.target.checked }),
                  });
                  onNotify('AI setting updated.');
                  load();
                }}
                className="accent-[#9A60EC]"
              />
              Enable CrewLife AI assistant
            </label>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Active model</label>
              <select
                value={data.aiConfig.model}
                onChange={async (e) => {
                  await authFetch('/api/admin/settings/ai', {
                    method: 'PATCH',
                    body: JSON.stringify({ ...data.aiConfig, model: e.target.value }),
                  });
                  onNotify('AI model updated.');
                  load();
                }}
                className="cl-input w-full px-3 py-2 text-sm"
              >
                <option value="gemini-helium">gemini-helium</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#B9B1C9] mb-1">Daily message limit per user</label>
              <input
                type="number"
                min="5"
                max="1000"
                value={data.aiConfig.dailyMessageLimitPerUser}
                onChange={(e) =>
                  setData({
                    ...data,
                    aiConfig: { ...data.aiConfig, dailyMessageLimitPerUser: Number(e.target.value) },
                  })
                }
                onBlur={async () => {
                  await authFetch('/api/admin/settings/ai', {
                    method: 'PATCH',
                    body: JSON.stringify(data.aiConfig),
                  });
                  onNotify('Daily AI limit saved.');
                }}
                className="cl-input w-full px-3 py-2 text-sm font-mono-num"
              />
            </div>
          </div>
        </section>

        <section className="cl-glass rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#F9D8A1]" />
            <h2 className="text-base font-semibold text-[#F5F1FC]">Platform announcements</h2>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/admin/announcements', {
                method: 'POST',
                body: JSON.stringify({ title: annTitle, message: annMsg, severity: annSev }),
              });
              if (res.ok) {
                setAnnTitle('');
                setAnnMsg('');
                onNotify('Announcement published.');
                load();
              }
            }}
            className="space-y-2.5"
          >
            <input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Title" className="cl-input w-full px-3 py-2 text-xs" required />
            <input value={annMsg} onChange={(e) => setAnnMsg(e.target.value)} placeholder="Message shown to all users" className="cl-input w-full px-3 py-2 text-xs" required />
            <div className="flex items-center justify-between">
              <select value={annSev} onChange={(e) => setAnnSev(e.target.value as 'info' | 'warning')} className="cl-input px-2.5 py-1.5 text-xs">
                <option value="info">Info</option>
                <option value="warning">Warning</option>
              </select>
              <button type="submit" className="cl-btn-primary px-3.5 py-1.5 text-xs cursor-pointer">Publish</button>
            </div>
          </form>
          <div className="space-y-1.5 pt-2">
            {data.announcements.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded bg-[#211A35] text-xs">
                <span className="truncate text-[#F5F1FC]">{a.title}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                    load();
                  }}
                  aria-label={`Delete ${a.title}`}
                  className="text-[#B9B1C9] hover:text-[#F07183] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Global Categories & Supported Currencies */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="cl-glass rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#F5F1FC]">Default expense categories</h2>
          <div className="flex gap-2">
            <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="New default category" className="cl-input flex-1 px-3 py-2 text-xs" />
            <button
              type="button"
              onClick={async () => {
                if (!newCat.trim()) return;
                await authFetch('/api/admin/categories/expense', {
                  method: 'POST',
                  body: JSON.stringify({ name: newCat.trim() }),
                });
                setNewCat('');
                load();
              }}
              className="cl-btn-secondary px-3 py-2 text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-[#B9B1C9]">
            {data.globalExpenseCategories.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1.5 bg-[#211A35] px-2.5 py-1 rounded-lg text-[#F5F1FC]">
                {c.name}
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch(`/api/admin/categories/expense/${c.id}`, { method: 'DELETE' });
                    load();
                  }}
                  aria-label={`Remove ${c.name}`}
                  className="text-[#B9B1C9] hover:text-[#F07183] cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </section>

        <section className="cl-glass rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#F5F1FC]">Supported currencies</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto text-xs">
            {data.currencies.map((c) => (
              <label key={c.code} className="inline-flex items-center gap-2 text-[#F5F1FC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={c.isEnabled}
                  onChange={async (e) => {
                    await authFetch(`/api/admin/currencies/${c.code}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ isEnabled: e.target.checked }),
                    });
                    load();
                  }}
                  className="accent-[#9A60EC]"
                />
                <span>{c.code}</span>
              </label>
            ))}
          </div>
        </section>
      </div>

      {/* Security Audit Logs */}
      <section className="cl-glass rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-semibold text-[#F5F1FC]">Security & audit log</h2>
        <div className="max-h-72 overflow-y-auto divide-y divide-[#342A4D]/60 text-xs">
          {data.auditLogs.map((log) => (
            <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <span className="font-mono-num text-[#F9D8A1]">{log.action}</span>
                <span className="mx-2 text-[#6E5F92]">·</span>
                <span className="text-[#F5F1FC]">{log.details}</span>
              </div>
              <span className="text-[#B9B1C9] shrink-0">{log.actorEmail} · {log.createdAt.slice(0, 16).replace('T', ' ')}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
