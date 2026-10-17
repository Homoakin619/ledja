import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError, notFound } from '../../lib/errors.js';
import { oid } from '../../lib/ids.js';
import { Conversation } from '../../models/index.js';
import { TOOLS } from '../agent/tools.js';
import { activeProvider, setProvidersForTests } from './providers/index.js';
import { chat, toTranscript, type AssistantEvent, type StreamTurn } from './service.js';

/** Tests swap the Claude model for a scripted one (kept for existing tests). */
export const setAssistantStreamForTests = (fn: StreamTurn | undefined) => setProvidersForTests({}, fn);

export async function assistantRoutes(app: FastifyInstance) {
  app.get('/status', async () => {
    const provider = activeProvider();

    console.log("provide: ", provider)
    return {
      enabled: provider !== null,
      provider: provider ? { id: provider.id, label: provider.label, streaming: provider.streaming } : null,
      model: provider?.id === 'claude' ? env.ASSISTANT_MODEL : null,
      tools: TOOLS.map((t) => ({ name: t.name, title: t.title })),
    };
  });

  /** Streams one assistant turn as Server-Sent Events. */
  app.post('/chat', { config: { rateLimit: { max: 20, timeWindow: '1 minute', keyGenerator: (req) => req.userId || req.ip } } }, async (req, reply) => {
    const body = z
      .object({ conversationId: z.string().optional(), message: z.string().trim().min(1).max(4000) })
      .parse(req.body);
    if (!body.conversationId && !activeProvider()) {
      throw new AppError(503, 'ASSISTANT_DISABLED', 'The AI assistant is not set up on this server. Configure Bloopy (BLOOPY_*) or ANTHROPIC_API_KEY to enable it.');
    }
    if (body.conversationId) oid(body.conversationId, 'Conversation');

    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no', // disable proxy buffering (nginx)
    });
    const send = (e: AssistantEvent) => {
      if (!res.writableEnded) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    };
    const heartbeat = setInterval(() => !res.writableEnded && res.write(': keep-alive\n\n'), 15_000);
    const controller = new AbortController();
    // 'close' on the response fires when the client goes away before we finish.
    res.on('close', () => !res.writableFinished && controller.abort());

    try {
      await chat({ userId: req.userId, conversationId: body.conversationId, message: body.message, emit: send, signal: controller.signal });
    } catch (e) {
      req.log.error(e, 'assistant chat failed');
      send({ type: 'error', message: 'Something went wrong while answering. Please try again.' });
    } finally {
      clearInterval(heartbeat);
      res.end();
    }
  });

  app.get('/conversations', async (req) => {
    const rows = await Conversation.find({ userId: req.userId }).select('title updatedAt createdAt').sort({ updatedAt: -1 }).limit(100).lean();
    return { conversations: rows.map((c) => ({ id: String(c._id), title: c.title, updatedAt: c.updatedAt, createdAt: c.createdAt })) };
  });

  app.get('/conversations/:id', async (req) => {
    const { id } = req.params as { id: string };
    const c = await Conversation.findOne({ _id: oid(id, 'Conversation'), userId: req.userId }).lean();
    if (!c) throw notFound('Conversation');
    return { id: String(c._id), title: c.title, updatedAt: c.updatedAt, messages: toTranscript(c.messages as Parameters<typeof toTranscript>[0]) };
  });

  app.patch('/conversations/:id', async (req) => {
    const { id } = req.params as { id: string };
    const { title } = z.object({ title: z.string().trim().min(1).max(80) }).parse(req.body);
    const r = await Conversation.updateOne({ _id: oid(id, 'Conversation'), userId: req.userId }, { title });
    if (r.matchedCount === 0) throw notFound('Conversation');
    return { ok: true };
  });

  app.delete('/conversations/:id', async (req) => {
    const { id } = req.params as { id: string };
    const r = await Conversation.deleteOne({ _id: oid(id, 'Conversation'), userId: req.userId });
    if (r.deletedCount === 0) throw notFound('Conversation');
    return { ok: true };
  });
}
