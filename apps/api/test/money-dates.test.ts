import { describe, expect, it } from 'vitest';
import { isoDate, parseBankDate } from '../src/lib/dates.js';
import { toMajor, toMinor } from '../src/lib/money.js';

describe('toMinor', () => {
  it.each([
    ['1,500.50', 150050],
    ['₦ 2,000', 200000],
    ['(250.00)', -25000],
    ['-99.99', -9999],
    ['0.105', 11],
    ['10.754', 1075],
    [1500.5, 150050],
    ['1500.00 CR', 150000],
    ['NGN 12,345.67', 1234567],
  ])('%s → %d', (input, expected) => expect(toMinor(input)).toBe(expected));

  it.each(['', '-', 'abc', '1.2.3', null, undefined])('rejects %s', (input) => expect(toMinor(input as string)).toBeNull());

  it('never drifts on classic float traps', () => {
    expect(toMinor(0.1 + 0.2)).toBe(30);
    expect(toMajor(toMinor('19.99')!)).toBe(19.99);
  });
});

describe('parseBankDate', () => {
  it.each([
    ['2026-01-31', '2026-01-31'],
    ['31/01/2026', '2026-01-31'],
    ['05/03/2026', '2026-03-05'], // day-first by default
    ['31-Jan-2026', '2026-01-31'],
    ['31 Jan 2026', '2026-01-31'],
    ['Jan 31, 2026', '2026-01-31'],
    ['07-Sep-26', '2026-09-07'],
    ['2026/01/31 14:22:05', '2026-01-31'],
    ['15/01/2026 09:30', '2026-01-15'],
  ])('%s → %s', (input, expected) => expect(isoDate(parseBankDate(input)!)).toBe(expected));

  it('honours month-first when asked', () => expect(isoDate(parseBankDate('05/03/2026', 'MDY')!)).toBe('2026-05-03'));
  it('swaps when the order is unambiguous', () => expect(isoDate(parseBankDate('01/31/2026', 'DMY')!)).toBe('2026-01-31'));
  it.each(['31/02/2026', 'yesterday', '', '2026-13-01'])('rejects %s', (input) => expect(parseBankDate(input)).toBeNull());
});
