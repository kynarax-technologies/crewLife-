export type NavSection =
  | 'overview'
  | 'expenses'
  | 'income'
  | 'budgets'
  | 'savings'
  | 'trips'
  | 'calendar'
  | 'insights'
  | 'ai'
  | 'reports'
  | 'settings'
  | 'admin';

export interface NotificationPrefs {
  billReminders: boolean;
  budgetThresholds: boolean;
  savingsReminders: boolean;
  tripReminders: boolean;
  personalEvents: boolean;
  announcements: boolean;
}

export interface UserProfile {
  id: number;
  email: string;
  fullName: string;
  role: 'admin' | 'user';
  country: string;
  preferredCurrency: string;
  timezone: string;
  aviationProfession: string;
  airline: string;
  avatarUrl: string;
  notificationPrefs: NotificationPrefs;
  createdAt: string;
}

export interface CurrencyItem {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  isEnabled?: boolean;
}

export interface CategoryItem {
  id: number;
  userId: number | null;
  name: string;
  isSystem: boolean;
  isEnabled: boolean;
}

export interface ExchangeRateItem {
  id: number;
  userId: number | null;
  baseCurrency: string;
  targetCurrency: string;
  rate: string;
  source: string;
  isManual: boolean;
  effectiveAt: string;
}

export interface ExpenseItem {
  id: number;
  title: string;
  amountOriginal: string;
  currencyOriginal: string;
  exchangeRate: string;
  rateSource: string;
  rateTimestamp: string;
  amountHome: string;
  homeCurrency: string;
  categoryId: number | null;
  categoryName: string;
  expenseDate: string;
  merchant: string;
  paymentMethod: string;
  notes: string;
  tripId: number | null;
  isRecurring: boolean;
  recurringInterval: string;
}

export interface IncomeItem {
  id: number;
  title: string;
  source: string;
  categoryId: number | null;
  categoryName: string;
  status: 'received' | 'expected';
  amountOriginal: string;
  currencyOriginal: string;
  exchangeRate: string;
  rateSource: string;
  rateTimestamp: string;
  amountHome: string;
  homeCurrency: string;
  incomeDate: string;
  notes: string;
}

export interface BudgetMetrics {
  budgetId: number;
  spent: string;
  remaining: string;
  utilisedPct: number;
  projectedSpend: string;
  status: 'healthy' | 'approaching' | 'exceeded';
  matchingCount: number;
}

export interface BudgetItem {
  id: number;
  name: string;
  budgetType: 'monthly' | 'category' | 'trip' | 'family' | 'lifestyle';
  categoryId: number | null;
  categoryName: string;
  tripId: number | null;
  periodMonth: string;
  limitAmount: string;
  currency: string;
  alertThresholdPct: number;
  notes: string;
  metrics: BudgetMetrics;
}

export interface SavingsGoalMetrics {
  goalId: number;
  remaining: string;
  progressPct: number;
  isComplete: boolean;
  daysLeft: number;
  periodsLeft: number;
  requiredPerPeriod: string;
}

export interface SavingsGoalItem {
  id: number;
  name: string;
  goalType: string;
  targetAmount: string;
  currentAmount: string;
  currency: string;
  targetDate: string;
  contributionFrequency: 'weekly' | 'biweekly' | 'monthly';
  notes: string;
  metrics: SavingsGoalMetrics;
}

export interface SavingsContributionItem {
  id: number;
  goalId: number;
  amount: string;
  currency: string;
  amountGoalCurrency: string;
  exchangeRate: string;
  contributionDate: string;
  notes: string;
}

export interface TripItem {
  id: number;
  name: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  purpose: string;
  estimatedBudget: string;
  currency: string;
  estimatedBudgetHome: string;
  homeCurrency: string;
  accommodation: string;
  transport: string;
  notes: string;
  actualSpentHome: string;
  expenseCount: number;
}

export interface CalendarEventItem {
  id: number;
  title: string;
  eventType: 'duty' | 'rest' | 'personal' | 'family' | 'birthday' | 'bill' | 'savings' | 'trip';
  startAt: string;
  endAt: string;
  allDay: boolean;
  recurrence: 'none' | 'weekly' | 'monthly' | 'yearly';
  tripId: number | null;
  notes: string;
}

export interface RecurringCommitmentItem {
  id: number;
  title: string;
  amount: string;
  currency: string;
  amountHome: string;
  homeCurrency: string;
  frequency: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  nextDueDate: string;
  categoryName: string;
  notes: string;
  isActive: boolean;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  message: string;
  severity: 'info' | 'warning';
  createdAt: string;
}

export interface WorkspacePayload {
  todayIso: string;
  currentMonth: string;
  user: UserProfile;
  currencies: CurrencyItem[];
  allCurrencies: CurrencyItem[];
  expenseCategories: CategoryItem[];
  incomeCategories: CategoryItem[];
  exchangeRates: ExchangeRateItem[];
  expenses: ExpenseItem[];
  income: IncomeItem[];
  budgets: BudgetItem[];
  savingsGoals: SavingsGoalItem[];
  savingsContributions: SavingsContributionItem[];
  trips: TripItem[];
  calendarEvents: CalendarEventItem[];
  recurringCommitments: RecurringCommitmentItem[];
  notifications: NotificationItem[];
  announcements: AnnouncementItem[];
  notes: NoteItem[];
  dashboard: {
    currentSummary: {
      monthKey: string;
      totalExpenses: string;
      receivedIncome: string;
      expectedIncome: string;
      actualBalance: string;
      projectedBalance: string;
      expenseCount: number;
      incomeCount: number;
    };
    previousSummary: {
      monthKey: string;
      totalExpenses: string;
      receivedIncome: string;
      expectedIncome: string;
      actualBalance: string;
      projectedBalance: string;
      expenseCount: number;
      incomeCount: number;
    };
    categoryBreakdown: Array<{
      category: string;
      amount: string;
      numericAmount: number;
      sharePct: number;
    }>;
    monthlyTrend: Array<{
      month: string;
      label: string;
      receivedIncome: number;
      expectedIncome: number;
      expenses: number;
    }>;
    totalSaved: string;
    totalSavingsTarget: string;
    forecast: {
      dailySpendPace: string;
      projectedVariableExpenses: string;
      upcomingCommitmentsTotal: string;
      projectedTotalExpenses: string;
      estimatedEndBalance: string;
      assumptions: string;
    };
    upcomingTrips: TripItem[];
    upcomingCommitments: RecurringCommitmentItem[];
  };
}

export interface AIConversation {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AIMessage {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  proposedAction: Record<string, unknown> | null;
  actionStatus: 'pending' | 'confirmed' | 'cancelled' | null;
  createdAt: string;
}

export interface NoteItem {
  id: number;
  title: string;
  content: string;
  category: 'general' | 'finance' | 'travel' | 'duty' | 'reminder';
  source: 'voice' | 'text' | 'ai';
  createdAt: string;
  updatedAt: string;
}

