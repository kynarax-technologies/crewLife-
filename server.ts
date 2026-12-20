import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, hasDatabaseConfig } from './src/db/index.ts';
import {
  aiConversations,
  aiMessages,
  aiUsageRecords,
  auditLogs,
  budgets,
  calendarEvents,
  currencies,
  exchangeRates,
  expenseCategories,
  expenses,
  income,
  incomeCategories,
  notes,
  notifications,
  recurringCommitments,
  savingsContributions,
  savingsGoals,
  systemSettings,
  trips,
  users,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { addMoney, convertCurrency } from './src/lib/money.ts';
import { buildCsv } from './src/lib/calculations.ts';
import {
  aiProposedActionSchema,
  avatarUploadSchema,
  budgetSchema,
  calendarEventSchema,
  categoryCreateSchema,
  exchangeRateOverrideSchema,
  expenseSchema,
  incomeSchema,
  noteSchema,
  profileUpdateSchema,
  recurringCommitmentSchema,
  savingsContributionSchema,
  savingsGoalSchema,
  speakTextSchema,
  transcribeAudioSchema,
  tripSchema,
} from './src/lib/validators.ts';
import { isAllowedLandmarkUrl, resolveDestinationMeta } from './src/lib/tripLandmarks.ts';
import { getLiveUsdRates, listEffectiveRates, resolveExchangeRate } from './src/server/rates.ts';
import { buildAIContextForUser, loadUserWorkspace } from './src/server/context.ts';
import {
  runCrewLifeAssistant,
  synthesizeCrewLifeSpeech,
  transcribeCrewLifeAudio,
} from './src/server/gemini.ts';
import { adminRouter, getUserAiUsageCountToday } from './src/server/adminRoutes.ts';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Voice transcription accepts a larger JSON body only after authentication.
app.post(
  '/api/ai/transcribe',
  requireAuth,
  express.json({ limit: '14mb' }),
  async (req: AuthRequest, res) => {
    const user = req.authUser!;
    try {
      const parsed = transcribeAudioSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid audio payload.' });
        return;
      }

      const [aiSetting] = await db
        .select()
        .from(systemSettings)
        .where(eq(systemSettings.key, 'ai_config'))
        .limit(1);
      const aiCfg = (aiSetting?.value ?? {}) as {
        enabled?: boolean;
        dailyMessageLimitPerUser?: number;
      };

      if (aiCfg.enabled === false) {
        res.status(503).json({ error: 'CrewLife voice tools are currently paused by an administrator.' });
        return;
      }

      const limit = Number(aiCfg.dailyMessageLimitPerUser || 100);
      const usedToday = await getUserAiUsageCountToday(user.id);
      if (usedToday >= limit) {
        await db.insert(aiUsageRecords).values({
          userId: user.id,
          model: 'gemini-3.5-transcribe',
          feature: 'voice_transcribe',
          status: 'rate_limited',
          errorCode: 'DAILY_LIMIT',
        });
        res.status(429).json({ error: 'Daily AI limit reached. Please try again tomorrow.' });
        return;
      }

      const result = await transcribeCrewLifeAudio(parsed.data.audioBase64, parsed.data.mimeType);

      await db.insert(aiUsageRecords).values({
        userId: user.id,
        model: result.model,
        feature: 'voice_transcribe',
        status: 'ok',
        latencyMs: result.latencyMs,
      });

      res.json({ transcript: result.transcript });
    } catch (error) {
      console.error('Voice transcription error:', error);
      await db
        .insert(aiUsageRecords)
        .values({
          userId: user.id,
          model: 'gemini-3.5-transcribe',
          feature: 'voice_transcribe',
          status: 'error',
          errorCode: error instanceof Error ? error.name : 'TRANSCRIBE_ERROR',
        })
        .catch(() => {});
      const message =
        error instanceof Error ? error.message : 'Could not transcribe that recording. Please try again.';
      res.status(502).json({ error: message });
    }
  },
);

// Profile picture upload accepts up to 4mb JSON only after authentication.
app.post(
  '/api/me/avatar',
  requireAuth,
  express.json({ limit: '4mb' }),
  async (req: AuthRequest, res) => {
    try {
      const parsed = avatarUploadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile picture.' });
        return;
      }
      const [updated] = await db
        .update(users)
        .set({ avatarUrl: parsed.data.dataUrl, updatedAt: new Date() })
        .where(eq(users.id, req.authUser!.id))
        .returning({ avatarUrl: users.avatarUrl });

      await db
        .insert(auditLogs)
        .values({
          actorUserId: req.authUser!.id,
          actorEmail: req.authUser!.email,
          action: 'user.avatar_updated',
          targetType: 'user',
          targetId: String(req.authUser!.id),
          details: 'Updated custom profile picture.',
        })
        .catch(() => {});

      res.json({ avatarUrl: updated?.avatarUrl ?? parsed.data.dataUrl });
    } catch (error) {
      console.error('Avatar upload error:', error);
      res.status(500).json({ error: 'Unable to save profile picture.' });
    }
  },
);

app.use(express.json({ limit: '1mb' }));

// Health check (pass ?db=1 to verify PostgreSQL connectivity & schema readiness)
app.get('/api/health', async (req, res) => {
  if (req.query['db'] !== '1') {
    res.json({ ok: true, service: 'crewlife' });
    return;
  }

  if (!hasDatabaseConfig()) {
    res.status(503).json({
      ok: false,
      service: 'crewlife',
      db: { connected: false, schemaReady: false, reason: 'missing_env' },
    });
    return;
  }

  try {
    await db.execute(sql`SELECT 1`);
    const schemaRes = await db.execute(sql`SELECT to_regclass('public.users') AS users_table`);
    const firstRow = (schemaRes.rows?.[0] ?? {}) as { users_table?: string | null };
    const schemaReady = Boolean(firstRow.users_table);
    res.status(schemaReady ? 200 : 503).json({
      ok: schemaReady,
      service: 'crewlife',
      db: {
        connected: true,
        schemaReady,
        ...(schemaReady ? {} : { reason: 'schema_missing' }),
      },
    });
  } catch {
    res.status(503).json({
      ok: false,
      service: 'crewlife',
      db: { connected: false, schemaReady: false, reason: 'db_unreachable' },
    });
  }
});

