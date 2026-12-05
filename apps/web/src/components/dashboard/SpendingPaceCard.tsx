import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { monthLabel } from '../../lib/format';
import { usePrivacy } from '../../lib/privacy';
import type { Insights } from '../../lib/types';
import { Money } from '../Money';

export interface CategoryItem {
  id: string | null;
  name: string;
  color?: string;
  amount: number;
  share: number; // 0 to 1
  changeVsAverage?: number | null;
}

const DEFAULT_MOCK_CATEGORIES: CategoryItem[] = [
  { id: '1', name: 'Food & Dining', color: '#F59E0B', amount: 385000, share: 0.255, changeVsAverage: 0.18 },
  { id: '2', name: 'Rent & Housing', color: '#06B6D4', amount: 450000, share: 0.298, changeVsAverage: 0.0 },
  { id: '3', name: 'Transport & Fuel', color: '#3B82F6', amount: 210000, share: 0.139, changeVsAverage: -0.05 },
  { id: '4', name: 'Subscriptions', color: '#EC4899', amount: 42000, share: 0.028, changeVsAverage: 0.22 },
  { id: '5', name: 'Family & Black Tax', color: '#8B5CF6', amount: 280000, share: 0.185, changeVsAverage: 0.08 },
];

const DEFAULT_MOCK_PACE = Array.from({ length: 30 }, (_, i) => {
  const day = i + 1;
  const thisMonthVal = day <= 21 ? Math.round(50000 * day * (1 + 0.05 * Math.sin(day / 2))) : null;
  const lastMonthVal = Math.round(48000 * day);
  return { day, thisMonth: thisMonthVal, lastMonth: lastMonthVal };
});

