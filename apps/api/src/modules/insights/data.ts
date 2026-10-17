import { Types } from 'mongoose';
import { daysInMonthUTC, todayUTC } from '../../lib/dates.js';
import { Account, Category, Transaction, type AccountDoc, type CategoryDoc } from '../../models/index.js';
import { accountStats } from '../accounts/service.js';
import type { CategoryInfo, MonthlyRow, OutflowTxn } from './analytics.js';

export const monthStart = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1));
};
export const monthEndExclusive = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 1));
};
export const currentMonth = () => todayUTC().toISOString().slice(0, 7);

/** Where in the month we are, for pace projections. Null for past months. */
export function monthProgress(month: string) {
  const today = todayUTC();
  if (today.toISOString().slice(0, 7) !== month) return null;
  return { dayOfMonth: today.getUTCDate(), daysInMonth: daysInMonthUTC(today) };
}

export async function loadCategories(userId: string) {
  const cats = await Category.find({ userId }).lean<CategoryDoc[]>();
  return new Map<string, CategoryInfo>(
    cats.map((c) => [String(c._id), { id: String(c._id), name: c.name, kind: c.kind, bucket: c.bucket, color: c.color }]),
  );
}

export async function loadAccounts(userId: string, currency: string) {
  const accounts = await Account.find({ userId, currency }).lean<AccountDoc[]>();
  return accounts;
}

const LIQUID = new Set(['CURRENT', 'SAVINGS', 'DOMICILIARY', 'WALLET', 'CASH']);

export async function liquidBalance(userId: string, accounts: AccountDoc[]) {
  const liquid = accounts.filter((a) => LIQUID.has(a.type) && !a.archived);
  if (!liquid.length) return 0;
  const stats = await accountStats(userId, liquid.map((a) => a._id));
  return liquid.reduce((s, a) => s + a.openingBalanceMinor + (stats.get(String(a._id))?.netMinor ?? 0), 0);
}

/** Month × category × direction totals, transfers between own accounts excluded. */
export async function loadMonthly(userId: string, accountIds: Types.ObjectId[], from: Date, toExclusive: Date): Promise<MonthlyRow[]> {
  const rows = await Transaction.aggregate<{ _id: { m: string; c: Types.ObjectId | null; d: 'INFLOW' | 'OUTFLOW' }; total: number; count: number }>([
    { $match: { userId: new Types.ObjectId(userId), accountId: { $in: accountIds }, date: { $gte: from, $lt: toExclusive }, transferGroupId: null } },
    {
      $group: {
        _id: { m: { $dateToString: { format: '%Y-%m', date: '$date' } }, c: '$categoryId', d: '$direction' },
        total: { $sum: '$amountMinor' },
        count: { $sum: 1 },
      },
    },
  ]);
  return rows.map((r) => ({ month: r._id.m, categoryId: r._id.c ? String(r._id.c) : null, direction: r._id.d, total: r.total, count: r.count }));
}

export async function loadOutflows(userId: string, accountIds: Types.ObjectId[], from: Date, toExclusive: Date, excludeCategoryIds: string[]): Promise<OutflowTxn[]> {
  const rows = await Transaction.find({
    userId,
    accountId: { $in: accountIds },
    direction: 'OUTFLOW',
    transferGroupId: null,
    date: { $gte: from, $lt: toExclusive },
    categoryId: { $nin: excludeCategoryIds.map((id) => new Types.ObjectId(id)) },
  })
    .select('date amountMinor counterparty narration categoryId')
    .lean();
  return rows.map((t) => ({
    id: String(t._id),
    date: t.date,
    amountMinor: t.amountMinor,
    counterparty: t.counterparty ?? null,
    narration: t.narration,
    categoryId: t.categoryId ? String(t.categoryId) : null,
  }));
}

/** Month of the earliest transaction across these accounts, or null if there are none. */
export async function firstMonth(userId: string, accountIds: Types.ObjectId[]): Promise<string | null> {
  const first = await Transaction.findOne({ userId, accountId: { $in: accountIds } }).sort({ date: 1 }).select('date').lean();
  return first ? first.date.toISOString().slice(0, 7) : null;
}

/** All-time top payees, aggregated in Mongo so lifetime history never loads into memory. */
export async function topCounterpartiesSince(userId: string, accountIds: Types.ObjectId[], from: Date, excludeCategoryIds: string[], limit = 10) {
  const rows = await Transaction.aggregate<{ _id: string | null; total: number; count: number; categoryId: Types.ObjectId | null }>([
    {
      $match: {
        userId: new Types.ObjectId(userId),
        accountId: { $in: accountIds },
        direction: 'OUTFLOW',
        transferGroupId: null,
        date: { $gte: from },
        categoryId: { $nin: excludeCategoryIds.map((id) => new Types.ObjectId(id)) },
      },
    },
    { $group: { _id: '$counterparty', total: { $sum: '$amountMinor' }, count: { $sum: 1 }, categoryId: { $first: '$categoryId' } } },
    { $sort: { total: -1 } },
    { $limit: limit },
  ]);
  return rows.map((r) => ({ name: r._id ?? 'Unknown', total: r.total, count: r.count, categoryId: r.categoryId ? String(r.categoryId) : null }));
}

export function currencyFormatter(currency: string) {
  let nf: Intl.NumberFormat;
  try {
    nf = new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 0 });
  } catch {
    nf = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 });
  }
  return (minor: number) => nf.format(Math.round(minor / 100));
}