// Public metadata (enabled currencies only, zero user data)
app.get('/api/config/public', async (_req, res) => {
  try {
    await ensureSeeded();
    const list = await db
      .select({
        code: currencies.code,
        name: currencies.name,
        symbol: currencies.symbol,
        decimals: currencies.decimals,
      })
      .from(currencies)
      .where(eq(currencies.isEnabled, true))
      .orderBy(asc(currencies.code));
    res.json({ currencies: list });
  } catch (error) {
    console.error('Public config load error:', error);
    res.status(500).json({ error: 'Unable to load configuration.' });
  }
});

// Admin console router (strictly requires admin role)
app.use('/api/admin', adminRouter);

// Workspace bootstrap (all authenticated user data + computed aggregates)
app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await loadUserWorkspace(req.authUser!);
    res.json(data);
  } catch (error) {
    console.error('Failed to load workspace:', error);
    res.status(500).json({ error: 'Unable to load your CrewLife workspace.' });
  }
});

// Profile management
app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
      return;
    }

    const updatePayload: Record<string, unknown> = {
      fullName: parsed.data.fullName,
      country: parsed.data.country,
      preferredCurrency: parsed.data.preferredCurrency,
      timezone: parsed.data.timezone,
      aviationProfession: parsed.data.aviationProfession,
      airline: parsed.data.airline,
      updatedAt: new Date(),
    };
    if (parsed.data.notificationPrefs) {
      updatePayload['notificationPrefs'] = parsed.data.notificationPrefs;
    }

    const [updated] = await db
      .update(users)
      .set(updatePayload)
      .where(eq(users.id, req.authUser!.id))
      .returning();

    res.json({ user: updated });
  } catch (error) {
    console.error('Profile update failed:', error);
    res.status(500).json({ error: 'Unable to update your profile.' });
  }
});

// Remove custom profile photo (optionally restores verified email/Google photo)
app.delete('/api/me/avatar', requireAuth, async (req: AuthRequest, res) => {
  try {
    const restoreProvider = req.query.restore === '1';
    const nextAvatar = restoreProvider ? (req.providerPicture || '') : '';
    const [updated] = await db
      .update(users)
      .set({ avatarUrl: nextAvatar, updatedAt: new Date() })
      .where(eq(users.id, req.authUser!.id))
      .returning({ avatarUrl: users.avatarUrl });

    res.json({ avatarUrl: updated?.avatarUrl ?? nextAvatar });
  } catch (error) {
    console.error('Avatar delete failed:', error);
    res.status(500).json({ error: 'Unable to remove profile picture.' });
  }
});

// Destination landmark thumbnail cache (bounded LRU-style map, 24h TTL)
const landmarkCache = new Map<
  string,
  { imageUrl: string | null; landmarkTitle: string; iataCode: string | null; expiresAt: number }
>();
const LANDMARK_TTL_MS = 24 * 60 * 60 * 1000;
const LANDMARK_CACHE_MAX = 500;

async function fetchWikipediaSummaryThumbnail(
  pageTitle: string,
): Promise<{ imageUrl: string | null; title: string } | null> {
  const cleanTitle = pageTitle.trim().slice(0, 120);
  if (!cleanTitle) return null;
  const endpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanTitle)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CrewLifeApp/1.0 (https://crewlife.app; contact@crewlife.app)',
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      title?: string;
      thumbnail?: { source?: string };
      originalimage?: { source?: string };
    };
    const candidate = data.thumbnail?.source || data.originalimage?.source || '';
    if (!isAllowedLandmarkUrl(candidate)) return null;
    return {
      imageUrl: candidate,
      title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : cleanTitle,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

app.get('/api/trips/landmark', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawDestination = String(req.query.destination ?? '').trim().slice(0, 120);
    if (!rawDestination) {
      res.status(400).json({ error: 'Destination query parameter is required.' });
      return;
    }

    const meta = resolveDestinationMeta(rawDestination);
    const cacheKey = `${meta.cityLabel.toLowerCase()}|${meta.landmarkQuery.toLowerCase()}`;
    const cached = landmarkCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({
        cityLabel: meta.cityLabel,
        iataCode: cached.iataCode,
        imageUrl: cached.imageUrl,
        landmarkTitle: cached.landmarkTitle,
      });
      return;
    }

    let result = meta.landmarkQuery
      ? await fetchWikipediaSummaryThumbnail(meta.landmarkQuery)
      : null;

    if (!result && meta.cityLabel && meta.cityLabel.replace(/\s+/g, '_') !== meta.landmarkQuery) {
      result = await fetchWikipediaSummaryThumbnail(meta.cityLabel.replace(/\s+/g, '_'));
    }

    const entry = {
      imageUrl: result?.imageUrl ?? null,
      landmarkTitle: result?.title ?? meta.fallbackTitle,
      iataCode: meta.iataCode,
      expiresAt: Date.now() + LANDMARK_TTL_MS,
    };

    if (landmarkCache.size >= LANDMARK_CACHE_MAX) {
      const oldestKey = landmarkCache.keys().next().value;
      if (oldestKey) landmarkCache.delete(oldestKey);
    }
    landmarkCache.set(cacheKey, entry);

    res.json({
      cityLabel: meta.cityLabel,
      iataCode: entry.iataCode,
      imageUrl: entry.imageUrl,
      landmarkTitle: entry.landmarkTitle,
    });
  } catch (error) {
    console.error('Landmark lookup error:', error);
    res.status(500).json({ error: 'Unable to load destination landmark.' });
  }
});

// Personal data export (JSON)
app.get('/api/me/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ws = await loadUserWorkspace(req.authUser!);
    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'user.data_exported',
      targetType: 'user',
      targetId: String(req.authUser!.id),
      details: 'Exported personal CrewLife data archive (JSON).',
    });

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="crewlife-personal-data.json"');
    res.send(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          profile: ws.user,
          expenses: ws.expenses,
          income: ws.income,
          budgets: ws.budgets,
          savingsGoals: ws.savingsGoals,
          savingsContributions: ws.savingsContributions,
          trips: ws.trips,
          calendarEvents: ws.calendarEvents,
          recurringCommitments: ws.recurringCommitments,
          notes: ws.notes,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    console.error('Data export failed:', error);
    res.status(500).json({ error: 'Unable to export personal data.' });
  }
});

