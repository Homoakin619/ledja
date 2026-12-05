import type { FastifyInstance } from 'fastify';
import mongoose, { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { connectDb } from '../src/lib/db.js';
import {
  InvestmentProfile,
  InvestmentProposal,
  Transaction,
  User,
  WithdrawalIntent,
} from '../src/models/index.js';
import { runTool, ToolInputError } from '../src/modules/agent/tools.js';
import { CowrywiseEmbedService } from '../src/modules/investments/cowrywise.service.js';
import {
  calculateSurplus,
  simulateInvestmentReturns,
  SurplusCalculatorService,
  type CategoryItem,
  type TxnItem,
} from '../src/modules/investments/surplus.service.js';

let app: FastifyInstance;
const json = (res: { body: string }) => JSON.parse(res.body);

beforeAll(async () => {
  await connectDb(process.env.MONGODB_URI!);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  app = await buildApp();
});

afterAll(async () => {
  await app?.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('Phase 3: Deterministic Financial Math & Formulas', () => {
  const categoriesMap = new Map<string, CategoryItem>([
    ['cat_salary', { id: 'cat_salary', name: 'Salary', kind: 'INCOME', bucket: 'NONE' }],
    ['cat_rent', { id: 'cat_rent', name: 'Rent & Housing', kind: 'EXPENSE', bucket: 'NEEDS' }],
    ['cat_groceries', { id: 'cat_groceries', name: 'Food & Groceries', kind: 'EXPENSE', bucket: 'NEEDS' }],
    ['cat_subscriptions', { id: 'cat_subscriptions', name: 'Subscriptions', kind: 'EXPENSE', bucket: 'WANTS' }],
    ['cat_dining', { id: 'cat_dining', name: 'Eating Out', kind: 'EXPENSE', bucket: 'WANTS' }],
    ['cat_shopping', { id: 'cat_shopping', name: 'Shopping', kind: 'EXPENSE', bucket: 'WANTS' }],
  ]);

  const refDate = new Date('2026-10-01T00:00:00Z');

  it('calculates surplus correctly with steady cash flows (stdDev = 0)', () => {
    // 3 months lookback (days 0-30, 31-60, 61-90)
    // Monthly Inflow: 500,000 NGN (50,000,000 kobo) each month -> total 1,500,000
    // Monthly Fixed: Rent (100,000 NGN) + Groceries (50,000 NGN) = 150,000 NGN each month -> total 450,000
    // Monthly Discretionary: Dining (50,000 NGN) each month -> steady 50,000 NGN -> total 150,000
    const txns: TxnItem[] = [];

    // Month 1 (10 days ago)
    txns.push({ amountMinor: 50_000_000, direction: 'INFLOW', date: new Date('2026-09-20'), categoryId: 'cat_salary' });
    txns.push({ amountMinor: 10_000_000, direction: 'OUTFLOW', date: new Date('2026-09-21'), categoryId: 'cat_rent' });
    txns.push({ amountMinor: 5_000_000, direction: 'OUTFLOW', date: new Date('2026-09-22'), categoryId: 'cat_groceries' });
    txns.push({ amountMinor: 5_000_000, direction: 'OUTFLOW', date: new Date('2026-09-23'), categoryId: 'cat_dining' });

    // Month 2 (40 days ago)
    txns.push({ amountMinor: 50_000_000, direction: 'INFLOW', date: new Date('2026-08-20'), categoryId: 'cat_salary' });
    txns.push({ amountMinor: 10_000_000, direction: 'OUTFLOW', date: new Date('2026-08-21'), categoryId: 'cat_rent' });
    txns.push({ amountMinor: 5_000_000, direction: 'OUTFLOW', date: new Date('2026-08-22'), categoryId: 'cat_groceries' });
    txns.push({ amountMinor: 5_000_000, direction: 'OUTFLOW', date: new Date('2026-08-23'), categoryId: 'cat_dining' });

    // Month 3 (70 days ago)
    txns.push({ amountMinor: 50_000_000, direction: 'INFLOW', date: new Date('2026-07-20'), categoryId: 'cat_salary' });
    txns.push({ amountMinor: 10_000_000, direction: 'OUTFLOW', date: new Date('2026-07-21'), categoryId: 'cat_rent' });
    txns.push({ amountMinor: 5_000_000, direction: 'OUTFLOW', date: new Date('2026-07-22'), categoryId: 'cat_groceries' });
    txns.push({ amountMinor: 5_000_000, direction: 'OUTFLOW', date: new Date('2026-07-23'), categoryId: 'cat_dining' });

    // Liquid balance = 500,000 NGN (50,000,000 kobo). 3x fixed = 3 * 150,000 = 450,000. So hasEmergencyFund = true.
    const res = calculateSurplus(txns, categoriesMap, 50_000_000, 90, refDate);

    expect(res.avgMonthlyInflow).toBe(500_000);
    expect(res.avgFixedBurn).toBe(150_000);
    expect(res.avgDiscretionaryBurn).toBe(50_000);
    expect(res.discretionaryStdDev).toBe(0);

    // safetyBuffer = (0.15 * 150000) + (0.5 * 0) = 22,500
    expect(res.safetyBuffer).toBe(22_500);

    // safeMonthlySurplus = 500,000 - (150,000 + 50,000 + 22,500) = 277,500
    expect(res.safeMonthlySurplus).toBe(277_500);
    expect(res.hasEmergencyFund).toBe(true);
    expect(res.topDiscretionaryCategories).toHaveLength(1);
    expect(res.topDiscretionaryCategories[0]).toEqual({ category: 'Eating Out', monthlyAverage: 50_000 });
  });

  it('calculates surplus with volatile discretionary burn and triggers safety buffer increase', () => {
    const txns: TxnItem[] = [];

    // Monthly Inflow: 500,000 NGN each month
    // Monthly Fixed: 100,000 NGN each month
    // Volatile Discretionary:
    // Month 1: 20,000 NGN (2,000,000 kobo)
    // Month 2: 50,000 NGN (5,000,000 kobo)
    // Month 3: 80,000 NGN (8,000,000 kobo)
    // Mean = 50,000. Variance = ((20k-50k)^2 + 0 + (80k-50k)^2)/3 = (900m + 900m)/3 = 600m.
    // stdDev = sqrt(600,000,000) ≈ 24,494.90

    for (const [daysAgo, inflow, fixed, disc] of [
      [10, 50_000_000, 10_000_000, 2_000_000],
      [40, 50_000_000, 10_000_000, 5_000_000],
      [70, 50_000_000, 10_000_000, 8_000_000],
    ]) {
      const d = new Date(refDate.getTime() - daysAgo * 86_400_000);
      txns.push({ amountMinor: inflow, direction: 'INFLOW', date: d, categoryId: 'cat_salary' });
      txns.push({ amountMinor: fixed, direction: 'OUTFLOW', date: d, categoryId: 'cat_rent' });
      txns.push({ amountMinor: disc, direction: 'OUTFLOW', date: d, categoryId: 'cat_dining' });
    }

    // Liquid balance = 200,000 NGN (20,000,000 kobo). 3x fixed = 3 * 100,000 = 300,000. So hasEmergencyFund = false!
    const res = calculateSurplus(txns, categoriesMap, 20_000_000, 90, refDate);

    expect(res.avgMonthlyInflow).toBe(500_000);
    expect(res.avgFixedBurn).toBe(100_000);
    expect(res.avgDiscretionaryBurn).toBe(50_000);
    expect(res.discretionaryStdDev).toBeCloseTo(24494.9, 1);

    // safetyBuffer = (0.15 * 100,000) + (0.5 * 24494.90) = 15,000 + 12247.45 = 27,247.45
    expect(res.safetyBuffer).toBeCloseTo(27247.45, 1);

    // safeMonthlySurplus = 500,000 - (100,000 + 50,000 + 27,247.45) = 322,752.55
    expect(res.safeMonthlySurplus).toBeCloseTo(322752.55, 1);
    expect(res.hasEmergencyFund).toBe(false);
  });

  it('accurately simulates compound interest using exact formula', () => {
    // Principal = 100,000 NGN, Monthly Contribution = 10,000 NGN, Yield = 16.5%, Tenor = 90 days (3 months)
    const sim = simulateInvestmentReturns({
      initialPrincipal: 100_000,
      monthlyContribution: 10_000,
      annualYieldPercent: 16.5,
      durationDays: 90,
    });

    expect(sim.initialPrincipal).toBe(100_000);
    expect(sim.monthlyContribution).toBe(10_000);
    expect(sim.durationMonths).toBe(3);
    expect(sim.totalContributed).toBe(130_000); // 100,000 + (10,000 * 3)

    // m = 3, i = 0.165 / 12 = 0.01375
    // FV_P = 100000 * (1 + 0.01375)^3 ≈ 104183.18
    // FV_PMT = 10000 * (((1 + 0.01375)^3 - 1) / 0.01375) ≈ 30415.77
    expect(sim.projectedTotalBalance).toBe(134596.37);
    expect(sim.projectedInterestEarned).toBe(4596.37);
  });

  it('accurately simulates compound interest with 10% withholding tax', () => {
    const sim = simulateInvestmentReturns({
      initialPrincipal: 100_000,
      monthlyContribution: 10_000,
      annualYieldPercent: 16.5,
      durationDays: 90,
      applyWithholdingTax: true,
    });

    expect(sim.totalContributed).toBe(130_000);
    expect(sim.grossInterestEarned).toBe(4596.37);
    expect(sim.withholdingTaxAmount).toBe(459.64);
    expect(sim.projectedInterestEarned).toBe(4136.73);
    expect(sim.projectedTotalBalance).toBe(134136.73);
  });
});

describe('Phase 4: AI Agent Tools & SEC Suitability Guardrails', () => {
  let userId: string;

  beforeAll(async () => {
    const reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'investor@example.com', password: 'StrongPassword123!', name: 'Tunde Ade' },
    });
    const regBody = json(reg);
    userId = regBody.user.id;
    const auth = { authorization: `Bearer ${regBody.accessToken}` };

    // Create an account with 100,000 NGN opening balance
    const acc = json(
      await app.inject({
        method: 'POST',
        url: '/api/accounts',
        headers: auth,
        payload: { name: 'Current Account', institution: 'GTBank', openingBalance: 100_000 },
      }),
    );

    // Add transactions for 3 months:
    // Inflow: 400,000 NGN / month (avgMonthlyInflow = 400,000)
    // Fixed: Rent 90,000 NGN / month (avgFixedBurn = 90,000, 3x = 270,000)
    // Discretionary: Dining 60,000 NGN / month (avgDiscretionaryBurn = 60,000)
    // Surplus = 400,000 - (90,000 + 60,000 + 13,500) = 236,500 NGN (POSITIVE!)
    const now = Date.now();
    for (let month = 1; month <= 3; month++) {
      const d = new Date(now - (3 - month) * 25 * 86_400_000);
      const date = d.toISOString().slice(0, 10);
      await app.inject({
        method: 'POST',
        url: '/api/transactions',
        headers: auth,
        payload: { accountId: acc.id, direction: 'INFLOW', amount: 400_000, date, narration: 'Monthly Salary' },
      });
      await app.inject({
        method: 'POST',
        url: '/api/transactions',
        headers: auth,
        payload: { accountId: acc.id, direction: 'OUTFLOW', amount: 90_000, date, narration: 'Rent & Housing payment' },
      });
      await app.inject({
        method: 'POST',
        url: '/api/transactions',
        headers: auth,
        payload: { accountId: acc.id, direction: 'OUTFLOW', amount: 60_000, date, narration: 'KFC and restaurants' },
      });
    }

    // Capital transfer out of 800,000 NGN (excluded from surplus burn, but brings liquid balance down to 50,000 NGN < 270,000 NGN)
    await Transaction.create({
      userId: new Types.ObjectId(userId),
      accountId: new Types.ObjectId(acc.id),
      direction: 'OUTFLOW',
      amountMinor: 80_000_000, // 800,000 NGN
      date: new Date('2026-09-01'),
      narration: 'Transfer to off-platform property escrow',
      transferGroupId: 'trf-escrow-1',
    });
  });

  it('runs get_ledger_investable_surplus tool successfully', async () => {
    const res = await runTool({ userId }, 'get_ledger_investable_surplus', { lookbackDays: 90 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const data = res.data as any;
    expect(data.avgMonthlyInflow).toBeGreaterThan(0);
    expect(data.avgFixedBurn).toBeGreaterThan(0);
    expect(data.safeMonthlySurplus).toBeGreaterThan(0);
    expect(typeof data.hasEmergencyFund).toBe('boolean');
  });

  it('enforces SEC Suitability Gate in query_cowrywise_catalog when emergency fund is underfunded', async () => {
    // User liquid balance = 200,000 NGN. Fixed monthly burn = ~100,000 NGN.
    // 3x fixed = 300,000 NGN. Since 200k < 300k, hasEmergencyFund is FALSE!
    const surplusRes = await SurplusCalculatorService.calculateForUser(userId);
    expect(surplusRes.hasEmergencyFund).toBe(false);

    // Attempt to query aggressive assets: MUST be blocked
    const aggressiveAttempt = await runTool({ userId }, 'query_cowrywise_catalog', { riskTier: 'aggressive' });
    expect(aggressiveAttempt.ok).toBe(false);
    if (!aggressiveAttempt.ok) {
      expect(aggressiveAttempt.error).toContain('SEC Suitability & Liquidity Gate');
      expect(aggressiveAttempt.error).toContain('emergency fund');
    }

    // Querying without riskTier or with conservative MUST succeed and return only conservative assets
    const conservativeAttempt = await runTool({ userId }, 'query_cowrywise_catalog', {});
    expect(conservativeAttempt.ok).toBe(true);
    if (conservativeAttempt.ok) {
      const data = conservativeAttempt.data as any;
      expect(data.effectiveMaxRiskTier).toBe('conservative');
      expect(data.assets.length).toBeGreaterThan(0);
      for (const asset of data.assets) {
        expect(asset.riskTier).toBe('conservative');
      }
    }
  });

  it('enforces Working Capital Circuit Breaker when proposedAmount > safeMonthlySurplus', async () => {
    const surplusRes = await SurplusCalculatorService.calculateForUser(userId);
    const safeSurplus = surplusRes.safeMonthlySurplus;

    // Propose an amount exceeding safe monthly surplus
    const excessiveAmount = safeSurplus + 50_000;
    const overLimitProposal = await runTool({ userId }, 'create_investment_proposal', {
      assetCode: 'AST-MMF-STANBIC',
      proposedAmount: excessiveAmount,
      durationDays: 30,
      rationaleSummary: 'Testing over-allocation',
    });

    expect(overLimitProposal.ok).toBe(false);
    if (!overLimitProposal.ok) {
      expect(overLimitProposal.error).toContain('Working Capital Circuit Breaker');
      expect(overLimitProposal.error).toContain('exceeds your safe monthly surplus');
    }

    // Propose a valid amount <= safeMonthlySurplus
    const validAmount = Math.floor(safeSurplus / 2);
    const validProposal = await runTool({ userId }, 'create_investment_proposal', {
      assetCode: 'AST-MMF-STANBIC',
      proposedAmount: validAmount,
      durationDays: 30,
      rationaleSummary: 'Deploying portion of safe surplus into liquid money market',
    });

    expect(validProposal.ok).toBe(true);
    if (validProposal.ok) {
      const data = validProposal.data as any;
      expect(data.status).toBe('PROPOSAL_DRAFTED');
      expect(data.uiAction).toBe('RENDER_PROPOSAL_CARD');
      expect(data.proposalId).toBeDefined();
      expect(data.details.status).toBe('PENDING');
      expect(data.details.proposedAmount).toBe(validAmount);
    }
  });

  it('enforces statement freshness gate when bank transactions are older than 21 days', async () => {
    // Register a user whose only transactions are 30 days old
    const staleReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'stale-user@example.com', password: 'StrongPassword123!', name: 'Stale User' },
    });
    const staleUserId = json(staleReg).user.id;
    const staleAuth = { authorization: `Bearer ${json(staleReg).accessToken}` };

    const accRes = await app.inject({
      method: 'POST',
      url: '/api/accounts',
      headers: staleAuth,
      payload: { name: 'Old Account', institution: 'GTBank', type: 'CURRENT', currency: 'NGN', openingBalance: 500_000 },
    });
    const accId = json(accRes).id;

    const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);
    await Transaction.create({
      userId: new Types.ObjectId(staleUserId),
      accountId: new Types.ObjectId(accId),
      direction: 'INFLOW',
      amountMinor: 50_000_000,
      date: thirtyDaysAgo,
      narration: 'Salary 30 days ago',
      dedupeHash: 'hash-stale-salary',
    });

    const proposalAttempt = await runTool({ userId: staleUserId }, 'create_investment_proposal', {
      assetCode: 'AST-MMF-STANBIC',
      proposedAmount: 20_000,
      durationDays: 30,
      rationaleSummary: 'Testing stale ledger block',
    });

    expect(proposalAttempt.ok).toBe(false);
    if (!proposalAttempt.ok) {
      expect(proposalAttempt.error).toContain('Statement Freshness Gate');
      expect(proposalAttempt.error).toContain('> 21 days');
    }
  });
});

