import { Types } from 'mongoose';
import { notFound } from '../../lib/errors.js';
import { oid } from '../../lib/ids.js';
import { Account, Transaction, type AccountDoc } from '../../models/index.js';

export interface AccountStats {
  netMinor: number;
  count: number;
  lastDate: Date | null;
}

/** Net movement (inflows − outflows), count and last activity per account, in one aggregation. */
export async function accountStats(userId: string, accountIds?: Types.ObjectId[]): Promise<Map<string, AccountStats>> {
  const rows = await Transaction.aggregate<{ _id: Types.ObjectId; net: number; count: number; last: Date }>([
    { $match: { userId: new Types.ObjectId(userId), ...(accountIds ? { accountId: { $in: accountIds } } : {}) } },
    {
      $group: {
        _id: '$accountId',
        net: { $sum: { $cond: [{ $eq: ['$direction', 'INFLOW'] }, '$amountMinor', { $multiply: ['$amountMinor', -1] }] } },
        count: { $sum: 1 },
        last: { $max: '$date' },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), { netMinor: r.net, count: r.count, lastDate: r.last }]));
}

export async function assertOwnsAccount(userId: string, accountId: string): Promise<AccountDoc> {
  const a = await Account.findOne({ _id: oid(accountId, 'Account'), userId }).lean<AccountDoc>();
  if (!a) throw notFound('Account');
  return a;
}
