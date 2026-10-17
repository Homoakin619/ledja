import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES } from '../src/modules/categories/defaults.js';
import { categorize, compileRules, extractCounterparty, validatePattern } from '../src/modules/rules/engine.js';

const rules = compileRules(
  DEFAULT_RULES.map((r, i) => ({ id: String(i), categoryId: r.category, pattern: r.pattern, matchType: 'REGEX' as const, direction: r.direction ?? null, priority: r.priority })),
);

describe('default Nigerian bank rules', () => {
  it.each([
    ['SMS ALERT CHARGES FOR MAR 2026', 'OUTFLOW', 'Bank Charges'],
    ['STAMP DUTY CHARGE', 'OUTFLOW', 'Taxes & Levies'],
    ['ELECTRONIC MONEY TRANSFER LEVY', 'OUTFLOW', 'Taxes & Levies'],
    ['VAT ON CARD MAINTENANCE FEE', 'OUTFLOW', 'Bank Charges'],
    ['SALARY FOR SEP 2026 - TECHCORP', 'INFLOW', 'Salary'],
    ['AIRTIME/MTN/08031234567', 'OUTFLOW', 'Airtime & Data'],
    ['POS WEB PURCHASE NETFLIX.COM LOS GATOS', 'OUTFLOW', 'Subscriptions'],
    ['IKEDC PREPAID METER TOKEN', 'OUTFLOW', 'Utilities'],
    ['UBER TRIP HELP.UBER.COM', 'OUTFLOW', 'Transport'],
    ['CHOWDECK TECHNOLOGIES LTD', 'OUTFLOW', 'Eating Out'],
    ['POS PURCHASE SHOPRITE LEKKI', 'OUTFLOW', 'Food & Groceries'],
    ['PIGGYVEST SAVINGS AUTO DEBIT', 'OUTFLOW', 'Savings & Investments'],
    ['SPORTYBET DEPOSIT', 'OUTFLOW', 'Betting & Gaming'],
    ['REVERSAL OF FAILED TRF', 'INFLOW', 'Refunds & Reversals'],
    ['TOTALENERGIES FILLING STATION', 'OUTFLOW', 'Fuel'],
    ['POS/WDL/LEKKI PHASE 1 AGENT/5506890321', 'OUTFLOW', 'Cash Withdrawal'],
    ['POS WITHDRAWAL ADMIRALTY WAY', 'OUTFLOW', 'Cash Withdrawal'],
    ['ATM WDL ZENITH VI BRANCH', 'OUTFLOW', 'Cash Withdrawal'],
    ['ATM WITHDRAWAL FEE', 'OUTFLOW', 'Bank Charges'],
    ['FAIRMONEY LOAN DISBURSEMENT/123456', 'INFLOW', 'Loan Received'],
    ['CARBON LOAN CREDIT', 'INFLOW', 'Loan Received'],
    ['FAIRMONEY LOAN REPAYMENT', 'OUTFLOW', 'Loan Repayment'],
  ] as const)('%s → %s', (narration, direction, expected) => expect(categorize(rules, narration, direction)).toBe(expected));

  it('does not treat a card purchase as a cash withdrawal', () => {
    expect(categorize(rules, 'POS PURCHASE SHOPRITE LEKKI', 'OUTFLOW')).toBe('Food & Groceries');
  });
  it('does not confuse "mobile" with the Mobil fuel brand', () => {
    expect(categorize(rules, 'MOBILE BANKING TRANSFER TO JOHN', 'OUTFLOW')).not.toBe('Fuel');
  });
  it('does not treat estate service charges as bank charges', () => {
    expect(categorize(rules, 'ESTATE SERVICE CHARGE Q3', 'OUTFLOW')).toBe('Rent & Housing');
  });
  it('respects direction', () => {
    expect(categorize(rules, 'SALARY ADVANCE REPAYMENT', 'OUTFLOW')).not.toBe('Salary');
  });
  it('first rule by priority wins', () => {
    const r = compileRules([
      { id: 'a', categoryId: 'low', pattern: 'uber', matchType: 'CONTAINS', direction: null, priority: 50 },
      { id: 'b', categoryId: 'high', pattern: 'uber', matchType: 'CONTAINS', direction: null, priority: 1 },
    ]);
    expect(categorize(r, 'UBER TRIP', 'OUTFLOW')).toBe('high');
  });
  it('skips invalid regexes instead of throwing', () => {
    const r = compileRules([{ id: 'x', categoryId: 'x', pattern: '(', matchType: 'REGEX', direction: null, priority: 1 }]);
    expect(categorize(r, 'anything', 'OUTFLOW')).toBeNull();
    expect(validatePattern('(', 'REGEX')).toMatch(/Invalid regular expression/);
  });
});

describe('extractCounterparty', () => {
  it.each([
    ['NIP/TRF FROM JOHN DOE/GTB/0987654321', 'John Doe'],
    ['POS WEB PURCHASE SHOPRITE LEKKI LANG NG', 'Shoprite'],
    ['UBER *TRIP HELP.UBER.COM', 'Uber'],
    ['POS WEB PURCHASE NETFLIX.COM LOS GATOS US', 'Netflix'],
    ['NIP/TRF TO ADEBAYO FOLAKE/MUM UPKEEP/1234567890123', 'Adebayo Folake'],
    ['AIRTIME/MTN/08031234567', 'Airtime'],
    ['MOB/UTO/OLAMIDE BAKARE/Rent/12345678', 'Olamide Bakare'],
  ])('%s → %s', (narration, expected) => expect(extractCounterparty(narration)).toBe(expected));

  it('groups the same merchant across different references', () => {
    expect(extractCounterparty('PIGGYVEST SAVINGS AUTO DEBIT/1234567')).toBe(extractCounterparty('PIGGYVEST SAVINGS AUTO DEBIT/9999999'));
  });
});
