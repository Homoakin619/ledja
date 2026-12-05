import type { FastifyInstance } from 'fastify';
import { Types } from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { oid } from '../../lib/ids.js';
import {
  InvestmentProfile,
  InvestmentProposal,
  User,
  WithdrawalIntent,
  type InvestmentProfileDoc,
  type InvestmentProposalDoc,
  type UserDoc,
} from '../../models/index.js';
import { CowrywiseEmbedService } from './cowrywise.service.js';
import { executeProposalNow } from './execution.service.js';
import { SurplusCalculatorService } from './surplus.service.js';

export async function investmentRoutes(app: FastifyInstance) {
  /**
   * GET /api/investments/profile
   * Returns the user's investment profile, Virtual NUBAN, cached wallet balance, and latest surplus calculation.
   */
  app.get('/profile', async (req) => {
    let profile = await InvestmentProfile.findOne({ userId: req.userId }).lean<InvestmentProfileDoc>();
    const surplus = await SurplusCalculatorService.calculateForUser(req.userId);

    if (!profile) {
      const created = await InvestmentProfile.create({
        userId: new Types.ObjectId(req.userId),
        hasEmergencyFund: surplus.hasEmergencyFund,
      });
      profile = created.toObject();
    } else if (profile.hasEmergencyFund !== surplus.hasEmergencyFund) {
      await InvestmentProfile.updateOne(
        { _id: profile._id },
        { $set: { hasEmergencyFund: surplus.hasEmergencyFund } },
      );
      profile.hasEmergencyFund = surplus.hasEmergencyFund;
    }

    return {
      profile: {
        id: String(profile._id),
        userId: String(profile.userId),
        cowrywiseAccountId: profile.cowrywiseAccountId,
        cowrywiseWalletIdNgn: profile.cowrywiseWalletIdNgn,
        virtualNubanAccountNumber: profile.virtualNubanAccountNumber,
        virtualNubanBankName: profile.virtualNubanBankName,
        virtualNubanAccountName: profile.virtualNubanAccountName,
        cachedWalletBalanceNgn: profile.cachedWalletBalanceNgn ?? 0,
        kycStatus: profile.kycStatus,
        bvnLast4: profile.bvnLast4 ?? null,
        riskProfile: profile.riskProfile,
        horizonMonths: profile.horizonMonths,
        hasEmergencyFund: profile.hasEmergencyFund,
      },
      surplus,
    };
  });

  /**
   * PUT /api/investments/suitability
   * Updates user risk profile and investment horizon according to SEC suitability questionnaire.
   */
  app.put('/suitability', async (req) => {
    const body = z
      .object({
        riskProfile: z.enum(['conservative', 'moderate', 'aggressive']).optional(),
        horizonMonths: z.number().int().min(1).max(360).optional(),
        answers: z
          .object({
            investmentGoal: z.string().optional(),
            riskTolerance: z.string().optional(),
            experienceYears: z.number().optional(),
            lossReaction: z.string().optional(),
          })
          .optional(),
      })
      .parse(req.body);

    let determinedRisk = body.riskProfile;
    if (!determinedRisk && body.answers) {
      const { riskTolerance, lossReaction } = body.answers;
      if (lossReaction === 'sell_all' || riskTolerance === 'low') {
        determinedRisk = 'conservative';
      } else if (lossReaction === 'buy_more' && riskTolerance === 'high') {
        determinedRisk = 'aggressive';
      } else {
        determinedRisk = 'moderate';
      }
    }

    const updateFields: Record<string, unknown> = {};
    if (determinedRisk) updateFields.riskProfile = determinedRisk;
    if (body.horizonMonths !== undefined) updateFields.horizonMonths = body.horizonMonths;

    const profile = await InvestmentProfile.findOneAndUpdate(
      { userId: new Types.ObjectId(req.userId) },
      { $set: updateFields },
      { new: true, upsert: true },
    ).lean<InvestmentProfileDoc>();

    return {
      ok: true,
      profile: {
        id: String(profile._id),
        userId: String(profile.userId),
        cowrywiseAccountId: profile.cowrywiseAccountId,
        cowrywiseWalletIdNgn: profile.cowrywiseWalletIdNgn,
        virtualNubanAccountNumber: profile.virtualNubanAccountNumber,
        virtualNubanBankName: profile.virtualNubanBankName,
        virtualNubanAccountName: profile.virtualNubanAccountName,
        cachedWalletBalanceNgn: profile.cachedWalletBalanceNgn ?? 0,
        kycStatus: profile.kycStatus,
        riskProfile: profile.riskProfile,
        horizonMonths: profile.horizonMonths,
        hasEmergencyFund: profile.hasEmergencyFund,
      },
    };
  });

  /**
   * Helper to perform KYC and provision Virtual NUBAN sub-account and wallet.
   */
  async function performKycOnboarding(userId: string, input: {
    bvn: string;
    phoneNumber?: string;
    firstName?: string;
    lastName?: string;
  }) {
    const user = await User.findById(userId).lean<UserDoc>();
    if (!user) throw notFound('User');

    let profile = await InvestmentProfile.findOne({ userId });
    if (!profile) {
      profile = await InvestmentProfile.create({ userId: new Types.ObjectId(userId) });
    }

    const names = user.name.split(' ');
    const firstName = input.firstName || names[0] || 'User';
    const lastName = input.lastName || names.slice(1).join(' ') || 'Customer';
    const phone = input.phoneNumber || '+2348000000000';

    const provision = await CowrywiseEmbedService.provisionUserSubAccountAndWallet({
      firstName,
      lastName,
      email: user.email,
      phoneNumber: phone,
      bvn: input.bvn,
    });

    profile.cowrywiseAccountId = provision.accountId;
    profile.cowrywiseWalletIdNgn = provision.walletId;
    profile.virtualNubanAccountNumber = provision.accountNumber;
    profile.virtualNubanBankName = provision.bankName;
    profile.virtualNubanAccountName = provision.accountName;
    profile.cachedWalletBalanceNgn = provision.balance;
    profile.kycStatus = 'VERIFIED';
    // NDPR Compliance: Store masked last-4 only, never persist raw BVN
    profile.bvnLast4 = '*******' + input.bvn.slice(-4);
    await profile.save();

    return {
      ok: true,
      kycStatus: profile.kycStatus,
      bvnLast4: profile.bvnLast4,
      virtualNubanAccountNumber: profile.virtualNubanAccountNumber,
      virtualNubanBankName: profile.virtualNubanBankName,
      virtualNubanAccountName: profile.virtualNubanAccountName,
      cowrywiseAccountId: profile.cowrywiseAccountId,
      cowrywiseWalletIdNgn: profile.cowrywiseWalletIdNgn,
      cachedWalletBalanceNgn: profile.cachedWalletBalanceNgn,
    };
  }

  /**
   * POST /api/investments/onboarding/kyc
   * Official onboarding endpoint provisioning Virtual NUBAN details.
   */
  app.post('/onboarding/kyc', async (req) => {
    const body = z
      .object({
        bvn: z.string().regex(/^\d{11}$/, 'BVN must be an 11-digit number'),
        firstName: z.string().trim().min(1).optional(),
        lastName: z.string().trim().min(1).optional(),
        phoneNumber: z.string().trim().min(10).optional(),
      })
      .parse(req.body);

    return performKycOnboarding(req.userId, body);
  });

  /**
   * POST /api/investments/kyc/verify
   * Backward-compatible alias for onboarding/kyc.
   */
  app.post('/kyc/verify', async (req) => {
    const body = z
      .object({
        bvn: z.string().regex(/^\d{11}$/, 'BVN must be an 11-digit number'),
        firstName: z.string().trim().min(1).optional(),
        lastName: z.string().trim().min(1).optional(),
        phoneNumber: z.string().trim().min(10).optional(),
      })
      .parse(req.body);

    return performKycOnboarding(req.userId, body);
  });

  /**
   * GET /api/investments/proposals
   * Returns list of investment proposals created by the agent or user.
   */
  app.get('/proposals', async (req) => {
    const query = z
      .object({
        status: z
          .enum(['PENDING', 'APPROVED_AWAITING_FUNDS', 'EXECUTING', 'EXECUTED', 'REJECTED', 'FAILED'])
          .optional(),
      })
      .parse(req.query);

    const filter: Record<string, unknown> = { userId: new Types.ObjectId(req.userId) };
    if (query.status) filter.status = query.status;

    const proposals = await InvestmentProposal.find(filter)
      .sort({ createdAt: -1 })
      .lean<InvestmentProposalDoc[]>();

    return {
      proposals: proposals.map((p) => ({
        id: String(p._id),
        assetCode: p.assetCode,
        assetName: p.assetName,
        assetType: p.assetType,
        proposedAmount: p.proposedAmount,
        currency: p.currency,
        autoReinvest: p.autoReinvest,
        projectedYieldPct: p.projectedYieldPct,
        projectedReturnAmount: p.projectedReturnAmount,
        durationDays: p.durationDays,
        fundingSourceCategory: p.fundingSourceCategory,
        rationaleSummary: p.rationaleSummary,
        status: p.status,
        cowrywiseInvestmentId: p.cowrywiseInvestmentId,
        cowrywiseProductCode: p.cowrywiseProductCode,
        executionRef: p.executionRef,
        executedAt: p.executedAt,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
    };
  });

  /**
   * POST /api/investments/proposals/:id/approve
   * Proposal Approval State Machine:
   * 1. Verifies proposal is PENDING or APPROVED_AWAITING_FUNDS.
   * 2. Gate 1 (KYC Check): Requires verified KYC and wallet.
   * 3. Gate 2 (Wallet Balance Check):
   *    - Insufficient funds: Transitions to APPROVED_AWAITING_FUNDS and returns Virtual NUBAN instructions.
   *    - Sufficient funds: Atomically executes proposal via executeProposalNow and logs to Ledger.
   */
  app.post('/proposals/:id/approve', async (req, reply) => {
    const { id } = req.params as { id: string };
    const proposal = await InvestmentProposal.findOne({
      _id: oid(id, 'Proposal'),
      userId: new Types.ObjectId(req.userId),
    });

    if (!proposal) throw notFound('Proposal');
    if (proposal.status !== 'PENDING' && proposal.status !== 'APPROVED_AWAITING_FUNDS' && proposal.status !== 'PARTIALLY_FUNDED') {
      throw badRequest(`Proposal is already ${proposal.status.toLowerCase()} and cannot be approved.`);
    }

    // Expiry check (72-hour window)
    if (proposal.expiresAt && new Date() > proposal.expiresAt) {
      proposal.status = 'EXPIRED';
      await proposal.save();
      throw badRequest('Proposal has expired (72-hour window elapsed). Please generate a fresh proposal.');
    }

    // Gate 1: KYC & Sub-Account Check
    const profile = await InvestmentProfile.findOne({ userId: req.userId });
    if (!profile || profile.kycStatus !== 'VERIFIED' || !profile.cowrywiseWalletIdNgn) {
      return reply.code(403).send({
        error: 'KYC_REQUIRED',
        status: 'KYC_REQUIRED',
        kycStatus: profile?.kycStatus ?? 'UNVERIFIED',
        uiAction: 'OPEN_KYC_MODAL',
        proposalId: String(proposal._id),
        message: 'Identity verification (BVN) required before executing investments. Please complete KYC onboarding.',
      });
    }

    // Gate 2: Live Wallet Balance Check
    const walletBalance = await CowrywiseEmbedService.getWalletBalance(profile.cowrywiseWalletIdNgn);
    profile.cachedWalletBalanceNgn = walletBalance;
    await profile.save();

    // Branch A: Insufficient Wallet Balance
    if (walletBalance < proposal.proposedAmount) {
      proposal.status = walletBalance >= 5000 ? 'PARTIALLY_FUNDED' : 'APPROVED_AWAITING_FUNDS';
      await proposal.save();

      const shortfallAmount = proposal.proposedAmount - walletBalance;
      const user = await User.findById(req.userId).lean<UserDoc>();

      return reply.code(200).send({
        status: proposal.status,
        uiAction: 'DISPLAY_VIRTUAL_NUBAN_CARD',
        proposalId: String(proposal._id),
        fundingInstructions: {
          bankName: profile.virtualNubanBankName || 'Wema Bank (Cowrywise Custodian)',
          accountNumber: profile.virtualNubanAccountNumber || '9012345678',
          accountName: profile.virtualNubanAccountName || `CW-${user?.name ?? 'Customer'}`,
          requiredAmount: proposal.proposedAmount,
          currentWalletBalance: walletBalance,
          shortfallAmount,
          currency: 'NGN',
          note: 'Transfer the shortfall amount to your dedicated investment account. Your investment will execute automatically the moment funds arrive.',
        },
      });
    }

    // Branch B: Sufficient Wallet Balance -> Execute Now
    const result = await executeProposalNow(proposal, profile);
    return reply.code(200).send(result);
  });

  /**
   * POST /api/investments/proposals/:id/execute-available
   * Executes available balance on a PARTIALLY_FUNDED or APPROVED_AWAITING_FUNDS proposal.
   */
  app.post('/proposals/:id/execute-available', async (req) => {
    const { id } = req.params as { id: string };
    const proposal = await InvestmentProposal.findOne({
      _id: oid(id, 'Proposal'),
      userId: new Types.ObjectId(req.userId),
    });

    if (!proposal) throw notFound('Proposal');
    if (proposal.status !== 'PARTIALLY_FUNDED' && proposal.status !== 'APPROVED_AWAITING_FUNDS') {
      throw badRequest(`Proposal is in status ${proposal.status} and cannot be executed with available funds.`);
    }

    const profile = await InvestmentProfile.findOne({ userId: req.userId });
    if (!profile || profile.kycStatus !== 'VERIFIED' || !profile.cowrywiseWalletIdNgn) {
      throw badRequest('KYC onboarding required.');
    }

    const walletBalance = await CowrywiseEmbedService.getWalletBalance(profile.cowrywiseWalletIdNgn);
    const minAmount = 5000;
    if (walletBalance < minAmount) {
      throw badRequest(
        `Insufficient funds: minimum execution amount is ₦${minAmount.toLocaleString()} but wallet balance is ₦${walletBalance.toLocaleString()}`,
      );
    }

    const amountToDeploy = Math.min(walletBalance, proposal.proposedAmount);
    return executeProposalNow(proposal, profile, amountToDeploy);
  });

  /**
   * POST /api/investments/proposals/:id/reject
   * Rejects a pending investment proposal.
   */
  app.post('/proposals/:id/reject', async (req) => {
    const { id } = req.params as { id: string };
    const proposal = await InvestmentProposal.findOne({
      _id: oid(id, 'Proposal'),
      userId: new Types.ObjectId(req.userId),
    });

    if (!proposal) throw notFound('Proposal');
    if (proposal.status !== 'PENDING' && proposal.status !== 'APPROVED_AWAITING_FUNDS' && proposal.status !== 'PARTIALLY_FUNDED') {
      throw badRequest(`Proposal is already ${proposal.status.toLowerCase()}.`);
    }

    proposal.status = 'REJECTED';
    await proposal.save();

    return { ok: true, status: proposal.status };
  });

  /**
   * GET /api/investments/portfolio
   * Retrieves user's active portfolio holdings, total invested, accrued returns, and wallet balance.
   */
  app.get('/portfolio', async (req) => {
    const profile = await InvestmentProfile.findOne({ userId: req.userId });
    if (!profile || !profile.cowrywiseAccountId) {
      return {
        hasActivePortfolio: false,
        message: 'No active Cowrywise investment account found. Please complete KYC onboarding.',
        walletBalance: 0,
        totalPortfolioValue: 0,
        totalPrincipalInvested: 0,
        totalAccruedReturns: 0,
        holdings: [],
      };
    }

    const portfolio = await CowrywiseEmbedService.getUserPortfolio(
      profile.cowrywiseAccountId,
      profile.cowrywiseWalletIdNgn ?? undefined,
    );

    return {
      hasActivePortfolio: true,
      ...portfolio,
    };
  });

  /**
   * POST /api/investments/portfolio/:id/liquidate
   * Liquidates an investment holding back into the user's Cowrywise Virtual NUBAN wallet.
   */
  app.post('/portfolio/:id/liquidate', async (req) => {
    const { id } = req.params as { id: string };
    const body = z
      .object({
        units: z.string().optional(),
        amount: z.string().optional(),
      })
      .parse(req.body ?? {});

    const profile = await InvestmentProfile.findOne({ userId: req.userId });
    if (!profile || !profile.cowrywiseAccountId) {
      throw badRequest('No active investment account.');
    }

    const res = await CowrywiseEmbedService.liquidateInvestment({
      accountId: profile.cowrywiseAccountId,
      investmentId: id,
      units: body.units,
      amount: body.amount,
      walletId: profile.cowrywiseWalletIdNgn ?? undefined,
    });

    if (profile.cowrywiseWalletIdNgn) {
      profile.cachedWalletBalanceNgn = await CowrywiseEmbedService.getWalletBalance(profile.cowrywiseWalletIdNgn);
      await profile.save();
    }

    return res;
  });

  /**
   * POST /api/investments/withdrawals/initiate
   * Initiates a 24-hour bank withdrawal intent from Cowrywise wallet to user's external bank account.
   */
  app.post('/withdrawals/initiate', async (req) => {
    const body = z
      .object({
        bankId: z.string().min(1),
        amount: z.number().positive(),
      })
      .parse(req.body);

    const profile = await InvestmentProfile.findOne({ userId: req.userId });
    if (!profile || !profile.cowrywiseAccountId || !profile.cowrywiseWalletIdNgn) {
      throw badRequest('No active Cowrywise account.');
    }

    const walletBalance = await CowrywiseEmbedService.getWalletBalance(profile.cowrywiseWalletIdNgn);
    if (walletBalance < body.amount) {
      throw badRequest(
        `Insufficient wallet balance: ₦${walletBalance.toLocaleString()} available vs ₦${body.amount.toLocaleString()} requested.`,
      );
    }

    const intent = await CowrywiseEmbedService.initiateWithdrawalIntent({
      accountId: profile.cowrywiseAccountId,
      bankId: body.bankId,
      amount: body.amount,
      currency: 'NGN',
    });

    await WithdrawalIntent.create({
      userId: new Types.ObjectId(req.userId),
      cowrywiseAccountId: profile.cowrywiseAccountId,
      reference: intent.reference,
      bankId: body.bankId,
      amount: body.amount,
      currency: 'NGN',
      status: 'PENDING',
    });

    return intent;
  });

  /**
   * GET /api/investments/withdrawals
   * Lists withdrawal intents.
   */
  app.get('/withdrawals', async (req) => {
    const profile = await InvestmentProfile.findOne({ userId: req.userId });
    if (!profile || !profile.cowrywiseAccountId) {
      return { intents: [] };
    }

    const intents = await CowrywiseEmbedService.getWithdrawalIntents(profile.cowrywiseAccountId, 'NGN');
    return { intents };
  });

  /**
   * POST /api/investments/withdrawals/:reference/cancel
   * Cancels a pending withdrawal intent.
   */
  app.post('/withdrawals/:reference/cancel', async (req) => {
    const { reference } = req.params as { reference: string };
    const profile = await InvestmentProfile.findOne({ userId: req.userId });
    if (!profile || !profile.cowrywiseAccountId) {
      throw badRequest('No active investment account.');
    }

    const res = await CowrywiseEmbedService.cancelWithdrawalIntent({
      accountId: profile.cowrywiseAccountId,
      reference,
      currency: 'NGN',
    });

    await WithdrawalIntent.updateOne(
      { reference, userId: new Types.ObjectId(req.userId) },
      { status: 'CANCELLED' },
    );

    return res;
  });

  /**
   * POST /api/investments/dev/simulate-funding
   * Developer simulator for testing the Virtual NUBAN funding state machine and auto-execution.
   * Enabled when NODE_ENV !== 'production' or WEALTH_PROVIDER === 'mock'.
   */
  app.post('/dev/simulate-funding', async (req, reply) => {
    if (env.NODE_ENV === 'production' && env.WEALTH_PROVIDER !== 'mock') {
      return reply.code(403).send({ error: 'FORBIDDEN', message: 'Simulated funding disabled in production' });
    }

    const body = z
      .object({
        userId: z.string().optional(),
        amount: z.number().positive(),
        walletId: z.string().optional(),
      })
      .parse(req.body);

    const targetUserId = body.userId || req.userId;
    const profile = await InvestmentProfile.findOne({ userId: new Types.ObjectId(targetUserId) });
    if (!profile) throw notFound('InvestmentProfile');

    const walletId = body.walletId || profile.cowrywiseWalletIdNgn || 'mock_wallet';
    const currentMockBal = await CowrywiseEmbedService.getWalletBalance(walletId);
    const newBal = currentMockBal + body.amount;
    CowrywiseEmbedService.getMockProvider().setWalletBalance(walletId, newBal);

    profile.cachedWalletBalanceNgn = newBal;
    await profile.save();

    // Auto-execute FIFO proposals awaiting funds
    const awaitingProposals = await InvestmentProposal.find({
      userId: profile.userId,
      status: { $in: ['APPROVED_AWAITING_FUNDS', 'PARTIALLY_FUNDED'] },
    }).sort({ createdAt: 1 });

    const executed = [];
    for (const proposal of awaitingProposals) {
      if (profile.cachedWalletBalanceNgn >= proposal.proposedAmount) {
        const execRes = await executeProposalNow(proposal, profile);
        executed.push(execRes.proposal);
      } else if (proposal.status === 'APPROVED_AWAITING_FUNDS' && profile.cachedWalletBalanceNgn >= 5000) {
        proposal.status = 'PARTIALLY_FUNDED';
        await proposal.save();
      }
    }

    return {
      ok: true,
      walletId,
      newBalance: profile.cachedWalletBalanceNgn,
      executedCount: executed.length,
      executed,
    };
  });

  /**
   * GET /api/investments/catalog
   * Direct endpoint to browse vetted Cowrywise investment catalog.
   */
  app.get('/catalog', async (req) => {
    const query = z
      .object({
        assetType: z.enum(['mutual_fund', 'tbills', 'savings']).optional(),
      })
      .parse(req.query);

    const assets = await CowrywiseEmbedService.getAssets(query.assetType);
    return { assets };
  });
}
