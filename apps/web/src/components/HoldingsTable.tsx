import clsx from 'clsx';
import { ArrowDownLeft, Building2, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PortfolioHolding } from '../lib/types';
import { Money } from './Money';

export interface HoldingItem {
  id: string;
  assetName: string;
  assetCode: string;
  principal: number;
  currentValue: number;
  accruedReturns: number;
  apy?: number;
  maturity?: string;
  accruedPerSecond?: number;
}

const DEFAULT_MOCK_HOLDINGS: HoldingItem[] = [
  {
    id: 'hold_1',
    assetName: 'Stanbic IBTC Money Market Fund',
    assetCode: 'STANBIC_MMF',
    principal: 3500000,
    currentValue: 3611400,
    accruedReturns: 111400,
    apy: 18.65,
    maturity: 'Withdraw any time (T+1)',
    accruedPerSecond: (3500000 * 0.1865) / (365 * 86400),
  },
  {
    id: 'hold_2',
    assetName: 'CBN Treasury Bills (364-day)',
    assetCode: 'TBILLS_364',
    principal: 2200000,
    currentValue: 2361130,
    accruedReturns: 161130,
    apy: 19.4,
    maturity: '364 days · Oct 2027',
    accruedPerSecond: (2200000 * 0.194) / (365 * 86400),
  },
];

export function HoldingsTable({
  holdings,
  onLiquidate,
  currency = 'NGN',
  className,
}: {
  holdings?: PortfolioHolding[];
  onLiquidate: (holding: HoldingItem) => void;
  currency?: string;
  className?: string;
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Live second-by-second ticking interest interval
  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const displayHoldings: HoldingItem[] =
    holdings && holdings.length > 0
      ? holdings.map((h) => {
          const apy = 18.65;
          const accruedRate = (h.investedAmount * (apy / 100)) / (365 * 86400);
          return {
            id: h.id,
            assetName: h.assetName,
            assetCode: h.assetCode,
            principal: h.investedAmount,
            currentValue: h.currentValue,
            accruedReturns: h.returns,
            apy,
            maturity: 'Withdraw any time (T+1)',
            accruedPerSecond: accruedRate,
          };
        })
      : DEFAULT_MOCK_HOLDINGS;

  return (
    <div
      className={clsx(
        'rounded-2xl bg-surface border border-line overflow-hidden',
        className
      )}
    >
      <div className="p-5 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-ink">Active portfolio holdings</h3>
            <span className="flex items-center gap-1 text-[11px] font-medium text-brand bg-brand-subtle px-2 py-0.5 rounded-sm">
              <span className="size-1.5 rounded-full bg-brand animate-pulse" />
              <span>Live interest ticking</span>
            </span>
          </div>
          <p className="text-xs text-ink-3 mt-0.5">
            Institutional positions held in your name with Cowrywise Trustees
          </p>
        </div>

        <div className="text-xs text-ink-3 flex items-center gap-1.5">
          <Clock className="size-3.5" />
          <span>T+1 24h instant liquidation window</span>
        </div>
      </div>

      {displayHoldings.length === 0 ? (
        <div className="p-12 text-center flex flex-col items-center justify-center">
          <Building2 className="size-8 text-ink-3 mb-2" />
          <p className="font-semibold text-ink">You haven't invested yet</p>
          <p className="text-xs text-ink-3 mt-1">
            Review your safe surplus above and invest in a regulated fund.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-raised/50 border-b border-line text-ink-3 font-medium">
              <tr>
                <th className="py-3 px-5">Asset</th>
                <th className="py-3 px-4 text-right">Principal</th>
                <th className="py-3 px-4 text-right">Current value</th>
                <th className="py-3 px-4 text-right">Live returns</th>
                <th className="py-3 px-4">Maturity / Liquidity</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {displayHoldings.map((h) => {
                const liveReturns =
                  h.accruedReturns + (h.accruedPerSecond || 0.02) * elapsedSeconds;
                const liveCurrentValue = h.principal + liveReturns;

                return (
                  <tr
                    key={h.id}
                    className="hover:bg-surface-raised/40 transition-colors"
                  >
                    {/* Asset Name & Code */}
                    <td className="py-4 px-5">
                      <div className="flex flex-col">
                        <span className="font-semibold text-ink text-sm">
                          {h.assetName}
                        </span>
                        <span className="num text-[11px] text-ink-3 font-mono mt-0.5">
                          {h.assetCode}
                        </span>
                      </div>
                    </td>

                    {/* Principal */}
                    <td className="py-4 px-4 text-right">
                      <Money
                        amount={h.principal}
                        size="md"
                        currency={currency}
                        className="font-medium text-ink"
                      />
                    </td>

                    {/* Current Value */}
                    <td className="py-4 px-4 text-right">
                      <Money
                        amount={Math.round(liveCurrentValue)}
                        size="md"
                        currency={currency}
                        className="font-semibold text-ink"
                      />
                    </td>

                    {/* Live Ticking Returns */}
                    <td className="py-4 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="size-1 rounded-full bg-brand animate-ping" />
                        <Money
                          amount={Number(liveReturns.toFixed(2))}
                          size="md"
                          tone="positive"
                          sign="always"
                          decimals={true}
                          currency={currency}
                          className="font-semibold text-brand-text"
                        />
                      </div>
                    </td>

                    {/* Maturity */}
                    <td className="py-4 px-4">
                      <span className="text-xs text-ink-2 font-medium">
                        {h.maturity}
                      </span>
                    </td>

                    {/* Liquidate / Withdraw Button */}
                    <td className="py-4 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onLiquidate(h)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-md bg-surface-raised hover:bg-surface border border-line-strong text-ink transition-all cursor-pointer shadow-2xs"
                      >
                        <ArrowDownLeft className="size-3.5 text-ink-2" />
                        <span>Liquidate</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
