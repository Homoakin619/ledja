import clsx from 'clsx';
import { Money } from './Money';

export interface AccountItem {
  id?: string;
  bank: string;
  name: string;
  last4?: string | null;
  balance: number;
  updated?: string;
  isStale?: boolean;
}

export function AccountCard({
  bank,
  name,
  last4,
  balance,
  updated = '2 hours ago',
  isStale = false,
}: AccountItem) {
  // Monogram computation
  const monogram =
    bank.toLowerCase().includes('gt')
      ? 'GT'
      : bank.toLowerCase().includes('zenith')
      ? 'ZB'
      : bank.toLowerCase().includes('opay')
      ? 'OP'
      : bank.toLowerCase().includes('cash')
      ? '₦'
      : bank.slice(0, 2).toUpperCase();

  return (
    <div className="flex flex-col justify-between p-4 rounded-xl bg-surface border border-line hover:border-line-strong transition-all">
      {/* Top: Monogram & Account Name */}
      <div className="flex items-center gap-3">
        <div className="size-8 rounded-lg bg-surface-raised border border-line flex items-center justify-center text-xs font-semibold text-ink-2 shrink-0">
          {monogram}
        </div>
        <div className="min-w-0 flex flex-col">
          <span className="text-xs font-semibold text-ink truncate">
            {bank} {name ? `· ${name}` : ''}
          </span>
          <span className="text-[11px] text-ink-3 tracking-wide">
            {last4 && last4 !== '—' ? `•••• ${last4}` : 'Manual'}
          </span>
        </div>
      </div>

      {/* Middle: Balance */}
      <div className="mt-4 mb-3">
        <Money
          amount={balance}
          size="lg"
          className="text-xl sm:text-2xl font-medium tracking-tight text-ink"
        />
      </div>

      {/* Bottom: Sync dot and freshness */}
      <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
        <span
          className={clsx(
            'size-1.5 rounded-full shrink-0',
            isStale ? 'bg-amber-500' : 'bg-accent'
          )}
          aria-hidden
        />
        <span>{updated.startsWith('Updated') ? updated : `Updated ${updated}`}</span>
      </div>
    </div>
  );
}
