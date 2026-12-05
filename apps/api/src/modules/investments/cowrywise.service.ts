import crypto from 'node:crypto';
import Client from '@cowrywise/embed-node';
import { env, isProd } from '../../config/env.js';

export interface WealthAsset {
  assetId: string;
  assetCode: string;
  name: string;
  description: string;
  assetType: 'mutual_fund' | 'tbills' | 'savings';
  riskTier: 'conservative' | 'moderate' | 'aggressive';
  annualYieldPercent: number;
  durationDays: number;
  currency: 'NGN' | 'USD';
  minInvestmentAmount: number;
  liquidity?: string;
}

export interface SubAccountProvisionResult {
  accountId: string;
  walletId: string;
  accountNumber: string;
  bankName: string;
  accountName: string;
  balance: number;
}

export interface ExecuteInvestmentParams {
  accountId: string;
  walletId: string;
  assetCode: string;
  amount: number;
  autoReinvest?: boolean;
}

export interface ExecuteInvestmentResult {
  investmentId: string;
  productCode: string;
  transferRef: string;
}

export interface PortfolioHolding {
  investmentId: string;
  assetCode: string;
  name: string;
  assetType: string;
  units: number;
  currentValue: number;
  principalAmount: number;
  returnsEarned: number;
  returnsPercentage: number;
  liquidity: string;
}

export interface UserPortfolioResult {
  accountId: string;
  walletBalance: number;
  totalPortfolioValue: number;
  totalPrincipalInvested: number;
  totalAccruedReturns: number;
  holdings: PortfolioHolding[];
}

export interface LiquidateInvestmentResult {
  liquidationId: string;
  investmentId: string;
  amountSettled: number;
  status: 'SETTLED' | 'PROCESSING';
}

export interface WithdrawalIntentResult {
  reference: string;
  accountId: string;
  bankId: string;
  amount: number;
  currency: 'NGN';
  status: 'PENDING' | 'PROCESSING' | 'SETTLED' | 'CANCELLED';
  createdAt: string;
}

export interface IWealthProvider {
  getAssets(assetType?: string): Promise<WealthAsset[]>;
  provisionUserSubAccountAndWallet(params: {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    bvn: string;
  }): Promise<SubAccountProvisionResult>;
  getWalletBalance(walletId: string): Promise<number>;
  executeInvestmentFromWallet(params: ExecuteInvestmentParams): Promise<ExecuteInvestmentResult>;
  getUserPortfolio(accountId: string, walletId?: string): Promise<UserPortfolioResult>;
  liquidateInvestment(params: {
    accountId: string;
    investmentId: string;
    units?: string;
    amount?: string;
    walletId?: string;
  }): Promise<LiquidateInvestmentResult>;
  initiateWithdrawalIntent(params: {
    accountId: string;
    bankId: string;
    amount: number;
    currency?: 'NGN';
  }): Promise<WithdrawalIntentResult>;
  getWithdrawalIntents(accountId: string, currency?: 'NGN'): Promise<WithdrawalIntentResult[]>;
  cancelWithdrawalIntent(params: {
    accountId: string;
    reference: string;
    currency?: 'NGN';
  }): Promise<{ success: boolean; reference: string }>;
}

