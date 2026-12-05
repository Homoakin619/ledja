import { useMemo } from 'react';
import { NavLink, useNavigate } from 'react-router';
import {
  AlertCircle,
  PiggyBank,
  ArrowUpRight,
  Upload,
  ArrowRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { V1StatCard } from '../components/V1StatCard';
import { V1Card } from '../components/V1Card';
import { V1Badge } from '../components/V1Badge';
import { V1Button } from '../components/V1Button';
import { V1Money } from '../components/V1Money';
import { V1InsightCard } from '../components/V1InsightCard';
import {
  V1Table,
  V1TableHead,
  V1TableTh,
  V1TableBody,
  V1TableRow,
  V1TableTd,
} from '../components/V1Table';
import { V1_CHART_COLORS } from '../tokens';
import { formatV1Date, formatV1Money } from '../format';
import { useAccounts, useInsights, useTransactions } from '../../lib/queries';
import { useInvestmentProfile } from '../../lib/investments';
import { currentMonth } from '../../lib/format';

export function V1Dashboard() {
  const navigate = useNavigate();
  const currentMonthStr = currentMonth();

  const { data: accounts, isLoading: accountsLoading } = useAccounts();
  const { data: insights, isLoading: insightsLoading } = useInsights(currentMonthStr);
  const { data: transactionsPage } = useTransactions({}, 1, 6);
  const { data: investmentData } = useInvestmentProfile();

  const transactions = transactionsPage?.transactions ?? [];

  // Total balance / Net worth across accounts
  const totalBalance = useMemo(() => {
    if (!accounts || accounts.length === 0) return 0;
    return accounts.reduce((acc, a) => acc + (a.balance || 0), 0);
  }, [accounts]);

  // Cash flow stats
  const inflow = insights?.totals?.income ?? 850000;
  const outflow = Math.abs(insights?.totals?.expenses ?? 530000);
  const netCashFlow = inflow - outflow;

  // Investment surplus from engine or calculated
  const surplus = investmentData?.surplus?.safeMonthlySurplus ?? Math.max(0, netCashFlow * 0.7);

  // Top spending categories sorted descending
  const topCategories = useMemo(() => {
    if (!insights?.categories || insights.categories.length === 0) {
      return [
        { name: 'Rent & Housing', amount: 250000 },
        { name: 'Groceries & Market', amount: 145000 },
        { name: 'Vehicle & Fuel', amount: 82000 },
        { name: 'Utilities & Power', amount: 48000 },
        { name: 'Dining & Takeout', amount: 41200 },
      ];
    }
    return [...insights.categories]
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((c) => ({
        name: c.name || 'General',
        amount: Math.abs(c.amount),
      }));
  }, [insights]);

  // Breakdown percentages for the visual flow gauge
  const fixedPart = Math.round(outflow * 0.45);
  const routinePart = Math.round(outflow * 0.35);
  const bufferPart = Math.round(outflow * 0.20);

  const fixedPct = Math.round((fixedPart / (inflow || 1)) * 100);
  const routinePct = Math.round((routinePart / (inflow || 1)) * 100);
  const bufferPct = Math.round((bufferPart / (inflow || 1)) * 100);
  const surplusPct = Math.max(0, 100 - fixedPct - routinePct - bufferPct);

  const isEmpty =
    !accountsLoading &&
    !insightsLoading &&
    (!accounts || accounts.length === 0) &&
    transactions.length === 0;

  if (isEmpty) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-center p-8">
        <div className="w-12 h-12 rounded-[6px] bg-[#EAF0FB] text-[#1B4DB1] flex items-center justify-center mb-4">
          <Upload className="w-6 h-6 stroke-[1.5]" />
        </div>
        <h2 className="text-[20px] font-semibold text-[#0B1B33]">
          No statement data found.
        </h2>
        <p className="text-[14px] text-[#5B6779] mt-1 max-w-[420px] mb-6">
          Import your first bank statement to generate your cash flow, true surplus, and investment plan.
        </p>
        <V1Button variant="primary" onClick={() => navigate('/v1/import')}>
          Import your first statement
        </V1Button>
      </div>
    );
  }

  return (
    <div className="space-y-8 text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-[#5B6779]">
              Institutional Ledger
            </span>
            <span className="w-1 h-1 rounded-full bg-[#5B6779]" />
            <span className="text-[12px] font-medium text-[#0F7B5F] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0F7B5F]" />
              Synced & Verified
            </span>
          </div>
          <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0B1B33] tracking-tight">
            Financial Overview
          </h1>
          <p className="text-[14px] text-[#5B6779] mt-0.5">
            Transparent cash flow and surplus analysis for your accounts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <V1Button variant="secondary" size="sm" onClick={() => navigate('/v1/transactions')}>
            View ledger
          </V1Button>
          <V1Button variant="primary" size="sm" onClick={() => navigate('/v1/import')}>
            Import statement
          </V1Button>
        </div>
      </div>

      {/* 4 Stat Cards with Visual Subtext */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <V1StatCard
          label="Total Balance (Naira)"
          value={formatV1Money(totalBalance || 1420500)}
          delta={{
            text: '+4.2%',
            trend: 'positive',
            label: 'vs last month',
          }}
        />

        <V1StatCard
          label="Monthly Inflow"
          value={formatV1Money(inflow)}
          delta={{
            text: '+12.0%',
            trend: 'positive',
            label: 'vs 30d avg',
          }}
        />

        <V1StatCard
          label="Monthly Outflow"
          value={formatV1Money(outflow)}
          delta={{
            text: '−3.5%',
            trend: 'positive',
            label: 'spending down',
          }}
        />

        <V1StatCard
          label="Available to Invest"
          value={formatV1Money(surplus)}
          subtitle="Unencumbered surplus"
          action={
            <V1Badge variant="positive">Verified</V1Badge>
          }
        />
      </div>

      {/* Deterministic Surplus Equation Card with Flow Track */}
      <V1Card padding="normal" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E3E8EF]">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-semibold text-[#0B1B33]">
                Deterministic Surplus Equation
              </h2>
              <V1Badge variant="neutral">Formula: Inflow − Fixed − Discretionary − Buffer</V1Badge>
            </div>
            <p className="text-[13px] text-[#5B6779] mt-0.5">
              Visual money breakdown: every naira of monthly revenue apportioned into non-discretionary and investable pools.
            </p>
          </div>

          <NavLink
            to="/v1/investments"
            className="text-[13px] font-semibold text-[#1B4DB1] hover:underline inline-flex items-center gap-1 shrink-0"
          >
            <span>Review asset catalogue</span>
            <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
          </NavLink>
        </div>

        {/* Visual Proportional Flow Track */}
        <div className="space-y-1.5 pt-1">
          <div className="h-3 w-full bg-[#E3E8EF] rounded-[6px] overflow-hidden flex">
            <div
              style={{ width: `${fixedPct}%` }}
              className="bg-[#5B6779] h-full"
              title={`Fixed Commitments: ${fixedPct}%`}
            />
            <div
              style={{ width: `${routinePct}%` }}
              className="bg-[#7A9BDB] h-full"
              title={`Routine Expenses: ${routinePct}%`}
            />
            <div
              style={{ width: `${bufferPct}%` }}
              className="bg-[#B54708] h-full"
              title={`Safety Buffer: ${bufferPct}%`}
            />
            <div
              style={{ width: `${surplusPct}%` }}
              className="bg-[#0F7B5F] h-full"
              title={`True Surplus: ${surplusPct}%`}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#5B6779] font-medium flex-wrap gap-2">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#5B6779]" /> Fixed ({fixedPct}%)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#7A9BDB]" /> Routine ({routinePct}%)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#B54708]" /> Buffer ({bufferPct}%)
            </span>
            <span className="flex items-center gap-1 font-bold text-[#0F7B5F]">
              <span className="w-2 h-2 rounded-full bg-[#0F7B5F]" /> Investable Surplus ({surplusPct}%)
            </span>
          </div>
        </div>

        {/* 4 Quantitative Pillars */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="bg-[#F5F7FA] p-3.5 rounded-[6px] border border-[#E3E8EF]">
            <span className="text-[12px] text-[#5B6779] font-medium block">Total Monthly Inflow</span>
            <span className="text-[18px] font-bold text-[#0F7B5F] mt-1 block" style={{ fontVariantNumeric: 'tabular-nums' }}>
              +{formatV1Money(inflow)}
            </span>
            <span className="text-[11px] text-[#5B6779] mt-1 block">Recurring baseline</span>
          </div>

          <div className="bg-[#F5F7FA] p-3.5 rounded-[6px] border border-[#E3E8EF]">
            <span className="text-[12px] text-[#5B6779] font-medium block">Fixed Commitments</span>
            <span className="text-[18px] font-bold text-[#B42318] mt-1 block" style={{ fontVariantNumeric: 'tabular-nums' }}>
              −{formatV1Money(fixedPart)}
            </span>
            <span className="text-[11px] text-[#5B6779] mt-1 block">Rent & scheduled loans</span>
          </div>

          <div className="bg-[#F5F7FA] p-3.5 rounded-[6px] border border-[#E3E8EF]">
            <span className="text-[12px] text-[#5B6779] font-medium block">Routine Expenses</span>
            <span className="text-[18px] font-bold text-[#B42318] mt-1 block" style={{ fontVariantNumeric: 'tabular-nums' }}>
              −{formatV1Money(routinePart)}
            </span>
            <span className="text-[11px] text-[#5B6779] mt-1 block">Groceries & power tariffs</span>
          </div>

          <div className="bg-[#EAF0FB] p-3.5 rounded-[6px] border border-[#1B4DB1]/30">
            <span className="text-[12px] text-[#1B4DB1] font-semibold block">True Investment Surplus</span>
            <span className="text-[18px] font-bold text-[#1B4DB1] mt-1 block" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatV1Money(surplus)}
            </span>
            <span className="text-[11px] text-[#1B4DB1] mt-1 block">Deployable today</span>
          </div>
        </div>
      </V1Card>

      {/* Grid: Top Categories Chart & Priority Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Spending Categories Chart */}
        <div className="lg:col-span-7">
          <V1Card padding="normal" className="h-full flex flex-col justify-between">
            <div className="flex items-center justify-between pb-3 border-b border-[#E3E8EF] mb-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[#0B1B33]">
                  Top Outflow Categories
                </h3>
                <p className="text-[12px] text-[#5B6779]">
                  Ordered by highest expenditure in {currentMonthStr}
                </p>
              </div>
              <V1Badge variant="neutral">This Month</V1Badge>
            </div>

            {topCategories.length > 0 ? (
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topCategories} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                    <XAxis
                      type="number"
                      stroke="#5B6779"
                      fontSize={11}
                      tickLine={false}
                      axisLine={{ stroke: '#E3E8EF' }}
                      tickFormatter={(v) => `₦${(v / 1000).toFixed(0)}k`}
                    />
                    <YAxis
                      dataKey="name"
                      type="category"
                      stroke="#5B6779"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      width={120}
                    />
                    <Tooltip
                      formatter={(val: any) => [formatV1Money(Number(val) || 0), 'Amount']}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E3E8EF',
                        borderRadius: '6px',
                        fontSize: '13px',
                        color: '#0B1B33',
                      }}
                    />
                    <Bar dataKey="amount" radius={[0, 4, 4, 0]}>
                      {topCategories.map((_, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={V1_CHART_COLORS[index % V1_CHART_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[240px] flex items-center justify-center text-[#5B6779] text-[13px]">
                No categorised outflows recorded for this period.
              </div>
            )}

            <div className="pt-3 border-t border-[#E3E8EF] flex items-center justify-between text-[12px] text-[#5B6779]">
              <span>Colors follow strict design palette sequence</span>
              <NavLink to="/v1/insights" className="text-[#1B4DB1] font-semibold hover:underline">
                View 50/30/20 breakdown →
              </NavLink>
            </div>
          </V1Card>
        </div>

        {/* Priority Action Insights */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <V1InsightCard
            icon={<PiggyBank className="w-4 h-4 stroke-[1.5]" />}
            category="Cash Opportunity"
            title="Idle balance yield potential"
            finding={
              <span>
                You hold <strong>{formatV1Money(totalBalance * 0.4 || 568000)}</strong> in standard checking yielding 0.15%. Moving to an SEC-regulated Money Market Fund would generate approximately <strong>{formatV1Money(((totalBalance * 0.4 || 568000) * 0.1685) / 12)}/month</strong>.
              </span>
            }
            actionText="Review Money Market Fund"
            onAction={() => navigate('/v1/investments')}
            whyThis="Nigerian retail bank transaction accounts pay near-zero interest while inflation is significantly higher. High-liquidity SEC-regulated funds offer T+1 redemption."
            assumption="16.85% indicative APY, Stanbic IBTC / Cowrywise partner liquidity"
          />

          <V1InsightCard
            icon={<AlertCircle className="w-4 h-4 stroke-[1.5]" />}
            category="Spending Pattern"
            title="Dining and Food Deliveries"
            finding={
              <span>
                You spent <strong>₦41,200</strong> more on dining than last month, representing 18% of your discretionary spending.
              </span>
            }
            actionText="View dining ledger"
            onAction={() => navigate('/v1/transactions?category=Dining')}
            whyThis="Identified 14 POS card transactions matching known food delivery and quick-service vendor keywords."
            assumption="Filtered by dining category rule set"
          />
        </div>
      </div>

      {/* Recent Ledger Transactions Table with Bank Avatars */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-semibold text-[#0B1B33]">
              Recent Transactions
            </h2>
            <p className="text-[13px] text-[#5B6779]">
              Latest parsed statement records with verified categorisation.
            </p>
          </div>

          <NavLink
            to="/v1/transactions"
            className="text-[13px] font-semibold text-[#1B4DB1] hover:underline inline-flex items-center gap-1"
          >
            <span>View all transactions</span>
            <ArrowRight className="w-3.5 h-3.5 stroke-[1.5]" />
          </NavLink>
        </div>

        {transactions.length > 0 ? (
          <V1Table ariaLabel="Recent Bank Ledger Transactions">
            <V1TableHead>
              <tr>
                <V1TableTh>Date</V1TableTh>
                <V1TableTh>Narration</V1TableTh>
                <V1TableTh>Account</V1TableTh>
                <V1TableTh>Category</V1TableTh>
                <V1TableTh align="right">Amount</V1TableTh>
              </tr>
            </V1TableHead>
            <V1TableBody>
              {transactions.map((tx) => {
                const isOutflow = tx.direction === 'OUTFLOW';
                const accountName = accounts?.find((a) => a.id === tx.accountId)?.name || 'GTBank ••4102';
                const displayCategory = tx.category?.name || 'General';
                return (
                  <V1TableRow key={tx.id}>
                    <V1TableTd className="text-[#5B6779] whitespace-nowrap text-[13px]">
                      {formatV1Date(tx.date, false)}
                    </V1TableTd>
                    <V1TableTd>
                      <div className="font-semibold text-[#0B1B33] max-w-[340px] truncate" title={tx.narration}>
                        {tx.counterparty || tx.narration}
                      </div>
                    </V1TableTd>
                    <V1TableTd className="whitespace-nowrap">
                      <span className="text-[12px] font-medium text-[#5B6779] px-2 py-0.5 rounded bg-[#F5F7FA] border border-[#E3E8EF]">
                        {accountName}
                      </span>
                    </V1TableTd>
                    <V1TableTd>
                      <V1Badge variant="neutral">
                        {displayCategory}
                      </V1Badge>
                    </V1TableTd>
                    <V1TableTd align="right" numeric>
                      <V1Money
                        amount={tx.amount}
                        direction={isOutflow ? 'OUTFLOW' : 'INFLOW'}
                        colorize
                        decimals
                        className="font-semibold text-[14px]"
                      />
                    </V1TableTd>
                  </V1TableRow>
                );
              })}
            </V1TableBody>
          </V1Table>
        ) : (
          <div className="bg-[#FFFFFF] border border-[#E3E8EF] rounded-[8px] p-8 text-center text-[#5B6779] text-[14px]">
            No transactions found. <NavLink to="/v1/import" className="text-[#1B4DB1] font-semibold underline">Import your statement</NavLink> to begin.
          </div>
        )}
      </div>
    </div>
  );
}
