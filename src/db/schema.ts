import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Roles (strictly two roles: 'admin' | 'user')
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // 'admin' | 'user'
  description: text('description').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 2. Users & UserProfile consolidated cleanly with FK to roles
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default(''),
    roleId: integer('role_id')
      .references(() => roles.id)
      .notNull(),
    status: text('status').notNull().default('active'), // 'active' | 'suspended' | 'deactivated'
    country: text('country').notNull().default('Qatar'),
    preferredCurrency: text('preferred_currency').notNull().default('QAR'),
    timezone: text('timezone').notNull().default('Asia/Qatar'),
    aviationProfession: text('aviation_profession').notNull().default(''),
    airline: text('airline').notNull().default(''),
    avatarUrl: text('avatar_url').notNull().default(''),
    notificationPrefs: jsonb('notification_prefs')
      .$type<{
        billReminders: boolean;
        budgetThresholds: boolean;
        savingsReminders: boolean;
        tripReminders: boolean;
        personalEvents: boolean;
        announcements: boolean;
      }>()
      .notNull()
      .default({
        billReminders: true,
        budgetThresholds: true,
        savingsReminders: true,
        tripReminders: true,
        personalEvents: true,
        announcements: true,
      }),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('users_email_idx').on(table.email), index('users_status_idx').on(table.status)],
);

// 3. Supported Currencies
export const currencies = pgTable('currencies', {
  code: text('code').primaryKey(), // ISO 4217 e.g., QAR, USD, EUR
  name: text('name').notNull(),
  symbol: text('symbol').notNull(),
  decimals: integer('decimals').notNull().default(2),
  isEnabled: boolean('is_enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 4. Exchange Rates (global defaults + optional per-user overrides)
export const exchangeRates = pgTable(
  'exchange_rates',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }), // null = global default
    baseCurrency: text('base_currency')
      .references(() => currencies.code)
      .notNull(),
    targetCurrency: text('target_currency')
      .references(() => currencies.code)
      .notNull(),
    rate: numeric('rate', { precision: 18, scale: 8 }).notNull(),
    source: text('source').notNull().default('CrewLife Reference Rate'),
    isManual: boolean('is_manual').notNull().default(false),
    effectiveAt: timestamp('effective_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('exchange_rates_pair_idx').on(table.baseCurrency, table.targetCurrency),
    index('exchange_rates_user_idx').on(table.userId),
  ],
);

// 5. Expense Categories (userId null = system default)
export const expenseCategories = pgTable(
  'expense_categories',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isSystem: boolean('is_system').notNull().default(false),
    isEnabled: boolean('is_enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('expense_categories_user_idx').on(table.userId)],
);

// 6. Income Categories (userId null = system default)
export const incomeCategories = pgTable(
  'income_categories',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isSystem: boolean('is_system').notNull().default(false),
    isEnabled: boolean('is_enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('income_categories_user_idx').on(table.userId)],
);

// 7. Trips
export const trips = pgTable(
  'trips',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    destination: text('destination').notNull(),
    departureDate: text('departure_date').notNull(), // YYYY-MM-DD
    returnDate: text('return_date').notNull(), // YYYY-MM-DD
    purpose: text('purpose').notNull().default('Leisure'),
    estimatedBudget: numeric('estimated_budget', { precision: 18, scale: 4 }).notNull(),
    currency: text('currency').notNull().default('QAR'),
    estimatedBudgetHome: numeric('estimated_budget_home', { precision: 18, scale: 4 }).notNull(),
    homeCurrency: text('home_currency').notNull().default('QAR'),
    accommodation: text('accommodation').notNull().default(''),
    transport: text('transport').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('trips_user_idx').on(table.userId, table.departureDate)],
);

// 8. Expenses (preserves original currency, rate, source, timestamp, and converted home value)
export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    amountOriginal: numeric('amount_original', { precision: 18, scale: 4 }).notNull(),
    currencyOriginal: text('currency_original').notNull(),
    exchangeRate: numeric('exchange_rate', { precision: 18, scale: 8 }).notNull().default('1.00000000'),
    rateSource: text('rate_source').notNull().default('Same Currency'),
    rateTimestamp: timestamp('rate_timestamp', { withTimezone: true }).defaultNow().notNull(),
    amountHome: numeric('amount_home', { precision: 18, scale: 4 }).notNull(),
    homeCurrency: text('home_currency').notNull(),
    categoryId: integer('category_id')
      .references(() => expenseCategories.id, { onDelete: 'set null' }),
    categoryName: text('category_name').notNull().default('Other'),
    expenseDate: text('expense_date').notNull(), // YYYY-MM-DD
    merchant: text('merchant').notNull().default(''),
    paymentMethod: text('payment_method').notNull().default(''),
    notes: text('notes').notNull().default(''),
    tripId: integer('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    isRecurring: boolean('is_recurring').notNull().default(false),
    recurringInterval: text('recurring_interval').notNull().default(''), // '' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('expenses_user_date_idx').on(table.userId, table.expenseDate),
    index('expenses_user_trip_idx').on(table.userId, table.tripId),
  ],
);

// 9. Income (separates 'received' vs 'expected')
export const income = pgTable(
  'income',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    source: text('source').notNull().default(''),
    categoryId: integer('category_id').references(() => incomeCategories.id, { onDelete: 'set null' }),
    categoryName: text('category_name').notNull().default('Basic salary'),
    status: text('status').notNull().default('received'), // 'received' | 'expected'
    amountOriginal: numeric('amount_original', { precision: 18, scale: 4 }).notNull(),
    currencyOriginal: text('currency_original').notNull(),
    exchangeRate: numeric('exchange_rate', { precision: 18, scale: 8 }).notNull().default('1.00000000'),
    rateSource: text('rate_source').notNull().default('Same Currency'),
    rateTimestamp: timestamp('rate_timestamp', { withTimezone: true }).defaultNow().notNull(),
    amountHome: numeric('amount_home', { precision: 18, scale: 4 }).notNull(),
    homeCurrency: text('home_currency').notNull(),
    incomeDate: text('income_date').notNull(), // YYYY-MM-DD
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('income_user_date_idx').on(table.userId, table.incomeDate)],
);