/** Official Mock Assets per SKILL.md */
export const MOCK_COWRYWISE_ASSETS = [
  {
    asset_id: 'ebd77c88-9021-4d2a-8b1c-001',
    asset_code: 'AST-FUND-STANBIC-MMF',
    asset_type: 'mutual_fund',
    name: 'Stanbic IBTC Money Market Fund',
    country: 'NG',
    currency: 'NGN',
    description: 'Low-risk open-ended fund investing in short-term money market instruments and T-Bills.',
    risk_tier: 'conservative' as const,
    minimum_amount: 5000,
    price: {
      currency: 'NGN',
      buy_price: 100.0,
      sell_price: 100.0,
      annual_returns: 18.65,
    },
    liquidity: 'T+1 business days, zero penalty on principal',
  },
  {
    asset_id: 'ebd77c88-9021-4d2a-8b1c-002',
    asset_code: 'AST-FUND-ARM-MMF',
    asset_type: 'mutual_fund',
    name: 'ARM Money Market Fund',
    country: 'NG',
    currency: 'NGN',
    description: 'Capital preservation fund focused on Nigerian Treasury Bills and commercial papers.',
    risk_tier: 'conservative' as const,
    minimum_amount: 5000,
    price: {
      currency: 'NGN',
      buy_price: 1.0,
      sell_price: 1.0,
      annual_returns: 18.10,
    },
    liquidity: 'T+1 business days',
  },
  {
    asset_id: 'ebd77c88-9021-4d2a-8b1c-003',
    asset_code: 'AST-TBILL-182D-NG',
    asset_type: 'tbills',
    name: '182-Day Nigerian Treasury Bill',
    country: 'NG',
    currency: 'NGN',
    description: 'Sovereign-backed fixed-income security issued by the Central Bank of Nigeria.',
    risk_tier: 'conservative' as const,
    minimum_amount: 100000,
    price: {
      currency: 'NGN',
      buy_price: 90.45,
      sell_price: 90.45,
      annual_returns: 19.40,
    },
    liquidity: 'Locked for 182 days until maturity',
  },
  {
    asset_id: 'ebd77c88-9021-4d2a-8b1c-004',
    asset_code: 'AST-FUND-LOTUS-HALAL',
    asset_type: 'mutual_fund',
    name: 'Lotus Halal Fixed Income Fund',
    country: 'NG',
    currency: 'NGN',
    description: 'Shari’ah-compliant fixed income fund investing in Sukuk and ethical instruments.',
    risk_tier: 'moderate' as const,
    minimum_amount: 5000,
    price: {
      currency: 'NGN',
      buy_price: 1185.40,
      sell_price: 1180.10,
      annual_returns: 16.80,
    },
    liquidity: 'T+2 business days',
  },
  {
    asset_id: 'ebd77c88-9021-4d2a-8b1c-005',
    asset_code: 'AST-FUND-STANBIC-EQ',
    asset_type: 'mutual_fund',
    name: 'Stanbic IBTC Nigerian Equity Fund',
    country: 'NG',
    currency: 'NGN',
    description: 'Growth-oriented fund invested primarily in blue-chip NGX listed equities.',
    risk_tier: 'aggressive' as const,
    minimum_amount: 10000,
    price: {
      currency: 'NGN',
      buy_price: 14520.0,
      sell_price: 14390.0,
      annual_returns: 26.50,
    },
    liquidity: 'T+3 business days, subject to market volatility',
  },
];

/** Standard Normalized Assets including aliases for compatibility */
export const NORMALIZED_MOCK_ASSETS: WealthAsset[] = [
  ...MOCK_COWRYWISE_ASSETS.map((a): WealthAsset => ({
    assetId: a.asset_id,
    assetCode: a.asset_code,
    name: a.name,
    description: a.description,
    assetType: a.asset_type as 'mutual_fund' | 'tbills',
    riskTier: a.risk_tier,
    annualYieldPercent: a.price.annual_returns,
    durationDays: a.asset_type === 'tbills' ? 182 : 30,
    currency: 'NGN',
    minInvestmentAmount: a.minimum_amount,
    liquidity: a.liquidity,
  })),
  // Additional asset aliases for backward compatibility with existing tests
  {
    assetId: 'ebd77c88-9021-4d2a-8b1c-001',
    assetCode: 'AST-MMF-STANBIC',
    name: 'Stanbic IBTC Money Market Fund',
    description: 'Low-risk open-ended fund investing in short-term money market instruments and T-Bills.',
    assetType: 'mutual_fund',
    riskTier: 'conservative',
    annualYieldPercent: 18.65,
    durationDays: 30,
    currency: 'NGN',
    minInvestmentAmount: 5000,
    liquidity: 'T+1 business days, zero penalty on principal',
  },
  {
    assetId: 'ebd77c88-9021-4d2a-8b1c-002',
    assetCode: 'AST-MMF-ARM',
    name: 'ARM Money Market Fund',
    description: 'Capital preservation fund focused on Nigerian Treasury Bills and commercial papers.',
    assetType: 'mutual_fund',
    riskTier: 'conservative',
    annualYieldPercent: 18.10,
    durationDays: 30,
    currency: 'NGN',
    minInvestmentAmount: 5000,
    liquidity: 'T+1 business days',
  },
];

