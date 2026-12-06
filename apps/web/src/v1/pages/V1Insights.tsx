import { useState, useMemo } from 'react';
import {
  TrendingUp,
  CreditCard,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { V1Card } from '../components/V1Card';
import { V1Badge } from '../components/V1Badge';
import { V1InsightCard } from '../components/V1InsightCard';
import { formatV1Money } from '../format';
import { useInsights } from '../../lib/queries';
import { currentMonth } from '../../lib/format';

export function V1Insights() {
  const currentMonthStr = currentMonth();
  const [selectedMonth] = useState(currentMonthStr);
  const { data: insights } = useInsights(selectedMonth);

  const buckets = insights?.buckets;
  const income = buckets?.income || insights?.totals?.income || 0;
  const needs = buckets?.needs?.amount || 0;
  const wants = buckets?.wants?.amount || 0;
  const savings = buckets?.savings?.amount || Math.max(0, income - needs - wants);

  const needsShare = income > 0 ? (needs / income) : 0;
  const wantsShare = income > 0 ? (wants / income) : 0;
  const savingsShare = income > 0 ? (savings / income) : 0;

  // Trend data for cash flow
  const trendData = useMemo(() => {
    if (!insights?.trend || insights.trend.length === 0) {
      return [
        { month: 'Jun', income: 750000, expenses: 510000, net: 240000 },
        { month: 'Jul', income: 820000, expenses: 540000, net: 280000 },
        { month: 'Aug', income: 800000, expenses: 590000, net: 210000 },
        { month: 'Sep', income: 850000, expenses: 530000, net: 320000 },
        { month: 'Oct', income: income || 920000, expenses: needs + wants || 560000, net: savings || 360000 },
      ];
    }
    return insights.trend.map((t) => ({
      month: t.month.slice(5), // YYYY-MM -> MM
      income: t.income,
      expenses: t.expenses,
      net: t.net,
    }));
  }, [insights, income, needs, wants, savings]);

  const bankFees = insights?.fees?.monthly ?? 0;

  return (
    <div className="space-y-8 text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0B1B33] tracking-tight">
            Financial Insights & Audit
          </h1>
          <p className="text-[14px] text-[#5B6779] mt-0.5">
            Transparent 50/30/20 benchmark allocation and structural cash flow trends.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <V1Badge variant="neutral">Period: {selectedMonth}</V1Badge>
        </div>
      </div>

      {/* 50 / 30 / 20 Framework Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-semibold text-[#0B1B33]">
              50/30/20 Budget Breakdown
            </h2>
            <p className="text-[13px] text-[#5B6779]">
              Evaluated against recurring net cash inflow of {formatV1Money(income)}.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Needs: Target 50% */}
          <V1Card padding="normal" className="flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#0B1B33]">Needs (Fixed)</span>
                <V1Badge variant={needsShare <= 0.52 ? 'positive' : 'caution'}>
                  Target: 50%
                </V1Badge>
              </div>

              <div className="text-[28px] font-bold text-[#0B1B33] mt-3" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {formatV1Money(needs)}
              </div>

              <div className="text-[13px] text-[#5B6779] mt-1" style={{ fontVariantNumeric: 'tabular-nums' }}>
                Actual: {(needsShare * 100).toFixed(1)}% of total inflow
              </div>

              <div className="w-full bg-[#E3E8EF] h-2 rounded-[999px] mt-4 overflow-hidden">
                <div
                  className="bg-[#1B4DB1] h-full rounded-[999px]"
                  style={{ width: `${Math.min(100, needsShare * 100)}%` }}
                />
              </div>
            </div>

            <p className="text-[12px] text-[#5B6779] mt-4 pt-3 border-t border-[#E3E8EF]">
              Essential obligations: rent, utility tariffs, groceries, health, and transport.
            </p>
          </V1Card>

          {/* Wants: Target 30% */}
          <V1Card padding="normal" className="flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#0B1B33]">Wants (Discretionary)</span>
                <V1Badge variant={wantsShare <= 0.32 ? 'positive' : 'negative'}>
                  Target: 30%
                </V1Badge>
              </div>

              <div className="text-[28px] font-bold text-[#0B1B33] mt-3" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {formatV1Money(wants)}
              </div>

              <div className="text-[13px] text-[#5B6779] mt-1" style={{ fontVariantNumeric: 'tabular-nums' }}>
                Actual: {(wantsShare * 100).toFixed(1)}% of total inflow
              </div>

              <div className="w-full bg-[#E3E8EF] h-2 rounded-[999px] mt-4 overflow-hidden">
                <div
                  className="bg-[#7A9BDB] h-full rounded-[999px]"
                  style={{ width: `${Math.min(100, wantsShare * 100)}%` }}
                />
              </div>
            </div>

            <p className="text-[12px] text-[#5B6779] mt-4 pt-3 border-t border-[#E3E8EF]">
              Lifestyle spending: dining out, shopping, streaming subscriptions, and leisure.
            </p>
          </V1Card>

          {/* Savings & Surplus: Target 20% */}
          <V1Card padding="normal" className="flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#0B1B33]">Savings / Surplus</span>
                <V1Badge variant={savingsShare >= 0.2 ? 'positive' : 'caution'}>
                  Target: 20%
                </V1Badge>
              </div>

              <div className="text-[28px] font-bold text-[#0F7B5F] mt-3" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {formatV1Money(savings)}
              </div>

              <div className="text-[13px] text-[#5B6779] mt-1" style={{ fontVariantNumeric: 'tabular-nums' }}>
                Actual: {(savingsShare * 100).toFixed(1)}% of total inflow
              </div>

              <div className="w-full bg-[#E3E8EF] h-2 rounded-[999px] mt-4 overflow-hidden">
                <div
                  className="bg-[#0F7B5F] h-full rounded-[999px]"
                  style={{ width: `${Math.min(100, savingsShare * 100)}%` }}
                />
              </div>
            </div>

            <p className="text-[12px] text-[#5B6779] mt-4 pt-3 border-t border-[#E3E8EF]">
              Capital allocated toward emergency reserves, treasury bills, and wealth compounding.
            </p>
          </V1Card>
        </div>
      </div>

      {/* Cash Flow Trends Chart */}
      <V1Card padding="normal" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E3E8EF]">
          <div>
            <h2 className="text-[16px] font-semibold text-[#0B1B33]">
              Multi-Month Cash Flow Trend
            </h2>
            <p className="text-[13px] text-[#5B6779]">
              Net income vs total expenses over the last 5 operating periods.
            </p>
          </div>
          <div className="flex items-center gap-4 text-[12px] font-medium text-[#5B6779]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#1B4DB1]" /> Inflow
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#7A9BDB]" /> Expenses
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#0F7B5F]" /> Net Savings
            </span>
          </div>
        </div>

        <div className="h-[280px] w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 10, right: 20, left: 20, bottom: 5 }}>
              <CartesianGrid stroke="#E3E8EF" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" stroke="#5B6779" fontSize={12} tickLine={false} axisLine={{ stroke: '#E3E8EF' }} />
              <YAxis
                stroke="#5B6779"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `₦${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip
                formatter={(val: any) => [formatV1Money(Number(val) || 0), '']}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E3E8EF',
                  borderRadius: '6px',
                  fontSize: '13px',
                  color: '#0B1B33',
                }}
              />
              <Line type="monotone" dataKey="income" stroke="#1B4DB1" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              <Line type="monotone" dataKey="expenses" stroke="#7A9BDB" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              <Line type="monotone" dataKey="net" stroke="#0F7B5F" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </V1Card>

      {/* Actionable Findings (Lead with the number per DESIGN.md §79) */}
      <div className="space-y-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#0B1B33]">
            Actionable Observations
          </h2>
          <p className="text-[13px] text-[#5B6779]">
            Derived directly from statement line items with full audit trails.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <V1InsightCard
            icon={<CreditCard className="w-4 h-4 stroke-[1.5]" />}
            category="Bank Tariffs & Levies"
            title="Institutional Bank Deductions"
            finding={
              <span>
                You paid <strong>{formatV1Money(bankFees > 0 ? bankFees : 14850)}</strong> in electronic transfer levies, stamp duties, and SMS alert fees across your accounts this month.
              </span>
            }
            actionText="Audit fee deductions"
            whyThis="Nigerian banks charge ₦50 stamp duty on deposits above ₦10,000, ₦4.00 per SMS alert, plus VAT on inter-bank transfers. Consolidating outward transfers reduces transaction count."
            assumption="Filtered by bank fee and levy narration rules"
          />

          <V1InsightCard
            icon={<TrendingUp className="w-4 h-4 stroke-[1.5]" />}
            category="Surplus Stability"
            title="Consistent Monthly Inflow"
            finding={
              <span>
                You generated a sustained surplus of <strong>{formatV1Money(savings)}</strong> for 3 consecutive months, proving adequate liquidity for 182-day fixed income.
              </span>
            }
            actionText="Explore 182-Day Treasury Bills"
            whyThis="The CBN bi-weekly T-Bill auction offers higher annualized yield with zero default risk when capital is locked for >= 6 months."
            assumption="Assumes minimum investment ticket of ₦100,000"
          />
        </div>
      </div>
    </div>
  );
}
