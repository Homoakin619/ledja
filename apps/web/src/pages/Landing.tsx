import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  ArrowRight,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ChevronRight,
  Cpu,
  FileSpreadsheet,
  FileUp,
  Landmark,
  Lightbulb,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Logo } from '../components/Layout';
import { Button } from '../components/ui';

function BankLogo({ domain, name, code, bgClassName }: { domain: string; name: string; code: string; bgClassName?: string }) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div className={`flex size-6 items-center justify-center rounded-md border font-mono text-[9px] font-bold shrink-0 ${bgClassName || 'bg-surface-2 text-ink border-line'}`}>
        {code}
      </div>
    );
  }

  return (
    <div className="relative flex size-6 shrink-0 items-center justify-center rounded-md bg-white p-0.5 shadow-2xs border border-line/60 overflow-hidden">
      <img
        src={`https://www.google.com/s2/favicons?domain=${domain}&sz=128`}
        alt={`${name} logo`}
        className="size-full object-contain"
        onError={() => setHasError(true)}
      />
    </div>
  );
}

export function Landing() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [monthlyIncome, setMonthlyIncome] = useState(750000);
  const [estimatedCharges, setEstimatedCharges] = useState(15000);

  // Interactive bank parser live simulator state
  const [selectedSimBank, setSelectedSimBank] = useState(0);
  const [simProgress, setSimProgress] = useState(100);

  const simBanks = [
    {
      shortName: "GTBank",
      fullName: "Guaranty Trust Bank",
      fileType: "Encrypted PDF Statement",
      code: "GTB",
      domain: "gtbank.com",
      status: "82/82 Rows Reconciled",
      rows: [
        { date: "01-Apr-2026", narration: "POS CASH WITHDRAWAL 635 AKIN ADESOLA", type: "OUTFLOW", amount: "−₦1,700.00", bal: "₦843,470.15" },
        { date: "01-Apr-2026", narration: "NIBSS Instant Payment Outward to OPAY", type: "OUTFLOW", amount: "−₦54,500.00", bal: "₦788,970.15" },
        { date: "29-Apr-2026", narration: "ALLOWANCE FOR THE MONTH OF MAY", type: "INFLOW", amount: "+₦250,000.00", bal: "₦311,143.01" }
      ]
    },
    {
      shortName: "OPay",
      fullName: "OPay Digital Services",
      fileType: "CSV Multi-Column Export",
      code: "OPY",
      domain: "opayweb.com",
      status: "45/45 Rows Reconciled",
      rows: [
        { date: "05-Apr-2026", narration: "Transfer to KOLAWOLE AKINTUNDE", type: "OUTFLOW", amount: "−₦5,000.00", bal: "₦42,150.00" },
        { date: "12-Apr-2026", narration: "Received from AMIDAT OLAITAN", type: "INFLOW", amount: "+₦40,000.00", bal: "₦82,150.00" },
        { date: "20-Apr-2026", narration: "OPay Airtime Top-up MTN", type: "OUTFLOW", amount: "−₦1,000.00", bal: "₦81,150.00" }
      ]
    },
    {
      shortName: "Zenith",
      fullName: "Zenith Bank PLC",
      fileType: "Spatial Table PDF",
      code: "ZEN",
      domain: "zenithbank.com",
      status: "64/64 Rows Reconciled",
      rows: [
        { date: "02-Apr-2026", narration: "ATM WITHDRAWAL VICTORIA ISLAND", type: "OUTFLOW", amount: "−₦20,000.00", bal: "₦1,250,400.00" },
        { date: "10-Apr-2026", narration: "DIVIDEND PAYMENTS STANBIC ETF", type: "INFLOW", amount: "+₦85,200.00", bal: "₦1,335,600.00" },
        { date: "18-Apr-2026", narration: "SMS ALERT CHARGES Q1 2026", type: "OUTFLOW", amount: "−₦522.00", bal: "₦1,335,078.00" }
      ]
    },
    {
      shortName: "Kuda",
      fullName: "Kuda Microfinance Bank",
      fileType: "Digital Statement Export",
      code: "KDA",
      domain: "kuda.com",
      status: "28/28 Rows Reconciled",
      rows: [
        { date: "04-Apr-2026", narration: "Card Payment Spotify Sub", type: "OUTFLOW", amount: "−₦1,600.00", bal: "₦98,400.00" },
        { date: "14-Apr-2026", narration: "Salary Deposit Tech Ltd", type: "INFLOW", amount: "+₦650,000.00", bal: "₦748,400.00" },
        { date: "25-Apr-2026", narration: "Food Purchase Chowdeck", type: "OUTFLOW", amount: "−₦4,800.00", bal: "₦743,600.00" }
      ]
    }
  ];

  const triggerSim = (idx: number) => {
    setSelectedSimBank(idx);
    setSimProgress(0);
    setTimeout(() => setSimProgress(40), 100);
    setTimeout(() => setSimProgress(80), 250);
    setTimeout(() => setSimProgress(100), 450);
  };

  const marqueeTop = [
    { name: 'Guaranty Trust Bank', code: 'GTB', domain: 'gtbank.com', bg: 'bg-orange-500/10 text-orange-600 border-orange-500/20' },
    { name: 'Zenith Bank', code: 'ZEN', domain: 'zenithbank.com', bg: 'bg-red-500/10 text-red-600 border-red-500/20' },
    { name: 'Access Bank', code: 'ACC', domain: 'accessbankplc.com', bg: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
    { name: 'First Bank of Nigeria', code: 'FBN', domain: 'firstbanknigeria.com', bg: 'bg-amber-500/10 text-amber-600 border-amber-500/20' },
    { name: 'United Bank for Africa', code: 'UBA', domain: 'ubagroup.com', bg: 'bg-red-600/10 text-red-600 border-red-600/20' },
    { name: 'OPay Digital Services', code: 'OPY', domain: 'opayweb.com', bg: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
    { name: 'PalmPay Financial', code: 'PLM', domain: 'palmpay.com', bg: 'bg-purple-500/10 text-purple-600 border-purple-500/20' },
  ];

  const marqueeBottom = [
    { name: 'Kuda Microfinance Bank', code: 'KDA', domain: 'kuda.com', bg: 'bg-violet-500/10 text-violet-600 border-violet-500/20' },
    { name: 'Stanbic IBTC Bank', code: 'STB', domain: 'stanbicibtc.com', bg: 'bg-blue-600/10 text-blue-600 border-blue-600/20' },
    { name: 'Moniepoint Microfinance', code: 'MNP', domain: 'moniepoint.com', bg: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20' },
    { name: 'First City Monument Bank', code: 'FCM', domain: 'fcmb.com', bg: 'bg-amber-600/10 text-amber-700 border-amber-600/20' },
    { name: 'Wema Bank / ALAT', code: 'WMA', domain: 'wemabank.com', bg: 'bg-purple-600/10 text-purple-600 border-purple-600/20' },
    { name: 'Fidelity Bank', code: 'FDL', domain: 'fidelitybank.ng', bg: 'bg-teal-500/10 text-teal-600 border-teal-500/20' },
    { name: 'Standard Chartered', code: 'SCB', domain: 'sc.com', bg: 'bg-cyan-500/10 text-cyan-600 border-cyan-500/20' },
  ];

  // ROI / Savings calculation: ~65% of hidden bank charges + subscriptions recovered + 8% optimized budget savings
  const annualBankChargeSavings = Math.round(estimatedCharges * 12 * 0.75);
  const annualBudgetSavings = Math.round(monthlyIncome * 12 * 0.08);
  const totalAnnualSavings = annualBankChargeSavings + annualBudgetSavings;

  // Pinned Sticky Scroll Listener
  useEffect(() => {
    const handleScroll = () => {
      if (!sectionRef.current) return;
      const rect = sectionRef.current.getBoundingClientRect();
      const totalScroll = rect.height - window.innerHeight;
      if (totalScroll <= 0) return;
      const currentScroll = -rect.top;
      const progress = Math.max(0, Math.min(1, currentScroll / totalScroll));
      setScrollProgress(progress);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Calculate active step (0, 1, 2, 3) from scroll progress (0.0 to 1.0)
  const activeStep = Math.min(3, Math.floor(scrollProgress * 4));

  const steps = [
    { id: 'import', title: 'PDF & CSV Engine', icon: FileUp, tag: '100% Math Verification' },
    { id: 'cleaner', title: 'Counterparty Cleaner', icon: Search, tag: 'Smart Regex Rules' },
    { id: 'ai', title: 'AI Agent & Tools', icon: Bot, tag: 'Claude & Bloopy Ready' },
    { id: 'health', title: 'Health Score & Insights', icon: Lightbulb, tag: 'Ranked Decisions' },
  ];

  return (
    <div className="min-h-dvh bg-surface-1 text-ink selection:bg-primary/20 selection:text-primary font-sans antialiased">
      {/* Background Decorative Ambient Gradients */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-40 left-1/2 -z-10 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-primary/10 via-emerald-500/10 to-teal-500/5 blur-3xl opacity-70" />
        <div className="absolute top-1/3 -right-40 -z-10 h-[400px] w-[500px] rounded-full bg-blue-500/5 blur-3xl opacity-60" />
        <div className="absolute bottom-10 -left-40 -z-10 h-[500px] w-[600px] rounded-full bg-emerald-500/5 blur-3xl opacity-50" />
      </div>

      {/* Header / Navigation */}
      <header className="sticky top-0 z-50 border-b border-line/60 bg-surface/80 backdrop-blur-md transition-all">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Logo />

          <div className="flex items-center gap-3">
            <Link to="/login">
              <Button variant="ghost" size="sm" className="hidden sm:inline-flex">
                Sign In
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm" variant="primary" className="shadow-md shadow-primary/20">
                Get Started Free <ArrowRight className="ml-1.5 size-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative px-4 pt-16 pb-20 sm:px-6 sm:pt-24 lg:px-8 lg:pt-28">
        <div className="mx-auto max-w-5xl text-center">
          {/* Eyebrow Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary shadow-sm backdrop-blur">
            <Sparkles className="size-3.5 text-primary" />
            <span>THE INTELLIGENT MULTI-BANK OPERATING SYSTEM</span>
          </div>

          {/* Main Headline */}
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-ink sm:text-6xl lg:text-7xl">
            Stop losing money to hidden bank fees & messy statements. <br />
            <span className="bg-gradient-to-r from-primary via-emerald-600 to-teal-500 bg-clip-text text-transparent">
            One Ledja for all your accounts.
            </span>
          </h1>

          {/* Subheadline */}
          <p className="mx-auto mt-6 max-w-2xl text-lg text-ink-2 sm:text-xl leading-relaxed">
            Consolidate every bank account, wallet, and PDF statement into one real-time dashboard. 
            Ledja decodes cryptic narrations, unmasks hidden maintenance fees, and delivers AI-powered wealth guidance.
          </p>

          {/* Hero CTAs */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link to="/register">
              <Button variant="primary" size="md" className="h-12 px-8 text-base shadow-lg shadow-primary/25">
                Claim Your Free Ledja <ArrowRight className="ml-2 size-4" />
              </Button>
            </Link>
            <a href="#interactive-demo">
              <Button variant="secondary" size="md" className="h-12 border border-line bg-surface/60 px-6 text-base backdrop-blur">
                See Live Demo <ChevronRight className="ml-1 size-4" />
              </Button>
            </a>
          </div>

          {/* Micro Trust Indicators */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted font-medium">
            <div className="flex items-center gap-1.5">
              <Check className="size-3.5 text-good font-bold" /> Instant Setup in 60 Seconds
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="size-3.5 text-good font-bold" /> 100% Math Reconciliation
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="size-3.5 text-good font-bold" /> Bank-Grade Argon2id Security
            </div>
          </div>

          {/* Interactive Hero Dashboard Mockup */}
          <div className="relative mt-14 sm:mt-16">
            <div className="absolute -inset-1 rounded-3xl bg-gradient-to-r from-primary/30 via-emerald-500/20 to-teal-500/30 opacity-70 blur-xl transition-all" />
            <div className="relative overflow-hidden rounded-2xl border border-line/80 bg-surface/90 shadow-2xl backdrop-blur-xl">
              {/* Fake App Browser Header */}
              <div className="flex items-center justify-between border-b border-line bg-surface-2/60 px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="size-3 rounded-full bg-red-400/80" />
                  <div className="size-3 rounded-full bg-amber-400/80" />
                  <div className="size-3 rounded-full bg-emerald-400/80" />
                  <span className="ml-2 text-xs font-medium text-muted">ledger.app/dashboard</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-2.5 py-0.5 font-semibold text-good">
                    <ShieldCheck className="size-3" /> Reconciled
                  </span>
                </div>
              </div>

              {/* Fake App Content Showcase */}
              <div className="p-6 text-left sm:p-8">
                <div className="grid gap-6 lg:grid-cols-3">
                  {/* Health Score Tile */}
                  <div className="rounded-xl border border-line bg-surface p-5 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-semibold text-muted">
                      <span>FINANCIAL HEALTH SCORE</span>
                      <span className="text-good font-bold">88 / 100</span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-4xl font-extrabold tracking-tight text-ink">88</span>
                      <span className="text-sm font-medium text-muted">/ 100</span>
                    </div>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full w-[88%] rounded-full bg-gradient-to-r from-primary to-emerald-500" />
                    </div>
                    <p className="mt-3 text-xs text-ink-2">
                      Emergency fund covers <strong>4.8 months</strong>. Spending is within the 50/30/20 rule.
                    </p>
                  </div>

                  {/* Net Worth & Cashflow Card */}
                  <div className="rounded-xl border border-line bg-surface p-5 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-semibold text-muted">
                      <span>TOTAL RECONCILED BALANCE</span>
                      <span className="text-good-text font-semibold">+14.2% this mo</span>
                    </div>
                    <div className="mt-3 text-3xl font-bold tracking-tight text-ink">₦4,850,420.00</div>
                    <div className="mt-4 flex gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2">
                        <Landmark className="size-3 text-primary" /> 5 Accounts Connected
                      </span>
                    </div>
                  </div>

                  {/* AI Assistant Quick Callout */}
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-bold text-primary uppercase tracking-wider">
                      <Bot className="size-4" />
                      <span>AI Fee Inspector</span>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-ink font-medium">
                      "You spent ₦18,450 on bank fees & SMS alerts this quarter. Switching to email alerts will save ₦14,000 yearly."
                    </p>
                    <div className="mt-3 text-[11px] font-semibold text-primary underline cursor-pointer">
                      View full recommendation →
                    </div>
                  </div>
                </div>

                {/* Cleaned Transactions Sample Feed */}
                <div className="mt-6 rounded-xl border border-line bg-surface p-5 shadow-sm">
                  <div className="flex items-center justify-between pb-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">Automated Merchant Cleaning</span>
                    <span className="text-xs font-medium text-emerald-600">Auto-Categorised</span>
                  </div>
                  <div className="space-y-3">
                    {[
                      { raw: "NIP/TRF/FROM/JOHN DOE/GTB/009182371", clean: "John Doe", type: "INFLOW", category: "Transfer", amount: "+₦150,000.00" },
                      { raw: "POS WEB PURCHASE NETFLIX.COM LOS GATOS", clean: "Netflix", type: "OUTFLOW", category: "Subscriptions", amount: "−₦5,500.00" },
                      { raw: "VALUE ADDED TAX SMS ALERT CHARGE 29MAR26", clean: "GTBank SMS Charge", type: "OUTFLOW", category: "Bank Fees", amount: "−₦522.00" }
                    ].map((tx, idx) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/60 bg-surface-2/40 p-3 text-xs sm:flex-nowrap">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-ink">{tx.clean}</span>
                            <span className="rounded bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-ink-2">{tx.category}</span>
                          </div>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-muted">{tx.raw}</p>
                        </div>
                        <span className={`font-mono text-sm font-semibold ${tx.type === 'INFLOW' ? 'text-good-text' : 'text-ink'}`}>
                          {tx.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* High-Impact Comparison Section: Why Smart Earners Switch to Ledja */}
      <section className="border-t border-line/60 bg-surface-2/30 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-xs font-bold uppercase tracking-wider text-primary">WHY SMART EARNERS SWITCH</h2>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Stop Managing Finances in the Dark
            </p>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-2">
            {/* The Old Way */}
            <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-7">
              <div className="flex items-center gap-2 font-bold text-red-600 text-sm uppercase tracking-wider">
                <span className="flex size-2.5 rounded-full bg-red-500" />
                The Old Way: Cryptic & Costly
              </div>
              <ul className="mt-5 space-y-4 text-xs text-ink-2">
                <li className="flex items-start gap-3">
                  <span className="text-red-500 font-bold text-sm">✕</span>
                  <span><strong>Cryptic bank narrations:</strong> Raw codes like <code>POS WEB 3PG00001</code> hide real merchant names and fee leaks.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-red-500 font-bold text-sm">✕</span>
                  <span><strong>Silent fee erosion:</strong> Unrecognized SMS charges, stamp duties, and EMTL fees drain thousands annually unnoticed.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-red-500 font-bold text-sm">✕</span>
                  <span><strong>Fragmented tracking:</strong> Logging into 5 banking apps just to calculate your actual monthly net worth.</span>
                </li>
              </ul>
            </div>

            {/* The Ledja Way */}
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-7 shadow-sm">
              <div className="flex items-center gap-2 font-bold text-emerald-600 text-sm uppercase tracking-wider">
                <span className="flex size-2.5 rounded-full bg-emerald-500" />
                The Ledja Way: Pure Financial Clarity
              </div>
              <ul className="mt-5 space-y-4 text-xs text-ink">
                <li className="flex items-start gap-3">
                  <span className="text-emerald-600 font-bold text-sm">✓</span>
                  <span><strong>Clean merchant clarity:</strong> Cryptic bank codes automatically convert into clean brand names (Netflix, Spotify, Chowdeck).</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-emerald-600 font-bold text-sm">✓</span>
                  <span><strong>Unmasked fee recovery:</strong> Automated rule checks highlight hidden maintenance charges and advise on how to eliminate them.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-emerald-600 font-bold text-sm">✓</span>
                  <span><strong>Unified net worth & AI advice:</strong> One real-time ledger backed by an autonomous AI agent to guide your cashflow.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ANIMATED FINANCIAL INSTITUTIONS MARQUEE & LIVE PARSER SIMULATOR */}
      <section id="institutions" className="border-y border-line/80 bg-surface/60 py-16 backdrop-blur-md overflow-hidden">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-600 shadow-xs">
              <Zap className="size-3.5 text-emerald-600" /> INSTITUTIONAL PARSING ENGINE
            </div>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Supported Financial Institutions
            </h2>
            <p className="mt-3 text-sm text-ink-2">
              Extracts precise transactions from PDF statements and CSV exports with 100% mathematical reconciliation.
            </p>
          </div>

          {/* DUAL INFINITE MARQUEE STREAMS */}
          <div className="relative mt-12 space-y-4">
            {/* Gradient Mask Overlays */}
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-surface to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-surface to-transparent" />

            {/* Marquee Row 1 (Moving Left) */}
            <div className="overflow-hidden">
              <div className="animate-marquee-left gap-4">
                {[...marqueeTop, ...marqueeTop].map((item, idx) => (
                  <div
                    key={idx}
                    className="group flex shrink-0 items-center gap-3 rounded-xl border border-line/80 bg-surface px-5 py-3 shadow-xs backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
                  >
                    <BankLogo domain={item.domain} name={item.name} code={item.code} bgClassName={item.bg} />
                    <span className="text-xs font-semibold text-ink tracking-tight">{item.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Marquee Row 2 (Moving Right) */}
            <div className="overflow-hidden">
              <div className="animate-marquee-right gap-4">
                {[...marqueeBottom, ...marqueeBottom].map((item, idx) => (
                  <div
                    key={idx}
                    className="group flex shrink-0 items-center gap-3 rounded-xl border border-line/80 bg-surface px-5 py-3 shadow-xs backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
                  >
                    <BankLogo domain={item.domain} name={item.name} code={item.code} bgClassName={item.bg} />
                    <span className="text-xs font-semibold text-ink tracking-tight">{item.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* INTERACTIVE PARSE TEST SIMULATOR SANDBOX */}
          <div className="mt-16 mx-auto max-w-4xl overflow-hidden rounded-2xl border border-line/80 bg-surface shadow-xl">
            {/* Top Control Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-surface-2/40 px-6 py-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                <Cpu className="size-4 text-primary" />
                <span>Live Table Extraction Engine</span>
              </div>
              
              {/* Institution Selectors */}
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-line bg-surface p-1">
                {simBanks.map((b, idx) => (
                  <button
                    key={idx}
                    onClick={() => triggerSim(idx)}
                    className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs transition-all ${
                      selectedSimBank === idx
                        ? 'bg-primary text-on-primary font-semibold shadow-sm'
                        : 'text-ink-2 hover:bg-surface-2 hover:text-ink font-medium'
                    }`}
                  >
                    <BankLogo domain={b.domain} name={b.shortName} code={b.code} />
                    <span>{b.shortName}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Live Parsing Display */}
            <div className="p-6">
              {/* Header Status Line */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                <div className="flex items-center gap-3">
                  <BankLogo domain={simBanks[selectedSimBank]?.domain} name={simBanks[selectedSimBank]?.fullName} code={simBanks[selectedSimBank]?.code} />
                  <div>
                    <div className="text-sm font-bold text-ink">{simBanks[selectedSimBank]?.fullName}</div>
                    <div className="text-xs text-muted">{simBanks[selectedSimBank]?.fileType}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-good/10 px-3 py-1 text-xs font-semibold text-good-text">
                    <CheckCircle2 className="size-3.5 text-good" />
                    {simBanks[selectedSimBank]?.status}
                  </span>
                </div>
              </div>

              {/* Progress Bar Animation */}
              {simProgress < 100 && (
                <div className="mt-4">
                  <div className="flex justify-between text-[11px] font-medium text-muted">
                    <span>Extracting spatial table geometry...</span>
                    <span className="font-mono">{simProgress}%</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full bg-primary transition-all duration-300"
                      style={{ width: `${simProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Reconciled Transaction Table Preview */}
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                      <th className="py-2.5 pr-4 font-semibold">Date</th>
                      <th className="py-2.5 px-4 font-semibold">Narration</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                      <th className="py-2.5 pl-4 font-semibold text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/40 font-mono">
                    {simBanks[selectedSimBank]?.rows.map((r, i) => (
                      <tr key={i} className="group hover:bg-surface-2/50 transition-colors">
                        <td className="py-3 pr-4 text-muted font-sans font-medium whitespace-nowrap">{r.date}</td>
                        <td className="py-3 px-4 font-sans font-medium text-ink max-w-[260px] truncate">{r.narration}</td>
                        <td className={`py-3 px-4 text-right font-semibold whitespace-nowrap ${r.type === 'INFLOW' ? 'text-good-text' : 'text-ink'}`}>
                          {r.amount}
                        </td>
                        <td className="py-3 pl-4 text-right text-muted whitespace-nowrap">{r.bal}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* KEY METRICS CARDS */}
          <div className="mt-14 grid grid-cols-2 gap-6 md:grid-cols-4">
            <div className="group rounded-2xl border border-line bg-surface p-6 text-center shadow-xs transition-all hover:border-primary/40 hover:shadow-lg">
              <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-good/10 text-good">
                <CheckCircle2 className="size-5" />
              </div>
              <p className="mt-3 text-3xl font-extrabold text-ink sm:text-4xl">100%</p>
              <p className="mt-1 text-xs font-semibold text-muted">Math Reconciliation</p>
            </div>

            <div className="group rounded-2xl border border-line bg-surface p-6 text-center shadow-xs transition-all hover:border-primary/40 hover:shadow-lg">
              <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Brain className="size-5" />
              </div>
              <p className="mt-3 text-3xl font-extrabold text-ink sm:text-4xl">30+</p>
              <p className="mt-1 text-xs font-semibold text-muted">Pre-Built Bank Rules</p>
            </div>

            <div className="group rounded-2xl border border-line bg-surface p-6 text-center shadow-xs transition-all hover:border-primary/40 hover:shadow-lg">
              <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                <Zap className="size-5" />
              </div>
              <p className="mt-3 text-3xl font-extrabold text-ink sm:text-4xl">&lt; 5s</p>
              <p className="mt-1 text-xs font-semibold text-muted">PDF Extraction Speed</p>
            </div>

            <div className="group rounded-2xl border border-line bg-surface p-6 text-center shadow-xs transition-all hover:border-primary/40 hover:shadow-lg">
              <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600">
                <Lock className="size-5" />
              </div>
              <p className="mt-3 text-3xl font-extrabold text-ink sm:text-4xl">0%</p>
              <p className="mt-1 text-xs font-semibold text-muted">Data Shared or Sold</p>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Capabilities Grid */}
      <section id="features" className="py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-xs font-bold uppercase tracking-wider text-primary">UNFAIR FINANCIAL ADVANTAGE</h2>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Everything You Need to Master Multi-Account Wealth
            </p>
            <p className="mt-4 text-base text-ink-2">
              No generic spreadsheets. Ledja delivers institutional-grade financial intelligence tailored for ambitious earners.
            </p>
          </div>

          <div className="mt-16 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: FileSpreadsheet,
                title: "Flawless Spatial Table Parsing",
                desc: "Extracts password-protected PDFs and multi-column CSV exports instantly with zero missing row errors and 100% mathematical balance verification."
              },
              {
                icon: Search,
                title: "Automated Merchant Intelligence",
                desc: "Strips raw POS terminal codes and NIP reference numbers, converting cryptic bank strings into clean merchant names and spending categories."
              },
              {
                icon: Brain,
                title: "Autonomous Read-Only AI Advisor",
                desc: "Ask questions in plain English or Pidgin to uncover hidden cost spikes, recurring subscription traps, and optimal cashflow opportunities."
              },
              {
                icon: Shield,
                title: "Real-Time Health & Runway Audit",
                desc: "Get an instant 0–100 financial health score, track your 50/30/20 budget allocations, and monitor emergency cash runway coverage."
              },
              {
                icon: RefreshCw,
                title: "Eliminate Silent Bank Charges",
                desc: "Pre-configured rules for Nigerian bank charges (SMS alerts, stamp duties, EMTL, NIP fees). Create custom regex rules that auto-clean past & future imports."
              },
              {
                icon: Lock,
                title: "Bank-Grade Privacy & Stealth Mode",
                desc: "1-click stealth mode masks sensitive balances in public. Your financial records are encrypted with Argon2id and strictly private."
              }
            ].map((f, i) => (
              <div
                key={i}
                className="group relative rounded-2xl border border-line bg-surface p-7 shadow-xs transition-all hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5"
              >
                <div className="inline-flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-on-primary">
                  <f.icon className="size-6" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-ink">{f.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-ink-2">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PINNED STICKY SCROLL REVEAL WALKTHROUGH */}
      <section id="interactive-demo" ref={sectionRef} className="relative h-[360vh] border-t border-line/60 bg-surface-2/40">
        {/* Pinned Sticky Viewport Shell */}
        <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden py-4">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            
            {/* Header & Step Badges */}
            <div className="text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary shadow-xs">
                <Sparkles className="size-3.5 text-primary" />
                <span>FOUR STEPS TO FINANCIAL CLARITY</span>
              </div>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
                How Ledja Transforms Your Financial Life
              </h2>
              <p className="mt-2 text-sm text-ink-2">
                Experience seamless multi-account tracking in four effortless steps.
              </p>

              {/* Progress Steps Indicators Bar */}
              <div className="mt-6 flex flex-wrap justify-center gap-2 sm:gap-3">
                {steps.map((s, idx) => {
                  const isCurrent = activeStep === idx;
                  const isPassed = activeStep > idx;
                  return (
                    <div
                      key={s.id}
                      className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-300 ${
                        isCurrent
                          ? 'border-primary bg-primary text-on-primary shadow-lg shadow-primary/25 scale-105'
                          : isPassed
                          ? 'border-primary/30 bg-primary/10 text-primary'
                          : 'border-line bg-surface text-muted opacity-60'
                      }`}
                    >
                      <s.icon className="size-3.5" />
                      <span>{idx + 1}. {s.title}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Stacked Animated Cards Container */}
            <div className="relative mt-8 min-h-[440px] w-full overflow-hidden rounded-2xl border border-line/80 bg-surface shadow-2xl backdrop-blur-xl">
              
              {/* Card 0: PDF & CSV Import */}
              <div
                className={`absolute inset-0 p-6 sm:p-8 flex flex-col justify-between transition-all duration-500 ease-out ${
                  activeStep === 0
                    ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto z-10'
                    : activeStep > 0
                    ? 'opacity-0 scale-95 -translate-y-8 pointer-events-none z-0'
                    : 'opacity-0 scale-95 translate-y-8 pointer-events-none z-0'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                      <FileUp className="size-3.5" /> STEP 1 · PDF & CSV TABLE ENGINE
                    </span>
                    <span className="text-xs font-semibold text-good">100% Math Verification</span>
                  </div>

                  <h3 className="mt-4 text-2xl font-bold text-ink">Upload Encrypted PDFs or Bank CSVs</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">
                    Drag and drop statements from GTBank, Zenith, Access, FirstBank, or OPay. Ledja detects spatial table geometry, verifies exact decimal balances, and filters duplicate fingerprints automatically.
                  </p>

                  <div className="mt-6 rounded-xl border border-line bg-surface-2/60 p-5 font-mono text-xs shadow-inner">
                    <div className="flex items-center justify-between border-b border-line pb-3 font-sans font-semibold text-ink">
                      <span>Parsed Table Output</span>
                      <span className="text-good-text font-bold">82 Rows Reconciled</span>
                    </div>
                    <div className="mt-3 space-y-2 text-[11px]">
                      <div className="flex justify-between border-b border-line/40 pb-2 font-semibold text-muted">
                        <span>DATE</span><span>NARRATION</span><span>DEBIT</span><span>CREDIT</span><span>BALANCE</span>
                      </div>
                      <div className="flex justify-between text-ink">
                        <span>01-Apr-2026</span><span className="truncate max-w-[140px]">Cash POS Withdrawal</span><span>1,700.00</span><span>—</span><span>843,470.15</span>
                      </div>
                      <div className="flex justify-between text-ink">
                        <span>01-Apr-2026</span><span className="truncate max-w-[140px]">NIBSS Instant Transfer</span><span>54,500.00</span><span>—</span><span>788,970.15</span>
                      </div>
                      <div className="flex justify-between text-ink">
                        <span>29-Apr-2026</span><span className="truncate max-w-[140px]">ALLOWANCE MAY</span><span>—</span><span className="text-good-text">250,000.00</span><span>311,143.01</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2.5 py-1 text-ink-2">
                    <CheckCircle2 className="size-3 text-good" /> Encrypted PDF Passwords
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2.5 py-1 text-ink-2">
                    <CheckCircle2 className="size-3 text-good" /> 1-Click Import Undo
                  </span>
                </div>
              </div>

              {/* Card 1: Counterparty Cleaner */}
              <div
                className={`absolute inset-0 p-6 sm:p-8 flex flex-col justify-between transition-all duration-500 ease-out ${
                  activeStep === 1
                    ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto z-10'
                    : activeStep > 1
                    ? 'opacity-0 scale-95 -translate-y-8 pointer-events-none z-0'
                    : 'opacity-0 scale-95 translate-y-8 pointer-events-none z-0'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600">
                      <Search className="size-3.5" /> STEP 2 · COUNTERPARTY CLEANER
                    </span>
                    <span className="text-xs font-semibold text-emerald-600">30+ Rules Built-In</span>
                  </div>

                  <h3 className="mt-4 text-2xl font-bold text-ink">Turn Messy Strings Into Clean Merchants</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">
                    Say goodbye to confusing bank codes. Ledja isolates merchants and counterparties, categorising SMS alerts, stamp duties, utility tokens, and transfers instantly.
                  </p>

                  <div className="mt-6 space-y-3">
                    <div className="rounded-xl border border-line bg-surface-2/60 p-4 text-xs">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted">RAW BANK NARRATION:</span>
                      <p className="mt-1 font-mono text-ink">POS WEB PURCHASE TRANSACTION WEB PUR 3PG00001 SPOTIFYNG EMO LANG</p>
                    </div>

                    <div className="flex justify-center text-emerald-600">
                      <ChevronRight className="size-5 rotate-90" />
                    </div>

                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">CLEANED COUNTERPARTY & CATEGORY:</span>
                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-base font-bold text-ink">Spotify</span>
                        <span className="rounded bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600">Subscriptions</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  {['NIP Charges', 'SMS Alert Fees', 'IKEDC Power', 'MTN/Airtel Data', 'Bolt/Uber'].map((r, i) => (
                    <span key={i} className="rounded-md border border-line bg-surface px-2.5 py-1 text-ink-2">
                      {r}
                    </span>
                  ))}
                </div>
              </div>

              {/* Card 2: AI Agent & Tools */}
              <div
                className={`absolute inset-0 p-6 sm:p-8 flex flex-col justify-between transition-all duration-500 ease-out ${
                  activeStep === 2
                    ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto z-10'
                    : activeStep > 2
                    ? 'opacity-0 scale-95 -translate-y-8 pointer-events-none z-0'
                    : 'opacity-0 scale-95 translate-y-8 pointer-events-none z-0'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/10 px-3 py-1 text-xs font-semibold text-teal-600">
                      <Bot className="size-3.5" /> STEP 3 · AI AGENT & TOOLS
                    </span>
                    <span className="text-xs font-semibold text-teal-600">Claude & Bloopy Engines</span>
                  </div>

                  <h3 className="mt-4 text-2xl font-bold text-ink">Natural Language Financial Agent</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">
                    Ask questions about your finances in plain English or Pidgin. The AI agent executes 10 read-only tool routes to calculate spending habits and spot hidden price increases.
                  </p>

                  <div className="mt-6 rounded-xl border border-line bg-surface-2/60 p-5 text-xs space-y-3 font-sans">
                    <div className="rounded-lg bg-surface p-3 text-ink-2 shadow-xs">
                      <span className="font-semibold text-ink">User:</span> "How much did I spend on subscriptions and bank charges this quarter?"
                    </div>

                    <div className="rounded-lg border border-teal-500/20 bg-teal-500/5 p-3 text-ink space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-teal-600">
                        <Sparkles className="size-3.5" /> Ledja AI Response:
                      </div>
                      <p className="leading-relaxed">
                        This quarter you spent <strong>₦14,500</strong> on subscriptions (Netflix, Spotify, Apple) and <strong>₦3,420</strong> on bank SMS & transfer charges. Switching SMS alerts to email will save ₦13,680 per year.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2.5 py-1 text-ink-2">
                    <CheckCircle2 className="size-3 text-good" /> Read-only tools (Zero risk of fund movement)
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2.5 py-1 text-ink-2">
                    <CheckCircle2 className="size-3 text-good" /> MCP Server Support for Claude Desktop
                  </span>
                </div>
              </div>

              {/* Card 3: Health Score & Insights */}
              <div
                className={`absolute inset-0 p-6 sm:p-8 flex flex-col justify-between transition-all duration-500 ease-out ${
                  activeStep === 3
                    ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto z-10'
                    : 'opacity-0 scale-95 translate-y-8 pointer-events-none z-0'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-600">
                      <Lightbulb className="size-3.5" /> STEP 4 · HEALTH SCORE & INSIGHTS
                    </span>
                    <span className="text-xs font-semibold text-amber-600">Ranked Decision Recommendations</span>
                  </div>

                  <h3 className="mt-4 text-2xl font-bold text-ink">Real-Time Wealth Guidance</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">
                    Ledja calculates your financial health score (0-100), tracks emergency fund runway, checks 50/30/20 budget allocations, and ranks decisions by monthly impact.
                  </p>

                  <div className="mt-6 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-line bg-surface p-4 shadow-xs">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted">Health Score</span>
                        <span className="text-good font-bold">88 / 100</span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-2">
                        <div className="h-full w-[88%] bg-gradient-to-r from-primary to-emerald-500" />
                      </div>
                      <p className="mt-2 text-[11px] text-ink-2">Emergency fund covers 4.8 months of living expenses.</p>
                    </div>

                    <div className="rounded-xl border border-line bg-surface p-4 shadow-xs">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted">Detected Fee Spike</span>
                        <span className="text-primary font-bold">+₦4,960/yr</span>
                      </div>
                      <p className="mt-2 text-[11px] text-ink-2">Mostly SMS alerts; switch to free email alerts to eliminate.</p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2.5 py-1 text-ink-2">
                    <CheckCircle2 className="size-3 text-good" /> Ranked by Monthly Financial Impact
                  </span>
                </div>
              </div>

            </div>

          </div>
        </div>
      </section>

      {/* Interactive Savings / Fee Recovery Calculator */}
      <section id="calculator" className="py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-xs font-bold uppercase tracking-wider text-primary">ANNUAL RECOVERY ESTIMATOR</h2>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Calculate How Much Hidden Money Ledja Reclaims
            </p>
            <p className="mt-4 text-base text-ink-2">
              The average user recovers ₦120,000+ per year by identifying unmasked bank charges, eliminating duplicate subscriptions, and optimizing cashflow.
            </p>
          </div>

          <div className="mt-12 mx-auto max-w-4xl rounded-2xl border border-line bg-surface p-8 shadow-xl">
            <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
              {/* Sliders Controls */}
              <div className="space-y-6">
                <div>
                  <div className="flex justify-between text-sm font-semibold text-ink">
                    <span>Monthly Income</span>
                    <span className="text-primary font-bold">₦{monthlyIncome.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min={100000}
                    max={5000000}
                    step={50000}
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                    className="mt-3 w-full accent-primary cursor-pointer"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-muted">
                    <span>₦100k</span><span>₦5M+</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-sm font-semibold text-ink">
                    <span>Estimated Monthly Bank Fees & Subscriptions</span>
                    <span className="text-primary font-bold">₦{estimatedCharges.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min={2000}
                    max={100000}
                    step={1000}
                    value={estimatedCharges}
                    onChange={(e) => setEstimatedCharges(Number(e.target.value))}
                    className="mt-3 w-full accent-primary cursor-pointer"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-muted">
                    <span>₦2,000</span><span>₦100,000+</span>
                  </div>
                </div>
              </div>

              {/* Savings Result Card */}
              <div className="rounded-xl border border-primary/20 bg-gradient-to-br from-primary/10 via-emerald-500/5 to-teal-500/10 p-7 text-center">
                <span className="text-xs font-bold uppercase tracking-wider text-primary">Estimated Annual Value Recovered</span>
                <p className="mt-3 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
                  ₦{totalAnnualSavings.toLocaleString()}
                </p>
                <p className="mt-2 text-xs font-medium text-ink-2">
                  Recovered from ₦{annualBankChargeSavings.toLocaleString()} in fee leaks + ₦{annualBudgetSavings.toLocaleString()} in budget optimization.
                </p>
                <Link to="/register" className="mt-6 block">
                  <Button variant="primary" size="md" className="w-full shadow-md shadow-primary/20">
                    Start Recovering Your Wealth Now <ArrowRight className="ml-2 size-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Security & Privacy Commitment */}
      <section id="security" className="border-t border-line/60 bg-surface-2/30 py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-xs font-bold uppercase tracking-wider text-primary">ENTERPRISE-GRADE SECURITY</h2>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Built With Uncompromising Privacy Primitives
            </p>
            <p className="mt-4 text-base text-ink-2">
              We treat your financial records as strictly confidential. You retain 100% control over your data.
            </p>
          </div>

          <div className="mt-16 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            {[
              { title: "Argon2id Key Derivation", desc: "Passphrases and credentials are authenticated using industry-leading Argon2id key derivation algorithms." },
              { title: "Read-Only AI Agent Tools", desc: "The AI agent operates strictly via read-only schema tools. It can never initiate transfers or move funds." },
              { title: "1-Click Balance Stealth Mode", desc: "Instantly mask sensitive account balances in public environments with local device privacy controls." },
              { title: "Zero Data Selling", desc: "We never monetize your financial history or share transaction telemetry with third-party advertisers." }
            ].map((sec, idx) => (
              <div key={idx} className="rounded-xl border border-line bg-surface p-6 shadow-xs">
                <ShieldCheck className="size-7 text-primary" />
                <h3 className="mt-4 text-base font-bold text-ink">{sec.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-2">{sec.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final Call-To-Action Showcase Banner */}
      <section className="relative overflow-hidden py-24 sm:py-32">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-line bg-surface p-8 sm:p-14 shadow-2xl">
            {/* Ambient Background Lighting Gradients */}
            <div className="pointer-events-none absolute -top-32 -left-32 size-96 rounded-full bg-primary/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-32 -right-32 size-96 rounded-full bg-emerald-500/20 blur-3xl" />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px] opacity-25" />

            <div className="relative z-10 mx-auto max-w-3xl text-center">
              {/* Eyebrow Live Badge */}
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold text-emerald-600 shadow-xs">
                <Sparkles className="size-3.5 text-emerald-600" />
                <span>ORGANIZED MULTI-ACCOUNT INSIGHTS & SPENDING CLARITY</span>
              </div>

              {/* Main Headline */}
              <h2 className="mt-6 text-3xl font-extrabold tracking-tight text-ink sm:text-5xl sm:leading-tight">
                Ready to take full command of your financial future?
              </h2>

              {/* Subheadline */}
              <p className="mt-4 text-base text-ink-2 sm:text-lg leading-relaxed">
                Consolidate your bank accounts, unmask hidden maintenance fees, and experience 100% precision multi-account intelligence in under 60 seconds.
              </p>

              {/* Feature Chips Row */}
              <div className="mt-8 flex flex-wrap justify-center gap-3 text-xs font-semibold">
                <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2/60 px-4 py-2 text-ink shadow-xs">
                  <CheckCircle2 className="size-4 text-emerald-600" />
                  <span>100% Math Reconciliation</span>
                </div>
                <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2/60 px-4 py-2 text-ink shadow-xs">
                  <Zap className="size-4 text-emerald-600" />
                  <span>Instant PDF & CSV Parsing</span>
                </div>
                <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2/60 px-4 py-2 text-ink shadow-xs">
                  <ShieldCheck className="size-4 text-emerald-600" />
                  <span>Argon2id Encrypted Privacy</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
                <Link to="/register">
                  <Button variant="primary" size="md" className="h-13 px-9 text-base shadow-xl shadow-primary/30 font-bold">
                    Claim Your Free Ledja <ArrowRight className="ml-2 size-5" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="secondary" size="md" className="h-13 border border-line bg-surface/80 px-7 text-base font-semibold text-ink backdrop-blur hover:bg-surface-2">
                    Sign In to Dashboard
                  </Button>
                </Link>
              </div>

              {/* Bottom Guarantee Note */}
              <p className="mt-6 text-xs text-muted font-medium">
                No credit card required • Free forever starter tier • Setup takes 60 seconds
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line/80 bg-surface py-12">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6 lg:px-8">
          <Logo />
          <p className="text-xs text-muted">
            © {new Date().getFullYear()} Ledja Inc. All rights reserved. Built with privacy and precision.
          </p>
          <div className="flex gap-6 text-xs text-ink-2">
            <Link to="/login" className="hover:text-ink">Sign In</Link>
            <Link to="/register" className="hover:text-ink">Register</Link>
            <a href="#security" className="hover:text-ink">Privacy Policy</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
