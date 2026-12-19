import { z } from 'zod';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const monthRegex = /^\d{4}-\d{2}$/;
const decimalRegex = /^\d+(\.\d{1,4})?$/;
const rateRegex = /^\d+(\.\d{1,8})?$/;

export const positiveDecimalString = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => decimalRegex.test(val) && Number(val) > 0, {
    message: 'Amount must be a positive number with up to 4 decimal places.',
  });

export const nonNegativeDecimalString = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => decimalRegex.test(val) && Number(val) >= 0, {
    message: 'Amount must be zero or a positive number with up to 4 decimal places.',
  });

export const exchangeRateString = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => rateRegex.test(val) && Number(val) > 0, {
    message: 'Exchange rate must be greater than zero.',
  });

export const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code.');

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required.').max(120),
  country: z.string().trim().min(1).max(80),
  preferredCurrency: currencyCodeSchema,
  timezone: z.string().trim().min(1).max(80),
  aviationProfession: z.string().trim().max(80).optional().default(''),
  airline: z.string().trim().max(100).optional().default(''),
  notificationPrefs: z
    .object({
      billReminders: z.boolean(),
      budgetThresholds: z.boolean(),
      savingsReminders: z.boolean(),
      tripReminders: z.boolean(),
      personalEvents: z.boolean(),
      announcements: z.boolean(),
    })
    .optional(),
});

export const expenseSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(140),
  amount: positiveDecimalString,
  currency: currencyCodeSchema,
  categoryId: z.number().int().positive().nullable().optional(),
  categoryName: z.string().trim().min(1).max(60).optional().default('Other'),
  expenseDate: z.string().regex(dateRegex, 'Date must be YYYY-MM-DD.'),
  merchant: z.string().trim().max(120).optional().default(''),
  paymentMethod: z.string().trim().max(60).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  tripId: z.number().int().positive().nullable().optional(),
  isRecurring: z.boolean().optional().default(false),
  recurringInterval: z.enum(['', 'weekly', 'monthly', 'quarterly', 'yearly']).optional().default(''),
  manualExchangeRate: exchangeRateString.optional(),
});

export const incomeSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(140),
  source: z.string().trim().max(120).optional().default(''),
  categoryId: z.number().int().positive().nullable().optional(),
  categoryName: z.string().trim().min(1).max(60).optional().default('Basic salary'),
  status: z.enum(['received', 'expected']).default('received'),
  amount: positiveDecimalString,
  currency: currencyCodeSchema,
  incomeDate: z.string().regex(dateRegex, 'Date must be YYYY-MM-DD.'),
  notes: z.string().trim().max(500).optional().default(''),
  manualExchangeRate: exchangeRateString.optional(),
});

export const budgetSchema = z.object({
  name: z.string().trim().min(1, 'Budget name is required.').max(120),
  budgetType: z.enum(['monthly', 'category', 'trip', 'family', 'lifestyle']).default('monthly'),
  categoryId: z.number().int().positive().nullable().optional(),
  categoryName: z.string().trim().max(60).optional().default(''),
  tripId: z.number().int().positive().nullable().optional(),
  periodMonth: z.string().regex(monthRegex, 'Period must be YYYY-MM.'),
  limitAmount: positiveDecimalString,
  currency: currencyCodeSchema,
  alertThresholdPct: z.number().int().min(10).max(100).default(80),
  notes: z.string().trim().max(400).optional().default(''),
});

export const savingsGoalSchema = z.object({
  name: z.string().trim().min(1, 'Goal name is required.').max(120),
  goalType: z.string().trim().min(1).max(60).default('Emergency fund'),
  targetAmount: positiveDecimalString,
  currentAmount: nonNegativeDecimalString.optional().default('0'),
  currency: currencyCodeSchema,
  targetDate: z.string().regex(dateRegex, 'Target date must be YYYY-MM-DD.'),
  contributionFrequency: z.enum(['weekly', 'biweekly', 'monthly']).default('monthly'),
  notes: z.string().trim().max(400).optional().default(''),
});

export const savingsContributionSchema = z.object({
  amount: positiveDecimalString,
  currency: currencyCodeSchema,
  contributionDate: z.string().regex(dateRegex, 'Date must be YYYY-MM-DD.'),
  notes: z.string().trim().max(300).optional().default(''),
  manualExchangeRate: exchangeRateString.optional(),
});

export const tripSchema = z.object({
  name: z.string().trim().min(1, 'Trip name is required.').max(120),
  destination: z.string().trim().min(1, 'Destination is required.').max(120),
  departureDate: z.string().regex(dateRegex, 'Departure date must be YYYY-MM-DD.'),
  returnDate: z.string().regex(dateRegex, 'Return date must be YYYY-MM-DD.'),
  purpose: z.string().trim().max(80).optional().default('Leisure'),
  estimatedBudget: nonNegativeDecimalString,
  currency: currencyCodeSchema,
  accommodation: z.string().trim().max(200).optional().default(''),
  transport: z.string().trim().max(200).optional().default(''),
  notes: z.string().trim().max(600).optional().default(''),
});

