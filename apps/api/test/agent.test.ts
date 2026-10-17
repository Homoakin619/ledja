import type Anthropic from '@anthropic-ai/sdk';
import type { FastifyInstance } from 'fastify';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { connectDb } from '../src/lib/db.js';
import { setAssistantStreamForTests } from '../src/modules/assistant/routes.js';
import { trimIncomplete, type StreamTurn } from '../src/modules/assistant/service.js';

let app: FastifyInstance;
const json = (res: { body: string }) => JSON.parse(res.body);

beforeAll(async () => {
  await connectDb(process.env.MONGODB_URI!);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  app = await buildApp();
});
afterAll(async () => {
  setAssistantStreamForTests(undefined);
  await app?.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

async function userWithData(email: string) {
  const reg = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email, password: 'CorrectHorse42', name: 'Ada' } });
  const auth = { authorization: `Bearer ${json(reg).accessToken}` };
  const acc = json(await app.inject({ method: 'POST', url: '/api/accounts', headers: auth, payload: { name: 'Salary', institution: 'GTBank', openingBalance: 100_000 } }));
  for (const [direction, amount, narration] of [
    ['INFLOW', 500_000, 'SALARY FOR SEP'],
    ['OUTFLOW', 7_500, 'POS WEB PURCHASE NETFLIX.COM'],
    ['OUTFLOW', 4_200, 'BOLT RIDE LAGOS'],
    ['OUTFLOW', 3_100, 'BOLT RIDE LAGOS'],
  ] as const) {
    await app.inject({ method: 'POST', url: '/api/transactions', headers: auth, payload: { accountId: acc.id, direction, amount, date: '2026-09-10', narration } });
  }
  return auth;
}

async function createToken(auth: Record<string, string>, name = 'Claude Desktop') {
  const res = await app.inject({ method: 'POST', url: '/api/tokens', headers: auth, payload: { name } });
  expect(res.statusCode).toBe(201);
  return json(res) as { id: string; token: string; prefix: string };
}

