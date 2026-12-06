import clsx from 'clsx';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  PiggyBank,
  ShieldCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../lib/api';
import { money } from '../lib/format';
import {
  useApproveProposal,
  useExecuteAvailableProposal,
  useRejectProposal,
} from '../lib/investments';
import type { FundingInstructions, InvestmentProposal } from '../lib/types';
import { KycVerificationModal } from './KycVerificationModal';
import { Button, Modal, useToast } from './ui';
import { VirtualNubanCard } from './VirtualNubanCard';

interface InvestmentProposalCardProps {
  proposal: InvestmentProposal;
  onOpenDetails?: (proposal: InvestmentProposal) => void;
  className?: string;
  walletBalance?: number;
}

export function InvestmentProposalCard({
  proposal,
  onOpenDetails,
  className,
  walletBalance = 0,
}: InvestmentProposalCardProps) {
  const toast = useToast();
  const approveMutation = useApproveProposal();
  const executeAvailableMutation = useExecuteAvailableProposal();
  const rejectMutation = useRejectProposal();

  const [kycModalOpen, setKycModalOpen] = useState(false);
  const [fundingModalOpen, setFundingModalOpen] = useState(false);
  const [activeFundingInstructions, setActiveFundingInstructions] =
    useState<FundingInstructions | null>(null);

  const isPending = proposal.status === 'PENDING';
  const isAwaitingFunds = proposal.status === 'APPROVED_AWAITING_FUNDS';
  const isPartiallyFunded = proposal.status === 'PARTIALLY_FUNDED';
  const isExecuted = proposal.status === 'EXECUTED';

  const handleApprove = async () => {
    try {
      const res = await approveMutation.mutateAsync({ id: proposal.id });
      if (res.uiAction === 'DISPLAY_VIRTUAL_NUBAN_CARD' && res.fundingInstructions) {
        setActiveFundingInstructions(res.fundingInstructions);
        setFundingModalOpen(true);
        toast({
          message: 'Investment approved! Transfer the shortfall to complete execution.',
        });
      } else if (res.status === 'EXECUTED') {
        toast({
          message: `Successfully invested ${money(proposal.proposedAmount, proposal.currency)} into ${proposal.assetName}!`,
        });
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === 'KYC_REQUIRED' || err.data?.uiAction === 'OPEN_KYC_MODAL') {
          setKycModalOpen(true);
          return;
        }
      }
      toast({
        message: err instanceof Error ? err.message : 'Failed to approve proposal.',
        tone: 'error',
      });
    }
  };

  const handleExecuteAvailable = async () => {
    try {
      await executeAvailableMutation.mutateAsync({ id: proposal.id });
      toast({
        message: 'Available balance executed into investment!',
      });
    } catch (err: unknown) {
      toast({
        message: err instanceof Error ? err.message : 'Execution failed.',
        tone: 'error',
      });
    }
  };

  const handleReject = async () => {
    try {
      await rejectMutation.mutateAsync({ id: proposal.id });
      toast({ message: 'Investment proposal declined.' });
    } catch (err: unknown) {
      toast({
        message: err instanceof Error ? err.message : 'Failed to decline proposal.',
        tone: 'error',
      });
    }
  };

  const statusBadge = () => {
    switch (proposal.status) {
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
            <Clock className="size-3" /> Awaiting Approval
          </span>
        );
      case 'APPROVED_AWAITING_FUNDS':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-semibold text-warning-text">
            <Flame className="size-3" /> Awaiting Transfer
          </span>
        );
      case 'PARTIALLY_FUNDED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary">
            <Zap className="size-3" /> Partially Funded
          </span>
        );
      case 'EXECUTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-good/15 px-2.5 py-0.5 text-xs font-semibold text-good-text">
            <CheckCircle2 className="size-3" /> Executed & Active
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-critical/10 px-2.5 py-0.5 text-xs font-medium text-critical">
            <XCircle className="size-3" /> Declined
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-muted">
            <Clock className="size-3" /> Expired (72h)
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-ink-2">
            {proposal.status}
          </span>
        );
    }
  };

  return (
    <>
      <div
        className={clsx(
          'group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-xs transition-all hover:border-line/80 hover:shadow-sm',
          className,
        )}
      >
        <div>
          {/* Header & Badges */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                {proposal.assetType === 'mutual_fund' ? 'Mutual Fund' : 'Treasury Bill'} · {proposal.assetCode}
              </span>
              <h3 className="mt-0.5 text-base font-bold text-ink sm:text-lg">
                {proposal.assetName}
              </h3>
            </div>
            {statusBadge()}
          </div>

          {/* Key Metrics Grid */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl bg-surface-2/60 p-2.5">
              <span className="text-[11px] font-medium text-muted">Proposed Amount</span>
              <p className="font-financial mt-0.5 text-sm font-bold text-ink sm:text-base">
                {money(proposal.proposedAmount, proposal.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-surface-2/60 p-2.5">
              <span className="text-[11px] font-medium text-muted">Projected Yield</span>
              <p className="font-financial mt-0.5 text-sm font-bold text-good-text sm:text-base">
                {proposal.projectedYieldPct}% APY
              </p>
            </div>
            <div className="rounded-xl bg-surface-2/60 p-2.5">
              <span className="text-[11px] font-medium text-muted">Duration</span>
              <p className="font-financial mt-0.5 text-sm font-semibold text-ink sm:text-base">
                {proposal.durationDays} Days
              </p>
            </div>
            <div className="rounded-xl bg-surface-2/60 p-2.5">
              <span className="text-[11px] font-medium text-muted">Projected Returns</span>
              <p className="font-financial mt-0.5 text-sm font-bold text-primary sm:text-base">
                +{money(proposal.projectedReturnAmount, proposal.currency)}
              </p>
            </div>
          </div>

          {/* Rationale & Funding Source */}
          {proposal.rationaleSummary && (
            <p className="mt-3.5 text-xs leading-relaxed text-ink-2 line-clamp-2">
              <span className="font-semibold text-ink">Strategy: </span>
              {proposal.rationaleSummary}
            </p>
          )}

          {/* Execution details if completed */}
          {isExecuted && proposal.executionRef && (
            <div className="mt-3 flex items-center justify-between rounded-xl bg-good/5 px-3 py-2 text-xs text-good-text">
              <span className="font-semibold">Verified Receipt:</span>
              <span className="font-financial font-semibold">{proposal.executionRef}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-4">
          <button
            type="button"
            onClick={() => onOpenDetails?.(proposal)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink transition-colors"
          >
            <span>Full Details & Simulation</span>
            <ArrowRight className="size-3" />
          </button>

          <div className="flex items-center gap-2">
            {isPending && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleReject}
                  loading={rejectMutation.isPending}
                  disabled={approveMutation.isPending}
                >
                  Decline
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleApprove}
                  loading={approveMutation.isPending}
                  disabled={rejectMutation.isPending}
                  icon={<ShieldCheck className="size-3.5" />}
                >
                  Approve & Invest
                </Button>
              </>
            )}

            {proposal.status === 'EXPIRED' && (
              <a
                href={`/assistant?prompt=${encodeURIComponent('Please generate a fresh investment proposal for my surplus')}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2/80 transition-colors"
              >
                Request Fresh Proposal
              </a>
            )}

            {isAwaitingFunds && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setFundingModalOpen(true)}
                icon={<PiggyBank className="size-3.5" />}
              >
                View Virtual NUBAN
              </Button>
            )}

            {isPartiallyFunded && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setFundingModalOpen(true)}
                >
                  Top Up
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleExecuteAvailable}
                  loading={executeAvailableMutation.isPending}
                  icon={<Zap className="size-3.5" />}
                >
                  Execute Available ({money(walletBalance, proposal.currency)})
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* KYC Modal */}
      <KycVerificationModal
        open={kycModalOpen}
        onClose={() => setKycModalOpen(false)}
        onSuccess={() => {
          // Re-trigger approval after KYC completes successfully
          void handleApprove();
        }}
      />

      {/* Virtual NUBAN Funding Instructions Modal */}
      <Modal
        open={fundingModalOpen}
        onClose={() => setFundingModalOpen(false)}
        title="Fund Your Investment via Virtual NUBAN"
        width="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            Cowrywise Embed requires funds in your dedicated custodian account before executing orders.
          </p>

          <VirtualNubanCard
            fundingInstructions={
              activeFundingInstructions || {
                bankName: 'Wema Bank (Cowrywise Custodian)',
                accountNumber: '9012345678',
                accountName: 'CW-Ledja Investor',
                requiredAmount: proposal.proposedAmount,
                currentWalletBalance: walletBalance,
                shortfallAmount: Math.max(0, proposal.proposedAmount - walletBalance),
                currency: proposal.currency,
                note: 'Transfer the required amount to your dedicated investment NUBAN. Your investment will trigger automatically upon deposit confirmation.',
              }
            }
          />

          <div className="flex justify-end pt-2">
            <Button variant="primary" onClick={() => setFundingModalOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
