import { Router } from 'express';
import { and, asc, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  aiUsageRecords,
  announcements,
  auditLogs,
  currencies,
  expenseCategories,
  roles,
  systemSettings,
  users,
} from '../db/schema.ts';
import { requireAdmin, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { announcementSchema, categoryCreateSchema } from '../lib/validators.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

const statusUpdateSchema = z.object({
  status: z.enum(['active', 'suspended', 'deactivated']),
});

const roleUpdateSchema = z.object({
  role: z.enum(['admin', 'user']),
});

const aiSettingsSchema = z.object({
  enabled: z.boolean(),
  model: z.enum(['gemini-helium', 'gemini-3.5-flash-lite']),
  dailyMessageLimitPerUser: z.number().int().min(5).max(1000),
  requireConfirmationForWrites: z.literal(true).default(true),
});

adminRouter.get('/overview', async (_req: AuthRequest, res) => {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    // Privacy-by-design: Admin endpoints return account metadata & aggregate telemetry ONLY.
    // Private financial transactions and AI chat contents are NEVER returned here.
    const [
      userRows,
      currencyRows,
      globalCategories,
      settingsRows,
      usageRows,
      logRows,
      announcementRows,
    ] = await Promise.all([
      db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: roles.name,
          status: users.status,
          country: users.country,
          preferredCurrency: users.preferredCurrency,
          lastActiveAt: users.lastActiveAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .orderBy(desc(users.createdAt)),
      db.select().from(currencies).orderBy(asc(currencies.code)),
      db
        .select()
        .from(expenseCategories)
        .where(isNull(expenseCategories.userId))
        .orderBy(asc(expenseCategories.name)),
      db.select().from(systemSettings),
      db
        .select()
        .from(aiUsageRecords)
        .where(gte(aiUsageRecords.createdAt, thirtyDaysAgo))
        .orderBy(desc(aiUsageRecords.createdAt))
        .limit(100),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(80),
      db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(20),
    ]);

    const totalUsers = userRows.length;
    const activeUsers = userRows.filter((u) => u.status === 'active').length;
    const inactiveUsers = totalUsers - activeUsers;
    const newRegistrations7d = userRows.filter((u) => u.createdAt >= sevenDaysAgo).length;

    const aiOkCount = usageRows.filter((r) => r.status === 'ok').length;
    const aiErrorCount = usageRows.filter((r) => r.status !== 'ok').length;

    const aiSettingRow = settingsRows.find((s) => s.key === 'ai_config');

    res.json({
      stats: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        newRegistrations7d,
        aiCalls30d: usageRows.length,
        aiSuccess30d: aiOkCount,
        aiErrors30d: aiErrorCount,
      },
      users: userRows,
      currencies: currencyRows,
      globalExpenseCategories: globalCategories,
      aiConfig: aiSettingRow?.value ?? {
        enabled: true,
        model: 'gemini-helium',
        dailyMessageLimitPerUser: 100,
        requireConfirmationForWrites: true,
      },
      aiUsage: usageRows,
      auditLogs: logRows,
      announcements: announcementRows,
    });
  } catch (error) {
    console.error('Admin overview failed:', error);
    res.status(500).json({ error: 'Unable to load admin overview.' });
  }
});

adminRouter.patch('/users/:id/status', async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid status.' });
      return;
    }
    if (targetId === req.authUser!.id && parsed.data.status !== 'active') {
      res.status(400).json({ error: 'You cannot suspend or deactivate your own admin account.' });
      return;
    }

    const updated = await db
      .update(users)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(users.id, targetId))
      .returning({ id: users.id, email: users.email, status: users.status });

    if (!updated[0]) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin.user_status_changed',
      targetType: 'user',
      targetId: String(targetId),
      details: `Set account status to ${parsed.data.status} for ${updated[0].email}.`,
    });

    res.json({ user: updated[0] });
  } catch (error) {
    console.error('Failed to update user status:', error);
    res.status(500).json({ error: 'Unable to update user status.' });
  }
});

adminRouter.patch('/users/:id/role', async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const parsed = roleUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    if (targetId === req.authUser!.id && parsed.data.role !== 'admin') {
      res.status(400).json({ error: 'You cannot remove your own administrator role.' });
      return;
    }

    const [roleRow] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, parsed.data.role))
      .limit(1);
    if (!roleRow) {
      res.status(400).json({ error: 'Role not found.' });
      return;
    }

    const updated = await db
      .update(users)
      .set({ roleId: roleRow.id, updatedAt: new Date() })
      .where(eq(users.id, targetId))
      .returning({ id: users.id, email: users.email });

    if (!updated[0]) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin.user_role_changed',
      targetType: 'user',
      targetId: String(targetId),
      details: `Assigned role ${parsed.data.role} to ${updated[0].email}.`,
    });

    res.json({ ok: true, role: parsed.data.role });
  } catch (error) {
    console.error('Failed to update user role:', error);
    res.status(500).json({ error: 'Unable to update user role.' });
  }
});

