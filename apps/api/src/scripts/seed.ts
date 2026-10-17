/**
 * Seeds a demo user with ~9 months of realistic Nigerian bank activity so every
 * insight has something to show.  Login: demo@ledger.app / DemoLedger2026
 */
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../lib/db.js';
import { addMonthsUTC, startOfMonthUTC, todayUTC } from '../lib/dates.js';
import { sha1 } from '../lib/tokens.js';
import { Account, Budget, Category, ImportBatch, Rule, Session, Transaction, User } from '../models/index.js';
import { seedDefaults } from '../modules/auth/service.js';
import { categorize, extractCounterparty } from '../modules/rules/engine.js';
import { loadCompiledRules } from '../modules/rules/routes.js';

const EMAIL = 'demo@ledger.app';
const PASSWORD = 'DemoLedger2026';

// Deterministic PRNG so the demo looks the same every time.
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const between = (a: number, b: number) => Math.round(a + rand() * (b - a));
const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!;
const ref = () => String(between(100000000, 999999999)) + String(between(100000, 999999));

await connectDb(env.MONGODB_URI);

const existing = await User.findOne({ email: EMAIL });
if (existing) {
  for (const m of [Transaction, ImportBatch, Budget, Rule, Category, Account, Session] as const) {
    await (m as typeof Transaction).deleteMany({ userId: existing._id });
  }
  await existing.deleteOne();
}

const user = await User.create({ email: EMAIL, name: 'Demo User', passwordHash: await hash(PASSWORD), baseCurrency: 'NGN' });
await seedDefaults(user._id);
const userId = user._id;

const [gtb, kuda, opay] = await Account.insertMany([
  { userId, name: 'Salary Account', institution: 'GTBank', accountNumberLast4: '4417', type: 'CURRENT', openingBalanceMinor: 2_412_450_00, color: '#eb6834' },
  { userId, name: 'Spend', institution: 'Kuda', accountNumberLast4: '0921', type: 'SAVINGS', openingBalanceMinor: 45_000_00, color: '#4a3aa7' },
  { userId, name: 'Wallet', institution: 'OPay', accountNumberLast4: '7755', type: 'WALLET', openingBalanceMinor: 8_200_00, color: '#1baf7a' },
]);

interface Draft {
  accountId: Types.ObjectId;
  date: Date;
  direction: 'INFLOW' | 'OUTFLOW';
  amount: number; // naira
  narration: string;
  transferGroupId?: string;
  manualCategory?: string;
}
const drafts: Draft[] = [];
/** Personal loans: categorised by hand (no rule could know a friend's transfer is a loan). */
const lent: Draft[] = [];
const today = todayUTC();
const start = addMonthsUTC(startOfMonthUTC(today), -8);
const day = (monthStart: Date, d: number) => new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth(), d));
const add = (d: Draft) => {
  if (d.date <= today) drafts.push(d);
};

