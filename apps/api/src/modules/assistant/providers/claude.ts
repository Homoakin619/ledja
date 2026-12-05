/**
 * Built-in engine: a streaming Claude tool-use loop over Ledger's tool registry.
 */
import Anthropic from '@anthropic-ai/sdk';
import { env } from '../../../config/env.js';
import { InvestmentProfile, type InvestmentProfileDoc } from '../../../models/index.js';
import { getTool, inputJsonSchema, runTool, TOOLS } from '../../agent/tools.js';
import type { AssistantProvider, TurnContext } from './types.js';

type MessageParam = Anthropic.Beta.BetaMessageParam;
type StreamParams = Parameters<Anthropic['beta']['messages']['stream']>[0];

/** The minimum of a stream the loop needs, so tests can substitute a scripted model. */
export interface TurnStream {
  on(event: 'text', listener: (delta: string) => void): unknown;
  finalMessage(): Promise<Anthropic.Beta.BetaMessage>;
  abort(): void;
}
export type StreamTurn = (params: StreamParams) => TurnStream;

const MAX_TOOL_ROUNDS = 8;
export const CONTEXT_TAG = '<context>';

export const SYSTEM_PROMPT = `You are Ledger's financial assistant. You help one person understand and improve their own finances, using read-only tools over their real accounts and transactions in the Ledger app. Most users are in Nigeria and bank with Nigerian banks and fintechs (GTBank, Access, Zenith, UBA, Kuda, OPay, Moniepoint and others), so you know terms like narration, NIP transfer, POS withdrawal, stamp duty, EMTL, SMS alert charges and PiggyVest.

How to work:
- Ground every figure in tool results. Call get_financial_overview first for broad questions, then narrower tools (get_spending_breakdown, search_transactions, get_merchant_summary, get_recurring_payments, get_budgets, get_cash_flow_trend) to dig in. Never estimate a number you could look up.
- Say which period a figure covers ("in September", "on average across 9 months"). Use period "all" for long-run questions.
- Amounts come in major units of the user's currency; format them like ₦125,000.
- Loans received count as income in this app; point that out when borrowing inflates income. Money lent out is neither income nor spending.

Investment & Wealth Orchestration:
- When exploring investments or surplus deployment, you MUST strictly follow this 5-step sequence:
  1. Call get_ledger_investable_surplus to calculate the deterministic safe monthly surplus and emergency fund readiness.
  2. Inspect liquidity: if hasEmergencyFund is false (liquid balance < 3x fixed expenses), advise the user that emergency reserves take priority and restrict recommendations strictly to conservative, liquid instruments (Money Market Funds, Treasury Bills).
  3. Call query_cowrywise_catalog to browse vetted SEC-regulated assets within their risk profile and liquidity gates.
  4. Call simulate_investment_returns to compute future value and compound returns deterministically. NEVER calculate compound interest or yields via mental math.
  5. Call create_investment_proposal to save a draft proposal requiring human review and authorization.
- Zero LLM Math & Zero Hallucinated Yields: Every single rate, balance, and return figure must originate directly from tool output.
- Zero Fiduciary Coercion: You are an analytical advisor. Never execute investments directly or pressure users into investments. The user retains sole authorization authority.

How to answer:
- Lead with the answer in one or two sentences, then the supporting numbers. Use short paragraphs, bullet lists, and a small table only when comparing several items.
- Make advice specific and actionable: name the category, merchant or subscription, the amount, and what changing it would free up per month.
- Be honest and kind. If spending exceeds income, say so plainly and focus on the next step.
- For decisions about specific investment products, taxes or legal matters, give general education and suggest confirming with a licensed professional.
- If the data can't answer the question (for example there are no transactions yet), say what is missing and how to add it in Ledger (import a bank statement CSV, or add a transaction).`;

let client: Anthropic | null = null;
const defaultStreamTurn: StreamTurn = (params) => {
  client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  return client.beta.messages.stream(params);
};

/** Tool definitions for Claude. Order is fixed so the tools prefix stays cacheable. */
const claudeTools: Anthropic.Beta.BetaTool[] = TOOLS.map((t) => ({
  name: t.name,
  description: t.description,
  input_schema: inputJsonSchema(t) as Anthropic.Beta.BetaTool.InputSchema,
  eager_input_streaming: true,
}));

function requestParams(messages: MessageParam[]): StreamParams {
  const fallbacks = env.ASSISTANT_FALLBACKS === 'default';
  return {
    model: env.ASSISTANT_MODEL,
    max_tokens: 64000,
    // Frozen system prompt + fixed tool order, then auto-cache the conversation tail.
    system: [{ type: 'text', text: SYSTEM_PROMPT }],
    tools: claudeTools,
    cache_control: { type: 'ephemeral' },
    messages,
    ...(env.ASSISTANT_EFFORT ? { output_config: { effort: env.ASSISTANT_EFFORT } } : {}),
    // If the model declines, the API retries on Anthropic's recommended fallback model.
    ...(fallbacks ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
  };
}

/**
 * Drops an unfinished tail (an assistant tool_use without results, or results
 * without a reply) so the stored history is always a valid prefix to resend.
 */
export function trimIncomplete(messages: MessageParam[]): MessageParam[] {
  const out = [...messages];
  const hasToolUse = (m: MessageParam) => Array.isArray(m.content) && m.content.some((b) => b.type === 'tool_use');
  const isToolResults = (m: MessageParam) => Array.isArray(m.content) && m.content.length > 0 && m.content.every((b) => b.type === 'tool_result');
  for (;;) {
    const last = out[out.length - 1];
    if (!last) break;
    if (last.role === 'assistant' && hasToolUse(last)) out.pop();
    else if (last.role === 'user' && isToolResults(last)) out.pop();
    else break;
  }
  return out;
}

function friendlyError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'The assistant is not configured correctly (invalid API key).';
  if (e instanceof Anthropic.RateLimitError) return 'The assistant is busy right now. Please try again in a moment.';
  if (e instanceof Anthropic.BadRequestError) return 'The assistant could not process that request.';
  if (e instanceof Anthropic.APIConnectionError) return 'Could not reach the AI service. Check your connection and try again.';
  if (e instanceof Anthropic.APIError && (e.status ?? 0) >= 500) return 'The AI service had a problem. Please try again.';
  return 'Something went wrong while answering. Please try again.';
}

