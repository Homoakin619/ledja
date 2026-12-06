import clsx from 'clsx';
import { ArrowLeftRight, Edit3, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Transaction } from '../lib/types';
import { BankLogo } from './BankLogo';
import { Money } from './Money';

export interface TransactionRowProps {
  transaction: Transaction;
  accountName?: string;
  currency?: string;
  selected?: boolean;
  onToggleSelect?: () => void;
  onOpenDetails?: () => void;
  onRecategorizeClick?: () => void;
  onDeleteClick?: () => void;
  className?: string;
}

export function TransactionRow({
  transaction,
  accountName = 'GTBank',
  currency = 'NGN',
  selected = false,
  onToggleSelect,
  onOpenDetails,
  onRecategorizeClick,
  onDeleteClick,
  className,
}: TransactionRowProps) {
  const [expanded, setExpanded] = useState(false);

  const isPositive = transaction.direction === 'INFLOW';
  const displayTitle = transaction.counterparty || transaction.narration;

  return (
    <div
      className={clsx(
        'group flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-raised/40 transition-colors border-b border-line select-none',
        selected && 'bg-surface-raised/70',
        className
      )}
    >
      {/* Left: Checkbox & Merchant Avatar */}
      <div className="flex items-center gap-3 min-w-0">
        {onToggleSelect && (
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggleSelect}
            className="size-4 rounded border-line bg-surface text-brand focus:ring-brand accent-brand cursor-pointer shrink-0"
            aria-label={`Select transaction ${transaction.narration}`}
          />
        )}

        <div className="shrink-0">
          <BankLogo
            nameOrInstitution={transaction.counterparty || accountName || transaction.narration}
            size="md"
          />
        </div>

        {/* Center: Cleaned Counterparty & Raw Narration */}
        <div
          onClick={onOpenDetails}
          className="min-w-0 cursor-pointer flex flex-col justify-center"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-ink truncate group-hover:text-brand transition-colors">
              {displayTitle}
            </span>

            {transaction.isInternalInvestmentSweep && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-sm bg-brand-subtle text-brand border border-brand/20 shrink-0">
                <ArrowLeftRight className="size-3" />
                <span>Sweep</span>
              </span>
            )}

            {transaction.transferGroupId && !transaction.isInternalInvestmentSweep && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-surface-raised text-ink-2 shrink-0 border border-line">
                <ArrowLeftRight className="size-2.5" />
                <span>Transfer</span>
              </span>
            )}
          </div>

          <div
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((x) => !x);
            }}
            className="flex items-center gap-1.5 mt-0.5"
            title="Click to view full bank narration"
          >
            <span
              className={clsx(
                'num font-mono text-[11px] text-ink-3 hover:text-ink transition-colors',
                !expanded && 'truncate max-w-xs sm:max-w-md'
              )}
            >
              {transaction.narration}
            </span>
          </div>
        </div>
      </div>

      {/* Right Cluster: Category, Amount, Account Chip, Actions */}
      <div className="flex items-center gap-3.5 shrink-0">
        {/* Category Badge (Clickable to recategorize) */}
        <button
          type="button"
          onClick={onRecategorizeClick}
          title="Click to recategorise & create rule"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-line hover:border-line-strong bg-surface-raised/40 hover:bg-surface text-ink-2 hover:text-ink transition-all cursor-pointer"
        >
          <span
            className="size-1.5 rounded-full shrink-0"
            style={{ background: transaction.category?.color || 'var(--c-accent)' }}
          />
          <span className="max-w-[110px] truncate">
            {transaction.category?.name || 'Uncategorised'}
          </span>
          {transaction.autoCategorized && (
            <span title="Auto-categorised" className="inline-flex items-center">
              <Sparkles className="size-3 text-accent shrink-0 ml-0.5" />
            </span>
          )}
        </button>

        {/* Account Chip */}
        <span className="hidden md:inline-block text-[11px] text-ink-3 px-2 py-0.5 rounded bg-surface-raised border border-line max-w-[90px] truncate">
          {accountName}
        </span>

        {/* Amount */}
        <div className="text-right min-w-[110px]">
          <Money
            amount={isPositive ? transaction.amount : -transaction.amount}
            size="md"
            tone={isPositive ? 'positive' : 'neutral'}
            sign={isPositive ? 'always' : 'auto'}
            currency={currency}
            className="font-semibold"
          />
        </div>

        {/* Hover Action Menu */}
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {onRecategorizeClick && (
            <button
              type="button"
              onClick={onRecategorizeClick}
              title="Recategorise"
              className="p-1 rounded text-ink-3 hover:text-ink hover:bg-surface-raised transition-colors cursor-pointer"
            >
              <Edit3 className="size-3.5" />
            </button>
          )}

          {onDeleteClick && (
            <button
              type="button"
              onClick={onDeleteClick}
              title="Delete transaction"
              className="p-1 rounded text-ink-3 hover:text-danger hover:bg-surface-raised transition-colors cursor-pointer"
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
