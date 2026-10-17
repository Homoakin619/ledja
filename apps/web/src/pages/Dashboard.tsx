import clsx from 'clsx';
import { ArrowDownRight, ArrowRight, ArrowUpRight, FileUp, Landmark, Lightbulb, Plus, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BucketBars, CashflowChart, CategoryBars, PaceChart } from '../components/charts';
import { TransactionModal } from '../components/forms';
import { PeriodControls } from '../components/Layout';
import { BankLogo, Button, Card, Empty, ErrorNote, Meter, SeverityIcon, Skeleton } from '../components/ui';
import { useAuth } from '../lib/auth';
import { dateLabel, greeting, money, monthEnd, monthLabel, pct, shiftMonth, signedMoney } from '../lib/format';
import { useMonth } from '../lib/month';
import { Balance, BalanceToggle } from '../lib/privacy';
import { useAccounts, useInsights, useTransactions } from '../lib/queries';
import type { Insights, MonthTotals } from '../lib/types';

function Delta({ current, previous, upIsGood, format }: { current: number | null; previous: number | null; upIsGood: boolean; format: (v: number) => string }) {
  if (current === null || previous === null || previous === 0) return <span className="text-xs text-muted">No comparison yet</span>;
  const diff = current - previous;
  if (Math.abs(diff) < 1e-9) return <span className="text-xs text-muted">Same as last month</span>;
  const good = diff > 0 === upIsGood;
  const Icon = diff > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={clsx('inline-flex items-center gap-0.5 text-xs font-medium', good ? 'text-good-text' : 'text-critical')}>
      <Icon className="size-3.5" aria-hidden />
      {format(Math.abs(diff))} {diff > 0 ? 'more' : 'less'} than last month
    </span>
  );
}

function StatTile({ label, value, delta }: { label: string; value: string; delta: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-surface-2/60 p-4">
      <p className="text-[13px] text-ink-2">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-ink">{value}</p>
      <div className="mt-1.5">{delta}</div>
    </div>
  );
}

function Tiles({ t, p, currency }: { t: MonthTotals; p: MonthTotals; currency: string }) {
  const m = (v: number) => money(v, currency, { compact: v >= 10_000_000 });
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatTile label="Income" value={m(t.income)} delta={<Delta current={t.income} previous={p.income} upIsGood format={(v) => money(v, currency, { compact: true })} />} />
      <StatTile label="Spending" value={m(t.expenses)} delta={<Delta current={t.expenses} previous={p.expenses} upIsGood={false} format={(v) => money(v, currency, { compact: true })} />} />
      <StatTile label="Saved & invested" value={m(t.savings)} delta={<Delta current={t.savings} previous={p.savings} upIsGood format={(v) => money(v, currency, { compact: true })} />} />
      <StatTile label="Savings rate" value={pct(t.savingsRate)} delta={<Delta current={t.savingsRate} previous={p.savingsRate} upIsGood format={(v) => `${Math.round(v * 100)} pts`} />} />
    </div>
  );
}

/** Overall mode: lifetime totals, each with its per-month average. */
function OverallTiles({ t, avg, currency, months }: { t: MonthTotals; avg: MonthTotals; currency: string; months: number }) {
  const m = (v: number) => money(v, currency, { compact: v >= 10_000_000 });
  const perMonth = (v: number) => <span className="text-xs text-muted">≈ {money(v, currency, { compact: true })} a month</span>;
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatTile label="Total income" value={m(t.income)} delta={perMonth(avg.income)} />
      <StatTile label="Total spending" value={m(t.expenses)} delta={perMonth(avg.expenses)} />
      <StatTile label="Saved & invested" value={m(t.savings)} delta={perMonth(avg.savings)} />
      <StatTile label="Savings rate" value={pct(t.savingsRate)} delta={<span className="text-xs text-muted">across {months} {months === 1 ? 'month' : 'months'}</span>} />
    </div>
  );
}

