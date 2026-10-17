import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { env, isProd } from '../../config/env.js';
import { badRequest, unauthorized } from '../../lib/errors.js';
import { Session } from '../../models/index.js';
import * as auth from './service.js';

const REFRESH_COOKIE = 'ledger_rt';

/** Mobile clients can't rely on cookies, so they opt in to receiving the refresh token in the body. */
const isMobile = (req: FastifyRequest) => req.headers['x-client-type'] === 'mobile';
const ctx = (req: FastifyRequest): auth.ClientContext => ({ userAgent: req.headers['user-agent'], ip: req.ip });

function setRefreshCookie(reply: FastifyReply, token: string, expires: Date) {
  reply.setCookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
    path: '/api/auth',
    expires,
  });
}

async function sessionResponse(app: FastifyInstance, req: FastifyRequest, reply: FastifyReply, user: Parameters<typeof auth.publicUser>[0], issued: auth.IssuedSession) {
  const accessToken = app.jwt.sign({ sub: String(user._id) }, { expiresIn: env.ACCESS_TOKEN_TTL });
  setRefreshCookie(reply, issued.refreshToken, issued.refreshExpiresAt);
  return {
    user: auth.publicUser(user),
    accessToken,
    ...(isMobile(req) ? { refreshToken: issued.refreshToken } : {}),
  };
}

export async function authRoutes(app: FastifyInstance) {
  const strict = (max: number, timeWindow: string) => ({ config: { rateLimit: { max, timeWindow } } });

  app.post('/register', strict(5, '1 minute'), async (req, reply) => {
    const body = z
      .object({ email: auth.emailSchema, password: auth.passwordSchema, name: z.string().trim().min(1).max(80) })
      .parse(req.body);
    const user = await auth.register(body);
    const issued = await auth.issueSession(user._id, ctx(req));
    reply.code(201);
    return sessionResponse(app, req, reply, user, issued);
  });

  app.post('/login', strict(10, '1 minute'), async (req, reply) => {
    const body = z.object({ email: auth.emailSchema, password: z.string().min(1).max(128) }).parse(req.body);
    const user = await auth.login(body.email, body.password);
    const issued = await auth.issueSession(user._id, ctx(req));
    return sessionResponse(app, req, reply, user, issued);
  });

  app.post('/refresh', strict(30, '1 minute'), async (req, reply) => {
    const bodyToken = (req.body as { refreshToken?: string } | undefined)?.refreshToken;
    const token = req.cookies[REFRESH_COOKIE] ?? bodyToken;
    if (!token) throw unauthorized('No session');
    try {
      const { user, ...issued } = await auth.rotateSession(token, ctx(req));
      return sessionResponse(app, req, reply, user, issued);
    } catch (e) {
      reply.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
      throw e;
    }
  });

  app.post('/logout', async (req, reply) => {
    const token = req.cookies[REFRESH_COOKIE] ?? (req.body as { refreshToken?: string } | undefined)?.refreshToken;
    if (token) await auth.revokeSession(token);
    reply.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    return { ok: true };
  });

  app.post('/forgot-password', strict(5, '15 minutes'), async (req) => {
    const { email } = z.object({ email: auth.emailSchema }).parse(req.body);
    await auth.requestPasswordReset(email);
    return { ok: true, message: 'If an account exists for that email, a reset link is on its way.' };
  });

  app.post('/reset-password', strict(10, '15 minutes'), async (req, reply) => {
    const body = z.object({ token: z.string().min(20).max(200), password: auth.passwordSchema }).parse(req.body);
    await auth.resetPassword(body.token, body.password);
    reply.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    return { ok: true };
  });

  app.post('/change-password', { preHandler: app.authenticate, ...strict(5, '15 minutes') }, async (req, reply) => {
    const body = z.object({ currentPassword: z.string().min(1), newPassword: auth.passwordSchema }).parse(req.body);
    if (body.currentPassword === body.newPassword) throw badRequest('New password must be different');
    const user = await auth.changePassword(req.userId, body.currentPassword, body.newPassword);
    // Keep this device signed in with a fresh session; every other session was revoked.
    const issued = await auth.issueSession(user._id, ctx(req));
    return sessionResponse(app, req, reply, user, issued);
  });

  app.get('/sessions', { preHandler: app.authenticate }, async (req) => {
    const sessions = await Session.find({ userId: req.userId, revokedAt: null, expiresAt: { $gt: new Date() } })
      .select('userAgent ip createdAt')
      .sort({ createdAt: -1 })
      .lean();
    return { sessions: sessions.map((s) => ({ id: String(s._id), userAgent: s.userAgent, ip: s.ip, createdAt: s.createdAt })) };
  });

  app.post('/sessions/revoke-all', { preHandler: app.authenticate }, async (req, reply) => {
    await auth.revokeAllSessions(req.userId);
    reply.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    return { ok: true };
  });
}
