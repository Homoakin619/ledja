import clsx from 'clsx';
import { ExternalLink, Lock } from 'lucide-react';
import { Money } from './Money';

export interface AssetDetails {
  code: string;
  name: string;
  issuer: string;
  regulator: string;
  riskTier: 'Conservative' | 'Moderate' | 'Aggressive';
  apy: number;
  minHold: string | number;
  payout: string;
  lockIn: string;
  asOfDate?: string;
  factsheetUrl?: string;
  isGated?: boolean;
  gateReason?: string;
}

export function AssetCard({
  asset,
  onInvest,
  onViewDetails,
  className,
}: {
  asset: AssetDetails;
  onInvest: (asset: AssetDetails) => void;
  onViewDetails?: (asset: AssetDetails) => void;
  className?: string;
}) {
  const riskBadge = {
    Conservative: {
      label: 'Conservative · Low risk',
      className: 'bg-brand-subtle text-brand-text border-brand/20',
    },
    Moderate: {
      label: 'Moderate · Balanced',
      className: 'bg-warning-subtle text-warning border-warning/20',
    },
    Aggressive: {
      label: 'Aggressive · Growth',
      className: 'bg-danger-subtle text-danger border-danger/20',
    },
  }[asset.riskTier];

  return (
    <div
      className={clsx(
        'relative flex flex-col justify-between rounded-2xl bg-surface border border-line p-5 transition-all hover:border-line-strong',
        asset.isGated && 'opacity-90 bg-surface/80',
        className
      )}
    >
      <div>
        {/* Top: Header, Issuer, Risk Badge */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-ink truncate" title={asset.name}>
              {asset.name}
            </h3>
            <p className="text-xs text-ink-3 mt-0.5">
              {asset.issuer} · {asset.regulator}
            </p>
          </div>

          <span
            className={clsx(
              'shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-sm border whitespace-nowrap',
              riskBadge.className
            )}
          >
            {riskBadge.label}
          </span>
        </div>

        {/* 2x2 Metric Grid */}
        <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface-raised/40 border border-line my-3">
          <div>
            <span className="text-[11px] text-ink-3 block">Indicative APY</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="num text-xl font-bold text-brand">
                {asset.apy.toFixed(2)}%
              </span>
              <span className="text-[11px] text-ink-3">APY</span>
            </div>
          </div>

          <div>
            <span className="text-[11px] text-ink-3 block">Payout schedule</span>
            <span className="text-xs font-semibold text-ink mt-1 block truncate">
              {asset.payout}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-ink-3 block">Minimum holding</span>
            <span className="text-xs font-semibold text-ink mt-1 block truncate">
              {typeof asset.minHold === 'number' ? (
                <Money amount={asset.minHold} size="sm" />
              ) : (
                asset.minHold
              )}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-ink-3 block">Lock-in / Liquidity</span>
            <span className="text-xs font-semibold text-ink mt-1 block truncate">
              {asset.lockIn}
            </span>
          </div>
        </div>

        {/* Footnote disclaimer */}
        <div className="flex items-center justify-between text-[11px] text-ink-3 pt-1">
          <span>As of {asset.asOfDate || 'today'}</span>
          {asset.factsheetUrl && (
            <a
              href={asset.factsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-ink-2 hover:text-brand transition-colors"
            >
              <span>Fund factsheet</span>
              <ExternalLink className="size-3" />
            </a>
          )}
        </div>
      </div>

      {/* Gated Alert if Runway Circuit Breaker triggered */}
      {asset.isGated && asset.gateReason && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-warning-subtle p-2.5 text-xs text-warning border border-warning/20">
          <Lock className="size-3.5 shrink-0 mt-0.5" />
          <span>{asset.gateReason}</span>
        </div>
      )}

      {/* Footer Buttons */}
      <div className="mt-4 pt-3.5 border-t border-line flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onViewDetails?.(asset)}
          className="text-xs font-medium text-ink-2 hover:text-ink px-3 py-1.5 rounded-md hover:bg-surface-raised transition-colors cursor-pointer"
        >
          View details
        </button>

        <button
          type="button"
          disabled={asset.isGated}
          onClick={() => onInvest(asset)}
          className={clsx(
            'inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-md transition-all cursor-pointer shadow-xs',
            asset.isGated
              ? 'bg-surface-raised text-ink-3 cursor-not-allowed opacity-60'
              : 'bg-brand text-on-brand hover:bg-brand-hover'
          )}
        >
          {asset.isGated ? <Lock className="size-3.5" /> : null}
          <span>Invest in fund</span>
        </button>
      </div>
    </div>
  );
}
