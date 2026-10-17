import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTransaction } from '../../lib/db.js';
import { toMinor } from '../../lib/money.js';
import { serializeAccount } from '../../lib/serialize.js';
import { Account, ACCOUNT_TYPES, ImportBatch, Transaction, type AccountDoc } from '../../models/index.js';
import { accountStats, assertOwnsAccount } from './service.js';

const accountInput = z.object({
  name: z.string().trim().min(1).max(60),
  institution: z.string().trim().min(1).max(60),
  accountNumberLast4: z.string().regex(/^\d{4}$/, 'Last 4 digits only').nullish(),
  type: z.enum(ACCOUNT_TYPES).default('CURRENT'),
  currency: z.string().trim().toUpperCase().length(3).default('NGN'),
  openingBalance: z.union([z.number(), z.string()]).default(0),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  archived: z.boolean().optional(),
});

/** Every account with its current balance, transaction count and last activity. */
export async function listAccounts(userId: string) {
  const [accounts, stats] = await Promise.all([
    Account.find({ userId: userId }).sort({ archived: 1, createdAt: 1 }).lean<AccountDoc[]>(),
    accountStats(userId),
  ]);
  return {
    accounts: accounts.map((a) => {
      const s = stats.get(String(a._id));
      return {
        ...serializeAccount(a, a.openingBalanceMinor + (s?.netMinor ?? 0)),
        transactionCount: s?.count ?? 0,
        lastTransactionDate: s?.lastDate ?? null,
      };
    }),
  };
}

export async function accountRoutes(app: FastifyInstance) {
  app.get('/', async (req) => listAccounts(req.userId));

  app.post('/', async (req, reply) => {
    const { openingBalance, ...body } = accountInput.parse(req.body);
    const account = (await Account.create({ ...body, userId: req.userId, openingBalanceMinor: toMinor(openingBalance) ?? 0 })).toObject() as AccountDoc;
    reply.code(201);
    return serializeAccount(account, account.openingBalanceMinor);
  });

  app.patch('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const existing = await assertOwnsAccount(req.userId, id);
    const { openingBalance, ...body } = accountInput.partial().parse(req.body);
    const account = await Account.findByIdAndUpdate(
      existing._id,
      { ...body, ...(openingBalance !== undefined ? { openingBalanceMinor: toMinor(openingBalance) ?? 0 } : {}) },
      { new: true },
    ).lean<AccountDoc>();
    const net = (await accountStats(req.userId, [existing._id])).get(id)?.netMinor ?? 0;
    return serializeAccount(account!, account!.openingBalanceMinor + net);
  });

  /** Deleting an account deletes its transactions. Prefer archiving to keep history. */
  app.delete('/:id', async (req) => {
    const { id } = req.params as { id: string };
    const account = await assertOwnsAccount(req.userId, id);
    await withTransaction(async (session) => {
      // Removing one leg of a transfer must remove the other leg too.
      const groups = await Transaction.distinct('transferGroupId', { accountId: account._id, transferGroupId: { $type: 'string' } }).session(session);
      if (groups.length) await Transaction.deleteMany({ userId: req.userId, transferGroupId: { $in: groups } }, { session });
      await Transaction.deleteMany({ accountId: account._id }, { session });
      await ImportBatch.deleteMany({ accountId: account._id }, { session });
      await Account.deleteOne({ _id: account._id }, { session });
    });
    return { ok: true };
  });
}
