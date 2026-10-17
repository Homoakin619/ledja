import { parse } from 'csv-parse/sync';
import { parseBankDate, isoDate, type DateOrder } from '../../lib/dates.js';
import { toMinor } from '../../lib/money.js';
import { sha1 } from '../../lib/tokens.js';
import type { Direction } from '../../models/index.js';

export interface ColumnMapping {
  date: number;
  narration: number;
  /** Either debit+credit columns… */
  debit?: number | null;
  credit?: number | null;
  /** …or a single signed amount column (optionally with a DR/CR type column). */
  amount?: number | null;
  type?: number | null;
  balance?: number | null;
  reference?: number | null;
}

export interface NormalizedRow {
  line: number;
  date: Date;
  direction: Direction;
  amountMinor: number;
  narration: string;
  reference: string | null;
  balanceAfterMinor: number | null;
  dedupeHash: string;
}

export interface RowError {
  line: number;
  message: string;
}

export function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 30);
  let best = ',';
  let bestScore = -1;
  for (const d of [',', ';', '\t', '|']) {
    const counts = lines.map((l) => l.split(d).length - 1).filter((c) => c > 0);
    if (!counts.length) continue;
    // Prefer the delimiter that appears often AND consistently.
    const mode = [...counts].sort((a, b) => counts.filter((c) => c === b).length - counts.filter((c) => c === a).length)[0]!;
    const score = counts.filter((c) => c === mode).length * mode;
    if (score > bestScore) {
      best = d;
      bestScore = score;
    }
  }
  return best;
}

export function parseCsvText(text: string): string[][] {
  return parse(text, {
    delimiter: detectDelimiter(text),
    bom: true,
    relax_column_count: true,
    relax_quotes: true,
    skip_empty_lines: true,
    trim: true,
  }) as string[][];
}

const HEADER_PATTERNS: Record<keyof ColumnMapping, RegExp> = {
  date: /^(trans(action)?\.?\s*date|txn\s*date|date|posted?\s*date|posting\s*date|booking\s*date|value\s*date|tran date)$/i,
  narration: /(narration|description|details|remarks?|particulars|memo|transaction\s*details|beneficiary|payee)/i,
  debit: /^(debits?|debit\s*amount|withdrawals?|money\s*out|dr|paid\s*out|outflow)(\s*\(.*\))?$/i,
  credit: /^(credits?|credit\s*amount|deposits?|lodgements?|money\s*in|cr|paid\s*in|inflow)(\s*\(.*\))?$/i,
  amount: /^(amount|transaction\s*amount|amt)(\s*\(.*\))?$/i,
  type: /^(type|dr\s*\/\s*cr|debit\s*\/\s*credit|transaction\s*type|cr\/dr)$/i,
  balance: /(balance|bal\.?)$/i,
  reference: /(ref(erence)?(\s*(no|number))?|transaction\s*id|session\s*id|cheque\s*no)/i,
};

