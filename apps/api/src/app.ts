import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import { env, isProd } from './config/env.js';
import { AppError } from './lib/errors.js';
import mongoose from 'mongoose';
import { accountRoutes } from './modules/accounts/routes.js';
import { assistantRoutes } from './modules/assistant/routes.js';
import { mcpRoutes } from './modules/agent/mcp.js';
import { tokenRoutes, toolRoutes } from './modules/agent/routes.js';
import { externalAgentRoutes } from './modules/agent/external-routes.js';
import { authRoutes } from './modules/auth/routes.js';
import { meRoutes } from './modules/auth/me.js';
import { budgetRoutes } from './modules/budgets/routes.js';
import { categoryRoutes } from './modules/categories/routes.js';
import { importRoutes } from './modules/imports/routes.js';
import { insightRoutes } from './modules/insights/routes.js';
import { ruleRoutes } from './modules/rules/routes.js';
import { investmentRoutes } from './modules/investments/routes.js';
import { transactionRoutes } from './modules/transactions/routes.js';
import { publicWebhookRoutes, webhookRoutes } from './modules/webhooks/routes.js';
import { registerAuthGuard } from './plugins/auth.js';

export async function buildApp() {
  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: isProd ? 'info' : 'debug',
            redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body.bvn', 'body.bvn', 'bvn'],
          },
    trustProxy: true,
    bodyLimit: 10 * 1024 * 1024, // statements can be large
  });

  await app.register(helmet);
  await app.register(cors, { origin: env.CORS_ORIGINS.split(',').map((o) => o.trim()), credentials: true });
  await app.register(cookie);
  await app.register(jwt, { secret: env.JWT_SECRET });
  // Accept large files for multipart
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } });
  // In-memory store; swap for @fastify/rate-limit's Redis store when running multiple instances.
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute', allowList: () => env.NODE_ENV === 'test' });
  registerAuthGuard(app);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input',
        issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    if (err instanceof AppError) return reply.code(err.statusCode).send({ error: err.code, message: err.message });
    if ((err as { code?: number }).code === 11000) return reply.code(409).send({ error: 'CONFLICT', message: 'That already exists' });
    if (err instanceof mongoose.Error.CastError) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Not found' });
    if (err instanceof mongoose.Error.ValidationError) return reply.code(400).send({ error: 'VALIDATION_ERROR', message: err.message });
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) req.log.error(err);
    return reply.code(status).send({
      error: status === 429 ? 'RATE_LIMITED' : status >= 500 ? 'INTERNAL' : 'REQUEST_ERROR',
      message: status >= 500 ? 'Something went wrong' : (err as Error).message,
    });
  });

  app.get('/api/health', async (_req, reply) => {
    const ok = mongoose.connection.readyState === 1;
    return reply.code(ok ? 200 : 503).send({ ok });
  });

  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(publicWebhookRoutes, { prefix: '/api/webhooks' });

  // Agent surfaces: accept a session JWT or a personal access token.
  await app.register(toolRoutes, { prefix: '/api/tools' });
  await app.register(mcpRoutes, { prefix: '/mcp' });
  // Machine-to-machine tool routes for external agent platforms (Bloopy, …).
  await app.register(externalAgentRoutes, { prefix: '/agent/v1' });

  // Everything below requires a valid access token.
  await app.register(async (secured) => {
    secured.addHook('preHandler', secured.authenticate);
    await secured.register(meRoutes, { prefix: '/me' });
    await secured.register(accountRoutes, { prefix: '/accounts' });
    await secured.register(categoryRoutes, { prefix: '/categories' });
    await secured.register(ruleRoutes, { prefix: '/rules' });
    await secured.register(transactionRoutes, { prefix: '/transactions' });
    await secured.register(importRoutes, { prefix: '/imports' });
    await secured.register(budgetRoutes, { prefix: '/budgets' });
    await secured.register(insightRoutes, { prefix: '/insights' });
    await secured.register(tokenRoutes, { prefix: '/tokens' });
    await secured.register(assistantRoutes, { prefix: '/assistant' });
    await secured.register(investmentRoutes, { prefix: '/investments' });
    await secured.register(webhookRoutes, { prefix: '/webhooks' });
  }, { prefix: '/api' });

  return app;
}
