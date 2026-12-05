import React from 'react';
import clsx from 'clsx';
import { V1Card } from './V1Card';

export interface V1StatCardProps {
  label: string;
  value: string;
  delta?: {
    text: string;
    trend: 'positive' | 'negative' | 'neutral';
    label?: string; // e.g. "vs last month"
  };
  subtitle?: string;
  action?: React.ReactNode;
}

export function V1StatCard({ label, value, delta, subtitle, action }: V1StatCardProps) {
  return (
    <V1Card padding="normal" className="flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[13px] font-medium text-[#5B6779]">{label}</span>
        {action && <div>{action}</div>}
      </div>

      <div
        className="text-[32px] font-bold leading-tight text-[#0B1B33] tracking-[-0.02em] font-sans"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {value}
      </div>

      {(delta || subtitle) && (
        <div className="mt-3 flex items-center gap-1.5 text-[14px] font-medium flex-wrap">
          {delta && (
            <span
              className={clsx(
                'inline-flex items-center gap-0.5',
                delta.trend === 'positive' && 'text-[#0F7B5F]',
                delta.trend === 'negative' && 'text-[#B42318]',
                delta.trend === 'neutral' && 'text-[#5B6779]'
              )}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {delta.text}
            </span>
          )}
          {delta?.label && <span className="text-[#5B6779] font-normal">{delta.label}</span>}
          {subtitle && !delta && <span className="text-[#5B6779] text-[13px] font-normal">{subtitle}</span>}
        </div>
      )}
    </V1Card>
  );
}
