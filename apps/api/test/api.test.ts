import type { FastifyInstance } from 'fastify';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import { connectDb } from '../src/lib/db.js';
import * as mailer from '../src/lib/mailer.js';
import { Session } from '../src/models/index.js';

let app: FastifyInstance;

beforeAll(async () => {
  await connectDb(process.env.MONGODB_URI!);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  app = await buildApp();
});
afterAll(async () => {
  await app?.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const json = (res: { body: string }) => JSON.parse(res.body);
const cookieFrom = (res: { headers: Record<string, unknown> }) => String(res.headers['set-cookie']).split(';')[0]!;

async function register(email: string) {
  const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email, password: 'CorrectHorse42', name: 'Test' } });
  expect(res.statusCode).toBe(201);
  return { token: json(res).accessToken as string, cookie: cookieFrom(res) };
}

describe('auth', () => {
  it('registers, rejects duplicates and weak passwords', async () => {
    await register('ada@example.com');
    const dup = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'ADA@example.com', password: 'CorrectHorse42', name: 'X' } });
    expect(dup.statusCode).toBe(400);
    const weak = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'b@example.com', password: 'short', name: 'X' } });
    expect(json(weak).error).toBe('VALIDATION_ERROR');
  });

  it('logs in with the same error for unknown email and wrong password', async () => {
    const wrong = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'ada@example.com', password: 'nope-nope-1' } });
    const unknown = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'ghost@example.com', password: 'nope-nope-1' } });
    expect(wrong.statusCode).toBe(401);
    expect(json(wrong).message).toBe(json(unknown).message);
  });

  it('rotates refresh tokens; a concurrent double-refresh fails softly without logging the user out', async () => {
    const { cookie } = await register('race@example.com');
    const first = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie } });
    expect(first.statusCode).toBe(200);
    const next = cookieFrom(first);
    // Same old token again, milliseconds later (two tabs racing): rejected…
    expect((await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie } })).statusCode).toBe(401);
    // …but the session that won the race keeps working.
    expect((await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: next } })).statusCode).toBe(200);
  });

  it('revokes the whole session family when an old refresh token is replayed', async () => {
    const { cookie } = await register('rotate@example.com');
    const first = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie } });
    const next = cookieFrom(first);
    // Pretend the old token was rotated a while ago, then replayed by an attacker.
    await Session.updateMany({ revokedAt: { $ne: null } }, { revokedAt: new Date(Date.now() - 60_000) });
    expect((await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie } })).statusCode).toBe(401);
    // The legitimate, newer token dies with it.
    expect((await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: next } })).statusCode).toBe(401);
  });

  it('returns the refresh token in the body only for mobile clients', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { 'x-client-type': 'mobile' }, payload: { email: 'ada@example.com', password: 'CorrectHorse42' } });
    expect(json(res).refreshToken).toBeTypeOf('string');
    const refreshed = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { 'x-client-type': 'mobile' }, payload: { refreshToken: json(res).refreshToken } });
    expect(refreshed.statusCode).toBe(200);
  });

  it('resets a password via emailed link, single use, and signs out other sessions', async () => {
    const { cookie } = await register('reset@example.com');
    const spy = vi.spyOn(mailer, 'sendMail').mockResolvedValue();
    const unknown = await app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: 'nobody@example.com' } });
    const known = await app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: 'reset@example.com' } });
    expect(json(unknown)).toEqual(json(known)); // no account enumeration
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    const link = spy.mock.calls[0]![0].text.match(/token=([\w%-]+)/)![1]!;
    const token = decodeURIComponent(link);

    const reset = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token, password: 'BrandNewPass99' } });
    expect(reset.statusCode).toBe(200);
    const reuse = await app.inject({ method: 'POST', url: '/api/auth/reset-password', payload: { token, password: 'AnotherPass99' } });
    expect(json(reuse).error).toBe('INVALID_RESET_TOKEN');
    expect((await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie } })).statusCode).toBe(401);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'reset@example.com', password: 'BrandNewPass99' } });
    expect(login.statusCode).toBe(200);
    spy.mockRestore();
  });

  it('guards every data route', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/accounts' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/insights', headers: { authorization: 'Bearer forged' } })).statusCode).toBe(401);
  });
});

