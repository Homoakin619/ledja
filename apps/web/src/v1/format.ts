/**
 * Ledja v1.1 Formatting Rules
 * Strictly follows DESIGN.md §Content voice:
 * - Symbol ₦ before the amount, no space (₦185,000)
 * - Thousands separators
 * - 2 decimals only when kobo matter
 * - Minus sign U+2212 (−) for negatives (e.g. −₦41,200)
 * - Dates as "24 Oct 2026"
 * - Never use $
 */

const MINUS_SIGN = '\u2212';

/**
 * Format standard currency amounts.
 */
export function formatV1Money(
  amount: number,
  opts: { decimals?: boolean; compact?: boolean } = {}
): string {
  const isNegative = amount < 0;
  const abs = Math.abs(amount);

  // Kobo check: default to false unless explicitly set or fractional kobo exist
  const showDecimals = opts.decimals ?? (abs % 1 !== 0);

  let formattedNumber: string;

  if (opts.compact && abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    formattedNumber = `${millions.toFixed(millions >= 10 ? 1 : 2)}M`;
  } else if (opts.compact && abs >= 1_000) {
    const thousands = abs / 1_000;
    formattedNumber = `${thousands.toFixed(thousands >= 10 ? 0 : 1)}k`;
  } else {
    formattedNumber = new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: showDecimals ? 2 : 0,
      maximumFractionDigits: showDecimals ? 2 : 0,
    }).format(abs);
  }

  const result = `₦${formattedNumber}`;
  return isNegative ? `${MINUS_SIGN}${result}` : result;
}

/**
 * Formats signed inflow/outflow amounts:
 * Always pairs gain/loss with a sign (+/−), e.g. +₦450,000 or −₦32,400.
 */
export function formatV1SignedMoney(
  amount: number,
  forceDirection?: 'INFLOW' | 'OUTFLOW' | 'NEUTRAL',
  opts: { decimals?: boolean } = {}
): { text: string; isPositive: boolean; isNegative: boolean } {
  if (forceDirection === 'INFLOW' || (forceDirection === undefined && amount > 0)) {
    return {
      text: `+${formatV1Money(Math.abs(amount), opts)}`,
      isPositive: true,
      isNegative: false,
    };
  }

  if (forceDirection === 'OUTFLOW' || (forceDirection === undefined && amount < 0)) {
    return {
      text: `${MINUS_SIGN}${formatV1Money(Math.abs(amount), opts)}`,
      isPositive: false,
      isNegative: true,
    };
  }

  return {
    text: formatV1Money(0, opts),
    isPositive: false,
    isNegative: false,
  };
}

/**
 * Format date as "24 Oct 2026"
 */
export function formatV1Date(dateInput: string | Date | number, withYear = true): string {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' && !dateInput.includes('T')
    ? new Date(`${dateInput}T00:00:00Z`)
    : new Date(dateInput);

  if (isNaN(d.getTime())) return String(dateInput);

  const day = d.getUTCDate();
  const month = d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  const year = d.getUTCFullYear();

  return withYear ? `${day} ${month} ${year}` : `${day} ${month}`;
}

/**
 * Format percentages: e.g. 14.5% or −2.1%
 */
export function formatV1Pct(rate: number, digits = 1): string {
  const isNegative = rate < 0;
  const abs = Math.abs(rate);
  const text = `${abs.toFixed(digits)}%`;
  return isNegative ? `${MINUS_SIGN}${text}` : `+${text}`;
}
