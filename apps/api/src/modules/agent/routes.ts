import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { badRequest, notFound } from '../../lib/errors.js';
import { oid } from '../../lib/ids.js';
import { generateToken, hashToken } from '../../lib/tokens.js';
import { ApiToken } from '../../models/index.js';
import { PAT_PREFIX } from '../../plugins/auth.js';
import { describeTools, runTool } from './tools.js';

/** Rate limits for agent traffic are per credential, not per IP. */
const perCredential = (max: number) => ({
  rateLimit: { max, timeWindow: '1 minute', keyGenerator: (req: FastifyRequest) => req.headers.authorization ?? req.ip },
});

/** Personal access tokens. Managed from the web app only (a token can't mint tokens). */
export async function tokenRoutes(app: FastifyInstance) {
  app.get('/', async (req) => {
    const tokens = await ApiToken.find({ userId: req.userId, revokedAt: null }).sort({ createdAt: -1 }).lean();
    return {
      tokens: tokens.map((t) => ({ id: String(t._id), name: t.name, prefix: t.prefix, scopes: t.scopes, lastUsedAt: t.lastUsedAt, expiresAt: t.expiresAt, createdAt: t.createdAt })),
    };
  });

  app.post('/', async (req, reply) => {
    const body = z
      .object({
        name: z.string().trim().min(1).max(60),
        expiresInDays: z.number().int().min(1).max(365).nullish(),
      })
      .parse(req.body);
    const count = await ApiToken.countDocuments({ userId: req.userId, revokedAt: null });
    if (count >= 20) throw badRequest('You have 20 active tokens. Revoke one you no longer use first.');
    const token = `${PAT_PREFIX}${generateToken(36)}`;
    const doc = await ApiToken.create({
      userId: req.userId,
      name: body.name,
      tokenHash: hashToken(token),
      prefix: token.slice(0, PAT_PREFIX.length + 6),
      scopes: ['read'],
      expiresAt: body.expiresInDays ? new Date(Date.now() + body.expiresInDays * 86_400_000) : null,
    });
    reply.code(201);
    // The only time the plaintext token is ever returned.
    return { id: String(doc._id), name: doc.name, prefix: doc.prefix, expiresAt: doc.expiresAt, token };
  });

  app.delete('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const r = await ApiToken.updateOne({ _id: oid(id, 'Token'), userId: req.userId, revokedAt: null }, { revokedAt: new Date() });
    if (r.matchedCount === 0) throw notFound('Token');
    return { ok: true };
  });
}

/**
 * Function-calling surface for any agent framework:
 *   GET  /api/tools          → [{ name, title, description, inputSchema (JSON Schema) }]
 *   POST /api/tools/:name    → { ok: true, data } | { ok: false, error }  (errors the agent can fix are 200s)
 */
export async function toolRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.authenticateAgent);

  app.get('/', { config: perCredential(120) }, async () => ({ tools: describeTools() }));

  app.post('/:name', { config: perCredential(120) }, async (req, reply) => {
    const { name } = req.params as { name: string };
    const result = await runTool({ userId: req.userId }, name, req.body ?? {});
    if (!result.ok && result.error.startsWith('Unknown tool')) reply.code(404);
    return result;
  });
}
