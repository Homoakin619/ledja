/**
 * Pure analytics over pre-aggregated data. Nothing in here touches the database,
 * so every rule that drives a financial recommendation is unit-testable.
 * All amounts are minor units.
 */
import type { CategoryKind, Direction, SpendBucket } from '../../models/index.js';

export interface CategoryInfo {
  id: string;
  name: string;
  kind: CategoryKind;
  bucket: SpendBucket;
  color: string;
}

/** One row per (month, category, direction). categoryId null = uncategorised. Transfers already excluded. */
export interface MonthlyRow {
  month: string; // YYYY-MM
  categoryId: string | null;
  direction: Direction;
  total: number;
  count: number;
}

export interface OutflowTxn {
  id: string;
  date: Date;
  amountMinor: number;
  counterparty: string | null;
  narration: string;
  categoryId: string | null;
}

export interface MonthTotals {
  income: number;
  expenses: number;
  savings: number;
  inflow: number;
  outflow: number;
  net: number;
  savingsRate: number | null;
}

export const UNCATEGORIZED = '__uncategorized__';

// ─── Period helpers ──────────────────────────────────────────────────────────

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function monthRange(end: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => shiftMonth(end, i - count + 1));
}

/** Virtual period keys. They never collide with real YYYY-MM months. */
export const ALL_TIME = 'ALL';
export const AVERAGE_MONTH = 'AVG';

/**
 * Folds a range of monthly rows into two virtual "months": the lifetime sum (ALL)
 * and the average month (AVG = sum / number of months). Every month-based function
 * (monthTotals, categorySpend, bucketSplit, loanSummary…) then works on them unchanged.
 */
export function withVirtualPeriods(rows: MonthlyRow[], monthCount: number): MonthlyRow[] {
  const sums = new Map<string, MonthlyRow>();
  for (const r of rows) {
    const key = `${r.categoryId}|${r.direction}`;
    const cur = sums.get(key) ?? { month: ALL_TIME, categoryId: r.categoryId, direction: r.direction, total: 0, count: 0 };
    cur.total += r.total;
    cur.count += r.count;
    sums.set(key, cur);
  }
  const n = Math.max(1, monthCount);
  const avg = [...sums.values()].map((r) => ({ ...r, month: AVERAGE_MONTH, total: r.total / n, count: r.count / n }));
  return [...rows, ...sums.values(), ...avg];
}

/**
 * Lifetime category view: total, share, the long-run monthly average, the last three
 * months' average, and the change between them ("rising lately" detection).
 */