// 10. Budgets
export const budgets = pgTable(
  'budgets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    budgetType: text('budget_type').notNull().default('monthly'), // 'monthly' | 'category' | 'trip' | 'family' | 'lifestyle'
    categoryId: integer('category_id').references(() => expenseCategories.id, { onDelete: 'set null' }),
    categoryName: text('category_name').notNull().default(''),
    tripId: integer('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    periodMonth: text('period_month').notNull(), // YYYY-MM
    limitAmount: numeric('limit_amount', { precision: 18, scale: 4 }).notNull(),
    currency: text('currency').notNull().default('QAR'),
    alertThresholdPct: integer('alert_threshold_pct').notNull().default(80),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('budgets_user_period_idx').on(table.userId, table.periodMonth)],
);

// 11. Savings Goals
export const savingsGoals = pgTable(
  'savings_goals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    goalType: text('goal_type').notNull().default('Emergency fund'),
    targetAmount: numeric('target_amount', { precision: 18, scale: 4 }).notNull(),
    currentAmount: numeric('current_amount', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    currency: text('currency').notNull().default('QAR'),
    targetDate: text('target_date').notNull(), // YYYY-MM-DD
    contributionFrequency: text('contribution_frequency').notNull().default('monthly'), // 'weekly' | 'biweekly' | 'monthly'
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('savings_goals_user_idx').on(table.userId)],
);

