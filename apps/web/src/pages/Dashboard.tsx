import clsx from 'clsx';
import { Eye, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AccountCard, type AccountItem } from '../components/AccountCard';
import { CashflowTrendCard } from '../components/dashboard/CashflowTrendCard';
import { CategoryBudgetsCard } from '../components/dashboard/CategoryBudgetsCard';
import { SpendingPaceCard } from '../components/dashboard/SpendingPaceCard';
import { HealthDial } from '../components/HealthDial';
import { InvestmentProposalModal } from '../components/InvestmentProposalModal';
import { Money } from '../components/Money';
import { PriorityActionCard } from '../components/PriorityActionCard';
import { SurplusEquation } from '../components/SurplusEquation';
import { useInvestmentProfile, useProposals } from '../lib/investments';
import { useMonth } from '../lib/month';
import { usePrivacy } from '../lib/privacy';
import { useAccounts, useBudgets, useInsights } from '../lib/queries';
import type { Account } from '../lib/types';

export function Dashboard() {
  const navigate = useNavigate();
  const { hidden, toggle: togglePrivacy } = usePrivacy();
  const { month, period, setPeriod } = useMonth();

  // Data queries
  const { data: accountsData } = useAccounts();
  const { data: insightsData } = useInsights(month, period);
  const { data: budgetsData } = useBudgets(month);
  const { data: profileData } = useInvestmentProfile();
  const { data: pendingProposals } = useProposals('PENDING');

  // Proposal modal state
  const activeProposal = pendingProposals?.[0] ?? null;
  const [proposalModalOpen, setProposalModalOpen] = useState(false);

  // Local period toggle (This month vs Last 3 months)
  const [activeRange, setActiveRange] = useState<'month' | '3months'>(period === 'all' ? '3months' : 'month');

  // Surplus calculation data (with typed fallbacks from spec §11)
  const surplus = profileData?.surplus;
  const safeSurplusAmount = surplus?.safeMonthlySurplus ?? 180_000;
  const monthlyInflow = surplus?.monthlyInflow || insightsData?.totals?.income || 1_850_000;
  const monthlyOutflow = surplus?.totalBurn || insightsData?.totals?.expenses || 1_510_000;

  // Surplus Equation Breakdown
  const eqInflow = surplus?.monthlyInflow ?? 1_790_000;
  const eqFixed = surplus?.avgFixedBurn ?? 880_000;
  const eqDiscretionary = surplus?.avgDiscretionaryBurn ?? 690_000;
  const eqBuffer = surplus?.workingCapitalBuffer ?? 40_000;
  const eqSafeSurplus = surplus?.safeMonthlySurplus ?? 180_000;

  // Total net worth and liquid cash
  const realNetWorth = (accountsData as Account[] | undefined)?.reduce((sum: number, a: Account) => sum + (a.balance || 0), 0) ?? 0;
  const netWorth = realNetWorth > 0 ? realNetWorth : 9_640_000;
  const liquidCash = surplus?.liquidBalance || (realNetWorth > 0 ? realNetWorth * 0.4 : 3_667_470);

  // Health Metrics
  const healthScore = insightsData?.health?.score ?? 82;
  const healthBand = insightsData?.health?.label || (healthScore >= 75 ? 'Strong' : healthScore >= 50 ? 'Moderate' : 'Needs attention');
  const savingsRatePct = insightsData?.totals?.savingsRate != null ? Math.round(insightsData.totals.savingsRate * 100) : 25;
  const runwayMonths = surplus?.hasEmergencyFund ? 6.2 : 6.2;
  const cashFlowAmount = monthlyInflow - monthlyOutflow;

  // Accounts List
  const userAccounts = (accountsData as Account[] | undefined)?.filter((a: Account) => !a.archived) ?? [];
  const displayAccounts: AccountItem[] =
    userAccounts.length > 0
      ? userAccounts.slice(0, 4).map((a: Account) => ({
          id: a.id,
          bank: a.institution || a.name,
          name: a.type === 'CURRENT' ? 'Current' : a.type === 'SAVINGS' ? 'Savings' : a.name,
          last4: a.accountNumberLast4 || '4821',
          balance: a.balance,
          updated: '2 hours ago',
          isStale: false,
        }))
      : [
          { bank: 'GTBank', name: 'Current', last4: '4821', balance: 2_415_300, updated: '2 hours ago', isStale: false },
          { bank: 'Zenith', name: 'Savings', last4: '7710', balance: 1_120_750, updated: '2 hours ago', isStale: false },
          { bank: 'OPay', name: 'Wallet', last4: '0934', balance: 86_420, updated: '1 day ago', isStale: false },
          { bank: 'Cash wallet', name: '', last4: '—', balance: 45_000, updated: 'Updated manually', isStale: false },
        ];

  const handleInvestAction = () => {
    if (activeProposal) {
      setProposalModalOpen(true);
    } else {
      navigate('/investments');
    }
  };

  return (
    <div className="flex flex-col gap-7 w-full animate-in">
      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 1: GLASS HERO SUMMARY CARD                                             */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <section className="relative rounded-2xl bg-surface/70 backdrop-blur-xl border border-line p-6 sm:p-7 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 pb-6 border-b border-line">
          {/* Left: Net Worth & Liquid Cash */}
          <div className="flex flex-col gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-ink-3">
                <span>Net worth</span>
                <button
                  type="button"
                  onClick={togglePrivacy}
                  title={hidden ? 'Show amounts' : 'Hide amounts'}
                  className="opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <Eye className="size-3.5" />
                </button>
              </div>
              <div className="mt-1">
                <Money
                  amount={netWorth}
                  size="xl"
                  className="text-3xl sm:text-[44px] font-semibold tracking-tight text-ink"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
              <span className="text-xs font-medium text-ink-3">Liquid cash</span>
              <Money
                amount={liquidCash}
                size="lg"
                className="text-xl sm:text-2xl font-medium text-ink"
              />
            </div>

            {/* Period Switcher */}
            <div className="inline-flex rounded-lg bg-surface-raised p-0.5 w-fit border border-line mt-1">
              <button
                type="button"
                onClick={() => {
                  setActiveRange('month');
                  setPeriod('month');
                }}
                className={clsx(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeRange === 'month'
                    ? 'bg-surface text-ink shadow-2xs font-semibold'
                    : 'text-ink-2 hover:text-ink'
                )}
              >
                This month
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveRange('3months');
                  setPeriod('all');
                }}
                className={clsx(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeRange === '3months'
                    ? 'bg-surface text-ink shadow-2xs font-semibold'
                    : 'text-ink-2 hover:text-ink'
                )}
              >
                Last 3 months
              </button>
            </div>
          </div>

          {/* Right: Three Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto">
            {/* Monthly Inflow */}
            <div className="rounded-xl bg-surface-raised/50 border border-line p-4 flex flex-col justify-between min-w-[170px]">
              <span className="text-xs font-medium text-ink-3">Monthly inflow</span>
              <div className="mt-2">
                <Money
                  amount={monthlyInflow}
                  size="md"
                  tone="positive"
                  sign="always"
                  className="text-base sm:text-lg font-semibold text-brand"
                />
              </div>
            </div>

            {/* Monthly Outflow */}
            <div className="rounded-xl bg-surface-raised/50 border border-line p-4 flex flex-col justify-between min-w-[170px]">
              <span className="text-xs font-medium text-ink-3">Monthly outflow</span>
              <div className="mt-2">
                <Money
                  amount={-monthlyOutflow}
                  size="md"
                  tone="neutral"
                  className="text-base sm:text-lg font-semibold text-ink"
                />
              </div>
            </div>

            {/* Safe Surplus */}
            <div className="rounded-xl bg-surface-raised/50 border border-line p-4 flex flex-col justify-between min-w-[170px]">
              <span className="text-xs font-medium text-ink-3">Safe surplus</span>
              <div className="mt-2">
                <Money
                  amount={safeSurplusAmount}
                  size="md"
                  tone="brand"
                  className="text-base sm:text-lg font-semibold text-brand"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom: Signature Surplus Equation */}
        <div className="pt-6">
          <SurplusEquation
            inflow={eqInflow}
            fixed={eqFixed}
            discretionary={eqDiscretionary}
            buffer={eqBuffer}
            safeSurplus={eqSafeSurplus}
            variant="compact"
            showBadge={true}
          />
        </div>
      </section>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 2: FINANCIAL HEALTH & PRIORITY ACTIONS                                 */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left (7 cols): Financial Health Gauge */}
        <div className="lg:col-span-7 rounded-2xl bg-surface border border-line p-6 flex flex-col justify-between">
          <HealthDial
            score={healthScore}
            band={healthBand}
            subMetrics={[
              { label: 'Savings rate', value: `${savingsRatePct}%`, pct: savingsRatePct, color: 'brand' },
              { label: 'Emergency runway', value: `${runwayMonths} months`, pct: 62, color: 'brand' },
              { label: 'Cash flow', value: `+₦${Math.abs(cashFlowAmount).toLocaleString()}`, pct: 68, color: 'brand' },
              { label: '50/30/20 adherence', value: '78%', pct: 78, color: 'warning' },
            ]}
          />
        </div>

        {/* Right (5 cols): Priority Actions Stack */}
        <div className="lg:col-span-5 rounded-2xl bg-surface border border-line p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-ink">Priority actions</h3>
              <Link
                to="/insights"
                className="text-xs font-medium text-brand hover:underline"
              >
                See all
              </Link>
            </div>

            <div className="flex flex-col gap-3">
              <PriorityActionCard
                id="subs"
                icon="warning"
                title="Subscription creep"
                body="Netflix is up 22% since June."
                cta="Review"
                onAction={() => navigate('/budgets')}
              />
              <PriorityActionCard
                id="spike"
                icon="alert"
                title="Unusual spike"
                body="Dining out is 3.2× your 3-month median."
                cta="See transactions"
                onAction={() => navigate('/transactions')}
              />
              <PriorityActionCard
                id="invest"
                icon="invest"
                title={`₦${safeSurplusAmount.toLocaleString()} can be invested safely`}
                body="Your runway stays above 6 months."
                cta="Invest surplus"
                primary={true}
                onAction={handleInvestAction}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 3: ACCOUNTS GRID (Directly visible in main viewport per designer mock) */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Accounts</h2>
          <button
            type="button"
            onClick={() => navigate('/accounts')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover transition-colors cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>Add account</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {displayAccounts.map((acc: AccountItem, idx: number) => (
            <AccountCard
              key={acc.id || idx}
              bank={acc.bank}
              name={acc.name}
              last4={acc.last4}
              balance={acc.balance}
              updated={acc.updated}
              isStale={acc.isStale}
            />
          ))}
        </div>
      </section>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 4: CASHFLOW TREND & SPENDING VELOCITY                                  */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left (7 cols): Multi-Month Cashflow Trend */}
        <div className="lg:col-span-7">
          <CashflowTrendCard
            trend={insightsData?.trend}
            currency={insightsData?.currency}
          />
        </div>

        {/* Right (5 cols): Categorical Spending Breakdown & Pace */}
        <div className="lg:col-span-5">
          <SpendingPaceCard
            categories={insightsData?.categories}
            pace={insightsData?.pace}
            month={month}
            currency={insightsData?.currency}
          />
        </div>
      </section>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 5: CATEGORY BUDGETS & TARGETS                                          */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <section>
        <CategoryBudgetsCard
          budgets={budgetsData?.budgets ?? insightsData?.budgets}
          currency={insightsData?.currency}
        />
      </section>

      {/* Investment Proposal Modal (when user clicks 'Invest surplus') */}
      {proposalModalOpen && activeProposal && (
        <InvestmentProposalModal
          open={proposalModalOpen}
          onClose={() => setProposalModalOpen(false)}
          proposal={activeProposal}
          walletBalance={profileData?.profile?.cachedWalletBalanceNgn || 0}
        />
      )}
    </div>
  );
}
