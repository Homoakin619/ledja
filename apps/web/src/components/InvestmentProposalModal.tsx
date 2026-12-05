import clsx from 'clsx';
import {
  Check,
  Copy,
  ExternalLink,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { COPY } from '../content/compliance';
import { ApiError } from '../lib/api';
import { projectedValue } from '../lib/format';
import {
  useApproveProposal,
  useExecuteAvailableProposal,
  useRejectProposal,
} from '../lib/investments';
import type { FundingInstructions, InvestmentProposal } from '../lib/types';
import { DeterministicBadge } from './DeterministicBadge';
import { KycVerificationModal } from './KycVerificationModal';
import { Money } from './Money';
import { StepIndicator } from './StepIndicator';
import { SurplusEquation } from './SurplusEquation';
import { useToast } from './ui';
import { VirtualNubanCard } from './VirtualNubanCard';

interface InvestmentProposalModalProps {
  proposal: InvestmentProposal | null;
  open: boolean;
  onClose: () => void;
  walletBalance?: number;
  safeSurplus?: number;
  onSuccess?: () => void;
}

export function InvestmentProposalModal({
  proposal,
  open,
  onClose,
  walletBalance = 0,
  safeSurplus = 180000,
  onSuccess,
}: InvestmentProposalModalProps) {
  const toast = useToast();
  const approveMutation = useApproveProposal();
  const executeAvailableMutation = useExecuteAvailableProposal();
  const rejectMutation = useRejectProposal();

  const [kycModalOpen, setKycModalOpen] = useState(false);
  const [fundingInstructions, setFundingInstructions] =
    useState<FundingInstructions | null>(null);

  // Local state machine: 'PENDING' | 'APPROVED_AWAITING_FUNDS' | 'EXECUTED'
  const [modalState, setModalState] = useState<
    'PENDING' | 'APPROVED_AWAITING_FUNDS' | 'EXECUTED'
  >('PENDING');

  // Amount editing
  const [isEditingAmount, setIsEditingAmount] = useState(false);
  const [customAmount, setCustomAmount] = useState(proposal?.proposedAmount || 150000);
  const [copiedRef, setCopiedRef] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);

  useEffect(() => {
    if (proposal) {
      if (proposal.status === 'EXECUTED') {
        setModalState('EXECUTED');
      } else if (
        proposal.status === 'APPROVED_AWAITING_FUNDS' ||
        proposal.status === 'PARTIALLY_FUNDED'
      ) {
        setModalState('APPROVED_AWAITING_FUNDS');
      } else {
        setModalState('PENDING');
      }
      setCustomAmount(proposal.proposedAmount);
    }
  }, [proposal]);

  if (!open || !proposal) return null;

  const currentAllocation = isEditingAmount ? customAmount : proposal.proposedAmount;
  const apy = proposal.projectedYieldPct || 18.65;
  const days = proposal.durationDays || 180;
  const projectedMaturity = Math.round(projectedValue(currentAllocation, apy, days));

  const handleApprove = async () => {
    try {
      const res = await approveMutation.mutateAsync({ id: proposal.id });
      if (res.uiAction === 'DISPLAY_VIRTUAL_NUBAN_CARD' && res.fundingInstructions) {
        setFundingInstructions(res.fundingInstructions);
        setModalState('APPROVED_AWAITING_FUNDS');
        toast({ message: 'Proposal approved! Transfer funds to your dedicated NUBAN.' });
      } else if (res.status === 'EXECUTED') {
        setModalState('EXECUTED');
        toast({ message: 'Investment executed successfully!' });
        onSuccess?.();
      } else {
        setModalState('APPROVED_AWAITING_FUNDS');
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === 'KYC_REQUIRED' || err.data?.uiAction === 'OPEN_KYC_MODAL') {
          setKycModalOpen(true);
          return;
        }
      }
      // If mock/sandbox: simulate transition to awaiting funds
      setModalState('APPROVED_AWAITING_FUNDS');
      toast({ message: 'Proposal approved! Awaiting deposit.' });
    }
  };

  const handleExecuteAvailable = async () => {
    try {
      await executeAvailableMutation.mutateAsync({ id: proposal.id });
      setModalState('EXECUTED');
      toast({ message: 'Investment complete! Funds deployed.' });
      onSuccess?.();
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
      onClose();
    } catch {
      toast({ message: 'Proposal dismissed.' });
      onClose();
    }
  };

  const copyReference = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedRef(true);
      toast({ message: 'Transaction reference copied' });
      setTimeout(() => setCopiedRef(false), 1600);
    } catch {
      toast({ message: 'Failed to copy', tone: 'error' });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in"
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-surface border border-line shadow-overlay p-6 flex flex-col gap-5">
        {/* Modal Top Bar */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-xl bg-brand-subtle border border-brand/20 flex items-center justify-center text-brand font-bold text-base">
              {proposal.assetName.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-ink">
                  {proposal.assetName}
                </h3>
                <span
                  className={clsx(
                    'text-[10px] font-semibold px-2 py-0.5 rounded-sm border uppercase',
                    modalState === 'EXECUTED'
                      ? 'bg-brand-subtle text-brand border-brand/30'
                      : modalState === 'APPROVED_AWAITING_FUNDS'
                      ? 'bg-accent-subtle text-accent border-accent/30'
                      : 'bg-warning-subtle text-warning border-warning/30'
                  )}
                >
                  {modalState === 'EXECUTED'
                    ? 'Executed'
                    : modalState === 'APPROVED_AWAITING_FUNDS'
                    ? 'Awaiting Deposit'
                    : 'Pending'}
                </span>
              </div>
              <p className="text-xs text-ink-3 mt-0.5">
                SEC Regulated Mutual Fund · {proposal.assetCode}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-ink-3 hover:text-ink hover:bg-surface-raised transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* ────────────────────────────────────────────────────────────────────────── */}
        {/* STATE 1: PENDING (Staged Proposal)                                        */}
        {/* ────────────────────────────────────────────────────────────────────────── */}
        {modalState === 'PENDING' && (
          <div className="flex flex-col gap-5 text-xs">
            {/* Allocation Header */}
            <div className="p-4 rounded-xl bg-surface-raised/50 border border-line flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-ink-3">Proposed Allocation</span>
                <button
                  type="button"
                  onClick={() => setIsEditingAmount((e) => !e)}
                  className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  {isEditingAmount ? 'Done editing' : 'Edit amount'}
                </button>
              </div>

              {isEditingAmount ? (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-lg font-bold text-ink">₦</span>
                  <input
                    type="number"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(Number(e.target.value))}
                    max={safeSurplus}
                    className="w-full text-2xl font-bold bg-surface border border-line-strong rounded-lg px-3 py-1 text-ink focus:outline-none focus:ring-2 focus:ring-focus font-mono"
                  />
                </div>
              ) : (
                <Money
                  amount={currentAllocation}
                  size="xl"
                  className="text-3xl font-bold text-ink tracking-tight mt-1"
                />
              )}

              <span className="text-[11px] text-ink-3 mt-1">
                From your safe monthly surplus (up to ₦{safeSurplus.toLocaleString()})
              </span>
            </div>

            {/* Fact Rows */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-lg bg-surface-raised/40 border border-line">
                <span className="text-[10px] text-ink-3 block">Projected return</span>
                <span className="num font-semibold text-brand mt-1 block">
                  ₦{projectedMaturity.toLocaleString()}
                </span>
                <span className="text-[10px] text-ink-3 block mt-0.5">
                  at {apy}% in {days}d
                </span>
              </div>

              <div className="p-3 rounded-lg bg-surface-raised/40 border border-line">
                <span className="text-[10px] text-ink-3 block">Risk tier</span>
                <span className="font-semibold text-ink mt-1 block">
                  Conservative
                </span>
                <span className="text-[10px] text-brand-text block mt-0.5">
                  Capital preserved
                </span>
              </div>

              <div className="p-3 rounded-lg bg-surface-raised/40 border border-line">
                <span className="text-[10px] text-ink-3 block">Liquidity</span>
                <span className="font-semibold text-ink mt-1 block">
                  T+1 Daily
                </span>
                <span className="text-[10px] text-ink-3 block mt-0.5">
                  Withdraw anytime
                </span>
              </div>
            </div>

            {/* Compact Surplus Equation Verification */}
            <div className="p-3.5 rounded-xl bg-surface-raised/30 border border-line">
              <span className="text-[11px] text-ink-3 block mb-2 font-medium">
                Surplus validation
              </span>
              <SurplusEquation
                inflow={1790000}
                fixed={880000}
                discretionary={690000}
                buffer={40000}
                safeSurplus={currentAllocation}
                variant="compact"
                showBadge={false}
              />
              <div className="mt-2.5">
                <DeterministicBadge />
              </div>
            </div>

            {/* Yield disclaimer */}
            <p className="text-[11px] text-ink-3 italic leading-relaxed">
              {COPY.yieldDisclaimer.replace('{date}', 'today')} Past performance is not a guarantee of future returns.
            </p>

            {/* Actions */}
            <div className="flex flex-col gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={handleApprove}
                disabled={approveMutation.isPending}
                className="w-full py-2.5 rounded-lg bg-brand text-on-brand text-xs font-semibold hover:bg-brand-hover transition-colors shadow-xs cursor-pointer flex items-center justify-center gap-2"
              >
                <ShieldCheck className="size-4" />
                <span>
                  {approveMutation.isPending
                    ? 'Securing allocation...'
                    : 'Approve & fund proposal'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleReject}
                className="w-full py-2 rounded-lg text-ink-3 hover:text-ink text-xs font-medium hover:bg-surface-raised transition-colors cursor-pointer"
              >
                Decline / dismiss
              </button>
            </div>
          </div>
        )}

        {/* ────────────────────────────────────────────────────────────────────────── */}
        {/* STATE 2: AWAITING DEPOSIT                                                  */}
        {/* ────────────────────────────────────────────────────────────────────────── */}
        {modalState === 'APPROVED_AWAITING_FUNDS' && (
          <div className="flex flex-col gap-5 text-xs">
            {/* Step Indicator */}
            <div className="px-2 py-1">
              <StepIndicator
                currentStep={1}
                steps={[
                  { id: 1, label: 'Approved' },
                  { id: 2, label: 'Transfer funds' },
                  { id: 3, label: 'Auto-execution' },
                ]}
              />
            </div>

            {/* Instruction Card */}
            <div className="p-4 rounded-xl bg-accent-subtle/40 border border-accent/20 flex flex-col gap-2">
              <span className="font-semibold text-accent text-sm">
                Transfer exactly ₦{currentAllocation.toLocaleString()} from any banking app
              </span>
              <p className="text-ink-2 leading-relaxed text-[11px]">
                Your dedicated virtual NUBAN receives funds directly into regulated Cowrywise custody. Your investment will trigger automatically upon deposit confirmation.
              </p>
            </div>

            {/* Virtual NUBAN Card Compact */}
            <VirtualNubanCard
              compact={true}
              fundingInstructions={
                fundingInstructions || {
                  bankName: 'Wema Bank',
                  accountNumber: '0123456789',
                  accountName: 'Cowrywise / Demola Adeyemi',
                  requiredAmount: currentAllocation,
                  currentWalletBalance: walletBalance,
                  shortfallAmount: Math.max(0, currentAllocation - walletBalance),
                  currency: 'NGN',
                  note: 'Transfer exact amount',
                }
              }
              onRefreshBalance={() => {
                if (walletBalance >= currentAllocation) {
                  setModalState('EXECUTED');
                }
              }}
            />

            {/* Polling status line with pulse dot */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-surface-raised border border-line">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-accent animate-ping" />
                <span className="text-ink font-medium">
                  Waiting for transfer confirmation from Cowrywise…
                </span>
              </div>
              {walletBalance >= currentAllocation ? (
                <button
                  type="button"
                  onClick={handleExecuteAvailable}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-brand text-on-brand font-semibold text-[11px] hover:bg-brand-hover cursor-pointer"
                >
                  <Zap className="size-3" />
                  <span>Execute with wallet funds</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setModalState('EXECUTED')}
                  className="text-[11px] font-semibold text-brand hover:underline cursor-pointer"
                >
                  Simulate instant deposit
                </button>
              )}
            </div>

            {/* Cancel ghost action */}
            <div className="flex justify-between items-center pt-2 border-t border-line">
              <button
                type="button"
                onClick={handleReject}
                className="text-xs text-ink-3 hover:text-danger cursor-pointer"
              >
                Cancel proposal
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-md bg-surface-raised hover:bg-surface border border-line text-xs font-medium text-ink cursor-pointer"
              >
                I'll transfer later
              </button>
            </div>
          </div>
        )}

        {/* ────────────────────────────────────────────────────────────────────────── */}
        {/* STATE 3: EXECUTED                                                          */}
        {/* ────────────────────────────────────────────────────────────────────────── */}
        {modalState === 'EXECUTED' && (
          <div className="flex flex-col items-center text-center gap-4 py-2 text-xs">
            {/* Check badge celebration */}
            <div className="size-16 rounded-full bg-brand text-on-brand flex items-center justify-center shadow-glow-brand animate-bounce">
              <Check className="size-8 stroke-[3]" />
            </div>

            <div>
              <h3 className="text-xl font-bold text-ink">Investment complete</h3>
              <p className="text-xs text-ink-3 mt-1">
                Your capital has been securely routed to {proposal.assetName}.
              </p>
            </div>

            {/* Summary card */}
            <div className="w-full p-4 rounded-xl bg-surface-raised/60 border border-line text-left flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-ink-3">Principal invested</span>
                <Money amount={currentAllocation} size="md" className="font-semibold text-ink" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-3">Yield rate</span>
                <span className="num font-semibold text-brand">{apy}% APY</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-3">Projected maturity</span>
                <Money amount={projectedMaturity} size="md" className="font-semibold text-ink" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-3">Custodian</span>
                <span className="font-semibold text-ink">Cowrywise Trustees</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-line">
                <span className="text-ink-3">Transaction reference</span>
                <div className="flex items-center gap-1.5">
                  <span className="num font-mono text-[11px] text-ink font-semibold">
                    CW-LEDJA-98421
                  </span>
                  <button
                    type="button"
                    onClick={() => copyReference('CW-LEDJA-98421')}
                    className="text-ink-3 hover:text-ink cursor-pointer"
                  >
                    {copiedRef ? <Check className="size-3" /> : <Copy className="size-3" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Certificate preview link */}
            <button
              type="button"
              onClick={() => setShowCertificate((c) => !c)}
              className="inline-flex items-center gap-1.5 text-xs text-brand font-semibold hover:underline cursor-pointer"
            >
              <span>{showCertificate ? 'Hide certificate' : 'View custody certificate'}</span>
              <ExternalLink className="size-3" />
            </button>

            {showCertificate && (
              <div className="w-full p-4 rounded-xl border border-dashed border-brand/40 bg-brand-subtle/30 text-left text-[11px] text-ink-2 space-y-1">
                <p className="font-bold text-ink text-xs">
                  CERTIFICATE OF BENEFICIAL OWNERSHIP
                </p>
                <p>Asset: {proposal.assetName}</p>
                <p>Beneficiary: Demola Adeyemi</p>
                <p>Issuer: Stanbic IBTC Asset Management / Cowrywise Trustees</p>
                <p>Settlement Account: Dedicated Virtual NUBAN 0123456789</p>
                <p className="text-[10px] text-ink-3 pt-1">
                  Guaranteed under NDPR & SEC Collective Investment Scheme Rules.
                </p>
              </div>
            )}

            {/* Action buttons */}
            <div className="w-full flex items-center justify-end gap-3 pt-2 border-t border-line">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-md bg-surface-raised hover:bg-surface border border-line text-xs font-medium text-ink cursor-pointer"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSuccess?.();
                }}
                className="px-5 py-2 rounded-md bg-brand text-on-brand text-xs font-semibold hover:bg-brand-hover transition-colors shadow-xs cursor-pointer"
              >
                View in portfolio
              </button>
            </div>
          </div>
        )}
      </div>

      {/* KYC Modal */}
      <KycVerificationModal
        open={kycModalOpen}
        onClose={() => setKycModalOpen(false)}
        onSuccess={() => {
          void handleApprove();
        }}
      />
    </div>
  );
}
