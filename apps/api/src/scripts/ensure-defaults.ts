/**
 * Brings existing users up to date with new default categories and rules.
 * Idempotent and conservative:
 *  - adds a default category only if the user has none with that name;
 *  - adds default rules only for categories created in this run (so rules a user
 *    deliberately deleted never come back);
 *  - re-runs rules over transactions that nobody categorised by hand;
 *  - renames categories (RENAMES) in place, keeping their transactions, rules and budgets;
 *  - applies KIND_CHANGES only where the category still has its old default type.
 */
import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../lib/db.js';
import { Category, Rule, User } from '../models/index.js';
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from '../modules/categories/defaults.js';
import { applyRules } from '../modules/rules/routes.js';

/** Defaults renamed after release. Skipped for a user who already has a category with the new name. */
const RENAMES = [{ from: 'POS & Cash Withdrawal', to: 'Cash Withdrawal' }] as const;
/** Defaults whose type changed after release. Only rows still on the old default are touched. */
const KIND_CHANGES = [{ name: 'Loan Received', from: 'LOAN', to: 'INCOME' }] as const;

await connectDb(env.MONGODB_URI);

// Renames run first so the "missing categories" step below doesn't create a duplicate.
for (const r of RENAMES) {
  for (const c of await Category.find({ name: r.from }).select('userId').lean()) {
    if (await Category.exists({ userId: c.userId, name: r.to })) continue;
    await Category.updateOne({ _id: c._id }, { name: r.to });
    console.log(`✓ renamed "${r.from}" to "${r.to}" for user ${c.userId}`);
  }
}

for (const k of KIND_CHANGES) {
  const r = await Category.updateMany({ name: k.name, kind: k.from }, { kind: k.to });
  if (r.modifiedCount) console.log(`✓ moved "${k.name}" from ${k.from} to ${k.to} for ${r.modifiedCount} users`);
}

const users = await User.find().select('_id email').lean();
for (const user of users) {
  const existing = new Set((await Category.find({ userId: user._id }).select('name').lean()).map((c) => c.name));
  const missing = DEFAULT_CATEGORIES.filter((c) => !existing.has(c.name));
  if (!missing.length) continue;

  const created = await Category.insertMany(missing.map((c) => ({ ...c, userId: user._id })));
  const ids = new Map(created.map((c) => [c.name, c._id]));
  const rules = DEFAULT_RULES.filter((r) => ids.has(r.category));
  if (rules.length) {
    await Rule.insertMany(
      rules.map((r) => ({ userId: user._id, categoryId: ids.get(r.category), pattern: r.pattern, matchType: 'REGEX', direction: r.direction ?? null, priority: r.priority })),
    );
  }
  const updated = await applyRules(String(user._id));
  console.log(`✓ ${user.email}: +${created.length} categories (${missing.map((c) => c.name).join(', ')}), +${rules.length} rules, ${updated} transactions recategorised`);
}
console.log(`Checked ${users.length} users.`);
await disconnectDb();
