import clsx from 'clsx';
import { Money } from './Money';
import { DeterministicBadge } from './DeterministicBadge';

export interface SurplusEquationProps {
  inflow: number;
  fixed: number;
  discretionary: number;
  buffer: number;
  safeSurplus: number;
  currency?: string;
  variant?: 'full' | 'compact' | 'inline';
  showBadge?: boolean;
  className?: string;
}

export function SurplusEquation({
  inflow,
  fixed,
  discretionary,
  buffer,
  safeSurplus,
  currency = 'NGN',
  variant = 'compact',
  showBadge = true,
  className,
}: SurplusEquationProps) {
  // Proportions relative to total inflow
  const baseInflow = Math.max(1, inflow);
  const fixedPct = Math.min(100, Math.max(0, (fixed / baseInflow) * 100));
  const discPct = Math.min(100 - fixedPct, Math.max(0, (discretionary / baseInflow) * 100));
  const bufferPct = Math.min(100 - fixedPct - discPct, Math.max(0, (buffer / baseInflow) * 100));
  const surplusPct = Math.max(0, 100 - fixedPct - discPct - bufferPct);

  if (variant === 'inline') {
    return (
      <div className={clsx('flex flex-wrap items-center gap-2 text-xs', className)}>
        <span className="text-ink-2">Inflow <Money amount={inflow} size="sm" currency={currency} /></span>
        <span className="text-ink-3">− Fixed <Money amount={fixed} size="sm" currency={currency} /></span>
        <span className="text-ink-3">− Disc <Money amount={discretionary} size="sm" currency={currency} /></span>
        <span className="text-amber">− Buffer <Money amount={buffer} size="sm" currency={currency} /></span>
        <span className="font-semibold text-brand">= Surplus <Money amount={safeSurplus} size="sm" tone="brand" currency={currency} /></span>
      </div>
    );
  }

  return (
    <div className={clsx('w-full flex flex-col gap-4', className)}>
      {/* Proportional Segmented Bar */}
      <div
        className="w-full h-3 rounded-full bg-surface-2/60 overflow-hidden flex items-stretch p-0.5 gap-1"
        role="progressbar"
        aria-label="Surplus allocation equation breakdown"
      >
        {fixedPct > 0 && (
          <div
            style={{ width: `${fixedPct}%` }}
            title={`Fixed expenses: ${fixedPct.toFixed(1)}%`}
            className="h-full rounded-sm bg-slate-500/70 dark:bg-slate-500/60 transition-[width] duration-500"
          />
        )}
        {discPct > 0 && (
          <div
            style={{ width: `${discPct}%` }}
            title={`Discretionary burn: ${discPct.toFixed(1)}%`}
            className="h-full rounded-sm bg-slate-400/70 dark:bg-slate-400/50 transition-[width] duration-500"
          />
        )}
        {bufferPct > 0 && (
          <div
            style={{ width: `${bufferPct}%` }}
            title={`Buffer (1σ): ${bufferPct.toFixed(1)}%`}
            className="h-full rounded-sm bg-amber-500/80 transition-[width] duration-500"
          />
        )}
        {surplusPct > 0 && (
          <div
            style={{ width: `${surplusPct}%` }}
            title={`Safe surplus: ${surplusPct.toFixed(1)}%`}
            className="h-full rounded-sm bg-brand shadow-glow-brand transition-[width] duration-500"
          />
        )}
      </div>

      {/* Label and Figure Columns */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-y-3 gap-x-2 text-xs">
        {/* Inflows */}
        <div className="flex flex-col">
          <span className="text-ink-3 text-[11px] font-medium">Inflows</span>
          <Money amount={inflow} size="md" currency={currency} className="font-semibold mt-0.5 text-ink" />
        </div>

        {/* Fixed Expenses */}
        <div className="flex flex-col">
          <span className="text-ink-3 text-[11px] font-medium flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-slate-500 shrink-0" aria-hidden />
            <span>− Fixed expenses</span>
          </span>
          <Money amount={fixed} size="md" currency={currency} className="font-semibold mt-0.5 text-ink" />
        </div>

        {/* Discretionary */}
        <div className="flex flex-col">
          <span className="text-ink-3 text-[11px] font-medium flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-slate-400 shrink-0" aria-hidden />
            <span>− Discretionary</span>
          </span>
          <Money amount={discretionary} size="md" currency={currency} className="font-semibold mt-0.5 text-ink" />
        </div>

        {/* Buffer (1σ) */}
        <div className="flex flex-col">
          <span className="text-amber-400 text-[11px] font-medium flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-amber-400 shrink-0" aria-hidden />
            <span>− Buffer (1σ)</span>
          </span>
          <Money amount={buffer} size="md" currency={currency} className="font-semibold mt-0.5 text-ink" />
        </div>

        {/* Safe Surplus */}
        <div className="flex flex-col">
          <span className="text-brand-text text-[11px] font-medium flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-brand shrink-0" aria-hidden />
            <span>= Safe surplus</span>
          </span>
          <Money amount={safeSurplus} size="md" tone="brand" currency={currency} className="font-semibold mt-0.5 text-brand" />
        </div>
      </div>

      {/* Deterministic Math Badge */}
      {showBadge && (
        <div className="mt-1">
          <DeterministicBadge />
        </div>
      )}
    </div>
  );
}