// Account deletion (cascades user's personal records)
app.delete('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const email = req.authUser!.email;
    await db.insert(auditLogs).values({
      actorUserId: null,
      actorEmail: email,
      action: 'user.account_deleted',
      targetType: 'user',
      targetId: String(userId),
      details: 'User permanently deleted their CrewLife account and personal financial records.',
    });
    await db.delete(users).where(eq(users.id, userId));
    res.json({ ok: true });
  } catch (error) {
    console.error('Account deletion failed:', error);
    res.status(500).json({ error: 'Unable to delete account.' });
  }
});

// --- Expenses CRUD & CSV Export ---
app.post('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = expenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense input.' });
      return;
    }
    const user = req.authUser!;
    const data = parsed.data;

    if (data.tripId) {
      const [ownedTrip] = await db
        .select({ id: trips.id })
        .from(trips)
        .where(and(eq(trips.id, data.tripId), eq(trips.userId, user.id)))
        .limit(1);
      if (!ownedTrip) {
        res.status(400).json({ error: 'Selected trip not found.' });
        return;
      }
    }

    const rateInfo = await resolveExchangeRate(
      user.id,
      data.currency,
      user.preferredCurrency,
      data.manualExchangeRate,
    );
    const amountHome = convertCurrency(data.amount, rateInfo.rate);

    const [created] = await db
      .insert(expenses)
      .values({
        userId: user.id,
        title: data.title,
        amountOriginal: data.amount,
        currencyOriginal: data.currency,
        exchangeRate: rateInfo.rate,
        rateSource: rateInfo.source,
        rateTimestamp: rateInfo.timestamp,
        amountHome,
        homeCurrency: user.preferredCurrency,
        categoryId: data.categoryId ?? null,
        categoryName: data.categoryName || 'Other',
        expenseDate: data.expenseDate,
        merchant: data.merchant,
        paymentMethod: data.paymentMethod,
        notes: data.notes,
        tripId: data.tripId ?? null,
        isRecurring: data.isRecurring,
        recurringInterval: data.isRecurring ? data.recurringInterval || 'monthly' : '',
      })
      .returning();

    res.status(201).json({ expense: created });
  } catch (error) {
    console.error('Create expense error:', error);
    const msg = error instanceof Error ? error.message : 'Unable to save expense.';
    res.status(500).json({ error: msg });
  }
});

app.patch('/api/expenses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid expense ID.' });
      return;
    }
    const parsed = expenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense data.' });
      return;
    }
    const user = req.authUser!;
    const data = parsed.data;

    const [existing] = await db
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, id), eq(expenses.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }

    // Preserve historical rate if currency & manual override haven't changed
    let exchangeRate = existing.exchangeRate;
    let rateSource = existing.rateSource;
    let rateTimestamp = existing.rateTimestamp;
    let homeCurrency = existing.homeCurrency;

    if (data.manualExchangeRate || data.currency !== existing.currencyOriginal) {
      const rateInfo = await resolveExchangeRate(
        user.id,
        data.currency,
        user.preferredCurrency,
        data.manualExchangeRate,
      );
      exchangeRate = rateInfo.rate;
      rateSource = rateInfo.source;
      rateTimestamp = rateInfo.timestamp;
      homeCurrency = user.preferredCurrency;
    }

    const amountHome = convertCurrency(data.amount, exchangeRate);

    const [updated] = await db
      .update(expenses)
      .set({
        title: data.title,
        amountOriginal: data.amount,
        currencyOriginal: data.currency,
        exchangeRate,
        rateSource,
        rateTimestamp,
        amountHome,
        homeCurrency,
        categoryId: data.categoryId ?? null,
        categoryName: data.categoryName || 'Other',
        expenseDate: data.expenseDate,
        merchant: data.merchant,
        paymentMethod: data.paymentMethod,
        notes: data.notes,
        tripId: data.tripId ?? null,
        isRecurring: data.isRecurring,
        recurringInterval: data.isRecurring ? data.recurringInterval || 'monthly' : '',
        updatedAt: new Date(),
      })
      .where(and(eq(expenses.id, id), eq(expenses.userId, user.id)))
      .returning();

    res.json({ expense: updated });
  } catch (error) {
    console.error('Update expense error:', error);
    res.status(500).json({ error: 'Unable to update expense.' });
  }
});

app.delete('/api/expenses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await db
      .delete(expenses)
      .where(and(eq(expenses.id, id), eq(expenses.userId, req.authUser!.id)))
      .returning({ id: expenses.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete expense error:', error);
    res.status(500).json({ error: 'Unable to delete expense.' });
  }
});

app.get('/api/expenses/export.csv', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(expenses)
      .where(eq(expenses.userId, req.authUser!.id))
      .orderBy(desc(expenses.expenseDate));

    const csv = buildCsv(
      [
        'Date',
        'Title',
        'Category',
        'Original Amount',
        'Original Currency',
        'Exchange Rate',
        'Rate Source',
        'Converted Amount',
        'Home Currency',
        'Merchant',
        'Payment Method',
        'Recurring',
        'Notes',
      ],
      rows.map((r) => [
        r.expenseDate,
        r.title,
        r.categoryName,
        r.amountOriginal,
        r.currencyOriginal,
        r.exchangeRate,
        r.rateSource,
        r.amountHome,
        r.homeCurrency,
        r.merchant,
        r.paymentMethod,
        r.isRecurring ? r.recurringInterval || 'yes' : 'no',
        r.notes,
      ]),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="crewlife-expenses.csv"');
    res.send(csv);
  } catch (error) {
    console.error('Expense CSV export error:', error);
    res.status(500).json({ error: 'Unable to export expenses CSV.' });
  }
});

