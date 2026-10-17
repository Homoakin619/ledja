import { describe, expect, it } from 'vitest';
import { isoDate } from '../src/lib/dates.js';
import { detectDelimiter, findHeaderRow, guessDateOrder, guessMapping, normalizeRows, parseCsvText, type ColumnMapping } from '../src/modules/imports/csv.js';

// Shaped like a GTBank export: preamble, then Trans Date / Value Date / Narration / Debit / Credit / Balance.
const GTB = `Account Name:,DEMO USER
Account Number:,0123454417
Period:,01-Sep-2026 to 25-Sep-2026

Trans. Date,Reference,Value. Date,Debits,Credits,Balance,Remarks
01-Sep-2026,REF001,01-Sep-2026,"15,000.00",,"2,397,450.00",LAGOS ESTATE DUES
02-Sep-2026,REF002,02-Sep-2026,"21,000.00",,"2,376,450.00",DSTV COMPACT SUBSCRIPTION
25-Sep-2026,REF003,25-Sep-2026,,"850,000.00","3,226,450.00",SALARY FOR SEP 2026
30-Sep-2026,,30-Sep-2026,4.00,,"3,226,446.00",SMS ALERT CHARGES
30-Sep-2026,,30-Sep-2026,4.00,,"3,226,442.00",SMS ALERT CHARGES
,,,,,,Closing Balance 3,226,442.00`;

describe('statement import', () => {
  it('finds the header row beneath bank preamble', () => {
    const rows = parseCsvText(GTB);
    const h = findHeaderRow(rows);
    expect(rows[h]![0]).toBe('Trans. Date');
  });

  it('guesses debit/credit column mapping and prefers the transaction date', () => {
    const headers = ['Trans. Date', 'Reference', 'Value. Date', 'Debits', 'Credits', 'Balance', 'Remarks'];
    expect(guessMapping(headers)).toMatchObject({ date: 0, reference: 1, debit: 3, credit: 4, balance: 5, narration: 6, amount: null });
  });

  it('normalises rows, skips footers, and keeps legitimate same-day duplicates distinct', () => {
    const rows = parseCsvText(GTB);
    const h = findHeaderRow(rows);
    const mapping = guessMapping(rows[h]!) as ColumnMapping;
    const { rows: out, errors } = normalizeRows(rows.slice(h + 1), mapping, { dateOrder: 'DMY', firstLine: h + 2 });
    expect(errors).toEqual([]);
    expect(out).toHaveLength(5);
    expect(out[2]).toMatchObject({ direction: 'INFLOW', amountMinor: 85_000_000, narration: 'SALARY FOR SEP 2026' });
    expect(isoDate(out[0]!.date)).toBe('2026-09-01');
    expect(out[3]!.dedupeHash).not.toBe(out[4]!.dedupeHash);
    // Re-importing yields identical hashes, which is how duplicates are skipped.
    const again = normalizeRows(rows.slice(h + 1), mapping, { dateOrder: 'DMY', firstLine: h + 2 });
    expect(again.rows.map((r) => r.dedupeHash)).toEqual(out.map((r) => r.dedupeHash));
  });

  it('handles a signed single amount column with semicolons', () => {
    const csv = 'Date;Description;Amount\n2026-09-01;Coffee;-1500.50\n2026-09-02;Refund;200';
    expect(detectDelimiter(csv)).toBe(';');
    const rows = parseCsvText(csv);
    const mapping = guessMapping(rows[0]!) as ColumnMapping;
    const { rows: out } = normalizeRows(rows.slice(1), mapping, { dateOrder: 'YMD', firstLine: 2 });
    expect(out.map((r) => [r.direction, r.amountMinor])).toEqual([
      ['OUTFLOW', 150050],
      ['INFLOW', 20000],
    ]);
  });

  it('uses a DR/CR type column when present', () => {
    const rows = parseCsvText('Date,Narration,Amount,Type\n01/09/2026,POS SHOPRITE,5000,DR\n02/09/2026,TRF FROM JANE,7000,CR');
    const mapping = guessMapping(rows[0]!) as ColumnMapping;
    expect(mapping.type).toBe(3);
    const { rows: out } = normalizeRows(rows.slice(1), mapping, { dateOrder: 'DMY', firstLine: 2 });
    expect(out.map((r) => r.direction)).toEqual(['OUTFLOW', 'INFLOW']);
  });

  it('reports unreadable rows with their line numbers', () => {
    const rows = parseCsvText('Date,Narration,Debit,Credit\nnot-a-date,X,100,\n01/09/2026,Y,,');
    const { rows: out, errors } = normalizeRows(rows.slice(1), { date: 0, narration: 1, debit: 2, credit: 3 }, { dateOrder: 'DMY', firstLine: 2 });
    expect(out).toHaveLength(0);
    expect(errors).toEqual([
      { line: 2, message: 'Unrecognised date "not-a-date"' },
      { line: 3, message: 'No debit or credit amount' },
    ]);
  });

  it('infers month-first dates from the data', () => {
    expect(guessDateOrder(['09/25/2026', '09/01/2026'])).toBe('MDY');
    expect(guessDateOrder(['25/09/2026'])).toBe('DMY');
  });
});
