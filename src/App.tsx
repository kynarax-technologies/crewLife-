import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  Camera,
  ChevronDown,
  FileBarChart2,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  MessageSquareText,
  PiggyBank,
  Plane,
  PieChart,
  Search,
  Settings,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { auth, authFetch, isFirebaseUserVerified, logOut } from './lib/firebase';
import { ApiError, readApiJson, sanitizeUserErrorMessage } from './lib/http';
import type { NavSection, WorkspacePayload } from './types/crewlife';
import { CrewLifeMark } from './components/ui/CrewLifeMark';
import { CurrencyRateBar } from './components/ui/CurrencyRateBar';
import { ThemeToggle } from './components/ui/ThemeToggle';
import { WorkspaceSkeleton } from './components/ui/FeedbackStates';
import { Modal } from './components/ui/Modal';
import { UserAvatar } from './components/ui/UserAvatar';
import { AvatarUploadModal } from './components/ui/AvatarUploadModal';
import { AuthGate } from './components/AuthGate';
import { OverviewView } from './components/views/OverviewView';
import { ExpensesView } from './components/views/ExpensesView';
import { IncomeView } from './components/views/IncomeView';
import { BudgetsView } from './components/views/BudgetsView';
import { SavingsView } from './components/views/SavingsView';
import { TripsView } from './components/views/TripsView';
import { CalendarView } from './components/views/CalendarView';
import { InsightsView } from './components/views/InsightsView';
import { AssistantView } from './components/views/AssistantView';
import { ReportsView } from './components/views/ReportsView';
import { SettingsView } from './components/views/SettingsView';
import { AdminView } from './components/views/AdminView';
import { formatMoneyDisplay, getCurrencyDecimals } from './lib/money';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'expenses', label: 'Expenses', icon: Wallet },
  { id: 'income', label: 'Income', icon: ArrowUpRight },
  { id: 'budgets', label: 'Budgets', icon: PieChart },
  { id: 'savings', label: 'Savings Goals', icon: PiggyBank },
  { id: 'trips', label: 'Trips & Travel', icon: Plane },
  { id: 'calendar', label: 'Calendar & Commitments', icon: CalendarDays },
  { id: 'insights', label: 'Financial Insights', icon: Lightbulb },
  { id: 'ai', label: 'AI Assistant', icon: MessageSquareText },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [loadingWs, setLoadingWs] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [section, setSection] = useState<NavSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // Quick modals from dashboard
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const [quickIncomeOpen, setQuickIncomeOpen] = useState(false);
  const [qeTitle, setQeTitle] = useState('');
  const [qeAmount, setQeAmount] = useState('');
  const [qeCurrency, setQeCurrency] = useState('QAR');
  const [qeCategory, setQeCategory] = useState('Food and Dining');
  const [qeDate, setQeDate] = useState('');
  const [qiTitle, setQiTitle] = useState('');
  const [qiAmount, setQiAmount] = useState('');
  const [qiCurrency, setQiCurrency] = useState('QAR');
  const [qiCategory, setQiCategory] = useState('Basic salary');
  const [qiStatus, setQiStatus] = useState<'received' | 'expected'>('received');
  const [qiDate, setQiDate] = useState('');
  const [modalBusy, setModalBusy] = useState(false);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3400);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    setLoadingWs(true);
    try {
      const res = await authFetch('/api/bootstrap');
      const data = await readApiJson<WorkspacePayload>(res, 'Unable to load your workspace.');
      setWorkspace(data);
      setQeCurrency(data.user.preferredCurrency);
      setQiCurrency(data.user.preferredCurrency);
      setQeDate(data.todayIso);
      setQiDate(data.todayIso);
      setAuthError(null);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VERIFICATION_REQUIRED') {
        setIsVerified(false);
        setWorkspace(null);
        setAuthError(null);
        return;
      }
      const rawMsg = err instanceof Error ? err.message : 'Unable to load your workspace.';
      const msg = sanitizeUserErrorMessage(rawMsg, 'Unable to load your workspace.');
      setAuthError(msg);
      if (msg.includes('Invalid or expired') || msg.includes('suspended')) {
        setWorkspace(null);
      }
    } finally {
      setLoadingWs(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setIsVerified(isFirebaseUserVerified(user));
      setAuthReady(true);
      if (!user) {
        setWorkspace(null);
        setAuthError(null);
        setSection('overview');
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (fbUser && isVerified) {
      refreshWorkspace();
    }
  }, [fbUser, isVerified, refreshWorkspace]);

  const handleVerified = useCallback(async () => {
    const current = auth.currentUser;
    setFbUser(current);
    setIsVerified(true);
    setAuthError(null);
    await refreshWorkspace();
  }, [refreshWorkspace]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (!authReady) {
    return <WorkspaceSkeleton />;
  }

  if (fbUser && !isVerified) {
    return (
      <AuthGate
        unverifiedUser={fbUser}
        onVerified={handleVerified}
        errorMessage={authError}
      />
    );
  }

  if (!fbUser || (!workspace && !loadingWs)) {
    return (
      <AuthGate
        errorMessage={authError}
        onRetry={fbUser && isVerified && authError ? refreshWorkspace : undefined}
        onAuthSuccess={refreshWorkspace}
      />
    );
  }

  if (!workspace) {
    return <WorkspaceSkeleton />;
  }

  const unreadCount = workspace.notifications.filter((n) => !n.isRead).length;
  const navItems =
    workspace.user.role === 'admin'
      ? [...NAV_ITEMS, { id: 'admin' as NavSection, label: 'Admin Console', icon: ShieldCheck }]
      : NAV_ITEMS;

  const q = searchQuery.trim().toLowerCase();
  const matchedExpenses = q
    ? workspace.expenses
        .filter((e) => `${e.title} ${e.categoryName} ${e.merchant}`.toLowerCase().includes(q))
        .slice(0, 5)
    : [];
  const matchedTrips = q
    ? workspace.trips
        .filter((t) => `${t.name} ${t.destination}`.toLowerCase().includes(q))
        .slice(0, 4)
    : [];

  return (
    <div className="min-h-screen flex bg-cl-midnight text-cl-text">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 cl-glass border-r border-cl-border flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-5 flex items-center justify-between border-b border-cl-border/70">
          <button
            type="button"
            onClick={() => {
              setSection('overview');
              setSidebarOpen(false);
            }}
            className="flex items-center gap-2.5 cursor-pointer text-left"
          >
            <CrewLifeMark size={30} />
            <div>
              <span className="block font-display text-lg font-bold text-cl-text leading-none">
                Crew<span className="text-cl-purple">Life</span>
              </span>
              <span className="block text-[10px] text-cl-muted mt-0.5 tracking-wide">
                Plan. Spend. Save. Travel.
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-lg text-cl-muted hover:text-cl-text"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            const showDividerBefore = item.id === 'settings';
            return (
              <div key={item.id}>
                {showDividerBefore && (
                  <div className="my-3 mx-2 border-t border-cl-border/60" aria-hidden="true" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setSidebarOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer transition-all ${
                    active
                      ? 'text-white shadow-[0_10px_24px_-10px_rgba(124,58,237,0.75)]'
                      : 'text-cl-muted hover:text-cl-text hover:bg-cl-elevated/75'
                  }`}
                  style={
                    active
                      ? { background: 'linear-gradient(90deg, #6D28D9 0%, #9A60EC 100%)' }
                      : undefined
                  }
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              </div>
            );
          })}
        </nav>

        <div className="px-3 pb-4 pt-2 relative">
          {profileMenuOpen && (
            <div
              role="menu"
              aria-label="Account actions"
              className="absolute left-3 right-3 bottom-[84px] cl-glass-elevated rounded-2xl p-1.5 shadow-2xl z-50 border border-cl-border"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setAvatarModalOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-cl-text hover:bg-cl-elevated cursor-pointer text-left"
              >
                <Camera className="w-3.5 h-3.5 text-cl-purple shrink-0" />
                <span>Change profile photo</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setSection('settings');
                  setSidebarOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-cl-text hover:bg-cl-elevated cursor-pointer text-left"
              >
                <Settings className="w-3.5 h-3.5 text-cl-muted shrink-0" />
                <span>Profile &amp; settings</span>
              </button>
              <div className="my-1 border-t border-cl-border/60" aria-hidden="true" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  logOut();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-cl-error hover:bg-cl-error/12 cursor-pointer text-left"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Sign out</span>
              </button>
            </div>
          )}

          {/* Profile Card matching reference UI with circular photo, emerald active dot & dropdown chevron */}
          <button
            type="button"
            onClick={() => setProfileMenuOpen((o) => !o)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            className="w-full rounded-2xl p-3 border border-cl-border/80 bg-cl-elevated/55 hover:border-cl-purple/50 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <UserAvatar
              avatarUrl={workspace.user.avatarUrl || fbUser.photoURL}
              fullName={workspace.user.fullName}
              email={workspace.user.email}
              size="md"
              showOnlineDot
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-cl-text truncate">
                {workspace.user.fullName || 'Crew Member'}
              </p>
              <p className="text-[11px] text-cl-muted truncate capitalize">
                {workspace.user.aviationProfession || workspace.user.role}
              </p>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-cl-muted shrink-0 transition-transform ${
                profileMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 cl-glass border-b border-cl-border/80 px-3 sm:px-6 py-3 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg text-cl-muted hover:text-cl-text hover:bg-cl-elevated shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-cl-midnight/65 border border-cl-border text-xs text-cl-muted hover:border-cl-lavender min-w-[175px] lg:min-w-[210px] cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search records…</span>
            </button>
            <CurrencyRateBar
              workspace={workspace}
              onRefreshWorkspace={refreshWorkspace}
              onOpenSettings={() => setSection('settings')}
              onNotify={notify}
            />
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSection('ai')}
              aria-label="CrewLife AI"
              className="cl-btn-secondary px-2.5 sm:px-3 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquareText className="w-3.5 h-3.5 text-cl-purple" />
              <span className="hidden sm:inline">CrewLife AI</span>
            </button>

            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-xl text-cl-muted hover:text-cl-text hover:bg-cl-elevated cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-cl-gold" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 cl-glass-elevated rounded-2xl p-4 shadow-2xl z-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-cl-text">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch('/api/notifications/read-all', { method: 'POST' });
                          await refreshWorkspace();
                        }}
                        className="text-xs text-cl-purple hover:text-cl-text cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {workspace.notifications.length === 0 ? (
                    <p className="text-xs text-cl-muted py-4 text-center">You are all caught up.</p>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-cl-border/60">
                      {workspace.notifications.slice(0, 12).map((n) => (
                        <div key={n.id} className="py-2.5 text-xs">
                          <p className={n.isRead ? 'text-cl-muted font-medium' : 'text-cl-text font-semibold'}>
                            {n.title}
                          </p>
                          <p className="mt-0.5 text-cl-muted">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <ThemeToggle compact />

            <button
              type="button"
              onClick={() => setSection('settings')}
              aria-label="Profile and settings"
              className="p-2 rounded-xl text-cl-muted hover:text-cl-text hover:bg-cl-elevated cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {!isOnline && (
          <div className="bg-cl-warning/15 border-b border-cl-warning/40 px-6 py-2 text-xs text-cl-gold">
            You appear to be offline. Changes will resume once your connection returns.
          </div>
        )}

        {/* Active View Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {section === 'overview' && (
            <OverviewView
              workspace={workspace}
              onNavigate={setSection}
              onOpenQuickExpense={() => setQuickExpenseOpen(true)}
              onOpenQuickIncome={() => setQuickIncomeOpen(true)}
            />
          )}
          {section === 'expenses' && (
            <ExpensesView
              workspace={workspace}
              onRefresh={refreshWorkspace}
              onNotify={notify}
              onNavigate={setSection}
            />
          )}
          {section === 'income' && (
            <IncomeView workspace={workspace} onRefresh={refreshWorkspace} onNotify={notify} />
          )}
          {section === 'budgets' && (
            <BudgetsView workspace={workspace} onRefresh={refreshWorkspace} onNotify={notify} />
          )}
          {section === 'savings' && (
            <SavingsView workspace={workspace} onRefresh={refreshWorkspace} onNotify={notify} />
          )}
          {section === 'trips' && (
            <TripsView workspace={workspace} onRefresh={refreshWorkspace} onNotify={notify} />
          )}
          {section === 'calendar' && (
            <CalendarView workspace={workspace} onRefresh={refreshWorkspace} onNotify={notify} />
          )}
          {section === 'insights' && <InsightsView workspace={workspace} onNavigate={setSection} />}
          {section === 'ai' && (
            <AssistantView
              workspace={workspace}
              onRefreshWorkspace={refreshWorkspace}
              onNotify={notify}
            />
          )}
          {section === 'reports' && <ReportsView workspace={workspace} />}
          {section === 'settings' && (
            <SettingsView
              workspace={workspace}
              onRefresh={refreshWorkspace}
              onNotify={notify}
              onOpenAvatarModal={() => setAvatarModalOpen(true)}
            />
          )}
          {section === 'admin' && workspace.user.role === 'admin' && (
            <AdminView onNotify={notify} />
          )}
        </main>
      </div>

      {/* Global Search Modal */}
      <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title="Search CrewLife" maxWidth="max-w-lg">
        <input
          autoFocus
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search expenses, merchants, or trips…"
          className="cl-input w-full px-3.5 py-2.5 text-sm"
        />
        <div className="mt-4 space-y-3 text-xs">
          {!q && <p className="text-cl-muted">Start typing to jump straight to matching records.</p>}
          {q && matchedExpenses.length === 0 && matchedTrips.length === 0 && (
            <p className="text-cl-muted">No matching expenses or trips found.</p>
          )}
          {matchedExpenses.length > 0 && (
            <div>
              <p className="text-cl-muted font-medium mb-1.5">Expenses</p>
              <div className="space-y-1">
                {matchedExpenses.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => {
                      setSection('expenses');
                      setSearchOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-cl-elevated hover:bg-cl-border text-left cursor-pointer"
                  >
                    <span className="text-cl-text truncate">{e.title} · {e.expenseDate}</span>
                    <span className="font-mono-num text-cl-gold shrink-0 ml-2">
                      {formatMoneyDisplay(e.amountHome, e.homeCurrency, getCurrencyDecimals(e.homeCurrency))}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {matchedTrips.length > 0 && (
            <div>
              <p className="text-cl-muted font-medium mb-1.5">Trips</p>
              <div className="space-y-1">
                {matchedTrips.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSection('trips');
                      setSearchOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-cl-elevated hover:bg-cl-border text-left cursor-pointer"
                  >
                    <span className="text-cl-text truncate">{t.name}</span>
                    <span className="text-cl-muted">{t.destination}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Quick Expense Modal */}
      <Modal open={quickExpenseOpen} onClose={() => setQuickExpenseOpen(false)} title="Quick add expense">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setModalBusy(true);
            try {
              const res = await authFetch('/api/expenses', {
                method: 'POST',
                body: JSON.stringify({
                  title: qeTitle.trim(),
                  amount: qeAmount.trim(),
                  currency: qeCurrency,
                  categoryName: qeCategory,
                  expenseDate: qeDate,
                }),
              });
              await readApiJson(res, 'Could not save expense.');
              setQeTitle('');
              setQeAmount('');
              setQuickExpenseOpen(false);
              await refreshWorkspace();
              notify('Expense saved.');
            } catch (err) {
              notify(err instanceof Error ? err.message : 'Save failed.', 'error');
            } finally {
              setModalBusy(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs text-cl-muted mb-1">Title</label>
            <input value={qeTitle} onChange={(e) => setQeTitle(e.target.value)} placeholder="Airport coffee" className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-cl-muted mb-1">Amount</label>
              <input type="number" step="0.01" min="0.01" value={qeAmount} onChange={(e) => setQeAmount(e.target.value)} className="cl-input w-full px-3 py-2 text-sm font-mono-num" required />
            </div>
            <div>
              <label className="block text-xs text-cl-muted mb-1">Currency</label>
              <select value={qeCurrency} onChange={(e) => setQeCurrency(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-cl-muted mb-1">Category</label>
              <select value={qeCategory} onChange={(e) => setQeCategory(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {workspace.expenseCategories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-cl-muted mb-1">Date</label>
              <input type="date" value={qeDate} onChange={(e) => setQeDate(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setQuickExpenseOpen(false)} className="cl-btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={modalBusy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">Save expense</button>
          </div>
        </form>
      </Modal>

      {/* Quick Income Modal */}
      <Modal open={quickIncomeOpen} onClose={() => setQuickIncomeOpen(false)} title="Quick add income">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setModalBusy(true);
            try {
              const res = await authFetch('/api/income', {
                method: 'POST',
                body: JSON.stringify({
                  title: qiTitle.trim(),
                  amount: qiAmount.trim(),
                  currency: qiCurrency,
                  categoryName: qiCategory,
                  status: qiStatus,
                  incomeDate: qiDate,
                }),
              });
              await readApiJson(res, 'Could not save income.');
              setQiTitle('');
              setQiAmount('');
              setQuickIncomeOpen(false);
              await refreshWorkspace();
              notify('Income recorded.');
            } catch (err) {
              notify(err instanceof Error ? err.message : 'Save failed.', 'error');
            } finally {
              setModalBusy(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs text-cl-muted mb-1">Title</label>
            <input value={qiTitle} onChange={(e) => setQiTitle(e.target.value)} placeholder="Monthly basic salary" className="cl-input w-full px-3 py-2 text-sm" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-cl-muted mb-1">Amount</label>
              <input type="number" step="0.01" min="0.01" value={qiAmount} onChange={(e) => setQiAmount(e.target.value)} className="cl-input w-full px-3 py-2 text-sm font-mono-num" required />
            </div>
            <div>
              <label className="block text-xs text-cl-muted mb-1">Currency</label>
              <select value={qiCurrency} onChange={(e) => setQiCurrency(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {workspace.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-cl-muted mb-1">Component</label>
              <select value={qiCategory} onChange={(e) => setQiCategory(e.target.value)} className="cl-input w-full px-3 py-2 text-sm">
                {workspace.incomeCategories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-cl-muted mb-1">Status</label>
              <select value={qiStatus} onChange={(e) => setQiStatus(e.target.value as 'received' | 'expected')} className="cl-input w-full px-3 py-2 text-sm">
                <option value="received">Received</option>
                <option value="expected">Expected</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-cl-muted mb-1">Date</label>
              <input type="date" value={qiDate} onChange={(e) => setQiDate(e.target.value)} className="cl-input w-full px-3 py-2 text-sm" required />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setQuickIncomeOpen(false)} className="cl-btn-secondary px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={modalBusy} className="cl-btn-primary px-4 py-2 text-sm cursor-pointer">Save income</button>
          </div>
        </form>
      </Modal>

      <AvatarUploadModal
        open={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        avatarUrl={workspace.user.avatarUrl || fbUser.photoURL || ''}
        fullName={workspace.user.fullName}
        email={workspace.user.email}
        hasProviderPhoto={Boolean(fbUser.photoURL)}
        onUpdated={refreshWorkspace}
        onNotify={notify}
      />

      {/* Non-intrusive toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-sm font-medium shadow-xl border ${
            toast.type === 'error'
              ? 'bg-cl-elevated border-cl-error/60 text-cl-error'
              : 'bg-cl-elevated border-cl-success/60 text-cl-success'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
