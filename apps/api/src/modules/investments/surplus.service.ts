import { Types } from 'mongoose';
import { toMajor } from '../../lib/money.js';
import { Account, Category, Transaction, type AccountDoc, type CategoryDoc, type TransactionDoc } from '../../models/index.js';
import { accountStats } from '../accounts/service.js';

export interface DiscretionaryCategoryBreakdown {
  category: string;
  monthlyAverage: number;
}

export interface SurplusCalculationResult {
  lookbackDays: number;
  avgMonthlyInflow: number;
  avgFixedBurn: number;
  avgDiscretionaryBurn: number;
  discretionaryStdDev: number;
  safetyBuffer: number;
  safeMonthlySurplus: number;
  hasEmergencyFund: boolean;
  currentLiquidBalance: number;
  isLedgerStale: boolean;
  daysSinceLastTransaction: number;
  topDiscretionaryCategories: DiscretionaryCategoryBreakdown[];
}

export interface TxnItem {
  amountMinor: number;
  direction: 'INFLOW' | 'OUTFLOW';
  date: Date;
  transferGroupId?: string | null;
  categoryId?: string | Types.ObjectId | null;
  isInternalInvestmentSweep?: boolean;
}

export interface CategoryItem {
  id: string;
  name: string;
  kind: string;
  bucket: string;
}

const LIQUID_ACCOUNT_TYPES = new Set(['CURRENT', 'SAVINGS', 'DOMICILIARY', 'WALLET', 'CASH']);

export function isFixedExpense(category: CategoryItem | undefined): boolean {
  if (!category) return false;
  if (category.kind !== 'EXPENSE') return false;
  if (category.bucket === 'NEEDS') return true;
  // Specific essential/recurring categories per SKILL.md (e.g. Subscriptions)
  if (/^(rent|utilities|debt|groceries|subscriptions?|loan repayment|health|transport|fuel|airtime|education|insurance|taxes|bank charges|family support)/i.test(category.name)) {
    return true;
  }
  return false;
}

export function isDiscretionaryExpense(category: CategoryItem | undefined): boolean {
  if (!category) return true; // uncategorized outflow is treated as discretionary
  if (category.kind !== 'EXPENSE') return false;
  return !isFixedExpense(category);
}

/**
 * Pure deterministic surplus calculator function.
 * Given raw transactions, categories map, current liquid balance (in minor units),
 * and reference date/window, computes safeMonthlySurplus and all components in major units.
 */