// --- Income CRUD & CSV Export ---
app.post('/api/income', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = incomeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid income input.' });
      return;
    }
    const user = req.authUser!;
    const data = parsed.data;
    const rateInfo = await resolveExchangeRate(
      user.id,
      data.currency,
      user.preferredCurrency,
      data.manualExchangeRate,
    );
    const amountHome = convertCurrency(data.amount, rateInfo.rate);

    const [created] = await db
      .insert(income)
      .values({
        userId: user.id,
        title: data.title,
        source: data.source,
        categoryId: data.categoryId ?? null,
        categoryName: data.categoryName || 'Basic salary',
        status: data.status,
        amountOriginal: data.amount,
        currencyOriginal: data.currency,
        exchangeRate: rateInfo.rate,
        rateSource: rateInfo.source,
        rateTimestamp: rateInfo.timestamp,
        amountHome,
        homeCurrency: user.preferredCurrency,
        incomeDate: data.incomeDate,
        notes: data.notes,
      })
      .returning();

    res.status(201).json({ income: created });
  } catch (error) {
    console.error('Create income error:', error);
    res.status(500).json({ error: 'Unable to save income record.' });
  }
});

app.patch('/api/income/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = incomeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid income data.' });
      return;
    }
    const user = req.authUser!;
    const data = parsed.data;

    const [existing] = await db
      .select()
      .from(income)
      .where(and(eq(income.id, id), eq(income.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Income record not found.' });
      return;
    }

    let exchangeRate = existing.exchangeRate;
    let rateSource = existing.rateSource;
    let rateTimestamp = existing.rateTimestamp;
    let homeCurrency = existing.homeCurrency;

    if (data.manualExchangeRate || data.currency !== existing.currencyOriginal) {
      const rateInfo = await resolveExchangeRate(
        user.id,
        data.currency,
        user.preferredCurrency,
        data.manualExchangeRate,
      );
      exchangeRate = rateInfo.rate;
      rateSource = rateInfo.source;
      rateTimestamp = rateInfo.timestamp;
      homeCurrency = user.preferredCurrency;
    }

    const amountHome = convertCurrency(data.amount, exchangeRate);

    const [updated] = await db
      .update(income)
      .set({
        title: data.title,
        source: data.source,
        categoryId: data.categoryId ?? null,
        categoryName: data.categoryName || 'Basic salary',
        status: data.status,
        amountOriginal: data.amount,
        currencyOriginal: data.currency,
        exchangeRate,
        rateSource,
        rateTimestamp,
        amountHome,
        homeCurrency,
        incomeDate: data.incomeDate,
        notes: data.notes,
        updatedAt: new Date(),
      })
      .where(and(eq(income.id, id), eq(income.userId, user.id)))
      .returning();

    res.json({ income: updated });
  } catch (error) {
    console.error('Update income error:', error);
    res.status(500).json({ error: 'Unable to update income record.' });
  }
});

app.delete('/api/income/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await db
      .delete(income)
      .where(and(eq(income.id, id), eq(income.userId, req.authUser!.id)))
      .returning({ id: income.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Income record not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete income error:', error);
    res.status(500).json({ error: 'Unable to delete income record.' });
  }
});

app.get('/api/income/export.csv', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(income)
      .where(eq(income.userId, req.authUser!.id))
      .orderBy(desc(income.incomeDate));

    const csv = buildCsv(
      ['Date', 'Title', 'Category', 'Source', 'Status', 'Original Amount', 'Original Currency', 'Exchange Rate', 'Converted Amount', 'Home Currency', 'Notes'],
      rows.map((r) => [
        r.incomeDate,
        r.title,
        r.categoryName,
        r.source,
        r.status,
        r.amountOriginal,
        r.currencyOriginal,
        r.exchangeRate,
        r.amountHome,
        r.homeCurrency,
        r.notes,
      ]),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="crewlife-income.csv"');
    res.send(csv);
  } catch (error) {
    console.error('Income CSV export error:', error);
    res.status(500).json({ error: 'Unable to export income CSV.' });
  }
});

// --- Budgets CRUD ---
app.post('/api/budgets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = budgetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid budget data.' });
      return;
    }
    const [created] = await db
      .insert(budgets)
      .values({ ...parsed.data, userId: req.authUser!.id })
      .returning();
    res.status(201).json({ budget: created });
  } catch (error) {
    console.error('Create budget error:', error);
    res.status(500).json({ error: 'Unable to create budget.' });
  }
});

app.patch('/api/budgets/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = budgetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid budget data.' });
      return;
    }
    const [updated] = await db
      .update(budgets)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(budgets.id, id), eq(budgets.userId, req.authUser!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Budget not found.' });
      return;
    }
    res.json({ budget: updated });
  } catch (error) {
    console.error('Update budget error:', error);
    res.status(500).json({ error: 'Unable to update budget.' });
  }
});

app.delete('/api/budgets/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(budgets).where(and(eq(budgets.id, id), eq(budgets.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete budget error:', error);
    res.status(500).json({ error: 'Unable to delete budget.' });
  }
});

// --- Savings Goals & Contributions ---
app.post('/api/savings-goals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = savingsGoalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid savings goal.' });
      return;
    }
    const [created] = await db
      .insert(savingsGoals)
      .values({ ...parsed.data, userId: req.authUser!.id })
      .returning();
    res.status(201).json({ goal: created });
  } catch (error) {
    console.error('Create savings goal error:', error);
    res.status(500).json({ error: 'Unable to create savings goal.' });
  }
});

app.patch('/api/savings-goals/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = savingsGoalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid savings goal.' });
      return;
    }
    const [updated] = await db
      .update(savingsGoals)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, req.authUser!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }
    res.json({ goal: updated });
  } catch (error) {
    console.error('Update savings goal error:', error);
    res.status(500).json({ error: 'Unable to update savings goal.' });
  }
});

app.delete('/api/savings-goals/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(savingsGoals)
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete savings goal error:', error);
    res.status(500).json({ error: 'Unable to delete savings goal.' });
  }
});

