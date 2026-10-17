import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { badRequest, notFound } from '../../lib/errors.js';
import { oid } from '../../lib/ids.js';
import { clean } from '../../lib/serialize.js';
import { Category, DIRECTIONS, MATCH_TYPES, Rule, Transaction, type CategoryDoc, type RuleDoc } from '../../models/index.js';
import { assertOwnsCategory } from '../categories/routes.js';
import { categorize, compileRules, validatePattern } from './engine.js';

const input = z.object({
  categoryId: z.string(),
  pattern: z.string().trim().min(1).max(300),
  matchType: z.enum(MATCH_TYPES).default('CONTAINS'),
  direction: z.enum(DIRECTIONS).nullish(),
  priority: z.number().int().min(0).max(10_000).default(50),
});

export async function loadCompiledRules(userId: string) {
  const rules = await Rule.find({ userId }).lean<RuleDoc[]>();
  return compileRules(
    rules.map((r) => ({
      id: String(r._id),
      categoryId: String(r.categoryId),
      pattern: r.pattern,
      matchType: r.matchType,
      direction: r.direction ?? null,
      priority: r.priority,
    })),
  );
}

/**
 * Re-runs rules over transactions. By default only touches rows the user hasn't
 * categorised by hand (uncategorised or previously auto-categorised).
 */
export async function applyRules(userId: string, opts: { includeManual?: boolean } = {}) {
  const rules = await loadCompiledRules(userId);
  const filter = { userId: new Types.ObjectId(userId), ...(opts.includeManual ? {} : { $or: [{ categoryId: null }, { autoCategorized: true }] }) };
  const cursor = Transaction.find(filter).select('narration direction categoryId').lean().cursor({ batchSize: 1000 });

  let ops: Parameters<typeof Transaction.bulkWrite>[0] = [];
  let updated = 0;
  const flush = async () => {
    if (!ops.length) return;
    updated += (await Transaction.bulkWrite(ops, { ordered: false })).modifiedCount;
    ops = [];
  };
  // Streamed so this stays flat in memory for large histories.
  for await (const t of cursor) {
    const cat = categorize(rules, t.narration, t.direction);
    if (cat && cat !== String(t.categoryId)) {
      ops.push({ updateOne: { filter: { _id: t._id }, update: { categoryId: new Types.ObjectId(cat), autoCategorized: true } } });
      if (ops.length >= 1000) await flush();
    }
  }
  await flush();
  return updated;
}

function serializeRule(r: RuleDoc, cats: Map<string, CategoryDoc>) {
  const c = cats.get(String(r.categoryId));
  return { ...clean(r), category: c ? { id: String(c._id), name: c.name, color: c.color } : null };
}

export async function ruleRoutes(app: FastifyInstance) {
  app.get('/', async (req) => {
    const [rules, cats] = await Promise.all([
      Rule.find({ userId: req.userId }).sort({ priority: 1, createdAt: 1 }).lean<RuleDoc[]>(),
      Category.find({ userId: req.userId }).lean<CategoryDoc[]>(),
    ]);
    const byId = new Map(cats.map((c) => [String(c._id), c]));
    return { rules: rules.map((r) => serializeRule(r, byId)) };
  });

  app.post('/', async (req, reply) => {
    const body = input.parse(req.body);
    const err = validatePattern(body.pattern, body.matchType);
    if (err) throw badRequest(err, 'INVALID_PATTERN');
    const cat = await assertOwnsCategory(req.userId, body.categoryId);
    const rule = (await Rule.create({ ...body, direction: body.direction ?? null, userId: req.userId })).toObject() as RuleDoc;
    const { apply } = z.object({ apply: z.enum(['true', 'false']).default('true') }).parse(req.query);
    const applied = apply === 'true' ? await applyRules(req.userId) : 0;
    reply.code(201);
    return { rule: serializeRule(rule, new Map([[String(cat!._id), cat!]])), applied };
  });

  app.patch('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const body = input.partial().parse(req.body);
    const existing = await Rule.findOne({ _id: oid(id, 'Rule'), userId: req.userId }).lean<RuleDoc>();
    if (!existing) throw notFound('Rule');
    const err = validatePattern(body.pattern ?? existing.pattern, body.matchType ?? existing.matchType);
    if (err) throw badRequest(err, 'INVALID_PATTERN');
    if (body.categoryId) await assertOwnsCategory(req.userId, body.categoryId);
    const rule = await Rule.findByIdAndUpdate(existing._id, body, { new: true }).lean<RuleDoc>();
    const cat = await Category.findById(rule!.categoryId).lean<CategoryDoc>();
    return serializeRule(rule!, new Map(cat ? [[String(cat._id), cat]] : []));
  });

  app.delete('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const r = await Rule.deleteOne({ _id: oid(id, 'Rule'), userId: req.userId });
    if (r.deletedCount === 0) throw notFound('Rule');
    return { ok: true };
  });

  /** Dry-run a pattern against your recent history before saving it. */
  app.post('/test', async (req) => {
    const body = input.pick({ pattern: true, matchType: true, direction: true }).parse(req.body);
    const err = validatePattern(body.pattern, body.matchType);
    if (err) throw badRequest(err, 'INVALID_PATTERN');
    const [rule] = compileRules([{ id: 't', categoryId: 't', priority: 0, pattern: body.pattern, matchType: body.matchType, direction: body.direction ?? null }]);
    const recent = await Transaction.find({ userId: req.userId }).select('narration direction').sort({ date: -1 }).limit(2000).lean();
    const matches = recent.filter((t) => (!body.direction || t.direction === body.direction) && rule!.test(t.narration.slice(0, 500)));
    return { count: matches.length, sample: matches.slice(0, 10).map((m) => m.narration) };
  });

  app.post('/apply', async (req) => {
    const { includeManual } = z.object({ includeManual: z.boolean().default(false) }).parse(req.body ?? {});
    return { updated: await applyRules(req.userId, { includeManual }) };
  });
}
