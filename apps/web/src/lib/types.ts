export type Direction = 'INFLOW' | 'OUTFLOW';
export type CategoryKind = 'INCOME' | 'EXPENSE' | 'SAVINGS' | 'TRANSFER' | 'LOAN';
export type Bucket = 'NEEDS' | 'WANTS' | 'SAVINGS' | 'NONE';
export type AccountType = 'CURRENT' | 'SAVINGS' | 'DOMICILIARY' | 'WALLET' | 'CREDIT_CARD' | 'CASH' | 'INVESTMENT';

export interface User {
  id: string;
  email: string;
  name: string;
  baseCurrency: string;
  createdAt: string;
}

export interface Account {
  id: string;
  name: string;
  institution: string;
  accountNumberLast4: string | null;
  type: AccountType;
  currency: string;
  openingBalance: number;
  balance: number;
  color: string;
  archived: boolean;
  transactionCount?: number;
  lastTransactionDate?: string | null;
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  bucket: Bucket;
  color: string;
  icon: string;
  archived: boolean;
  transactionCount?: number;
}

export interface Transaction {
  id: string;
  accountId: string;
  categoryId: string | null;
  direction: Direction;
  amount: number;
  date: string;
  narration: string;
  counterparty: string | null;
  reference: string | null;
  notes: string | null;
  balanceAfter: number | null;
  transferGroupId: string | null;
  importBatchId: string | null;
  autoCategorized: boolean;
  category: { id: string; name: string; color: string; icon: string; kind: CategoryKind } | null;
  isInternalInvestmentSweep?: boolean;
  linkedProposalId?: string | null;
}

