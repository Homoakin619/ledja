import clsx from 'clsx';
import {
  ArrowDown,
  ArrowRight,
  Check,
  Flame,
  Lock,
  PiggyBank,
  Scale,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useId, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { DeterministicBadge } from '../components/DeterministicBadge';
import { Button } from '../components/ui';
import { COPY } from '../content/compliance';
import { money, projectedValue } from '../lib/format';

interface AssetOption {
  id: string;
  key: string;
  name: string;
  type: string;
  apy: number;
  rating: string;
  badge: string;
}

const ASSET_OPTIONS: AssetOption[] = [
  {
    id: 'stanbic-mmf',
    key: 'mmf',
    name: 'Stanbic IBTC Money Market Fund',
    type: 'SEC Mutual Fund',
    apy: 18.65,
    rating: 'AAA Rated Custodian',
    badge: 'Daily Yield Accrual',
  },
  {
    id: 'cbn-tbills',
    key: 'tbills',
    name: 'CBN Treasury Bills (364-day)',
    type: 'Sovereign Debt (CBN)',
    apy: 19.4,
    rating: 'FGN Sovereign Guarantee',
    badge: 'Maximum Safety',
  },
  {
    id: 'lotus-halal',
    key: 'halal',
    name: 'Lotus Halal Fixed Income Fund',
    type: 'Ethical Sukuk',
    apy: 16.8,
    rating: 'SEC Regulated Ethical',
    badge: 'Zero-Interest Shari’ah',
  },
];

const HORIZON_DAYS = [30, 90, 180, 365] as const;

export function Landing() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sliderId = useId();

  // Read URL params with fallbacks
  const urlAmt = Number(searchParams.get('amt'));
  const urlDays = Number(searchParams.get('days'));
  const urlAsset = searchParams.get('asset');

  const surplus = !isNaN(urlAmt) && urlAmt >= 50000 && urlAmt <= 5000000 ? urlAmt : 150000;
  const days = HORIZON_DAYS.includes(urlDays as any) ? (urlDays as (typeof HORIZON_DAYS)[number]) : 180;
  const selectedAsset =
    ASSET_OPTIONS.find((a) => a.key === urlAsset || a.id === urlAsset) || ASSET_OPTIONS[0];

  const updateParam = (key: string, val: string | number) => {
    const next = new URLSearchParams(searchParams);
    next.set(key, String(val));
    setSearchParams(next, { replace: true });
  };

  // Compound Math
  const ledjaProjected = useMemo(
    () => Math.round(projectedValue(surplus, selectedAsset.apy, days)),
    [surplus, selectedAsset.apy, days]
  );

  // Bank benchmark: 1.0% p.a. simple interest on savings
  const bankProjected = useMemo(
    () => Math.round(surplus * (1 + 0.01 * (days / 365))),
    [surplus, days]
  );

  const gain = Math.max(0, ledjaProjected - bankProjected);

  const formattedDate = useMemo(
    () =>
      new Date().toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    []
  );

  return (
    <div className="min-h-screen bg-canvas text-ink selection:bg-brand/30 selection:text-brand">
      {/* ── 1. Sticky Glass Navigation Bar ── */}
      <header className="sticky top-0 z-50 border-b border-line bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Ledja" className="h-8 sm:h-9 w-auto object-contain" />
          </Link>

          <nav className="hidden items-center gap-6 md:flex text-sm font-medium text-ink-2">
            <a href="#how-it-works" className="hover:text-ink transition-colors">
              How it works
            </a>
            <a href="#simulator" className="hover:text-ink transition-colors">
              Yield Simulator
            </a>
            <a href="#security" className="hover:text-ink transition-colors">
              Security & NDPR
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button variant="primary" size="sm">
                Get started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* ── 2. Hero Section (2 Columns: 7/5 on 1200px container) ── */}
      <section className="relative overflow-hidden pt-12 pb-20 md:pt-20 md:pb-28">
        <div className="ambient-glow-emerald pointer-events-none" />
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left: 7 Cols */}
            <div className="lg:col-span-7 space-y-6 text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-subtle text-brand border border-brand/20 text-xs font-semibold">
                <Sparkles className="size-3.5" />
                <span>Deterministic Cash Flow Intelligence</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-ink font-display leading-[1.1]">
                Know what you can <span className="text-brand">safely invest</span> today.
              </h1>

              <p className="text-base sm:text-lg text-ink-2 max-w-[52ch] leading-relaxed">
                Ledja reads your bank statements, works out your safe surplus with fixed formulas,
                and helps you put idle naira to work. We never hold your money.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link to="/register">
                  <Button variant="primary" size="md" className="h-11 px-5 text-sm" icon={<ArrowRight className="size-4" />}>
                    Get started free
                  </Button>
                </Link>
                <a href="#simulator">
                  <Button variant="ghost" size="md" className="h-11 px-5 text-sm" icon={<ArrowDown className="size-4" />}>
                    Try the simulator
                  </Button>
                </a>
              </div>

              {/* Trust Badges Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-6 border-t border-line/80">
                <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
                  <ShieldCheck className="size-4 text-brand shrink-0" />
                  <span>NDPR compliant</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
                  <Wallet className="size-4 text-brand shrink-0" />
                  <span>CBN virtual NUBAN</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
                  <Scale className="size-4 text-brand shrink-0" />
                  <span>SEC-regulated custodian</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
                  <Lock className="size-4 text-brand shrink-0" />
                  <span>{COPY.bvnShort}</span>
                </div>
              </div>
            </div>

            {/* Right: 5 Cols (Layered Preview Stack) */}
            <div className="lg:col-span-5 relative">
              <div className="relative mx-auto max-w-md">
                {/* Back Card: Statement Parsing Preview */}
                <div className="rounded-2xl border border-line bg-surface-raised/60 p-4 shadow-sm space-y-2.5 select-none opacity-90 transform -rotate-1 scale-[0.98]">
                  <div className="flex items-center justify-between text-[11px] text-ink-3 pb-1 border-b border-line">
                    <span className="font-mono uppercase font-semibold">Bank Statement Parsing</span>
                    <span className="text-brand font-semibold">100% In-Memory</span>
                  </div>

                  <div className="space-y-2 text-xs font-mono">
                    <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-surface border border-line/60">
                      <span className="text-ink-3 truncate max-w-[140px]">POS/WEB PMT CHOWDECK</span>
                      <ArrowRight className="size-3 text-brand shrink-0" />
                      <span className="font-semibold text-ink">Chowdeck · Food</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-surface border border-line/60">
                      <span className="text-ink-3 truncate max-w-[140px]">NIP/TRF FRM DANGOTE</span>
                      <ArrowRight className="size-3 text-brand shrink-0" />
                      <span className="font-semibold text-good-text">Dangote · Salary</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-surface border border-line/60">
                      <span className="text-ink-3 truncate max-w-[140px]">NETFLIX.COM CA 0421</span>
                      <ArrowRight className="size-3 text-brand shrink-0" />
                      <span className="font-semibold text-ink">Netflix · Subscriptions</span>
                    </div>
                  </div>
                </div>

                {/* Front Glass Card: Compact Proposal (lifts 4px on hover) */}
                <div className="relative -mt-10 mx-2 rounded-2xl border border-brand/40 bg-surface/95 backdrop-blur-md p-5 shadow-lg transition-transform duration-200 hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-brand font-bold">
                        Verified Investment Proposal
                      </span>
                      <h4 className="text-sm font-bold text-ink mt-0.5">
                        Stanbic IBTC Money Market Fund
                      </h4>
                    </div>
                    <span className="num font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-good/15 text-good-text border border-good/20">
                      18.65% APY
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                    <div className="rounded-xl bg-surface-raised p-2.5 border border-line">
                      <span className="text-ink-3 text-[11px]">Proposed</span>
                      <div className="num font-bold text-ink text-sm mt-0.5">₦150,000</div>
                    </div>
                    <div className="rounded-xl bg-surface-raised p-2.5 border border-line">
                      <span className="text-ink-3 text-[11px]">In 180 Days</span>
                      <div className="num font-bold text-brand text-sm mt-0.5">₦163,205</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <DeterministicBadge />
                    <span className="text-[11px] font-semibold text-brand flex items-center gap-1">
                      Safe to invest <Check className="size-3" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. Interactive Cash Yield Simulator (#simulator) ── */}
      <section id="simulator" className="py-16 md:py-24 border-t border-line bg-surface/40 scroll-mt-12">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-brand font-mono">
              Interactive Return Calculator
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink font-display">
              See what your idle cash could earn.
            </h2>
            <p className="text-sm sm:text-base text-ink-2">
              Compare commercial bank yields against SEC-regulated money market instruments compounded over time.
            </p>
          </div>

          <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8 lg:p-10 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Inputs: 6 Cols */}
            <div className="lg:col-span-6 space-y-6">
              {/* Monthly Surplus Slider & Synced Currency Input */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor={sliderId}
                    className="text-xs font-bold text-ink uppercase tracking-wider"
                  >
                    Investable Lump Sum
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-ink-3">₦</span>
                    <input
                      type="number"
                      value={surplus}
                      step={10000}
                      min={50000}
                      max={5000000}
                      onChange={(e) => updateParam('amt', Number(e.target.value) || 50000)}
                      className="w-32 rounded-lg border border-line bg-surface-raised px-2.5 py-1 text-right font-mono text-sm font-bold text-ink focus:border-brand focus:outline-none"
                    />
                  </div>
                </div>

                <input
                  id={sliderId}
                  type="range"
                  min={50000}
                  max={2000000}
                  step={10000}
                  value={surplus}
                  onChange={(e) => updateParam('amt', e.target.value)}
                  className="w-full accent-brand cursor-pointer h-2 bg-surface-raised rounded-lg"
                />

                <div className="flex items-center justify-between text-[11px] font-mono text-ink-3">
                  <span>₦50,000</span>
                  <span>₦1,000,000</span>
                  <span>₦2,000,000</span>
                </div>
              </div>

              {/* Horizon Segmented Control */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-ink uppercase tracking-wider block">
                  Holding Horizon
                </label>
                <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-line bg-surface-raised p-1">
                  {HORIZON_DAYS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => updateParam('days', d)}
                      className={clsx(
                        'py-2 rounded-lg font-mono text-xs font-bold transition-all text-center cursor-pointer',
                        days === d
                          ? 'bg-surface text-brand shadow-xs border border-line'
                          : 'text-ink-3 hover:text-ink'
                      )}
                    >
                      {d} days
                    </button>
                  ))}
                </div>
              </div>

              {/* Asset Tabs */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-ink uppercase tracking-wider block">
                  Select SEC / CBN Regulated Instrument
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {ASSET_OPTIONS.map((a) => {
                    const isSelected = selectedAsset.id === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => updateParam('asset', a.key)}
                        className={clsx(
                          'flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer',
                          isSelected
                            ? 'border-brand bg-brand-subtle/20 shadow-xs'
                            : 'border-line bg-surface hover:bg-surface-raised/50'
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-ink truncate">{a.name}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-surface-raised text-ink-3 border border-line shrink-0">
                              {a.badge}
                            </span>
                          </div>
                          <span className="text-[11px] text-ink-3 block mt-0.5">{a.type}</span>
                        </div>
                        <span className="num font-mono text-sm font-extrabold text-good-text shrink-0 pl-2">
                          {a.apy}% APY
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11px] text-ink-3 leading-relaxed">
                {COPY.yieldDisclaimer.replace('{date}', formattedDate)}
              </p>
            </div>

            {/* Right Output: 6 Cols */}
            <div className="lg:col-span-6 rounded-2xl border border-line bg-surface-raised/40 p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-3">
                  Projected Value at Maturity
                </span>
                <span className="text-xs font-mono font-semibold text-brand">
                  {days} Days Duration
                </span>
              </div>

              {/* Commercial Bank comparison bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-2">Commercial Bank (1.0% p.a.)</span>
                  <span className="num font-mono font-semibold text-ink-2">
                    {money(bankProjected, 'NGN')}
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-surface-raised border border-line overflow-hidden">
                  <div
                    className="h-full bg-ink-3/40 rounded-full"
                    style={{ width: `${Math.min(100, (bankProjected / ledjaProjected) * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] text-ink-3 block">
                  Average savings interest before fees and levies
                </span>
              </div>

              {/* Ledja Compounded bar */}
              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-ink">Ledja Wealth Compounded ({selectedAsset.apy}%)</span>
                  <span className="num font-mono text-lg font-extrabold text-brand">
                    {money(ledjaProjected, 'NGN')}
                  </span>
                </div>
                <div className="h-4 w-full rounded-full bg-surface-raised border border-line overflow-hidden p-0.5">
                  <div className="h-full bg-brand rounded-full transition-all duration-300" style={{ width: '100%' }} />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-subtle text-brand border border-brand/20 text-xs font-bold">
                    <Sparkles className="size-3" />
                    +₦{gain.toLocaleString()} additional profit
                  </span>
                  <span className="text-[11px] font-mono text-ink-3">{selectedAsset.rating}</span>
                </div>
              </div>

              <div className="rounded-xl bg-surface p-3.5 border border-line text-[11px] text-ink-3 leading-relaxed">
                <span className="font-semibold text-ink">Mathematical certainty: </span>
                Formula: value = P × (1 + APY)^(days/365). Assumes you invest this amount once today.
                All assets are held by Cowrywise Trustees in your own name.
              </div>

              <Link to={`/register?surplus=${surplus}`} className="block">
                <Button variant="primary" size="md" className="w-full justify-center h-11 text-sm">
                  Start with ₦{surplus.toLocaleString()} surplus
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. Security & Transparency Bento (3 Tiles) ── */}
      <section id="security" className="py-16 md:py-24 max-w-[1200px] mx-auto px-4 sm:px-6 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-brand font-mono">
            Zero Custody Architecture
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink font-display">
            Built for security, auditability, and NDPR compliance.
          </h2>
          <p className="text-sm sm:text-base text-ink-2">
            Ledja is an intelligence layer, not a bank. We never take possession of your funds.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Tile 1: Non-Custodial by Design (Large 2 Cols on md) */}
          <div className="md:col-span-2 rounded-3xl border border-line bg-surface p-7 sm:p-9 space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-brand-subtle text-brand border border-brand/20">
                <Scale className="size-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-ink">Non-Custodial by Design</h3>
                <p className="text-xs text-ink-3">Separation of intelligence and capital</p>
              </div>
            </div>

            <p className="text-sm text-ink-2 leading-relaxed">
              Ledja acts strictly as a financial copilot. We analyse your statements to identify
              your safe monthly surplus. When you decide to invest, funds move directly from your bank
              to Cowrywise Trustees via your dedicated CBN-approved Virtual NUBAN.
            </p>

            {/* Simple Architecture Diagram */}
            <div className="rounded-2xl border border-line bg-surface-raised p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
              <div className="space-y-1 p-3 rounded-xl bg-surface border border-line">
                <span className="text-ink-3 text-[10px] uppercase font-bold">1. Intelligence Flow</span>
                <div className="text-ink font-semibold flex items-center gap-1.5">
                  <span>You</span>
                  <ArrowRight className="size-3 text-brand" />
                  <span>Ledja</span>
                </div>
                <p className="text-[11px] text-ink-3">In-memory statement parsing & math</p>
              </div>

              <div className="space-y-1 p-3 rounded-xl bg-surface border border-brand/30">
                <span className="text-brand text-[10px] uppercase font-bold">2. Capital Flow</span>
                <div className="text-ink font-semibold flex items-center gap-1.5">
                  <span>You</span>
                  <ArrowRight className="size-3 text-brand" />
                  <span className="text-brand font-bold">Cowrywise Trustees</span>
                </div>
                <p className="text-[11px] text-ink-3">Regulated SEC asset custody in your name</p>
              </div>
            </div>
          </div>

          {/* Tile 2: BVN Verified In-Memory */}
          <div className="rounded-3xl border border-line bg-surface p-7 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex size-10 items-center justify-center rounded-xl bg-brand-subtle text-brand border border-brand/20">
                <Lock className="size-5" />
              </div>
              <h3 className="text-lg font-bold text-ink">In-Memory BVN Verification</h3>
              <p className="text-xs text-ink-2 leading-relaxed">
                NDPR compliant identity checks. Your 11-digit BVN is verified once in-memory directly with NIBSS
                to provision your virtual account. We only store the last 4 digits for recognition.
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-raised p-3 text-xs font-mono text-ink-2 flex items-center justify-between">
              <span className="text-ink-3">Stored format:</span>
              <span className="font-bold text-brand">••• •••• 4821</span>
            </div>
          </div>

          {/* Tile 3: Emergency Runway Circuit Breaker (Full width or Col 3) */}
          <div className="md:col-span-3 rounded-3xl border border-line bg-surface p-7 sm:p-9 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-accent/15 text-accent border border-accent/20">
                  <Flame className="size-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-ink">Emergency-Fund Circuit Breakers</h3>
                  <p className="text-xs text-ink-3">Automatic capital preservation rules</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-brand-subtle text-brand border border-brand/20 text-xs font-bold font-mono self-start sm:self-auto">
                Safety Threshold: 3.0 Months
              </span>
            </div>

            <p className="text-sm text-ink-2 max-w-3xl leading-relaxed">
              If your liquid cash runway falls below 3.0 months of essential living expenses, or if your
              statement data is older than 21 days, Ledja immediately pauses new investment proposals and
              routes recommendations to liquid Money Market accounts.
            </p>

            {/* Mini Runway Simulation Bar */}
            <div className="rounded-2xl border border-line bg-surface-raised p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">Simulated Runway Health</span>
                <span className="num font-mono text-brand font-bold">6.2 Months (Safe)</span>
              </div>
              <div className="relative h-3 w-full rounded-full bg-surface border border-line overflow-hidden">
                <div className="h-full bg-brand rounded-full" style={{ width: '65%' }} />
                {/* 3 month threshold marker */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-critical z-10"
                  style={{ left: '30%' }}
                  title="3.0 Months Circuit Breaker Gate"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-ink-3">
                <span>0 Months</span>
                <span className="text-critical font-bold">▲ 3.0 Months Gate</span>
                <span>10+ Months</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5. Final CTA Section ── */}
      <section className="py-20 border-t border-line bg-surface/60">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 text-center space-y-6">
          <div className="inline-flex size-14 items-center justify-center rounded-2xl bg-brand text-on-brand shadow-lg">
            <PiggyBank className="size-7" />
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-ink font-display">
            Put your idle naira to work with mathematical certainty.
          </h2>
          <p className="text-base text-ink-2 max-w-xl mx-auto">
            Upload your first bank statement in 30 seconds. No card required, zero commitment.
          </p>
          <div className="pt-2">
            <Link to="/register">
              <Button variant="primary" size="md" className="h-11 px-6 text-sm" icon={<ArrowRight className="size-4" />}>
                Get started free today
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ── 6. Compliance & Legal Footer ── */}
      <footer className="border-t border-line bg-surface py-12 text-xs text-ink-3">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 space-y-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <img src="/logo.png" alt="Ledja" className="h-6 w-auto object-contain opacity-90" />
            </div>
            <p className="text-center sm:text-right text-[11px]">
              © {new Date().getFullYear()} Ledja Financial Technologies. All rights reserved.
            </p>
          </div>

          <p className="leading-relaxed text-[11px] border-t border-line/60 pt-4">
            <strong className="text-ink">Regulatory Notice: </strong>
            {COPY.nonCustodial} Virtual NUBAN accounts are issued by Wema Bank PLC in partnership with
            Cowrywise Financial Technology Limited, a fund manager duly licensed by the Securities and
            Exchange Commission (SEC) of Nigeria. Ledja is not a commercial bank and does not hold user deposits.
          </p>
        </div>
      </footer>
    </div>
  );
}
