import type { FastifyInstance } from 'fastify';
import type { Types } from 'mongoose';
import { z } from 'zod';
import { toMajor } from '../../lib/money.js';
import { Budget, User, type AccountDoc, type UserDoc } from '../../models/index.js';
import * as A from './analytics.js';
import {
  currencyFormatter,
  currentMonth,
  firstMonth,
  liquidBalance,
  loadAccounts,
  loadCategories,
  loadMonthly,
  loadOutflows,
  monthEndExclusive,
  monthProgress,
  monthStart,
  topCounterpartiesSince,
} from './data.js';

const query = z.object({
  /** 'month' (default) analyses one calendar month; 'all' analyses your whole history. */
  period: z.enum(['month', 'all']).default('month'),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
});

/** Converts every *minor* money field to major units at the API edge. */
const M = toMajor;

type Categories = Map<string, A.CategoryInfo>;
type CategoryRow = ReturnType<typeof A.categoryBreakdown>[number] & { monthlyAverage?: number };

interface Context {
  userId: string;
  currency: string;
  fmt: (minor: number) => string;
  cats: Categories;
  accounts: AccountDoc[];
  accountIds: Types.ObjectId[];
  budgets: { categoryId: Types.ObjectId; limitMinor: number }[];
  liquid: number;
  feeCatIds: Set<string>;
  transferCats: string[];
  nonSpendCats: string[];
}

const sumOf = (xs: A.OutflowTxn[]) => xs.reduce((s, t) => s + t.amountMinor, 0);

/** Average of the last three complete months that have any activity. */
function recentAverage(monthly: A.MonthlyRow[], months: string[], cats: Categories): { totals: A.MonthTotals; hasData: boolean } {
  const withData = months.map((m) => A.monthTotals(monthly, m, cats)).filter((t) => t.inflow + t.outflow > 0);
  const avg = (k: 'income' | 'expenses' | 'savings' | 'inflow' | 'outflow' | 'net') => (withData.length ? withData.reduce((s, t) => s + t[k], 0) / withData.length : 0);
  return {
    hasData: withData.length > 0,
    totals: {
      income: avg('income'),
      expenses: avg('expenses'),
      savings: avg('savings'),
      inflow: avg('inflow'),
      outflow: avg('outflow'),
      net: avg('net'),
      savingsRate: avg('income') > 0 ? (avg('income') - avg('expenses')) / avg('income') : null,
    },
  };
}

function recurringFrom(ctx: Context, outflows: A.OutflowTxn[], asOf: Date) {
  // Fees get their own section, so keep them out of the recurring list.
  return A.detectRecurring(outflows.filter((t) => !t.categoryId || !ctx.feeCatIds.has(t.categoryId)), asOf);
}

const totalsM = (t: A.MonthTotals) => ({ ...t, income: M(t.income), expenses: M(t.expenses), savings: M(t.savings), inflow: M(t.inflow), outflow: M(t.outflow), net: M(t.net) });

