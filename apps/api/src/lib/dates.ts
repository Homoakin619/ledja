const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

export type DateOrder = 'DMY' | 'MDY' | 'YMD';

/**
 * Parses the date formats banks actually export:
 * 2026-01-31, 31/01/2026, 31-01-26, 31-Jan-2026, 31 Jan 2026, Jan 31, 2026, 2026/01/31 12:04:11 …
 * Slash/dash numeric dates default to day-first (the norm for Nigerian/UK banks).
 */
export function parseBankDate(raw: string, order: DateOrder = 'DMY'): Date | null {
  const s = raw.trim().replace(/\s+/g, ' ');
  if (!s) return null;

  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return utc(+m[1], +m[2] - 1, +m[3]);

  m = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3,9})[-/., ]+(\d{2,4})/);
  if (m) {
    const mon = MONTHS[m[2].toLowerCase().slice(0, 3)];
    if (mon !== undefined) return utc(year(m[3]), mon, +m[1]);
  }

  m = s.match(/^([A-Za-z]{3,9})[ -](\d{1,2}),?[ -](\d{2,4})/);
  if (m) {
    const mon = MONTHS[m[1].toLowerCase().slice(0, 3)];
    if (mon !== undefined) return utc(year(m[3]), mon, +m[2]);
  }

  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    let a = +m[1];
    let b = +m[2];
    // Disambiguate when one side can't be a month.
    if (order === 'MDY' && b <= 31 && a <= 12) return utc(year(m[3]), a - 1, b);
    if (a > 12 && b <= 12) return utc(year(m[3]), b - 1, a);
    if (b > 12 && a <= 12) return utc(year(m[3]), a - 1, b);
    return utc(year(m[3]), b - 1, a);
  }
  return null;
}

function year(y: string) {
  const n = +y;
  return y.length === 2 ? 2000 + n : n;
}

function utc(y: number, m: number, d: number): Date | null {
  const date = new Date(Date.UTC(y, m, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m || date.getUTCDate() !== d) return null;
  return date;
}

export function startOfMonthUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export function addMonthsUTC(d: Date, n: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
}

export function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function daysInMonthUTC(d: Date): number {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}

export function todayUTC(): Date {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