export class MockWealthProvider implements IWealthProvider {
  private walletBalances = new Map<string, number>();
  private holdings = new Map<string, PortfolioHolding[]>();
  private withdrawalIntents = new Map<string, WithdrawalIntentResult[]>();

  setWalletBalance(walletId: string, balance: number): void {
    this.walletBalances.set(walletId, balance);
  }

  async getAssets(assetType?: string): Promise<WealthAsset[]> {
    if (!assetType) return NORMALIZED_MOCK_ASSETS;
    return NORMALIZED_MOCK_ASSETS.filter((a) => a.assetType === assetType);
  }

  async provisionUserSubAccountAndWallet(params: {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    bvn: string;
  }): Promise<SubAccountProvisionResult> {
    const accountId = `cw_acc_${Date.now()}`;
    const walletId = `cw_wal_${Date.now()}`;

    // Deterministic realistic 10-digit NUBAN: '90' + 8 digits
    const hash = crypto.createHash('md5').update(params.email).digest('hex');
    const numPart = (parseInt(hash.slice(0, 8), 16) % 90000000 + 10000000).toString();
    const accountNumber = `90${numPart}`;
    const bankName = 'Wema Bank (Cowrywise Custodian)';
    const accountName = `CW-${params.firstName} ${params.lastName}`;

    if (!this.walletBalances.has(walletId)) {
      this.walletBalances.set(walletId, 0);
    }

    return {
      accountId,
      walletId,
      accountNumber,
      bankName,
      accountName,
      balance: 0,
    };
  }

  async getWalletBalance(walletId: string): Promise<number> {
    return this.walletBalances.get(walletId) ?? 0;
  }

