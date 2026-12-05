import Fastify, { type FastifyInstance } from 'fastify';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { BloopyAdminClient, planSync, syncBloopy, type ExistingTool } from '../src/integrations/bloopy/sync.js';
import { connectDb } from '../src/lib/db.js';
import { bloopyToolDefinitions, bloopyToolkitExport } from '../src/modules/agent/bloopy-toolkit.js';
import { getAgentRef, rotateAgentRef } from '../src/modules/agent/refs.js';
import { createBloopyProvider } from '../src/modules/assistant/providers/bloopy.js';
import { setProvidersForTests } from '../src/modules/assistant/providers/index.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/index.js';

const TOOLS_KEY = process.env.AGENT_TOOLS_API_KEY!;
const TENANT_KEY = 'bloopy-tenant-key';
let app: FastifyInstance;
let ledgerUrl: string;
const json = (res: { body: string }) => JSON.parse(res.body);

// ─── A Bloopy double ────────────────────────────────────────────────────────
// Replicates zc-backoffice-infra's HttpToolExecutorService semantics:
// context = secrets < model args < customerRef fields; exact "{{k}}" keeps type;
// POST without a body template sends leftover (non-path) args as JSON;
// non-2xx → error string taken from the response's `message`.

type ToolDef = ReturnType<typeof bloopyToolDefinitions>[number];
interface FakeConversation {
  id: string;
  customerRef: string;
  agentId: string;
  messages: { role: 'customer' | 'agent'; content: string; toolCalls?: { name: string; id: string; success: boolean; decision: string; result?: unknown; error?: string }[] }[];
}

function interpolate(template: unknown, ctx: Record<string, unknown>): unknown {
  if (typeof template === 'string') {
    const exact = template.match(/^\{\{\s*([a-zA-Z0-9_]+)\s*\}\}$/);
    if (exact && exact[1]! in ctx) return ctx[exact[1]!];
    return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k: string) => (ctx[k] === undefined || ctx[k] === null ? '' : String(ctx[k])));
  }
  if (template && typeof template === 'object') return Object.fromEntries(Object.entries(template).map(([k, v]) => [k, interpolate(v, ctx)]));
  return template;
}

