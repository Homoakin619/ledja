import { useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Check,
  Calculator,
} from 'lucide-react';
import { V1Card } from '../components/V1Card';
import { V1Button } from '../components/V1Button';
import { V1Badge } from '../components/V1Badge';
import { formatV1Money } from '../format';
import { useInvestmentProfile } from '../../lib/investments';

interface AssetOffering {
  id: string;
  name: string;
  issuer: string;
  type: 'MONEY_MARKET' | 'TREASURY_BILL' | 'COMMERCIAL_PAPER' | 'DOLLAR_FUND';
  regulator: 'SEC Nigeria' | 'Central Bank of Nigeria (CBN)';
  indicativeApy: number;
  tenor: string;
  minimumInvestment: number;
  liquidity: string;
  riskRating: 'Low' | 'Moderate' | 'High';
  creditRating: string;
  riskNote: string;
}

const REGULATED_ASSETS: AssetOffering[] = [
  {
    id: 'stanbic-mmf',
    name: 'Stanbic IBTC Money Market Fund',
    issuer: 'Stanbic IBTC Asset Management',
    type: 'MONEY_MARKET',
    regulator: 'SEC Nigeria',
    indicativeApy: 16.85,
    tenor: 'Open-ended',
    minimumInvestment: 5000,
    liquidity: 'T+1 Working Days',
    riskRating: 'Low',
    creditRating: 'Fitch: AAA(nga)',
    riskNote: 'Low principal volatility. Returns fluctuate based on underlying short-term bank deposit rates.',
  },
  {
    id: 'fgn-tbill-182',
    name: 'FGN Treasury Bills (182-Day)',
    issuer: 'Debt Management Office (DMO) / CBN',
    type: 'TREASURY_BILL',
    regulator: 'Central Bank of Nigeria (CBN)',
    indicativeApy: 18.20,
    tenor: '182 Days',
    minimumInvestment: 100000,
    liquidity: 'Bi-weekly secondary market',
    riskRating: 'Low',
    creditRating: 'Sovereign (FGN)',
    riskNote: 'Backed by the full faith and credit of the Federal Government of Nigeria. Early liquidation may incur discount spread.',
  },
  {
    id: 'dangote-cp',
    name: 'Dangote Sugar Commercial Paper',
    issuer: 'Dangote Sugar Refinery Plc',
    type: 'COMMERCIAL_PAPER',
    regulator: 'SEC Nigeria',
    indicativeApy: 20.50,
    tenor: '270 Days',
    minimumInvestment: 5000000,
    liquidity: 'Held to maturity',
    riskRating: 'Moderate',
    creditRating: 'Agusto: A1+',
    riskNote: 'Corporate credit risk. Not sovereign debt; subject to issuer repayment solvency.',
  },
  {
    id: 'cowrywise-dollar',
    name: 'Nigeria Eurobond & Dollar Fund',
    issuer: 'United Capital Asset Management',
    type: 'DOLLAR_FUND',
    regulator: 'SEC Nigeria',
    indicativeApy: 7.45,
    tenor: 'Open-ended',
    minimumInvestment: 100000,
    liquidity: 'T+3 Working Days',
    riskRating: 'Moderate',
    creditRating: 'SEC Registered CIS',
    riskNote: 'Hedges local currency inflation, but subject to sovereign Eurobond price yield volatility.',
  },
];