for (let m = 0; m < 9; m++) {
  const ms = addMonthsUTC(start, m);
  const lastDay = new Date(Date.UTC(ms.getUTCFullYear(), ms.getUTCMonth() + 1, 0)).getUTCDate();
  const isLatest = m === 8;

  // Income
  add({ accountId: gtb!._id, date: day(ms, 25), direction: 'INFLOW', amount: 850_000, narration: `SALARY FOR ${ms.toLocaleString('en', { month: 'short', timeZone: 'UTC' }).toUpperCase()} ${ms.getUTCFullYear()} - TECHCORP NIGERIA LTD` });
  if (m % 3 === 1) add({ accountId: kuda!._id, date: day(ms, between(8, 18)), direction: 'INFLOW', amount: between(150_000, 320_000), narration: `NIP/TRF FROM ACME DESIGN STUDIO/FREELANCE INV ${between(100, 999)}` });
  add({ accountId: gtb!._id, date: day(ms, 25), direction: 'OUTFLOW', amount: 50, narration: 'STAMP DUTY CHARGE' });

  // Fixed commitments
  add({ accountId: gtb!._id, date: day(ms, 26), direction: 'OUTFLOW', amount: 100_000, narration: `PIGGYVEST SAVINGS AUTO DEBIT/${ref()}` });
  add({ accountId: gtb!._id, date: day(ms, 27), direction: 'OUTFLOW', amount: 60_000, narration: `NIP/TRF TO ADEBAYO FOLAKE/MUM UPKEEP/${ref()}` });
  add({ accountId: gtb!._id, date: day(ms, 27), direction: 'OUTFLOW', amount: 26.88, narration: 'NIP CHARGES' });
  add({ accountId: kuda!._id, date: day(ms, 5), direction: 'OUTFLOW', amount: m >= 6 ? 8_500 : 7_000, narration: 'POS WEB PURCHASE NETFLIX.COM LOS GATOS US' });
  add({ accountId: kuda!._id, date: day(ms, 11), direction: 'OUTFLOW', amount: 1_900, narration: 'SPOTIFY P2B3C4 STOCKHOLM' });
  add({ accountId: kuda!._id, date: day(ms, 14), direction: 'OUTFLOW', amount: 32_400, narration: 'OPENAI *CHATGPT SUBSCR SAN FRANCISCO' });
  add({ accountId: gtb!._id, date: day(ms, 2), direction: 'OUTFLOW', amount: 21_000, narration: `DSTV COMPACT SUBSCRIPTION/MULTICHOICE/${ref()}` });
  add({ accountId: gtb!._id, date: day(ms, between(3, 8)), direction: 'OUTFLOW', amount: between(25_000, 40_000), narration: `IKEDC PREPAID METER TOKEN 0412${between(1000000, 9999999)}` });
  add({ accountId: gtb!._id, date: day(ms, 1), direction: 'OUTFLOW', amount: 15_000, narration: 'LAGOS ESTATE DUES - PINNACLE ESTATE SERVICE CHARGE' });
  add({ accountId: gtb!._id, date: day(ms, lastDay), direction: 'OUTFLOW', amount: between(180, 420), narration: `SMS ALERT CHARGES FOR ${ms.toLocaleString('en', { month: 'short', timeZone: 'UTC' }).toUpperCase()}` });
  add({ accountId: gtb!._id, date: day(ms, lastDay), direction: 'OUTFLOW', amount: 50, narration: 'CARD MAINTENANCE FEE' });
  add({ accountId: gtb!._id, date: day(ms, lastDay), direction: 'OUTFLOW', amount: 3.75, narration: 'VAT ON CARD MAINTENANCE FEE' });

  // Rent is annual in Lagos
  if (m === 2) add({ accountId: gtb!._id, date: day(ms, 3), direction: 'OUTFLOW', amount: 1_800_000, narration: `NIP/TRF TO OKAFOR PROPERTIES/RENT 2026-2027/${ref()}` });

  // Own-account top-up (a transfer, excluded from spend)
  const g = randomUUID();
  add({ accountId: gtb!._id, date: day(ms, 26), direction: 'OUTFLOW', amount: 400_000, narration: 'Transfer between my accounts → Spend', transferGroupId: g });
  add({ accountId: kuda!._id, date: day(ms, 26), direction: 'INFLOW', amount: 400_000, narration: 'Transfer between my accounts ← Salary Account', transferGroupId: g });

  // Day-to-day spending
  for (let d = 1; d <= lastDay; d++) {
    const date = day(ms, d);
    if (rand() < 0.45) add({ accountId: opay!._id, date, direction: 'OUTFLOW', amount: between(2_200, 7_500), narration: pick(['UBER TRIP HELP.UBER.COM', 'BOLT.EU/O/2404', 'BOLT RIDE LAGOS']) });
    if (rand() < (isLatest ? 0.4 : 0.18)) add({ accountId: kuda!._id, date, direction: 'OUTFLOW', amount: between(4_500, 14_000), narration: pick(['CHOWDECK TECHNOLOGIES LTD', 'CHICKEN REPUBLIC LEKKI POS', 'DOMINOS PIZZA VI', 'GLOVO NG ORDER']) });
    if (d % 7 === 6) add({ accountId: kuda!._id, date, direction: 'OUTFLOW', amount: between(28_000, 52_000), narration: pick(['POS PURCHASE SHOPRITE LEKKI LANG NG', 'EBEANO SUPERMARKET CHEVRON', 'SPAR NIGERIA ADMIRALTY']) });
    if (d % 10 === 3) add({ accountId: gtb!._id, date, direction: 'OUTFLOW', amount: between(18_000, 32_000), narration: pick(['TOTALENERGIES FILLING STATION ADMIRALTY', 'MRS OIL LEKKI', 'CONOIL FILLING STATION']) });
    if (d % 7 === 2) add({ accountId: opay!._id, date, direction: 'OUTFLOW', amount: pick([1_000, 2_000, 3_500]), narration: `AIRTIME/MTN/0803${between(1000000, 9999999)}` });
    if (rand() < 0.35) add({ accountId: opay!._id, date, direction: 'OUTFLOW', amount: between(300, 2_500), narration: pick(['POS PURCHASE MAMA T SUYA SPOT', 'POS PURCHASE MR BIGGS', `NIP/TRF TO KEKE DRIVER/${ref()}`, 'POS PURCHASE PHARMACY PLUS', 'COLD STONE CREAMERY']) });
    if (rand() < 0.06) add({ accountId: opay!._id, date, direction: 'OUTFLOW', amount: between(1_000, 10_000), narration: 'SPORTYBET DEPOSIT' });
    if (rand() < 0.12) add({ accountId: gtb!._id, date, direction: 'OUTFLOW', amount: pick([5_000, 10_000, 20_000, 30_000]), narration: `POS/WDL/${pick(['LEKKI PHASE 1 AGENT', 'ADMIRALTY WAY POS', 'CHEVRON DRIVE AGENT'])}/${ref()}` });
    if (rand() < 0.05) add({ accountId: kuda!._id, date, direction: 'OUTFLOW', amount: between(15_000, 85_000), narration: pick(['JUMIA NIGERIA ONLINE', 'KONGA ONLINE SHOPPING', 'AMAZON MKTPLACE PMTS']) });
    if (rand() < 0.08) add({ accountId: gtb!._id, date, direction: 'OUTFLOW', amount: 10.75, narration: 'TRANSFER FEE' });
  }

  // Borrowing and lending
  if (m === 5) add({ accountId: kuda!._id, date: day(ms, 4), direction: 'INFLOW', amount: 150_000, narration: `FAIRMONEY LOAN DISBURSEMENT/${ref()}` });
  if (m === 6 || m === 7) add({ accountId: kuda!._id, date: day(ms, 4), direction: 'OUTFLOW', amount: 84_000, narration: `FAIRMONEY LOAN REPAYMENT/${ref()}` });
  if (m === 6) lent.push({ accountId: gtb!._id, date: day(ms, 18), direction: 'OUTFLOW', amount: 200_000, narration: `NIP/TRF TO CHINEDU OKEKE/SOFT LOAN/${ref()}` });
  if (m === 8) lent.push({ accountId: gtb!._id, date: day(ms, 20), direction: 'INFLOW', amount: 80_000, narration: `NIP/TRF FROM CHINEDU OKEKE/PART PAYMENT/${ref()}` });

  // Occasional big one-offs
  if (m === 4) add({ accountId: gtb!._id, date: day(ms, 12), direction: 'OUTFLOW', amount: 145_000, narration: 'REDDINGTON HOSPITAL VI PAYMENT' });
  if (isLatest) add({ accountId: kuda!._id, date: day(ms, Math.min(today.getUTCDate(), 9)), direction: 'OUTFLOW', amount: 420_000, narration: 'POS WEB PURCHASE SLOT SYSTEMS IKEJA IPHONE' });
  // Monthly wallet top-up from the salary account (another own-account transfer)
  const w = randomUUID();
  add({ accountId: gtb!._id, date: day(ms, 26), direction: 'OUTFLOW', amount: 120_000, narration: 'Transfer between my accounts → Wallet', transferGroupId: w });
  add({ accountId: opay!._id, date: day(ms, 26), direction: 'INFLOW', amount: 120_000, narration: 'Transfer between my accounts ← Salary Account', transferGroupId: w });
}

