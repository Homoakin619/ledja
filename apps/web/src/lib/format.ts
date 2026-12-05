const cache = new Map<string, Intl.NumberFormat>();
function nf(currency: string, compact: boolean, decimals: boolean) {
  const key = `${currency}|${compact}|${decimals}`;
  let f = cache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency,
        notation: compact ? 'compact' : 'standard',
        minimumFractionDigits: decimals ? 2 : 0,
        maximumFractionDigits: compact ? 1 : decimals ? 2 : 0,
      });
    } catch {
      f = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 2 });
    }
    cache.set(key, f);
  }
  return f;
}

export const money = (v: number, currency = 'NGN', opts: { compact?: boolean; decimals?: boolean } = {}) =>
  nf(currency, opts.compact ?? false, opts.decimals ?? false).format(v);

/** Signed money for inflow/outflow rows: +₦1,000.00 / −₦1,000.00 */
export const signedMoney = (v: number, direction: 'INFLOW' | 'OUTFLOW', currency = 'NGN') =>
  `${direction === 'INFLOW' ? '+' : '−'}${money(v, currency, { decimals: true })}`;

export const pct = (v: number | null | undefined, digits = 0) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(digits)}%`);

export const monthLabel = (month: string, style: 'long' | 'short' = 'long') => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString('en-GB', { month: style, year: style === 'long' ? 'numeric' : '2-digit', timeZone: 'UTC' });
};

export const dateLabel = (iso: string, withYear = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });

export const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** Last calendar day of a YYYY-MM month, as YYYY-MM-DD. */
export const monthEnd = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(y!, m!, 0)).getUTCDate()).padStart(2, '0')}`;
};

/** Compounded APY return projection per §8.3 of design spec */
export function projectedValue(principal: number, apyPct: number, days: number) {
  return principal * Math.pow(1 + apyPct / 100, days / 365);
}