describe('money flow', () => {
  let auth: Record<string, string>;
  let accountId: string;
  let otherAccountId: string;

  beforeAll(async () => {
    auth = { authorization: `Bearer ${(await register('money@example.com')).token}` };
  });

  it('creates accounts and computes balances', async () => {
    const a = await app.inject({ method: 'POST', url: '/api/accounts', headers: auth, payload: { name: 'Salary', institution: 'GTBank', openingBalance: '10,000.50' } });
    expect(a.statusCode).toBe(201);
    accountId = json(a).id;
    otherAccountId = json(await app.inject({ method: 'POST', url: '/api/accounts', headers: auth, payload: { name: 'Spend', institution: 'Kuda' } })).id;
    const t = await app.inject({ method: 'POST', url: '/api/transactions', headers: auth, payload: { accountId, direction: 'OUTFLOW', amount: '500.25', date: '2026-09-01', narration: 'UBER TRIP HELP.UBER.COM' } });
    expect(t.statusCode).toBe(201);
    expect(json(t)).toMatchObject({ amount: 500.25, counterparty: 'Uber', category: { name: 'Transport' }, autoCategorized: true });
    const list = json(await app.inject({ method: 'GET', url: '/api/accounts', headers: auth }));
    expect(list.accounts.find((x: { id: string }) => x.id === accountId).balance).toBe(9500.25);
  });

  it('keeps users isolated from each other', async () => {
    const intruder = { authorization: `Bearer ${(await register('intruder@example.com')).token}` };
    expect((await app.inject({ method: 'GET', url: '/api/transactions', headers: intruder })).body).toContain('"transactions":[]');
    expect((await app.inject({ method: 'PATCH', url: `/api/accounts/${accountId}`, headers: intruder, payload: { name: 'pwned' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/transactions', headers: intruder, payload: { accountId, direction: 'INFLOW', amount: 1, date: '2026-09-01', narration: 'x' } })).statusCode).toBe(404);
  });

  it('imports a statement once, skipping duplicates on re-import', async () => {
    const csv = 'Trans Date,Narration,Debit,Credit,Balance\n01/09/2026,SALARY FOR SEP,,"850,000.00",\n02/09/2026,SMS ALERT CHARGES,4.00,,\n02/09/2026,SMS ALERT CHARGES,4.00,,\n03/09/2026,MYSTERY VENDOR 123,"2,500.00",,';
    const preview = json(await app.inject({ method: 'POST', url: '/api/imports/preview', headers: auth, payload: { csv } }));
    expect(preview.mapping).toMatchObject({ date: 0, narration: 1, debit: 2, credit: 3 });
    const payload = { accountId, csv, headerRow: preview.headerRow, mapping: preview.mapping, dateOrder: preview.dateOrder };
    const first = json(await app.inject({ method: 'POST', url: '/api/imports', headers: auth, payload }));
    expect(first).toMatchObject({ imported: 4, duplicates: 0, autoCategorized: 3, uncategorized: 1 });
    const second = json(await app.inject({ method: 'POST', url: '/api/imports', headers: auth, payload }));
    expect(second).toMatchObject({ imported: 0, duplicates: 4 });
  });

  it('learns from a manual categorisation', async () => {
    const [mystery] = json(await app.inject({ method: 'GET', url: '/api/transactions?categoryId=uncategorized', headers: auth })).transactions;
    const cats = json(await app.inject({ method: 'GET', url: '/api/categories', headers: auth })).categories;
    const shopping = cats.find((c: { name: string }) => c.name === 'Shopping');
    await app.inject({ method: 'POST', url: `/api/transactions/${mystery.id}/categorize-similar`, headers: auth, payload: { categoryId: shopping.id } });
    const t = json(await app.inject({ method: 'POST', url: '/api/transactions', headers: auth, payload: { accountId, direction: 'OUTFLOW', amount: 100, date: '2026-09-04', narration: 'MYSTERY VENDOR 999' } }));
    expect(t.category.name).toBe('Shopping');
  });

  it('records transfers as a linked pair excluded from spending', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/transactions/transfer', headers: auth, payload: { fromAccountId: accountId, toAccountId: otherAccountId, amount: 1000, date: '2026-09-05' } });
    expect(r.statusCode).toBe(201);
    const insights = json(await app.inject({ method: 'GET', url: '/api/insights?month=2026-09', headers: auth }));
    expect(insights.totals.expenses).toBe(500.25 + 8 + 2500 + 100);
    expect(insights.totals.income).toBe(850_000);
    const leg = json(await app.inject({ method: 'GET', url: `/api/transactions?accountId=${otherAccountId}`, headers: auth })).transactions[0];
    expect(json(await app.inject({ method: 'DELETE', url: `/api/transactions/${leg.id}`, headers: auth })).deleted).toBe(2);
  });

  it('paginates by page number with totals', async () => {
    const p1 = json(await app.inject({ method: 'GET', url: '/api/transactions?page=1&pageSize=4', headers: auth }));
    expect(p1.pagination).toEqual({ page: 1, pageSize: 4, total: 6, totalPages: 2 });
    expect(p1.transactions).toHaveLength(4);
    const p2 = json(await app.inject({ method: 'GET', url: '/api/transactions?page=2&pageSize=4', headers: auth }));
    expect(p2.transactions).toHaveLength(2);
    expect(p2.pagination.page).toBe(2);
    expect(p2.nextCursor).toBeNull();
    const ids = [...p1.transactions, ...p2.transactions].map((t: { id: string }) => t.id);
    expect(new Set(ids).size).toBe(6); // no overlap, no gaps
    // Newest first across the page boundary.
    const dates = [...p1.transactions, ...p2.transactions].map((t: { date: string }) => t.date);
    expect([...dates].sort().reverse()).toEqual(dates);
    const beyond = json(await app.inject({ method: 'GET', url: '/api/transactions?page=9&pageSize=4', headers: auth }));
    expect(beyond.transactions).toEqual([]);
    expect(beyond.pagination.total).toBe(6);
  });

  it('paginates with a stable cursor', async () => {
    const seen = new Set<string>();
    let cursor: string | null = '';
    do {
      const url: string = `/api/transactions?limit=2&cursor=${cursor ?? ''}`;
      const page = json(await app.inject({ method: 'GET', url, headers: auth }));
      page.transactions.forEach((t: { id: string }) => seen.add(t.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen.size).toBe(6);
  });

  it('enforces budgets on expense categories and reports status', async () => {
    const cats = json(await app.inject({ method: 'GET', url: '/api/categories', headers: auth })).categories;
    const transport = cats.find((c: { name: string }) => c.name === 'Transport');
    const salary = cats.find((c: { name: string }) => c.name === 'Salary');
    expect((await app.inject({ method: 'PUT', url: `/api/budgets/${salary.id}`, headers: auth, payload: { limit: 100 } })).statusCode).toBe(400);
    await app.inject({ method: 'PUT', url: `/api/budgets/${transport.id}`, headers: auth, payload: { limit: 400 } });
    const b = json(await app.inject({ method: 'GET', url: '/api/budgets?month=2026-09', headers: auth }));
    expect(b.budgets[0]).toMatchObject({ name: 'Transport', spent: 500.25, status: 'over' });
  });

  it('exports CSV with formula-injection protection', async () => {
    await app.inject({ method: 'POST', url: '/api/transactions', headers: auth, payload: { accountId, direction: 'OUTFLOW', amount: 1, date: '2026-09-06', narration: '=HYPERLINK("http://evil")' } });
    const res = await app.inject({ method: 'GET', url: '/api/transactions/export', headers: auth });
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.body).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
});