export function calculateSurplus(
  transactions: TxnItem[],
  categoriesMap: Map<string, CategoryItem>,
  currentLiquidBalanceMinor: number,
  lookbackDays = 90,
  referenceDate = new Date(),
): SurplusCalculationResult {
  const refTime = referenceDate.getTime();
  const windowDays = lookbackDays / 3; // e.g. 30 days per month
  const windowMs = windowDays * 86_400_000;
  const startTime = refTime - lookbackDays * 86_400_000;

  // Filter transactions within lookback window and exclude internal transfers
  const validTxns = transactions.filter((t) => {
    const tTime = new Date(t.date).getTime();
    return tTime >= startTime && tTime <= refTime && !t.transferGroupId;
  });

  let totalInflowMinor = 0;
  let totalFixedBurnMinor = 0;
  const discretionaryMonthlyMinor = [0, 0, 0]; // 3 monthly windows
  const discretionaryCategoryTotalsMinor = new Map<string, number>();

  for (const t of validTxns) {
    const catId = t.categoryId ? String(t.categoryId) : undefined;
    const cat = catId ? categoriesMap.get(catId) : undefined;

    if (cat?.kind === 'TRANSFER') continue;

    if (t.direction === 'INFLOW') {
      if (cat?.kind !== 'LOAN') {
        totalInflowMinor += t.amountMinor;
      }
    } else if (t.direction === 'OUTFLOW') {
      if (
        t.isInternalInvestmentSweep ||
        cat?.name === 'Investments & Wealth' ||
        cat?.name === 'Savings & Investments' ||
        cat?.kind === 'SAVINGS' ||
        cat?.kind === 'LOAN'
      ) {
        // Internal sweeps, savings, and loans are balance sheet movements, not consumption burn
        continue;
      }

      if (isFixedExpense(cat)) {
        totalFixedBurnMinor += t.amountMinor;
      } else {
        // Discretionary
        const tTime = new Date(t.date).getTime();
        const daysAgo = (refTime - tTime) / 86_400_000;
        let monthIdx = Math.floor(daysAgo / windowDays);
        if (monthIdx < 0) monthIdx = 0;
        if (monthIdx > 2) monthIdx = 2;

        discretionaryMonthlyMinor[monthIdx] += t.amountMinor;

        const catName = cat?.name ?? 'Uncategorized';
        discretionaryCategoryTotalsMinor.set(
          catName,
          (discretionaryCategoryTotalsMinor.get(catName) ?? 0) + t.amountMinor,
        );
      }
    }
  }

  // Convert to 30-day monthly averages in major currency units
  const avgMonthlyInflow = Number((toMajor(totalInflowMinor) / 3).toFixed(2));
  const avgFixedBurn = Number((toMajor(totalFixedBurnMinor) / 3).toFixed(2));

  const d1 = toMajor(discretionaryMonthlyMinor[0]);
  const d2 = toMajor(discretionaryMonthlyMinor[1]);
  const d3 = toMajor(discretionaryMonthlyMinor[2]);
  const avgDiscretionaryBurn = Number(((d1 + d2 + d3) / 3).toFixed(2));

  // Discretionary standard deviation across the 3 months
  const meanD = (d1 + d2 + d3) / 3;
  const variance = ((d1 - meanD) ** 2 + (d2 - meanD) ** 2 + (d3 - meanD) ** 2) / 3;
  const discretionaryStdDev = Number(Math.sqrt(variance).toFixed(2));

  // Safety buffer = (15% of fixed burn) + (0.5 * discretionary std dev)
  const safetyBuffer = Number(((0.15 * avgFixedBurn) + (0.5 * discretionaryStdDev)).toFixed(2));

  // Safe monthly surplus
  const calculatedSurplus = avgMonthlyInflow - (avgFixedBurn + avgDiscretionaryBurn + safetyBuffer);
  const safeMonthlySurplus = Number(Math.max(0, calculatedSurplus).toFixed(2));

  // Current liquid balance in major units
  const currentLiquidBalance = Number(toMajor(currentLiquidBalanceMinor).toFixed(2));
  const hasEmergencyFund = currentLiquidBalance >= Number((3 * avgFixedBurn).toFixed(2));

  // Statement freshness check
  const latestTxTime = validTxns.reduce((max, t) => Math.max(max, new Date(t.date).getTime()), 0);
  const daysSinceLastTransaction = latestTxTime > 0 ? Math.floor((refTime - latestTxTime) / 86_400_000) : 999;
  const isLedgerStale = daysSinceLastTransaction > 21;

  // Top 3 discretionary categories
  const topDiscretionaryCategories: DiscretionaryCategoryBreakdown[] = Array.from(
    discretionaryCategoryTotalsMinor.entries(),
  )
    .map(([category, totalMinor]) => ({
      category,
      monthlyAverage: Number((toMajor(totalMinor) / 3).toFixed(2)),
    }))
    .sort((a, b) => b.monthlyAverage - a.monthlyAverage)
    .slice(0, 3);

  return {
    lookbackDays,
    avgMonthlyInflow,
    avgFixedBurn,
    avgDiscretionaryBurn,
    discretionaryStdDev,
    safetyBuffer,
    safeMonthlySurplus,
    hasEmergencyFund,
    currentLiquidBalance,
    isLedgerStale,
    daysSinceLastTransaction,
    topDiscretionaryCategories,
  };
}

