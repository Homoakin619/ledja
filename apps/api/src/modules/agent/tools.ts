/**
 * The agent tool registry: one definition per tool, exposed three ways —
 *   1. HTTP  (GET /api/tools, POST /api/tools/:name) for any function-calling agent,
 *   2. MCP   (/mcp) for Claude Desktop, Claude Code and other MCP clients,
 *   3. the in-app assistant's Claude tool loop.
 *
 * Every tool is read-only and scoped to the calling user. Amounts are in major
 * units (e.g. naira) in the user's base currency unless a `currency` field says otherwise.
 */
import { Types } from 'mongoose';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { toMajor } from '../../lib/money.js';
import {
  Category,
  InvestmentProfile,
  InvestmentProposal,
  Transaction,
  User,
  type CategoryDoc,
  type InvestmentProfileDoc,
  type UserDoc,
} from '../../models/index.js';
import { listAccounts } from '../accounts/routes.js';
import { getBudgets } from '../budgets/routes.js';
import { CowrywiseEmbedService } from '../investments/cowrywise.service.js';
import {
  SurplusCalculatorService,
  simulateInvestmentReturns,
} from '../investments/surplus.service.js';
import { getInsights } from '../insights/routes.js';
import { buildFilter, categoryMap, filters as transactionFilters, withCategory } from '../transactions/routes.js';

export interface ToolContext {
  userId: string;
}

export interface AgentTool<S extends z.ZodTypeAny = z.ZodTypeAny> {
  name: string;
  /** Short human label, shown in the chat UI while the tool runs. */
  title: string;
  /** Written for the model: what it returns and when to use it. */
  description: string;
  input: S;
  run: (ctx: ToolContext, input: z.infer<S>) => Promise<unknown>;
}

const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM')
  .describe('Calendar month as YYYY-MM, e.g. 2026-09. Defaults to the current month.');
const periodSchema = z
  .enum(['month', 'all'])
  .default('month')
  .describe("'month' analyses one calendar month; 'all' analyses the user's whole history.");

/** Type-checks a tool against its own schema, then erases it to the registry type. */
const define = <S extends z.ZodTypeAny>(t: AgentTool<S>): AgentTool => t as unknown as AgentTool;

const pick = <T extends object, K extends keyof T>(o: T, keys: K[]) => Object.fromEntries(keys.map((k) => [k, o[k]])) as Pick<T, K>;

async function resolveCategoryId(userId: string, nameOrId: string | undefined) {
  if (!nameOrId) return undefined;
  if (/^uncategori[sz]ed$/i.test(nameOrId)) return 'uncategorized';
  if (Types.ObjectId.isValid(nameOrId) && /^[a-f\d]{24}$/i.test(nameOrId)) return nameOrId;
  const escaped = nameOrId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cat = await Category.findOne({ userId, name: new RegExp(`^${escaped}$`, 'i') }).lean<CategoryDoc>();
  if (!cat) throw new ToolInputError(`No category named "${nameOrId}". Call list_categories to see the options.`);
  return String(cat._id);
}

async function resolveAccountId(userId: string, nameOrId: string | undefined) {
  if (!nameOrId) return undefined;
  const { accounts } = await listAccounts(userId);
  const hit = accounts.find((a) => a.id === nameOrId || a.name.toLowerCase() === nameOrId.toLowerCase() || a.institution.toLowerCase() === nameOrId.toLowerCase());
  if (!hit) throw new ToolInputError(`No account matching "${nameOrId}". Call list_accounts to see the options.`);
  return hit.id;
}

/** A problem with the tool arguments that the model can fix and retry. */
export class ToolInputError extends Error {}

