/**
 * External engine: the Bloopy agent platform (zc-backoffice-infra).
 *
 * Ledger owns the chat UI and history; Bloopy owns the agent (model, instructions,
 * policies, traces). Each Ledger conversation maps to one Bloopy conversation whose
 * customerRef is the user's opaque agent reference — Bloopy injects it into the
 * Ledger tool routes it calls, so tools always act for the right user.
 *
 * Deliberately, nothing identity- or secret-bearing is sent in `runtimeContexts`:
 * identity travels only in the per-conversation customerRef.
 */
import { env } from '../../../config/env.js';
import { getAgentRef } from '../../agent/refs.js';
import { getTool } from '../../agent/tools.js';
import type { AssistantProvider, TurnContext } from './types.js';

export interface BloopyConfig {
  baseUrl: string;
  apiKey: string;
  agentId: string;
  channel: 'web' | 'api';
  timeoutMs: number;
}

/** Reply statuses from Bloopy's RuntimeMessageResult. */
type BloopyStatus = 'resolved' | 'awaiting_confirmation' | 'awaiting_approval' | 'escalated' | 'failed';

interface BloopyToolCall {
  name: string;
  id?: string;
  success: boolean;
  decision?: string;
}

export class BloopyError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

/** Thin client for Bloopy's tenant-key runtime API. */
export class BloopyClient {
  constructor(private readonly cfg: BloopyConfig) {}

  private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const timeout = AbortSignal.timeout(this.cfg.timeoutMs);
    let res: Response;
    try {
      res = await fetch(`${this.cfg.baseUrl.replace(/\/+$/, '')}${path}`, {
        method,
        headers: { 'x-api-key': this.cfg.apiKey, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
    } catch (e) {
      if (timeout.aborted) throw new BloopyError('The assistant took too long to answer.', 504);
      throw e;
    }
    const data = (await res.json().catch(() => ({}))) as T & { message?: string };
    if (!res.ok) throw new BloopyError(typeof data.message === 'string' ? data.message : `Bloopy responded ${res.status}`, res.status);
    return data;
  }

  async createConversation(customerRef: string, signal?: AbortSignal): Promise<string> {
    const r = await this.request<{ conversation: { _id?: string; id?: string } }>(
      'POST',
      '/runtime/conversations',
      { agentId: this.cfg.agentId, customerRef, channel: this.cfg.channel },
      signal,
    );
    const id = r.conversation?._id ?? r.conversation?.id;
    if (!id) throw new BloopyError('Bloopy did not return a conversation id');
    return String(id);
  }

  sendMessage(conversationId: string, content: string, signal?: AbortSignal) {
    return this.request<{ reply: string; status: BloopyStatus; traceId?: string }>(
      'POST',
      `/runtime/conversations/${encodeURIComponent(conversationId)}/messages`,
      { content },
      signal,
    );
  }

  /** Tool calls on the newest agent message. Needs the key's `agents:traces:read`; best-effort. */
  async latestToolCalls(conversationId: string): Promise<BloopyToolCall[]> {
    const r = await this.request<{ messages?: { role: string; toolCalls?: BloopyToolCall[] }[] }>(
      'GET',
      `/runtime/conversations/${encodeURIComponent(conversationId)}`,
    );
    const agentMessages = (r.messages ?? []).filter((m) => m.role === 'agent');
    return agentMessages[agentMessages.length - 1]?.toolCalls ?? [];
  }
}

export const bloopyConfigFromEnv = (): BloopyConfig => ({
  baseUrl: env.BLOOPY_BASE_URL,
  apiKey: env.BLOOPY_API_KEY,
  agentId: env.BLOOPY_AGENT_ID,
  channel: env.BLOOPY_CHANNEL,
  timeoutMs: env.BLOOPY_TIMEOUT_MS,
});

function friendlyError(e: unknown): string {
  if (e instanceof BloopyError) {
    if (e.status === 401 || e.status === 403) return 'The assistant is not configured correctly (the agent platform rejected Ledger’s key).';
    if (e.status === 404) return 'The assistant’s agent could not be found. Check BLOOPY_AGENT_ID.';
    if (e.status === 504) return e.message;
    if (e.status === 429) return 'The assistant is busy right now. Please try again in a moment.';
  }
  return 'The assistant could not answer right now. Please try again.';
}

export function createBloopyProvider(cfg: BloopyConfig = bloopyConfigFromEnv()): AssistantProvider {
  const client = new BloopyClient(cfg);
  return {
    id: 'bloopy',
    label: 'Bloopy',
    streaming: false,
    isConfigured: () => Boolean(cfg.baseUrl && cfg.apiKey && cfg.agentId),

    async runTurn({ userId, conversation, message, emit, signal }: TurnContext) {
      // Ledger keeps a display transcript; Bloopy keeps the model-facing memory.
      conversation.messages.push({ role: 'user', content: message });
      try {
        if (!conversation.externalId) {
          conversation.externalId = await client.createConversation(await getAgentRef(userId), signal);
        }
        const result = await client.sendMessage(conversation.externalId, message, signal);

        let tools: string[] = [];
        try {
          const calls = await client.latestToolCalls(conversation.externalId);
          calls.forEach((c, i) => {
            const title = getTool(c.name)?.title ?? c.name;
            tools.push(title);
            emit({ type: 'tool', id: c.id ?? `${c.name}-${i}`, name: c.name, title, status: c.success ? 'done' : 'error' });
          });
        } catch {
          tools = []; // Tool activity is decoration; the reply still stands without it.
        }

        const reply = result.reply?.trim() || 'I couldn’t find an answer to that.';
        emit({ type: 'text', delta: reply });
        conversation.messages.push({ role: 'assistant', content: reply, tools, status: result.status, traceId: result.traceId ?? null });
        if (result.status === 'failed') emit({ type: 'error', message: 'The assistant hit a problem while answering. Please try again.' });
      } catch (e) {
        if (signal?.aborted) return;
        emit({ type: 'error', message: friendlyError(e) });
      }
    },
  };
}