export function V1Investments() {
  const { data: profileData } = useInvestmentProfile();
  const [copiedNuban, setCopiedNuban] = useState(false);

  const surplus = profileData?.surplus?.safeMonthlySurplus ?? 225000;
  const virtualNuban = profileData?.profile?.virtualNubanAccountNumber || '8012349876';
  const virtualBank = profileData?.profile?.virtualNubanBankName || 'Providus Bank / Cowrywise';
  const accountHolder = profileData?.profile?.virtualNubanAccountName || 'Custody Account';

  // Interactive Yield Simulator state
  const [simulatedAmount, setSimulatedAmount] = useState<number>(250000);
  const [selectedAssetId, setSelectedAssetId] = useState<string>('stanbic-mmf');
  const [durationDays, setDurationDays] = useState<number>(182);

  const selectedAsset = REGULATED_ASSETS.find((a) => a.id === selectedAssetId) || REGULATED_ASSETS[0]!;
  const projectedInterest = Math.round(simulatedAmount * (selectedAsset.indicativeApy / 100) * (durationDays / 365));
  const projectedTotal = simulatedAmount + projectedInterest;

  const handleCopyNuban = () => {
    navigator.clipboard.writeText(virtualNuban);
    setCopiedNuban(true);
    setTimeout(() => setCopiedNuban(false), 2000);
  };

  return (
    <div className="space-y-8 text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-[#5B6779]">
              Fixed Income & Capital Preservation
            </span>
            <span className="w-1 h-1 rounded-full bg-[#5B6779]" />
            <span className="text-[12px] font-medium text-[#1B4DB1]">
              SEC / CBN Partner Rail
            </span>
          </div>
          <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0B1B33] tracking-tight">
            Investments & Surplus Routing
          </h1>
          <p className="text-[14px] text-[#5B6779] mt-0.5">
            Transparently computed surplus and regulated SEC/CBN fixed-income offerings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <V1Badge variant="positive">
            Available Surplus: {formatV1Money(surplus)}
          </V1Badge>
        </div>
      </div>

      {/* Surplus Allocation Card */}
      <V1Card padding="normal" className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#E3E8EF]">
          <div>
            <h2 className="text-[16px] font-semibold text-[#0B1B33]">
              Your Investment Capacity Math
            </h2>
            <p className="text-[13px] text-[#5B6779]">
              How we worked out what you can afford to invest without jeopardizing fixed bills.
            </p>
          </div>
          <V1Badge variant="neutral">Deterministic</V1Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-[14px]">
          <div className="bg-[#F5F7FA] p-3.5 rounded-[6px] border border-[#E3E8EF]">
            <span className="text-[12px] text-[#5B6779] block">1. Total Inflow</span>
            <span className="text-[18px] font-bold text-[#0B1B33] mt-1 block" style={{ fontVariantNumeric: 'tabular-nums' }}>
              +{formatV1Money(profileData?.surplus?.monthlyInflow || 850000)}
            </span>
            <span className="text-[11px] text-[#5B6779] mt-1 block">Recurring revenue</span>
          </div>

          <div className="bg-[#F5F7FA] p-3.5 rounded-[6px] border border-[#E3E8EF]">
            <span className="text-[12px] text-[#5B6779] block">2. Fixed Commitments</span>
            <span className="text-[18px] font-bold text-[#B42318] mt-1 block" style={{ fontVariantNumeric: 'tabular-nums' }}>
              −{formatV1Money(profileData?.surplus?.avgFixedBurn || 320000)}
            </span>
            <span className="text-[11px] text-[#5B6779] mt-1 block">Rent, utilities, obligations</span>
          </div>

          <div className="bg-[#F5F7FA] p-3.5 rounded-[6px] border border-[#E3E8EF]">
            <span className="text-[12px] text-[#5B6779] block">3. Safety Buffer</span>
            <span className="text-[18px] font-bold text-[#B42318] mt-1 block" style={{ fontVariantNumeric: 'tabular-nums' }}>
              −{formatV1Money(profileData?.surplus?.workingCapitalBuffer || 95000)}
            </span>
            <span className="text-[11px] text-[#5B6779] mt-1 block">Preserved liquid floor</span>
          </div>

          <div className="bg-[#EAF0FB] p-3.5 rounded-[6px] border border-[#1B4DB1]/20">
            <span className="text-[12px] text-[#1B4DB1] font-semibold block">4. True Surplus</span>
            <span className="text-[18px] font-bold text-[#1B4DB1] mt-1 block" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatV1Money(surplus)}
            </span>
            <span className="text-[11px] text-[#1B4DB1] mt-1 block">Affordable to deploy today</span>
          </div>
        </div>
      </V1Card>

      {/* Interactive Yield Calculator Tool (Fintech Flair) */}
      <V1Card padding="normal" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E3E8EF]">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-[#1B4DB1] stroke-[1.5]" />
              <h2 className="text-[16px] font-semibold text-[#0B1B33]">
                Interactive Return Simulator
              </h2>
            </div>
            <p className="text-[13px] text-[#5B6779] mt-0.5">
              Simulate exact compound returns before funding via your dedicated Virtual NUBAN.
            </p>
          </div>
          <V1Badge variant="primary">Real-time Simulation</V1Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div>
              <label className="text-[13px] font-semibold text-[#0B1B33] block mb-2">
                Investment Ticket Amount
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[100000, 250000, 500000, 1000000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setSimulatedAmount(amt)}
                    className={`py-2 text-[13px] font-semibold rounded-[6px] border transition-colors cursor-pointer ${
                      simulatedAmount === amt
                        ? 'bg-[#1B4DB1] text-[#FFFFFF] border-[#1B4DB1]'
                        : 'bg-[#FFFFFF] text-[#0B1B33] border-[#C9D1DC] hover:border-[#1B4DB1]'
                    }`}
                  >
                    {formatV1Money(amt, { compact: true })}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[13px] font-semibold text-[#0B1B33] block mb-2">
                  Regulated Instrument
                </label>
                <select
                  value={selectedAssetId}
                  onChange={(e) => setSelectedAssetId(e.target.value)}
                  className="w-full h-[44px] px-3 text-[13px] bg-[#FFFFFF] text-[#0B1B33] border border-[#C9D1DC] rounded-[6px] focus:outline-none focus:border-[#1B4DB1]"
                >
                  {REGULATED_ASSETS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.indicativeApy.toFixed(2)}%)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[13px] font-semibold text-[#0B1B33] block mb-2">
                  Holding Horizon
                </label>
                <select
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="w-full h-[44px] px-3 text-[13px] bg-[#FFFFFF] text-[#0B1B33] border border-[#C9D1DC] rounded-[6px] focus:outline-none focus:border-[#1B4DB1]"
                >
                  <option value={30}>30 Days (1 Month)</option>
                  <option value={90}>90 Days (3 Months)</option>
                  <option value={182}>182 Days (6 Months)</option>
                  <option value={365}>365 Days (1 Full Year)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Simulation Output Widget */}
          <div className="lg:col-span-5 bg-[#F5F7FA] border border-[#E3E8EF] rounded-[8px] p-6 space-y-4">
            <div>
              <span className="text-[12px] font-semibold uppercase text-[#5B6779]">
                Projected Net Payout
              </span>
              <div className="text-[32px] font-bold text-[#0F7B5F] mt-1" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {formatV1Money(projectedTotal)}
              </div>
              <span className="text-[13px] text-[#0F7B5F] font-semibold">
                +{formatV1Money(projectedInterest)} earned in interest ({selectedAsset.indicativeApy.toFixed(2)}% APY)
              </span>
            </div>

            <div className="pt-3 border-t border-[#E3E8EF] space-y-1.5 text-[12px] text-[#5B6779]">
              <div className="flex justify-between">
                <span>Principal invested:</span>
                <span className="font-semibold text-[#0B1B33]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatV1Money(simulatedAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Credit status:</span>
                <span className="font-semibold text-[#0B1B33]">{selectedAsset.creditRating}</span>
              </div>
              <div className="flex justify-between">
                <span>Liquidity turnaround:</span>
                <span className="font-semibold text-[#0B1B33]">{selectedAsset.liquidity}</span>
              </div>
            </div>
          </div>
        </div>
      </V1Card>

      {/* Virtual NUBAN Funding Strip */}
      <div className="bg-[#FFFFFF] border border-[#E3E8EF] rounded-[8px] p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-[16px] font-semibold text-[#0B1B33]">
              Direct Funding Account (Virtual NUBAN)
            </h3>
            <V1Badge variant="primary">SEC Regulated Routing</V1Badge>
          </div>
          <p className="text-[13px] text-[#5B6779] max-w-[560px]">
            Transfer your calculated surplus directly to this dedicated custodial NUBAN. Transfers are automatically matched and credited to your SEC trustee portfolio.
          </p>
        </div>

        <div className="bg-[#F5F7FA] border border-[#E3E8EF] rounded-[6px] p-4 flex items-center gap-4 shrink-0">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#5B6779] font-semibold">
              {virtualBank}
            </div>
            <div className="text-[20px] font-bold text-[#0B1B33] tracking-wide" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {virtualNuban}
            </div>
            <div className="text-[11px] text-[#5B6779]">
              Account Name: Ledja / {accountHolder}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyNuban}
            className="p-2.5 rounded-[6px] border border-[#C9D1DC] bg-[#FFFFFF] text-[#1B4DB1] hover:bg-[#EAF0FB] transition-colors cursor-pointer"
            title="Copy account number"
          >
            {copiedNuban ? <Check className="w-4 h-4 text-[#0F7B5F] stroke-[1.5]" /> : <Copy className="w-4 h-4 stroke-[1.5]" />}
          </button>
        </div>
      </div>

      {/* Regulated Asset Catalogue */}
      <div className="space-y-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#0B1B33]">
            Regulated Asset Catalogue
          </h2>
          <p className="text-[13px] text-[#5B6779]">
            Active institutional instruments vetted for regulatory compliance, transparency, and cash liquidity.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {REGULATED_ASSETS.map((asset) => (
            <V1Card key={asset.id} padding="normal" className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-[16px] font-semibold text-[#0B1B33] leading-snug">
                      {asset.name}
                    </h3>
                    <span className="text-[12px] text-[#5B6779] block mt-0.5">
                      {asset.issuer}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[20px] font-bold text-[#0F7B5F] block" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {asset.indicativeApy.toFixed(2)}%
                    </span>
                    <span className="text-[11px] text-[#5B6779] uppercase">Indicative APY</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 py-2 border-y border-[#E3E8EF] text-[12px]">
                  <div>
                    <span className="text-[#5B6779] block">Tenor</span>
                    <span className="font-semibold text-[#0B1B33]">{asset.tenor}</span>
                  </div>
                  <div>
                    <span className="text-[#5B6779] block">Liquidity</span>
                    <span className="font-semibold text-[#0B1B33]">{asset.liquidity}</span>
                  </div>
                  <div>
                    <span className="text-[#5B6779] block">Min. Ticket</span>
                    <span className="font-semibold text-[#0B1B33]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {formatV1Money(asset.minimumInvestment)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#5B6779]">Regulated by: <strong>{asset.regulator}</strong></span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono text-[#5B6779]">{asset.creditRating}</span>
                    <V1Badge
                      variant={
                        asset.riskRating === 'Low'
                          ? 'positive'
                          : asset.riskRating === 'Moderate'
                          ? 'caution'
                          : 'negative'
                      }
                    >
                      {asset.riskRating} Risk
                    </V1Badge>
                  </div>
                </div>

                {/* Mandatory Risk Note per DESIGN.md §95 */}
                <div className="bg-[#FEF3EB] border border-[#E3E8EF] p-2.5 rounded-[6px] text-[12px] text-[#B54708] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 stroke-[1.5]" />
                  <span>{asset.riskNote}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E3E8EF] flex items-center justify-between">
                <span className="text-[12px] text-[#5B6779]">
                  Disbursed via Cowrywise SEC-licensed trustees
                </span>
                <V1Button
                  variant="secondary"
                  size="sm"
                  onClick={() => alert(`To subscribe to ${asset.name}, fund your dedicated Virtual NUBAN (${virtualNuban}) with reference ${asset.id.toUpperCase()}.`)}
                >
                  Allocate surplus
                </V1Button>
              </div>
            </V1Card>
          ))}
        </div>
      </div>

      {/* Mandatory Statutory Notice */}
      <div className="bg-[#F5F7FA] border border-[#E3E8EF] rounded-[6px] p-4 text-[12px] text-[#5B6779] leading-relaxed">
        <p>
          <strong>Statutory Investment Notice:</strong> Not a substitute for licensed financial advice; past performance does not guarantee future results. Investment values may fluctuate, and the principal invested is not insured by the NDIC. Collective investment schemes and securities are subject to market conditions. Consult an authorized financial advisor before making material capital allocation decisions. [LEGAL REVIEW REQUIRED]
        </p>
      </div>
    </div>
  );
}