export const calendarEventSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(140),
  eventType: z
    .enum(['duty', 'rest', 'personal', 'family', 'birthday', 'bill', 'savings', 'trip'])
    .default('personal'),
  startAt: z.string().min(10, 'Start date/time is required.'),
  endAt: z.string().min(10, 'End date/time is required.'),
  allDay: z.boolean().optional().default(false),
  recurrence: z.enum(['none', 'weekly', 'monthly', 'yearly']).optional().default('none'),
  tripId: z.number().int().positive().nullable().optional(),
  notes: z.string().trim().max(500).optional().default(''),
});

export const recurringCommitmentSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(120),
  amount: positiveDecimalString,
  currency: currencyCodeSchema,
  frequency: z.enum(['weekly', 'monthly', 'quarterly', 'yearly']).default('monthly'),
  nextDueDate: z.string().regex(dateRegex, 'Due date must be YYYY-MM-DD.'),
  categoryName: z.string().trim().max(60).optional().default('Bills and Utilities'),
  notes: z.string().trim().max(400).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(1, 'Category name is required.').max(60),
});

export const exchangeRateOverrideSchema = z.object({
  baseCurrency: currencyCodeSchema,
  targetCurrency: currencyCodeSchema,
  rate: exchangeRateString,
  source: z.string().trim().max(80).optional().default('Manual entry'),
});

export const aiProposedActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('create_expense'),
    title: z.string().min(1).max(140),
    amount: positiveDecimalString,
    currency: currencyCodeSchema,
    categoryName: z.string().min(1).max(60),
    expenseDate: z.string().regex(dateRegex),
    merchant: z.string().max(120).optional().default(''),
    notes: z.string().max(500).optional().default(''),
  }),
  z.object({
    type: z.literal('create_income'),
    title: z.string().min(1).max(140),
    source: z.string().max(120).optional().default(''),
    amount: positiveDecimalString,
    currency: currencyCodeSchema,
    categoryName: z.string().min(1).max(60),
    status: z.enum(['received', 'expected']).default('received'),
    incomeDate: z.string().regex(dateRegex),
    notes: z.string().max(500).optional().default(''),
  }),
  z.object({
    type: z.literal('create_trip'),
    name: z.string().min(1).max(120),
    destination: z.string().min(1).max(120),
    departureDate: z.string().regex(dateRegex),
    returnDate: z.string().regex(dateRegex),
    purpose: z.string().max(80).optional().default('Leisure'),
    estimatedBudget: nonNegativeDecimalString,
    currency: currencyCodeSchema,
    notes: z.string().max(600).optional().default(''),
  }),
  z.object({
    type: z.literal('create_savings_goal'),
    name: z.string().min(1).max(120),
    goalType: z.string().max(60).optional().default('General savings'),
    targetAmount: positiveDecimalString,
    currency: currencyCodeSchema,
    targetDate: z.string().regex(dateRegex),
    contributionFrequency: z.enum(['weekly', 'biweekly', 'monthly']).default('monthly'),
    notes: z.string().max(400).optional().default(''),
  }),
  z.object({
    type: z.literal('save_note'),
    title: z.string().trim().min(1).max(140),
    content: z.string().trim().min(1).max(4000),
    category: z.enum(['general', 'finance', 'travel', 'duty', 'reminder']).optional().default('general'),
  }),
]);

export type AIProposedAction = z.infer<typeof aiProposedActionSchema>;

export const noteSchema = z.object({
  title: z.string().trim().min(1, 'Note title is required.').max(140),
  content: z.string().trim().min(1, 'Note content is required.').max(4000),
  category: z.enum(['general', 'finance', 'travel', 'duty', 'reminder']).optional().default('general'),
  source: z.enum(['voice', 'text', 'ai']).optional().default('text'),
});

export const allowedAudioMimeTypes = [
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
] as const;

export const transcribeAudioSchema = z.object({
  audioBase64: z.string().trim().min(16, 'Recorded audio is empty.').max(10_000_000, 'Audio clip is too large (keep under 60 seconds).'),
  mimeType: z
    .string()
    .trim()
    .transform((m) => m.split(';')[0].trim().toLowerCase())
    .refine(
      (m) => (allowedAudioMimeTypes as readonly string[]).includes(m),
      { message: 'Unsupported audio format.' },
    ),
});

export const speakTextSchema = z.object({
  text: z.string().trim().min(1, 'Text is required.').max(1500, 'Text is too long to read aloud.'),
  voice: z.enum(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']).optional().default('Kore'),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(1).max(140),
  message: z.string().trim().min(1).max(800),
  severity: z.enum(['info', 'warning']).default('info'),
});

const avatarDataUrlRegex = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export const avatarUploadSchema = z.object({
  dataUrl: z
    .string()
    .trim()
    .refine((val) => avatarDataUrlRegex.test(val), {
      message: 'Please upload a valid PNG, JPEG, or WebP image.',
    })
    .refine(
      (val) => {
        const commaIdx = val.indexOf(',');
        if (commaIdx < 0) return false;
        const b64 = val.slice(commaIdx + 1);
        const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
        const decodedBytes = Math.floor((b64.length * 3) / 4) - padding;
        return decodedBytes > 0 && decodedBytes <= 2 * 1024 * 1024;
      },
      { message: 'Profile picture must be 2 MB or smaller.' },
    ),
});