/** Shared response shape for both periods, converted to major units. */
function serialize(
  ctx: Context,
  p: {
    focus: A.MonthTotals;
    previous: A.MonthTotals;
    average3: A.MonthTotals;
    averageMonth: A.MonthTotals;
    runway: number | null;
    health: ReturnType<typeof A.healthScore>;
    trend: ReturnType<typeof A.trend>;
    pace: { day: number; thisMonth: number | null; lastMonth: number | null }[];
    categories: CategoryRow[];
    buckets: ReturnType<typeof A.bucketSplit>;
    budgets: ReturnType<typeof A.budgetStatus>;
    recurring: A.RecurringPayment[];
    anomalies: ReturnType<typeof A.detectAnomalies>;
    topCounterparties: { name: string; total: number; count: number; categoryId: string | null }[];
    fees: { monthly: number; annualised: number; total: number; breakdown: ReturnType<typeof A.feeBreakdown> };
    loans: ReturnType<typeof A.loanSummary>;
    microSpend: { total: number; count: number; threshold: number };
    recommendations: A.Recommendation[];
  },
) {
  const { cats } = ctx;
  const catName = (id: string | null) => (id ? (cats.get(id)?.name ?? null) : null);
  return {
    currency: ctx.currency,
    hasAccounts: ctx.accounts.length > 0,
    totals: totalsM(p.focus),
    previous: totalsM(p.previous),
    average3: totalsM(p.average3),
    averageMonth: totalsM(p.averageMonth),
    liquidBalance: M(ctx.liquid),
    runwayMonths: p.runway,
    health: p.health,
    trend: p.trend.map((t) => ({ ...t, income: M(t.income), expenses: M(t.expenses), savings: M(t.savings), net: M(t.net) })),
    pace: p.pace,
    categories: p.categories.map((c) => ({ ...c, amount: M(c.amount), previous: M(c.previous), average3: M(c.average3), monthlyAverage: M(c.monthlyAverage ?? c.amount) })),
    buckets: {
      income: M(p.buckets.income),
      needs: { ...p.buckets.needs, amount: M(p.buckets.needs.amount) },
      wants: { ...p.buckets.wants, amount: M(p.buckets.wants.amount) },
      savings: { ...p.buckets.savings, amount: M(p.buckets.savings.amount) },
    },
    budgets: p.budgets.map((b) => ({ ...b, limit: M(b.limit), spent: M(b.spent), remaining: M(b.remaining), projected: M(b.projected) })),
    recurring: p.recurring.map((r) => ({
      ...r,
      bucket: r.categoryId ? (cats.get(r.categoryId)?.bucket ?? 'NONE') : 'NONE',
      averageAmount: M(r.averageAmount),
      lastAmount: M(r.lastAmount),
      monthlyCost: M(r.monthlyCost),
      category: catName(r.categoryId),
    })),
    anomalies: p.anomalies.map((a) => ({ ...a, amount: M(a.amount), typical: M(a.typical), category: catName(a.categoryId) })),
    topCounterparties: p.topCounterparties.map((c) => ({ ...c, total: M(c.total), category: catName(c.categoryId) })),
    fees: { monthly: M(p.fees.monthly), annualised: M(p.fees.annualised), total: M(p.fees.total), breakdown: p.fees.breakdown.map((f) => ({ ...f, total: M(f.total) })) },
    loans: {
      borrowed: M(p.loans.borrowed),
      lent: M(p.loans.lent),
      repaidToMe: M(p.loans.repaidToMe),
      owedToYou: M(p.loans.owedToYou),
      categories: p.loans.categories.map((l) => ({ ...l, inflow: M(l.inflow), outflow: M(l.outflow), inflowWindow: M(l.inflowWindow), outflowWindow: M(l.outflowWindow) })),
    },
    microSpend: { ...p.microSpend, total: M(p.microSpend.total), threshold: M(p.microSpend.threshold) },
    recommendations: p.recommendations.map((r) => ({ ...r, impactMonthly: r.impactMonthly !== undefined ? M(r.impactMonthly) : undefined })),
  };
}