for (const d of lent) if (d.date <= todayUTC()) drafts.push({ ...d, manualCategory: d.direction === 'OUTFLOW' ? 'Money Lent Out' : 'Loan Repaid to Me' });

const rules = await loadCompiledRules(String(userId));
const transferCat = (await Category.findOne({ userId, kind: 'TRANSFER' }))!._id;

const byName = new Map((await Category.find({ userId })).map((c) => [c.name, String(c._id)]));
const docs = drafts.map((d, i) => {
  const amountMinor = Math.round(d.amount * 100);
  const categoryId = d.manualCategory ? byName.get(d.manualCategory)! : d.transferGroupId ? String(transferCat) : categorize(rules, d.narration, d.direction);
  return {
    userId,
    accountId: d.accountId,
    direction: d.direction,
    amountMinor,
    date: d.date,
    narration: d.narration,
    counterparty: d.transferGroupId ? null : extractCounterparty(d.narration),
    categoryId: categoryId ? new Types.ObjectId(categoryId) : null,
    autoCategorized: categoryId !== null && !d.manualCategory,
    transferGroupId: d.transferGroupId ?? null,
    dedupeHash: sha1(`seed|${i}`),
  };
});
await Transaction.insertMany(docs);

const catId = async (name: string) => (await Category.findOne({ userId, name }))!._id;
await Budget.insertMany([
  { userId, categoryId: await catId('Eating Out'), limitMinor: 80_000_00 },
  { userId, categoryId: await catId('Transport'), limitMinor: 90_000_00 },
  { userId, categoryId: await catId('Food & Groceries'), limitMinor: 180_000_00 },
  { userId, categoryId: await catId('Subscriptions'), limitMinor: 60_000_00 },
  { userId, categoryId: await catId('Shopping'), limitMinor: 100_000_00 },
]);

console.log(`Seeded ${docs.length} transactions across 3 accounts.\nLogin: ${EMAIL} / ${PASSWORD}`);
await disconnectDb();