export function SpendingPaceCard({
  categories,
  pace,
  month = '2026-10',
  currency = 'NGN',
  className,
}: {
  categories?: Insights['categories'];
  pace?: Insights['pace'];
  month?: string;
  currency?: string;
  className?: string;
}) {
  const { hidden } = usePrivacy();
  const [activeTab, setActiveTab] = useState<'categories' | 'pace'>('categories');

  const displayCategories = useMemo(() => {
    if (categories && categories.length > 0) {
      return categories.slice(0, 5).map((c) => ({
        id: c.categoryId,
        name: c.name,
        color: c.color,
        amount: c.amount,
        share: c.share,
        changeVsAverage: c.changeVsAverage,
      }));
    }
    return DEFAULT_MOCK_CATEGORIES;
  }, [categories]);

  const maxCategoryAmount = Math.max(
    ...displayCategories.map((c) => c.amount),
    1
  );

  const displayPace = useMemo(() => {
    if (pace && pace.length > 0 && pace.some((p) => p.thisMonth !== null)) {
      return pace;
    }
    return DEFAULT_MOCK_PACE;
  }, [pace]);

  return (
    <div
      className={clsx(
        'rounded-2xl bg-surface border border-line p-5 sm:p-6 flex flex-col justify-between transition-all',
        className
      )}
    >
      {/* Header with Tab switcher */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-semibold text-ink">
            {activeTab === 'categories' ? 'Spending breakdown' : 'Spending velocity'}
          </h3>
          <p className="text-xs text-ink-3 mt-0.5">
            {activeTab === 'categories'
              ? `Top expense allocations for ${monthLabel(month)}`
              : 'Cumulative spend progression vs. last month'}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-surface-raised p-0.5 border border-line">
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={clsx(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'categories'
                ? 'bg-surface text-ink font-semibold shadow-2xs'
                : 'text-ink-2 hover:text-ink'
            )}
          >
            Categories
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pace')}
            className={clsx(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
              activeTab === 'pace'
                ? 'bg-surface text-ink font-semibold shadow-2xs'
                : 'text-ink-2 hover:text-ink'
            )}
          >
            Daily pace
          </button>
        </div>
      </div>

      {/* Tab 1: Categories List with Bars */}
      {activeTab === 'categories' && (
        <div className="flex-1 flex flex-col justify-between space-y-3.5 my-auto">
          {displayCategories.map((cat, idx) => {
            const barWidth = Math.max(4, (cat.amount / maxCategoryAmount) * 100);
            const dotColor = cat.color || ['#10B981', '#06B6D4', '#F59E0B', '#EC4899', '#8B5CF6'][idx % 5];

            return (
              <div key={cat.id || idx} className="group flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ background: dotColor }}
                      aria-hidden
                    />
                    <span className="font-medium text-ink truncate">
                      {cat.name}
                    </span>
                    {cat.changeVsAverage != null && Math.abs(cat.changeVsAverage) >= 0.1 && (
                      <span
                        className={clsx(
                          'text-[10px] px-1.5 py-0.2 rounded font-medium',
                          cat.changeVsAverage > 0
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-emerald-500/15 text-emerald-400'
                        )}
                      >
                        {cat.changeVsAverage > 0 ? '▲' : '▼'}{' '}
                        {Math.round(Math.abs(cat.changeVsAverage) * 100)}% vs avg
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="num text-ink-3 text-[11px]">
                      {Math.round(cat.share * 100)}%
                    </span>
                    <Money
                      amount={cat.amount}
                      size="sm"
                      className="font-semibold text-ink"
                      currency={currency}
                    />
                  </div>
                </div>

                {/* Progress track */}
                <div className="w-full h-1.5 rounded-full bg-surface-raised overflow-hidden">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{
                      width: `${barWidth}%`,
                      background: dotColor,
                    }}
                  />
                </div>
              </div>
            );
          })}

          <div className="pt-2 flex justify-end">
            <Link
              to="/transactions"
              className="text-xs text-brand hover:underline font-medium"
            >
              View detailed transactions →
            </Link>
          </div>
        </div>
      )}

      {/* Tab 2: Daily Spending Pace Line Chart */}
      {activeTab === 'pace' && (
        <div className="flex-1 flex flex-col justify-between">
          <div className="h-60 w-full mt-2" role="img" aria-label="Daily spending pace chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={displayPace}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--c-border)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--c-text-muted)', fontSize: 11 }}
                  ticks={[1, 7, 14, 21, 28]}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--c-text-muted)', fontSize: 11 }}
                  tickFormatter={(v: number) => {
                    if (hidden) return '••••';
                    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
                    if (v >= 1000) return `${Math.round(v / 1000)}k`;
                    return `${v}`;
                  }}
                />
                <Tooltip
                  cursor={{ stroke: 'var(--c-border-strong)', strokeWidth: 1 }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0]!.payload as { day: number; thisMonth: number | null; lastMonth: number | null };
                    return (
                      <div className="rounded-xl bg-surface/95 backdrop-blur-md border border-line p-3 shadow-overlay min-w-[160px] text-xs">
                        <p className="font-semibold text-ink mb-1.5">
                          Day {label}
                        </p>
                        <div className="space-y-1">
                          {d.thisMonth !== null && (
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-ink-3">This month:</span>
                              <Money amount={d.thisMonth} size="sm" currency={currency} />
                            </div>
                          )}
                          {d.lastMonth !== null && (
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-ink-3">Last month:</span>
                              <Money amount={d.lastMonth} size="sm" currency={currency} />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="lastMonth"
                  stroke="var(--c-text-muted)"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  activeDot={{ r: 3, stroke: 'var(--c-text-muted)' }}
                />
                <Line
                  type="monotone"
                  dataKey="thisMonth"
                  stroke="var(--c-accent)"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 5, stroke: 'var(--c-accent)', fill: 'var(--c-surface)' }}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-ink-3 pt-2 border-t border-line">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-accent" />
              <span>Current month velocity</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-t border-dashed border-ink-3" />
              <span>Previous month baseline</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