describe('Phase 5: Human-in-the-Loop Execution Endpoints', () => {
  let auth: { authorization: string };
  let proposalId: string;

  beforeAll(async () => {
    const reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'hitl@example.com', password: 'StrongPassword123!', name: 'Chioma Okeke' },
    });
    auth = { authorization: `Bearer ${json(reg).accessToken}` };

    // Create an account with 1,000,000 NGN opening balance (emergency fund met)
    const acc = json(
      await app.inject({
        method: 'POST',
        url: '/api/accounts',
        headers: auth,
        payload: { name: 'Main Account', institution: 'Access Bank', openingBalance: 1_000_000 },
      }),
    );

    // Add income and expenses for 3 months with recent latest transaction
    const now = Date.now();
    for (let month = 1; month <= 3; month++) {
      const d = new Date(now - (3 - month) * 25 * 86_400_000);
      const date = d.toISOString().slice(0, 10);
      await app.inject({
        method: 'POST',
        url: '/api/transactions',
        headers: auth,
        payload: { accountId: acc.id, direction: 'INFLOW', amount: 800_000, date, narration: 'Salary' },
      });
      await app.inject({
        method: 'POST',
        url: '/api/transactions',
        headers: auth,
        payload: { accountId: acc.id, direction: 'OUTFLOW', amount: 150_000, date, narration: 'Housing Rent' },
      });
    }
  });

  it('GET /api/investments/profile returns investment profile & surplus', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/investments/profile',
      headers: auth,
    });
    expect(res.statusCode).toBe(200);
    const body = json(res);
    expect(body.profile).toBeDefined();
    expect(body.profile.kycStatus).toBe('UNVERIFIED');
    expect(body.profile.riskProfile).toBe('conservative');
    expect(body.surplus).toBeDefined();
    expect(body.profile.hasEmergencyFund).toBe(true);
  });

  it('PUT /api/investments/suitability updates risk profile and horizon', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/investments/suitability',
      headers: auth,
      payload: { riskProfile: 'moderate', horizonMonths: 12 },
    });
    expect(res.statusCode).toBe(200);
    const body = json(res);
    expect(body.profile.riskProfile).toBe('moderate');
    expect(body.profile.horizonMonths).toBe(12);
  });

  it('blocks proposal approval with 403 KYC_REQUIRED when user is unverified', async () => {
    // Create a proposal directly via agent tool
    const meRes = await app.inject({ method: 'GET', url: '/api/me', headers: auth });
    const userId = json(meRes).id;

    const propRes = await runTool({ userId }, 'create_investment_proposal', {
      assetCode: 'AST-MMF-ARM',
      proposedAmount: 50_000,
      durationDays: 30,
      rationaleSummary: 'Conservative short term treasury',
    });
    expect(propRes.ok).toBe(true);
    proposalId = (propRes as any).data.proposalId;

    // Attempt to approve without KYC: MUST return 403 KYC_REQUIRED
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/investments/proposals/${proposalId}/approve`,
      headers: auth,
    });

    expect(approveRes.statusCode).toBe(403);
    const errBody = json(approveRes);
    expect(errBody.error).toBe('KYC_REQUIRED');
    expect(errBody.kycStatus).toBe('UNVERIFIED');
  });

  it('completes KYC onboarding and provisions Virtual NUBAN via POST /api/investments/onboarding/kyc', async () => {
    const kycRes = await app.inject({
      method: 'POST',
      url: '/api/investments/onboarding/kyc',
      headers: auth,
      payload: { bvn: '22345678901', phoneNumber: '+2348012345678' },
    });

    expect(kycRes.statusCode).toBe(200);
    const body = json(kycRes);
    expect(body.ok).toBe(true);
    expect(body.kycStatus).toBe('VERIFIED');
    expect(body.cowrywiseAccountId).toBeDefined();
    expect(body.cowrywiseWalletIdNgn).toBeDefined();
    expect(body.virtualNubanAccountNumber).toMatch(/^90\d{8}$/);
    expect(body.virtualNubanBankName).toBe('Wema Bank (Cowrywise Custodian)');
    expect(body.virtualNubanAccountName).toContain('CW-Chioma Okeke');
  });

  it('transitions to APPROVED_AWAITING_FUNDS with Virtual NUBAN instructions when wallet balance is insufficient', async () => {
    // Current wallet balance is ₦0, proposal requires ₦50,000
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/investments/proposals/${proposalId}/approve`,
      headers: auth,
    });

    expect(approveRes.statusCode).toBe(200);
    const body = json(approveRes);
    expect(body.status).toBe('APPROVED_AWAITING_FUNDS');
    expect(body.uiAction).toBe('DISPLAY_VIRTUAL_NUBAN_CARD');
    expect(body.proposalId).toBe(proposalId);
    expect(body.fundingInstructions).toBeDefined();
    expect(body.fundingInstructions.shortfallAmount).toBe(50_000);
    expect(body.fundingInstructions.accountNumber).toMatch(/^90\d{8}$/);
    expect(body.fundingInstructions.bankName).toBe('Wema Bank (Cowrywise Custodian)');

    // Verify proposal status in DB
    const propInDb = await InvestmentProposal.findById(proposalId);
    expect(propInDb?.status).toBe('APPROVED_AWAITING_FUNDS');
  });

  it('auto-executes awaiting proposal when funds arrive via POST /api/investments/dev/simulate-funding', async () => {
    const meRes = await app.inject({ method: 'GET', url: '/api/me', headers: auth });
    const userId = json(meRes).id;

    // Simulate funding the wallet with 50,000 NGN
    const fundRes = await app.inject({
      method: 'POST',
      url: '/api/investments/dev/simulate-funding',
      headers: auth,
      payload: { userId, amount: 50_000 },
    });

    expect(fundRes.statusCode).toBe(200);
    const fundBody = json(fundRes);
    expect(fundBody.ok).toBe(true);
    expect(fundBody.executedCount).toBe(1);

    // Verify proposal updated to EXECUTED in DB
    const propInDb = await InvestmentProposal.findById(proposalId);
    expect(propInDb?.status).toBe('EXECUTED');
    expect(propInDb?.executionRef).toMatch(/^(CW-|PRD-)/);
    expect(propInDb?.executedAt).toBeDefined();

    // Verify ledger transaction created under OUTFLOW
    const txns = await Transaction.find({ userId: new Types.ObjectId(userId), direction: 'OUTFLOW' }).sort({ createdAt: -1 });
    const executedTxn = txns.find((t) => t.narration.includes('Cowrywise:'));
    expect(executedTxn).toBeDefined();
    expect(executedTxn?.amountMinor).toBe(5_000_000); // 50,000 NGN in kobo
  });

  it('auto-executes awaiting proposal via POST /api/webhooks/cowrywise with idempotency', async () => {
    const meRes = await app.inject({ method: 'GET', url: '/api/me', headers: auth });
    const userId = json(meRes).id;

    // 1. Create a second proposal for 20,000 NGN
    const propRes = await runTool({ userId }, 'create_investment_proposal', {
      assetCode: 'AST-MMF-STANBIC',
      proposedAmount: 20_000,
      durationDays: 30,
      rationaleSummary: 'Auto-exec via webhook test',
    });
    expect(propRes.ok).toBe(true);
    const secondPropId = (propRes as any).data.proposalId;

    // 2. Approve proposal (wallet is 0 now after previous execution) -> APPROVED_AWAITING_FUNDS
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/investments/proposals/${secondPropId}/approve`,
      headers: auth,
    });
    expect(approveRes.statusCode).toBe(200);
    expect(json(approveRes).status).toBe('APPROVED_AWAITING_FUNDS');

    // 3. Receive wallet.funded webhook from Cowrywise
    const profile = await InvestmentProfile.findOne({ userId });
    const eventId = `evt_test_${Date.now()}`;
    const webhookPayload = {
      event: 'wallet.funded',
      event_id: eventId,
      data: {
        wallet_id: profile?.cowrywiseWalletIdNgn,
        account_number: profile?.virtualNubanAccountNumber,
        amount: 25_000,
      },
    };

    const webhookRes = await app.inject({
      method: 'POST',
      url: '/api/webhooks/cowrywise',
      payload: webhookPayload,
    });

    expect(webhookRes.statusCode).toBe(200);
    const webhookBody = json(webhookRes);
    expect(webhookBody.ok).toBe(true);
    expect(webhookBody.executedCount).toBe(1);

    // Verify second proposal executed
    const secondPropInDb = await InvestmentProposal.findById(secondPropId);
    expect(secondPropInDb?.status).toBe('EXECUTED');

    // 4. Test Webhook Idempotency: replay the same webhook event
    const replayRes = await app.inject({
      method: 'POST',
      url: '/api/webhooks/cowrywise',
      payload: webhookPayload,
    });
    expect(replayRes.statusCode).toBe(200);
    expect(json(replayRes).duplicate).toBe(true);
  });

  it('verifies NDPR zero-BVN storage (masked bvnLast4 only in profile and DB)', async () => {
    const profile = await InvestmentProfile.findOne({ kycStatus: 'VERIFIED' }).lean();
    expect(profile?.bvnLast4).toBe('*******8901');
    expect((profile as any)?.bvn).toBeUndefined();
  });

  it('handles partial funding state machine and execution via POST /proposals/:id/execute-available', async () => {
    const meRes = await app.inject({ method: 'GET', url: '/api/me', headers: auth });
    const userId = json(meRes).id;

    // 1. Create a proposal for 30,000 NGN
    const propRes = await runTool({ userId }, 'create_investment_proposal', {
      assetCode: 'AST-MMF-STANBIC',
      proposedAmount: 30_000,
      durationDays: 30,
      rationaleSummary: 'Partial funding test proposal',
    });
    expect(propRes.ok).toBe(true);
    const partialPropId = (propRes as any).data.proposalId;

    // 2. Fund wallet with partial amount: 10,000 NGN (min is 5,000)
    await app.inject({
      method: 'POST',
      url: '/api/investments/dev/simulate-funding',
      headers: auth,
      payload: { userId, amount: 10_000 },
    });

    // 3. User approves: since 5,000 <= 10,000 < 30,000, transitions to PARTIALLY_FUNDED
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/investments/proposals/${partialPropId}/approve`,
      headers: auth,
    });
    expect(approveRes.statusCode).toBe(200);
    expect(json(approveRes).status).toBe('PARTIALLY_FUNDED');

    // 4. User calls execute-available to deploy the 10,000 NGN
    const execAvailRes = await app.inject({
      method: 'POST',
      url: `/api/investments/proposals/${partialPropId}/execute-available`,
      headers: auth,
    });
    expect(execAvailRes.statusCode).toBe(200);
    const execBody = json(execAvailRes);
    expect(execBody.status).toBe('EXECUTED');
    expect(execBody.proposal.executedAmount).toBe(15_000);

    const propInDb = await InvestmentProposal.findById(partialPropId);
    expect(propInDb?.status).toBe('EXECUTED');
    expect(propInDb?.executedAmount).toBe(15_000);
  });

  it('rejects proposal approval when 72-hour window has expired', async () => {
    const meRes = await app.inject({ method: 'GET', url: '/api/me', headers: auth });
    const userId = json(meRes).id;

    const propRes = await runTool({ userId }, 'create_investment_proposal', {
      assetCode: 'AST-MMF-STANBIC',
      proposedAmount: 10_000,
      durationDays: 30,
      rationaleSummary: 'Expiring proposal test',
    });
    const expiredPropId = (propRes as any).data.proposalId;

    // Simulate 72-hour expiration
    await InvestmentProposal.updateOne(
      { _id: new Types.ObjectId(expiredPropId) },
      { $set: { expiresAt: new Date(Date.now() - 3600_000) } },
    );

    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/investments/proposals/${expiredPropId}/approve`,
      headers: auth,
    });

    expect(approveRes.statusCode).toBe(400);
    expect(json(approveRes).message).toContain('Proposal has expired');

    const propInDb = await InvestmentProposal.findById(expiredPropId);
    expect(propInDb?.status).toBe('EXPIRED');
  });

  it('reconciles bank statement upload containing Virtual NUBAN transfer with internal sweep', async () => {
    const meRes = await app.inject({ method: 'GET', url: '/api/me', headers: auth });
    const userId = json(meRes).id;
    const profile = await InvestmentProfile.findOne({ userId });

    // Create an account for statement import
    const accRes = await app.inject({
      method: 'POST',
      url: '/api/accounts',
      headers: auth,
      payload: { name: 'Main Account', institution: 'Zenith Bank', type: 'CURRENT', currency: 'NGN', openingBalance: 1_000_000 },
    });
    const accountId = json(accRes).id;

    const today = new Date().toISOString().slice(0, 10);
    // Upload a statement CSV containing a debit transfer to the user's dedicated Virtual NUBAN
    const csvContent = [
      'Date,Narration,Debit,Credit,Balance',
      `${today},TRF TO COWRYWISE ${profile?.virtualNubanAccountNumber},50000.00,,950000.00`,
      `${today},Regular Groceries Store,5000.00,,945000.00`,
    ].join('\n');

    const importRes = await app.inject({
      method: 'POST',
      url: '/api/imports',
      headers: auth,
      payload: {
        accountId,
        csv: csvContent,
        headerRow: 0,
        mapping: { date: 0, narration: 1, debit: 2, credit: 3, balance: 4 },
        dateOrder: 'YMD',
      },
    });

    expect(importRes.statusCode).toBe(201);
    const importBody = json(importRes);
    expect(importBody.reconciledSweeps).toBe(1);
    expect(importBody.imported).toBe(1); // Only groceries inserted, the sweep transfer was reconciled!
  });

  it('fetches user portfolio and liquidates an investment holding', async () => {
    const portfolioRes = await app.inject({
      method: 'GET',
      url: '/api/investments/portfolio',
      headers: auth,
    });
    expect(portfolioRes.statusCode).toBe(200);
    const portBody = json(portfolioRes);
    expect(portBody.hasActivePortfolio).toBe(true);
    expect(portBody.holdings.length).toBeGreaterThan(0);

    const meRes = await app.inject({ method: 'GET', url: '/api/me', headers: auth });
    const userId = json(meRes).id;
    const agentPortTool = await runTool({ userId }, 'get_user_investment_portfolio', {});
    expect(agentPortTool.ok).toBe(true);
    expect((agentPortTool as any).data.hasActivePortfolio).toBe(true);

    const firstHolding = portBody.holdings[0];
    const initialWallet = portBody.walletBalance;

    const liqRes = await app.inject({
      method: 'POST',
      url: `/api/investments/portfolio/${firstHolding.investmentId}/liquidate`,
      headers: auth,
      payload: { amount: String(firstHolding.currentValue) },
    });
    expect(liqRes.statusCode).toBe(200);
    const liqBody = json(liqRes);
    expect(liqBody.status).toBe('SETTLED');
    expect(liqBody.amountSettled).toBe(firstHolding.currentValue);

    // Verify wallet balance updated
    const afterPortRes = await app.inject({ method: 'GET', url: '/api/investments/portfolio', headers: auth });
    expect(json(afterPortRes).walletBalance).toBe(initialWallet + firstHolding.currentValue);
  });

  it('initiates, lists, and cancels a 24-hour withdrawal intent', async () => {
    const initRes = await app.inject({
      method: 'POST',
      url: '/api/investments/withdrawals/initiate',
      headers: auth,
      payload: { bankId: 'wema_bank_01', amount: 5_000 },
    });
    expect(initRes.statusCode).toBe(200);
    const initBody = json(initRes);
    expect(initBody.reference).toMatch(/^WDL-/);
    expect(initBody.status).toBe('PENDING');

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/investments/withdrawals',
      headers: auth,
    });
    expect(listRes.statusCode).toBe(200);
    const listBody = json(listRes);
    const found = listBody.intents.find((i: any) => i.reference === initBody.reference);
    expect(found).toBeDefined();

    const cancelRes = await app.inject({
      method: 'POST',
      url: `/api/investments/withdrawals/${initBody.reference}/cancel`,
      headers: auth,
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(json(cancelRes).success).toBe(true);

    const intentInDb = await WithdrawalIntent.findOne({ reference: initBody.reference });
    expect(intentInDb?.status).toBe('CANCELLED');
  });
});