/** Overall mode's replacement for the pace chart: what a typical month looks like. */
function AverageMonth({ d }: { d: Insights }) {
  const a = d.averageMonth;
  const rows = [
    { label: 'Income', value: a.income, color: 'var(--series-income)' },
    { label: 'Spending', value: a.expenses, color: 'var(--series-expense)' },
    { label: 'Saved & invested', value: a.savings, color: 'var(--series-savings)' },
  ];
  const left = a.income - a.expenses - a.savings;
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="flex items-center gap-1.5 text-[13px] text-ink-2">
              <span className="inline-block size-2.5 rounded-sm" style={{ background: r.color }} aria-hidden />
              {r.label}
            </dt>
            <dd className="tnum mt-0.5 font-semibold">{money(r.value, d.currency)}</dd>
          </div>
        ))}
        <div>
          <dt className="text-[13px] text-ink-2">Left over</dt>
          <dd className={clsx('tnum mt-0.5 font-semibold', left < 0 && 'text-critical')}>{money(left, d.currency)}</dd>
        </div>
      </dl>
      {d.buckets.income > 0 && <BucketBars buckets={d.buckets} currency={d.currency} />}
    </div>
  );
}

function Onboarding() {
  return (
    <Card>
      <div className="grid gap-6 py-4 md:grid-cols-3">
        {[
          { icon: Landmark, title: '1. Add your accounts', body: 'GTBank, Kuda, OPay, a cash wallet: every place your money lives.', to: '/accounts', cta: 'Add an account' },
          { icon: FileUp, title: '2. Import a statement', body: 'Export a CSV from your bank app. Ledger reads the narrations and sorts every line.', to: '/import', cta: 'Import CSV' },
          { icon: Lightbulb, title: '3. Get answers', body: "See where your money goes, what's recurring, and what to change first.", to: '/insights', cta: 'View insights' },
        ].map((s) => (
          <div key={s.title} className="flex flex-col">
            <s.icon className="size-6 text-ink-2" />
            <p className="mt-3 font-semibold">{s.title}</p>
            <p className="mt-1 flex-1 text-sm text-ink-2">{s.body}</p>
            <Link to={s.to} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-ink hover:underline">
              {s.cta} <ArrowRight className="size-4" />
            </Link>
          </div>
        ))}
      </div>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-44" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-80 lg:col-span-2" />
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}

function Recommendations({ recs }: { recs: Insights['recommendations'] }) {
  const top = recs.filter((r) => r.severity !== 'good').slice(0, 4);
  const list = top.length ? top : recs.slice(0, 3);
  if (!list.length) return <p className="py-6 text-center text-sm text-muted">Add a few weeks of transactions to unlock advice.</p>;
  return (
    <ul className="divide-y divide-line">
      {list.map((r) => (
        <li key={r.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
          <SeverityIcon severity={r.severity} className="mt-0.5 size-4" />
          <div className="min-w-0">
            <p className="text-sm leading-snug font-medium text-ink">{r.title}</p>
            {r.action && (
              <Link to={r.action.href} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink">
                {r.action.label} <ArrowRight className="size-3" />
              </Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Dashboard() {
  const { user } = useAuth();
  const { month, period } = useMonth();
  const overall = period === 'all';
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const insights = useInsights(month, period);
  const accounts = useAccounts();
  const recent = useTransactions(overall ? {} : { from: `${month}-01`, to: monthEnd(month) }, 1, 7);
  const d = insights.data;
  const currency = d?.currency ?? user?.baseCurrency ?? 'NGN';
  const active = (accounts.data ?? []).filter((a) => !a.archived && a.currency === currency);
  const total = active.reduce((s, a) => s + a.balance, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-ink-2">{greeting()},</p>
          <h1 className="text-2xl font-semibold tracking-tight">{user?.name.split(' ')[0]}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodControls />
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
            <span className="hidden sm:inline">Add transaction</span>
          </Button>
        </div>
      </div>

      <ErrorNote error={insights.error} />
      {insights.isLoading || accounts.isLoading ? (
        <DashboardSkeleton />
      ) : !d?.hasAccounts ? (
        <Onboarding />
      ) : (
        <>
          <Card bodyClassName="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-center">
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Total Balance · {active.length} {active.length === 1 ? 'account' : 'accounts'}</p>
                <BalanceToggle className="-my-1" />
              </div>
              <p className="mt-2 text-[44px] leading-none font-extrabold tracking-tight text-ink sm:text-5xl">
                <Balance value={total} currency={currency} />
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {active.slice(0, 5).map((a) => (
                  <Link key={a.id} to={`/transactions?accountId=${a.id}`} className="inline-flex items-center gap-2 rounded-xl bg-surface-2/80 px-3 py-1.5 text-xs font-medium transition-all hover:bg-surface-2 hover:shadow-xs hover:ring-1 hover:ring-ring">
                    <BankLogo nameOrInstitution={a.institution} size="xs" customColor={a.color} />
                    <span className="text-ink font-medium">{a.institution}</span>
                    <Balance className="tnum font-semibold text-ink-2" value={a.balance} currency={a.currency} compact={Math.abs(a.balance) >= 1_000_000} />
                  </Link>
                ))}
              </div>
            </div>
            {overall ? <OverallTiles t={d.totals} avg={d.averageMonth} currency={currency} months={d.range.months} /> : <Tiles t={d.totals} p={d.previous} currency={currency} />}
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card title="Cash flow" subtitle={overall ? `Every month since ${monthLabel(d.range.from)}` : 'Last 12 months'} className="lg:col-span-2">
              <CashflowChart data={d.trend} currency={currency} />
            </Card>
            <Card
              title="What to act on"
              subtitle={`Health score ${d.health.score}/100 · ${d.health.label}`}
              action={<Link to="/insights" className="text-[13px] font-medium text-ink-2 hover:text-ink">All insights</Link>}
            >
              <Recommendations recs={d.recommendations} />
              <Link
                to={`/assistant?prompt=${encodeURIComponent(overall ? 'Looking at my whole history, what should I focus on first to improve my finances?' : 'What should I focus on first this month, and why?')}`}
                className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-surface-2 px-3.5 py-2.5 text-[13px] font-medium transition-colors hover:bg-surface-2/80"
              >
                <Sparkles className="size-4 text-primary" /> Ask the assistant what to do
              </Link>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="Where your money went"
              subtitle={overall ? `All time · since ${monthLabel(d.range.from)}` : monthLabel(month)}
              action={<Link to="/insights#categories" className="text-[13px] font-medium text-ink-2 hover:text-ink">Details</Link>}
            >
              <CategoryBars
                data={d.categories}
                currency={currency}
                onSelect={(id) => navigate(`/transactions?categoryId=${id ?? 'uncategorized'}${overall ? '' : `&from=${month}-01&to=${monthEnd(month)}`}`)}
              />
            </Card>
            {overall ? (
              <Card title="Your average month" subtitle={`Based on ${d.range.months} ${d.range.months === 1 ? 'month' : 'months'} of history`}>
                <AverageMonth d={d} />
              </Card>
            ) : (
              <Card title="Spending pace" subtitle="Cumulative spending through the month">
                <PaceChart data={d.pace} currency={currency} monthName={monthLabel(month, 'short')} prevName={monthLabel(shiftMonth(month, -1), 'short')} />
              </Card>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Budgets" subtitle={overall ? `${monthLabel(d.month)} · budgets are monthly` : d.isCurrentMonth ? 'The line marks projected spend at month end' : monthLabel(month)} action={<Link to="/budgets" className="text-[13px] font-medium text-ink-2 hover:text-ink">Manage</Link>}>
              {d.budgets.length === 0 ? (
                <Empty title="No budgets yet" body="Ledger suggests limits from your last three months." action={<Link to="/budgets"><Button size="sm">Set budgets</Button></Link>} />
              ) : (
                <ul className="space-y-4">
                  {d.budgets.slice(0, 5).map((b) => (
                    <li key={b.categoryId}>
                      <div className="mb-1.5 flex items-baseline justify-between text-sm">
                        <span className="font-medium">{b.name}</span>
                        <span className="tnum text-ink-2">
                          {money(b.spent, currency)} <span className="text-muted">of {money(b.limit, currency)}</span>
                        </span>
                      </div>
                      <Meter value={b.spent} max={b.limit} status={b.status} marker={d.isCurrentMonth ? b.projected : undefined} label={`${b.name} budget used`} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Recent activity" action={<Link to="/transactions" className="text-[13px] font-medium text-ink-2 hover:text-ink">View all</Link>}>
              {recent.data?.transactions.length ? (
                <ul className="-my-2 divide-y divide-line">
                  {recent.data.transactions.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 py-3">
                      <BankLogo nameOrInstitution={t.counterparty || t.narration} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{t.counterparty ?? t.narration}</p>
                        <p className="truncate text-xs text-muted">
                          {dateLabel(t.date)} · {t.category?.name ?? 'Uncategorised'}
                        </p>
                      </div>
                      <span className={clsx('tnum text-sm font-semibold', t.direction === 'INFLOW' ? 'text-good-text' : 'text-ink')}>{signedMoney(t.amount, t.direction, currency)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="Nothing this month yet" />
              )}
            </Card>
          </div>
        </>
      )}
      {adding && <TransactionModal open onClose={() => setAdding(false)} />}
    </div>
  );
}