/** One calendar month, compared with the months before it. */
async function monthInsights(ctx: Context, month: string) {
  const { cats } = ctx;
  const end = monthEndExclusive(month);
  const [monthly, outflows6m] = await Promise.all([
    loadMonthly(ctx.userId, ctx.accountIds, monthStart(A.shiftMonth(month, -12)), end),
    loadOutflows(ctx.userId, ctx.accountIds, monthStart(A.shiftMonth(month, -5)), end, ctx.transferCats),
  ]);

  const focus = A.monthTotals(monthly, month, cats);
  const previous = A.monthTotals(monthly, A.shiftMonth(month, -1), cats);
  const recent = recentAverage(monthly, [1, 2, 3].map((i) => A.shiftMonth(month, -i)), cats);
  const baseline = recent.hasData ? recent.totals : focus;

  const categories = A.categoryBreakdown(monthly, month, cats);
  const buckets = A.bucketSplit(monthly, month, cats);
  const progress = monthProgress(month);
  const budgets = A.budgetStatus(ctx.budgets.map((b) => ({ categoryId: String(b.categoryId), limitMinor: b.limitMinor })), monthly, month, cats, progress);

  const focusStart = monthStart(month);
  const spendOutflows = outflows6m.filter((t) => !t.categoryId || !ctx.nonSpendCats.includes(t.categoryId));
  const focusSpend = spendOutflows.filter((t) => t.date >= focusStart);
  const history = spendOutflows.filter((t) => t.date < focusStart && t.date >= monthStart(A.shiftMonth(month, -3)));
  const recurring = recurringFrom(ctx, outflows6m, end.getTime() > Date.now() ? new Date() : new Date(end.getTime() - 1));
  const anomalies = A.detectAnomalies(focusSpend, history, Math.max(baseline.expenses * 0.05, 100));

  const fees = outflows6m.filter((t) => t.categoryId && ctx.feeCatIds.has(t.categoryId));
  const feeMonths = new Set(outflows6m.map((t) => t.date.toISOString().slice(0, 7))).size || 1;
  const feeSummary = {
    monthly: sumOf(fees.filter((t) => t.date >= focusStart)),
    annualised: Math.round((sumOf(fees) / feeMonths) * 12),
    total: sumOf(fees),
    breakdown: A.feeBreakdown(fees),
  };

  const microThreshold = Math.max(Math.round(baseline.expenses * 0.02), 100);
  const micro = focusSpend.filter((t) => t.amountMinor <= microThreshold);
  const microSpend = { total: sumOf(micro), count: micro.length, threshold: microThreshold };

  const loans = A.loanSummary(monthly, month, cats);
  const runway = A.runwayMonths(ctx.liquid, baseline.expenses);
  const recommendations = A.recommendations({
    fmt: ctx.fmt,
    focus,
    avg3: baseline,
    liquidBalance: ctx.liquid,
    buckets,
    categories,
    budgets,
    recurring,
    fees: feeSummary,
    uncategorizedShare: categories.find((c) => c.categoryId === null)?.share ?? 0,
    uncategorizedCount: focusSpend.filter((t) => !t.categoryId).length,
    microSpend,
    cats,
    loans,
  });
  const health = A.healthScore({ savingsRate: baseline.savingsRate, runway, income: baseline.income, expenses: baseline.expenses, wantsShare: buckets.wants.share, budgets });

  // Cumulative spending pace: this month vs last month, day by day.
  const prevStart = monthStart(A.shiftMonth(month, -1));
  const cumulative = (from: Date, txns: A.OutflowTxn[]) => {
    const days = Array<number>(31).fill(0);
    for (const t of txns) if (t.date >= from) days[t.date.getUTCDate() - 1]! += t.amountMinor;
    let run = 0;
    return days.map((d) => (run += d));
  };
  const thisMonthCum = cumulative(focusStart, focusSpend);
  const lastMonthCum = cumulative(prevStart, spendOutflows.filter((t) => t.date >= prevStart && t.date < focusStart));
  const daysIn = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  const pace = Array.from({ length: 31 }, (_, i) => ({
    day: i + 1,
    thisMonth: i < (progress ? progress.dayOfMonth : daysIn(focusStart)) ? M(thisMonthCum[i]!) : null,
    lastMonth: i < daysIn(prevStart) ? M(lastMonthCum[i]!) : null,
  }));

  return {
    period: 'month' as const,
    month,
    isCurrentMonth: progress !== null,
    range: { from: month, to: month, months: 1 },
    ...serialize(ctx, {
      focus,
      previous,
      average3: recent.totals,
      averageMonth: baseline,
      runway,
      health,
      trend: A.trend(monthly, A.monthRange(month, 12), cats),
      pace,
      categories,
      buckets,
      budgets,
      recurring,
      anomalies,
      topCounterparties: A.topCounterparties(focusSpend),
      fees: feeSummary,
      loans,
      microSpend,
      recommendations,
    }),
  };
}

/**
 * Your whole history. Headline totals are lifetime sums; advice and the health score
 * use your average month, and "rising lately" compares the last three months with it.
 */
