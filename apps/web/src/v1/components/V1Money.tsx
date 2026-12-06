import clsx from 'clsx';
import { formatV1Money, formatV1SignedMoney } from '../format';

export interface V1MoneyProps {
  amount: number;
  signed?: boolean;
  direction?: 'INFLOW' | 'OUTFLOW' | 'NEUTRAL';
  decimals?: boolean;
  compact?: boolean;
  colorize?: boolean;
  className?: string;
}

export function V1Money({
  amount,
  signed = false,
  direction,
  decimals,
  compact = false,
  colorize = false,
  className,
}: V1MoneyProps) {
  if (signed || direction) {
    const { text, isPositive, isNegative } = formatV1SignedMoney(amount, direction, { decimals });
    return (
      <span
        className={clsx(
          'inline-block font-sans',
          colorize && isPositive && 'text-[#0F7B5F]',
          colorize && isNegative && 'text-[#B42318]',
          className
        )}
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {text}
      </span>
    );
  }

  const text = formatV1Money(amount, { decimals, compact });
  return (
    <span
      className={clsx('inline-block font-sans', className)}
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      {text}
    </span>
  );
}
