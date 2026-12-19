import { and, eq, isNull } from 'drizzle-orm';
import { db } from './index.ts';
import {
  currencies,
  exchangeRates,
  expenseCategories,
  incomeCategories,
  roles,
  systemSettings,
} from './schema.ts';

export const DEFAULT_CURRENCIES = [
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'QAR', decimals: 2 },
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', decimals: 2 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', decimals: 2 },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KWD', decimals: 3 },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: 'BHD', decimals: 3 },
  { code: 'OMR', name: 'Omani Rial', symbol: 'OMR', decimals: 3 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', decimals: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2 },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', decimals: 2 },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', decimals: 2 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', decimals: 2 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', decimals: 2 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', decimals: 2 },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', decimals: 2 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', decimals: 0 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', decimals: 2 },
];

// Reference rates expressed as: 1 USD = X <TARGET>
export const DEFAULT_USD_RATES: Record<string, string> = {
  USD: '1.00000000',
  QAR: '3.64000000',
  AED: '3.67250000',
  SAR: '3.75000000',
  EUR: '0.92000000',
  GBP: '0.79000000',
  KWD: '0.30750000',
  BHD: '0.37600000',
  OMR: '0.38450000',
  JPY: '154.00000000',
  CHF: '0.88000000',
  CAD: '1.39000000',
  AUD: '1.54000000',
  SGD: '1.34000000',
  INR: '84.40000000',
  PHP: '58.50000000',
  TRY: '34.80000000',
  THB: '34.50000000',
  MYR: '4.45000000',
  ZAR: '18.10000000',
  EGP: '49.60000000',
  KRW: '1420.00000000',
  BRL: '5.95000000',
};

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Accommodation',
  'Food and Dining',
  'Transportation',
  'Groceries',
  'Shopping',
  'Personal Care',
  'Medical and Healthcare',
  'Bills and Utilities',
  'Family Support',
  'Remittances',
  'Travel',
  'Education',
  'Entertainment',
  'Subscriptions',
  'Other',
];

export const DEFAULT_INCOME_CATEGORIES = [
  'Basic salary',
  'Flying hours or overtime',
  'Flight allowances',
  'Per diem',
  'Layover allowances',
  'Reimbursements',
  'Bonuses',
  'Other income',
];

let seedPromise: Promise<void> | null = null;

/**
 * Ensures core reference data (roles, currencies, reference rates, default categories, settings)
 * exists in PostgreSQL. Safe and idempotent; runs lazily on the first authenticated/config request.
 */
export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  // Roles (strictly two roles: admin and user)
  await db
    .insert(roles)
    .values([
      { name: 'admin', description: 'Platform administrator with system configuration and audit access.' },
      { name: 'user', description: 'Standard CrewLife user with private personal finance workspace.' },
    ])
    .onConflictDoNothing({ target: roles.name });

  // Currencies
  await db
    .insert(currencies)
    .values(DEFAULT_CURRENCIES)
    .onConflictDoNothing({ target: currencies.code });

  // Global reference exchange rates (1 USD = target)
  const existingGlobalRates = await db
    .select({ targetCurrency: exchangeRates.targetCurrency })
    .from(exchangeRates)
    .where(and(isNull(exchangeRates.userId), eq(exchangeRates.baseCurrency, 'USD')));
  const existingTargets = new Set(existingGlobalRates.map((r) => r.targetCurrency));

  const missingRates = Object.entries(DEFAULT_USD_RATES)
    .filter(([code]) => !existingTargets.has(code))
    .map(([code, rate]) => ({
      userId: null,
      baseCurrency: 'USD',
      targetCurrency: code,
      rate,
      source: 'CrewLife Reference Rate (Updateable)',
      isManual: false,
    }));

  if (missingRates.length > 0) {
    await db.insert(exchangeRates).values(missingRates);
  }

  // Default Expense Categories
  const existingExpCats = await db
    .select({ name: expenseCategories.name })
    .from(expenseCategories)
    .where(isNull(expenseCategories.userId));
  const expNames = new Set(existingExpCats.map((c) => c.name.toLowerCase()));
  const missingExpCats = DEFAULT_EXPENSE_CATEGORIES.filter((name) => !expNames.has(name.toLowerCase())).map(
    (name) => ({
      userId: null,
      name,
      isSystem: true,
      isEnabled: true,
    }),
  );
  if (missingExpCats.length > 0) {
    await db.insert(expenseCategories).values(missingExpCats);
  }

  // Default Income Categories
  const existingIncCats = await db
    .select({ name: incomeCategories.name })
    .from(incomeCategories)
    .where(isNull(incomeCategories.userId));
  const incNames = new Set(existingIncCats.map((c) => c.name.toLowerCase()));
  const missingIncCats = DEFAULT_INCOME_CATEGORIES.filter((name) => !incNames.has(name.toLowerCase())).map(
    (name) => ({
      userId: null,
      name,
      isSystem: true,
      isEnabled: true,
    }),
  );
  if (missingIncCats.length > 0) {
    await db.insert(incomeCategories).values(missingIncCats);
  }

  // System settings
  await db
    .insert(systemSettings)
    .values([
      {
        key: 'ai_config',
        value: {
          enabled: true,
          model: 'gemini-helium',
          dailyMessageLimitPerUser: 100,
          requireConfirmationForWrites: true,
        },
      },
      {
        key: 'platform_defaults',
        value: {
          defaultCurrency: 'QAR',
          defaultTimezone: 'Asia/Qatar',
          maintenanceBanner: '',
        },
      },
    ])
    .onConflictDoNothing({ target: systemSettings.key });
}