export const TOOLS: readonly AgentTool[] = [
  define({
    name: 'get_financial_overview',
    title: 'Reviewing your finances',
    description:
      "The user's financial snapshot: income, spending, savings and savings rate; a 0-100 health score with its parts; cash runway; the top spending categories; 50/30/20 split; budgets; loans; bank charges; and ranked recommendations with estimated monthly impact. Start here for any 'how am I doing' question. period='all' covers the whole history (lifetime totals plus the average month).",
    input: z.object({ period: periodSchema, month: monthSchema.optional() }),
    run: async ({ userId }, input) => {
      const d = await getInsights(userId, input);
      return {
        period: d.period,
        range: d.range,
        currency: d.currency,
        totals: d.totals,
        averageMonth: d.period === 'all' ? d.averageMonth : undefined,
        previousMonth: d.period === 'month' ? d.previous : undefined,
        cashBalance: d.liquidBalance,
        runwayMonths: d.runwayMonths === null ? null : Math.round(d.runwayMonths * 10) / 10,
        health: d.health,
        topCategories: d.categories.slice(0, 8).map((c) => pick(c, ['name', 'amount', 'share', 'bucket', 'changeVsAverage'])),
        needsWantsSavings: d.buckets,
        budgets: d.budgets.map((b) => pick(b, ['name', 'limit', 'spent', 'remaining', 'projected', 'status'])),
        loans: pick(d.loans, ['borrowed', 'lent', 'repaidToMe', 'owedToYou']),
        bankCharges: pick(d.fees, ['monthly', 'annualised', 'total']),
        recommendations: d.recommendations.map((r) => pick(r, ['severity', 'title', 'detail', 'impactMonthly'])),
      };
    },
  }),

  define({
    name: 'get_spending_breakdown',
    title: 'Breaking down your spending',
    description:
      "Spending per category with share of total, change against the user's usual (3-month average in month mode; recent vs long-run average in 'all' mode), need/want bucket, plus the top merchants and payees. Use it to answer 'what is eating my money' or to compare categories.",
    input: z.object({ period: periodSchema, month: monthSchema.optional() }),
    run: async ({ userId }, input) => {
      const d = await getInsights(userId, input);
      return {
        period: d.period,
        range: d.range,
        currency: d.currency,
        totalSpending: d.totals.expenses,
        categories: d.categories.map((c) => pick(c, ['name', 'amount', 'share', 'bucket', 'monthlyAverage', 'average3', 'changeVsAverage'])),
        topMerchants: d.topCounterparties.map((c) => pick(c, ['name', 'total', 'count', 'category'])),
        smallPurchases: d.microSpend,
        unusualTransactions: d.anomalies.map((a) => pick(a, ['date', 'narration', 'amount', 'typical', 'category'])),
      };
    },
  }),

  define({
    name: 'get_cash_flow_trend',
    title: 'Checking your cash flow',
    description: "Month-by-month income, spending, savings and what was left over. period='month' returns the last 12 months; 'all' returns every month of history.",
    input: z.object({ period: periodSchema }),
    run: async ({ userId }, { period }) => {
      const d = await getInsights(userId, { period });
      return { currency: d.currency, months: d.trend };
    },
  }),

  define({
    name: 'list_accounts',
    title: 'Looking at your accounts',
    description: 'All bank accounts, wallets and cash pots with their current balance, currency, type and last activity date.',
    input: z.object({}),
    run: async ({ userId }) => {
      const { accounts } = await listAccounts(userId);
      return {
        accounts: accounts.map((a) => ({
          ...pick(a, ['id', 'name', 'institution', 'type', 'currency', 'balance', 'archived', 'transactionCount']),
          lastTransactionDate: a.lastTransactionDate ? new Date(a.lastTransactionDate).toISOString().slice(0, 10) : null,
        })),
      };
    },
  }),

  define({
    name: 'search_transactions',
    title: 'Searching your transactions',
    description:
      'Find transactions with filters: free-text search over narration/merchant/notes, account (name or id), category (name, id, or "uncategorized"), direction, date range and amount range. Returns newest first with totals for the whole match, paginated (max 50 per page).',
    input: z.object({
      query: z.string().max(100).optional().describe('Text to find in the narration, merchant, reference or notes'),
      account: z.string().max(100).optional().describe('Account name, bank name, or id'),
      category: z.string().max(100).optional().describe('Category name (e.g. "Eating Out"), id, or "uncategorized"'),
      direction: z.enum(['INFLOW', 'OUTFLOW']).optional(),
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Start date, YYYY-MM-DD'),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('End date, YYYY-MM-DD'),
      minAmount: z.number().nonnegative().optional(),
      maxAmount: z.number().nonnegative().optional(),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(50).default(20),
    }),
    run: async ({ userId }, input) => {
      const f = transactionFilters.parse({
        q: input.query,
        accountId: await resolveAccountId(userId, input.account),
        categoryId: await resolveCategoryId(userId, input.category),
        direction: input.direction,
        from: input.from,
        to: input.to,
        minAmount: input.minAmount,
        maxAmount: input.maxAmount,
      });
      const filter = buildFilter(userId, f);
      const [rows, totals, cats] = await Promise.all([
        Transaction.find(filter).sort({ date: -1, _id: -1 }).skip((input.page - 1) * input.pageSize).limit(input.pageSize).lean(),
        Transaction.aggregate<{ _id: string; sum: number; n: number }>([{ $match: filter }, { $group: { _id: '$direction', sum: { $sum: '$amountMinor' }, n: { $sum: 1 } } }]),
        categoryMap(userId),
      ]);
      const count = totals.reduce((n, t) => n + t.n, 0);
      return {
        totals: {
          count,
          inflow: toMajor(totals.find((t) => t._id === 'INFLOW')?.sum ?? 0),
          outflow: toMajor(totals.find((t) => t._id === 'OUTFLOW')?.sum ?? 0),
        },
        page: input.page,
        totalPages: Math.max(1, Math.ceil(count / input.pageSize)),
        transactions: rows.map((r) => {
          const t = withCategory(r as Parameters<typeof withCategory>[0], cats);
          return { id: t.id, date: t.date, direction: t.direction, amount: t.amount, merchant: t.counterparty, narration: t.narration, category: t.category?.name ?? null, notes: t.notes };
        }),
      };
    },
  }),

  define({
    name: 'get_merchant_summary',
    title: 'Summarising a merchant',
    description:
      "How much the user has paid (or received from) a merchant or person, e.g. 'Bolt', 'Netflix', 'Shoprite': totals, count, average, first and last dates, category, and a month-by-month breakdown. Matches the cleaned merchant name, case-insensitively.",
    input: z.object({ name: z.string().min(2).max(80).describe('Merchant or payee name, e.g. "Bolt"') }),
    run: async ({ userId }, { name }) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = { userId: new Types.ObjectId(userId), transferGroupId: null, $or: [{ counterparty: new RegExp(escaped, 'i') }, { narration: new RegExp(escaped, 'i') }] };
      const [byMonth, overall, cats] = await Promise.all([
        Transaction.aggregate<{ _id: { m: string; d: string }; total: number; n: number }>([
          { $match: match },
          { $group: { _id: { m: { $dateToString: { format: '%Y-%m', date: '$date' } }, d: '$direction' }, total: { $sum: '$amountMinor' }, n: { $sum: 1 } } },
          { $sort: { '_id.m': 1 } },
        ]),
        Transaction.aggregate<{ _id: string; total: number; n: number; first: Date; last: Date; cat: Types.ObjectId | null; names: string[] }>([
          { $match: match },
          { $sort: { date: -1 } },
          { $group: { _id: '$direction', total: { $sum: '$amountMinor' }, n: { $sum: 1 }, first: { $min: '$date' }, last: { $max: '$date' }, cat: { $first: '$categoryId' }, names: { $addToSet: '$counterparty' } } },
        ]),
        categoryMap(userId),
      ]);
      if (!overall.length) return { found: false, message: `No transactions matching "${name}".` };
      const summarise = (dir: 'OUTFLOW' | 'INFLOW') => {
        const o = overall.find((x) => x._id === dir);
        if (!o) return null;
        return {
          total: toMajor(o.total),
          count: o.n,
          average: toMajor(Math.round(o.total / o.n)),
          first: o.first.toISOString().slice(0, 10),
          last: o.last.toISOString().slice(0, 10),
          category: o.cat ? (cats.get(String(o.cat))?.name ?? null) : null,
        };
      };
      return {
        found: true,
        matchedNames: [...new Set(overall.flatMap((o) => o.names).filter(Boolean))].slice(0, 10),
        paid: summarise('OUTFLOW'),
        received: summarise('INFLOW'),
        byMonth: byMonth.map((r) => ({ month: r._id.m, direction: r._id.d, total: toMajor(r.total), count: r.n })),
      };
    },
  }),

  define({
    name: 'get_recurring_payments',
    title: 'Finding recurring payments',
    description:
      'Subscriptions and standing payments detected from regular timing and stable amounts over the last 6 months: cadence, typical amount, monthly cost, next expected date, category, and whether the price recently went up.',
    input: z.object({}),
    run: async ({ userId }) => {
      const d = await getInsights(userId, {});
      return {
        currency: d.currency,
        totalMonthlyCost: d.recurring.reduce((s, r) => s + r.monthlyCost, 0),
        payments: d.recurring.map((r) => pick(r, ['name', 'cadence', 'lastAmount', 'monthlyCost', 'nextExpected', 'category', 'bucket', 'priceIncrease', 'occurrences'])),
      };
    },
  }),

  define({
    name: 'get_budgets',
    title: 'Checking your budgets',
    description: 'Monthly budget status per category (limit, spent, remaining, projected month-end spend, status) plus suggested limits for categories without a budget, based on the 3-month average.',
    input: z.object({ month: monthSchema.optional() }),
    run: async ({ userId }, input) => {
      const b = await getBudgets(userId, input);
      return { month: b.month, currency: b.currency, totals: b.totals, budgets: b.budgets.map((x) => pick(x, ['name', 'limit', 'spent', 'remaining', 'projected', 'status'])), suggestions: b.suggestions.slice(0, 10).map((s) => pick(s, ['name', 'average3', 'suggested', 'spent'])) };
    },
  }),

  define({
    name: 'list_categories',
    title: 'Listing your categories',
    description: "The user's categories with their type (INCOME, EXPENSE, SAVINGS, TRANSFER, LOAN) and need/want bucket. Use the names with search_transactions.",
    input: z.object({}),
    run: async ({ userId }) => {
      const cats = await Category.find({ userId, archived: false }).sort({ kind: 1, name: 1 }).lean<CategoryDoc[]>();
      return { categories: cats.map((c) => ({ name: c.name, type: c.kind, bucket: c.bucket })) };
    },
  }),

  define({
    name: 'get_profile',
    title: 'Reading your profile',
    description: "The user's name, base currency and today's date. Useful for greetings and date math.",
    input: z.object({}),
    run: async ({ userId }) => {
      const u = await User.findById(userId).lean<UserDoc>();
      return { name: u?.name ?? null, baseCurrency: u?.baseCurrency ?? 'NGN', today: new Date().toISOString().slice(0, 10) };
    },
  }),

  define({
    name: 'get_ledger_investable_surplus',
    title: 'Calculating investable surplus',
    description:
      'Calculates the safe monthly investable surplus, fixed essential burn, discretionary burn, discretionary volatility (std dev), safety buffer, and emergency fund status from the user ledger over a 90-day window. Always run this first before exploring investments.',
    input: z.object({
      lookbackDays: z.number().int().min(30).max(365).default(90).describe('Lookback window in days (default 90).'),
    }),
    run: async ({ userId }, input) => {
      const res = await SurplusCalculatorService.calculateForUser(userId, input.lookbackDays);
      await InvestmentProfile.updateOne(
        { userId: new Types.ObjectId(userId) },
        { $set: { hasEmergencyFund: res.hasEmergencyFund } },
        { upsert: true },
      );
      return res;
    },
  }),

  define({
    name: 'query_cowrywise_catalog',
    title: 'Browsing Cowrywise investment catalog',
    description:
      'Queries SEC-compliant investment products from Cowrywise (Money Market Funds, Treasury Bills, Fixed Income, Balanced, Equity Funds, Locked Savings). Automatically enforces SEC suitability and emergency fund liquidity gates in code.',
    input: z.object({
      assetType: z.enum(['mutual_fund', 'tbills', 'savings']).optional().describe('Asset type filter: mutual_fund, tbills, or savings.'),
      riskTier: z.enum(['conservative', 'moderate', 'aggressive']).optional().describe('Target risk tier.'),
    }),
    run: async ({ userId }, input) => {
      const surplus = await SurplusCalculatorService.calculateForUser(userId);
      let profile = await InvestmentProfile.findOne({ userId: new Types.ObjectId(userId) }).lean<InvestmentProfileDoc>();
      if (!profile) {
        profile = await InvestmentProfile.create({
          userId: new Types.ObjectId(userId),
          hasEmergencyFund: surplus.hasEmergencyFund,
        });
      }

      const riskRank = { conservative: 0, moderate: 1, aggressive: 2 } as const;
      const userRisk = profile.riskProfile ?? 'conservative';
      const maxAllowedTier = surplus.hasEmergencyFund ? userRisk : 'conservative';
      const maxAllowedRank = riskRank[maxAllowedTier];

      if (input.riskTier && riskRank[input.riskTier] > maxAllowedRank) {
        if (!surplus.hasEmergencyFund) {
          throw new ToolInputError(
            `SEC Suitability & Liquidity Gate: You currently do not have a 3-month emergency fund (liquid balance ₦${surplus.currentLiquidBalance.toLocaleString()} vs required ₦${(surplus.avgFixedBurn * 3).toLocaleString()}). Moderate and aggressive investments are blocked until emergency reserves are established. You may only query conservative, liquid assets (Money Market Funds, Treasury Bills, Locked Savings).`,
          );
        }
        throw new ToolInputError(
          `SEC Suitability Gate: The requested risk tier '${input.riskTier}' exceeds your configured risk profile ceiling ('${userRisk}'). Only conservative or moderate investments are permitted.`,
        );
      }

      const allAssets = await CowrywiseEmbedService.getAssets(input.assetType);
      const eligible = allAssets.filter((a) => {
        if (riskRank[a.riskTier] > maxAllowedRank) return false;
        if (input.riskTier && a.riskTier !== input.riskTier) return false;
        if (!surplus.hasEmergencyFund && a.riskTier !== 'conservative') return false;
        return true;
      });

      return {
        userRiskProfile: userRisk,
        effectiveMaxRiskTier: maxAllowedTier,
        hasEmergencyFund: surplus.hasEmergencyFund,
        totalEligibleAssets: eligible.length,
        assets: eligible.map((a) => ({
          assetCode: a.assetCode,
          name: a.name,
          description: a.description,
          assetType: a.assetType,
          riskTier: a.riskTier,
          annualYieldPercent: a.annualYieldPercent,
          durationDays: a.durationDays,
          currency: a.currency,
          minInvestmentAmount: a.minInvestmentAmount,
        })),
      };
    },
  }),

  define({
    name: 'simulate_investment_returns',
    title: 'Simulating investment returns',
    description:
      'Calculates exact future value, total contributions, and compound interest earned using deterministic financial math. Never do mental math — always use this tool.',
    input: z.object({
      initialPrincipal: z.number().positive().describe('Initial lump-sum principal amount in Naira.'),
      monthlyContribution: z.number().min(0).default(0).describe('Optional monthly contribution amount in Naira.'),
      annualYieldPercent: z.number().positive().describe('Annual yield percentage (e.g. 16.5 for 16.5%). Must come from Cowrywise catalog.'),
      durationDays: z.number().int().positive().describe('Investment tenor in days (e.g. 30, 91, 180, 365).'),
    }),
    run: async (_ctx, input) => {
      return simulateInvestmentReturns(input);
    },
  }),

  define({
    name: 'create_investment_proposal',
    title: 'Drafting investment proposal',
    description:
      'Creates a PENDING investment proposal for user review. Enforces the Working Capital Circuit Breaker (proposedAmount <= safeMonthlySurplus). Does NOT execute any transfer — writes a draft to the database requiring human authorization.',
    input: z.object({
      assetCode: z.string().describe('The asset code from the Cowrywise catalog, e.g. AST-MMF-STANBIC.'),
      proposedAmount: z.number().positive().describe('Proposed investment amount in major currency units (Naira).'),
      durationDays: z.number().int().positive().describe('Duration in days.'),
      rationaleSummary: z.string().describe('Clear explanation of why this proposal fits the user’s cash flow and goals.'),
      fundingSourceCategory: z.string().optional().describe('Optional discretionary category freeing up this capital.'),
    }),
    run: async ({ userId }, input) => {
      const surplus = await SurplusCalculatorService.calculateForUser(userId);

      // 0. Statement Freshness Check
      if (surplus.isLedgerStale) {
        throw new ToolInputError(
          `Statement Freshness Gate: Your bank statement transaction history is ${surplus.daysSinceLastTransaction} days old (> 21 days). To protect your working capital, please upload an updated bank statement before creating an investment proposal.`,
        );
      }

      // 1. Working Capital Circuit Breaker
      if (input.proposedAmount > surplus.safeMonthlySurplus) {
        throw new ToolInputError(
          `Working Capital Circuit Breaker: Proposed investment amount (₦${input.proposedAmount.toLocaleString()}) exceeds your safe monthly surplus (₦${surplus.safeMonthlySurplus.toLocaleString()}). Maximum safe investment is ₦${surplus.safeMonthlySurplus.toLocaleString()}.`,
        );
      }

      // 2. Validate asset in catalog
      const assets = await CowrywiseEmbedService.getAssets();
      const asset = assets.find((a) => a.assetCode === input.assetCode);
      if (!asset) {
        throw new ToolInputError(`Asset with code "${input.assetCode}" was not found in the Cowrywise catalog.`);
      }

      // 3. SEC suitability check
      let profile = await InvestmentProfile.findOne({ userId: new Types.ObjectId(userId) }).lean<InvestmentProfileDoc>();
      if (!profile) {
        profile = await InvestmentProfile.create({
          userId: new Types.ObjectId(userId),
          hasEmergencyFund: surplus.hasEmergencyFund,
        });
      }
      const riskRank = { conservative: 0, moderate: 1, aggressive: 2 } as const;
      const userRisk = profile.riskProfile ?? 'conservative';

      if (!surplus.hasEmergencyFund && asset.riskTier !== 'conservative') {
        throw new ToolInputError(
          `SEC Suitability Gate: Cannot create a proposal for a ${asset.riskTier} asset while emergency reserves are underfunded (< 3x fixed expenses). Please choose a conservative asset.`,
        );
      }
      if (riskRank[asset.riskTier] > riskRank[userRisk]) {
        throw new ToolInputError(
          `SEC Suitability Gate: Asset risk tier '${asset.riskTier}' exceeds user risk profile ceiling '${userRisk}'.`,
        );
      }

      // 4. Deterministic simulation
      const sim = simulateInvestmentReturns({
        initialPrincipal: input.proposedAmount,
        annualYieldPercent: asset.annualYieldPercent,
        durationDays: input.durationDays,
      });

      // 5. Save PENDING InvestmentProposal
      const proposal = await InvestmentProposal.create({
        userId: new Types.ObjectId(userId),
        assetCode: asset.assetCode,
        assetName: asset.name,
        assetType: asset.assetType,
        proposedAmount: input.proposedAmount,
        currency: 'NGN',
        projectedYieldPct: asset.annualYieldPercent,
        projectedReturnAmount: sim.projectedInterestEarned,
        durationDays: input.durationDays,
        fundingSourceCategory: input.fundingSourceCategory ?? null,
        rationaleSummary: input.rationaleSummary,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
      });

      return {
        status: 'PROPOSAL_DRAFTED',
        uiAction: 'RENDER_PROPOSAL_CARD',
        proposalId: String(proposal._id),
        details: {
          id: String(proposal._id),
          assetCode: proposal.assetCode,
          assetName: proposal.assetName,
          assetType: proposal.assetType,
          proposedAmount: proposal.proposedAmount,
          currency: proposal.currency,
          projectedYieldPct: proposal.projectedYieldPct,
          projectedReturnAmount: proposal.projectedReturnAmount,
          durationDays: proposal.durationDays,
          fundingSourceCategory: proposal.fundingSourceCategory,
          rationaleSummary: proposal.rationaleSummary,
          status: proposal.status,
          projectedTotalBalance: sim.projectedTotalBalance,
        },
      };
    },
  }),

  define({
    name: 'get_user_investment_portfolio',
    title: 'Fetching investment portfolio',
    description:
      'Retrieves the user’s active Cowrywise investment holdings, wallet balance, accrued returns, asset allocation breakdown, and liquidable investments.',
    input: z.object({}),
    run: async ({ userId }) => {
      const profile = await InvestmentProfile.findOne({ userId: new Types.ObjectId(userId) }).lean<InvestmentProfileDoc>();
      if (!profile || !profile.cowrywiseAccountId) {
        return {
          hasActivePortfolio: false,
          message: 'No active Cowrywise investment account found. User must complete KYC onboarding to view portfolio.',
          holdings: [],
          walletBalance: 0,
          totalPortfolioValue: 0,
        };
      }

      const portfolio = await CowrywiseEmbedService.getUserPortfolio(
        profile.cowrywiseAccountId,
        profile.cowrywiseWalletIdNgn ?? undefined,
      );

      return {
        hasActivePortfolio: true,
        accountId: portfolio.accountId,
        walletBalance: portfolio.walletBalance,
        totalPortfolioValue: portfolio.totalPortfolioValue,
        totalPrincipalInvested: portfolio.totalPrincipalInvested,
        totalAccruedReturns: portfolio.totalAccruedReturns,
        holdings: portfolio.holdings,
      };
    },
  }),
];