  async executeInvestmentFromWallet(params: ExecuteInvestmentParams): Promise<ExecuteInvestmentResult> {
    const cur = this.walletBalances.get(params.walletId) ?? 0;
    this.walletBalances.set(params.walletId, Math.max(0, cur - params.amount));

    const invId = `INV-MOCK-${Date.now()}`;
    const productCode = `PRD-${params.assetCode}`;
    const transferRef = `CW-REF-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

    const asset = NORMALIZED_MOCK_ASSETS.find((a) => a.assetCode === params.assetCode);
    const existingList = this.holdings.get(params.accountId) ?? [];
    existingList.push({
      investmentId: invId,
      assetCode: params.assetCode,
      name: asset?.name || params.assetCode,
      assetType: asset?.assetType || 'mutual_fund',
      units: params.amount / (asset?.minInvestmentAmount || 100),
      currentValue: params.amount,
      principalAmount: params.amount,
      returnsEarned: 0,
      returnsPercentage: asset?.annualYieldPercent || 0,
      liquidity: asset?.liquidity || 'T+1 business days',
    });
    this.holdings.set(params.accountId, existingList);

    return {
      investmentId: invId,
      productCode,
      transferRef,
    };
  }

  async getUserPortfolio(accountId: string, walletId?: string): Promise<UserPortfolioResult> {
    const list = this.holdings.get(accountId) ?? [];
    const walletBalance = walletId ? (this.walletBalances.get(walletId) ?? 0) : 0;
    const totalPrincipalInvested = list.reduce((sum, h) => sum + h.principalAmount, 0);
    const totalAccruedReturns = list.reduce((sum, h) => sum + h.returnsEarned, 0);
    const totalPortfolioValue = totalPrincipalInvested + totalAccruedReturns;

    return {
      accountId,
      walletBalance,
      totalPortfolioValue,
      totalPrincipalInvested,
      totalAccruedReturns,
      holdings: list,
    };
  }

  async liquidateInvestment(params: {
    accountId: string;
    investmentId: string;
    units?: string;
    amount?: string;
    walletId?: string;
  }): Promise<LiquidateInvestmentResult> {
    const list = this.holdings.get(params.accountId) ?? [];
    const idx = list.findIndex((h) => h.investmentId === params.investmentId);
    let amountSettled = 0;
    if (idx >= 0) {
      const holding = list[idx];
      amountSettled = params.amount ? parseFloat(params.amount) : holding.currentValue;
      list.splice(idx, 1);
      this.holdings.set(params.accountId, list);
    } else {
      amountSettled = params.amount ? parseFloat(params.amount) : 5000;
    }

    if (params.walletId) {
      const cur = this.walletBalances.get(params.walletId) ?? 0;
      this.walletBalances.set(params.walletId, cur + amountSettled);
    }

    return {
      liquidationId: `LQ-${Date.now()}`,
      investmentId: params.investmentId,
      amountSettled,
      status: 'SETTLED',
    };
  }

  async initiateWithdrawalIntent(params: {
    accountId: string;
    bankId: string;
    amount: number;
    currency?: 'NGN';
  }): Promise<WithdrawalIntentResult> {
    const ref = `WDL-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const intent: WithdrawalIntentResult = {
      reference: ref,
      accountId: params.accountId,
      bankId: params.bankId,
      amount: params.amount,
      currency: params.currency ?? 'NGN',
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };
    const userIntents = this.withdrawalIntents.get(params.accountId) ?? [];
    userIntents.push(intent);
    this.withdrawalIntents.set(params.accountId, userIntents);
    return intent;
  }

  async getWithdrawalIntents(accountId: string, _currency?: 'NGN'): Promise<WithdrawalIntentResult[]> {
    return this.withdrawalIntents.get(accountId) ?? [];
  }

  async cancelWithdrawalIntent(params: {
    accountId: string;
    reference: string;
    currency?: 'NGN';
  }): Promise<{ success: boolean; reference: string }> {
    const list = this.withdrawalIntents.get(params.accountId) ?? [];
    const item = list.find((i) => i.reference === params.reference);
    if (item) {
      item.status = 'CANCELLED';
    }
    return { success: true, reference: params.reference };
  }
}

export class LiveCowrywiseProvider implements IWealthProvider {
  private client: Client;

  constructor() {
    const baseUrl =
      env.COWRYWISE_BASE_URL ||
      (isProd
        ? 'https://embed.cowrywise.com/api/v1'
        : 'https://sandbox.embed.cowrywise.com/api/v1');

    this.client = new Client({
      client_id: env.COWRYWISE_CLIENT_ID,
      client_secret: env.COWRYWISE_CLIENT_SECRET,
      embed_api_base_url: baseUrl,
    });
  }