async function overallInsights(ctx: Context) {
  const { cats } = ctx;
  const nowMonth = currentMonth();
  const start = (await firstMonth(ctx.userId, ctx.accountIds)) ?? nowMonth;
  const months: string[] = [];
  for (let m = start; m <= nowMonth; m = A.shiftMonth(m, 1)) months.push(m);
  const end = monthEndExclusive(nowMonth);
  const last12Start = monthStart(A.shiftMonth(nowMonth, -11));

  const [monthlyRaw, outflows12m, top] = await Promise.all([
    loadMonthly(ctx.userId, ctx.accountIds, monthStart(start), end),
    loadOutflows(ctx.userId, ctx.accountIds, last12Start, end, ctx.transferCats),
    topCounterpartiesSince(ctx.userId, ctx.accountIds, monthStart(start), ctx.nonSpendCats),
  ]);
  const monthly = A.withVirtualPeriods(monthlyRaw, months.length);

  const lifetime = A.monthTotals(monthly, A.ALL_TIME, cats);
  const averageMonth = A.monthTotals(monthly, A.AVERAGE_MONTH, cats);
  // The current month is partial, so "recent" means the three complete months before it.
  const recentMonths = [1, 2, 3].map((i) => A.shiftMonth(nowMonth, -i)).filter((m) => m >= start);
  const recent = recentAverage(monthlyRaw, recentMonths, cats);

  const categories = A.overallCategoryBreakdown(monthly, recentMonths, cats);
  // Advice reasons about a typical month: amounts are monthly averages.
  const adviceCategories = categories.map((c) => ({ ...c, amount: c.monthlyAverage }));
  const buckets = A.bucketSplit(monthly, A.ALL_TIME, cats);
  const budgets = A.budgetStatus(ctx.budgets.map((b) => ({ categoryId: String(b.categoryId), limitMinor: b.limitMinor })), monthlyRaw, nowMonth, cats, monthProgress(nowMonth));

  const recurring = recurringFrom(ctx, outflows12m.filter((t) => t.date >= monthStart(A.shiftMonth(nowMonth, -5))), new Date());

  // Fee totals come from the aggregated rows (whole history); the per-type breakdown from the last 12 months.
  const feeTotal = [...ctx.feeCatIds].reduce((s, id) => s + (A.categorySpend(monthly, A.ALL_TIME, cats).get(id) ?? 0), 0);
  const fees12 = outflows12m.filter((t) => t.categoryId && ctx.feeCatIds.has(t.categoryId));
  const feeSummary = { monthly: Math.round(feeTotal / months.length), annualised: Math.round((feeTotal / months.length) * 12), total: feeTotal, breakdown: A.feeBreakdown(fees12) };

  const window12 = Math.min(12, months.length);
  const spend12 = outflows12m.filter((t) => !t.categoryId || !ctx.nonSpendCats.includes(t.categoryId));
  const microThreshold = Math.max(Math.round(averageMonth.expenses * 0.02), 100);
  const micro = spend12.filter((t) => t.amountMinor <= microThreshold);
  const microSpend = { total: Math.round(sumOf(micro) / window12), count: micro.length / window12, threshold: microThreshold };

  const loans = A.loanSummary(monthly, A.ALL_TIME, cats);
  const avgLoans = A.loanSummary(monthly, A.AVERAGE_MONTH, cats);
  const runway = A.runwayMonths(ctx.liquid, averageMonth.expenses);
  const recommendations = A.recommendations({
    fmt: ctx.fmt,
    scope: 'overall',
    focus: averageMonth,
    avg3: averageMonth,
    liquidBalance: ctx.liquid,
    buckets,
    categories: adviceCategories,
    budgets,
    recurring,
    fees: feeSummary,
    uncategorizedShare: categories.find((c) => c.categoryId === null)?.share ?? 0,
    uncategorizedCount: spend12.filter((t) => !t.categoryId).length,
    microSpend,
    cats,
    loans: { borrowed: avgLoans.borrowed, owedToYou: loans.owedToYou },
  });
  const health = A.healthScore({
    savingsRate: averageMonth.savingsRate,
    runway,
    income: averageMonth.income,
    expenses: averageMonth.expenses,
    wantsShare: buckets.wants.share,
    budgets,
  });

  return {
    period: 'all' as const,
    month: nowMonth,
    isCurrentMonth: true,
    range: { from: start, to: nowMonth, months: months.length },
    ...serialize(ctx, {
      focus: lifetime,
      previous: averageMonth,
      average3: recent.totals,
      averageMonth,
      runway,
      health,
      trend: A.trend(monthlyRaw, months, cats),
      pace: [],
      categories,
      buckets,
      budgets,
      recurring,
      anomalies: [],
      topCounterparties: top,
      fees: feeSummary,
      loans,
      microSpend,
      recommendations,
    }),
  };
}

export type InsightsQuery = z.input<typeof query>;

/**
 * One call powers the dashboard, the insights page and the AI tools: totals, trend, categories,
 * 50/30/20, budgets, recurring payments, anomalies, fees, loans, recommendations, health score.
 */
export async function getInsights(userId: string, input: InsightsQuery = {}) {
  const q = query.parse(input);
  const user = await User.findById(userId).lean<UserDoc>();
  const currency = q.currency ?? user?.baseCurrency ?? 'NGN';

  const [cats, accounts] = await Promise.all([loadCategories(userId), loadAccounts(userId, currency)]);
  const [liquid, budgets] = await Promise.all([
    liquidBalance(userId, accounts),
    currency === (user?.baseCurrency ?? 'NGN') ? Budget.find({ userId: userId }).lean() : Promise.resolve([]),
  ]);
  const all = [...cats.values()];
  const ctx: Context = {
    userId: userId,
    currency,
    fmt: currencyFormatter(currency),
    cats,
    accounts,
    accountIds: accounts.map((a) => a._id),
    budgets,
    liquid,
    feeCatIds: new Set(all.filter((c) => /bank charge|levies|tax/i.test(c.name)).map((c) => c.id)),
    transferCats: all.filter((c) => c.kind === 'TRANSFER').map((c) => c.id),
    nonSpendCats: all.filter((c) => c.kind !== 'EXPENSE').map((c) => c.id),
  };

  return q.period === 'all' ? overallInsights(ctx) : monthInsights(ctx, q.month ?? currentMonth());
}

export async function insightRoutes(app: FastifyInstance) {
  app.get('/', async (req) => getInsights(req.userId, req.query as InsightsQuery));
}
