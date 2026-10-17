import { describe, expect, it } from 'vitest';
import * as A from '../src/modules/insights/analytics.js';

const cats = new Map<string, A.CategoryInfo>([
  ['salary', { id: 'salary', name: 'Salary', kind: 'INCOME', bucket: 'NONE', color: '#000' }],
  ['rent', { id: 'rent', name: 'Rent & Housing', kind: 'EXPENSE', bucket: 'NEEDS', color: '#000' }],
  ['food', { id: 'food', name: 'Eating Out', kind: 'EXPENSE', bucket: 'WANTS', color: '#000' }],
  ['subs', { id: 'subs', name: 'Subscriptions', kind: 'EXPENSE', bucket: 'WANTS', color: '#000' }],
  ['save', { id: 'save', name: 'Savings & Investments', kind: 'SAVINGS', bucket: 'SAVINGS', color: '#000' }],
  ['xfer', { id: 'xfer', name: 'Own Account Transfer', kind: 'TRANSFER', bucket: 'NONE', color: '#000' }],
  ['borrow', { id: 'borrow', name: 'Loan Received', kind: 'INCOME', bucket: 'NONE', color: '#000' }],
  ['lent', { id: 'lent', name: 'Money Lent Out', kind: 'LOAN', bucket: 'NONE', color: '#000' }],
  ['back', { id: 'back', name: 'Loan Repaid to Me', kind: 'LOAN', bucket: 'NONE', color: '#000' }],
  ['cash', { id: 'cash', name: 'Cash Withdrawal', kind: 'EXPENSE', bucket: 'WANTS', color: '#000' }],
]);
const row = (month: string, categoryId: string | null, direction: 'INFLOW' | 'OUTFLOW', total: number): A.MonthlyRow => ({ month, categoryId, direction, total, count: 1 });

describe('monthTotals', () => {
  const rows = [
    row('2026-09', 'salary', 'INFLOW', 1_000_000),
    row('2026-09', null, 'INFLOW', 50_000), // uncategorised inflow counts as income
    row('2026-09', 'rent', 'OUTFLOW', 300_000),
    row('2026-09', 'food', 'OUTFLOW', 120_000),
    row('2026-09', 'food', 'INFLOW', 20_000), // refund nets against spend
    row('2026-09', null, 'OUTFLOW', 30_000), // uncategorised outflow counts as spend
    row('2026-09', 'save', 'OUTFLOW', 100_000),
    row('2026-09', 'xfer', 'OUTFLOW', 999_999), // transfers are invisible
    row('2026-09', 'xfer', 'INFLOW', 999_999),
  ];
  it('separates income, spend, savings and ignores transfers', () => {
    const t = A.monthTotals(rows, '2026-09', cats);
    expect(t.income).toBe(1_050_000);
    expect(t.expenses).toBe(300_000 + 100_000 + 30_000);
    expect(t.savings).toBe(100_000);
    expect(t.savingsRate).toBeCloseTo((1_050_000 - 430_000) / 1_050_000);
    expect(t.inflow).toBe(1_070_000);
  });
  it('50/30/20 split treats uncategorised as wants', () => {
    const b = A.bucketSplit(rows, '2026-09', cats);
    expect(b.needs.amount).toBe(300_000);
    expect(b.wants.amount).toBe(130_000);
  });
});

describe('loans', () => {
  const rows = [
    row('2026-09', 'salary', 'INFLOW', 500_000),
    row('2026-09', 'borrow', 'INFLOW', 300_000),
    row('2026-09', 'lent', 'OUTFLOW', 100_000),
    row('2026-08', 'lent', 'OUTFLOW', 50_000),
    row('2026-09', 'back', 'INFLOW', 40_000),
    row('2026-09', 'rent', 'OUTFLOW', 200_000),
  ];
  it('count loans received as income, while lending stays out of income and spending', () => {
    const t = A.monthTotals(rows, '2026-09', cats);
    expect(t.income).toBe(800_000);
    expect(t.expenses).toBe(200_000);
  });
  it('summarise borrowed, lent and still owed to you', () => {
    const l = A.loanSummary(rows, '2026-09', cats);
    expect(l).toMatchObject({ borrowed: 300_000, lent: 100_000, repaidToMe: 40_000, owedToYou: 110_000 });
  });
});