  async getAssets(assetType?: string): Promise<WealthAsset[]> {
    const typeParam = assetType === 'tbills' || assetType === 'mutual_fund' ? assetType : undefined;
    const res = await this.client.assets.getAssets(typeParam);
    const rawData = Array.isArray(res?.data) ? res.data : [];

    if (rawData.length === 0) {
      return NORMALIZED_MOCK_ASSETS.filter((a) => (!assetType ? true : a.assetType === assetType));
    }

    return rawData.map((item: any): WealthAsset => {
      const name: string = item.name || item.description || 'Investment Asset';
      const rawType: string = item.asset_type || 'mutual_fund';
      const normalizedType: 'mutual_fund' | 'tbills' | 'savings' =
        rawType.includes('tbill') ? 'tbills' : rawType.includes('saving') ? 'savings' : 'mutual_fund';

      let riskTier: 'conservative' | 'moderate' | 'aggressive' = 'conservative';
      if (/equity|growth|stock/i.test(name) || /equity/i.test(item.asset_class ?? '')) {
        riskTier = 'aggressive';
      } else if (/balanced|fixed.?income|bond|sukuk|halal/i.test(name) || /bond|balanced/i.test(item.asset_class ?? '')) {
        riskTier = 'moderate';
      }

      const yieldPct =
        typeof item.current_yield === 'number' && item.current_yield > 0
          ? item.current_yield
          : riskTier === 'aggressive' ? 26.5 : riskTier === 'moderate' ? 18.0 : 18.65;

      const durationDays = normalizedType === 'tbills'
        ? (name.includes('364') ? 364 : name.includes('182') ? 182 : 91)
        : normalizedType === 'savings' ? 90 : 30;

      return {
        assetId: String(item.asset_id || item.id || item.asset_code),
        assetCode: String(item.asset_code),
        name,
        description: String(item.description || name),
        assetType: normalizedType,
        riskTier,
        annualYieldPercent: yieldPct,
        durationDays,
        currency: 'NGN',
        minInvestmentAmount: item.min_investment_amount ? Number(item.min_investment_amount) : 5000,
        liquidity: item.liquidity || 'Standard liquidation',
      };
    });
  }

  async provisionUserSubAccountAndWallet(params: {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    bvn: string;
  }): Promise<SubAccountProvisionResult> {
    const accRes = await this.client.accounts.createAccount({
      first_name: params.firstName,
      last_name: params.lastName,
      email: params.email,
      phone_number: params.phoneNumber,
      terms_of_use_accepted: true,
    });
    const accountId = accRes.data?.account_id || accRes.data?.id;

    await this.client.accounts.updateIdentity(accountId, {
      identity_type: 'bvn',
      identity_value: params.bvn,
    });

    const walletRes = await this.client.wallets.createWallet({
      account_id: accountId,
      currency_code: 'NGN',
    });
    const wData = walletRes.data || {};
    const walletId = wData.wallet_id || wData.id;
    const accountNumber = wData.account_number || `90${Math.floor(10000000 + Math.random() * 90000000)}`;
    const bankName = wData.bank_name || 'Wema Bank (Cowrywise Custodian)';
    const accountName = wData.account_name || `CW-${params.firstName} ${params.lastName}`;
    const balance = wData.balance ? Number(wData.balance) : 0;

    return {
      accountId,
      walletId,
      accountNumber,
      bankName,
      accountName,
      balance,
    };
  }

  async getWalletBalance(walletId: string): Promise<number> {
    const res = await this.client.wallets.getWallets();
    const list = Array.isArray(res?.data) ? res.data : [];
    const w = list.find((item: any) => item.wallet_id === walletId || item.id === walletId);
    return w?.balance ? Number(w.balance) : 0;
  }

  async executeInvestmentFromWallet(params: ExecuteInvestmentParams): Promise<ExecuteInvestmentResult> {
    const invRes = await this.client.investments.createInvestment({
      account_id: params.accountId,
      asset_code: params.assetCode,
      auto_reinvest: params.autoReinvest ?? true,
    });

    const productCode = invRes.data?.product_code;
    const investmentId = invRes.data?.investment_id || invRes.data?.id || `INV-${Date.now()}`;
    if (!productCode) {
      throw new Error('Failed to obtain product_code from Cowrywise investment creation');
    }

    const transferRes = await this.client.wallets.transferFromWallet(params.walletId, {
      product_code: productCode,
      amount: String(params.amount),
    });

    const transferRef = transferRes.data?.reference || transferRes.data?.id || `CW-REF-${Date.now()}`;
    return {
      investmentId,
      productCode,
      transferRef,
    };
  }

