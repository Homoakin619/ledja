import type { Conversation } from '../../../models/index.js';

/** What the browser receives over SSE, whichever engine answers. */
export type AssistantEvent =
  | { type: 'start'; conversationId: string; title: string }
  | { type: 'text'; delta: string }
  | { type: 'tool'; id: string; name: string; title: string; status: 'running' | 'done' | 'error' }
  | { type: 'done'; conversationId: string }
  | { type: 'error'; message: string };

export type ConversationDoc = ReturnType<typeof Conversation.hydrate>;

export interface TurnContext {
  userId: string;
  conversation: ConversationDoc;
  message: string;
  emit: (event: AssistantEvent) => void;
  signal?: AbortSignal;
}

/**
 * An engine that can answer one user turn. Providers own the conversation's
 * `messages` format and any remote state; the service owns lifecycle (create,
 * pin, save, SSE framing).
 */
export interface AssistantProvider {
  id: 'claude' | 'bloopy';
  /** Shown in the UI. */
  label: string;
  /** Whether replies arrive token by token (UI shows "Thinking…" otherwise). */
  streaming: boolean;
  isConfigured(): boolean;
  runTurn(ctx: TurnContext): Promise<void>;
}

/** The display shape both providers' stored messages reduce to. */
export interface TranscriptMessage {
  role: 'user' | 'assistant';
  text: string;
  tools: string[];
}
