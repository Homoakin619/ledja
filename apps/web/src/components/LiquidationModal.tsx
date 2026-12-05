import { Clock, X } from 'lucide-react';
import { useState } from 'react';
import type { HoldingItem } from './HoldingsTable';
import { Money } from './Money';

export function LiquidationModal({
  open,
  onClose,
  holding,
  onConfirm,
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  holding: HoldingItem | null;
  onConfirm: () => Promise<void>;
  loading?: boolean;
}) {
  const [acknowledged, setAcknowledged] = useState(false);

  if (!open || !holding) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in"
    >
      <div className="w-full max-w-lg rounded-2xl bg-surface border border-line shadow-overlay p-6 flex flex-col gap-5">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold text-ink">
              Liquidate {holding.assetName}
            </h3>
            <p className="text-xs text-ink-3 mt-0.5">
              Redemption from Cowrywise Trustees custodian
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-ink-3 hover:text-ink hover:bg-surface-raised cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Amount & Summary Box */}
        <div className="p-4 rounded-xl bg-surface-raised/50 border border-line flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-3">Estimated liquidation amount</span>
            <Money
              amount={holding.currentValue}
              size="lg"
              className="text-xl font-bold text-ink"
            />
          </div>

          <div className="flex items-center justify-between text-xs pt-2 border-t border-line/60">
            <span className="text-ink-3">Principal invested</span>
            <Money amount={holding.principal} size="sm" />
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-3">Accrued profits</span>
            <Money
              amount={holding.accruedReturns}
              size="sm"
              tone="positive"
              sign="always"
            />
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-3">Destination account</span>
            <span className="font-semibold text-ink">
              Cowrywise Virtual NUBAN Wallet
            </span>
          </div>
        </div>

        {/* Settlement timeline notice */}
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-accent-subtle/50 border border-accent/20 text-xs text-ink-2">
          <Clock className="size-4 text-accent shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-ink block">
              24-hour settlement window
            </span>
            <span className="text-ink-3 text-[11px] leading-relaxed mt-0.5 block">
              Units will be redeemed at today's close-of-business NAV and credited directly to your virtual NUBAN wallet within 24 business hours.
            </span>
          </div>
        </div>

        {/* Checkbox Acknowledgment */}
        <label className="flex items-start gap-2.5 text-xs text-ink cursor-pointer select-none">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-0.5 size-4 rounded border-line bg-surface text-brand focus:ring-brand accent-brand cursor-pointer"
          />
          <span className="leading-tight">
            I understand this settles within 24 business hours and will be credited to my wallet.
          </span>
        </label>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-xs font-medium text-ink-2 hover:bg-surface-raised cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!acknowledged || loading}
            onClick={() => void onConfirm()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-brand text-on-brand text-xs font-semibold hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
          >
            {loading ? 'Processing...' : 'Confirm liquidation'}
          </button>
        </div>
      </div>
    </div>
  );
}