adminRouter.patch('/currencies/:code', async (req: AuthRequest, res) => {
  try {
    const code = String(req.params.code).toUpperCase();
    const isEnabled = Boolean(req.body?.isEnabled);

    const updated = await db
      .update(currencies)
      .set({ isEnabled })
      .where(eq(currencies.code, code))
      .returning();

    if (!updated[0]) {
      res.status(404).json({ error: 'Currency not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin.currency_updated',
      targetType: 'currency',
      targetId: code,
      details: `${isEnabled ? 'Enabled' : 'Disabled'} currency ${code}.`,
    });

    res.json({ currency: updated[0] });
  } catch (error) {
    console.error('Failed to toggle currency:', error);
    res.status(500).json({ error: 'Unable to update currency.' });
  }
});

adminRouter.post('/categories/expense', async (req: AuthRequest, res) => {
  try {
    const parsed = categoryCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category name.' });
      return;
    }

    const [created] = await db
      .insert(expenseCategories)
      .values({ userId: null, name: parsed.data.name, isSystem: true, isEnabled: true })
      .returning();

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin.category_created',
      targetType: 'expense_category',
      targetId: String(created.id),
      details: `Added global expense category "${created.name}".`,
    });

    res.status(201).json({ category: created });
  } catch (error) {
    console.error('Failed to add global category:', error);
    res.status(500).json({ error: 'Unable to create global category.' });
  }
});

adminRouter.delete('/categories/expense/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }
    const deleted = await db
      .delete(expenseCategories)
      .where(and(eq(expenseCategories.id, id), isNull(expenseCategories.userId)))
      .returning();

    if (!deleted[0]) {
      res.status(404).json({ error: 'Global category not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin.category_deleted',
      targetType: 'expense_category',
      targetId: String(id),
      details: `Removed global expense category "${deleted[0].name}".`,
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete global category:', error);
    res.status(500).json({ error: 'Unable to delete category.' });
  }
});

adminRouter.patch('/settings/ai', async (req: AuthRequest, res) => {
  try {
    const parsed = aiSettingsSchema.safeParse({
      ...req.body,
      requireConfirmationForWrites: true,
    });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid AI configuration.' });
      return;
    }

    await db
      .insert(systemSettings)
      .values({ key: 'ai_config', value: parsed.data, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: { value: parsed.data, updatedAt: new Date() },
      });

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin.ai_config_updated',
      targetType: 'system_setting',
      targetId: 'ai_config',
      details: `Updated AI config: enabled=${parsed.data.enabled}, model=${parsed.data.model}, limit=${parsed.data.dailyMessageLimitPerUser}/day.`,
    });

    res.json({ aiConfig: parsed.data });
  } catch (error) {
    console.error('Failed to update AI settings:', error);
    res.status(500).json({ error: 'Unable to update AI configuration.' });
  }
});

adminRouter.post('/announcements', async (req: AuthRequest, res) => {
  try {
    const parsed = announcementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid announcement.' });
      return;
    }

    const [created] = await db
      .insert(announcements)
      .values({
        title: parsed.data.title,
        message: parsed.data.message,
        severity: parsed.data.severity,
        createdByUserId: req.authUser!.id,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin.announcement_published',
      targetType: 'announcement',
      targetId: String(created.id),
      details: `Published announcement "${created.title}".`,
    });

    res.status(201).json({ announcement: created });
  } catch (error) {
    console.error('Failed to publish announcement:', error);
    res.status(500).json({ error: 'Unable to publish announcement.' });
  }
});

adminRouter.delete('/announcements/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(announcements).where(eq(announcements.id, id));
    await db.insert(auditLogs).values({
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin.announcement_deleted',
      targetType: 'announcement',
      targetId: String(id),
      details: 'Deleted platform announcement.',
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete announcement:', error);
    res.status(500).json({ error: 'Unable to delete announcement.' });
  }
});

export async function getUserAiUsageCountToday(userId: number): Promise<number> {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(aiUsageRecords)
    .where(and(eq(aiUsageRecords.userId, userId), gte(aiUsageRecords.createdAt, startOfDay)));
  return Number(count);
}
