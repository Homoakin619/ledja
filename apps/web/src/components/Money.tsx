import clsx from 'clsx';
import { money } from '../lib/format';
import { usePrivacy } from '../lib/privacy';

export interface MoneyProps {
  amount?: number;
  value?: number; // fallback compatibility
  currency?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'neutral' | 'positive' | 'negative' | 'muted' | 'brand';
  sign?: 'auto' | 'always' | 'never';
  decimals?: boolean;
  compact?: boolean;
  className?: string;
}

export function Money({
  amount,
  value,
  currency = 'NGN',
  size = 'md',
  tone = 'neutral',
  sign = 'auto',
  decimals = false,
  compact = false,
  className,
}: MoneyProps) {
  const { hidden } = usePrivacy();
  const raw = amount ?? value ?? 0;
  const isPositive = raw > 0;
  const isNegative = raw < 0;
  const absVal = Math.abs(raw);

  const formatted = money(absVal, currency, {
    decimals,
    compact,
  });

  // Extract symbol
  const symbolMatch = formatted.match(/^[^\d]+/);
  const symbol = symbolMatch ? symbolMatch[0].trim() : (currency === 'NGN' ? '₦' : '$');
  const numberPart = formatted.replace(symbol, '').trim();

  // Size styling
  const sizeClasses = {
    sm: 'text-[13px] leading-[18px]',
    md: 'text-sm font-medium leading-[21px]',
    lg: 'text-2xl sm:text-[28px] font-medium leading-[32px]',
    xl: 'text-3xl sm:text-[44px] font-medium leading-[48px] tracking-tight',
  }[size];

  // Tone styling
  const toneClasses = {
    neutral: 'text-ink',
    positive: 'text-brand-text',
    negative: 'text-danger',
    muted: 'text-ink-3',
    brand: 'text-brand-text',
  }[tone];

  // Sign logic
  let prefix = '';
  if (sign === 'always') {
    prefix = isPositive ? '+' : isNegative ? '−' : '';
  } else if (sign === 'auto') {
    if (isNegative) prefix = '−';
    else if (tone === 'positive' && isPositive) prefix = '+';
  }

  if (hidden) {
    const dotsCount = Math.max(6, Math.min(10, numberPart.length || 8));
    const dots = '•'.repeat(dotsCount);
    return (
      <span
        aria-label="Amount hidden"
        className={clsx('num inline-flex items-baseline select-none font-medium', sizeClasses, toneClasses, className)}
      >
        <span className="opacity-80">{symbol}</span>
        <span className="tracking-widest ml-0.5">{dots}</span>
      </span>
    );
  }

  return (
    <span
      className={clsx('num inline-flex items-baseline font-medium', sizeClasses, toneClasses, className)}
    >
      {prefix && <span className="mr-0.5">{prefix}</span>}
      <span className="opacity-90">{symbol}</span>
      <span>{numberPart}</span>
    </span>
  );
}
