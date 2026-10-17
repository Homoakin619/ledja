/**
 * Machine-to-machine tool routes for external agent platforms (Bloopy, …).
 *
 *   POST /agent/v1/tools/:name              x-ledger-user: <user ref>, body = tool arguments
 *   POST /agent/v1/users/:ref/tools/:name   same, with the ref in the path (earlier tool configs)
 *   GET  /agent/v1/tools                    tool catalogue (JSON Schema inputs)
 *
 * Auth: `x-api-key: <AGENT_TOOLS_API_KEY>` (constant-time compare). The user is
 * identified by their email or opaque reference (AGENT_USER_REF), which the
 * platform injects from its conversation's customerRef — never from model output.
 * The header form keeps emails out of URLs, access logs and path-encoding pitfalls.
 */
import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../../config/env.js';
import { AppError, unauthorized } from '../../lib/errors.js';
import { hashToken } from '../../lib/tokens.js';
import { userIdForAgentRef } from './refs.js';
import { describeTools, dropNotSetArgs, getTool, runTool } from './tools.js';

function keyMatches(presented: string | undefined, expected: string) {
  if (!presented) return false;
  // Hash both sides so the comparison is constant-time regardless of length.
  const a = Buffer.from(hashToken(presented), 'hex');
  const b = Buffer.from(hashToken(expected), 'hex');
  return timingSafeEqual(a, b);
}

export async function externalAgentRoutes(app: FastifyInstance) {
  app.addHook('onRequest', async (req: FastifyRequest) => {
    console.log(env.AGENT_TOOLS_API_KEY);
    if (!env.AGENT_TOOLS_API_KEY) throw new AppError(503, 'AGENT_TOOLS_DISABLED', 'External agent tools are not enabled on this server.');
    if (!keyMatches(req.headers['x-api-key'] as string | undefined, env.AGENT_TOOLS_API_KEY)) throw unauthorized(`Invalid agent API key`);
  });

  const rateLimit = { max: 600, timeWindow: '1 minute', keyGenerator: (req: FastifyRequest) => String(req.headers['x-api-key'] ?? req.ip) };

  app.get('/tools', { config: { rateLimit } }, async () => ({ tools: describeTools() }));

  const handle = async (ref: string | undefined, name: string, req: FastifyRequest, reply: FastifyReply) => {
    const userId = ref ? await userIdForAgentRef(ref) : null;
    if (!userId) return reply.code(404).send({ error: 'UNKNOWN_USER', message: 'Unknown user' });

    // Platforms may send idempotency keys or other bookkeeping fields; tools only take their own schema.
    const raw = Object.fromEntries(Object.entries((req.body as Record<string, unknown>) ?? {}).filter(([k]) => !/^idempotency/i.test(k)));
    const tool = getTool(name);
    const args = tool ? dropNotSetArgs(tool, raw) : raw;
    const result = await runTool({ userId }, name, args);
    if (result.ok) return result.data;
    // `message` is what agent platforms surface to the model, so it can correct the call.
    return reply.code(result.error.startsWith('Unknown tool') ? 404 : 422).send({ error: 'TOOL_INPUT', message: result.error });
  };

  app.post('/tools/:name', { config: { rateLimit } }, async (req, reply) =>
    handle(req.headers['x-ledger-user'] as string | undefined, (req.params as { name: string }).name, req, reply),
  );
  app.post('/users/:ref/tools/:name', { config: { rateLimit } }, async (req, reply) => {
    const { ref, name } = req.params as { ref: string; name: string };
    return handle(ref, name, req, reply);
  });
}
