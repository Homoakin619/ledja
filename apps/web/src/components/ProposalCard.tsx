import clsx from 'clsx';
import { ArrowRight, Flame, PiggyBank, Sparkles } from 'lucide-react';
import { money } from '../lib/format';
import type { InvestmentProposal } from '../lib/types';
import { Button } from './ui';

export interface ProposalCardProps {
  proposal: InvestmentProposal;
  variant?: 'inline' | 'full';
  onReview?: (proposal: InvestmentProposal) => void;
  className?: string;
}

export function ProposalCard({
  proposal,
  variant = 'inline',
  onReview,
  className,
}: ProposalCardProps) {
  const isAwaitingFunds =
    proposal.status === 'APPROVED_AWAITING_FUNDS' || proposal.status === 'PARTIALLY_FUNDED';

  if (variant === 'inline') {
    return (
      <div
        className={clsx(
          'flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-brand/30 bg-surface-raised/80 transition-all select-none shadow-xs',
          className
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-brand border border-brand/20">
            {isAwaitingFunds ? <Flame className="size-4.5" /> : <PiggyBank className="size-4.5" />}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-ink truncate">
                {proposal.assetName}
              </span>
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-good/15 text-good-text border border-good/20 shrink-0">
                {proposal.projectedYieldPct}% APY
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-ink-3 mt-0.5">
              <span>Proposed:</span>
              <strong className="num text-ink font-semibold">
                {money(proposal.proposedAmount, proposal.currency)}
              </strong>
              <span>•</span>
              <span>{proposal.durationDays} days</span>
            </div>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          <Button
            size="sm"
            variant="primary"
            onClick={() => onReview?.(proposal)}
            icon={<Sparkles className="size-3.5" />}
          >
            Review Proposal
          </Button>
        </div>
      </div>
    );
  }

  // Full variant
  return (
    <div
      className={clsx(
        'rounded-2xl border border-line bg-surface p-5 shadow-xs space-y-4',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-ink-3">
            {proposal.assetType === 'mutual_fund' ? 'Mutual Fund' : 'Treasury Bill'} · {proposal.assetCode}
          </span>
          <h4 className="text-base font-bold text-ink mt-0.5">{proposal.assetName}</h4>
        </div>
        <span className="num font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-good/15 text-good-text border border-good/20">
          {proposal.projectedYieldPct}% APY
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
        <div className="rounded-xl bg-surface-raised p-2.5 border border-line">
          <span className="text-ink-3 text-[11px]">Proposed</span>
          <div className="num font-bold text-ink text-sm mt-0.5">
            {money(proposal.proposedAmount, proposal.currency)}
          </div>
        </div>
        <div className="rounded-xl bg-surface-raised p-2.5 border border-line">
          <span className="text-ink-3 text-[11px]">Duration</span>
          <div className="num font-bold text-ink text-sm mt-0.5">{proposal.durationDays} Days</div>
        </div>
        <div className="rounded-xl bg-surface-raised p-2.5 border border-line col-span-2 sm:col-span-1">
          <span className="text-ink-3 text-[11px]">Est. Return</span>
          <div className="num font-bold text-brand text-sm mt-0.5">
            +{money(proposal.projectedReturnAmount, proposal.currency)}
          </div>
        </div>
      </div>

      {proposal.rationaleSummary && (
        <p className="text-xs text-ink-2 leading-relaxed bg-surface-raised/40 p-2.5 rounded-lg border border-line">
          {proposal.rationaleSummary}
        </p>
      )}

      <div className="pt-2 flex justify-end">
        <Button
          size="sm"
          variant="primary"
          onClick={() => onReview?.(proposal)}
          icon={<ArrowRight className="size-3.5" />}
        >
          Review & Execute
        </Button>
      </div>
    </div>
  );
}