describe('personal access tokens', () => {
  it('are shown once, listed without the secret, and revocable', async () => {
    const auth = await userWithData('pat@example.com');
    const created = await createToken(auth);
    expect(created.token).toMatch(/^ldg_pat_[\w-]{40,}$/);
    const list = json(await app.inject({ method: 'GET', url: '/api/tokens', headers: auth }));
    expect(list.tokens).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(created.token);

    const pat = { authorization: `Bearer ${created.token}` };
    expect((await app.inject({ method: 'GET', url: '/api/tools', headers: pat })).statusCode).toBe(200);
    // A token only opens the agent surfaces, never the rest of the API.
    expect((await app.inject({ method: 'GET', url: '/api/accounts', headers: pat })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/tokens', headers: pat, payload: { name: 'x' } })).statusCode).toBe(401);

    await app.inject({ method: 'DELETE', url: `/api/tokens/${created.id}`, headers: auth });
    expect((await app.inject({ method: 'GET', url: '/api/tools', headers: pat })).statusCode).toBe(401);
  });

  it('scope tools to the token owner', async () => {
    const mine = await userWithData('owner@example.com');
    const other = await createToken(await userWithData('other@example.com'));
    const theirs = json(await app.inject({ method: 'POST', url: '/api/tools/list_accounts', headers: { authorization: `Bearer ${other.token}` }, payload: {} }));
    const ours = json(await app.inject({ method: 'POST', url: '/api/tools/list_accounts', headers: mine, payload: {} }));
    expect(theirs.data.accounts.map((a: { id: string }) => a.id)).not.toContain(ours.data.accounts[0].id);
  });
});

describe('tools API', () => {
  let auth: Record<string, string>;
  beforeAll(async () => {
    auth = await userWithData('tools@example.com');
  });

  it('lists every tool with a JSON Schema input', async () => {
    const { tools } = json(await app.inject({ method: 'GET', url: '/api/tools', headers: auth }));
    expect(tools.map((t: { name: string }) => t.name)).toEqual(
      expect.arrayContaining(['get_financial_overview', 'search_transactions', 'get_merchant_summary', 'get_recurring_payments', 'list_accounts', 'get_budgets']),
    );
    const search = tools.find((t: { name: string }) => t.name === 'search_transactions');
    expect(search.inputSchema).toMatchObject({ type: 'object', properties: { category: { type: 'string' }, pageSize: { maximum: 50 } } });
    expect(search.inputSchema.$schema).toBeUndefined();
  });

  it('runs tools with names instead of ids', async () => {
    const r = json(await app.inject({ method: 'POST', url: '/api/tools/search_transactions', headers: auth, payload: { category: 'transport', from: '2026-09-01', to: '2026-09-30' } }));
    expect(r.ok).toBe(true);
    expect(r.data.totals).toEqual({ count: 2, inflow: 0, outflow: 7300 });
    const m = json(await app.inject({ method: 'POST', url: '/api/tools/get_merchant_summary', headers: auth, payload: { name: 'bolt' } }));
    expect(m.data.paid).toMatchObject({ total: 7300, count: 2, average: 3650, category: 'Transport' });
    const o = json(await app.inject({ method: 'POST', url: '/api/tools/get_financial_overview', headers: auth, payload: { month: '2026-09' } }));
    expect(o.data.totals.income).toBe(500_000);
    expect(o.data.recommendations.length).toBeGreaterThan(0);
  });

  it('returns fixable input errors to the agent instead of failing', async () => {
    const bad = json(await app.inject({ method: 'POST', url: '/api/tools/search_transactions', headers: auth, payload: { pageSize: 500 } }));
    expect(bad).toMatchObject({ ok: false });
    expect(bad.error).toContain('pageSize');
    const noCat = json(await app.inject({ method: 'POST', url: '/api/tools/search_transactions', headers: auth, payload: { category: 'Yachts' } }));
    expect(noCat.error).toContain('list_categories');
    expect((await app.inject({ method: 'POST', url: '/api/tools/nope', headers: auth, payload: {} })).statusCode).toBe(404);
  });
});

describe('MCP server', () => {
  let pat: Record<string, string>;
  beforeAll(async () => {
    pat = { authorization: `Bearer ${(await createToken(await userWithData('mcp@example.com'))).token}` };
  });
  const rpc = (body: object, headers = pat) =>
    app.inject({ method: 'POST', url: '/mcp', headers: { ...headers, accept: 'application/json, text/event-stream', 'content-type': 'application/json' }, payload: body });

  it('initialises, lists tools and calls one', async () => {
    const init = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
    expect(init.statusCode).toBe(200);
    expect(json(init).result.serverInfo.name).toBe('ledger');

    const list = json(await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }));
    const overview = list.result.tools.find((t: { name: string }) => t.name === 'get_financial_overview');
    expect(overview.annotations.readOnlyHint).toBe(true);
    expect(overview.inputSchema.type).toBe('object');

    const call = json(await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_accounts', arguments: {} } }));
    expect(call.result.isError).toBeFalsy();
    expect(call.result.structuredContent.accounts[0]).toMatchObject({ name: 'Salary', institution: 'GTBank', balance: 585_200 });

    const bad = json(await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'search_transactions', arguments: { pageSize: 999 } } }));
    expect(bad.result.isError).toBe(true);
  });

  it('rejects missing or revoked credentials', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }, { authorization: 'Bearer ldg_pat_nope' });
    expect(res.statusCode).toBe(401);
  });
});

// ─── Assistant loop with a scripted model ────────────────────────────────────

function message(content: Anthropic.Beta.BetaContentBlock[], stop_reason: Anthropic.Beta.BetaStopReason): Anthropic.Beta.BetaMessage {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5',
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 50 },
  } as unknown as Anthropic.Beta.BetaMessage;
}

/** Each call returns the next scripted turn; text blocks are streamed as deltas. */
function scripted(turns: Anthropic.Beta.BetaMessage[], seen: Parameters<StreamTurn>[0][]): StreamTurn {
  let i = 0;
  return (params) => {
    seen.push(structuredClone(params));
    const turn = turns[i++]!;
    let onText: (d: string) => void = () => {};
    return {
      on: (_e, cb) => void (onText = cb),
      abort: () => {},
      finalMessage: async () => {
        for (const b of turn.content) if (b.type === 'text') for (const part of b.text.match(/.{1,12}/g) ?? []) onText(part);
        return turn;
      },
    };
  };
}

const events = (body: string) =>
  body
    .split('\n\n')
    .filter((c) => c.startsWith('event:'))
    .map((c) => JSON.parse(c.slice(c.indexOf('data: ') + 6)));