app.post('/api/savings-goals/:id/contributions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const goalId = Number(req.params.id);
    const parsed = savingsContributionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contribution.' });
      return;
    }
    const user = req.authUser!;
    const [goal] = await db
      .select()
      .from(savingsGoals)
      .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, user.id)))
      .limit(1);
    if (!goal) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }

    const rateInfo = await resolveExchangeRate(
      user.id,
      parsed.data.currency,
      goal.currency,
      parsed.data.manualExchangeRate,
    );
    const amountGoalCurrency = convertCurrency(parsed.data.amount, rateInfo.rate);
    const newBalance = addMoney(goal.currentAmount, amountGoalCurrency);

    const result = await db.transaction(async (tx) => {
      const [contribution] = await tx
        .insert(savingsContributions)
        .values({
          userId: user.id,
          goalId,
          amount: parsed.data.amount,
          currency: parsed.data.currency,
          amountGoalCurrency,
          exchangeRate: rateInfo.rate,
          contributionDate: parsed.data.contributionDate,
          notes: parsed.data.notes,
        })
        .returning();

      const [updatedGoal] = await tx
        .update(savingsGoals)
        .set({ currentAmount: newBalance, updatedAt: new Date() })
        .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, user.id)))
        .returning();

      return { contribution, goal: updatedGoal };
    });

    res.status(201).json(result);
  } catch (error) {
    console.error('Contribution error:', error);
    res.status(500).json({ error: 'Unable to record contribution.' });
  }
});

// --- Trips CRUD ---
app.post('/api/trips', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = tripSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip details.' });
      return;
    }
    if (parsed.data.returnDate < parsed.data.departureDate) {
      res.status(400).json({ error: 'Return date cannot be earlier than departure date.' });
      return;
    }
    const user = req.authUser!;
    const rateInfo = await resolveExchangeRate(user.id, parsed.data.currency, user.preferredCurrency);
    const estimatedBudgetHome = convertCurrency(parsed.data.estimatedBudget, rateInfo.rate);

    const [created] = await db
      .insert(trips)
      .values({
        userId: user.id,
        ...parsed.data,
        estimatedBudgetHome,
        homeCurrency: user.preferredCurrency,
      })
      .returning();

    res.status(201).json({ trip: created });
  } catch (error) {
    console.error('Create trip error:', error);
    res.status(500).json({ error: 'Unable to create trip.' });
  }
});

app.patch('/api/trips/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = tripSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip details.' });
      return;
    }
    if (parsed.data.returnDate < parsed.data.departureDate) {
      res.status(400).json({ error: 'Return date cannot be earlier than departure date.' });
      return;
    }
    const user = req.authUser!;
    const rateInfo = await resolveExchangeRate(user.id, parsed.data.currency, user.preferredCurrency);
    const estimatedBudgetHome = convertCurrency(parsed.data.estimatedBudget, rateInfo.rate);

    const [updated] = await db
      .update(trips)
      .set({
        ...parsed.data,
        estimatedBudgetHome,
        homeCurrency: user.preferredCurrency,
        updatedAt: new Date(),
      })
      .where(and(eq(trips.id, id), eq(trips.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ trip: updated });
  } catch (error) {
    console.error('Update trip error:', error);
    res.status(500).json({ error: 'Unable to update trip.' });
  }
});

app.delete('/api/trips/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(trips).where(and(eq(trips.id, id), eq(trips.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete trip error:', error);
    res.status(500).json({ error: 'Unable to delete trip.' });
  }
});

// --- Calendar Events CRUD ---
app.post('/api/calendar-events', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = calendarEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid event data.' });
      return;
    }
    const startAt = new Date(parsed.data.startAt);
    const endAt = new Date(parsed.data.endAt);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      res.status(400).json({ error: 'Invalid date/time format.' });
      return;
    }

    const [created] = await db
      .insert(calendarEvents)
      .values({
        userId: req.authUser!.id,
        title: parsed.data.title,
        eventType: parsed.data.eventType,
        startAt,
        endAt: endAt >= startAt ? endAt : startAt,
        allDay: parsed.data.allDay,
        recurrence: parsed.data.recurrence,
        tripId: parsed.data.tripId ?? null,
        notes: parsed.data.notes,
      })
      .returning();

    res.status(201).json({ event: created });
  } catch (error) {
    console.error('Create calendar event error:', error);
    res.status(500).json({ error: 'Unable to save calendar event.' });
  }
});

app.patch('/api/calendar-events/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = calendarEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid event data.' });
      return;
    }
    const startAt = new Date(parsed.data.startAt);
    const endAt = new Date(parsed.data.endAt);

    const [updated] = await db
      .update(calendarEvents)
      .set({
        title: parsed.data.title,
        eventType: parsed.data.eventType,
        startAt,
        endAt: endAt >= startAt ? endAt : startAt,
        allDay: parsed.data.allDay,
        recurrence: parsed.data.recurrence,
        tripId: parsed.data.tripId ?? null,
        notes: parsed.data.notes,
      })
      .where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, req.authUser!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    res.json({ event: updated });
  } catch (error) {
    console.error('Update calendar event error:', error);
    res.status(500).json({ error: 'Unable to update calendar event.' });
  }
});

app.delete('/api/calendar-events/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(calendarEvents)
      .where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete calendar event error:', error);
    res.status(500).json({ error: 'Unable to delete event.' });
  }
});

// --- Recurring Commitments CRUD ---
app.post('/api/commitments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = recurringCommitmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid commitment.' });
      return;
    }
    const user = req.authUser!;
    const rateInfo = await resolveExchangeRate(user.id, parsed.data.currency, user.preferredCurrency);
    const amountHome = convertCurrency(parsed.data.amount, rateInfo.rate);

    const [created] = await db
      .insert(recurringCommitments)
      .values({
        userId: user.id,
        ...parsed.data,
        amountHome,
        homeCurrency: user.preferredCurrency,
      })
      .returning();

    res.status(201).json({ commitment: created });
  } catch (error) {
    console.error('Create commitment error:', error);
    res.status(500).json({ error: 'Unable to save recurring commitment.' });
  }
});