export function overallCategoryBreakdown(rows: MonthlyRow[], recentMonths: string[], cats: Map<string, CategoryInfo>) {
  const total = categorySpend(rows, ALL_TIME, cats);
  const perMonth = categorySpend(rows, AVERAGE_MONTH, cats);
  const recent = recentMonths.map((m) => categorySpend(rows, m, cats));
  const grand = [...total.values()].reduce((a, b) => a + b, 0);
  return [...total.keys()]
    .map((id) => {
      const cat = cats.get(id);
      const monthly = perMonth.get(id) ?? 0;
      const recentAvg = recent.length ? recent.reduce((s, m) => s + (m.get(id) ?? 0), 0) / recent.length : 0;
      return {
        categoryId: id === UNCATEGORIZED ? null : id,
        name: cat?.name ?? 'Uncategorised',
        color: cat?.color ?? '#b7b6b0',
        bucket: cat?.bucket ?? 'NONE',
        amount: total.get(id) ?? 0,
        share: grand > 0 ? (total.get(id) ?? 0) / grand : 0,
        monthlyAverage: Math.round(monthly),
        previous: 0,
        average3: Math.round(recentAvg),
        changeVsAverage: monthly > 0 && recent.length ? (recentAvg - monthly) / monthly : null,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

// ─── Core aggregation ────────────────────────────────────────────────────────

/**
 * Net spend per category for one month. Refunds (inflows into an expense category)
 * reduce that category's spend; uncategorised outflows count as spend.
 */
export function categorySpend(rows: MonthlyRow[], month: string, cats: Map<string, CategoryInfo>): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (r.month !== month) continue;
    const cat = r.categoryId ? cats.get(r.categoryId) : undefined;
    if (!cat) {
      if (r.direction === 'OUTFLOW') out.set(UNCATEGORIZED, (out.get(UNCATEGORIZED) ?? 0) + r.total);
      continue;
    }
    if (cat.kind !== 'EXPENSE') continue;
    const sign = r.direction === 'OUTFLOW' ? 1 : -1;
    out.set(cat.id, (out.get(cat.id) ?? 0) + sign * r.total);
  }
  for (const [k, v] of out) if (v <= 0) out.delete(k);
  return out;
}

export function monthTotals(rows: MonthlyRow[], month: string, cats: Map<string, CategoryInfo>): MonthTotals {
  let income = 0;
  let savings = 0;
  let inflow = 0;
  let outflow = 0;
  for (const r of rows) {
    if (r.month !== month) continue;
    const cat = r.categoryId ? cats.get(r.categoryId) : undefined;
    if (cat?.kind === 'TRANSFER') continue;
    const signed = r.direction === 'INFLOW' ? r.total : -r.total;
    if (r.direction === 'INFLOW') inflow += r.total;
    else outflow += r.total;
    // Uncategorised inflows count as income; uncategorised outflows as spend (via categorySpend).
    // LOAN categories (money lent out / repaid to you) fall through: neither income nor spending.
    if (cat?.kind === 'INCOME' || (!cat && r.direction === 'INFLOW')) income += signed;
    else if (cat?.kind === 'SAVINGS') savings -= signed; // withdrawals from savings reduce it
  }
  const expenses = [...categorySpend(rows, month, cats).values()].reduce((a, b) => a + b, 0);
  return {
    income,
    expenses,
    savings,
    inflow,
    outflow,
    net: inflow - outflow,
    savingsRate: income > 0 ? (income - expenses) / income : null,
  };
}

export function trend(rows: MonthlyRow[], months: string[], cats: Map<string, CategoryInfo>) {
  return months.map((month) => {
    const t = monthTotals(rows, month, cats);
    return { month, income: t.income, expenses: t.expenses, savings: t.savings, net: t.income - t.expenses - t.savings };
  });
}

export function categoryBreakdown(rows: MonthlyRow[], month: string, cats: Map<string, CategoryInfo>) {
  const current = categorySpend(rows, month, cats);
  const prev = categorySpend(rows, shiftMonth(month, -1), cats);
  const history = [1, 2, 3].map((i) => categorySpend(rows, shiftMonth(month, -i), cats));
  const total = [...current.values()].reduce((a, b) => a + b, 0);
  const ids = new Set([...current.keys(), ...prev.keys()]);

  return [...ids]
    .map((id) => {
      const amount = current.get(id) ?? 0;
      const avg3 = history.reduce((s, m) => s + (m.get(id) ?? 0), 0) / 3;
      const cat = cats.get(id);
      return {
        categoryId: id === UNCATEGORIZED ? null : id,
        name: cat?.name ?? 'Uncategorised',
        color: cat?.color ?? '#b7b6b0',
        bucket: cat?.bucket ?? 'NONE',
        amount,
        share: total > 0 ? amount / total : 0,
        previous: prev.get(id) ?? 0,
        average3: Math.round(avg3),
        changeVsAverage: avg3 > 0 ? (amount - avg3) / avg3 : null,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

/** Needs / wants / savings as a share of income — the 50/30/20 lens. */
export function bucketSplit(rows: MonthlyRow[], month: string, cats: Map<string, CategoryInfo>) {
  const spend = categorySpend(rows, month, cats);
  const t = monthTotals(rows, month, cats);
  let needs = 0;
  let wants = 0;
  for (const [id, amount] of spend) {
    const bucket = cats.get(id)?.bucket;
    if (bucket === 'NEEDS') needs += amount;
    else wants += amount; // uncategorised is treated as discretionary until you say otherwise
  }
  const savings = Math.max(0, t.savings) + Math.max(0, t.income - t.expenses - t.savings);
  const pct = (v: number) => (t.income > 0 ? v / t.income : null);
  return {
    income: t.income,
    needs: { amount: needs, share: pct(needs), target: 0.5 },
    wants: { amount: wants, share: pct(wants), target: 0.3 },
    savings: { amount: savings, share: pct(savings), target: 0.2 },
  };
}

const isLoanCategory = (c: CategoryInfo | undefined) => !!c && (c.kind === 'LOAN' || (c.kind === 'INCOME' && /loan|borrow/i.test(c.name)));

/** Money borrowed and lent, per loan category (including a loan category filed under income), for the focus month and the loaded window. */
export function loanSummary(rows: MonthlyRow[], month: string, cats: Map<string, CategoryInfo>) {
  const out = new Map<string, { categoryId: string; name: string; color: string; inflow: number; outflow: number; inflowWindow: number; outflowWindow: number }>();
  for (const r of rows) {
    const cat = r.categoryId ? cats.get(r.categoryId) : undefined;
    if (!cat || !isLoanCategory(cat)) continue;
    const cur = out.get(cat.id) ?? { categoryId: cat.id, name: cat.name, color: cat.color, inflow: 0, outflow: 0, inflowWindow: 0, outflowWindow: 0 };
    // Window totals only count real months; virtual periods would double-count them.
    const real = r.month !== ALL_TIME && r.month !== AVERAGE_MONTH;
    if (r.direction === 'INFLOW') {
      if (real) cur.inflowWindow += r.total;
      if (r.month === month) cur.inflow += r.total;
    } else {
      if (real) cur.outflowWindow += r.total;
      if (r.month === month) cur.outflow += r.total;
    }
    out.set(cat.id, cur);
  }
  const rowsOut = [...out.values()].sort((a, b) => b.inflow + b.outflow - (a.inflow + a.outflow));
  // Default names identify direction of the debt; renamed categories still show in the table.
  const sum = (re: RegExp, k: 'inflow' | 'outflow' | 'inflowWindow' | 'outflowWindow') => rowsOut.filter((r) => re.test(r.name)).reduce((s, r) => s + r[k], 0);
  return {
    categories: rowsOut,
    borrowed: sum(/received|borrow/i, 'inflow'),
    lent: sum(/lent/i, 'outflow'),
    repaidToMe: sum(/repaid to me/i, 'inflow'),
    /** What people still owe you across the loaded window (lent − repaid to you). */
    owedToYou: Math.max(0, sum(/lent/i, 'outflowWindow') - sum(/repaid to me/i, 'inflowWindow')),
  };
}

// ─── Budgets ─────────────────────────────────────────────────────────────────

export interface BudgetInput {
  categoryId: string;
  limitMinor: number;
}

export function budgetStatus(
  budgets: BudgetInput[],
  rows: MonthlyRow[],
  month: string,
  cats: Map<string, CategoryInfo>,
  progress: { dayOfMonth: number; daysInMonth: number } | null,
) {
  const spend = categorySpend(rows, month, cats);
  return budgets
    .filter((b) => cats.has(b.categoryId))
    .map((b) => {
      const spent = spend.get(b.categoryId) ?? 0;
      const projected = progress && progress.dayOfMonth > 0 ? Math.round((spent / progress.dayOfMonth) * progress.daysInMonth) : spent;
      const pct = spent / b.limitMinor;
      const status = spent > b.limitMinor ? 'over' : projected > b.limitMinor ? 'at_risk' : pct >= 0.8 ? 'warning' : 'ok';
      const cat = cats.get(b.categoryId)!;
      return { categoryId: b.categoryId, name: cat.name, color: cat.color, limit: b.limitMinor, spent, remaining: b.limitMinor - spent, pct, projected, status };
    })
    .sort((a, b) => b.pct - a.pct);
}

// ─── Behavioural analysis over raw outflows ──────────────────────────────────

export const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

const DAY = 86_400_000;
const CADENCES = [
  { name: 'weekly', min: 6, max: 8, perMonth: 52 / 12, minCount: 4 },
  { name: 'biweekly', min: 13, max: 16, perMonth: 26 / 12, minCount: 3 },
  { name: 'monthly', min: 26, max: 35, perMonth: 1, minCount: 3 },
  { name: 'quarterly', min: 85, max: 95, perMonth: 1 / 3, minCount: 2 },
] as const;

export interface RecurringPayment {
  name: string;
  cadence: (typeof CADENCES)[number]['name'];
  averageAmount: number;
  lastAmount: number;
  monthlyCost: number;
  occurrences: number;
  lastDate: string;
  nextExpected: string;
  categoryId: string | null;
  priceIncrease: boolean;
}

/**
 * Finds subscriptions and standing payments: same counterparty, regular interval,
 * stable amount (coefficient of variation ≤ 25%).
 */
export function detectRecurring(outflows: OutflowTxn[], today: Date): RecurringPayment[] {
  const groups = new Map<string, OutflowTxn[]>();
  for (const t of outflows) {
    const key = t.counterparty ?? t.narration.toUpperCase().replace(/\d+/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }

  const found: RecurringPayment[] = [];
  for (const [name, txns] of groups) {
    if (txns.length < 2) continue;
    const sorted = [...txns].sort((a, b) => a.date.getTime() - b.date.getTime());
    // Collapse same-day duplicates (e.g. a charge + its VAT split into two rows).
    const byDay: OutflowTxn[] = [];
    for (const t of sorted) {
      const last = byDay[byDay.length - 1];
      if (last && last.date.getTime() === t.date.getTime()) byDay[byDay.length - 1] = { ...last, amountMinor: last.amountMinor + t.amountMinor };
      else byDay.push(t);
    }
    const intervals = byDay.slice(1).map((t, i) => (t.date.getTime() - byDay[i]!.date.getTime()) / DAY);
    const gap = median(intervals);
    const cadence = CADENCES.find((c) => gap >= c.min && gap <= c.max && byDay.length >= c.minCount);
    if (!cadence) continue;
    // Most intervals should fit the cadence, not just the median.
    const fitting = intervals.filter((i) => i >= cadence.min * 0.7 && i <= cadence.max * 1.3).length;
    if (fitting / intervals.length < 0.7) continue;

    const amounts = byDay.map((t) => t.amountMinor);
    const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const sd = Math.sqrt(amounts.reduce((s, a) => s + (a - mean) ** 2, 0) / amounts.length);
    if (mean === 0 || sd / mean > 0.25) continue;

    const last = byDay[byDay.length - 1]!;
    // Stale: it stopped. Two missed cycles means it's no longer recurring.
    if ((today.getTime() - last.date.getTime()) / DAY > gap * 2 + 5) continue;

    const typical = median(amounts.slice(0, -1));
    found.push({
      name,
      cadence: cadence.name,
      averageAmount: Math.round(mean),
      lastAmount: last.amountMinor,
      monthlyCost: Math.round(mean * cadence.perMonth),
      occurrences: byDay.length,
      lastDate: last.date.toISOString().slice(0, 10),
      nextExpected: new Date(last.date.getTime() + Math.round(gap) * DAY).toISOString().slice(0, 10),
      categoryId: last.categoryId,
      priceIncrease: typical > 0 && last.amountMinor > typical * 1.1,
    });
  }
  return found.sort((a, b) => b.monthlyCost - a.monthlyCost);
}

/** Outflows in the focus window that are far larger than that category's norm. */
export function detectAnomalies(focus: OutflowTxn[], history: OutflowTxn[], floorMinor: number) {
  const byCat = new Map<string, number[]>();
  for (const t of history) {
    const k = t.categoryId ?? UNCATEGORIZED;
    byCat.set(k, [...(byCat.get(k) ?? []), t.amountMinor]);
  }
  return focus
    .flatMap((t) => {
      const past = byCat.get(t.categoryId ?? UNCATEGORIZED) ?? [];
      if (past.length < 4) return [];
      const typical = median(past);
      if (t.amountMinor < floorMinor || t.amountMinor < typical * 3) return [];
      return [{ id: t.id, date: t.date.toISOString().slice(0, 10), narration: t.narration, counterparty: t.counterparty, categoryId: t.categoryId, amount: t.amountMinor, typical: Math.round(typical), multiple: t.amountMinor / typical }];
    })
    .sort((a, b) => b.multiple - a.multiple)
    .slice(0, 10);
}

export function topCounterparties(outflows: OutflowTxn[], limit = 10) {
  const m = new Map<string, { total: number; count: number; categoryId: string | null }>();
  for (const t of outflows) {
    const k = t.counterparty ?? 'Unknown';
    const cur = m.get(k) ?? { total: 0, count: 0, categoryId: t.categoryId };
    m.set(k, { total: cur.total + t.amountMinor, count: cur.count + 1, categoryId: cur.categoryId ?? t.categoryId });
  }
  return [...m.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

const FEE_TYPES: [string, RegExp][] = [
  ['SMS alerts', /sms|alert/i],
  ['Stamp duty', /stamp duty/i],
  ['Transfer levy (EMTL)', /emtl|electronic money transfer levy/i],
  ['VAT', /\bvat\b/i],
  ['Transfer fees', /transfer fee|transfer charge|nip charge|commission/i],
  ['Account / card maintenance', /maint|cot/i],
  ['ATM fees', /atm/i],
];

export function feeBreakdown(fees: OutflowTxn[]) {
  const m = new Map<string, { total: number; count: number }>();
  for (const t of fees) {
    const type = FEE_TYPES.find(([, re]) => re.test(t.narration))?.[0] ?? 'Other charges';
    const cur = m.get(type) ?? { total: 0, count: 0 };
    m.set(type, { total: cur.total + t.amountMinor, count: cur.count + 1 });
  }
  return [...m.entries()].map(([type, v]) => ({ type, ...v })).sort((a, b) => b.total - a.total);
}

// ─── Recommendations & health score ──────────────────────────────────────────

export type Severity = 'critical' | 'warning' | 'info' | 'good';

export interface Recommendation {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  /** Estimated monthly amount (minor units) freed up by acting on this. */
  impactMonthly?: number;
  action?: { label: string; href: string };
}

export interface AdviceInput {
  fmt: (minor: number) => string;
  focus: MonthTotals;
  avg3: MonthTotals; // average of the last three complete months
  liquidBalance: number;
  buckets: ReturnType<typeof bucketSplit>;
  categories: ReturnType<typeof categoryBreakdown>;
  budgets: ReturnType<typeof budgetStatus>;
  recurring: RecurringPayment[];
  fees: { monthly: number; annualised: number; breakdown: ReturnType<typeof feeBreakdown> };
  uncategorizedShare: number;
  uncategorizedCount: number;
  microSpend: { total: number; count: number; threshold: number };
  cats: Map<string, CategoryInfo>;
  loans?: { borrowed: number; owedToYou: number };
  /**
   * 'month' (default): focus is one calendar month.
   * 'overall': focus is the average month across your history, and category
   * changes compare the last three months with the long-run average.
   */
  scope?: 'month' | 'overall';
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, warning: 1, info: 2, good: 3 };

export function runwayMonths(liquidBalance: number, avgMonthlyExpenses: number): number | null {
  return avgMonthlyExpenses > 0 ? Math.max(0, liquidBalance) / avgMonthlyExpenses : null;
}

export function recommendations(i: AdviceInput): Recommendation[] {
  const recs: Recommendation[] = [];
  const { fmt } = i;
  const overall = i.scope === 'overall';
  /** "this month" vs "a month on average", for amounts measured over the focus period. */
  const per = overall ? 'a month on average' : 'this month';
  const baseline = i.avg3.income > 0 ? i.avg3 : i.focus;

  // 1. Living beyond means
  const burn = baseline.expenses + baseline.savings - baseline.income;
  if (baseline.income > 0 && baseline.expenses > baseline.income) {
    recs.push({
      id: 'overspending',
      severity: 'critical',
      title: 'You are spending more than you earn',
      detail: `${overall ? 'Across your whole history' : 'Over the last three months'} you spent ${fmt(baseline.expenses)} a month against ${fmt(baseline.income)} of income, a shortfall of ${fmt(baseline.expenses - baseline.income)} a month drawn from savings or credit.`,
      impactMonthly: baseline.expenses - baseline.income,
      action: { label: 'See where it goes', href: '/insights#categories' },
    });
  } else if (burn > 0 && baseline.income > 0) {
    recs.push({
      id: 'negative-cashflow',
      severity: 'warning',
      title: 'Cash is flowing out faster than it comes in',
      detail: `Spending plus money moved to savings exceeds income by ${fmt(burn)} a month. If that's planned (e.g. investing a windfall) you're fine; otherwise trim spending first.`,
    });
  }

  // 2. Savings rate
  const rate = baseline.savingsRate;
  if (rate !== null && baseline.income > 0) {
    const gap = Math.round(baseline.income * 0.2 - (baseline.income - baseline.expenses));
    if (rate < 0.1) {
      recs.push({
        id: 'savings-rate-low',
        severity: rate < 0 ? 'critical' : 'warning',
        title: `Your savings rate is ${pct(Math.max(rate, -9.99))}${overall ? ' (long-run average)' : i.avg3.income > 0 ? ' (3-month average)' : ''}`,
        detail: `A healthy target is 20% of income. Getting there means keeping about ${fmt(Math.max(gap, 0))} more each month. Start by automating a transfer to savings on payday, before you can spend it.`,
        impactMonthly: Math.max(gap, 0),
        action: { label: 'Set budgets', href: '/budgets' },
      });
    } else if (rate < 0.2) {
      recs.push({
        id: 'savings-rate-mid',
        severity: 'info',
        title: `You're saving ${pct(rate)} of income${overall ? ' (long-run average)' : i.avg3.income > 0 ? ' (3-month average)' : ''}. 20% is within reach`,
        detail: `Another ${fmt(Math.max(gap, 0))} a month would get you to 20%.`,
        impactMonthly: Math.max(gap, 0),
      });
    } else {
      recs.push({ id: 'savings-rate-good', severity: 'good', title: `Strong savings rate: ${pct(rate)}${overall ? ' over your whole history' : i.avg3.income > 0 ? ' over the last 3 months' : ''}`, detail: 'You keep more than a fifth of what you earn. Make sure idle cash is earning a return above inflation.' });
    }
  }

  // 3. Emergency fund / runway
  const runway = runwayMonths(i.liquidBalance, baseline.expenses);
  if (runway !== null) {
    const target = baseline.expenses * 6;
    if (runway < 3) {
      recs.push({
        id: 'runway-low',
        severity: runway < 1 ? 'critical' : 'warning',
        title: `Your cash would last ${runway < 1 ? 'less than a month' : `about ${runway.toFixed(1)} months`}`,
        detail: `Aim for an emergency fund of 3 to 6 months of expenses (${fmt(baseline.expenses * 3)} to ${fmt(target)}). You're ${fmt(Math.max(0, target - i.liquidBalance))} short of 6 months. Keep it in a separate, easy-to-reach account that earns interest.`,
      });
    } else if (runway >= 6) {
      recs.push({ id: 'runway-good', severity: 'good', title: `${Math.floor(runway)} months of expenses in the bank`, detail: 'Your emergency fund is solid. Consider investing cash beyond 6 months of expenses so inflation does not erode it.' });
    }
  }

  // 4. Discretionary spending
  const wantsShare = i.buckets.wants.share;
  if (wantsShare !== null && wantsShare > 0.3) {
    const excess = Math.round(i.buckets.wants.amount - i.buckets.income * 0.3);
    const topWants = i.categories.filter((c) => c.bucket === 'WANTS').slice(0, 3).map((c) => `${c.name} (${fmt(c.amount)})`);
    recs.push({
      id: 'wants-high',
      severity: 'warning',
      title: `Lifestyle spending is ${pct(wantsShare)} of income`,
      detail: `The 50/30/20 guideline caps wants at 30%. Trimming ${fmt(excess)} gets you there.${topWants.length ? ` Biggest wants: ${topWants.join(', ')}.` : ''}`,
      impactMonthly: excess,
    });
  }

  // 5. Category spikes vs the 3-month average
  const threshold = Math.max(i.focus.expenses * 0.03, 1);
  i.categories
    .filter((c) => c.changeVsAverage !== null && c.changeVsAverage > 0.3 && Math.abs(c.amount - c.average3) > threshold && c.categoryId)
    .slice(0, 3)
    .forEach((c) =>
      recs.push({
        id: `spike-${c.categoryId}`,
        severity: 'warning',
        title: overall ? `${c.name} has risen ${pct(c.changeVsAverage!)} lately` : `${c.name} is up ${pct(c.changeVsAverage!)} on your usual`,
        detail: overall
          ? `Your last three months averaged ${fmt(c.average3)} a month, against a long-run average of ${fmt(c.amount)}. Check whether this is a new habit.`
          : `${fmt(c.amount)} this month vs a 3-month average of ${fmt(c.average3)}. Worth checking whether this is a one-off or a new habit.`,
        impactMonthly: Math.abs(c.amount - c.average3),
        action: { label: 'View transactions', href: `/transactions?categoryId=${c.categoryId}` },
      }),
    );

  // 6. Budgets
  for (const b of i.budgets) {
    if (b.status === 'over') {
      recs.push({ id: `budget-over-${b.categoryId}`, severity: 'critical', title: `${b.name} budget exceeded`, detail: `${fmt(b.spent)} spent against a ${fmt(b.limit)} budget (${fmt(-b.remaining)} over).`, action: { label: 'Review budget', href: '/budgets' } });
    } else if (b.status === 'at_risk') {
      recs.push({ id: `budget-risk-${b.categoryId}`, severity: 'warning', title: `On pace to overspend on ${b.name}`, detail: `At your current rate you'll spend ${fmt(b.projected)} this month against a ${fmt(b.limit)} budget. You have ${fmt(b.remaining)} left.`, action: { label: 'Review budget', href: '/budgets' } });
    }
  }

  // 7. Recurring commitments: only discretionary ones are candidates for cancelling
  const discretionary = i.recurring.filter((r) => !r.categoryId || i.cats.get(r.categoryId)?.bucket === 'WANTS');
  const discretionaryTotal = discretionary.reduce((s, r) => s + r.monthlyCost, 0);
  const commitmentsTotal = i.recurring.reduce((s, r) => s + r.monthlyCost, 0);
  if (discretionary.length > 0) {
    const increases = discretionary.filter((r) => r.priceIncrease);
    recs.push({
      id: 'recurring',
      severity: increases.length ? 'warning' : 'info',
      title: `${discretionary.length} subscriptions and repeat purchases cost ${fmt(discretionaryTotal)} a month`,
      detail: `That's ${fmt(discretionaryTotal * 12)} a year on autopilot (${fmt(commitmentsTotal)} a month across all ${i.recurring.length} recurring payments).${increases.length ? ` Price went up recently: ${increases.map((r) => r.name).join(', ')}.` : ''} Cancel anything you haven't used in the last month.`,
      action: { label: 'Review recurring', href: '/insights#recurring' },
    });
  }

  // 8. Bank charges & levies
  if (i.fees.annualised > 0) {
    const tips: string[] = [];
    const types = new Set(i.fees.breakdown.map((f) => f.type));
    if (types.has('SMS alerts')) tips.push('switch SMS alerts to free email or in-app notifications');
    if (types.has('Transfer fees')) tips.push('batch transfers or move them to a zero-fee account or fintech');
    if (types.has('Account / card maintenance')) tips.push('close or downgrade accounts you rarely use');
    recs.push({
      id: 'fees',
      severity: i.fees.annualised > baseline.income * 0.1 ? 'warning' : 'info',
      title: `Bank charges and levies are costing you about ${fmt(i.fees.annualised)} a year`,
      detail: `${i.fees.breakdown.slice(0, 3).map((f) => `${f.type}: ${fmt(f.total)}`).join(' · ')}.${tips.length ? ` To cut this, ${tips.join('; ')}.` : ''}`,
      impactMonthly: i.fees.monthly,
    });
  }

  // 9. Betting
  const betting = i.categories.find((c) => /bet|gaming/i.test(c.name));
  if (betting && betting.amount > 0) {
    recs.push({
      id: 'betting',
      severity: 'warning',
      title: `${fmt(betting.amount)} goes to betting ${per}`,
      detail: 'Over time the expected return on betting is negative. Consider a hard monthly cap, or redirect this amount to savings.',
      impactMonthly: betting.amount,
    });
  }

  // 10. Debt load
  const loans = i.categories.find((c) => /loan/i.test(c.name));
  if (loans && baseline.income > 0 && loans.amount / baseline.income > 0.3) {
    recs.push({ id: 'debt', severity: 'warning', title: `Loan repayments take ${pct(loans.amount / baseline.income)} of income`, detail: 'Above 30% leaves little room for shocks. Pay off the highest-interest debt first (the avalanche method) and avoid new short-term loans.' });
  }

  // 10b. New borrowing, and money others owe you
  if (i.loans && i.loans.borrowed > 0) {
    const repayments = i.categories.find((c) => /loan repay/i.test(c.name))?.amount ?? 0;
    recs.push({
      id: 'borrowing',
      severity: baseline.income > 0 && i.loans.borrowed > baseline.income * 0.5 ? 'critical' : 'warning',
      title: overall ? `You borrow ${fmt(i.loans.borrowed)} ${per}` : `You borrowed ${fmt(i.loans.borrowed)} this month`,
      detail: `${i.focus.income > 0 ? `That's ${pct(Math.min(1, i.loans.borrowed / i.focus.income))} of ${overall ? 'your average monthly' : "this month's"} income, so without it you'd have earned ${fmt(Math.max(0, i.focus.income - i.loans.borrowed))}. ` : ''}Borrowed money has to be paid back, so a month funded by loans can look healthier than it is.${repayments ? ` You're already repaying ${fmt(repayments)} this month.` : ''} Before borrowing again, compare the total cost (interest plus fees) and keep all repayments under 30% of income.`,
      action: { label: 'View loans', href: '/insights#loans' },
    });
  }
  if (i.loans && i.loans.owedToYou > 0 && baseline.income > 0 && i.loans.owedToYou > baseline.income * 0.25) {
    recs.push({
      id: 'owed-to-you',
      severity: 'info',
      title: `People owe you ${fmt(i.loans.owedToYou)}`,
      detail: 'Money you lent over the last year that hasn\'t come back yet. Consider following up, or setting a limit on what you lend each month.',
      action: { label: 'View loans', href: '/insights#loans' },
    });
  }

  // 10c. Cash withdrawals are spending you can't see
  const cash = i.categories.find((c) => /withdraw/i.test(c.name));
  if (cash && cash.amount > 0 && i.focus.expenses > 0 && cash.amount / i.focus.expenses > 0.1) {
    recs.push({
      id: 'cash-withdrawals',
      severity: cash.amount / i.focus.expenses > 0.25 ? 'warning' : 'info',
      title: `${fmt(cash.amount)} leaves as cash ${per}`,
      detail: `That's ${pct(cash.amount / i.focus.expenses)} of your spending with no record of what it bought. POS agents also charge a fee on every withdrawal. Pay by transfer or card where you can, or add a Cash account and record withdrawals as transfers into it so you can see where the cash goes.`,
      action: { label: 'View withdrawals', href: cash.categoryId ? `/transactions?categoryId=${cash.categoryId}` : '/transactions' },
    });
  }

  // 11. Death by a thousand cuts
  if (i.focus.expenses > 0 && i.microSpend.total / i.focus.expenses > 0.12 && i.microSpend.count >= 15) {
    recs.push({
      id: 'micro-spend',
      severity: 'info',
      title: overall ? `About ${Math.round(i.microSpend.count)} small purchases add up to ${fmt(i.microSpend.total)} ${per}` : `${i.microSpend.count} small purchases added up to ${fmt(i.microSpend.total)}`,
      detail: `Purchases under ${fmt(i.microSpend.threshold)} made up ${pct(i.microSpend.total / i.focus.expenses)} of ${overall ? 'your spending' : "this month's spending"}. Small spends are easy to miss; a weekly cash allowance helps.`,
    });
  }

  // 12. Data quality
  if (i.uncategorizedShare > 0.15 && i.uncategorizedCount > 0) {
    recs.push({
      id: 'uncategorized',
      severity: 'info',
      title: `${i.uncategorizedCount} transactions need a category`,
      detail: `${pct(i.uncategorizedShare)} of ${overall ? 'your' : "this month's"} spending is uncategorised, which blurs these insights. When you categorise one, Ledger offers to learn it for similar transactions.`,
      action: { label: 'Categorise now', href: '/transactions?categoryId=uncategorized' },
    });
  }

  return recs.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || (b.impactMonthly ?? 0) - (a.impactMonthly ?? 0));
}

/**
 * 0–100 composite. Weights: savings rate 30, emergency fund 25, cash flow 15,
 * discretionary share 15, budget adherence 15.
 */
export function healthScore(input: { savingsRate: number | null; runway: number | null; income: number; expenses: number; wantsShare: number | null; budgets: { status: string }[] }) {
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  const parts = {
    savings: input.savingsRate === null ? 0 : clamp(input.savingsRate / 0.2) * 30,
    emergencyFund: input.runway === null ? 0 : clamp(input.runway / 6) * 25,
    cashFlow: input.income === 0 ? 0 : clamp(1 - (input.expenses - input.income * 0.8) / (input.income * 0.4)) * 15,
    discretionary: input.wantsShare === null ? 7.5 : clamp(1 - (input.wantsShare - 0.3) / 0.3) * 15,
    budgets: input.budgets.length === 0 ? 7.5 : (input.budgets.filter((b) => b.status === 'ok' || b.status === 'warning').length / input.budgets.length) * 15,
  };
  const score = Math.round(Object.values(parts).reduce((a, b) => a + b, 0));
  const label = score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Needs attention';
  return { score, label, parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v * 10) / 10])) };
}