export class SurplusCalculatorService {
  /**
   * Loads user data from database and computes surplus with statement freshness check.
   */
  static async calculateForUser(userId: string, lookbackDays = 90): Promise<SurplusCalculationResult> {
    const userObjId = new Types.ObjectId(userId);
    const startDate = new Date(Date.now() - lookbackDays * 86_400_000);

    // 1. Fetch liquid accounts and calculate liquid balance
    const accounts = await Account.find({ userId: userObjId }).lean<AccountDoc[]>();
    const liquidAccounts = accounts.filter((a) => LIQUID_ACCOUNT_TYPES.has(a.type) && !a.archived);

    let liquidBalanceMinor = 0;
    if (liquidAccounts.length > 0) {
      const stats = await accountStats(userId, liquidAccounts.map((a) => a._id));
      liquidBalanceMinor = liquidAccounts.reduce(
        (sum, a) => sum + a.openingBalanceMinor + (stats.get(String(a._id))?.netMinor ?? 0),
        0,
      );
    }

    // 2. Fetch categories
    const categories = await Category.find({ userId: userObjId }).lean<CategoryDoc[]>();
    const categoriesMap = new Map<string, CategoryItem>(
      categories.map((c) => [
        String(c._id),
        { id: String(c._id), name: c.name, kind: c.kind, bucket: c.bucket },
      ]),
    );

    // 3. Fetch transactions in lookback window
    const transactions = await Transaction.find({
      userId: userObjId,
      date: { $gte: startDate },
      transferGroupId: null,
    }).lean<TransactionDoc[]>();

    const txns: TxnItem[] = transactions.map((t) => ({
      amountMinor: t.amountMinor,
      direction: t.direction,
      date: t.date,
      transferGroupId: t.transferGroupId,
      categoryId: t.categoryId,
      isInternalInvestmentSweep: t.isInternalInvestmentSweep,
    }));

    // Check latest overall transaction date for user across all time
    const latestTxn = await Transaction.findOne({ userId: userObjId }).sort({ date: -1 }).select('date').lean<TransactionDoc>();
    const latestDate = latestTxn ? new Date(latestTxn.date).getTime() : 0;
    const daysSince = latestDate > 0 ? Math.floor((Date.now() - latestDate) / 86_400_000) : 999;
    const isLedgerStale = daysSince > 21;

    const result = calculateSurplus(txns, categoriesMap, liquidBalanceMinor, lookbackDays);
    result.isLedgerStale = isLedgerStale;
    result.daysSinceLastTransaction = daysSince;
    return result;
  }
}

export interface ReturnSimulationParams {
  initialPrincipal: number;
  monthlyContribution?: number;
  annualYieldPercent: number;
  durationDays: number;
  applyWithholdingTax?: boolean;
}

export interface ReturnSimulationResult {
  initialPrincipal: number;
  monthlyContribution: number;
  annualYieldPercent: number;
  durationDays: number;
  durationMonths: number;
  totalContributed: number;
  grossInterestEarned: number;
  withholdingTaxAmount: number;
  projectedTotalBalance: number;
  projectedInterestEarned: number;
}

/**
 * Deterministic compound interest return simulator.
 * Formulas per SKILL.md:
 * - Months: m = D / 30
 * - Monthly rate: i = (r / 100) / 12
 * - Future Value of Principal: FV_P = P * (1 + i)^m
 * - Future Value of Contributions: FV_PMT = PMT * (((1 + i)^m - 1) / i)
 * - grossTotalBalance = FV_P + FV_PMT
 * - totalContributed = P + (PMT * m)
 * - grossInterestEarned = grossTotalBalance - totalContributed
 * - withholdingTaxAmount = applyWithholdingTax ? (grossInterestEarned * 0.10) : 0
 * - projectedInterestEarned = grossInterestEarned - withholdingTaxAmount
 * - projectedTotalBalance = totalContributed + projectedInterestEarned
 */
export function simulateInvestmentReturns(params: ReturnSimulationParams): ReturnSimulationResult {
  const P = params.initialPrincipal;
  const PMT = params.monthlyContribution ?? 0;
  const r = params.annualYieldPercent;
  const D = params.durationDays;
  const applyWithholdingTax = params.applyWithholdingTax ?? false;

  const m = D / 30;
  const i = (r / 100) / 12;

  const FV_P = P * Math.pow(1 + i, m);
  const FV_PMT = i > 0 ? PMT * ((Math.pow(1 + i, m) - 1) / i) : PMT * m;

  const grossTotalBalance = FV_P + FV_PMT;
  const totalContributed = Number((P + PMT * m).toFixed(2));
  const grossInterestEarned = Number((grossTotalBalance - totalContributed).toFixed(2));
  const withholdingTaxAmount = applyWithholdingTax ? Number((grossInterestEarned * 0.10).toFixed(2)) : 0;
  const projectedInterestEarned = Number((grossInterestEarned - withholdingTaxAmount).toFixed(2));
  const projectedTotalBalance = Number((totalContributed + projectedInterestEarned).toFixed(2));

  return {
    initialPrincipal: P,
    monthlyContribution: PMT,
    annualYieldPercent: r,
    durationDays: D,
    durationMonths: Number(m.toFixed(1)),
    totalContributed,
    grossInterestEarned,
    withholdingTaxAmount,
    projectedTotalBalance,
    projectedInterestEarned,
  };
}