// 12. Savings Contributions
export const savingsContributions = pgTable(
  'savings_contributions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    goalId: integer('goal_id')
      .references(() => savingsGoals.id, { onDelete: 'cascade' })
      .notNull(),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    currency: text('currency').notNull(),
    amountGoalCurrency: numeric('amount_goal_currency', { precision: 18, scale: 4 }).notNull(),
    exchangeRate: numeric('exchange_rate', { precision: 18, scale: 8 }).notNull().default('1.00000000'),
    contributionDate: text('contribution_date').notNull(), // YYYY-MM-DD
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('savings_contributions_goal_idx').on(table.goalId)],
);

// 13. Calendar Events (UTC timestamps stored, displayed in user local timezone)
export const calendarEvents = pgTable(
  'calendar_events',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    eventType: text('event_type').notNull().default('personal'), // 'duty' | 'rest' | 'personal' | 'family' | 'birthday' | 'bill' | 'savings' | 'trip'
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }).notNull(),
    allDay: boolean('all_day').notNull().default(false),
    recurrence: text('recurrence').notNull().default('none'), // 'none' | 'weekly' | 'monthly' | 'yearly'
    tripId: integer('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('calendar_events_user_start_idx').on(table.userId, table.startAt)],
);

// 14. Recurring Commitments
export const recurringCommitments = pgTable(
  'recurring_commitments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    currency: text('currency').notNull().default('QAR'),
    amountHome: numeric('amount_home', { precision: 18, scale: 4 }).notNull(),
    homeCurrency: text('home_currency').notNull().default('QAR'),
    frequency: text('frequency').notNull().default('monthly'), // 'weekly' | 'monthly' | 'quarterly' | 'yearly'
    nextDueDate: text('next_due_date').notNull(), // YYYY-MM-DD
    categoryName: text('category_name').notNull().default('Bills and Utilities'),
    notes: text('notes').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('recurring_commitments_user_idx').on(table.userId, table.nextDueDate)],
);

// 15. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull().default('event'), // 'bill' | 'budget' | 'savings' | 'trip' | 'event' | 'announcement'
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    dedupeKey: text('dedupe_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('notifications_user_read_idx').on(table.userId, table.isRead),
    uniqueIndex('notifications_user_dedupe_idx').on(table.userId, table.dedupeKey),
  ],
);

// 16. AI Conversations (strictly private to userId)
export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull().default('New conversation'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('ai_conversations_user_idx').on(table.userId)],
);

// 17. AI Messages (with optional structured proposed action pending user confirmation)
export const aiMessages = pgTable(
  'ai_messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => aiConversations.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // 'user' | 'assistant'
    content: text('content').notNull(),
    proposedAction: jsonb('proposed_action').$type<Record<string, unknown> | null>(),
    actionStatus: text('action_status'), // null | 'pending' | 'confirmed' | 'cancelled'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('ai_messages_conv_idx').on(table.conversationId)],
);

// 18. AI Usage Records (aggregated metrics for admin, NO raw prompts/content)
export const aiUsageRecords = pgTable(
  'ai_usage_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    model: text('model').notNull(),
    feature: text('feature').notNull().default('assistant'),
    status: text('status').notNull().default('ok'), // 'ok' | 'error' | 'rate_limited'
    errorCode: text('error_code'),
    latencyMs: integer('latency_ms').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('ai_usage_created_idx').on(table.createdAt)],
);

// 19. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull().default('system'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull().default(''),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)],
);

// 20. System Settings (admin-controlled global configuration)
export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 21. Platform Announcements
export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  severity: text('severity').notNull().default('info'), // 'info' | 'warning'
  createdByUserId: integer('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 22. Personal Voice & Text Notes (strictly scoped to userId)
export const notes = pgTable(
  'notes',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    category: text('category').notNull().default('general'), // 'general' | 'finance' | 'travel' | 'duty' | 'reminder'
    source: text('source').notNull().default('text'), // 'voice' | 'text' | 'ai'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('notes_user_created_idx').on(table.userId, table.createdAt)],
);
