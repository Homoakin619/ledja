import clsx from 'clsx';
import { ArrowRight, BadgeAlert, Repeat, TrendingUp } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { BucketBars } from '../components/charts';
import { PeriodControls } from '../components/Layout';
import { BankLogo, Card, Empty, ErrorNote, PageHeader, SeverityIcon, SeverityTag, Skeleton } from '../components/ui';
import { dateLabel, money, monthEnd, monthLabel, pct } from '../lib/format';
import { useMonth } from '../lib/month';
import { Balance, BalanceToggle } from '../lib/privacy';
import { useInsights } from '../lib/queries';
import type { Insights as InsightsData } from '../lib/types';

const PART_LABELS: Record<string, [string, number]> = {
  savings: ['Savings rate', 30],
  emergencyFund: ['Emergency fund', 25],
  cashFlow: ['Cash flow', 15],
  discretionary: ['Lifestyle spend', 15],
  budgets: ['Budgets kept', 15],
};

function HealthScore({ d }: { d: InsightsData }) {
  const { score, label, parts } = d.health;
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <Card>
      <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
        <div className="flex items-center gap-5">
          <svg viewBox="0 0 120 120" className="size-32 shrink-0 -rotate-90" role="img" aria-label={`Financial health score ${score} out of 100`}>
            <circle cx="60" cy="60" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="10" />
            <circle cx="60" cy="60" r={r} fill="none" stroke="var(--series-income)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} className="transition-[stroke-dasharray] duration-700" />
          </svg>
          <div>
            <p className="text-sm text-ink-2">Financial health</p>
            <p className="text-5xl font-semibold tracking-tight">
              {score}
              <span className="text-xl font-normal text-muted">/100</span>
            </p>
            <p className="mt-1 font-medium">{label}</p>
          </div>
        </div>
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {Object.entries(PART_LABELS).map(([k, [name, max]]) => (
            <div key={k}>
              <div className="mb-1 flex justify-between text-[13px]">
                <span className="text-ink-2">{name}</span>
                <span className="tnum text-ink">
                  {parts[k] ?? 0}
                  <span className="text-muted">/{max}</span>
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-income" style={{ width: `${((parts[k] ?? 0) / max) * 100}%` }} />
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-x-1 text-xs text-muted sm:col-span-2">
            <span>
              Runway: {d.runwayMonths === null ? '—' : `${d.runwayMonths.toFixed(1)} months`} of expenses in cash (<Balance value={d.liquidBalance} currency={d.currency} />).
            </span>
            <BalanceToggle className="-my-1.5 size-7" />
            <span>Scores use your {d.period === 'all' ? 'long-run' : '3-month'} averages.</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

function Recommendations({ recs, currency }: { recs: InsightsData['recommendations']; currency: string }) {
  if (!recs.length) return <Empty title="No recommendations yet" body="Import a couple of months of statements and Ledger will start spotting patterns." />;
  return (
    <ul className="divide-y divide-line">
      {recs.map((r) => (
        <li key={r.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
          <SeverityIcon severity={r.severity} className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="font-medium text-ink">{r.title}</p>
              <SeverityTag severity={r.severity} />
            </div>
            <p className="mt-1 text-sm leading-relaxed text-ink-2">{r.detail}</p>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              {r.impactMonthly !== undefined && r.impactMonthly > 0 && r.severity !== 'good' && (
                <span className="text-xs font-medium text-ink">
                  Worth about {money(r.impactMonthly, currency)}/month
                </span>
              )}
              {r.action && (
                <Link to={r.action.href} className="inline-flex items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink">
                  {r.action.label} <ArrowRight className="size-3" />
                </Link>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function OverallCategoryTable({ d }: { d: InsightsData }) {
  if (!d.categories.length) return <Empty title="No spending recorded yet" />;
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="px-5 pb-2 font-medium">Category</th>
            <th className="px-3 pb-2 text-right font-medium">All time</th>
            <th className="px-3 pb-2 text-right font-medium">Avg / month</th>
            <th className="px-3 pb-2 text-right font-medium">Last 3 mo avg</th>
            <th className="px-3 pb-2 text-right font-medium">Lately</th>
            <th className="px-5 pb-2 text-right font-medium">Share</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {d.categories.map((c) => {
            const ch = c.changeVsAverage;
            return (
              <tr key={c.categoryId ?? 'none'} className="hover:bg-surface-2/50">
                <td className="px-5 py-2.5">
                  <Link to={`/transactions?categoryId=${c.categoryId ?? 'uncategorized'}`} className="inline-flex items-center gap-2 hover:underline">
                    <span className="inline-block size-2.5 rounded-full" style={{ background: c.color }} />
                    {c.name}
                    {c.bucket !== 'NONE' && <span className="text-xs text-muted">{c.bucket === 'NEEDS' ? 'need' : c.bucket === 'WANTS' ? 'want' : 'saving'}</span>}
                  </Link>
                </td>
                <td className="tnum px-3 py-2.5 text-right font-medium">{money(c.amount, d.currency)}</td>
                <td className="tnum px-3 py-2.5 text-right text-ink-2">{money(c.monthlyAverage, d.currency)}</td>
                <td className="tnum px-3 py-2.5 text-right text-ink-2">{money(c.average3, d.currency)}</td>
                <td
                  className={clsx('tnum px-3 py-2.5 text-right', ch !== null && ch > 0.3 ? 'font-medium text-critical' : ch !== null && ch < -0.1 ? 'text-good-text' : 'text-ink-2')}
                  title="Last 3 months compared with your long-run monthly average"
                >
                  {ch === null ? '—' : `${ch > 0 ? '▲' : ch < 0 ? '▼' : ''} ${pct(Math.abs(ch))}`}
                </td>
                <td className="tnum px-5 py-2.5 text-right text-ink-2">{pct(c.share)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CategoryTable({ d }: { d: InsightsData }) {
  if (d.period === 'all') return <OverallCategoryTable d={d} />;
  if (!d.categories.length) return <Empty title="No spending this month" />;
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="px-5 pb-2 font-medium">Category</th>
            <th className="px-3 pb-2 text-right font-medium">{monthLabel(d.month, 'short')}</th>
            <th className="px-3 pb-2 text-right font-medium">3-mo avg</th>
            <th className="px-3 pb-2 text-right font-medium">vs avg</th>
            <th className="px-5 pb-2 text-right font-medium">Share</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {d.categories.map((c) => {
            const ch = c.changeVsAverage;
            return (
              <tr key={c.categoryId ?? 'none'} className="hover:bg-surface-2/50">
                <td className="px-5 py-2.5">
                  <Link to={`/transactions?categoryId=${c.categoryId ?? 'uncategorized'}&from=${d.month}-01&to=${monthEnd(d.month)}`} className="inline-flex items-center gap-2 hover:underline">
                    <span className="inline-block size-2.5 rounded-full" style={{ background: c.color }} />
                    {c.name}
                    {c.bucket !== 'NONE' && <span className="text-xs text-muted">{c.bucket === 'NEEDS' ? 'need' : c.bucket === 'WANTS' ? 'want' : 'saving'}</span>}
                  </Link>
                </td>
                <td className="tnum px-3 py-2.5 text-right font-medium">{money(c.amount, d.currency)}</td>
                <td className="tnum px-3 py-2.5 text-right text-ink-2">{money(c.average3, d.currency)}</td>
                <td className={clsx('tnum px-3 py-2.5 text-right', ch !== null && ch > 0.3 ? 'font-medium text-critical' : ch !== null && ch < -0.1 ? 'text-good-text' : 'text-ink-2')}>
                  {ch === null ? 'new' : `${ch > 0 ? '▲' : ch < 0 ? '▼' : ''} ${pct(Math.abs(ch))}`}
                </td>
                <td className="tnum px-5 py-2.5 text-right text-ink-2">{pct(c.share)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function LoansCard({ d }: { d: InsightsData }) {
  const l = d.loans;
  const overall = d.period === 'all';
  const when = overall ? 'in total' : 'this month';
  const tiles = [
    { label: `Borrowed ${when}`, value: l.borrowed },
    { label: `Lent ${when}`, value: l.lent },
    { label: `Repaid to you ${when}`, value: l.repaidToMe },
    { label: 'Still owed to you', value: l.owedToYou, hint: overall ? 'Lent minus repaid, all time' : 'Lent minus repaid, last 12 months' },
  ];
  return (
    <Card id="loans" title="Loans" subtitle="Loans you received count as income; money you lend out and get back doesn't count as income or spending.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl bg-surface-2/60 p-4">
            <p className="text-[13px] text-ink-2">{t.label}</p>
            <p className="mt-1 text-xl font-semibold tracking-tight">{money(t.value, d.currency)}</p>
            {t.hint && <p className="mt-0.5 text-xs text-muted">{t.hint}</p>}
          </div>
        ))}
      </div>
      {l.categories.length > 0 && !overall && (
        <div className="-mx-5 mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="px-5 pb-2 font-medium">Category</th>
                <th className="px-3 pb-2 text-right font-medium">In ({monthLabel(d.month, 'short')})</th>
                <th className="px-3 pb-2 text-right font-medium">Out ({monthLabel(d.month, 'short')})</th>
                <th className="px-3 pb-2 text-right font-medium">In (12 mo)</th>
                <th className="px-5 pb-2 text-right font-medium">Out (12 mo)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {l.categories.map((c) => (
                <tr key={c.categoryId}>
                  <td className="px-5 py-2.5">
                    <Link to={`/transactions?categoryId=${c.categoryId}`} className="inline-flex items-center gap-2 hover:underline">
                      <span className="inline-block size-2.5 rounded-full" style={{ background: c.color }} />
                      {c.name}
                    </Link>
                  </td>
                  <td className="tnum px-3 py-2.5 text-right">{c.inflow ? money(c.inflow, d.currency) : '—'}</td>
                  <td className="tnum px-3 py-2.5 text-right">{c.outflow ? money(c.outflow, d.currency) : '—'}</td>
                  <td className="tnum px-3 py-2.5 text-right text-ink-2">{money(c.inflowWindow, d.currency)}</td>
                  <td className="tnum px-5 py-2.5 text-right text-ink-2">{money(c.outflowWindow, d.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function Insights() {
  const { month, period } = useMonth();
  const { data: d, isLoading, error } = useInsights(month, period);
  const overall = d?.period === 'all';
  const { hash } = useLocation();

  useEffect(() => {
    if (hash && d) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash, d]);

  return (
    <div>
      <PageHeader title="Insights" subtitle="What's consuming your money, and what to do about it." actions={<PeriodControls />} />
      <ErrorNote error={error} />
      {isLoading || !d ? (
        <div className="space-y-6">
          <Skeleton className="h-44" />
          <Skeleton className="h-96" />
        </div>
      ) : !d.hasAccounts ? (
        <Card><Empty title="Add an account to see insights" action={<Link to="/accounts" className="font-medium underline">Add account</Link>} /></Card>
      ) : (
        <div className="space-y-6">
          <HealthScore d={d} />

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Card title="Recommendations" subtitle="Most urgent first">
              <Recommendations recs={d.recommendations} currency={d.currency} />
            </Card>
            <div className="space-y-6">
              <Card
                title="50 / 30 / 20 check"
                subtitle={overall ? `Share of all income since ${monthLabel(d.range.from)} (${money(d.buckets.income, d.currency)})` : `Share of ${monthLabel(month)} income (${money(d.buckets.income, d.currency)})`}
              >
                {d.buckets.income > 0 ? <BucketBars buckets={d.buckets} currency={d.currency} /> : <p className="text-sm text-muted">No income recorded {overall ? 'yet' : 'this month'}.</p>}
              </Card>
              <Card title="Bank charges & levies" subtitle="SMS alerts, stamp duty, transfer fees, VAT">
                <p className="text-3xl font-semibold tracking-tight">{money(d.fees.annualised, d.currency)}<span className="text-base font-normal text-muted"> /year</span></p>
                <p className="mt-1 text-[13px] text-ink-2">
                  {overall
                    ? `${money(d.fees.total, d.currency, { decimals: true })} in total · about ${money(d.fees.monthly, d.currency, { decimals: true })} a month`
                    : `${money(d.fees.monthly, d.currency, { decimals: true })} this month`}
                </p>
                {d.fees.breakdown.length > 0 && (
                  <ul className="mt-4 space-y-2 text-sm">
                    {d.fees.breakdown.map((f) => (
                      <li key={f.type} className="flex justify-between gap-2">
                        <span className="text-ink-2">{f.type} <span className="text-xs text-muted">× {f.count}</span></span>
                        <span className="tnum">{money(f.total, d.currency, { decimals: true })}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-xs text-muted">{overall ? 'Yearly figure from your whole history; breakdown covers the last 12 months.' : 'Last 6 months, annualised.'}</p>
              </Card>
            </div>
          </div>

          <Card
            id="categories"
            title="Spending by category"
            subtitle={overall ? 'All time, with the last three months compared against your long-run average. Rises over 30% are flagged.' : 'Compared with your 3-month average. Increases over 30% are flagged.'}
          >
            <CategoryTable d={d} />
          </Card>

          {(d.loans.categories.length > 0 || d.loans.owedToYou > 0) && <LoansCard d={d} />}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card id="recurring" title="Recurring payments" subtitle="Detected from regular timing and amounts" action={<Repeat className="size-4 text-muted" />}>
              {d.recurring.length === 0 ? (
                <Empty title="Nothing recurring detected yet" body="Needs at least three regular payments to the same merchant." />
              ) : (
                <>
                  <p className="mb-3 text-sm text-ink-2">
                    <span className="tnum font-semibold text-ink">{money(d.recurring.reduce((s, r) => s + r.monthlyCost, 0), d.currency)}</span> a month across {d.recurring.length} commitments
                  </p>
                  <ul className="-mb-2 divide-y divide-line">
                    {d.recurring.map((r) => (
                      <li key={r.name} className="flex items-center gap-3 py-3">
                        <BankLogo nameOrInstitution={r.name} size="md" />
                        <div className="min-w-0 flex-1">
                          <Link to={`/transactions?counterparty=${encodeURIComponent(r.name)}`} className="flex items-center gap-2 truncate text-sm font-semibold text-ink hover:underline">
                            {r.name}
                            {r.priceIncrease && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-serious/15 px-2 py-0.5 text-[11px] font-semibold text-ink">
                                <TrendingUp className="size-3" /> Price up
                              </span>
                            )}
                          </Link>
                          <p className="text-xs text-muted">
                            {r.cadence} · {r.category ?? 'Uncategorised'} · next ~{dateLabel(r.nextExpected)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="tnum text-sm font-semibold text-ink">{money(r.lastAmount, d.currency)}</p>
                          <p className="tnum text-xs text-muted">{money(r.monthlyCost * 12, d.currency, { compact: true })}/yr</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>

            <div className="space-y-6">
              {!overall && (
              <Card title="Unusual transactions" subtitle="Far above what you normally spend in that category" action={<BadgeAlert className="size-4 text-muted" />}>
                {d.anomalies.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted">Nothing unusual this month.</p>
                ) : (
                  <ul className="-my-2 divide-y divide-line">
                    {d.anomalies.map((a) => (
                      <li key={a.id} className="flex items-center gap-3 py-2.5">
                        <BankLogo nameOrInstitution={a.counterparty || a.narration} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{a.counterparty ?? a.narration}</p>
                          <p className="text-xs text-muted">
                            {dateLabel(a.date)} · {a.category ?? 'Uncategorised'} · usually ~{money(a.typical, d.currency)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="tnum text-sm font-semibold text-ink">{money(a.amount, d.currency)}</p>
                          <p className="text-xs font-semibold text-critical">{a.multiple.toFixed(1)}× typical</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              )}
              <Card title="Top merchants & payees" subtitle={overall ? `All time · since ${monthLabel(d.range.from)}` : monthLabel(month)}>
                {d.topCounterparties.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted">No spending yet.</p>
                ) : (
                  <ol className="space-y-3">
                    {d.topCounterparties.slice(0, 8).map((c, i) => (
                      <li key={c.name} className="flex items-center gap-3 text-sm">
                        <span className="tnum w-4 text-xs font-semibold text-muted">{i + 1}</span>
                        <BankLogo nameOrInstitution={c.name} size="xs" />
                        <Link to={`/transactions?counterparty=${encodeURIComponent(c.name)}`} className="min-w-0 flex-1 truncate font-medium text-ink hover:underline">
                          {c.name} <span className="text-xs text-muted">× {c.count}</span>
                        </Link>
                        <span className="tnum font-semibold text-ink">{money(c.total, d.currency)}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {d.microSpend.count > 0 && (
                  <p className="mt-4 border-t border-line pt-3 text-xs text-ink-2">
                    {overall ? `About ${Math.round(d.microSpend.count)} purchases a month` : `${d.microSpend.count} purchases`} under {money(d.microSpend.threshold, d.currency)} added up to{' '}
                    <span className="font-medium text-ink">{money(d.microSpend.total, d.currency)}</span>
                    {overall ? ' a month (last 12 months).' : '.'}
                  </p>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