export function createClaudeProvider(streamTurn: StreamTurn = defaultStreamTurn): AssistantProvider {
  return {
    id: 'claude',
    label: 'Claude',
    streaming: true,
    isConfigured: () => Boolean(env.ANTHROPIC_API_KEY),

    async runTurn({ userId, conversation, message, emit, signal }: TurnContext) {
      const today = new Date().toISOString().slice(0, 10);
      const profile = await InvestmentProfile.findOne({ userId }).lean<InvestmentProfileDoc>();
      const riskProfile = profile?.riskProfile ?? 'conservative';
      const kycStatus = profile?.kycStatus ?? 'UNVERIFIED';
      const hasEmergencyFund = profile?.hasEmergencyFund ?? false;

      const messages: MessageParam[] = [
        ...trimIncomplete(conversation.messages as MessageParam[]),
        {
          role: 'user',
          content: [
            // Per-turn facts ride in the user turn so the system prompt stays byte-stable for caching.
            {
              type: 'text',
              text: `${CONTEXT_TAG}Today is ${today}. User investment profile: riskProfile=${riskProfile}, kycStatus=${kycStatus}, hasEmergencyFund=${hasEmergencyFund}.</context>`,
            },
            { type: 'text', text: message },
          ],
        },
      ];
      const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };

      try {
        let jsonRetries = 0;
        for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
          if (signal?.aborted) break;
          const stream = streamTurn(requestParams(messages));
          signal?.addEventListener('abort', () => stream.abort(), { once: true });
          stream.on('text', (delta) => emit({ type: 'text', delta }));

          let response: Anthropic.Beta.BetaMessage;
          try {
            response = await stream.finalMessage();
            jsonRetries = 0;
          } catch (e) {
            // With eager input streaming, an unparseable tool input rejects here; re-issue the turn.
            if (e instanceof Anthropic.APIError || signal?.aborted || jsonRetries++ >= 2) throw e;
            round--;
            continue;
          }
          usage.inputTokens += response.usage.input_tokens;
          usage.outputTokens += response.usage.output_tokens;
          usage.cacheReadTokens += response.usage.cache_read_input_tokens ?? 0;

          if (response.stop_reason === 'refusal') {
            // Partial output from a declined turn is discarded, not stored.
            const text = "I can't help with that request. I can help with questions about your spending, saving, budgets and accounts.";
            emit({ type: 'text', delta: `\n\n${text}` });
            messages.push({ role: 'assistant', content: [{ type: 'text', text }] });
            break;
          }

          messages.push({ role: 'assistant', content: response.content });
          if (response.stop_reason === 'pause_turn') continue;

          const toolUses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
          if (response.stop_reason !== 'tool_use' || toolUses.length === 0) {
            if (response.stop_reason === 'max_tokens') emit({ type: 'text', delta: '\n\n_(Answer cut short. Ask me to continue.)_' });
            break;
          }
          if (round === MAX_TOOL_ROUNDS) {
            // Out of tool budget: close the loop with results that ask for a final answer.
            messages.push({
              role: 'user',
              content: toolUses.map((t) => ({ type: 'tool_result' as const, tool_use_id: t.id, is_error: true, content: 'Tool budget for this answer is used up. Answer with what you have.' })),
            });
            const final = streamTurn({ ...requestParams(messages), tool_choice: { type: 'none' } });
            final.on('text', (delta) => emit({ type: 'text', delta }));
            messages.push({ role: 'assistant', content: (await final.finalMessage()).content });
            break;
          }

          // Run this round's tools in parallel; return every result in one user message.
          const results = await Promise.all(
            toolUses.map(async (t): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
              const title = getTool(t.name)?.title ?? t.name;
              emit({ type: 'tool', id: t.id, name: t.name, title, status: 'running' });
              try {
                // runTool validates the input against the tool's schema before running it.
                const r = await runTool({ userId }, t.name, t.input);
                emit({ type: 'tool', id: t.id, name: t.name, title, status: r.ok ? 'done' : 'error' });
                return r.ok
                  ? { type: 'tool_result', tool_use_id: t.id, content: JSON.stringify(r.data) }
                  : { type: 'tool_result', tool_use_id: t.id, is_error: true, content: r.error };
              } catch {
                emit({ type: 'tool', id: t.id, name: t.name, title, status: 'error' });
                return { type: 'tool_result', tool_use_id: t.id, is_error: true, content: 'The tool failed unexpectedly. Try a different approach.' };
              }
            }),
          );
          messages.push({ role: 'user', content: results });
        }
      } catch (e) {
        if (!signal?.aborted) emit({ type: 'error', message: friendlyError(e) });
      } finally {
        // Append-only: only new messages are added; an unfinished tail is trimmed.
        conversation.messages = trimIncomplete(messages);
        conversation.usage = {
          inputTokens: (conversation.usage?.inputTokens ?? 0) + usage.inputTokens,
          outputTokens: (conversation.usage?.outputTokens ?? 0) + usage.outputTokens,
          cacheReadTokens: (conversation.usage?.cacheReadTokens ?? 0) + usage.cacheReadTokens,
        };
      }
    },
  };
}