/** Banks prepend account-holder preamble; the header is the row that looks most like one. */
export function findHeaderRow(rows: string[][]): number {
  let best = 0;
  let bestScore = 0;
  rows.slice(0, 25).forEach((row, i) => {
    const score = row.filter((cell) => Object.values(HEADER_PATTERNS).some((re) => re.test(cell.trim()))).length;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

export function guessMapping(headers: string[]): Partial<ColumnMapping> {
  const find = (key: keyof ColumnMapping, exclude: number[] = []) => {
    const i = headers.findIndex((h, idx) => !exclude.includes(idx) && HEADER_PATTERNS[key].test(h.trim()));
    return i === -1 ? null : i;
  };
  // Prefer the transaction date over the value date when both exist.
  const txnDate = headers.findIndex((h) => /trans|txn|tran |posted|posting|booking/i.test(h) && HEADER_PATTERNS.date.test(h.trim()));
  const date = txnDate !== -1 ? txnDate : find('date');
  const narration = find('narration');
  const debit = find('debit');
  const credit = find('credit');
  const amount = debit === null && credit === null ? find('amount') : null;
  const taken = [date, narration, debit, credit, amount].filter((x): x is number => x !== null);
  return {
    date: date ?? undefined,
    narration: narration ?? undefined,
    debit,
    credit,
    amount,
    type: amount !== null ? find('type', taken) : null,
    balance: find('balance', taken),
    reference: find('reference', taken),
  };
}

/** Infers day-first vs month-first from the values themselves. */
export function guessDateOrder(values: string[]): DateOrder {
  for (const v of values) {
    const m = v.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/);
    if (!m) continue;
    if (+m[1]! > 12) return 'DMY';
    if (+m[2]! > 12) return 'MDY';
  }
  return 'DMY';
}

const cell = (row: string[], i: number | null | undefined) => (i === null || i === undefined ? '' : (row[i] ?? '').trim());

export function normalizeRows(
  dataRows: string[][],
  mapping: ColumnMapping,
  opts: { dateOrder: DateOrder; firstLine: number },
): { rows: NormalizedRow[]; errors: RowError[] } {
  const rows: NormalizedRow[] = [];
  const errors: RowError[] = [];
  const seen = new Map<string, number>();

  dataRows.forEach((raw, idx) => {
    const line = opts.firstLine + idx;
    if (raw.every((c) => !c.trim())) return;

    const dateRaw = cell(raw, mapping.date);
    const narration = cell(raw, mapping.narration).replace(/\s+/g, ' ');
    // Skip footer/summary lines ("Opening Balance", "Total", …) that carry no date.
    if (!dateRaw && /(opening|closing|total|balance b\/f|brought forward)/i.test(raw.join(' '))) return;

    const date = parseBankDate(dateRaw, opts.dateOrder);
    if (!date) {
      if (dateRaw || narration) errors.push({ line, message: `Unrecognised date "${dateRaw}"` });
      return;
    }

    let direction: Direction | null = null;
    let amountMinor: number | null = null;
    if (mapping.amount !== null && mapping.amount !== undefined) {
      const v = toMinor(cell(raw, mapping.amount));
      const typeCell = cell(raw, mapping.type).toUpperCase();
      const rawAmount = cell(raw, mapping.amount).toUpperCase();
      if (v !== null && v !== 0) {
        amountMinor = Math.abs(v);
        if (/^(D|DR|DEBIT|WITHDRAWAL)/.test(typeCell) || /DR$/.test(rawAmount)) direction = 'OUTFLOW';
        else if (/^(C|CR|CREDIT|DEPOSIT)/.test(typeCell) || /CR$/.test(rawAmount)) direction = 'INFLOW';
        else direction = v < 0 ? 'OUTFLOW' : 'INFLOW';
      }
    } else {
      const debit = toMinor(cell(raw, mapping.debit));
      const credit = toMinor(cell(raw, mapping.credit));
      if (debit && debit !== 0) {
        direction = 'OUTFLOW';
        amountMinor = Math.abs(debit);
      } else if (credit && credit !== 0) {
        direction = 'INFLOW';
        amountMinor = Math.abs(credit);
      }
    }
    if (!direction || !amountMinor) {
      errors.push({ line, message: 'No debit or credit amount' });
      return;
    }

    const reference = cell(raw, mapping.reference) || null;
    const balance = toMinor(cell(raw, mapping.balance));
    const text = narration || reference || 'No narration';
    // Identical same-day rows are legitimate (e.g. two SMS charges); the occurrence index keeps them apart
    // while re-importing the same statement still produces the same hashes.
    const base = [isoDate(date), direction, amountMinor, text.toUpperCase(), reference ?? ''].join('|');
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);

    rows.push({
      line,
      date,
      direction,
      amountMinor,
      narration: text.slice(0, 500),
      reference: reference?.slice(0, 100) ?? null,
      balanceAfterMinor: balance,
      dedupeHash: sha1(`${base}|${n}`),
    });
  });

  return { rows, errors };
}