export interface TransactionPage {
  transactions: Transaction[];
  nextCursor: string | null;
  totals: { inflow: number; outflow: number; count: number } | null;
  pagination?: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface Rule {
  id: string;
  categoryId: string;
  pattern: string;
  matchType: 'CONTAINS' | 'REGEX';
  direction: Direction | null;
  priority: number;
  category: { id: string; name: string; color: string } | null;
}

export type Severity = 'critical' | 'warning' | 'info' | 'good';

export interface Recommendation {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  impactMonthly?: number;
  action?: { label: string; href: string };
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

export interface BudgetRow {
  categoryId: string;
  name: string;
  color: string;
  limit: number;
  spent: number;
  remaining: number;
  pct: number;
  projected: number;
  status: 'ok' | 'warning' | 'at_risk' | 'over';
}

export interface Insights {
  period: 'month' | 'all';
  /** First and last month analysed, and how many months that spans. */
  range: { from: string; to: string; months: number };
  month: string;
  currency: string;
  isCurrentMonth: boolean;
  hasAccounts: boolean;
  totals: MonthTotals;
  previous: MonthTotals;
  average3: MonthTotals;
  /** Month mode: 3-month baseline. Overall: your average month across all history. */
  averageMonth: MonthTotals;
  liquidBalance: number;
  runwayMonths: number | null;
  health: { score: number; label: string; parts: Record<string, number> };
  trend: { month: string; income: number; expenses: number; savings: number; net: number }[];
  pace: { day: number; thisMonth: number | null; lastMonth: number | null }[];
  categories: { categoryId: string | null; name: string; color: string; bucket: Bucket; amount: number; share: number; previous: number; average3: number; monthlyAverage: number; changeVsAverage: number | null }[];
  buckets: { income: number } & Record<'needs' | 'wants' | 'savings', { amount: number; share: number | null; target: number }>;
  budgets: BudgetRow[];
  recurring: { name: string; cadence: string; averageAmount: number; lastAmount: number; monthlyCost: number; occurrences: number; lastDate: string; nextExpected: string; category: string | null; bucket: Bucket; priceIncrease: boolean }[];
  anomalies: { id: string; date: string; narration: string; counterparty: string | null; amount: number; typical: number; multiple: number; category: string | null }[];
  topCounterparties: { name: string; total: number; count: number; category: string | null }[];
  fees: { monthly: number; annualised: number; total: number; breakdown: { type: string; total: number; count: number }[] };
  loans: {
    borrowed: number;
    lent: number;
    repaidToMe: number;
    owedToYou: number;
    categories: { categoryId: string; name: string; color: string; inflow: number; outflow: number; inflowWindow: number; outflowWindow: number }[];
  };
  microSpend: { total: number; count: number; threshold: number };
  recommendations: Recommendation[];
}

export type AssistantEvent =
  | { type: 'start'; conversationId: string; title: string }
  | { type: 'text'; delta: string }
  | { type: 'tool'; id: string; name: string; title: string; status: 'running' | 'done' | 'error' }
  | { type: 'done'; conversationId: string }
  | { type: 'error'; message: string };

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  tools: string[];
}

export interface ApiTokenInfo {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export type KycStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'FAILED';
export type RiskProfile = 'conservative' | 'moderate' | 'aggressive';
export type ProposalStatus =
  | 'PENDING'
  | 'APPROVED_AWAITING_FUNDS'
  | 'PARTIALLY_FUNDED'
  | 'EXECUTING'
  | 'EXECUTED'
  | 'REJECTED'
  | 'FAILED'
  | 'EXPIRED';

export interface InvestmentProfile {
  id: string;
  userId: string;
  cowrywiseAccountId?: string | null;
  cowrywiseWalletIdNgn?: string | null;
  virtualNubanAccountNumber?: string | null;
  virtualNubanBankName?: string | null;
  virtualNubanAccountName?: string | null;
  cachedWalletBalanceNgn: number;
  kycStatus: KycStatus;
  bvnLast4?: string | null;
  riskProfile: RiskProfile;
  horizonMonths: number;
  hasEmergencyFund: boolean;
}

export interface SurplusCalculation {
  monthlyInflow: number;
  avgFixedBurn: number;
  avgDiscretionaryBurn: number;
  totalBurn: number;
  rawSurplus: number;
  workingCapitalBuffer: number;
  safeMonthlySurplus: number;
  liquidBalance: number;
  emergencyFundTarget: number;
  hasEmergencyFund: boolean;
  daysSinceLastTransaction: number;
  isLedgerStale: boolean;
  eligibleAssetClasses: ('mutual_fund' | 'tbills')[];
  recommendationNote: string;
}

export interface InvestmentProposal {
  id: string;
  assetCode: string;
  assetName: string;
  assetType: 'mutual_fund' | 'tbills';
  proposedAmount: number;
  currency: string;
  autoReinvest: boolean;
  projectedYieldPct: number;
  projectedReturnAmount: number;
  durationDays: number;
  fundingSourceCategory: string;
  rationaleSummary: string;
  status: ProposalStatus;
  cowrywiseInvestmentId?: string | null;
  cowrywiseProductCode?: string | null;
  executionRef?: string | null;
  executedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FundingInstructions {
  bankName: string;
  accountNumber: string;
  accountName: string;
  requiredAmount: number;
  currentWalletBalance: number;
  shortfallAmount: number;
  currency: string;
  note: string;
}

export interface ApproveProposalResult {
  status: ProposalStatus;
  uiAction?: 'DISPLAY_VIRTUAL_NUBAN_CARD' | 'OPEN_KYC_MODAL';
  proposalId: string;
  fundingInstructions?: FundingInstructions;
  investment?: {
    id: string;
    assetCode: string;
    productCode: string;
    amount: number;
    units: number;
    currentValue: number;
    status: string;
    executedAt: string;
  };
  reconciledTxId?: string;
  message?: string;
}

export interface PortfolioHolding {
  id: string;
  assetCode: string;
  assetName: string;
  units: number;
  currentValue: number;
  investedAmount: number;
  returns: number;
  returnsPercentage: number;
  status: string;
  createdAt?: string;
}

export interface PortfolioSummary {
  hasActivePortfolio: boolean;
  message?: string;
  walletBalance: number;
  totalPortfolioValue: number;
  totalPrincipalInvested: number;
  totalAccruedReturns: number;
  holdings: PortfolioHolding[];
}

export interface WithdrawalIntent {
  reference: string;
  bankId: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
  createdAt: string;
}

