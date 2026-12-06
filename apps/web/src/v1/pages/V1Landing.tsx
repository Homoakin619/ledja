import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router';
import {
  ShieldCheck,
  Lock,
  EyeOff,
  Building2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Coins,
  History,
  SlidersHorizontal,
} from 'lucide-react';
import { V1Button } from '../components/V1Button';
import { V1Card } from '../components/V1Card';
import { V1Badge } from '../components/V1Badge';
import { formatV1Money } from '../format';
import { useAuth } from '../../lib/auth';

const SUPPORTED_BANKS = [
  'GTBank',
  'Access Bank',
  'Zenith Bank',
  'Stanbic IBTC',
  'First Bank',
  'UBA',
  'Kuda',
  'Moniepoint',
  'OPay',
];

export function V1Landing() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Interactive Hero Surplus Calculator state
  const [monthlyInflow, setMonthlyInflow] = useState<number>(850000);
  const [bufferMonths, setBufferMonths] = useState<3 | 6>(3);

  // Dynamic calculations for hero interactive card
  const fixedCommitments = Math.round(monthlyInflow * 0.38);
  const regularExpenses = Math.round(monthlyInflow * 0.25);
  const monthlyBufferAllocation = bufferMonths === 3
    ? Math.round((fixedCommitments + regularExpenses) * 0.15)
    : Math.round((fixedCommitments + regularExpenses) * 0.25);
  const calculatedSurplus = Math.max(0, monthlyInflow - fixedCommitments - regularExpenses - monthlyBufferAllocation);

  // Yield comparison simulation (₦1,000,000 baseline)
  const [comparePrincipal, setComparePrincipal] = useState<number>(1000000);
  const checkingYield = Math.round(comparePrincipal * 0.0015);
  const mmfYield = Math.round(comparePrincipal * 0.1685);
  const tbillYield = Math.round(comparePrincipal * 0.1820);
  const yieldDifference = mmfYield - checkingYield;

  const handlePrimaryCTA = () => {
    if (user) {
      navigate('/v1');
    } else {
      navigate('/login?redirect=/v1/import');
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const faqs = [
    {
      q: 'How secure is my financial data?',
      a: 'We use bank-grade 256-bit encryption in transit and at rest. Ledja never asks for banking login credentials or passwords. We parse read-only statements, process transactions locally or on dedicated encrypted infrastructure, and adhere strictly to NDPR regulations with zero BVN storage.',
    },
    {
      q: 'Which Nigerian banks are supported?',
      a: 'Ledja natively parses official PDF and CSV statements from all major commercial and digital banks in Nigeria, including GTBank, Access Bank, Zenith Bank, First Bank, UBA, Stanbic IBTC, Kuda, Moniepoint, and OPay.',
    },
    {
      q: 'How does Ledja work out how much I can afford to invest?',
      a: 'Our deterministic wealth engine analyzes your recurring income stability, maps out non-discretionary fixed obligations (rent, debt service, utilities), estimates routine living costs, and reserves a recommended 3-month safety buffer. The remaining unencumbered balance is your surplus.',
    },
    {
      q: 'Does Ledja hold my money?',
      a: 'No. Ledja never holds customer deposits or principal. When you fund an investment, transfers are routed directly to dedicated virtual NUBAN accounts managed by SEC-regulated trustees and capital market partners (such as Cowrywise and Meristem).',
    },
    {
      q: 'Is Ledja a licensed investment manager?',
      a: 'Ledja provides analytical software and decision support tools. We are not a licensed financial advisor or fund custodian. All investment products and securities are distributed by SEC-registered and CBN-licensed capital market operators.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0B1B33] font-sans antialiased selection:bg-[#EAF0FB] selection:text-[#1B4DB1]">
      {/* 1. Sticky Navigation */}
      <nav className="sticky top-0 z-50 bg-[#FFFFFF] border-b border-[#E3E8EF] px-4 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <NavLink to="/v1" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Ledja" className="w-7 h-7 object-contain" />
            <span className="text-[20px] font-bold tracking-[-0.02em] text-[#0B1B33]">Ledja</span>
          </NavLink>

          <div className="hidden md:flex items-center gap-6 text-[14px] font-medium text-[#5B6779]">
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="hover:text-[#0B1B33] transition-colors cursor-pointer"
            >
              How it works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-[#0B1B33] transition-colors cursor-pointer"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('yield-comparison')}
              className="hover:text-[#0B1B33] transition-colors cursor-pointer"
            >
              Yield comparison
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pricing')}
              className="hover:text-[#0B1B33] transition-colors cursor-pointer"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq')}
              className="hover:text-[#0B1B33] transition-colors cursor-pointer"
            >
              FAQ
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <V1Button variant="primary" onClick={() => navigate('/v1')}>
              Open Dashboard
            </V1Button>
          ) : (
            <>
              <V1Button variant="ghost" onClick={() => navigate('/login')}>
                Log in
              </V1Button>
              <V1Button variant="primary" onClick={handlePrimaryCTA}>
                Import your statement
              </V1Button>
            </>
          )}
        </div>
      </nav>

      {/* 2. Hero Section */}
      <section className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 flex flex-col gap-6 text-left">
          <div className="inline-flex items-center gap-2">
            <V1Badge variant="primary">FINANCIAL CLARITY FOR NIGERIA</V1Badge>
          </div>

          <h1 className="text-[34px] sm:text-[44px] lg:text-[48px] font-bold leading-[1.1] tracking-[-0.025em] text-[#0B1B33]">
            Know how much you can invest today.
          </h1>

          <p className="text-[17px] sm:text-[18px] leading-[1.6] text-[#5B6779] max-w-[620px]">
            Ledja reads your bank statements, works out your surplus with transparent calculations, and helps you put idle naira to work.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            <V1Button variant="primary" size="md" onClick={handlePrimaryCTA}>
              Import your statement
            </V1Button>
            <V1Button
              variant="secondary"
              size="md"
              onClick={() => scrollToSection('how-it-works')}
            >
              See how it works
            </V1Button>
          </div>

          <p className="text-[13px] text-[#5B6779] flex items-center gap-2 flex-wrap pt-1 font-medium">
            <span>Read-only access</span>
            <span>·</span>
            <span>Bank-grade encryption</span>
            <span>·</span>
            <span>We never hold your money</span>
          </p>

          {/* Supported Bank Statement Chips */}
          <div className="pt-4 border-t border-[#E3E8EF]">
            <span className="text-[12px] uppercase tracking-wider font-semibold text-[#5B6779] block mb-2.5">
              Instant statement ingestion for:
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {SUPPORTED_BANKS.map((b) => (
                <span
                  key={b}
                  className="px-2.5 py-1 rounded-[6px] text-[12px] font-medium bg-[#FFFFFF] border border-[#E3E8EF] text-[#0B1B33]"
                >
                  {b}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Hero Visual: Interactive Available to Invest Calculator Card */}
        <div className="lg:col-span-5">
          <V1Card padding="normal" className="border border-[#E3E8EF] shadow-none flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E3E8EF]">
              <div>
                <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#5B6779]">
                  Available to invest
                </span>
                <div
                  className="text-[34px] font-bold text-[#1B4DB1] leading-none mt-1"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatV1Money(calculatedSurplus)}
                </div>
              </div>
              <V1Badge variant="positive">Verified Surplus</V1Badge>
            </div>

            {/* Interactive simulation controls */}
            <div className="bg-[#F5F7FA] p-3 rounded-[6px] border border-[#E3E8EF] space-y-3">
              <div className="flex items-center justify-between text-[12px] font-semibold text-[#0B1B33]">
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#1B4DB1] stroke-[1.5]" />
                  <span>Interactive Inflow Test:</span>
                </span>
                <span className="font-bold text-[#1B4DB1]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatV1Money(monthlyInflow)}/mo
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {[500000, 850000, 1500000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMonthlyInflow(val)}
                    className={`py-1 text-[11px] font-semibold rounded-[4px] border transition-colors cursor-pointer ${
                      monthlyInflow === val
                        ? 'bg-[#1B4DB1] text-[#FFFFFF] border-[#1B4DB1]'
                        : 'bg-[#FFFFFF] text-[#0B1B33] border-[#C9D1DC] hover:border-[#1B4DB1]'
                    }`}
                  >
                    ₦{(val / 1000).toFixed(0)}k
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between text-[12px] pt-1">
                <span className="text-[#5B6779]">Safety Buffer:</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setBufferMonths(3)}
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded border cursor-pointer ${
                      bufferMonths === 3
                        ? 'bg-[#1B4DB1] text-[#FFFFFF] border-[#1B4DB1]'
                        : 'bg-[#FFFFFF] text-[#5B6779] border-[#C9D1DC]'
                    }`}
                  >
                    3 Months
                  </button>
                  <button
                    type="button"
                    onClick={() => setBufferMonths(6)}
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded border cursor-pointer ${
                      bufferMonths === 6
                        ? 'bg-[#1B4DB1] text-[#FFFFFF] border-[#1B4DB1]'
                        : 'bg-[#FFFFFF] text-[#5B6779] border-[#C9D1DC]'
                    }`}
                  >
                    6 Months
                  </button>
                </div>
              </div>
            </div>

            {/* Surplus Equation breakdown */}
            <div className="space-y-2 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-[#5B6779]">1. Monthly Inflow</span>
                <span className="font-semibold text-[#0B1B33]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  +{formatV1Money(monthlyInflow)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5B6779]">2. Fixed Obligations (Rent, Loans)</span>
                <span className="font-semibold text-[#B42318]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  −{formatV1Money(fixedCommitments)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5B6779]">3. Routine Expenses</span>
                <span className="font-semibold text-[#B42318]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  −{formatV1Money(regularExpenses)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5B6779]">4. Safety Buffer Reserve ({bufferMonths} Mo)</span>
                <span className="font-semibold text-[#B42318]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  −{formatV1Money(monthlyBufferAllocation)}
                </span>
              </div>

              <div className="pt-2.5 border-t border-[#E3E8EF] flex items-center justify-between text-[14px]">
                <span className="font-semibold text-[#0B1B33]">Calculated Safe Surplus</span>
                <span className="font-bold text-[#0F7B5F]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatV1Money(calculatedSurplus)}
                </span>
              </div>
            </div>

            <div className="mt-1 pt-3 border-t border-[#E3E8EF] flex items-center justify-between text-[11px] text-[#5B6779]">
              <span>Formula: Inflow − Fixed − Routine − Buffer</span>
              <span className="italic">Sample figures for illustration</span>
            </div>
          </V1Card>
        </div>
      </section>

      {/* 3. Trust Strip */}
      <section className="border-y border-[#E3E8EF] bg-[#FFFFFF] py-8">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-left">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#1B4DB1] shrink-0 mt-0.5 stroke-[1.5]" />
            <div>
              <div className="text-[14px] font-semibold text-[#0B1B33]">Bank-Grade AES-256</div>
              <div className="text-[12px] text-[#5B6779] mt-0.5">Encrypted in transit and at rest</div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#1B4DB1] shrink-0 mt-0.5 stroke-[1.5]" />
            <div>
              <div className="text-[14px] font-semibold text-[#0B1B33]">Read-Only Parsing</div>
              <div className="text-[12px] text-[#5B6779] mt-0.5">We cannot touch or debit your funds</div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <EyeOff className="w-5 h-5 text-[#1B4DB1] shrink-0 mt-0.5 stroke-[1.5]" />
            <div>
              <div className="text-[14px] font-semibold text-[#0B1B33]">Zero BVN Storage</div>
              <div className="text-[12px] text-[#5B6779] mt-0.5">NDPR compliant identity verification</div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Building2 className="w-5 h-5 text-[#1B4DB1] shrink-0 mt-0.5 stroke-[1.5]" />
            <div>
              <div className="text-[14px] font-semibold text-[#0B1B33]">Regulated Routing</div>
              <div className="text-[12px] text-[#5B6779] mt-0.5">Custody with SEC-registered trustees</div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Yield Comparison Section (High-Value Fintech Touch) */}
      <section id="yield-comparison" className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-20 text-left">
        <div className="text-left mb-10">
          <V1Badge variant="caution">IDLE CASH OPPORTUNITY COST</V1Badge>
          <h2 className="text-[28px] sm:text-[32px] font-semibold text-[#0B1B33] mt-2">
            Why leaving idle cash in checking costs you.
          </h2>
          <p className="text-[15px] text-[#5B6779] mt-1 max-w-[620px]">
            Commercial bank checking accounts pay an average of 0.15% per annum while inflation erodes purchasing power. Compare what your surplus earns in SEC-regulated money market instruments:
          </p>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E3E8EF] rounded-[8px] p-6 lg:p-8 space-y-6">
          {/* Quick Principal Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E3E8EF]">
            <div>
              <span className="text-[13px] font-semibold text-[#0B1B33]">Simulate Surplus Deposit:</span>
              <span className="text-[13px] text-[#5B6779] ml-2">Select an amount to compare annual returns</span>
            </div>
            <div className="flex items-center gap-2">
              {[500000, 1000000, 3000000, 5000000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setComparePrincipal(amt)}
                  className={`px-3 py-1.5 text-[13px] font-semibold rounded-[6px] border transition-colors cursor-pointer ${
                    comparePrincipal === amt
                      ? 'bg-[#1B4DB1] text-[#FFFFFF] border-[#1B4DB1]'
                      : 'bg-[#FFFFFF] text-[#0B1B33] border-[#C9D1DC] hover:border-[#1B4DB1]'
                  }`}
                >
                  {formatV1Money(amt, { compact: true })}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Comparative Instrument Columns */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* 1. Checking Account */}
            <div className="p-5 rounded-[6px] border border-[#E3E8EF] bg-[#F5F7FA] flex flex-col justify-between">
              <div>
                <span className="text-[12px] font-semibold uppercase text-[#5B6779]">Traditional Checking</span>
                <h3 className="text-[18px] font-bold text-[#0B1B33] mt-1">Tier-1 Bank Account</h3>
                <div className="mt-4 pb-3 border-b border-[#E3E8EF]">
                  <span className="text-[28px] font-bold text-[#B42318]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    0.15%
                  </span>
                  <span className="text-[12px] text-[#5B6779] block">Annualized interest</span>
                </div>
                <div className="mt-4 text-[13px] text-[#5B6779]">
                  Earns approx: <strong className="text-[#0B1B33]" style={{ fontVariantNumeric: 'tabular-nums' }}>+{formatV1Money(checkingYield)}/yr</strong>
                </div>
              </div>
              <div className="pt-6 text-[12px] text-[#5B6779] border-t border-[#E3E8EF] mt-6">
                Subject to ₦50 stamp duties and transfer levies.
              </div>
            </div>

            {/* 2. SEC Money Market Fund (Recommended) */}
            <div className="p-5 rounded-[6px] border-2 border-[#1B4DB1] bg-[#FFFFFF] flex flex-col justify-between relative">
              <div className="absolute -top-3 right-4">
                <V1Badge variant="primary">High Liquidity (T+1)</V1Badge>
              </div>
              <div>
                <span className="text-[12px] font-semibold uppercase text-[#1B4DB1]">SEC Regulated</span>
                <h3 className="text-[18px] font-bold text-[#0B1B33] mt-1">Stanbic / Cowrywise MMF</h3>
                <div className="mt-4 pb-3 border-b border-[#E3E8EF]">
                  <span className="text-[28px] font-bold text-[#0F7B5F]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    16.85%
                  </span>
                  <span className="text-[12px] text-[#5B6779] block">Indicative net APY</span>
                </div>
                <div className="mt-4 text-[13px] text-[#5B6779]">
                  Earns approx: <strong className="text-[#0F7B5F] text-[15px]" style={{ fontVariantNumeric: 'tabular-nums' }}>+{formatV1Money(mmfYield)}/yr</strong>
                </div>
              </div>
              <div className="pt-6 text-[12px] font-medium text-[#1B4DB1] border-t border-[#E3E8EF] mt-6">
                +{formatV1Money(yieldDifference)} more than traditional checking.
              </div>
            </div>

            {/* 3. FGN Treasury Bills */}
            <div className="p-5 rounded-[6px] border border-[#E3E8EF] bg-[#F5F7FA] flex flex-col justify-between">
              <div>
                <span className="text-[12px] font-semibold uppercase text-[#5B6779]">Sovereign Backed</span>
                <h3 className="text-[18px] font-bold text-[#0B1B33] mt-1">182-Day Treasury Bills</h3>
                <div className="mt-4 pb-3 border-b border-[#E3E8EF]">
                  <span className="text-[28px] font-bold text-[#0F7B5F]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    18.20%
                  </span>
                  <span className="text-[12px] text-[#5B6779] block">CBN stop auction rate</span>
                </div>
                <div className="mt-4 text-[13px] text-[#5B6779]">
                  Earns approx: <strong className="text-[#0F7B5F] text-[15px]" style={{ fontVariantNumeric: 'tabular-nums' }}>+{formatV1Money(tbillYield)}/yr</strong>
                </div>
              </div>
              <div className="pt-6 text-[12px] text-[#5B6779] border-t border-[#E3E8EF] mt-6">
                Guaranteed by the Federal Government of Nigeria.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. How It Works (3 Numbered Steps) */}
      <section id="how-it-works" className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-16 text-left">
        <div className="text-left mb-12">
          <V1Badge variant="neutral">TRANSPARENT PROCESS</V1Badge>
          <h2 className="text-[28px] sm:text-[32px] font-semibold text-[#0B1B33] mt-2">
            How Ledja works
          </h2>
          <p className="text-[15px] text-[#5B6779] mt-1 max-w-[560px]">
            Three steps from raw bank statements to actionable investment decisions.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <V1Card padding="normal" className="flex flex-col gap-4">
            <div className="w-10 h-10 rounded-[6px] bg-[#EAF0FB] text-[#1B4DB1] font-bold text-[18px] flex items-center justify-center">
              1
            </div>
            <h3 className="text-[18px] font-semibold text-[#0B1B33]">
              Import statement
            </h3>
            <p className="text-[14px] text-[#5B6779] leading-relaxed">
              Drop your official e-statement PDF or CSV from GTBank, Access, Zenith, Kuda, or Stanbic. No passwords or online logins required.
            </p>
          </V1Card>

          <V1Card padding="normal" className="flex flex-col gap-4">
            <div className="w-10 h-10 rounded-[6px] bg-[#EAF0FB] text-[#1B4DB1] font-bold text-[18px] flex items-center justify-center">
              2
            </div>
            <h3 className="text-[18px] font-semibold text-[#0B1B33]">
              Get transparent insights
            </h3>
            <p className="text-[14px] text-[#5B6779] leading-relaxed">
              Ledja separates one-off windfalls from recurring income, categorizes fixed expenses, and isolates your exact unencumbered surplus.
            </p>
          </V1Card>

          <V1Card padding="normal" className="flex flex-col gap-4">
            <div className="w-10 h-10 rounded-[6px] bg-[#EAF0FB] text-[#1B4DB1] font-bold text-[18px] flex items-center justify-center">
              3
            </div>
            <h3 className="text-[18px] font-semibold text-[#0B1B33]">
              Act on clear advice
            </h3>
            <p className="text-[14px] text-[#5B6779] leading-relaxed">
              Put idle naira into regulated money market funds, treasury bills, or high-yield notes with transparent yield projections.
            </p>
          </V1Card>
        </div>
      </section>

      {/* 5. Feature Rows (Alternating text / UI preview, max 4) */}
      <section id="features" className="border-t border-[#E3E8EF] bg-[#FFFFFF] py-20">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 space-y-20">
          {/* Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 flex flex-col gap-4 text-left">
              <V1Badge variant="primary">DETERMINISTIC ENGINE</V1Badge>
              <h2 className="text-[26px] sm:text-[30px] font-semibold text-[#0B1B33] leading-snug">
                Transparent math, not black-box predictions.
              </h2>
              <p className="text-[15px] text-[#5B6779] leading-relaxed">
                Most personal finance apps guess your savings. Ledja calculates your disposable surplus through deterministic rules: separating recurring revenue from transfers, deducting loan repayments, and preserving your minimum safety cushion.
              </p>
              <ul className="space-y-2 text-[14px] text-[#0B1B33] font-medium pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>3-month emergency reserve cushion calculated automatically</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>50/30/20 standard budget allocation benchmark</span>
                </li>
              </ul>
            </div>
            <div className="lg:col-span-6">
              <div className="bg-[#F5F7FA] border border-[#E3E8EF] rounded-[8px] p-6 text-left">
                <div className="flex items-center justify-between pb-3 border-b border-[#E3E8EF]">
                  <span className="text-[13px] font-semibold text-[#0B1B33]">Cash Flow Breakdown</span>
                  <V1Badge variant="neutral">October 2026</V1Badge>
                </div>
                <div className="mt-4 space-y-3 text-[14px]">
                  <div className="flex justify-between py-1 border-b border-[#E3E8EF]/60">
                    <span className="text-[#5B6779]">Recurring Salary & Dividends</span>
                    <span className="font-semibold text-[#0F7B5F]" style={{ fontVariantNumeric: 'tabular-nums' }}>+₦1,250,000</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#E3E8EF]/60">
                    <span className="text-[#5B6779]">Fixed Rent & Car Note</span>
                    <span className="font-semibold text-[#B42318]" style={{ fontVariantNumeric: 'tabular-nums' }}>−₦420,000</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#E3E8EF]/60">
                    <span className="text-[#5B6779]">Groceries & Utilities</span>
                    <span className="font-semibold text-[#B42318]" style={{ fontVariantNumeric: 'tabular-nums' }}>−₦280,000</span>
                  </div>
                  <div className="flex justify-between py-2 font-bold text-[#0B1B33]">
                    <span>Monthly Surplus Available</span>
                    <span className="text-[#1B4DB1]" style={{ fontVariantNumeric: 'tabular-nums' }}>₦550,000</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 order-2 lg:order-1">
              <div className="bg-[#F5F7FA] border border-[#E3E8EF] rounded-[8px] p-6 text-left">
                <div className="border border-dashed border-[#C9D1DC] bg-[#FFFFFF] rounded-[6px] p-6 text-center flex flex-col items-center justify-center gap-2">
                  <FileSpreadsheet className="w-8 h-8 text-[#1B4DB1] stroke-[1.5]" />
                  <span className="text-[14px] font-semibold text-[#0B1B33]">GTBank_Oct_2026_Statement.pdf</span>
                  <span className="text-[12px] text-[#5B6779]">284 transactions parsed with 0 errors</span>
                  <V1Badge variant="positive" className="mt-2">Parsed in 1.2s</V1Badge>
                </div>
              </div>
            </div>
            <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col gap-4 text-left">
              <V1Badge variant="primary">PARSER ACCURACY</V1Badge>
              <h2 className="text-[26px] sm:text-[30px] font-semibold text-[#0B1B33] leading-snug">
                Drop your statement, keep your passwords.
              </h2>
              <p className="text-[15px] text-[#5B6779] leading-relaxed">
                You never need to give screen scrapers your banking username and password. Ledja handles standard PDF and CSV exports directly from all Nigerian retail banks, normalizing narration lines and deduplicating internal transfers.
              </p>
              <div className="flex items-center gap-2 text-[13px] text-[#5B6779] font-medium">
                <History className="w-4 h-4 stroke-[1.5]" />
                <span>Every upload can be undone with a 30-day single-click rollback.</span>
              </div>
            </div>
          </div>

          {/* Row 3 */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 flex flex-col gap-4 text-left">
              <V1Badge variant="primary">REGULATED OPPORTUNITIES</V1Badge>
              <h2 className="text-[26px] sm:text-[30px] font-semibold text-[#0B1B33] leading-snug">
                Direct route to SEC-regulated fixed income.
              </h2>
              <p className="text-[15px] text-[#5B6779] leading-relaxed">
                Do not leave excess cash in 0.15% checking accounts. Ledja compares active yields on Treasury Bills, commercial papers, and SEC-registered Money Market Funds, providing suitability assessments tailored to your cash horizon.
              </p>
              <p className="text-[13px] text-[#B54708] bg-[#FEF3EB] p-3 rounded-[6px] border border-[#E3E8EF]">
                All yield rates are indicative and subject to regulatory market updates. Capital is preserved via regulated custodian trustees.
              </p>
            </div>
            <div className="lg:col-span-6">
              <div className="bg-[#F5F7FA] border border-[#E3E8EF] rounded-[8px] p-6 text-left space-y-3">
                <div className="bg-[#FFFFFF] border border-[#E3E8EF] rounded-[6px] p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Coins className="w-5 h-5 text-[#1B4DB1] stroke-[1.5]" />
                    <div>
                      <div className="text-[14px] font-semibold text-[#0B1B33]">Stanbic IBTC Money Market Fund</div>
                      <div className="text-[12px] text-[#5B6779]">SEC Regulated · T+1 Liquidity</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[16px] font-bold text-[#0F7B5F]" style={{ fontVariantNumeric: 'tabular-nums' }}>16.85% APY</span>
                  </div>
                </div>

                <div className="bg-[#FFFFFF] border border-[#E3E8EF] rounded-[6px] p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Building2 className="w-5 h-5 text-[#1B4DB1] stroke-[1.5]" />
                    <div>
                      <div className="text-[14px] font-semibold text-[#0B1B33]">FGN Treasury Bills (182-Day)</div>
                      <div className="text-[12px] text-[#5B6779]">Sovereign Guarantee · CBN Auction</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[16px] font-bold text-[#0F7B5F]" style={{ fontVariantNumeric: 'tabular-nums' }}>18.20% APY</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Pricing (3 plans, Personal Pro highlighted by border only) */}
      <section id="pricing" className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-20 text-left">
        <div className="text-left mb-12">
          <V1Badge variant="neutral">TRANSPARENT PRICING</V1Badge>
          <h2 className="text-[28px] sm:text-[32px] font-semibold text-[#0B1B33] mt-2">
            Simple, honest plans.
          </h2>
          <p className="text-[15px] text-[#5B6779] mt-1 max-w-[560px]">
            No hidden charges or surprise commissions. Cancel anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Plan 1 */}
          <V1Card padding="normal" className="flex flex-col justify-between">
            <div>
              <h3 className="text-[18px] font-semibold text-[#0B1B33]">Starter</h3>
              <p className="text-[13px] text-[#5B6779] mt-1">For basic monthly cash flow reviews.</p>
              <div className="mt-4 pb-4 border-b border-[#E3E8EF]">
                <span className="text-[32px] font-bold text-[#0B1B33]" style={{ fontVariantNumeric: 'tabular-nums' }}>₦0</span>
                <span className="text-[14px] text-[#5B6779] ml-1">/ month</span>
              </div>
              <ul className="mt-6 space-y-3 text-[14px] text-[#0B1B33]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>3 statement uploads per month</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>Standard 50/30/20 category summary</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>Single-account ledger</span>
                </li>
              </ul>
            </div>
            <div className="pt-8">
              <V1Button variant="secondary" fullWidth onClick={handlePrimaryCTA}>
                Get started free
              </V1Button>
            </div>
          </V1Card>

          {/* Plan 2: Personal Pro - Highlighted by border only per DESIGN.md */}
          <div className="bg-[#FFFFFF] border-2 border-[#1B4DB1] rounded-[8px] p-6 text-[#0B1B33] flex flex-col justify-between relative shadow-none">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-[18px] font-semibold text-[#0B1B33]">Personal Pro</h3>
                <V1Badge variant="primary">Most popular</V1Badge>
              </div>
              <p className="text-[13px] text-[#5B6779] mt-1">For proactive professionals and investors.</p>
              <div className="mt-4 pb-4 border-b border-[#E3E8EF]">
                <span className="text-[32px] font-bold text-[#0B1B33]" style={{ fontVariantNumeric: 'tabular-nums' }}>₦4,500</span>
                <span className="text-[14px] text-[#5B6779] ml-1">/ month</span>
              </div>
              <ul className="mt-6 space-y-3 text-[14px] text-[#0B1B33]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>Unlimited PDF & CSV statement uploads</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>Deterministic surplus calculation engine</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>Virtual NUBAN partner yield routing</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>Custom categorization rules studio</span>
                </li>
              </ul>
            </div>
            <div className="pt-8">
              <V1Button variant="primary" fullWidth onClick={handlePrimaryCTA}>
                Start 14-day trial
              </V1Button>
            </div>
          </div>

          {/* Plan 3 */}
          <V1Card padding="normal" className="flex flex-col justify-between">
            <div>
              <h3 className="text-[18px] font-semibold text-[#0B1B33]">Family & Business</h3>
              <p className="text-[13px] text-[#5B6779] mt-1">Multi-account & shared surplus planning.</p>
              <div className="mt-4 pb-4 border-b border-[#E3E8EF]">
                <span className="text-[32px] font-bold text-[#0B1B33]" style={{ fontVariantNumeric: 'tabular-nums' }}>₦12,000</span>
                <span className="text-[14px] text-[#5B6779] ml-1">/ month</span>
              </div>
              <ul className="mt-6 space-y-3 text-[14px] text-[#0B1B33]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>Multiple joint bank account ledgers</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>Combined household surplus calculator</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" />
                  <span>Exportable tax and accounting schedules</span>
                </li>
              </ul>
            </div>
            <div className="pt-8">
              <V1Button variant="secondary" fullWidth onClick={handlePrimaryCTA}>
                Contact team
              </V1Button>
            </div>
          </V1Card>
        </div>
      </section>

      {/* 7. FAQ Accordion */}
      <section id="faq" className="border-t border-[#E3E8EF] bg-[#FFFFFF] py-20 text-left">
        <div className="max-w-[760px] mx-auto px-4 sm:px-6">
          <div className="text-left mb-10">
            <V1Badge variant="neutral">QUESTIONS & ANSWERS</V1Badge>
            <h2 className="text-[28px] sm:text-[32px] font-semibold text-[#0B1B33] mt-2">
              Frequently asked questions
            </h2>
          </div>

          <div className="divide-y divide-[#E3E8EF] border-y border-[#E3E8EF]">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between text-left font-semibold text-[16px] text-[#0B1B33] hover:text-[#1B4DB1] transition-colors cursor-pointer py-1"
                    aria-expanded={isOpen}
                  >
                    <span>{item.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-5 h-5 text-[#5B6779] shrink-0 ml-4 stroke-[1.5]" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#5B6779] shrink-0 ml-4 stroke-[1.5]" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="mt-3 text-[14px] text-[#5B6779] leading-relaxed pr-8">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. Closing CTA Band (ink background per DESIGN.md §75) */}
      <section className="bg-[#0B1B33] text-[#FFFFFF] py-20 px-4 sm:px-6 lg:px-8 text-center">
        <div className="max-w-[640px] mx-auto flex flex-col items-center gap-6">
          <h2 className="text-[32px] sm:text-[36px] font-bold tracking-tight text-[#FFFFFF]">
            Know how much you can invest today.
          </h2>
          <p className="text-[16px] text-[#C9D1DC] leading-relaxed">
            Import your latest bank statement in under 60 seconds. See your true surplus, eliminate wasteful bank fees, and start compounding.
          </p>
          <div className="pt-2">
            <V1Button variant="primary" size="md" onClick={handlePrimaryCTA}>
              Import your statement
            </V1Button>
          </div>
          <span className="text-[12px] text-[#C9D1DC]/70">
            No credit card required · Free 14-day trial on Pro
          </span>
        </div>
      </section>

      {/* 9. Footer with Required Disclosures */}
      <footer className="bg-[#0B1B33] border-t border-[#143A85]/40 text-[#C9D1DC] py-12 px-4 sm:px-6 lg:px-8 text-left text-[13px]">
        <div className="max-w-[1120px] mx-auto flex flex-col gap-8">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-8 border-b border-[#143A85]/40">
            <div className="flex items-center gap-2.5">
              <img src="/logo.png" alt="Ledja" className="w-6 h-6 object-contain" />
              <span className="text-[18px] font-bold text-[#FFFFFF] tracking-tight">Ledja</span>
              <span className="text-[12px] text-[#C9D1DC]/60 ml-2">v1.1</span>
            </div>

            <div className="flex items-center gap-6 text-[13px] text-[#C9D1DC]">
              <NavLink to="/v1" className="hover:text-[#FFFFFF]">Dashboard</NavLink>
              <NavLink to="/v1/transactions" className="hover:text-[#FFFFFF]">Transactions</NavLink>
              <NavLink to="/v1/investments" className="hover:text-[#FFFFFF]">Investments</NavLink>
              <NavLink to="/v1/import" className="hover:text-[#FFFFFF]">Statement Parser</NavLink>
              <NavLink to="/" className="hover:text-[#FFFFFF] flex items-center gap-1">
                <span>Classic View</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[1.5]" />
              </NavLink>
            </div>
          </div>

          {/* Required Legal Disclosures verbatim requirement */}
          <div className="space-y-3 text-[12px] text-[#C9D1DC]/80 leading-relaxed">
            <p>
              <strong>Regulatory Notice & Advice Disclosure:</strong> Not a substitute for licensed financial advice; past performance does not guarantee future results. Investment products are subject to market risks, including the possible loss of principal.
            </p>
            <p>
              Securities, collective investment schemes, and high-yield fixed income placements are distributed through SEC Nigeria-registered capital market operators and CBN-licensed financial institutions. Ledja Technologies Limited is a financial technology software provider and does not hold customer deposits directly. [LEGAL REVIEW REQUIRED]
            </p>
            <p className="text-[11px] text-[#C9D1DC]/50 pt-2">
              © {new Date().getFullYear()} Ledja Technologies Limited. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