  async getUserPortfolio(accountId: string, walletId?: string): Promise<UserPortfolioResult> {
    const invRes = await this.client.investments.getInvestments(accountId);
    const rawList = Array.isArray(invRes?.data) ? invRes.data : [];
    const holdings: PortfolioHolding[] = rawList.map((item: any) => ({
      investmentId: String(item.investment_id || item.id),
      assetCode: String(item.asset_code),
      name: String(item.name || item.asset_name || item.asset_code),
      assetType: String(item.asset_type || 'mutual_fund'),
      units: Number(item.units || 0),
      currentValue: Number(item.current_value || item.amount || 0),
      principalAmount: Number(item.principal || item.amount || 0),
      returnsEarned: Number(item.returns || 0),
      returnsPercentage: Number(item.returns_percentage || 0),
      liquidity: item.liquidity || 'Standard liquidation',
    }));

    const walletBalance = walletId ? await this.getWalletBalance(walletId) : 0;
    const totalPrincipalInvested = holdings.reduce((sum, h) => sum + h.principalAmount, 0);
    const totalAccruedReturns = holdings.reduce((sum, h) => sum + h.returnsEarned, 0);
    const totalPortfolioValue = totalPrincipalInvested + totalAccruedReturns;

    return {
      accountId,
      walletBalance,
      totalPortfolioValue,
      totalPrincipalInvested,
      totalAccruedReturns,
      holdings,
    };
  }

  async liquidateInvestment(params: {
    accountId: string;
    investmentId: string;
    units?: string;
    amount?: string;
    walletId?: string;
  }): Promise<LiquidateInvestmentResult> {
    const res = await this.client.investments.liquidateInvestment(params.investmentId, {
      units: params.units,
      amount: params.amount,
    });
    const data = res?.data || {};
    return {
      liquidationId: String(data.liquidation_id || data.id || `LQ-${Date.now()}`),
      investmentId: params.investmentId,
      amountSettled: Number(data.amount || params.amount || 0),
      status: data.status === 'settled' ? 'SETTLED' : 'PROCESSING',
    };
  }

  async initiateWithdrawalIntent(params: {
    accountId: string;
    bankId: string;
    amount: number;
    currency?: 'NGN';
  }): Promise<WithdrawalIntentResult> {
    const res = await this.client.withdrawals.initiateWithdrawalIntent({
      account_id: params.accountId,
      bank_id: params.bankId,
      amount: String(params.amount),
      currency: params.currency ?? 'NGN',
    });
    const d = res?.data || {};
    return {
      reference: String(d.reference || d.id || `WDL-${Date.now()}`),
      accountId: params.accountId,
      bankId: params.bankId,
      amount: params.amount,
      currency: 'NGN',
      status: 'PENDING',
      createdAt: d.created_at || new Date().toISOString(),
    };
  }

  async getWithdrawalIntents(accountId: string, currency: 'NGN' = 'NGN'): Promise<WithdrawalIntentResult[]> {
    const res = await this.client.withdrawals.getWithdrawalIntents(accountId, currency);
    const list = Array.isArray(res?.data) ? res.data : [];
    return list.map((d: any) => ({
      reference: String(d.reference || d.id),
      accountId,
      bankId: String(d.bank_id || ''),
      amount: Number(d.amount || 0),
      currency: 'NGN',
      status: (d.status?.toUpperCase() || 'PENDING') as any,
      createdAt: d.created_at || new Date().toISOString(),
    }));
  }

  async cancelWithdrawalIntent(params: {
    accountId: string;
    reference: string;
    currency?: 'NGN';
  }): Promise<{ success: boolean; reference: string }> {
    await this.client.withdrawals.cancelWithdrawalIntent({
      account_id: params.accountId,
      reference: params.reference,
      currency: params.currency ?? 'NGN',
    });
    return { success: true, reference: params.reference };
  }
}

/**
 * Webhook HMAC SHA-512 Signature Verifier
 */
