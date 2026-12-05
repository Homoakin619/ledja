import clsx from 'clsx';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { COPY } from '../content/compliance';
import { money } from '../lib/format';
import { useSimulateFunding } from '../lib/investments';
import type { FundingInstructions, InvestmentProfile } from '../lib/types';
import { Money } from './Money';
import { useToast } from './ui';

interface VirtualNubanCardProps {
  profile?: Partial<InvestmentProfile> | null;
  fundingInstructions?: FundingInstructions | null;
  onRefreshBalance?: () => void;
  isRefreshing?: boolean;
  className?: string;
  compact?: boolean;
  showSimulateDevButton?: boolean;
}

export function VirtualNubanCard({
  profile,
  fundingInstructions,
  onRefreshBalance,
  isRefreshing,
  className,
  showSimulateDevButton = true,
}: VirtualNubanCardProps) {
  const toast = useToast();
  const simulateFunding = useSimulateFunding();
  const [copied, setCopied] = useState(false);
  const [copiedAmt, setCopiedAmt] = useState(false);
  const [hideAccountNumber, setHideAccountNumber] = useState(false);

  const rawAccountNumber =
    fundingInstructions?.accountNumber ||
    profile?.virtualNubanAccountNumber ||
    '0123456789';
  const bankName =
    fundingInstructions?.bankName ||
    profile?.virtualNubanBankName ||
    'Wema Bank';
  const accountName =
    fundingInstructions?.accountName ||
    profile?.virtualNubanAccountName ||
    'Cowrywise / Demola Adeyemi';

  const walletBalance =
    fundingInstructions?.currentWalletBalance ??
    profile?.cachedWalletBalanceNgn ??
    0;

  const shortfallAmount = fundingInstructions?.shortfallAmount ?? 0;
  const requiredAmount = fundingInstructions?.requiredAmount;

  // Grouped display format: "0123 456 789"
  const formattedAccount = rawAccountNumber
    .replace(/\s+/g, '')
    .replace(/(\d{4})(\d{3})(\d{3})/, '$1 $2 $3');

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(rawAccountNumber.replace(/\s+/g, ''));
      setCopied(true);
      toast({ message: 'Account number copied' });
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast({ message: 'Failed to copy account number', tone: 'error' });
    }
  };

  const copyAmount = async () => {
    if (!requiredAmount) return;
    try {
      await navigator.clipboard.writeText(String(requiredAmount));
      setCopiedAmt(true);
      toast({ message: `Amount ₦${requiredAmount.toLocaleString()} copied` });
      setTimeout(() => setCopiedAmt(false), 1600);
    } catch {
      toast({ message: 'Failed to copy amount', tone: 'error' });
    }
  };

  const handleSimulateTransfer = async () => {
    try {
      const amountToFund = shortfallAmount > 0 ? shortfallAmount : 180000;
      const res = await simulateFunding.mutateAsync({ amount: amountToFund });
      toast({
        message: `⚡ Simulated transfer of ${money(amountToFund, 'NGN')} confirmed! Auto-executed ${res.executedCount} proposals.`,
      });
      onRefreshBalance?.();
    } catch (err: unknown) {
      toast({
        message: err instanceof Error ? err.message : 'Simulated funding failed.',
        tone: 'error',
      });
    }
  };

  return (
    <div
      className={clsx(
        'relative overflow-hidden rounded-2xl border border-line bg-surface/80 backdrop-blur-xl p-5 shadow-xs transition-all flex flex-col justify-between',
        className
      )}
    >
      <div>
        {/* Header: Bank & Custody partner */}
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <div className="size-7 rounded-lg bg-surface-raised border border-line flex items-center justify-center text-xs font-bold text-ink">
              W
            </div>
            <div>
              <p className="text-xs font-semibold text-ink leading-tight">
                {bankName}
              </p>
              <p className="text-[11px] text-ink-3">Cowrywise Trustees</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHideAccountNumber((h) => !h)}
              title={hideAccountNumber ? 'Show account number' : 'Hide account number'}
              className="p-1 rounded text-ink-3 hover:text-ink hover:bg-surface-raised transition-colors cursor-pointer"
            >
              {hideAccountNumber ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
            {onRefreshBalance && (
              <button
                type="button"
                onClick={onRefreshBalance}
                title="Refresh wallet balance"
                className="p-1 rounded text-ink-3 hover:text-ink hover:bg-surface-raised transition-colors cursor-pointer"
              >
                <RefreshCw className={clsx('size-3.5', isRefreshing && 'animate-spin')} />
              </button>
            )}
          </div>
        </div>

        {/* Account Number & Copy */}
        <div className="mt-4">
          <span className="text-[11px] text-ink-3 block">Dedicated Virtual NUBAN</span>
          <div className="flex items-center justify-between mt-1">
            <span className="num text-xl sm:text-2xl font-bold tracking-wider text-ink">
              {hideAccountNumber ? '•••• ••• •••' : formattedAccount}
            </span>
            <button
              type="button"
              onClick={copyToClipboard}
              className={clsx(
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer',
                copied
                  ? 'bg-brand text-on-brand font-semibold shadow-2xs'
                  : 'bg-surface-raised hover:bg-surface border border-line text-ink'
              )}
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        {/* Beneficiary Name */}
        <div className="mt-3.5">
          <span className="text-[11px] text-ink-3 block">Beneficiary name</span>
          <span className="text-xs font-semibold text-ink mt-0.5 block truncate">
            {accountName}
          </span>
        </div>

        {/* Available Wallet Balance */}
        <div className="mt-4 pt-3.5 border-t border-line flex items-baseline justify-between">
          <div>
            <span className="text-[11px] text-ink-3 block">Available wallet balance</span>
            <Money amount={walletBalance} size="lg" className="text-xl font-bold text-ink mt-0.5" />
          </div>

          {requiredAmount && (
            <div className="text-right">
              <span className="text-[11px] text-ink-3 block">Required for proposal</span>
              <div className="flex items-center gap-1.5 justify-end">
                <Money amount={requiredAmount} size="sm" className="font-semibold text-brand" />
                <button
                  type="button"
                  onClick={copyAmount}
                  title="Copy exact amount"
                  className="text-ink-3 hover:text-brand"
                >
                  {copiedAmt ? <Check className="size-3" /> : <Copy className="size-3" />}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compliance custody strip at bottom */}
      <div className="mt-4 pt-3">
        <div className="rounded-lg bg-brand-subtle px-3 py-2 text-[11px] text-brand-text flex items-center gap-2 border border-brand/20">
          <ShieldCheck className="size-3.5 shrink-0 text-brand" />
          <span className="leading-tight">{COPY.custody}</span>
        </div>

        {showSimulateDevButton && (
          <button
            type="button"
            onClick={handleSimulateTransfer}
            className="mt-2.5 w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-dashed border-accent/40 text-accent hover:bg-accent-subtle text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <Zap className="size-3" />
            <span>Simulate NIP transfer (Sandbox)</span>
          </button>
        )}
      </div>
    </div>
  );
}