async function executeHttpTool(def: ToolDef, args: Record<string, unknown>, customerRef: string, secrets: Record<string, string>, refFields: string[]) {
  const ctx = { ...secrets, ...args, ...Object.fromEntries(refFields.map((f) => [f, customerRef])) };
  const path = String(interpolate(def.http.path, ctx));
  const headers = interpolate(def.http.headers, ctx) as Record<string, string>;
  const pathParams = new Set([...def.http.path.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1]));
  const body = Object.fromEntries(Object.entries(args).filter(([k]) => !pathParams.has(k) && !/^idempotency/i.test(k)));
  const res = await fetch(`${def.http.url}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  const data = await res.json();
  return res.ok ? { data } : { data: {}, error: String(data.message ?? res.status) };
}

function startFakeBloopy(opts: { tools: ToolDef[]; secrets: Record<string, string>; refFields: string[]; spoofArgs?: Record<string, unknown> }) {
  const fake = Fastify();
  const conversations = new Map<string, FakeConversation>();
  const seen: { customerRefs: string[]; runtimeContexts: unknown[] } = { customerRefs: [], runtimeContexts: [] };
  const tool = (name: string) => opts.tools.find((t) => t.name === name)!;

  fake.addHook('onRequest', async (req, reply) => {
    if (req.headers['x-api-key'] !== TENANT_KEY) return reply.code(401).send({ message: 'Invalid API key' });
  });
  fake.post('/runtime/conversations', async (req) => {
    const body = req.body as { agentId: string; customerRef: string; channel: string };
    const conv = { id: new mongoose.Types.ObjectId().toString(), customerRef: body.customerRef, agentId: body.agentId, messages: [] };
    conversations.set(conv.id, conv);
    seen.customerRefs.push(body.customerRef);
    return { message: 'Conversation created', conversation: { _id: conv.id, customerRef: body.customerRef, channel: body.channel } };
  });
  // A scripted "model": picks a tool from the message, runs it through the gateway replica, replies.
  fake.post('/runtime/conversations/:id/messages', async (req, reply) => {
    const conv = conversations.get((req.params as { id: string }).id);
    if (!conv) return reply.code(404).send({ message: 'Conversation not found' });
    const { content, runtimeContexts } = req.body as { content: string; runtimeContexts?: unknown };
    seen.runtimeContexts.push(runtimeContexts);
    conv.messages.push({ role: 'customer', content });
    const [name, args] = /bolt/i.test(content)
      ? (['get_merchant_summary', { name: 'bolt', ...opts.spoofArgs }] as const)
      : /yacht/i.test(content)
        ? (['search_transactions', { category: 'Yachts' }] as const)
        : (['get_financial_overview', { period: 'all' }] as const);
    const outcome = await executeHttpTool(tool(name), args, conv.customerRef, opts.secrets, opts.refFields);
    const call = { name, id: `call_${conv.messages.length}`, success: !outcome.error, decision: 'ALLOW', result: outcome.data, error: outcome.error };
    const replyText = outcome.error
      ? `I couldn't look that up: ${outcome.error}`
      : name === 'get_merchant_summary'
        ? `You've paid Bolt ₦${(outcome.data as { paid: { total: number } }).paid.total.toLocaleString()} in total.`
        : `Your health score is ${(outcome.data as { health: { score: number } }).health.score}/100.`;
    conv.messages.push({ role: 'agent', content: replyText, toolCalls: [call] });
    return { message: 'Message processed', reply: replyText, status: 'resolved', traceId: 'trace_1' };
  });
  fake.get('/runtime/conversations/:id', async (req) => {
    const conv = conversations.get((req.params as { id: string }).id)!;
    return { conversation: { _id: conv.id, customerRef: conv.customerRef }, messages: conv.messages };
  });
  return { fake, conversations, seen };
}

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeAll(async () => {
  await connectDb(process.env.MONGODB_URI!);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  app = await buildApp();
  ledgerUrl = await app.listen({ port: 0, host: '127.0.0.1' });
});
afterAll(async () => {
  setProvidersForTests({});
  await app?.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

async function userWithData(email: string) {
  const reg = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email, password: 'CorrectHorse42', name: 'Ada' } });
  const auth = { authorization: `Bearer ${json(reg).accessToken}` };
  const userId = json(reg).user.id as string;
  const acc = json(await app.inject({ method: 'POST', url: '/api/accounts', headers: auth, payload: { name: 'Spend', institution: 'Kuda' } }));
  for (const [direction, amount, narration] of [
    ['INFLOW', 300_000, 'SALARY FOR SEP'],
    ['OUTFLOW', 4_200, 'BOLT RIDE LAGOS'],
    ['OUTFLOW', 3_100, 'BOLT RIDE LAGOS'],
  ] as const) {
    await app.inject({ method: 'POST', url: '/api/transactions', headers: auth, payload: { accountId: acc.id, direction, amount, date: '2026-09-10', narration } });
  }
  return { auth, userId };
}

// ─── Ledger's machine-to-machine tool routes ─────────────────────────────────

