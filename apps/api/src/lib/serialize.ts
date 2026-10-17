import type { AccountDoc, CategoryDoc, TransactionDoc } from '../models/index.js';
import { isoDate } from './dates.js';
import { toMajor } from './money.js';

/** Converts a lean doc's _id / ObjectId fields into plain string ids. */
export function clean<T extends { _id: unknown }>(doc: T) {
  const out: Record<string, unknown> = { id: String(doc._id) };
  for (const [k, v] of Object.entries(doc)) {
    if (k === '_id' || k === 'userId') continue;
    out[k] = v && typeof v === 'object' && '_bsontype' in v ? String(v) : v;
  }
  return out as Omit<T, '_id' | 'userId'> & { id: string };
}

export function serializeAccount(a: AccountDoc, balanceMinor: number) {
  const { openingBalanceMinor, ...rest } = clean(a);
  return { ...rest, openingBalance: toMajor(openingBalanceMinor), balance: toMajor(balanceMinor) };
}

export function serializeCategory(c: CategoryDoc) {
  return clean(c);
}

type TxnWithCategory = TransactionDoc & { category?: CategoryDoc | null };

export function serializeTransaction(t: TxnWithCategory) {
  const { amountMinor, balanceAfterMinor, dedupeHash: _d, category, ...rest } = clean(t);
  return {
    ...rest,
    date: isoDate(t.date),
    amount: toMajor(amountMinor),
    balanceAfter: balanceAfterMinor === null || balanceAfterMinor === undefined ? null : toMajor(balanceAfterMinor),
    category: category
      ? { id: String(category._id), name: category.name, color: category.color, icon: category.icon, kind: category.kind }
      : null,
  };
}