describe('overall (virtual periods)', () => {
  const rows = A.withVirtualPeriods(
    [
      row('2026-07', 'salary', 'INFLOW', 900_000),
      row('2026-08', 'salary', 'INFLOW', 900_000),
      row('2026-09', 'salary', 'INFLOW', 1_200_000),
      row('2026-07', 'food', 'OUTFLOW', 100_000),
      row('2026-08', 'food', 'OUTFLOW', 100_000),
      row('2026-09', 'food', 'OUTFLOW', 250_000),
      row('2026-07', 'borrow', 'INFLOW', 300_000),
      row('2026-08', 'lent', 'OUTFLOW', 60_000),
    ],
    3,
  );
  it('sums lifetime totals and averages them per month', () => {
    expect(A.monthTotals(rows, A.ALL_TIME, cats)).toMatchObject({ income: 3_300_000, expenses: 450_000 });
    expect(A.monthTotals(rows, A.AVERAGE_MONTH, cats)).toMatchObject({ income: 1_100_000, expenses: 150_000 });
  });
  it('compares recent months with the long-run average', () => {
    const [food] = A.overallCategoryBreakdown(rows, ['2026-09'], cats);
    expect(food).toMatchObject({ name: 'Eating Out', amount: 450_000, monthlyAverage: 150_000, average3: 250_000 });
    expect(food!.changeVsAverage).toBeCloseTo(2 / 3);
  });
  it('does not double-count loans across virtual periods', () => {
    const l = A.loanSummary(rows, A.ALL_TIME, cats);
    expect(l).toMatchObject({ borrowed: 300_000, lent: 60_000, owedToYou: 60_000 });
    expect(l.categories.find((c) => c.name === 'Loan Received')!.inflowWindow).toBe(300_000);
  });
  it('words advice for a typical month rather than "this month"', () => {
    const avg = A.monthTotals(rows, A.AVERAGE_MONTH, cats);
    const recs = A.recommendations({
      fmt: (m) => `₦${Math.round(m / 100)}`, scope: 'overall', focus: avg, avg3: avg, liquidBalance: 0,
      buckets: A.bucketSplit(rows, A.ALL_TIME, cats), categories: [], budgets: [], recurring: [],
      fees: { monthly: 0, annualised: 0, breakdown: [] }, uncategorizedShare: 0, uncategorizedCount: 0,
      microSpend: { total: 0, count: 0, threshold: 1 }, cats, loans: { borrowed: 100_000, owedToYou: 0 },
    });
    expect(recs.find((r) => r.id === 'borrowing')!.title).toBe('You borrow ₦1000 a month on average');
  });
});

describe('budgetStatus', () => {
  const rows = [row('2026-09', 'food', 'OUTFLOW', 60_000)];
  it('projects month-end spend from pace', () => {
    const [b] = A.budgetStatus([{ categoryId: 'food', limitMinor: 100_000 }], rows, '2026-09', cats, { dayOfMonth: 10, daysInMonth: 30 });
    expect(b).toMatchObject({ spent: 60_000, projected: 180_000, status: 'at_risk', remaining: 40_000 });
  });
  it('flags overspend', () => {
    const [b] = A.budgetStatus([{ categoryId: 'food', limitMinor: 50_000 }], rows, '2026-09', cats, null);
    expect(b!.status).toBe('over');
  });
});

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const tx = (date: string, amount: number, counterparty: string, categoryId: string | null = 'subs'): A.OutflowTxn => ({
  id: date + counterparty,
  date: d(date),
  amountMinor: amount,
  counterparty,
  narration: counterparty.toUpperCase(),
  categoryId,
});

describe('detectRecurring', () => {
  it('finds a monthly subscription and flags a price rise', () => {
    const found = A.detectRecurring(
      [tx('2026-05-05', 700_000, 'Netflix'), tx('2026-06-05', 700_000, 'Netflix'), tx('2026-07-05', 700_000, 'Netflix'), tx('2026-08-05', 850_000, 'Netflix')],
      d('2026-08-20'),
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ name: 'Netflix', cadence: 'monthly', priceIncrease: true, nextExpected: '2026-09-05' });
  });
  it('ignores irregular spending and stopped subscriptions', () => {
    const irregular = [tx('2026-05-01', 5_000, 'Chowdeck'), tx('2026-05-03', 90_000, 'Chowdeck'), tx('2026-06-20', 12_000, 'Chowdeck'), tx('2026-06-21', 3_000, 'Chowdeck')];
    const stopped = [tx('2026-01-05', 1_900, 'Spotify'), tx('2026-02-05', 1_900, 'Spotify'), tx('2026-03-05', 1_900, 'Spotify')];
    expect(A.detectRecurring([...irregular, ...stopped], d('2026-08-20'))).toEqual([]);
  });
});

describe('detectAnomalies', () => {
  it('flags spend far above the category norm', () => {
    const history = ['2026-06-01', '2026-06-08', '2026-06-15', '2026-07-01', '2026-07-10'].map((x) => tx(x, 10_000, 'Shop', 'food'));
    const focus = [tx('2026-08-02', 12_000, 'Shop', 'food'), tx('2026-08-03', 95_000, 'Big Shop', 'food')];
    const out = A.detectAnomalies(focus, history, 1_000);
    expect(out.map((a) => a.counterparty)).toEqual(['Big Shop']);
    expect(out[0]!.multiple).toBeCloseTo(9.5);
  });
});

