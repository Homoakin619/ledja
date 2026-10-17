/**
 * The in-app assistant: conversation lifecycle around a pluggable engine
 * (built-in Claude loop, or the external Bloopy agent platform). See providers/.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { Conversation } from '../../models/index.js';
import { getTool } from '../agent/tools.js';
import { CONTEXT_TAG } from './providers/claude.js';
import { activeProvider, getProvider, type ProviderId } from './providers/index.js';
import type { AssistantEvent, TranscriptMessage } from './providers/types.js';

export type { AssistantEvent } from './providers/types.js';
export type { StreamTurn } from './providers/claude.js';
export { trimIncomplete } from './providers/claude.js';

export const assistantEnabled = () => activeProvider() !== null;

const titleFrom = (text: string) => {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > 60 ? `${t.slice(0, 57)}…` : t || 'New conversation';
};

export interface ChatInput {
  userId: string;
  conversationId?: string;
  message: string;
  emit: (event: AssistantEvent) => void;
  signal?: AbortSignal;
}

export async function chat({ userId, conversationId, message, emit, signal }: ChatInput) {
  let conversation;
  if (conversationId) {
    conversation = await Conversation.findOne({ _id: conversationId, userId });
    if (!conversation) return emit({ type: 'error', message: 'Conversation not found.' });
  } else {
    const provider = activeProvider();
    if (!provider) return emit({ type: 'error', message: 'The assistant is not set up on this server.' });
    conversation = await Conversation.create({ userId, title: titleFrom(message), provider: provider.id });
  }

  // A conversation stays on the engine that started it: histories aren't portable between engines.
  const provider = getProvider(conversation.provider as ProviderId);
  const id = String(conversation._id);
  emit({ type: 'start', conversationId: id, title: conversation.title });
  if (!provider.isConfigured()) {
    emit({ type: 'error', message: `This conversation was answered by ${provider.label}, which isn't available any more. Start a new chat to continue.` });
    return emit({ type: 'done', conversationId: id });
  }

  try {
    await provider.runTurn({ userId, conversation, message, emit, signal });
  } finally {
    conversation.markModified('messages');
    await conversation.save();
  }
  if (!signal?.aborted) emit({ type: 'done', conversationId: id });
}

type StoredMessage = Anthropic.Beta.BetaMessageParam & { tools?: string[] };

/** What the chat UI shows: user and assistant text, with the tools each answer used. Works for every provider's stored format. */
export function toTranscript(messages: StoredMessage[]): TranscriptMessage[] {
  const out: TranscriptMessage[] = [];
  for (const m of messages) {
    const blocks = typeof m.content === 'string' ? [{ type: 'text' as const, text: m.content }] : m.content;
    if (m.role === 'user') {
      const text = blocks
        .filter((b): b is Anthropic.Beta.BetaTextBlockParam => b.type === 'text' && !b.text.startsWith(CONTEXT_TAG))
        .map((b) => b.text)
        .join('\n');
      if (text) out.push({ role: 'user', text, tools: [] });
      continue;
    }
    const text = blocks.filter((b): b is Anthropic.Beta.BetaTextBlockParam => b.type === 'text').map((b) => b.text).join('');
    const tools = [
      ...(m.tools ?? []),
      ...blocks.filter((b) => b.type === 'tool_use').map((b) => getTool((b as Anthropic.Beta.BetaToolUseBlockParam).name)?.title ?? 'Looking something up'),
    ];
    const last = out[out.length - 1];
    // One visible assistant reply per user turn, however many tool rounds it took.
    if (last?.role === 'assistant') {
      last.text += text && last.text && !last.text.endsWith('\n') ? `\n\n${text}` : text;
      last.tools.push(...tools);
    } else out.push({ role: 'assistant', text, tools });
  }
  return out;
}
