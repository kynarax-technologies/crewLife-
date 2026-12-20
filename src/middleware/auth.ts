import type { Request, Response, NextFunction } from 'express';
import { eq, sql } from 'drizzle-orm';
import {
  adminAuth,
  AuthConfigError,
  AuthServiceUnavailableError,
  AuthTokenError,
} from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { auditLogs, roles, users } from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'admin' | 'user';
  status: string;
  country: string;
  preferredCurrency: string;
  timezone: string;
  aviationProfession: string;
  airline: string;
  avatarUrl: string;
  notificationPrefs: {
    billReminders: boolean;
    budgetThresholds: boolean;
    savingsReminders: boolean;
    tripReminders: boolean;
    personalEvents: boolean;
    announcements: boolean;
  };
  createdAt: Date;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  providerPicture?: string;
}

const INITIAL_ADMIN_EMAIL = (process.env['INITIAL_ADMIN_EMAIL'] || 'kynaraxtech@gmail.com')
  .trim()
  .toLowerCase();

function sanitizeProviderAvatarUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

async function resolveOrCreateDbUser(
  uid: string,
  email: string,
  displayName: string,
  providerAvatarUrl: string,
): Promise<AuthenticatedUser> {
  await ensureSeeded();

  const safeProviderAvatar = sanitizeProviderAvatarUrl(providerAvatarUrl);

  const existing = await db
    .select({
      id: users.id,
      uid: users.uid,
      email: users.email,
      fullName: users.fullName,
      roleName: roles.name,
      status: users.status,
      country: users.country,
      preferredCurrency: users.preferredCurrency,
      timezone: users.timezone,
      aviationProfession: users.aviationProfession,
      airline: users.airline,
      avatarUrl: users.avatarUrl,
      notificationPrefs: users.notificationPrefs,
      createdAt: users.createdAt,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.uid, uid))
    .limit(1);

  if (existing[0]) {
    const row = existing[0];
    const shouldBackfillAvatar = !row.avatarUrl && Boolean(safeProviderAvatar);
    const effectiveAvatar = row.avatarUrl || safeProviderAvatar;

    // Refresh lastActiveAt asynchronously without blocking; never overwrite custom avatarUrl
    db.update(users)
      .set({
        lastActiveAt: new Date(),
        email: email || row.email,
        ...(shouldBackfillAvatar ? { avatarUrl: safeProviderAvatar } : {}),
      })
      .where(eq(users.id, row.id))
      .catch((err) => console.error('Failed to update lastActiveAt:', err));

    return {
      id: row.id,
      uid: row.uid,
      email: email || row.email,
      fullName: row.fullName,
      role: row.roleName === 'admin' ? 'admin' : 'user',
      status: row.status,
      country: row.country,
      preferredCurrency: row.preferredCurrency,
      timezone: row.timezone,
      aviationProfession: row.aviationProfession,
      airline: row.airline,
      avatarUrl: effectiveAvatar,
      notificationPrefs: row.notificationPrefs,
      createdAt: row.createdAt,
    };
  }

  // Assign role for new registration: admin if matches INITIAL_ADMIN_EMAIL or if zero users exist yet
  const roleRows = await db.select().from(roles);
  const adminRole = roleRows.find((r) => r.name === 'admin');
  const userRole = roleRows.find((r) => r.name === 'user');
  if (!adminRole || !userRole) {
    throw new Error('System roles are not initialized.');
  }

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users);

  const shouldBeAdmin =
    email.trim().toLowerCase() === INITIAL_ADMIN_EMAIL || Number(count) === 0;
  const assignedRole = shouldBeAdmin ? adminRole : userRole;

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email,
      fullName: displayName || email.split('@')[0] || 'Crew Member',
      roleId: assignedRole.id,
      status: 'active',
      avatarUrl: safeProviderAvatar,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email, lastActiveAt: new Date() },
    })
    .returning();

  const created = inserted[0];

  await db
    .insert(auditLogs)
    .values({
      actorUserId: created.id,
      actorEmail: created.email,
      action: 'user.registered',
      targetType: 'user',
      targetId: String(created.id),
      details: `Account created with role ${assignedRole.name}.`,
    })
    .catch((err) => console.error('Failed to write registration audit log:', err));

  return {
    id: created.id,
    uid: created.uid,
    email: created.email,
    fullName: created.fullName,
    role: assignedRole.name === 'admin' ? 'admin' : 'user',
    status: created.status,
    country: created.country,
    preferredCurrency: created.preferredCurrency,
    timezone: created.timezone,
    aviationProfession: created.aviationProfession,
    airline: created.airline,
    avatarUrl: created.avatarUrl,
    notificationPrefs: created.notificationPrefs,
    createdAt: created.createdAt,
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error) {
    if (error instanceof AuthConfigError) {
      console.error('Authentication configuration error:', error.message);
      res.status(503).json({
        error: 'Server authentication is not configured yet. Please try again shortly.',
      });
      return;
    }
    if (error instanceof AuthServiceUnavailableError) {
      console.error('Authentication service unavailable:', error.message);
      res.status(503).json({
        error: 'Authentication verification is temporarily unavailable. Please try again shortly.',
      });
      return;
    }
    if (error instanceof AuthTokenError) {
      console.warn('Rejected invalid Firebase ID token:', error.message);
    } else {
      console.error('Token verification failed:', error);
    }
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return;
  }

  const hasVerifiedEmail = decoded.email_verified === true;
  const hasVerifiedPhone =
    typeof decoded.phone_number === 'string' && decoded.phone_number.trim().length > 0;

  if (!hasVerifiedEmail && !hasVerifiedPhone) {
    res.status(403).json({
      error: 'Please verify your email address or phone number before accessing CrewLife.',
      code: 'VERIFICATION_REQUIRED',
    });
    return;
  }

  try {
    const dbUser = await resolveOrCreateDbUser(
      decoded.uid,
      decoded.email ?? '',
      typeof decoded.name === 'string' ? decoded.name : '',
      typeof decoded.picture === 'string' ? decoded.picture : '',
    );

    if (dbUser.status !== 'active') {
      res.status(403).json({
        error: `This account is currently ${dbUser.status}. Please contact an administrator.`,
      });
      return;
    }

    const providerPic = sanitizeProviderAvatarUrl(decoded.picture);
    req.providerPicture = providerPic;
    req.authUser = dbUser;
    next();
  } catch (error) {
    console.error('Database error during authentication:', error);
    res.status(503).json({
      error: 'The CrewLife database is temporarily unavailable. Please try again shortly.',
    });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
};