app.patch('/api/commitments/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = recurringCommitmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid commitment.' });
      return;
    }
    const user = req.authUser!;
    const rateInfo = await resolveExchangeRate(user.id, parsed.data.currency, user.preferredCurrency);
    const amountHome = convertCurrency(parsed.data.amount, rateInfo.rate);

    const [updated] = await db
      .update(recurringCommitments)
      .set({
        ...parsed.data,
        amountHome,
        homeCurrency: user.preferredCurrency,
      })
      .where(and(eq(recurringCommitments.id, id), eq(recurringCommitments.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Commitment not found.' });
      return;
    }
    res.json({ commitment: updated });
  } catch (error) {
    console.error('Update commitment error:', error);
    res.status(500).json({ error: 'Unable to update commitment.' });
  }
});

app.delete('/api/commitments/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(recurringCommitments)
      .where(and(eq(recurringCommitments.id, id), eq(recurringCommitments.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete commitment error:', error);
    res.status(500).json({ error: 'Unable to delete commitment.' });
  }
});

// --- Custom Categories ---
app.post('/api/categories/expense', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = categoryCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid name.' });
      return;
    }
    const [created] = await db
      .insert(expenseCategories)
      .values({ userId: req.authUser!.id, name: parsed.data.name, isSystem: false, isEnabled: true })
      .returning();
    res.status(201).json({ category: created });
  } catch (error) {
    console.error('Add custom expense category error:', error);
    res.status(500).json({ error: 'Unable to create category.' });
  }
});

app.delete('/api/categories/expense/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(expenseCategories)
      .where(and(eq(expenseCategories.id, id), eq(expenseCategories.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete custom expense category error:', error);
    res.status(500).json({ error: 'Unable to delete category.' });
  }
});

app.post('/api/categories/income', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = categoryCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid name.' });
      return;
    }
    const [created] = await db
      .insert(incomeCategories)
      .values({ userId: req.authUser!.id, name: parsed.data.name, isSystem: false, isEnabled: true })
      .returning();
    res.status(201).json({ category: created });
  } catch (error) {
    console.error('Add custom income category error:', error);
    res.status(500).json({ error: 'Unable to create category.' });
  }
});

app.delete('/api/categories/income/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(incomeCategories)
      .where(and(eq(incomeCategories.id, id), eq(incomeCategories.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete custom income category error:', error);
    res.status(500).json({ error: 'Unable to delete category.' });
  }
});

// --- Manual Exchange Rate Overrides ---
app.post('/api/exchange-rates', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = exchangeRateOverrideSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid rate.' });
      return;
    }
    if (parsed.data.baseCurrency === parsed.data.targetCurrency) {
      res.status(400).json({ error: 'Base and target currencies must be different.' });
      return;
    }

    const [created] = await db
      .insert(exchangeRates)
      .values({
        userId: req.authUser!.id,
        baseCurrency: parsed.data.baseCurrency,
        targetCurrency: parsed.data.targetCurrency,
        rate: parsed.data.rate,
        source: parsed.data.source,
        isManual: true,
        effectiveAt: new Date(),
      })
      .returning();

    res.status(201).json({ rate: created });
  } catch (error) {
    console.error('Create exchange rate override error:', error);
    res.status(500).json({ error: 'Unable to save exchange rate.' });
  }
});

// Live USD reference exchange rates (cached server-side; falls back cleanly to PostgreSQL)
app.get('/api/exchange-rates/usd', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const forceRefresh = req.query.refresh === '1';
    const [live, persisted] = await Promise.all([
      getLiveUsdRates(forceRefresh),
      listEffectiveRates(user.id),
    ]);

    const enabledCurrencies = await db
      .select({ code: currencies.code })
      .from(currencies)
      .where(eq(currencies.isEnabled, true));
    const allowedCodes = new Set(enabledCurrencies.map((c) => c.code));

    const filteredLive: Record<string, string> | null = live
      ? Object.fromEntries(
          Object.entries(live.rates).filter(([code]) => allowedCodes.has(code)),
        )
      : null;

    res.json({
      baseCurrency: 'USD',
      preferredCurrency: user.preferredCurrency,
      isLive: Boolean(live),
      source: live?.source ?? 'CrewLife Reference Rate (Updateable)',
      updatedAt: live?.updatedAt ?? new Date().toISOString(),
      liveRates: filteredLive,
      persistedRates: persisted,
    });
  } catch (error) {
    console.error('Fetch USD rates error:', error);
    res.status(500).json({ error: 'Unable to load exchange rates.' });
  }
});

// --- Notifications ---
app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark all notifications read error:', error);
    res.status(500).json({ error: 'Unable to update notifications.' });
  }
});

app.delete('/api/notifications/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete notification error:', error);
    res.status(500).json({ error: 'Unable to delete notification.' });
  }
});

// --- CrewLife AI Assistant (Private conversations + explicit confirmation cards) ---
app.get('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.userId, req.authUser!.id))
      .orderBy(desc(aiConversations.updatedAt));
    res.json({ conversations: rows });
  } catch (error) {
    console.error('List AI conversations error:', error);
    res.status(500).json({ error: 'Unable to load conversations.' });
  }
});

app.post('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const title = String(req.body?.title || 'New conversation').trim().slice(0, 80) || 'New conversation';
    const [created] = await db
      .insert(aiConversations)
      .values({ userId: req.authUser!.id, title })
      .returning();
    res.status(201).json({ conversation: created });
  } catch (error) {
    console.error('Create AI conversation error:', error);
    res.status(500).json({ error: 'Unable to create conversation.' });
  }
});

app.delete('/api/ai/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(aiConversations)
      .where(and(eq(aiConversations.id, id), eq(aiConversations.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete AI conversation error:', error);
    res.status(500).json({ error: 'Unable to delete conversation.' });
  }
});

app.get('/api/ai/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const [conv] = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.id, convId), eq(aiConversations.userId, req.authUser!.id)))
      .limit(1);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const msgs = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, convId), eq(aiMessages.userId, req.authUser!.id)))
      .orderBy(asc(aiMessages.createdAt));

    res.json({ messages: msgs });
  } catch (error) {
    console.error('Load AI messages error:', error);
    res.status(500).json({ error: 'Unable to load messages.' });
  }
});

const aiMessageInputSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a message.').max(1500),
});

app.post('/api/ai/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const convId = Number(req.params.id);
  try {
    const parsed = aiMessageInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message.' });
      return;
    }

    const [conv] = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.id, convId), eq(aiConversations.userId, user.id)))
      .limit(1);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    // Check admin-configured AI limits
    const [aiSetting] = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, 'ai_config'))
      .limit(1);
    const aiCfg = (aiSetting?.value ?? {}) as {
      enabled?: boolean;
      model?: string;
      dailyMessageLimitPerUser?: number;
    };

    if (aiCfg.enabled === false) {
      res.status(503).json({ error: 'CrewLife AI is currently paused by an administrator.' });
      return;
    }

    const limit = Number(aiCfg.dailyMessageLimitPerUser || 100);
    const usedToday = await getUserAiUsageCountToday(user.id);
    if (usedToday >= limit) {
      await db.insert(aiUsageRecords).values({
        userId: user.id,
        model: aiCfg.model || 'gemini-helium',
        feature: 'assistant',
        status: 'rate_limited',
        errorCode: 'DAILY_LIMIT',
      });
      res.status(429).json({ error: 'Daily AI assistant limit reached. Please try again tomorrow.' });
      return;
    }

    // Persist user message
    const [userMsg] = await db
      .insert(aiMessages)
      .values({
        conversationId: convId,
        userId: user.id,
        role: 'user',
        content: parsed.data.message,
      })
      .returning();

    // Update conversation title if first message
    if (conv.title === 'New conversation') {
      await db
        .update(aiConversations)
        .set({
          title: parsed.data.message.slice(0, 56),
          updatedAt: new Date(),
        })
        .where(eq(aiConversations.id, convId));
    } else {
      await db
        .update(aiConversations)
        .set({ updatedAt: new Date() })
        .where(eq(aiConversations.id, convId));
    }

    const priorMsgs = await db
      .select({ role: aiMessages.role, content: aiMessages.content })
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, convId), eq(aiMessages.userId, user.id)))
      .orderBy(asc(aiMessages.createdAt));

    const context = await buildAIContextForUser(user);
    const historyForModel = priorMsgs
      .slice(0, -1)
      .map((m) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: m.content,
      }));

    const aiResponse = await runCrewLifeAssistant(
      parsed.data.message,
      historyForModel,
      context,
      aiCfg.model || 'gemini-helium',
    );

    const [assistantMsg] = await db
      .insert(aiMessages)
      .values({
        conversationId: convId,
        userId: user.id,
        role: 'assistant',
        content: aiResponse.reply,
        proposedAction: aiResponse.proposedAction,
        actionStatus: aiResponse.proposedAction ? 'pending' : null,
      })
      .returning();

    await db.insert(aiUsageRecords).values({
      userId: user.id,
      model: aiResponse.model,
      feature: aiResponse.proposedAction ? aiResponse.proposedAction.type : 'assistant',
      status: 'ok',
      latencyMs: aiResponse.latencyMs,
    });

    res.status(201).json({ userMessage: userMsg, assistantMessage: assistantMsg });
  } catch (error) {
    console.error('AI assistant error:', error);
    await db
      .insert(aiUsageRecords)
      .values({
        userId: user.id,
        model: 'gemini-helium',
        feature: 'assistant',
        status: 'error',
        errorCode: error instanceof Error ? error.name : 'AI_ERROR',
      })
      .catch(() => {});
    const message = error instanceof Error ? error.message : 'CrewLife AI could not process your request.';
    res.status(502).json({ error: message });
  }
});

// Explicit confirmation step: AI NEVER silently writes to the database!
app.post('/api/ai/messages/:id/confirm', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const msgId = Number(req.params.id);

    const [msg] = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.id, msgId), eq(aiMessages.userId, user.id)))
      .limit(1);
    if (!msg || !msg.proposedAction || msg.actionStatus !== 'pending') {
      res.status(400).json({ error: 'This proposed action is no longer pending.' });
      return;
    }

    // Allow user edits passed from confirmation card, strictly re-validated with Zod
    const candidate = req.body?.action ?? msg.proposedAction;
    const parsed = aiProposedActionSchema.safeParse(candidate);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid action payload.' });
      return;
    }

    const action = parsed.data;
    let createdRecord: unknown = null;

    if (action.type === 'create_expense') {
      const rateInfo = await resolveExchangeRate(user.id, action.currency, user.preferredCurrency);
      const amountHome = convertCurrency(action.amount, rateInfo.rate);
      const [row] = await db
        .insert(expenses)
        .values({
          userId: user.id,
          title: action.title,
          amountOriginal: action.amount,
          currencyOriginal: action.currency,
          exchangeRate: rateInfo.rate,
          rateSource: rateInfo.source,
          rateTimestamp: rateInfo.timestamp,
          amountHome,
          homeCurrency: user.preferredCurrency,
          categoryName: action.categoryName,
          expenseDate: action.expenseDate,
          merchant: action.merchant ?? '',
          notes: action.notes ?? '',
        })
        .returning();
      createdRecord = row;
    } else if (action.type === 'create_income') {
      const rateInfo = await resolveExchangeRate(user.id, action.currency, user.preferredCurrency);
      const amountHome = convertCurrency(action.amount, rateInfo.rate);
      const [row] = await db
        .insert(income)
        .values({
          userId: user.id,
          title: action.title,
          source: action.source ?? '',
          categoryName: action.categoryName,
          status: action.status,
          amountOriginal: action.amount,
          currencyOriginal: action.currency,
          exchangeRate: rateInfo.rate,
          rateSource: rateInfo.source,
          rateTimestamp: rateInfo.timestamp,
          amountHome,
          homeCurrency: user.preferredCurrency,
          incomeDate: action.incomeDate,
          notes: action.notes ?? '',
        })
        .returning();
      createdRecord = row;
    } else if (action.type === 'create_trip') {
      const rateInfo = await resolveExchangeRate(user.id, action.currency, user.preferredCurrency);
      const estimatedBudgetHome = convertCurrency(action.estimatedBudget, rateInfo.rate);
      const [row] = await db
        .insert(trips)
        .values({
          userId: user.id,
          name: action.name,
          destination: action.destination,
          departureDate: action.departureDate,
          returnDate: action.returnDate >= action.departureDate ? action.returnDate : action.departureDate,
          purpose: action.purpose ?? 'Leisure',
          estimatedBudget: action.estimatedBudget,
          currency: action.currency,
          estimatedBudgetHome,
          homeCurrency: user.preferredCurrency,
          notes: action.notes ?? '',
        })
        .returning();
      createdRecord = row;
    } else if (action.type === 'create_savings_goal') {
      const [row] = await db
        .insert(savingsGoals)
        .values({
          userId: user.id,
          name: action.name,
          goalType: action.goalType ?? 'General savings',
          targetAmount: action.targetAmount,
          currentAmount: '0.0000',
          currency: action.currency,
          targetDate: action.targetDate,
          contributionFrequency: action.contributionFrequency,
          notes: action.notes ?? '',
        })
        .returning();
      createdRecord = row;
    } else if (action.type === 'save_note') {
      const [row] = await db
        .insert(notes)
        .values({
          userId: user.id,
          title: action.title,
          content: action.content,
          category: action.category ?? 'general',
          source: 'ai',
        })
        .returning();
      createdRecord = row;
    }

    await db
      .update(aiMessages)
      .set({ actionStatus: 'confirmed', proposedAction: action })
      .where(and(eq(aiMessages.id, msgId), eq(aiMessages.userId, user.id)));

    res.json({ ok: true, actionStatus: 'confirmed', record: createdRecord });
  } catch (error) {
    console.error('AI action confirmation error:', error);
    res.status(500).json({ error: 'Unable to save confirmed record.' });
  }
});

