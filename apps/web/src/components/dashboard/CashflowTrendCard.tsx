import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { monthLabel } from '../../lib/format';
import { usePrivacy } from '../../lib/privacy';
import type { Insights } from '../../lib/types';
import { Money } from '../Money';

export interface CashflowItem {
  month: string;
  income: number;
  expenses: number;
  savings: number;
  net: number;
  label?: string;
}

const DEFAULT_MOCK_TREND: CashflowItem[] = [
  { month: '2026-05', income: 1650000, expenses: 1420000, savings: 230000, net: 230000, label: 'May' },
  { month: '2026-06', income: 1720000, expenses: 1480000, savings: 240000, net: 240000, label: 'Jun' },
  { month: '2026-07', income: 1800000, expenses: 1530000, savings: 270000, net: 270000, label: 'Jul' },
  { month: '2026-08', income: 1750000, expenses: 1490000, savings: 260000, net: 260000, label: 'Aug' },
  { month: '2026-09', income: 1820000, expenses: 1540000, savings: 280000, net: 280000, label: 'Sep' },
  { month: '2026-10', income: 1850000, expenses: 1510000, savings: 340000, net: 340000, label: 'Oct' },
];

export function CashflowTrendCard({
  trend,
  currency = 'NGN',
  className,
}: {
  trend?: Insights['trend'];
  currency?: string;
  className?: string;
}) {
  const { hidden } = usePrivacy();
  const [activeRange, setActiveRange] = useState<'6m' | '12m'>('6m');

  const chartData = useMemo(() => {
    if (trend && trend.length > 0 && trend.some((t) => t.income || t.expenses)) {
      const mapped = trend.map((t) => ({
        ...t,
        label: monthLabel(t.month, 'short'),
      }));
      return activeRange === '6m' ? mapped.slice(-6) : mapped.slice(-12);
    }
    return activeRange === '6m' ? DEFAULT_MOCK_TREND.slice(-6) : DEFAULT_MOCK_TREND;
  }, [trend, activeRange]);

  const avgIncome = Math.round(
    chartData.reduce((acc, curr) => acc + curr.income, 0) / chartData.length
  );
  const avgExpenses = Math.round(
    chartData.reduce((acc, curr) => acc + curr.expenses, 0) / chartData.length
  );
  const avgSavings = Math.round(
    chartData.reduce((acc, curr) => acc + curr.savings, 0) / chartData.length
  );

  return (
    <div
      className={clsx(
        'rounded-2xl bg-surface border border-line p-5 sm:p-6 flex flex-col justify-between transition-all',
        className
      )}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-ink">Cashflow trend</h3>
          <p className="text-xs text-ink-3 mt-0.5">
            Monthly income, burn, and retained surplus
          </p>
        </div>

        {/* Legend & Period Switch */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-accent" />
              <span>Inflow</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-rose-500" />
              <span>Burn</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-brand" />
              <span>Saved</span>
            </span>
          </div>

          <div className="inline-flex rounded-lg bg-surface-raised p-0.5 border border-line">
            <button
              type="button"
              onClick={() => setActiveRange('6m')}
              className={clsx(
                'rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                activeRange === '6m'
                  ? 'bg-surface text-ink font-semibold shadow-2xs'
                  : 'text-ink-2 hover:text-ink'
              )}
            >
              6M
            </button>
            <button
              type="button"
              onClick={() => setActiveRange('12m')}
              className={clsx(
                'rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                activeRange === '12m'
                  ? 'bg-surface text-ink font-semibold shadow-2xs'
                  : 'text-ink-2 hover:text-ink'
              )}
            >
              12M
            </button>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="h-64 w-full mt-2" role="img" aria-label="Monthly cashflow chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            barGap={3}
            barCategoryGap="24%"
            margin={{ top: 8, right: 4, left: -16, bottom: 0 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--c-border)"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--c-text-muted)', fontSize: 11 }}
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
              cursor={{ fill: 'var(--c-surface-raised)', opacity: 0.5 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0]!.payload as CashflowItem;
                return (
                  <div className="rounded-xl bg-surface/95 backdrop-blur-md border border-line p-3 shadow-overlay min-w-[170px] text-xs">
                    <p className="font-semibold text-ink mb-2">
                      {monthLabel(d.month)}
                    </p>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-ink-3">
                          <span className="size-1.5 rounded-full bg-accent" />
                          <span>Inflow</span>
                        </span>
                        <Money amount={d.income} size="sm" currency={currency} />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-ink-3">
                          <span className="size-1.5 rounded-full bg-rose-500" />
                          <span>Outflow</span>
                        </span>
                        <Money amount={d.expenses} size="sm" currency={currency} />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-ink-3">
                          <span className="size-1.5 rounded-full bg-brand" />
                          <span>Saved</span>
                        </span>
                        <Money amount={d.savings} size="sm" tone="brand" currency={currency} />
                      </div>
                    </div>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="income"
              name="Inflow"
              fill="var(--c-accent)"
              radius={[4, 4, 0, 0]}
              maxBarSize={16}
            />
            <Bar
              dataKey="expenses"
              name="Burn"
              fill="rgba(244, 63, 94, 0.85)"
              radius={[4, 4, 0, 0]}
              maxBarSize={16}
            />
            <Bar
              dataKey="savings"
              name="Saved"
              fill="var(--c-brand)"
              radius={[4, 4, 0, 0]}
              maxBarSize={16}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Summary run-rates */}
      <div className="mt-4 pt-3.5 border-t border-line grid grid-cols-3 gap-2 text-center text-xs">
        <div>
          <span className="text-ink-3 text-[11px] block">Avg. monthly inflow</span>
          <Money
            amount={avgIncome}
            size="sm"
            className="font-semibold text-ink mt-0.5"
            currency={currency}
          />
        </div>
        <div>
          <span className="text-ink-3 text-[11px] block">Avg. monthly burn</span>
          <Money
            amount={avgExpenses}
            size="sm"
            className="font-semibold text-ink mt-0.5"
            currency={currency}
          />
        </div>
        <div>
          <span className="text-ink-3 text-[11px] block">Avg. monthly retained</span>
          <Money
            amount={avgSavings}
            size="sm"
            tone="brand"
            className="font-semibold text-brand mt-0.5"
            currency={currency}
          />
        </div>
      </div>
    </div>
  );
}