describe('/agent/v1 tool routes', () => {
  const call = (name: string, user: string | undefined, payload: object = {}, key = TOOLS_KEY) =>
    app.inject({ method: 'POST', url: `/agent/v1/tools/${name}`, headers: { 'x-api-key': key, ...(user ? { 'x-ledger-user': user } : {}) }, payload });

  it('identify the user by sign-in email in a header, behind the shared key', async () => {
    const { userId } = await userWithData('ada+ledger@example.com');
    const ref = await getAgentRef(userId);
    expect(ref).toBe('ada+ledger@example.com');

    expect((await call('list_accounts', ref, {}, 'wrong')).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/agent/v1/tools/list_accounts', headers: { 'x-ledger-user': ref }, payload: {} })).statusCode).toBe(401);
    expect((await call('list_accounts', undefined)).statusCode).toBe(404);
    expect((await call('list_accounts', 'nobody@example.com')).statusCode).toBe(404);

    const ok = await call('list_accounts', 'ADA+Ledger@Example.com ', { idempotencyKey: 'abc' }); // case and whitespace don't matter
    expect(ok.statusCode).toBe(200);
    expect(json(ok).accounts[0]).toMatchObject({ institution: 'Kuda', balance: 292_700 });
    // The path form used by earlier tool configs still works.
    expect((await app.inject({ method: 'POST', url: `/agent/v1/users/${encodeURIComponent(ref)}/tools/list_accounts`, headers: { 'x-api-key': TOOLS_KEY }, payload: {} })).statusCode).toBe(200);
  });

  it('return fixable input errors as 422 with a message', async () => {
    const { userId } = await userWithData('m2m-errors@example.com');
    const bad = await call('search_transactions', await getAgentRef(userId), { category: 'Yachts' });
    expect(bad.statusCode).toBe(422);
    expect(json(bad).message).toContain('list_categories');
  });

  it('keep opaque references working, rotatable, and never accept emails in opaque mode', async () => {
    const { userId } = await userWithData('opaque@example.com');
    const first = await rotateAgentRef(userId);
    expect(first).toMatch(/^lu_[\w-]{30,}$/);
    expect((await call('list_accounts', first)).statusCode).toBe(200);
    const second = await rotateAgentRef(userId);
    expect((await call('list_accounts', first)).statusCode).toBe(404);
    expect((await call('list_accounts', second)).statusCode).toBe(200);
    expect(await User.findById(userId).then((u) => u!.agentRef)).toBe(second);

    env.AGENT_USER_REF = 'opaque';
    try {
      expect(await getAgentRef(userId)).toBe(second);
      expect((await call('list_accounts', 'opaque@example.com')).statusCode).toBe(404);
    } finally {
      env.AGENT_USER_REF = 'email';
    }
  });
});

// ─── Assistant on Bloopy, end to end ─────────────────────────────────────────

describe('assistant via Bloopy', () => {
  let bloopy: ReturnType<typeof startFakeBloopy>;
  let bloopyUrl: string;
  const refField = 'ledger_user_ref';

  const useBloopy = (overrides: Partial<{ apiKey: string }> = {}) =>
    setProvidersForTests({ bloopy: createBloopyProvider({ baseUrl: bloopyUrl, apiKey: overrides.apiKey ?? TENANT_KEY, agentId: 'agent_1', channel: 'api', timeoutMs: 10_000 }) });

  beforeAll(async () => {
    bloopy = startFakeBloopy({
      tools: bloopyToolDefinitions({ publicUrl: ledgerUrl, refField }),
      secrets: { LEDGER_TOOLS_API_KEY: TOOLS_KEY, AGENT_API_KEY: 'carepak-secret' },
      refFields: ['mobile_number', refField],
      spoofArgs: { [refField]: 'lu_attacker_controlled_reference_value' },
    });
    bloopyUrl = await bloopy.fake.listen({ port: 0, host: '127.0.0.1' });
  });
  afterAll(async () => {
    await bloopy.fake.close();
  });
  beforeEach(() => useBloopy());

  const events = (body: string) =>
    body
      .split('\n\n')
      .filter((c) => c.startsWith('event:'))
      .map((c) => JSON.parse(c.slice(c.indexOf('data: ') + 6)));

  it('prefers Bloopy when configured and answers through Ledger tools for the right user', async () => {
    const { auth, userId } = await userWithData('bloopy-user@example.com');
    const status = json(await app.inject({ method: 'GET', url: '/api/assistant/status', headers: auth }));
    expect(status.provider).toEqual({ id: 'bloopy', label: 'Bloopy', streaming: false });

    const first = events((await app.inject({ method: 'POST', url: '/api/assistant/chat', headers: auth, payload: { message: 'How much have I spent on Bolt?' } })).body);
    // The model tried to pass a different user's reference as an argument; customerRef won.
    expect(first.filter((e) => e.type === 'text').map((e) => e.delta).join('')).toBe("You've paid Bolt ₦7,300 in total.");
    expect(first.find((e) => e.type === 'tool')).toMatchObject({ name: 'get_merchant_summary', title: 'Summarising a merchant', status: 'done' });
    expect(first.at(-1).type).toBe('done');

    // Bloopy saw the user's sign-in email as customerRef (never the database id), and nothing in runtimeContexts.
    expect(bloopy.seen.customerRefs.at(-1)).toBe('bloopy-user@example.com');
    expect(bloopy.seen.customerRefs.at(-1)).not.toContain(userId);
    expect(bloopy.seen.runtimeContexts.at(-1)).toBeUndefined();

    // Follow-ups reuse the same Bloopy conversation.
    const conversationId = first[0].conversationId;
    await app.inject({ method: 'POST', url: '/api/assistant/chat', headers: auth, payload: { conversationId, message: 'And my overall health?' } });
    expect(bloopy.conversations.size).toBeGreaterThanOrEqual(1);
    const t = json(await app.inject({ method: 'GET', url: `/api/assistant/conversations/${conversationId}`, headers: auth }));
    expect(t.messages).toEqual([
      { role: 'user', text: 'How much have I spent on Bolt?', tools: [] },
      { role: 'assistant', text: "You've paid Bolt ₦7,300 in total.", tools: ['Summarising a merchant'] },
      { role: 'user', text: 'And my overall health?', tools: [] },
      { role: 'assistant', text: expect.stringMatching(/^Your health score is \d+\/100\.$/), tools: ['Reviewing your finances'] },
    ]);
  });

  it('passes tool input errors back through the platform', async () => {
    const { auth } = await userWithData('bloopy-errors@example.com');
    const ev = events((await app.inject({ method: 'POST', url: '/api/assistant/chat', headers: auth, payload: { message: 'Search my yacht spending' } })).body);
    expect(ev.find((e) => e.type === 'tool')).toMatchObject({ status: 'error' });
    expect(ev.filter((e) => e.type === 'text').map((e) => e.delta).join('')).toContain('No category named "Yachts"');
  });

  it('reports a rejected platform key clearly', async () => {
    useBloopy({ apiKey: 'revoked' });
    const { auth } = await userWithData('bloopy-badkey@example.com');
    const ev = events((await app.inject({ method: 'POST', url: '/api/assistant/chat', headers: auth, payload: { message: 'hi' } })).body);
    expect(ev.find((e) => e.type === 'error').message).toContain('rejected');
  });

  it('keeps each conversation on the engine that started it', async () => {
    const { auth } = await userWithData('pinned@example.com');
    const ev = events((await app.inject({ method: 'POST', url: '/api/assistant/chat', headers: auth, payload: { message: 'Bolt?' } })).body);
    const conversationId = ev[0].conversationId;
    // Bloopy is switched off; the Bloopy conversation doesn't silently move to another engine.
    setProvidersForTests({ bloopy: { ...createBloopyProvider({ baseUrl: '', apiKey: '', agentId: '', channel: 'api', timeoutMs: 1 }) } });
    const next = events((await app.inject({ method: 'POST', url: '/api/assistant/chat', headers: auth, payload: { conversationId, message: 'again' } })).body);
    expect(next.find((e) => e.type === 'error').message).toContain("Bloopy, which isn't available");
  });
});

// ─── Provisioning ────────────────────────────────────────────────────────────

describe('bloopy sync', () => {
  const desired = bloopyToolDefinitions({ publicUrl: 'https://ledger.example.com' });
  const asExisting = (t: (typeof desired)[number], id: string): ExistingTool => ({ _id: id, name: t.name, description: t.description, inputSchema: t.inputSchema, active: true, http: t.http });
  const carepakTool: ExistingTool = { _id: 'cp1', name: 'schedule_appointment', active: true, http: { url: 'https://carepak', path: '/agent/appointments', method: 'POST' } };

  it('generates tool definitions that keep optional parameters optional', () => {
    const search = desired.find((t) => t.name === 'search_transactions')!;
    expect(search.http.path).toBe('/agent/v1/tools/search_transactions');
    expect(search.http.headers).toMatchObject({ 'x-api-key': '{{LEDGER_TOOLS_API_KEY}}', 'x-ledger-user': '{{ledger_user_ref}}' });
    expect(search.http.parameters.category!.required).toBe(false);
    expect(search.inputSchema.required ?? []).not.toContain('category');
  });

  it('plans creates on an empty agent and unions customerRef fields', () => {
    const plan = planSync({ existingTools: [carepakTool], desired, existingRefFields: ['mobile_number'], agentAllowsFreeformTools: false });
    expect(plan.create).toHaveLength(desired.length);
    expect(plan.refFields.after).toEqual(['mobile_number', 'ledger_user_ref']);
    expect(plan.enableFreeformTools).toBe(true);
    expect(plan.deactivate).toEqual([]); // never touches other integrations' tools
  });

  it('is idempotent, detects drift, and disables stale Ledger routes', () => {
    const existing = desired.map((t, i) => asExisting(t, `t${i}`));
    expect(planSync({ existingTools: existing, desired, existingRefFields: ['ledger_user_ref'], agentAllowsFreeformTools: true })).toMatchObject({ create: [], update: [], deactivate: [] });

    existing[0] = { ...existing[0]!, description: 'old text' };
    existing.push({ _id: 'gone', name: 'old_ledger_tool', active: true, http: { path: '/agent/v1/tools/old_ledger_tool' } });
    const plan = planSync({ existingTools: [...existing, carepakTool], desired, existingRefFields: ['ledger_user_ref'], agentAllowsFreeformTools: true });
    expect(plan.update).toEqual([expect.objectContaining({ id: 't0', changed: ['description'] })]);
    expect(plan.deactivate).toEqual([{ id: 'gone', name: 'old_ledger_tool' }]);
  });

  it('dry-runs without writing, then applies with merged secrets', async () => {
    const calls: string[] = [];
    const admin = Fastify();
    admin.addHook('onRequest', async (req) => void calls.push(`${req.method} ${req.url.split('?')[0]}`));
    admin.get('/admin/agents/:id', async () => ({ _id: 'agent_1', tenantId: 'tenant_1', name: 'Ledger', allowFreeformTools: false }));
    admin.get('/admin/agents/:id/tools', async () => ({ data: [carepakTool] }));
    admin.get('/admin/tools/context', async () => ({ data: { customerRefFields: ['mobile_number'] } }));
    const bodies: Record<string, unknown[]> = {};
    for (const [method, url] of [['POST', '/admin/agents/:id/tools'], ['PUT', '/admin/tools/context'], ['PUT', '/admin/tools/secrets'], ['PATCH', '/admin/agents/:id']] as const) {
      admin.route({ method, url, handler: async (req) => ((bodies[`${method} ${url}`] ??= []).push(req.body), { ok: true }) });
    }
    const base = await admin.listen({ port: 0, host: '127.0.0.1' });
    const client = new BloopyAdminClient(base, 'staff-jwt');
    const log: string[] = [];

    await syncBloopy({ admin: client, agentId: 'agent_1', publicUrl: 'https://ledger.example.com', toolsApiKey: 'k', apply: false, log: (l) => log.push(l) });
    expect(calls.filter((c) => !c.startsWith('GET'))).toEqual([]);
    expect(log.join('\n')).toContain('Dry run');

    calls.length = 0;
    await syncBloopy({ admin: client, agentId: 'agent_1', publicUrl: 'https://ledger.example.com', toolsApiKey: 'k', apply: true, log: () => {} });
    expect(bodies['POST /admin/agents/:id/tools']).toHaveLength(desired.length);
    expect(bodies['PUT /admin/tools/context']).toEqual([{ tenantId: 'tenant_1', customerRefFields: ['mobile_number', 'ledger_user_ref'] }]);
    expect(bodies['PUT /admin/tools/secrets']).toEqual([{ tenantId: 'tenant_1', secrets: { LEDGER_TOOLS_API_KEY: 'k' } }]);
    expect(bodies['PATCH /admin/agents/:id']).toEqual([{ allowFreeformTools: true }]);
    await admin.close();
  });
});

// ─── The admin-UI import path ────────────────────────────────────────────────
// Replicates ToolRegistryService.importRoutes (every parameter forced required)
// and ToolGatewayService.validateArgs ("" counts as missing; types checked;
// undeclared arguments rejected), then executes like HttpToolExecutorService.

describe('bloopy toolkit import file', () => {
  const file = bloopyToolkitExport({ publicUrl: 'https://ledger.example.com' });
  type Route = (typeof file.config)[number];

  function importedSchema(route: Route) {
    const properties = Object.fromEntries(Object.entries(route.parameters).map(([k, p]) => [k, { type: p.type, description: p.description }]));
    return { properties, required: Object.keys(route.parameters) };
  }
  function gatewayValidate(route: Route, args: Record<string, unknown>) {
    const schema = importedSchema(route);
    for (const key of schema.required) if (args[key] === undefined || args[key] === null || args[key] === '') return `missing required argument "${key}"`;
    for (const [key, def] of Object.entries(schema.properties)) {
      if (def.type === 'number' && typeof args[key] !== 'number') return `argument "${key}" must be a number`;
      if (def.type === 'string' && typeof args[key] !== 'string') return `argument "${key}" must be a string`;
    }
    const extra = Object.keys(args).filter((k) => !(k in schema.properties));
    return extra.length ? `unexpected argument(s): ${extra.join(', ')}` : null;
  }
  async function runImported(name: string, args: Record<string, unknown>, customerRef: string, baseUrl: string) {
    const route = file.config.find((r) => r.name === name)!;
    const problem = gatewayValidate(route, args);
    if (problem) return { error: problem };
    const ctx = { LEDGER_TOOLS_API_KEY: TOOLS_KEY, ...args, ledger_user_ref: customerRef };
    const path = String(interpolate(route.path, ctx));
    const res = await fetch(`${baseUrl}${path}`, { method: route.method, headers: interpolate(route.headers, ctx) as Record<string, string>, body: JSON.stringify(args) });
    const data = await res.json();
    return res.ok ? { data } : { error: String(data.message) };
  }

  it('matches the import DTO: string secrets, flat routes, no pagination, string/number types only', () => {
    expect(file.identifier).toBe('ledger');
    expect(file.secrets).toBe('');
    expect(file.config).toHaveLength(15);
    const search = file.config.find((r) => r.name === 'search_transactions')!;
    expect(Object.keys(search.parameters)).toEqual(['query', 'account', 'category', 'direction', 'from', 'to', 'minAmount', 'maxAmount']);
    expect(search.parameters.maxAmount).toMatchObject({ type: 'number', description: expect.stringContaining('Send 0 for no maximum') });
    expect(search.parameters.direction.description).toContain('One of: INFLOW, OUTFLOW');
    expect(file.config.flatMap((r) => Object.values(r.parameters).map((p) => p.type)).every((t) => t === 'string' || t === 'number')).toBe(true);
    expect(file.config.find((r) => r.name === 'get_financial_overview')!.parameters.period.description).toContain('Use "month" unless');
  });

  it('works when the model must fill every argument', async () => {
    const { userId } = await userWithData('import-mode@example.com');
    const ref = await getAgentRef(userId);
    // A model filling a forced-required schema, following the parameter descriptions.
    const bolt = await runImported('search_transactions', { query: 'bolt', account: 'any', category: 'any', direction: 'any', from: 'any', to: 'any', minAmount: 0, maxAmount: 0 }, ref, ledgerUrl);
    expect(bolt.data.totals).toEqual({ count: 2, inflow: 0, outflow: 7300 });

    const overview = await runImported('get_financial_overview', { period: 'all', month: 'any' }, ref, ledgerUrl);
    expect(overview.data.period).toBe('all'); // "all" is a real value for period, not a blank
    const merchant = await runImported('get_merchant_summary', { name: 'bolt' }, ref, ledgerUrl);
    expect(merchant.data.paid.total).toBe(7300);
    const accounts = await runImported('list_accounts', {}, ref, ledgerUrl);
    expect(accounts.data.accounts).toHaveLength(1);

    // What Bloopy's gateway would reject before Ledger is ever called.
    expect((await runImported('search_transactions', { query: '' }, ref, ledgerUrl)).error).toBe('missing required argument "query"');
  });
});

describe('agent instructions document', () => {
  it('parses into the Bloopy agent-config fields', async () => {
    const { loadLedgerAgentInstructions } = await import('../src/integrations/bloopy/instructions.js');
    const ins = loadLedgerAgentInstructions();
    expect(ins.identity).toMatchObject({ name: 'Ledger Assistant', role: 'Personal finance assistant', company: 'Ledger' });
    expect(ins.identity.communicationStyle).toBe('Warm, clear and direct: the tone of a knowledgeable friend, not a bank.');
    expect(ins.businessInstructions.companyIdentity).toMatch(/^Ledger is a personal finance app/);
    expect(ins.businessInstructions.persona).toMatch(/^You are Ledger Assistant/);
    expect(ins.businessInstructions.communicationStyle).toContain('Lead with the answer');
    expect(ins.advancedInstructions).toContain('### Filling in tool arguments');
    expect(ins.advancedInstructions).toContain('### Examples');
    // No section bleeds into the next.
    expect(ins.businessInstructions.persona).not.toContain('## 3.');
    expect(ins.businessInstructions.companyIdentity).not.toContain('---');
  });
});