app.post('/api/ai/messages/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const msgId = Number(req.params.id);
    await db
      .update(aiMessages)
      .set({ actionStatus: 'cancelled' })
      .where(and(eq(aiMessages.id, msgId), eq(aiMessages.userId, req.authUser!.id)));
    res.json({ ok: true, actionStatus: 'cancelled' });
  } catch (error) {
    console.error('AI action cancel error:', error);
    res.status(500).json({ error: 'Unable to cancel action.' });
  }
});

// --- CrewLife Voice Speech Synthesis (TTS) ---
app.post('/api/ai/speak', requireAuth, async (req: AuthRequest, res) => {
  const user = req.authUser!;
  try {
    const parsed = speakTextSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid text for speech.' });
      return;
    }

    const [aiSetting] = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, 'ai_config'))
      .limit(1);
    const aiCfg = (aiSetting?.value ?? {}) as {
      enabled?: boolean;
      dailyMessageLimitPerUser?: number;
    };

    if (aiCfg.enabled === false) {
      res.status(503).json({ error: 'CrewLife voice tools are currently paused by an administrator.' });
      return;
    }

    const result = await synthesizeCrewLifeSpeech(parsed.data.text, parsed.data.voice);

    await db.insert(aiUsageRecords).values({
      userId: user.id,
      model: result.model,
      feature: 'voice_speak',
      status: 'ok',
      latencyMs: result.latencyMs,
    });

    res.json({
      audioBase64: result.audioBase64,
      mimeType: result.mimeType,
    });
  } catch (error) {
    console.error('Speech synthesis error:', error);
    await db
      .insert(aiUsageRecords)
      .values({
        userId: user.id,
        model: 'gemini-3.8-flash-lite-tts',
        feature: 'voice_speak',
        status: 'error',
        errorCode: error instanceof Error ? error.name : 'TTS_ERROR',
      })
      .catch(() => {});
    const message =
      error instanceof Error ? error.message : 'Unable to generate spoken audio right now.';
    res.status(502).json({ error: message });
  }
});

// --- Personal Voice & Text Notes CRUD (strictly user-scoped) ---
app.get('/api/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notes)
      .where(eq(notes.userId, req.authUser!.id))
      .orderBy(desc(notes.updatedAt), desc(notes.id));
    res.json({ notes: rows });
  } catch (error) {
    console.error('List notes error:', error);
    res.status(500).json({ error: 'Unable to load your notes.' });
  }
});

app.post('/api/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = noteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid note data.' });
      return;
    }
    const [created] = await db
      .insert(notes)
      .values({
        userId: req.authUser!.id,
        title: parsed.data.title,
        content: parsed.data.content,
        category: parsed.data.category,
        source: parsed.data.source,
      })
      .returning();
    res.status(201).json({ note: created });
  } catch (error) {
    console.error('Create note error:', error);
    res.status(500).json({ error: 'Unable to save note.' });
  }
});

app.patch('/api/notes/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid note ID.' });
      return;
    }
    const parsed = noteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid note data.' });
      return;
    }
    const [updated] = await db
      .update(notes)
      .set({
        title: parsed.data.title,
        content: parsed.data.content,
        category: parsed.data.category,
        source: parsed.data.source,
        updatedAt: new Date(),
      })
      .where(and(eq(notes.id, id), eq(notes.userId, req.authUser!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ note: updated });
  } catch (error) {
    console.error('Update note error:', error);
    res.status(500).json({ error: 'Unable to update note.' });
  }
});

app.delete('/api/notes/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid note ID.' });
      return;
    }
    const deleted = await db
      .delete(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, req.authUser!.id)))
      .returning({ id: notes.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete note error:', error);
    res.status(500).json({ error: 'Unable to delete note.' });
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Start Vite middleware in development, static dist in production
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  const port = Number(process.env['PORT'] || 3000);
  const httpServer = http.createServer(app);

  if (!isProd) {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(vitePkg);
    const disableHmr = process.env['DISABLE_HMR'] === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`CrewLife server listening on http://0.0.0.0:${port}`);
  });
}

if (!process.env['VERCEL']) {
  startServer().catch((err) => {
    console.error('Fatal server startup error:', err);
    process.exit(1);
  });
}

export { app };
export default app;
