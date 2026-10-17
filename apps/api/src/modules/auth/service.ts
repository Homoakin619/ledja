import { hash, verify } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import type { Types } from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { withTransaction } from '../../lib/db.js';
import { badRequest, unauthorized } from '../../lib/errors.js';
import { passwordChangedEmail, passwordResetEmail, sendMail } from '../../lib/mailer.js';
import { generateToken, hashToken } from '../../lib/tokens.js';
import { Category, PasswordResetToken, Rule, Session, User, type UserDoc } from '../../models/index.js';
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from '../categories/defaults.js';

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must contain at least one letter and one number');

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);

// Used to keep login timing constant when the email doesn't exist.
const DUMMY_HASH = hash('not-a-real-password-just-timing');

export interface ClientContext {
  userAgent?: string;
  ip?: string;
}

export interface IssuedSession {
  refreshToken: string;
  refreshExpiresAt: Date;
}

export function publicUser(u: UserDoc) {
  return { id: String(u._id), email: u.email, name: u.name, baseCurrency: u.baseCurrency, createdAt: u.createdAt };
}

/** Seeds a new user's default categories and Nigerian-bank-aware categorisation rules. */
export async function seedDefaults(userId: Types.ObjectId, session?: import('mongoose').ClientSession) {
  const cats = await Category.insertMany(
    DEFAULT_CATEGORIES.map((c) => ({ ...c, userId })),
    { session },
  );
  const byName = new Map(cats.map((c) => [c.name, c._id]));
  await Rule.insertMany(
    DEFAULT_RULES.map((r) => ({
      userId,
      categoryId: byName.get(r.category)!,
      pattern: r.pattern,
      matchType: 'REGEX',
      direction: r.direction ?? null,
      priority: r.priority,
    })),
    { session },
  );
}

export async function register(input: { email: string; password: string; name: string }): Promise<UserDoc> {
  if (input.password.toLowerCase().includes(input.email.split('@')[0]!.toLowerCase())) {
    throw badRequest('Password must not contain your email address', 'WEAK_PASSWORD');
  }
  if (await User.exists({ email: input.email })) throw badRequest('An account with this email already exists', 'EMAIL_TAKEN');

  const passwordHash = await hash(input.password);
  return withTransaction(async (session) => {
    const [user] = await User.create([{ email: input.email, name: input.name, passwordHash }], { session });
    await seedDefaults(user!._id, session);
    return user!.toObject() as UserDoc;
  });
}

export async function login(email: string, password: string): Promise<UserDoc> {
  const user = await User.findOne({ email }).lean<UserDoc>();
  if (!user) {
    await verify(await DUMMY_HASH, password).catch(() => false);
    throw unauthorized('Incorrect email or password');
  }
  const ok = await verify(user.passwordHash, password).catch(() => false);
  if (!ok) throw unauthorized('Incorrect email or password');
  return user;
}

export async function issueSession(userId: Types.ObjectId | string, ctx: ClientContext, familyId: string = randomUUID()): Promise<IssuedSession> {
  const refreshToken = generateToken(48);
  const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  await Session.create({
    userId,
    familyId,
    tokenHash: hashToken(refreshToken),
    userAgent: ctx.userAgent?.slice(0, 255),
    ip: ctx.ip,
    expiresAt: refreshExpiresAt,
  });
  return { refreshToken, refreshExpiresAt };
}

const expired = () => unauthorized('Session expired, please sign in again');
const REUSE_GRACE_MS = 30_000;

/**
 * Rotates a refresh token. Presenting an already-revoked token means it was stolen
 * or replayed, so the entire session family is revoked.
 */
export async function rotateSession(refreshToken: string, ctx: ClientContext) {
  const tokenHash = hashToken(refreshToken);
  const session = await Session.findOne({ tokenHash }).lean();
  if (!session) throw expired();

  if (session.revokedAt) {
    // A token rotated moments ago is most likely a benign race (two tabs refreshing at once):
    // fail this request but leave the family alone. Older reuse means the token leaked.
    if (Date.now() - session.revokedAt.getTime() > REUSE_GRACE_MS) {
      await Session.updateMany({ familyId: session.familyId, revokedAt: null }, { revokedAt: new Date() });
    }
    throw expired();
  }
  if (session.expiresAt < new Date()) throw expired();

  // Atomic claim — if two refreshes race, only one wins.
  const claimed = await Session.findOneAndUpdate({ _id: session._id, revokedAt: null }, { revokedAt: new Date() });
  if (!claimed) throw expired();

  const user = await User.findById(session.userId).lean<UserDoc>();
  if (!user) throw expired();
  const issued = await issueSession(user._id, ctx, session.familyId);
  return { user, ...issued };
}

export async function revokeSession(refreshToken: string) {
  await Session.updateOne({ tokenHash: hashToken(refreshToken), revokedAt: null }, { revokedAt: new Date() });
}

export async function revokeAllSessions(userId: Types.ObjectId | string) {
  await Session.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
}

export async function requestPasswordReset(email: string) {
  const user = await User.findOne({ email }).lean<UserDoc>();
  if (!user) return; // Never reveal whether an email is registered.

  // Soft throttle: at most one reset email per minute per account.
  if (await PasswordResetToken.exists({ userId: user._id, createdAt: { $gt: new Date(Date.now() - 60_000) } })) return;

  const token = generateToken(32);
  await PasswordResetToken.updateMany({ userId: user._id, usedAt: null }, { usedAt: new Date() });
  await PasswordResetToken.create({
    userId: user._id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60_000),
  });

  const link = `${env.WEB_URL}/reset-password?token=${encodeURIComponent(token)}`;
  // Not awaited: response time must not reveal whether the email exists.
  sendMail({ to: user.email, ...passwordResetEmail(user.name, link, env.PASSWORD_RESET_TTL_MINUTES) }).catch((e) =>
    console.error('[mail] failed to send password reset email', e),
  );
}

export async function resetPassword(token: string, newPassword: string) {
  const passwordHash = await hash(newPassword);
  // Claim the token atomically so it can only ever be used once.
  const record = await PasswordResetToken.findOneAndUpdate(
    { tokenHash: hashToken(token), usedAt: null, expiresAt: { $gt: new Date() } },
    { usedAt: new Date() },
  ).lean();
  if (!record) throw badRequest('This reset link is invalid or has expired. Request a new one.', 'INVALID_RESET_TOKEN');

  const user = await User.findByIdAndUpdate(record.userId, { passwordHash }, { new: true }).lean<UserDoc>();
  await revokeAllSessions(record.userId);
  if (user) await sendMail({ to: user.email, ...passwordChangedEmail(user.name) }).catch(() => undefined);
}

export async function changePassword(userId: string, current: string, next: string): Promise<UserDoc> {
  const user = await User.findById(userId).lean<UserDoc>();
  if (!user) throw unauthorized();
  const ok = await verify(user.passwordHash, current).catch(() => false);
  if (!ok) throw badRequest('Current password is incorrect', 'INVALID_PASSWORD');
  await User.updateOne({ _id: userId }, { passwordHash: await hash(next) });
  await revokeAllSessions(userId);
  await sendMail({ to: user.email, ...passwordChangedEmail(user.name) }).catch(() => undefined);
  return user;
}

export async function verifyPassword(userId: string, password: string) {
  const user = await User.findById(userId).lean<UserDoc>();
  return user ? verify(user.passwordHash, password).catch(() => false) : false;
}
