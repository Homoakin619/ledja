import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { withTransaction } from '../../lib/db.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { oid } from '../../lib/ids.js';
import { serializeCategory } from '../../lib/serialize.js';
import { Budget, Category, CATEGORY_KINDS, Rule, SPEND_BUCKETS, Transaction, type CategoryDoc } from '../../models/index.js';

const input = z.object({
  name: z.string().trim().min(1).max(40),
  kind: z.enum(CATEGORY_KINDS),
  bucket: z.enum(SPEND_BUCKETS).default('NONE'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#8a8984'),
  icon: z.string().max(40).default('circle'),
  archived: z.boolean().optional(),
});

export async function assertOwnsCategory(userId: string, categoryId: string | null | undefined): Promise<CategoryDoc | null> {
  if (!categoryId) return null;
  const c = await Category.findOne({ _id: oid(categoryId, 'Category'), userId }).lean<CategoryDoc>();
  if (!c) throw notFound('Category');
  return c;
}

export async function categoryRoutes(app: FastifyInstance) {
  app.get('/', async (req) => {
    const [categories, counts] = await Promise.all([
      Category.find({ userId: req.userId }).sort({ kind: 1, name: 1 }).lean<CategoryDoc[]>(),
      Transaction.aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { userId: new Types.ObjectId(req.userId), categoryId: { $ne: null } } },
        { $group: { _id: '$categoryId', n: { $sum: 1 } } },
      ]),
    ]);
    const byId = new Map(counts.map((c) => [String(c._id), c.n]));
    return { categories: categories.map((c) => ({ ...serializeCategory(c), transactionCount: byId.get(String(c._id)) ?? 0 })) };
  });

  app.post('/', async (req, reply) => {
    const body = input.parse(req.body);
    const c = await Category.create({ ...body, userId: req.userId });
    reply.code(201);
    return serializeCategory(c.toObject() as CategoryDoc);
  });

  app.patch('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const existing = await assertOwnsCategory(req.userId, id);
    const body = input.partial().parse(req.body);
    const c = await Category.findByIdAndUpdate(existing!._id, body, { new: true }).lean<CategoryDoc>();
    return serializeCategory(c!);
  });

  /** Optionally move transactions to another category before deleting. */
  app.delete('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const { reassignTo } = z.object({ reassignTo: z.string().optional() }).parse(req.query);
    const existing = await assertOwnsCategory(req.userId, id);
    const target = reassignTo ? await assertOwnsCategory(req.userId, reassignTo) : null;
    if (target && String(target._id) === id) throw badRequest('Cannot reassign to the same category');
    await withTransaction(async (session) => {
      await Transaction.updateMany({ userId: req.userId, categoryId: existing!._id }, { categoryId: target?._id ?? null }, { session });
      await Rule.deleteMany({ userId: req.userId, categoryId: existing!._id }, { session });
      await Budget.deleteMany({ userId: req.userId, categoryId: existing!._id }, { session });
      await Category.deleteOne({ _id: existing!._id }, { session });
    });
    return { ok: true };
  });
}
