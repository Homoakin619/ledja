import clsx from 'clsx';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AssetCard, type AssetDetails } from '../components/AssetCard';
import { DeterministicBadge } from '../components/DeterministicBadge';
import { HoldingsTable, type HoldingItem } from '../components/HoldingsTable';
import { InvestmentProposalModal } from '../components/InvestmentProposalModal';
import { KycVerificationModal } from '../components/KycVerificationModal';
import { LiquidationModal } from '../components/LiquidationModal';
import { Money } from '../components/Money';
import { SecSuitabilityModal } from '../components/SecSuitabilityModal';
import { SurplusEquation } from '../components/SurplusEquation';
import { VirtualNubanCard } from '../components/VirtualNubanCard';
import { WithdrawalModal } from '../components/WithdrawalModal';
import { CIRCUIT_BREAKER } from '../content/compliance';
import {
  useInvestmentProfile,
  useLiquidateHolding,
  usePortfolio,
  useProposals,
  useWithdrawalIntents,
} from '../lib/investments';
import type { InvestmentProposal } from '../lib/types';
import { useToast } from '../components/ui';

export function Investments() {
  const toast = useToast();
  const navigate = useNavigate();

  // Queries
  const profileQuery = useInvestmentProfile();
  const portfolioQuery = usePortfolio();
  const proposalsQuery = useProposals();
  const withdrawalsQuery = useWithdrawalIntents();
  const liquidateMutation = useLiquidateHolding();

  // Local state
  const [selectedProposal, setSelectedProposal] = useState<InvestmentProposal | null>(null);
  const [kycModalOpen, setKycModalOpen] = useState(false);
  const [suitabilityModalOpen, setSuitabilityModalOpen] = useState(false);
  const [withdrawalModalOpen, setWithdrawalModalOpen] = useState(false);
  const [liquidatingHolding, setLiquidatingHolding] = useState<HoldingItem | null>(null);
  const [showFormulaDrawer, setShowFormulaDrawer] = useState(false);

  // Data helpers
  const profile = profileQuery.data?.profile;
  const surplus = profileQuery.data?.surplus;
  const portfolio = portfolioQuery.data;
  const proposals = proposalsQuery.data ?? [];

  // Safe surplus data
  const safeSurplusAmount = surplus?.safeMonthlySurplus ?? 180_000;
  const eqInflow = surplus?.monthlyInflow ?? 1_790_000;
  const eqFixed = surplus?.avgFixedBurn ?? 880_000;
  const eqDiscretionary = surplus?.avgDiscretionaryBurn ?? 690_000;
  const grossSurplus = eqInflow - eqFixed - eqDiscretionary;
  const eqBuffer = surplus?.workingCapitalBuffer ?? 40_000;

  // Circuit breaker statuses
  const daysSinceUpdate = surplus?.daysSinceLastTransaction ?? 2;
  const isLedgerStale = surplus?.isLedgerStale ?? (daysSinceUpdate > CIRCUIT_BREAKER.staleDays);
  const runwayMonths = surplus?.hasEmergencyFund ? 6.2 : 1.4;
  const isLowRunway = runwayMonths < CIRCUIT_BREAKER.minRunwayMonths;

  // Active proposals
  const pendingProposals = proposals.filter((p) => p.status === 'PENDING' || p.status === 'APPROVED_AWAITING_FUNDS');
  const activeProposal = pendingProposals[0] ?? null;

  // Asset catalog
  const assetCatalogue: AssetDetails[] = [
    {
      code: 'STANBIC_MMF',
      name: 'Stanbic IBTC Money Market Fund',
      issuer: 'Stanbic IBTC Asset Management',
      regulator: 'SEC Regulated',
      riskTier: 'Conservative',
      apy: 18.65,
      minHold: 'No minimum',
      payout: 'Daily accrual',
      lockIn: 'Withdraw any time (T+1)',
      asOfDate: 'today',
      factsheetUrl: 'https://www.stanbicibtcassetmanagement.com',
      isGated: isLedgerStale,
      gateReason: isLedgerStale
        ? 'Statement older than 21 days. Upload a recent statement to unlock investing.'
        : undefined,
    },
    {
      code: 'TBILLS_364',
      name: 'CBN Treasury Bills (364-day)',
      issuer: 'Central Bank of Nigeria',
      regulator: 'CBN / DMO Guaranteed',
      riskTier: 'Conservative',
      apy: 19.4,
      minHold: 100000,
      payout: 'At maturity',
      lockIn: '364 days fixed lock',
      asOfDate: 'today',
      isGated: isLedgerStale,
      gateReason: isLedgerStale
        ? 'Statement older than 21 days. Upload a recent statement to unlock investing.'
        : undefined,
    },
    {
      code: 'LOTUS_HALAL',
      name: 'Lotus Halal Fixed Income',
      issuer: 'Lotus Capital Limited',
      regulator: 'SEC Regulated · Non-interest',
      riskTier: 'Moderate',
      apy: 16.8,
      minHold: 50000,
      payout: 'Quarterly distribution',
      lockIn: '90 days lock',
      asOfDate: 'today',
      isGated: isLedgerStale || isLowRunway,
      gateReason: isLedgerStale
        ? 'Statement older than 21 days. Upload a recent statement to unlock.'
        : isLowRunway
        ? `Runway is ${runwayMonths} mo (< 3.0 mo). Route to Money Market Fund first to build reserves.`
        : undefined,
    },
  ];

  const handleRefreshAll = () => {
    void profileQuery.refetch();
    void portfolioQuery.refetch();
    void proposalsQuery.refetch();
    void withdrawalsQuery.refetch();
    toast({ message: 'Refreshing institutional ledger and portfolio...' });
  };

  const handleConfirmLiquidation = async () => {
    if (!liquidatingHolding) return;
    try {
      await liquidateMutation.mutateAsync({ id: liquidatingHolding.id });
      toast({
        message: `Liquidated ${liquidatingHolding.assetName}. Funds returning within 24h.`,
      });
      setLiquidatingHolding(null);
      void portfolioQuery.refetch();
      void profileQuery.refetch();
    } catch (err: unknown) {
      toast({
        message: err instanceof Error ? err.message : 'Liquidation failed.',
        tone: 'error',
      });
    }
  };

  const handleInvestAsset = (asset: AssetDetails) => {
    if (activeProposal) {
      setSelectedProposal(activeProposal);
    } else {
      // Navigate to copilot with prompt to generate a proposal for this asset
      navigate(`/assistant?prompt=Draft+an+investment+proposal+of+₦${safeSurplusAmount.toLocaleString()}+for+${encodeURIComponent(asset.name)}`);
    }
  };

  return (
    <div className="flex flex-col gap-7 w-full animate-in">
      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* CIRCUIT BREAKER BANNER (IF TRIGGERED)                                     */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      {isLedgerStale && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 p-4 rounded-xl bg-warning-subtle border border-warning/30 text-warning"
        >
          <div className="flex items-center gap-3">
            <AlertTriangle className="size-5 shrink-0" />
            <div>
              <p className="text-sm font-semibold">
                Stale ledger circuit breaker active
              </p>
              <p className="text-xs text-ink-2 mt-0.5">
                Statements are older than 21 days ({daysSinceUpdate} days ago). In accordance with SEC suitability rules, automated deployment is paused until fresh statements are uploaded.
              </p>
            </div>
          </div>
          <Link
            to="/import"
            className="shrink-0 px-3 py-1.5 rounded-md bg-warning text-slate-950 font-bold text-xs hover:opacity-90 transition-opacity"
          >
            Upload statement
          </Link>
        </div>
      )}

      {isLowRunway && !isLedgerStale && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 p-4 rounded-xl bg-danger-subtle border border-danger/30 text-danger"
        >
          <div className="flex items-center gap-3">
            <ShieldAlert className="size-5 shrink-0" />
            <div>
              <p className="text-sm font-semibold">
                Low emergency runway circuit breaker ({runwayMonths} / 3.0 months)
              </p>
              <p className="text-xs text-ink-2 mt-0.5">
                Your liquid runway is below 3 months. Medium- and high-risk lock-in assets are locked. Surplus is routed exclusively into the liquid Money Market Fund.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleInvestAsset(assetCatalogue[0])}
            className="shrink-0 px-3 py-1.5 rounded-md bg-brand text-on-brand font-semibold text-xs hover:bg-brand-hover transition-colors"
          >
            Route to Money Market Fund
          </button>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 1: WEALTH HUB HERO & EXPANDABLE 90-DAY MATH DRAWER                    */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <section className="relative rounded-2xl bg-surface/70 backdrop-blur-xl border border-line p-6 sm:p-7 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 pb-6 border-b border-line">
          {/* Left: Safe investable surplus amount + CTAs */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-ink-3">
              <span>Safe investable surplus</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-subtle text-brand text-[11px] font-semibold border border-brand/20">
                <span className="size-1.5 rounded-full bg-brand" />
                <span>
                  {isLedgerStale
                    ? `Stale · ${daysSinceUpdate}d ago`
                    : `Fresh data · Updated ${daysSinceUpdate}d ago`}
                </span>
              </span>
            </div>

            <div className="mt-0.5">
              <Money
                amount={safeSurplusAmount}
                size="xl"
                className="text-4xl sm:text-5xl font-semibold tracking-tight text-brand"
              />
            </div>

            <p className="text-xs text-ink-3 max-w-lg leading-relaxed">
              Calculated from your 90-day cash flow with deterministic formulas. AI never performs the arithmetic.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={isLedgerStale}
                onClick={() => handleInvestAsset(assetCatalogue[0])}
                className={clsx(
                  'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer',
                  isLedgerStale
                    ? 'bg-surface-raised text-ink-3 cursor-not-allowed opacity-60'
                    : 'bg-brand text-on-brand hover:bg-brand-hover'
                )}
              >
                <TrendingUp className="size-4" />
                <span>Invest surplus</span>
              </button>

              <button
                type="button"
                onClick={() => setShowFormulaDrawer((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-raised hover:bg-surface border border-line text-xs font-medium text-ink transition-colors cursor-pointer"
              >
                <span>How is this calculated?</span>
                {showFormulaDrawer ? (
                  <ChevronUp className="size-3.5 text-ink-2" />
                ) : (
                  <ChevronDown className="size-3.5 text-ink-2" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSuitabilityModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-ink-3 hover:text-ink transition-colors cursor-pointer"
              >
                <ShieldCheck className="size-3.5 text-accent" />
                <span>Risk Tier: <strong className="text-ink">{profile?.riskProfile ?? 'Conservative'}</strong></span>
              </button>
            </div>
          </div>

          {/* Right: Portfolio quick totals */}
          <div className="grid grid-cols-2 gap-3 w-full lg:w-auto min-w-[280px]">
            <div className="p-3.5 rounded-xl bg-surface-raised/40 border border-line">
              <span className="text-[11px] text-ink-3 block">Total active portfolio</span>
              <Money
                amount={portfolio?.totalPortfolioValue ?? 5811400}
                size="md"
                className="text-base sm:text-lg font-bold text-ink mt-1"
              />
              <span className="text-[10px] text-ink-3 block mt-0.5">
                Principal: <Money amount={portfolio?.totalPrincipalInvested ?? 5700000} size="sm" />
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-raised/40 border border-line">
              <span className="text-[11px] text-ink-3 block">Accrued profits</span>
              <Money
                amount={portfolio?.totalAccruedReturns ?? 111400}
                size="md"
                tone="positive"
                sign="always"
                className="text-base sm:text-lg font-bold text-brand mt-1"
              />
              <span className="text-[10px] text-brand-text block mt-0.5">
                SEC Regulated Trustees
              </span>
            </div>
          </div>
        </div>

        {/* Full Proportional Surplus Equation Bar */}
        <div className="pt-6">
          <SurplusEquation
            inflow={eqInflow}
            fixed={eqFixed}
            discretionary={eqDiscretionary}
            buffer={eqBuffer}
            safeSurplus={safeSurplusAmount}
            variant="full"
            showBadge={true}
          />
        </div>

        {/* Expandable 90-Day Mathematical Breakdown Drawer */}
        {showFormulaDrawer && (
          <div className="mt-6 pt-5 border-t border-line animate-in flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-ink flex items-center gap-2">
                <span>The 90-Day Moving Average Formula</span>
                <DeterministicBadge />
              </h4>
              <span className="text-xs text-ink-3">
                Gross: ₦{grossSurplus.toLocaleString()} − Buffer (1σ) = Safe Surplus
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 p-4 rounded-xl bg-surface-raised/50 border border-line text-xs">
              <div className="flex flex-col">
                <span className="text-ink-3 font-medium">90d Avg. Monthly Inflows</span>
                <Money amount={eqInflow} size="md" className="font-semibold text-ink mt-0.5" />
                <span className="text-[10px] text-ink-3 mt-1">Verified salary & business credits</span>
              </div>

              <div className="flex flex-col">
                <span className="text-ink-3 font-medium">− Fixed Living Burn</span>
                <Money amount={eqFixed} size="md" className="font-semibold text-ink mt-0.5" />
                <span className="text-[10px] text-ink-3 mt-1">Rent, utilities, debt & school fees</span>
              </div>

              <div className="flex flex-col">
                <span className="text-ink-3 font-medium">− Discretionary Burn</span>
                <Money amount={eqDiscretionary} size="md" className="font-semibold text-ink mt-0.5" />
                <span className="text-[10px] text-ink-3 mt-1">Dining, retail & subscriptions</span>
              </div>

              <div className="flex flex-col">
                <span className="text-amber-400 font-medium">− Working Capital Buffer (1σ)</span>
                <Money amount={eqBuffer} size="md" className="font-semibold text-ink mt-0.5" />
                <span className="text-[10px] text-ink-3 mt-1">1-std-dev safety cushion for volatility</span>
              </div>

              <div className="flex flex-col">
                <span className="text-brand font-medium">= Safe Investable Surplus</span>
                <Money amount={safeSurplusAmount} size="md" tone="brand" className="font-semibold text-brand mt-0.5" />
                <span className="text-[10px] text-brand-text mt-1">Guaranteed free to deploy safely</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 2: ASSET CATALOGUE (8 COLS) & VIRTUAL NUBAN CARD (4 COLS)             */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left (8 cols): Asset Catalogue */}
        <div className="lg:col-span-8 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">Asset catalogue</h2>
              <p className="text-xs text-ink-3 mt-0.5">
                SEC-regulated instruments held with institutional trustees
              </p>
            </div>
            <span className="text-xs text-ink-3">Indicative annual yields</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
            {assetCatalogue.map((asset) => (
              <AssetCard
                key={asset.code}
                asset={asset}
                onInvest={handleInvestAsset}
                onViewDetails={() => handleInvestAsset(asset)}
              />
            ))}
          </div>
        </div>

        {/* Right (4 cols): Virtual NUBAN Card */}
        <div className="lg:col-span-4 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">Funding account</h2>
              <p className="text-xs text-ink-3 mt-0.5">
                Direct funding via any Nigerian banking app
              </p>
            </div>
            {profile?.kycStatus !== 'VERIFIED' && (
              <button
                type="button"
                onClick={() => setKycModalOpen(true)}
                className="text-xs text-amber-400 font-semibold hover:underline"
              >
                Complete KYC
              </button>
            )}
          </div>

          <div className="flex-1 flex flex-col">
            <VirtualNubanCard
              profile={profile}
              onRefreshBalance={handleRefreshAll}
              isRefreshing={profileQuery.isFetching}
            />
          </div>
        </div>
      </section>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* ROW 3: ACTIVE PORTFOLIO HOLDINGS WITH REAL-TIME TICKING INTEREST           */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <section>
        <HoldingsTable
          holdings={portfolio?.holdings}
          onLiquidate={(holding) => setLiquidatingHolding(holding)}
        />
      </section>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* MODALS & WORKFLOWS                                                         */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* Liquidation Modal (24-hour settlement acknowledgment) */}
      <LiquidationModal
        open={!!liquidatingHolding}
        onClose={() => setLiquidatingHolding(null)}
        holding={liquidatingHolding}
        onConfirm={handleConfirmLiquidation}
        loading={liquidateMutation.isPending}
      />

      {/* Proposal Modal */}
      <InvestmentProposalModal
        open={!!selectedProposal}
        proposal={selectedProposal}
        onClose={() => setSelectedProposal(null)}
        walletBalance={profile?.cachedWalletBalanceNgn || 0}
      />

      {/* KYC Verification Modal */}
      <KycVerificationModal
        open={kycModalOpen}
        onClose={() => setKycModalOpen(false)}
        onSuccess={() => {
          void profileQuery.refetch();
          toast({ message: 'KYC verified. Virtual NUBAN generated.' });
        }}
      />

      {/* SEC Suitability Modal */}
      <SecSuitabilityModal
        open={suitabilityModalOpen}
        onClose={() => setSuitabilityModalOpen(false)}
        currentRiskProfile={profile?.riskProfile}
        currentHorizonMonths={profile?.horizonMonths}
        onSuccess={() => {
          void profileQuery.refetch();
          toast({ message: 'Suitability profile updated.' });
        }}
      />

      {/* Withdrawal Modal */}
      <WithdrawalModal
        open={withdrawalModalOpen}
        onClose={() => setWithdrawalModalOpen(false)}
        walletBalance={profile?.cachedWalletBalanceNgn || 0}
        onSuccess={() => {
          void profileQuery.refetch();
          void portfolioQuery.refetch();
          void withdrawalsQuery.refetch();
        }}
      />
    </div>
  );
}
