import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { Types, type FilterQuery } from 'mongoose';
import { z } from 'zod';
import { isoDate, parseBankDate } from '../../lib/dates.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { isOid, oid } from '../../lib/ids.js';
import { toMajor, toMinor } from '../../lib/money.js';
import { serializeTransaction } from '../../lib/serialize.js';
import { Account, Category, DIRECTIONS, Rule, Transaction, type AccountDoc, type CategoryDoc, type TransactionDoc } from '../../models/index.js';
import { assertOwnsAccount } from '../accounts/service.js';
import { assertOwnsCategory } from '../categories/routes.js';
import { categorize, extractCounterparty } from '../rules/engine.js';
import { applyRules, loadCompiledRules } from '../rules/routes.js';

const money = z.union([z.number(), z.string()]).transform((v, ctx) => {
  const m = toMinor(v);
  if (m === null || m <= 0) {
    ctx.addIssue({ code: 'custom', message: 'Amount must be a positive number' });
    return z.NEVER;
  }
  return m;
});

const dateStr = z.string().transform((v, ctx) => {
  const d = parseBankDate(v, 'YMD');
  if (!d) {
    ctx.addIssue({ code: 'custom', message: 'Invalid date' });
    return z.NEVER;
  }
  return d;
});

export const filters = z.object({
  accountId: z.string().optional(),
  categoryId: z.string().optional(), // "uncategorized" is a sentinel
  direction: z.enum(DIRECTIONS).optional(),
  from: dateStr.optional(),
  to: dateStr.optional(),
  q: z.string().trim().max(100).optional(),
  counterparty: z.string().max(100).optional(),
  minAmount: z.coerce.number().nonnegative().optional(),
  maxAmount: z.coerce.number().nonnegative().optional(),
});

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NONE = new Types.ObjectId('000000000000000000000000'); // matches nothing — used for malformed ids in filters

export function buildFilter(userId: string, f: z.infer<typeof filters>): FilterQuery<TransactionDoc> {
  const q: FilterQuery<TransactionDoc> = { userId: new Types.ObjectId(userId) };
  if (f.accountId) q.accountId = isOid(f.accountId) ? new Types.ObjectId(f.accountId) : NONE;
  if (f.categoryId) q.categoryId = f.categoryId === 'uncategorized' ? null : isOid(f.categoryId) ? new Types.ObjectId(f.categoryId) : NONE;
  if (f.direction) q.direction = f.direction;
  if (f.counterparty) q.counterparty = f.counterparty;
  if (f.from || f.to) q.date = { ...(f.from ? { $gte: f.from } : {}), ...(f.to ? { $lte: f.to } : {}) };
  if (f.minAmount !== undefined || f.maxAmount !== undefined) {
    q.amountMinor = {
      ...(f.minAmount !== undefined ? { $gte: toMinor(f.minAmount)! } : {}),
      ...(f.maxAmount !== undefined ? { $lte: toMinor(f.maxAmount)! } : {}),
    };
  }
  if (f.q) {
    const re = new RegExp(escapeRegex(f.q), 'i');
    q.$or = [{ narration: re }, { counterparty: re }, { notes: re }, { reference: re }];
  }
  return q;
}

const encodeCursor = (d: Date, id: Types.ObjectId) => Buffer.from(`${isoDate(d)}|${id}`).toString('base64url');
function decodeCursor(c: string): { date: Date; id: Types.ObjectId } | null {
  const [d, id] = Buffer.from(c, 'base64url').toString().split('|');
  const date = d ? parseBankDate(d, 'YMD') : null;
  return date && isOid(id) ? { date, id: new Types.ObjectId(id) } : null;
}

export async function categoryMap(userId: string) {
  const cats = await Category.find({ userId }).lean<CategoryDoc[]>();
  return new Map(cats.map((c) => [String(c._id), c]));
}

