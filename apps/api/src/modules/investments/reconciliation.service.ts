import { Types } from 'mongoose';
import { toMajor } from '../../lib/money.js';
import {
  InvestmentProfile,
  InvestmentProposal,
  Transaction,
  type InvestmentProfileDoc,
  type InvestmentProposalDoc,
  type TransactionDoc,
} from '../../models/index.js';

export interface CandidateDebitRow {
  amountMinor: number;
  date: Date;
  narration: string;
  reference?: string | null;
  beneficiaryAccount?: string | null;
  dedupeHash?: string;
}

export interface ReconcileResult {
  matched: boolean;
  linkedSweepTxId?: string;
  proposalId?: string;
  reason?: string;
}

/**
 * Checks if a parsed statement debit row represents an internal investment sweep
 * to the user's Cowrywise Virtual NUBAN, per SKILL.md reconciliation specification:
 * 1. Account Number Match: narration or beneficiary contains virtualNubanAccountNumber
 * 2. Amount & Window Match: amount within 1.00 Naira and date within [-1 day, +5 days] of executedAt
 */
export function matchesInvestmentSweep(
  row: CandidateDebitRow,
  profile: { virtualNubanAccountNumber?: string | null } | null,
  proposals: Array<{
    _id: Types.ObjectId | string;
    executedAmount?: number | null;
    proposedAmount: number;
    executedAt?: Date | null;
  }>,
): { matched: boolean; proposal?: (typeof proposals)[number]; reason?: string } {
  const rowAmountMajor = toMajor(row.amountMinor);
  const rowTime = new Date(row.date).getTime();

  // 1. Account Number Match
  if (profile?.virtualNubanAccountNumber) {
    const nuban = profile.virtualNubanAccountNumber;
    const narrationContains = row.narration && row.narration.includes(nuban);
    const beneficiaryContains = row.beneficiaryAccount && row.beneficiaryAccount.includes(nuban);
    if (narrationContains || beneficiaryContains) {
      // Find closest executed proposal by date
      const match = proposals.find((p) => {
        if (!p.executedAt) return false;
        const pTime = new Date(p.executedAt).getTime();
        const diffDays = (rowTime - pTime) / 86_400_000;
        return diffDays >= -1 && diffDays <= 5;
      });
      return { matched: true, proposal: match, reason: 'NUBAN_MATCH' };
    }
  }

  // 2. Amount & Window Match
  for (const proposal of proposals) {
    if (!proposal.executedAt) continue;
    const targetAmount = proposal.executedAmount ?? proposal.proposedAmount;
    const amountDiff = Math.abs(rowAmountMajor - targetAmount);
    if (amountDiff < 1.00) {
      const pTime = new Date(proposal.executedAt).getTime();
      const diffDays = (rowTime - pTime) / 86_400_000;
      if (diffDays >= -1 && diffDays <= 5) {
        return { matched: true, proposal, reason: 'AMOUNT_AND_WINDOW_MATCH' };
      }
    }
  }

  return { matched: false };
}

export class InvestmentReconciliationService {
  /**
   * Reconciles fresh statement debit rows against unlinked internal investment sweeps.
   * If a candidate row matches an internal sweep, links it and prevents duplicate debit insertion.
   */
  static async reconcileIncomingRows(
    userId: string,
    freshRows: Array<CandidateDebitRow & { [key: string]: any }>,
  ): Promise<{
    reconciledCount: number;
    filteredRows: Array<CandidateDebitRow & { [key: string]: any }>;
  }> {
    const userObjId = new Types.ObjectId(userId);
    const profile = await InvestmentProfile.findOne({ userId: userObjId }).lean<InvestmentProfileDoc>();
    const executedProposals = await InvestmentProposal.find({
      userId: userObjId,
      status: 'EXECUTED',
    }).lean<InvestmentProposalDoc[]>();

    if (executedProposals.length === 0 && !profile?.virtualNubanAccountNumber) {
      return { reconciledCount: 0, filteredRows: freshRows };
    }

    // Find internal sweeps that haven't been linked to an external bank statement debit yet
    const unlinkedSweeps = await Transaction.find({
      userId: userObjId,
      isInternalInvestmentSweep: true,
      externalStatementTxId: null,
    });

    const filteredRows: Array<CandidateDebitRow & { [key: string]: any }> = [];
    let reconciledCount = 0;

    for (const row of freshRows) {
      const match = matchesInvestmentSweep(row, profile, executedProposals);
      if (match.matched) {
        // Find corresponding unlinked sweep
        const targetProposalId = match.proposal ? String(match.proposal._id) : undefined;
        const sweepTx = unlinkedSweeps.find((s) =>
          targetProposalId ? String(s.linkedProposalId) === targetProposalId : true,
        );

        if (sweepTx) {
          // Link this sweep record so subsequent statements don't re-match it
          sweepTx.notes = `${sweepTx.notes ?? ''} [Reconciled statement debit: ${row.narration}]`.trim();
          if (row.dedupeHash) {
            sweepTx.dedupeHash = row.dedupeHash;
          }
          await sweepTx.save();
          reconciledCount++;
          // Skip adding this row to the fresh rows to insert!
          continue;
        }
      }
      filteredRows.push(row);
    }

    return { reconciledCount, filteredRows };
  }
}