const byName = new Map<string, AgentTool>(TOOLS.map((t) => [t.name, t]));

export const getTool = (name: string) => byName.get(name);

/** JSON Schema (draft-07) for a tool's input — the shape every agent framework and MCP expect. */
export function inputJsonSchema(tool: AgentTool): Record<string, unknown> {
  const { $schema: _s, ...schema } = zodToJsonSchema(tool.input, { target: 'jsonSchema7', $refStrategy: 'none' }) as Record<string, unknown>;
  return { type: 'object', properties: {}, ...schema };
}

export function describeTools() {
  return TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: inputJsonSchema(t) }));
}

/** Values an agent platform may send to mean "not set" when it forces every argument to be present. */
export const NOT_SET_WORDS = new Set(['', 'any', 'all', 'none', 'both', '*', 'n/a', 'na', 'null', 'current', 'latest']);

type PropSchema = { type?: string; enum?: unknown[] };

/**
 * Some platforms (e.g. Bloopy's toolkit import) mark every parameter required, so
 * models fill optional filters with placeholders like "any" or 0. Drop those for
 * optional parameters — never for a value the parameter's own enum defines
 * (e.g. period "all" stays "all").
 */
export function dropNotSetArgs(tool: AgentTool, args: Record<string, unknown>): Record<string, unknown> {
  const schema = inputJsonSchema(tool) as { properties?: Record<string, PropSchema>; required?: string[] };
  const required = new Set(schema.required ?? []);
  return Object.fromEntries(
    Object.entries(args).filter(([key, value]) => {
      const prop = schema.properties?.[key];
      if (!prop || required.has(key)) return true;
      if (typeof value === 'string') {
        if (prop.enum?.includes(value)) return true;
        return !NOT_SET_WORDS.has(value.trim().toLowerCase());
      }
      if (typeof value === 'number' && prop.type !== 'boolean') return value !== 0;
      return value !== null;
    }),
  );
}

export type ToolResult = { ok: true; data: unknown } | { ok: false; error: string };

/** Validates input and runs a tool. Input problems come back as `ok: false` so an agent can correct itself. */
export async function runTool(ctx: ToolContext, name: string, rawInput: unknown): Promise<ToolResult> {
  const tool = getTool(name);
  if (!tool) return { ok: false, error: `Unknown tool "${name}". Available: ${TOOLS.map((t) => t.name).join(', ')}` };
  const parsed = tool.input.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { ok: false, error: `Invalid input: ${parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ')}` };
  }
  try {
    return { ok: true, data: await tool.run(ctx, parsed.data) };
  } catch (e) {
    if (e instanceof ToolInputError || e instanceof z.ZodError) return { ok: false, error: e.message };
    throw e;
  }
}