describe('assistant', () => {
  let auth: Record<string, string>;
  beforeAll(async () => {
    auth = await userWithData('assistant@example.com');
  });

  it('calls tools, streams the answer, and remembers the conversation', async () => {
    const seen: Parameters<StreamTurn>[0][] = [];
    setAssistantStreamForTests(
      scripted(
        [
          message([{ type: 'tool_use', id: 'tu_1', name: 'get_financial_overview', input: { period: 'month', month: '2026-09' } } as Anthropic.Beta.BetaContentBlock], 'tool_use'),
          message([{ type: 'text', text: 'You earned ₦500,000 and spent ₦14,800 in September.', citations: null } as Anthropic.Beta.BetaContentBlock], 'end_turn'),
          message([{ type: 'text', text: 'Netflix is your only subscription.', citations: null } as Anthropic.Beta.BetaContentBlock], 'end_turn'),
        ],
        seen,
      ),
    );

    const first = await app.inject({ method: 'POST', url: '/api/assistant/chat', headers: auth, payload: { message: 'How did I do in September?' } });
    expect(first.headers['content-type']).toContain('text/event-stream');
    const ev = events(first.body);
    const conversationId = ev[0].conversationId;
    expect(ev[0]).toMatchObject({ type: 'start', title: 'How did I do in September?' });
    expect(ev.filter((e) => e.type === 'tool').map((e) => e.status)).toEqual(['running', 'done']);
    expect(ev.filter((e) => e.type === 'text').map((e) => e.delta).join('')).toBe('You earned ₦500,000 and spent ₦14,800 in September.');
    expect(ev.at(-1)).toEqual({ type: 'done', conversationId });

    // The request carried the tools, refusal fallback and cache settings.
    expect(seen[0]).toMatchObject({ model: 'claude-opus-5', fallbacks: 'default', betas: ['server-side-fallback-2026-07-01'], cache_control: { type: 'ephemeral' } });
    expect(seen[0]!.tools!.every((t) => (t as Anthropic.Beta.BetaTool).eager_input_streaming === true)).toBe(true);
    // The real tool ran and its result went back to the model.
    const toolResult = (seen[1]!.messages.at(-1)!.content as Anthropic.Beta.BetaToolResultBlockParam[])[0]!;
    expect(JSON.parse(toolResult.content as string).totals.income).toBe(500_000);

    // Follow-up continues the same history.
    const second = await app.inject({ method: 'POST', url: '/api/assistant/chat', headers: auth, payload: { conversationId, message: 'Any subscriptions?' } });
    expect(events(second.body).at(-1).type).toBe('done');
    expect(seen[2]!.messages).toHaveLength(5); // user, assistant(tool_use), user(tool_result), assistant(text), user

    const transcript = json(await app.inject({ method: 'GET', url: `/api/assistant/conversations/${conversationId}`, headers: auth }));
    expect(transcript.messages).toEqual([
      { role: 'user', text: 'How did I do in September?', tools: [] },
      { role: 'assistant', text: 'You earned ₦500,000 and spent ₦14,800 in September.', tools: ['Reviewing your finances'] },
      { role: 'user', text: 'Any subscriptions?', tools: [] },
      { role: 'assistant', text: 'Netflix is your only subscription.', tools: [] },
    ]);
  });

  it('handles a refusal without storing the partial answer', async () => {
    setAssistantStreamForTests(scripted([message([{ type: 'text', text: 'partial', citations: null } as Anthropic.Beta.BetaContentBlock], 'refusal')], []));
    const res = await app.inject({ method: 'POST', url: '/api/assistant/chat', headers: auth, payload: { message: 'something off-topic' } });
    const id = events(res.body)[0].conversationId;
    const t = json(await app.inject({ method: 'GET', url: `/api/assistant/conversations/${id}`, headers: auth }));
    expect(t.messages[1].text).toContain("can't help with that");
    expect(t.messages[1].text).not.toContain('partial');
  });

  it("keeps each user's conversations private", async () => {
    const other = await userWithData('nosy@example.com');
    const mine = json(await app.inject({ method: 'GET', url: '/api/assistant/conversations', headers: auth })).conversations;
    expect(mine.length).toBeGreaterThan(0);
    expect((await app.inject({ method: 'GET', url: `/api/assistant/conversations/${mine[0].id}`, headers: other })).statusCode).toBe(404);
  });

  it('trims an unfinished tool round before saving', () => {
    const history = [
      { role: 'user' as const, content: 'hi' },
      { role: 'assistant' as const, content: [{ type: 'tool_use' as const, id: 't', name: 'list_accounts', input: {} }] },
    ];
    expect(trimIncomplete(history)).toEqual([{ role: 'user', content: 'hi' }]);
  });
});
