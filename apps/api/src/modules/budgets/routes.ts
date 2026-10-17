import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { badRequest } from '../../lib/errors.js';
import { toMajor, toMinor } from '../../lib/money.js';
import { Account, Budget, User, type UserDoc } from '../../models/index.js';
import { assertOwnsCategory } from '../categories/routes.js';
import * as A from '../insights/analytics.js';
import { currentMonth, loadCategories, loadMonthly, monthEndExclusive, monthProgress, monthStart } from '../insights/data.js';

/** Budget status for a month, plus a suggested limit for every expense category (3-month average). */
export async function getBudgets(userId: string, input: { month?: string } = {}) {
  const { month = currentMonth() } = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() }).parse(input);
  const user = await User.findById(userId).lean<UserDoc>();
  const accounts = await Account.find({ userId: userId, currency: user?.baseCurrency ?? 'NGN' }).select('_id').lean();
  const [cats, budgets, monthly] = await Promise.all([
    loadCategories(userId),
    Budget.find({ userId: userId }).lean(),
    loadMonthly(userId, accounts.map((a) => a._id as Types.ObjectId), monthStart(A.shiftMonth(month, -3)), monthEndExclusive(month)),
  ]);
  const status = A.budgetStatus(
    budgets.map((b) => ({ categoryId: String(b.categoryId), limitMinor: b.limitMinor })),
    monthly,
    month,
    cats,
    monthProgress(month),
  );
  const history = [1, 2, 3].map((i) => A.categorySpend(monthly, A.shiftMonth(month, -i), cats));
  const current = A.categorySpend(monthly, month, cats);
  const budgeted = new Set(status.map((s) => s.categoryId));
  const roundUp = (minor: number) => Math.ceil(minor / 100_000) * 100_000; // nearest 1,000 major units

  return {
    month,
    currency: user?.baseCurrency ?? 'NGN',
    budgets: status.map((b) => ({ ...b, limit: toMajor(b.limit), spent: toMajor(b.spent), remaining: toMajor(b.remaining), projected: toMajor(b.projected) })),
    totals: {
      limit: toMajor(status.reduce((s, b) => s + b.limit, 0)),
      spent: toMajor(status.reduce((s, b) => s + b.spent, 0)),
    },
    suggestions: [...cats.values()]
      .filter((c) => c.kind === 'EXPENSE' && !budgeted.has(c.id))
      .map((c) => {
        const avg = history.reduce((s, m) => s + (m.get(c.id) ?? 0), 0) / 3;
        return { categoryId: c.id, name: c.name, color: c.color, bucket: c.bucket, average3: toMajor(Math.round(avg)), suggested: toMajor(roundUp(avg)), spent: toMajor(current.get(c.id) ?? 0) };
      })
      .sort((a, b) => b.average3 - a.average3),
  };
}

export async function budgetRoutes(app: FastifyInstance) {
  app.get('/', async (req) => getBudgets(req.userId, req.query as { month?: string }));

  app.put('/:categoryId', async (req) => {
    const { categoryId } = req.params as { categoryId: string };
    const { limit } = z.object({ limit: z.union([z.number(), z.string()]) }).parse(req.body);
    const limitMinor = toMinor(limit);
    if (!limitMinor || limitMinor <= 0) throw badRequest('Budget must be a positive amount');
    const cat = await assertOwnsCategory(req.userId, categoryId);
    if (cat!.kind !== 'EXPENSE') throw badRequest('Budgets apply to expense categories');
    await Budget.updateOne({ userId: req.userId, categoryId: cat!._id }, { $set: { limitMinor } }, { upsert: true });
    return { ok: true };
  });

  app.delete('/:categoryId', async (req) => {
    const { categoryId } = req.params as { categoryId: string };
    const cat = await assertOwnsCategory(req.userId, categoryId);
    await Budget.deleteOne({ userId: req.userId, categoryId: cat!._id });
    return { ok: true };
  });
}
