import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money, monthLabel, pct } from '../lib/format';
import type { Insights } from '../lib/types';

/**
 * Chart conventions (see dataviz method): single y-axis, hairline recessive grid,
 * bars ≤ 20px with 4px rounded data-ends, 2px lines, legend for ≥2 series,
 * text in ink tokens (never series colours), hover tooltip on every chart.
 */

function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          {i.dashed ? (
            <svg width="16" height="4" aria-hidden><line x1="0" y1="2" x2="16" y2="2" stroke={i.color} strokeWidth="2" strokeDasharray="4 3" /></svg>
          ) : (
            <span className="inline-block size-2.5 rounded-sm" style={{ background: i.color }} aria-hidden />
          )}
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function TooltipCard({ title, rows }: { title: string; rows: { label: string; value: string; color?: string; strong?: boolean }[] }) {
  return (
    <div className="min-w-44 rounded-xl bg-surface px-3 py-2.5 text-xs shadow-lg ring-1 ring-ring">
      <p className="mb-1.5 font-semibold text-ink">{title}</p>
      <div className="space-y-1">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-ink-2">
              {r.color && <span className="inline-block size-2 rounded-sm" style={{ background: r.color }} />}
              {r.label}
            </span>
            <span className={r.strong ? 'tnum font-semibold text-ink' : 'tnum text-ink'}>{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const axisProps = { axisLine: false, tickLine: false, tick: { fill: 'var(--muted)', fontSize: 12 } } as const;

export function CashflowChart({ data, currency }: { data: Insights['trend']; currency: string }) {
  const rows = data.map((d) => ({ ...d, label: monthLabel(d.month, 'short') }));
  const hasData = data.some((d) => d.income || d.expenses);
  return (
    <div>
      <div className="mb-3">
        <Legend items={[{ label: 'Income', color: 'var(--series-income)' }, { label: 'Spending', color: 'var(--series-expense)' }, { label: 'Saved & invested', color: 'var(--series-savings)' }]} />
      </div>
      <div className="h-64" role="img" aria-label="Monthly income, spending and savings for the last 12 months">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} barGap={2} barCategoryGap="22%" margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeWidth={1} />
              <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={8} />
              <YAxis {...axisProps} width={56} tickFormatter={(v: number) => money(v, currency, { compact: true })} />
              <Tooltip
                cursor={{ fill: 'var(--surface-2)' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0]!.payload as (typeof rows)[number];
                  return (
                    <TooltipCard
                      title={monthLabel(d.month)}
                      rows={[
                        { label: 'Income', value: money(d.income, currency), color: 'var(--series-income)' },
                        { label: 'Spending', value: money(d.expenses, currency), color: 'var(--series-expense)' },
                        { label: 'Saved & invested', value: money(d.savings, currency), color: 'var(--series-savings)' },
                        { label: 'Left over', value: money(d.net, currency), strong: true },
                      ]}
                    />
                  );
                }}
              />
              <Bar dataKey="income" name="Income" fill="var(--series-income)" radius={[4, 4, 0, 0]} maxBarSize={14} />
              <Bar dataKey="expenses" name="Spending" fill="var(--series-expense)" radius={[4, 4, 0, 0]} maxBarSize={14} />
              <Bar dataKey="savings" name="Saved & invested" fill="var(--series-savings)" radius={[4, 4, 0, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">No transactions in the last 12 months yet.</div>
        )}
      </div>
    </div>
  );
}

/** Cumulative spend through the month, this month vs last, so pace is obvious at a glance. */
export function PaceChart({ data, currency, monthName, prevName }: { data: Insights['pace']; currency: string; monthName: string; prevName: string }) {
  const lastWithData = [...data].reverse().find((d) => d.thisMonth !== null);
  const lastPrev = [...data].reverse().find((d) => d.lastMonth !== null);
  return (
    <div>
      <div className="mb-3">
        <Legend items={[{ label: monthName, color: 'var(--series-expense)' }, { label: prevName, color: 'var(--series-compare)', dashed: true }]} />
      </div>
      <div className="h-52" role="img" aria-label={`Cumulative spending in ${monthName} compared with ${prevName}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="day" {...axisProps} ticks={[1, 8, 15, 22, 29]} />
            <YAxis {...axisProps} width={56} tickFormatter={(v: number) => money(v, currency, { compact: true })} />
            <Tooltip
              cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0]!.payload as Insights['pace'][number];
                return (
                  <TooltipCard
                    title={`Day ${label}`}
                    rows={[
                      ...(d.thisMonth !== null ? [{ label: monthName, value: money(d.thisMonth, currency), color: 'var(--series-expense)' }] : []),
                      ...(d.lastMonth !== null ? [{ label: prevName, value: money(d.lastMonth, currency), color: 'var(--series-compare)' }] : []),
                    ]}
                  />
                );
              }}
            />
            <Line type="monotone" dataKey="lastMonth" stroke="var(--series-compare)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }} isAnimationActive={false} connectNulls={false} />
            <Line type="monotone" dataKey="thisMonth" stroke="var(--series-expense)" strokeWidth={2} strokeLinecap="round" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)' }} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {lastWithData && lastPrev && (
        <p className="mt-2 text-[13px] text-ink-2">
          {money(lastWithData.thisMonth!, currency)} spent by day {lastWithData.day}
          {data[lastWithData.day - 1]?.lastMonth != null && (
            <>
              {' '}vs {money(data[lastWithData.day - 1]!.lastMonth!, currency)} at the same point last month
            </>
          )}
          .
        </p>
      )}
    </div>
  );
}

/** Single-series horizontal bars: magnitude by length, value at the tip. HTML so labels never clip. */
export function CategoryBars({ data, currency, limit = 7, onSelect }: { data: Insights['categories']; currency: string; limit?: number; onSelect?: (categoryId: string | null) => void }) {
  const rows = data.slice(0, limit);
  const max = Math.max(...rows.map((r) => r.amount), 1);
  if (!rows.length) return <p className="py-8 text-center text-sm text-muted">No spending recorded this month.</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const change = r.changeVsAverage;
        return (
          <li key={r.categoryId ?? 'none'}>
            <button type="button" onClick={() => onSelect?.(r.categoryId)} className="group w-full text-left" title={`${r.name}: ${money(r.amount, currency)} (${pct(r.share)} of spending)`}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate text-ink group-hover:underline">{r.name}</span>
                <span className="shrink-0 text-xs text-muted">
                  {change !== null && Math.abs(change) >= 0.1 && (
                    <span className="mr-2">
                      {change > 0 ? '▲' : '▼'} {pct(Math.abs(change))} vs avg
                    </span>
                  )}
                  {pct(r.share)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 flex-1">
                  <div className="h-full rounded-r-[4px] bg-expense transition-[width] duration-500 group-hover:opacity-80" style={{ width: `${Math.max(1.5, (r.amount / max) * 100)}%` }} />
                </div>
                <span className="tnum w-24 shrink-0 text-right text-sm font-medium text-ink">{money(r.amount, currency)}</span>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** 50/30/20 as three meters against their targets. */
export function BucketBars({ buckets, currency }: { buckets: Insights['buckets']; currency: string }) {
  const items = [
    { key: 'needs', label: 'Needs', hint: 'Rent, food, transport, bills', color: 'var(--series-income)' },
    { key: 'wants', label: 'Wants', hint: 'Eating out, shopping, subscriptions', color: 'var(--series-expense)' },
    { key: 'savings', label: 'Savings', hint: 'Saved, invested, or left over', color: 'var(--series-savings)' },
  ] as const;
  return (
    <div className="space-y-4">
      {items.map((i) => {
        const b = buckets[i.key];
        const share = b.share ?? 0;
        const off = i.key === 'savings' ? share < b.target : share > b.target;
        return (
          <div key={i.key}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span>
                <span className="font-medium text-ink">{i.label}</span> <span className="text-xs text-muted">· {i.hint}</span>
              </span>
              <span className="tnum text-ink">
                {pct(b.share)} <span className="text-xs text-muted">/ {pct(b.target)} target</span>
              </span>
            </div>
            <div className="relative h-2 rounded-full bg-surface-2">
              <div className="h-full rounded-full" style={{ width: `${Math.min(100, share * 100)}%`, background: i.color }} />
              <div className="absolute -top-1 h-4 w-0.5 bg-ink" style={{ left: `${b.target * 100}%` }} title={`Target ${pct(b.target)}`} />
            </div>
            <p className="mt-1 text-xs text-muted">
              {money(b.amount, currency)}
              {b.share !== null && off && <span className="text-ink-2"> · {i.key === 'savings' ? 'below' : 'above'} target</span>}
            </p>
          </div>
        );
      })}
    </div>
  );
}