describe('recommendations', () => {
  const fmt = (m: number) => `₦${Math.round(m / 100)}`;
  const base = (over: Partial<A.AdviceInput>): A.AdviceInput => ({
    fmt,
    focus: { income: 100_000, expenses: 60_000, savings: 20_000, inflow: 100_000, outflow: 80_000, net: 20_000, savingsRate: 0.4 },
    avg3: { income: 100_000, expenses: 60_000, savings: 20_000, inflow: 100_000, outflow: 80_000, net: 20_000, savingsRate: 0.4 },
    liquidBalance: 600_000,
    buckets: { income: 100_000, needs: { amount: 40_000, share: 0.4, target: 0.5 }, wants: { amount: 20_000, share: 0.2, target: 0.3 }, savings: { amount: 40_000, share: 0.4, target: 0.2 } },
    categories: [],
    budgets: [],
    recurring: [],
    fees: { monthly: 0, annualised: 0, breakdown: [] },
    uncategorizedShare: 0,
    uncategorizedCount: 0,
    microSpend: { total: 0, count: 0, threshold: 1_000 },
    cats: new Map(),
    ...over,
  });

  it('praises a healthy profile', () => {
    const recs = A.recommendations(base({}));
    expect(recs.every((r) => r.severity === 'good')).toBe(true);
  });

  it('puts overspending first, as critical', () => {
    const bad = { income: 100_000, expenses: 130_000, savings: 0, inflow: 100_000, outflow: 130_000, net: -30_000, savingsRate: -0.3 };
    const recs = A.recommendations(base({ focus: bad, avg3: bad, liquidBalance: 50_000 }));
    expect(recs[0]!.severity).toBe('critical');
    expect(recs.map((r) => r.id)).toEqual(expect.arrayContaining(['overspending', 'savings-rate-low', 'runway-low']));
  });

  it('only suggests cancelling discretionary recurring payments', () => {
    const recurring = [
      { name: 'Netflix', cadence: 'monthly', averageAmount: 700_000, lastAmount: 700_000, monthlyCost: 700_000, occurrences: 4, lastDate: '', nextExpected: '', categoryId: 'subs', priceIncrease: false },
      { name: 'PiggyVest', cadence: 'monthly', averageAmount: 10_000_000, lastAmount: 10_000_000, monthlyCost: 10_000_000, occurrences: 4, lastDate: '', nextExpected: '', categoryId: 'save', priceIncrease: false },
    ] as A.RecurringPayment[];
    const rec = A.recommendations(base({ recurring, cats })).find((r) => r.id === 'recurring')!;
    expect(rec.title).toMatch(/^1 subscriptions/);
    expect(rec.title).toContain('₦7000');
  });
});

describe('borrowing and cash recommendations', () => {
  const fmt = (m: number) => `₦${Math.round(m / 100)}`;
  const t = { income: 100_000, expenses: 60_000, savings: 0, inflow: 100_000, outflow: 60_000, net: 40_000, savingsRate: 0.4 };
  const base: A.AdviceInput = {
    fmt, focus: t, avg3: t, liquidBalance: 600_000,
    buckets: { income: 100_000, needs: { amount: 30_000, share: 0.3, target: 0.5 }, wants: { amount: 30_000, share: 0.3, target: 0.3 }, savings: { amount: 40_000, share: 0.4, target: 0.2 } },
    categories: [{ categoryId: 'cash', name: 'Cash Withdrawal', color: '', bucket: 'WANTS', amount: 20_000, share: 0.33, previous: 0, average3: 0, changeVsAverage: null }],
    budgets: [], recurring: [], fees: { monthly: 0, annualised: 0, breakdown: [] }, uncategorizedShare: 0, uncategorizedCount: 0,
    microSpend: { total: 0, count: 0, threshold: 1 }, cats, loans: { borrowed: 80_000, owedToYou: 0 },
  };
  it('flags new borrowing, severely when it rivals income', () => {
    const rec = A.recommendations(base).find((r) => r.id === 'borrowing')!;
    expect(rec.severity).toBe('critical');
    expect(rec.title).toBe('You borrowed ₦800 this month');
  });
  it('flags cash withdrawals as untracked spending', () => {
    const rec = A.recommendations(base).find((r) => r.id === 'cash-withdrawals')!;
    expect(rec.severity).toBe('warning');
    expect(rec.action?.href).toBe('/transactions?categoryId=cash');
  });
});

describe('healthScore', () => {
  it('is 100 for a textbook profile', () => {
    expect(A.healthScore({ savingsRate: 0.3, runway: 8, income: 100, expenses: 60, wantsShare: 0.2, budgets: [{ status: 'ok' }] }).score).toBe(100);
  });
  it('is low when overspending with no buffer', () => {
    expect(A.healthScore({ savingsRate: -0.2, runway: 0.2, income: 100, expenses: 120, wantsShare: 0.6, budgets: [{ status: 'over' }] }).score).toBeLessThan(20);
  });
});
