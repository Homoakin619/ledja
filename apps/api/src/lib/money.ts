/**
 * All money is stored as integer minor units (kobo/cents) to avoid float drift.
 * The API speaks major units (e.g. 1500.5 naira) at the edges.
 */

/** Parses "₦1,500.50", "1500.5", "(250.00)", "-250", 1500.5 → minor units. Returns null if unparseable. */
export function toMinor(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number' && !Number.isFinite(input)) return null;
  let s = typeof input === 'number' ? input.toFixed(3) : String(input).trim();
  if (s === '' || s === '-') return null;

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  // Strip currency symbols/codes, thousands separators and spaces.
  s = s.replace(/[₦$€£,\s]|NGN|USD|GBP|EUR|CR|DR/gi, '');
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  }
  if (s.startsWith('+')) s = s.slice(1);
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return null;

  const [whole = '0', frac = ''] = s.split('.');
  // String arithmetic, then round half-up on the third decimal.
  let minor = Number(whole || '0') * 100 + Number((frac + '00').slice(0, 2));
  if (frac.length > 2 && Number(frac[2]) >= 5) minor += 1;
  if (!Number.isSafeInteger(minor)) return null;
  return negative ? -minor : minor;
}

export function toMajor(minor: number | null | undefined): number {
  if (minor === null || minor === undefined) return 0;
  return Math.round(minor) / 100;
}
