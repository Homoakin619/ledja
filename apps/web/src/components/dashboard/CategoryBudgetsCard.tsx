import clsx from 'clsx';
import { ArrowUpRight, CheckCircle2, AlertTriangle, AlertOctagon } from 'lucide-react';
import { Link } from 'react-router';
import type { BudgetRow } from '../../lib/types';
import { Money } from '../Money';

const DEFAULT_MOCK_BUDGETS: BudgetRow[] = [
  {
    categoryId: '1',
    name: 'Food & Dining',
    color: '#F59E0B',
    limit: 450000,
    spent: 385000,
    remaining: 65000,
    pct: 0.855,
    projected: 490000,
    status: 'warning',
  },
  {
    categoryId: '2',
    name: 'Transport & Fuel',
    color: '#06B6D4',
    limit: 250000,
    spent: 180000,
    remaining: 70000,
    pct: 0.72,
    projected: 240000,
    status: 'ok',
  },
  {
    categoryId: '3',
    name: 'Personal & Shopping',
    color: '#EC4899',
    limit: 150000,
    spent: 165000,
    remaining: -15000,
    pct: 1.1,
    projected: 185000,
    status: 'over',
  },
  {
    categoryId: '4',
    name: 'Utilities & Internet',
    color: '#10B981',
    limit: 80000,
    spent: 45000,
    remaining: 35000,
    pct: 0.562,
    projected: 70000,
    status: 'ok',
  },
];

export function CategoryBudgetsCard({
  budgets,
  currency = 'NGN',
  className,
}: {
  budgets?: BudgetRow[];
  currency?: string;
  className?: string;
}) {
  const displayBudgets = budgets && budgets.length > 0 ? budgets.slice(0, 4) : DEFAULT_MOCK_BUDGETS;

  const totalLimit = displayBudgets.reduce((sum, b) => sum + b.limit, 0);
  const totalSpent = displayBudgets.reduce((sum, b) => sum + b.spent, 0);
  const totalPct = Math.min(100, Math.round((totalSpent / (totalLimit || 1)) * 100));

  return (
    <div
      className={clsx(
        'rounded-2xl bg-surface border border-line p-5 sm:p-6 flex flex-col justify-between transition-all',
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-semibold text-ink">Category budgets</h3>
          <p className="text-xs text-ink-3 mt-0.5">
            Spending velocity vs. monthly category targets
          </p>
        </div>

        <Link
          to="/budgets"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover transition-colors"
        >
          <span>Manage budgets</span>
          <ArrowUpRight className="size-3.5" />
        </Link>
      </div>

      {/* Aggregate Bar */}
      <div className="p-3 rounded-xl bg-surface-raised/40 border border-line mb-5 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-ink-2 font-medium">Monthly budget utilisation</span>
          <div className="flex items-center gap-1.5 font-semibold">
            <Money amount={totalSpent} size="sm" currency={currency} />
            <span className="text-ink-3">of</span>
            <Money amount={totalLimit} size="sm" currency={currency} />
            <span className="num text-ink-3 text-[11px] ml-1">({totalPct}%)</span>
          </div>
        </div>
        <div className="w-full h-2 rounded-full bg-surface-raised overflow-hidden">
          <div
            className={clsx(
              'h-full rounded-full transition-[width] duration-500',
              totalPct > 100
                ? 'bg-rose-500'
                : totalPct > 80
                ? 'bg-amber-500'
                : 'bg-brand'
            )}
            style={{ width: `${Math.min(100, totalPct)}%` }}
          />
        </div>
      </div>

      {/* Budget Rows */}
      <div className="space-y-4">
        {displayBudgets.map((b) => {
          const pctVal = Math.min(100, Math.max(0, (b.spent / b.limit) * 100));
          const projectedPct = Math.min(100, (b.projected / b.limit) * 100);

          let statusBadge = (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-sm bg-brand-subtle text-brand-text">
              <CheckCircle2 className="size-3" />
              <span>On track</span>
            </span>
          );
          let barColor = 'bg-brand';

          if (b.status === 'over') {
            statusBadge = (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-sm bg-rose-500/15 text-rose-400">
                <AlertOctagon className="size-3" />
                <span>Over budget</span>
              </span>
            );
            barColor = 'bg-rose-500';
          } else if (b.status === 'warning' || b.status === 'at_risk') {
            statusBadge = (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-sm bg-amber-500/15 text-amber-400">
                <AlertTriangle className="size-3" />
                <span>Near limit</span>
              </span>
            );
            barColor = 'bg-amber-500';
          }

          return (
            <div key={b.categoryId} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="size-2 rounded-full shrink-0"
                    style={{ background: b.color || 'var(--c-accent)' }}
                    aria-hidden
                  />
                  <span className="font-semibold text-ink">{b.name}</span>
                  {statusBadge}
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <Money amount={b.spent} size="sm" className="font-semibold text-ink" currency={currency} />
                  <span className="text-ink-3">/</span>
                  <Money amount={b.limit} size="sm" className="text-ink-3" currency={currency} />
                </div>
              </div>

              {/* Progress track with month-end projected marker */}
              <div className="relative w-full h-2 rounded-full bg-surface-raised overflow-hidden">
                <div
                  className={clsx('h-full rounded-full transition-[width] duration-500', barColor)}
                  style={{ width: `${pctVal}%` }}
                />
                {/* Projected spend indicator tick */}
                {projectedPct > 0 && projectedPct <= 100 && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-ink shadow-sm"
                    style={{ left: `${projectedPct}%` }}
                    title={`Projected at month-end: ₦${Math.round(b.projected).toLocaleString()}`}
                  />
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-ink-3">
                <span>
                  {b.remaining >= 0 ? (
                    <>
                      <Money amount={b.remaining} size="sm" className="text-brand-text font-medium" currency={currency} />
                      {' '}remaining
                    </>
                  ) : (
                    <>
                      <Money amount={Math.abs(b.remaining)} size="sm" className="text-rose-400 font-medium" currency={currency} />
                      {' '}over target
                    </>
                  )}
                </span>
                <span>
                  Tracking to{' '}
                  <span className="num font-medium text-ink">
                    ₦{Math.round(b.projected).toLocaleString()}
                  </span>{' '}
                  at month end
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