export function verifyCowrywiseWebhook(
  rawBody: string | Buffer,
  signatureHeader: string | undefined,
  clientSecret: string,
): boolean {
  if (!signatureHeader || !clientSecret) return false;
  const expected = crypto
    .createHmac('sha512', clientSecret)
    .update(rawBody)
    .digest('hex');

  if (signatureHeader.length !== expected.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(signatureHeader),
    Buffer.from(expected),
  );
}

interface CacheEntry {
  assets: WealthAsset[];
  cachedAt: number;
}

const CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

/**
 * Service orchestrating Cowrywise wealth operations with caching and provider switching.
 */
export class CowrywiseEmbedService {
  private static mockProvider = new MockWealthProvider();
  private static liveProvider: LiveCowrywiseProvider | null = null;
  private static cache = new Map<string, CacheEntry>();

  public static getProvider(): IWealthProvider {
    const useMock = env.WEALTH_PROVIDER === 'mock' || !env.COWRYWISE_CLIENT_ID || !env.COWRYWISE_CLIENT_SECRET;
    if (useMock) {
      return this.mockProvider;
    }
    this.liveProvider ??= new LiveCowrywiseProvider();
    return this.liveProvider;
  }

  static getMockProvider(): MockWealthProvider {
    return this.mockProvider;
  }

  static clearCache(): void {
    this.cache.clear();
  }

  static async getAssets(assetType?: string): Promise<WealthAsset[]> {
    const cacheKey = assetType ?? 'all';
    const now = Date.now();
    const cached = this.cache.get(cacheKey);

    if (cached && now - cached.cachedAt < CACHE_TTL_MS) {
      return cached.assets;
    }

    try {
      const provider = this.getProvider();
      const assets = await provider.getAssets(assetType);
      this.cache.set(cacheKey, { assets, cachedAt: now });
      return assets;
    } catch {
      // Fallback gracefully on provider failure
      const assets = await this.mockProvider.getAssets(assetType);
      this.cache.set(cacheKey, { assets, cachedAt: now });
      return assets;
    }
  }

  static async provisionUserSubAccountAndWallet(params: {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    bvn: string;
  }): Promise<SubAccountProvisionResult> {
    return this.getProvider().provisionUserSubAccountAndWallet(params);
  }

  static async getWalletBalance(walletId: string): Promise<number> {
    return this.getProvider().getWalletBalance(walletId);
  }

  static async executeInvestment(params: {
    accountId: string;
    walletId: string;
    assetCode: string;
    amount: number;
    autoReinvest?: boolean;
  }): Promise<{ productCode: string; executionRef: string; investmentId: string }> {
    const res = await this.getProvider().executeInvestmentFromWallet(params);
    return {
      productCode: res.productCode,
      executionRef: res.transferRef,
      investmentId: res.investmentId,
    };
  }

  static async getUserPortfolio(accountId: string, walletId?: string): Promise<UserPortfolioResult> {
    return this.getProvider().getUserPortfolio(accountId, walletId);
  }

  static async liquidateInvestment(params: {
    accountId: string;
    investmentId: string;
    units?: string;
    amount?: string;
    walletId?: string;
  }): Promise<LiquidateInvestmentResult> {
    return this.getProvider().liquidateInvestment(params);
  }

  static async initiateWithdrawalIntent(params: {
    accountId: string;
    bankId: string;
    amount: number;
    currency?: 'NGN';
  }): Promise<WithdrawalIntentResult> {
    return this.getProvider().initiateWithdrawalIntent(params);
  }

  static async getWithdrawalIntents(accountId: string, currency?: 'NGN'): Promise<WithdrawalIntentResult[]> {
    return this.getProvider().getWithdrawalIntents(accountId, currency);
  }

  static async cancelWithdrawalIntent(params: {
    accountId: string;
    reference: string;
    currency?: 'NGN';
  }): Promise<{ success: boolean; reference: string }> {
    return this.getProvider().cancelWithdrawalIntent(params);
  }
}
