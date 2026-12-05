import { Types } from 'mongoose';
import { toMinor } from '../../lib/money.js';
import {
  Account,
  Category,
  InvestmentProfile,
  InvestmentProposal,
  Transaction,
  type AccountDoc,
  type CategoryDoc,
} from '../../models/index.js';
import { CowrywiseEmbedService } from './cowrywise.service.js';

export interface ExecuteProposalResult {
  status: 'EXECUTED';
  uiAction: 'SHOW_EXECUTION_RECEIPT';
  proposal: {
    id: string;
    assetCode: string;
    assetName: string;
    proposedAmount: number;
    executedAmount?: number | null;
    status: string;
    cowrywiseInvestmentId: string | null;
    cowrywiseProductCode: string | null;
    executionRef: string | null;
    executedAt: Date | null;
  };
}

/**
 * Shared atomic execution helper:
 * 1. Locks proposal to 'EXECUTING'
 * 2. Invokes Cowrywise Embed API
 * 3. Updates proposal to 'EXECUTED'
 * 4. Deducts deployed amount from cached wallet balance
 * 5. Inserts an outflow transaction into Ledger under 'Investments & Wealth'
 */
export async function executeProposalNow(
  proposal: InstanceType<typeof InvestmentProposal>,
  profile: InstanceType<typeof InvestmentProfile>,
  amountToDeploy?: number,
): Promise<ExecuteProposalResult> {
  const deployAmount = amountToDeploy ?? proposal.proposedAmount;

  // Step 1: Transition status to EXECUTING
  proposal.status = 'EXECUTING';
  await proposal.save();

  try {
    // Step 2: Invoke Cowrywise Embed execution
    const executionResult = await CowrywiseEmbedService.executeInvestment({
      accountId: profile.cowrywiseAccountId!,
      walletId: profile.cowrywiseWalletIdNgn!,
      assetCode: proposal.assetCode,
      amount: deployAmount,
      autoReinvest: proposal.autoReinvest,
    });

    // Step 3: Update proposal to EXECUTED
    proposal.status = 'EXECUTED';
    proposal.executedAmount = deployAmount;
    proposal.cowrywiseInvestmentId = executionResult.investmentId;
    proposal.cowrywiseProductCode = executionResult.productCode;
    proposal.executionRef = executionResult.executionRef;
    proposal.executedAt = new Date();
    await proposal.save();

    // Step 4: Deduct deployed amount from cached wallet balance
    profile.cachedWalletBalanceNgn = Math.max(
      0,
      (profile.cachedWalletBalanceNgn ?? 0) - deployAmount,
    );
    await profile.save();

    // Step 5: Insert debit transaction entry into the user's Ledger
    try {
      const liquidAccount = await Account.findOne({
        userId: proposal.userId,
        archived: false,
      }).sort({ createdAt: 1 }).lean<AccountDoc>();

      let wealthCategory = await Category.findOne({
        userId: proposal.userId,
        name: { $in: ['Investments & Wealth', 'Savings & Investments'] },
      }).lean<CategoryDoc>();

      if (!wealthCategory) {
        wealthCategory = await Category.findOne({
          userId: proposal.userId,
          kind: 'SAVINGS',
        }).lean<CategoryDoc>();
      }

      if (liquidAccount) {
        const amountMinor = toMinor(deployAmount) ?? Math.round(deployAmount * 100);
        await Transaction.create({
          userId: proposal.userId,
          accountId: liquidAccount._id,
          categoryId: wealthCategory?._id ?? null,
          direction: 'OUTFLOW',
          amountMinor,
          date: new Date(),
          narration: `Cowrywise: ${proposal.assetName} [${executionResult.executionRef}]`,
          counterparty: 'Cowrywise',
          reference: executionResult.executionRef,
          notes: proposal.rationaleSummary,
          isInternalInvestmentSweep: true,
          linkedProposalId: proposal._id,
        });
      }
    } catch (ledgerErr) {
      // Non-fatal: do not fail execution if secondary ledger write fails
      console.warn('Failed to insert secondary ledger transaction for executed investment:', ledgerErr);
    }

    return {
      status: 'EXECUTED',
      uiAction: 'SHOW_EXECUTION_RECEIPT',
      proposal: {
        id: String(proposal._id),
        assetCode: proposal.assetCode,
        assetName: proposal.assetName,
        proposedAmount: proposal.proposedAmount,
        executedAmount: proposal.executedAmount,
        status: proposal.status,
        cowrywiseInvestmentId: proposal.cowrywiseInvestmentId,
        cowrywiseProductCode: proposal.cowrywiseProductCode,
        executionRef: proposal.executionRef,
        executedAt: proposal.executedAt,
      },
    };
  } catch (err) {
    proposal.status = 'FAILED';
    proposal.failureReason = (err as Error).message;
    await proposal.save();
    throw err;
  }
}