export const withCategory = (t: TransactionDoc, cats: Map<string, CategoryDoc>) =>
  serializeTransaction({ ...t, category: t.categoryId ? (cats.get(String(t.categoryId)) ?? null) : null });

async function ownedTransaction(userId: string, id: string) {
  const t = await Transaction.findOne({ _id: oid(id, 'Transaction'), userId }).lean<TransactionDoc>();
  if (!t) throw notFound('Transaction');
  return t;
}

export async function transactionRoutes(app: FastifyInstance) {
  /**
   * Two pagination modes over the same (date desc, _id desc) ordering:
   *  - page mode (default): ?page=&pageSize= with total counts, for numbered pages in the web app;
   *  - cursor mode: ?cursor=&limit= for infinite scroll (mobile). Stable under inserts, no totals after page one.
   */
  app.get('/', async (req) => {
    const q = filters
      .extend({
        cursor: z.string().optional(),
        page: z.coerce.number().int().min(1).max(100_000).optional(),
        pageSize: z.coerce.number().int().min(1).max(200).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(req.query);
    const filter = buildFilter(req.userId, q);
    const size = q.pageSize ?? q.limit ?? 50;
    const sort = { date: -1, _id: -1 } as const;
    const totalsOf = () =>
      Transaction.aggregate<{ _id: string; sum: number; n: number }>([
        { $match: filter },
        { $group: { _id: '$direction', sum: { $sum: '$amountMinor' }, n: { $sum: 1 } } },
      ]);
    const shapeTotals = (rows: { _id: string; sum: number; n: number }[]) => ({
      inflow: toMajor(rows.find((t) => t._id === 'INFLOW')?.sum ?? 0),
      outflow: toMajor(rows.find((t) => t._id === 'OUTFLOW')?.sum ?? 0),
      count: rows.reduce((n, t) => n + t.n, 0),
    });

    if (q.cursor !== undefined) {
      const cur = decodeCursor(q.cursor);
      const pageFilter = cur ? { $and: [filter, { $or: [{ date: { $lt: cur.date } }, { date: cur.date, _id: { $lt: cur.id } }] }] } : filter;
      const [rows, cats] = await Promise.all([Transaction.find(pageFilter).sort(sort).limit(size + 1).lean<TransactionDoc[]>(), categoryMap(req.userId)]);
      const page = rows.slice(0, size);
      const last = page[page.length - 1];
      return {
        transactions: page.map((t) => withCategory(t, cats)),
        nextCursor: rows.length > size && last ? encodeCursor(last.date, last._id) : null,
        totals: null,
      };
    }

    const pageNo = q.page ?? 1;
    const [rows, totals, cats] = await Promise.all([
      Transaction.find(filter).sort(sort).skip((pageNo - 1) * size).limit(size).lean<TransactionDoc[]>(),
      totalsOf(),
      categoryMap(req.userId),
    ]);
    const t = shapeTotals(totals);
    const last = rows[rows.length - 1];
    return {
      transactions: rows.map((r) => withCategory(r, cats)),
      // Lets a client switch to cursor mode from here (e.g. continue scrolling).
      nextCursor: pageNo * size < t.count && last ? encodeCursor(last.date, last._id) : null,
      totals: t,
      pagination: { page: pageNo, pageSize: size, total: t.count, totalPages: Math.max(1, Math.ceil(t.count / size)) },
    };
  });

  app.get('/export', async (req, reply) => {
    const filter = buildFilter(req.userId, filters.parse(req.query));
    const [rows, cats, accounts] = await Promise.all([
      Transaction.find(filter).sort({ date: -1, _id: -1 }).limit(50_000).lean<TransactionDoc[]>(),
      categoryMap(req.userId),
      Account.find({ userId: req.userId }).lean<AccountDoc[]>(),
    ]);
    const acc = new Map(accounts.map((a) => [String(a._id), a]));
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);
      // Neutralise spreadsheet formula injection as well as quoting.
      const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
      return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const header = 'Date,Account,Direction,Amount,Currency,Category,Counterparty,Narration,Reference,Notes';
    const lines = rows.map((t) => {
      const a = acc.get(String(t.accountId));
      return [isoDate(t.date), a?.name, t.direction, toMajor(t.amountMinor).toFixed(2), a?.currency, cats.get(String(t.categoryId))?.name, t.counterparty, t.narration, t.reference, t.notes]
        .map(esc)
        .join(',');
    });
    reply.header('content-type', 'text/csv; charset=utf-8');
    reply.header('content-disposition', `attachment; filename="ledger-transactions-${isoDate(new Date())}.csv"`);
    return [header, ...lines].join('\n');
  });

  /** Distinct counterparties by frequency, for autocomplete & filters. */
  app.get('/counterparties', async (req) => {
    const rows = await Transaction.aggregate<{ _id: string; n: number }>([
      { $match: { userId: new Types.ObjectId(req.userId), counterparty: { $ne: null } } },
      { $group: { _id: '$counterparty', n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 200 },
    ]);
    return { counterparties: rows.map((r) => ({ name: r._id, count: r.n })) };
  });

  app.post('/', async (req, reply) => {
    const body = z
      .object({
        accountId: z.string(),
        direction: z.enum(DIRECTIONS),
        amount: money,
        date: dateStr,
        narration: z.string().trim().min(1).max(500),
        categoryId: z.string().nullish(),
        reference: z.string().trim().max(100).nullish(),
        notes: z.string().trim().max(1000).nullish(),
      })
      .parse(req.body);
    const account = await assertOwnsAccount(req.userId, body.accountId);
    await assertOwnsCategory(req.userId, body.categoryId);

    let categoryId = body.categoryId ?? null;
    let autoCategorized = false;
    if (!categoryId) {
      categoryId = categorize(await loadCompiledRules(req.userId), body.narration, body.direction);
      autoCategorized = categoryId !== null;
    }
    const { amount, ...rest } = body;
    const t = await Transaction.create({
      ...rest,
      accountId: account._id,
      userId: req.userId,
      amountMinor: amount,
      categoryId,
      autoCategorized,
      counterparty: extractCounterparty(body.narration),
    });
    reply.code(201);
    return withCategory(t.toObject() as TransactionDoc, await categoryMap(req.userId));
  });

  app.post('/transfer', async (req, reply) => {
    const body = z
      .object({
        fromAccountId: z.string(),
        toAccountId: z.string(),
        amount: money,
        date: dateStr,
        narration: z.string().trim().max(500).default('Transfer between my accounts'),
      })
      .parse(req.body);
    if (body.fromAccountId === body.toAccountId) throw badRequest('Choose two different accounts');
    const [from, to] = await Promise.all([assertOwnsAccount(req.userId, body.fromAccountId), assertOwnsAccount(req.userId, body.toAccountId)]);
    if (from.currency !== to.currency) throw badRequest('Cross-currency transfers are not supported yet');
    const cat = await Category.findOne({ userId: req.userId, kind: 'TRANSFER', archived: false }).lean<CategoryDoc>();
    const transferGroupId = randomUUID();
    const common = { userId: req.userId, amountMinor: body.amount, date: body.date, categoryId: cat?._id ?? null, transferGroupId };
    await Transaction.insertMany([
      { ...common, accountId: from._id, direction: 'OUTFLOW', narration: `${body.narration} → ${to.name}`, counterparty: to.name },
      { ...common, accountId: to._id, direction: 'INFLOW', narration: `${body.narration} ← ${from.name}`, counterparty: from.name },
    ]);
    reply.code(201);
    return { transferGroupId };
  });

  app.patch('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const existing = await ownedTransaction(req.userId, id);
    const body = z
      .object({
        accountId: z.string().optional(),
        direction: z.enum(DIRECTIONS).optional(),
        amount: money.optional(),
        date: dateStr.optional(),
        narration: z.string().trim().min(1).max(500).optional(),
        categoryId: z.string().nullable().optional(),
        reference: z.string().trim().max(100).nullish(),
        notes: z.string().trim().max(1000).nullish(),
      })
      .parse(req.body);
    if (body.accountId) await assertOwnsAccount(req.userId, body.accountId);
    await assertOwnsCategory(req.userId, body.categoryId);
    if (existing.transferGroupId && (body.amount || body.accountId || body.direction)) {
      throw badRequest('Edit transfers by deleting and recreating them');
    }
    const { amount, ...rest } = body;
    const t = await Transaction.findByIdAndUpdate(
      existing._id,
      {
        ...rest,
        ...(amount ? { amountMinor: amount } : {}),
        ...(body.categoryId !== undefined ? { autoCategorized: false } : {}),
        ...(body.narration ? { counterparty: extractCounterparty(body.narration) } : {}),
      },
      { new: true },
    ).lean<TransactionDoc>();
    return withCategory(t!, await categoryMap(req.userId));
  });

  /**
   * The learning loop: recategorise every transaction from the same counterparty
   * and (optionally) save a rule so future imports land in the right place.
   */
  app.post('/:id/categorize-similar', async (req) => {
    const { id } = req.params as { id: string };
    const { categoryId, createRule } = z.object({ categoryId: z.string(), createRule: z.boolean().default(true) }).parse(req.body);
    const t = await ownedTransaction(req.userId, id);
    const cat = await assertOwnsCategory(req.userId, categoryId);
    await Transaction.updateOne({ _id: t._id }, { categoryId: cat!._id, autoCategorized: false });
    if (!t.counterparty) return { updated: 1, ruleCreated: false };

    if (createRule) {
      await Rule.updateOne(
        { userId: req.userId, pattern: t.counterparty, matchType: 'CONTAINS', direction: t.direction },
        { $set: { categoryId: cat!._id, priority: 5 } },
        { upsert: true },
      );
    }
    // Respect other manual choices: only move rows a rule chose or nobody chose.
    const r = await Transaction.updateMany(
      { userId: req.userId, counterparty: t.counterparty, direction: t.direction, _id: { $ne: t._id }, $or: [{ categoryId: null }, { autoCategorized: true }] },
      { categoryId: cat!._id, autoCategorized: true },
    );
    return { updated: r.modifiedCount + 1, ruleCreated: createRule };
  });

  app.post('/bulk', async (req) => {
    const body = z
      .object({ ids: z.array(z.string()).min(1).max(1000), action: z.enum(['categorize', 'delete']), categoryId: z.string().nullish() })
      .parse(req.body);
    const ids = body.ids.filter(isOid).map((i) => new Types.ObjectId(i));
    const filter = { userId: req.userId, _id: { $in: ids } };
    if (body.action === 'delete') {
      const groups = await Transaction.distinct('transferGroupId', { ...filter, transferGroupId: { $type: 'string' } });
      const r = await Transaction.deleteMany({ userId: req.userId, $or: [{ _id: { $in: ids } }, { transferGroupId: { $in: groups } }] });
      return { count: r.deletedCount };
    }
    const cat = await assertOwnsCategory(req.userId, body.categoryId);
    const r = await Transaction.updateMany(filter, { categoryId: cat?._id ?? null, autoCategorized: false });
    return { count: r.modifiedCount };
  });

  app.post('/recategorize', async (req) => ({ updated: await applyRules(req.userId) }));

  app.delete('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const t = await ownedTransaction(req.userId, id);
    // Deleting either leg of a transfer removes both.
    const r = await Transaction.deleteMany(t.transferGroupId ? { userId: req.userId, transferGroupId: t.transferGroupId } : { _id: t._id });
    return { deleted: r.deletedCount };
  });
}
