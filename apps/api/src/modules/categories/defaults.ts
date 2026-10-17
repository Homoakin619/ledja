import type { CategoryKind, SpendBucket } from '../../models/index.js';

export interface DefaultCategory {
  name: string;
  kind: CategoryKind;
  bucket: SpendBucket;
  color: string;
  icon: string;
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  // Income
  { name: 'Salary', kind: 'INCOME', bucket: 'NONE', color: '#1baf7a', icon: 'briefcase' },
  { name: 'Business Income', kind: 'INCOME', bucket: 'NONE', color: '#008300', icon: 'store' },
  { name: 'Freelance', kind: 'INCOME', bucket: 'NONE', color: '#2a78d6', icon: 'laptop' },
  { name: 'Investment Returns', kind: 'INCOME', bucket: 'NONE', color: '#4a3aa7', icon: 'trending-up' },
  { name: 'Refunds & Reversals', kind: 'INCOME', bucket: 'NONE', color: '#86b6ef', icon: 'rotate-ccw' },
  { name: 'Gifts Received', kind: 'INCOME', bucket: 'NONE', color: '#e87ba4', icon: 'gift' },
  // Counted as income by choice; insights still call out how much of a month's income was borrowed.
  { name: 'Loan Received', kind: 'INCOME', bucket: 'NONE', color: '#9c3b3a', icon: 'hand-coins' },
  { name: 'Other Income', kind: 'INCOME', bucket: 'NONE', color: '#8a8984', icon: 'plus-circle' },
  // Needs
  { name: 'Rent & Housing', kind: 'EXPENSE', bucket: 'NEEDS', color: '#2a78d6', icon: 'home' },
  { name: 'Food & Groceries', kind: 'EXPENSE', bucket: 'NEEDS', color: '#1baf7a', icon: 'shopping-basket' },
  { name: 'Utilities', kind: 'EXPENSE', bucket: 'NEEDS', color: '#eda100', icon: 'zap' },
  { name: 'Transport', kind: 'EXPENSE', bucket: 'NEEDS', color: '#eb6834', icon: 'car' },
  { name: 'Fuel', kind: 'EXPENSE', bucket: 'NEEDS', color: '#c98500', icon: 'fuel' },
  { name: 'Airtime & Data', kind: 'EXPENSE', bucket: 'NEEDS', color: '#5598e7', icon: 'smartphone' },
  { name: 'Health', kind: 'EXPENSE', bucket: 'NEEDS', color: '#e34948', icon: 'heart-pulse' },
  { name: 'Education', kind: 'EXPENSE', bucket: 'NEEDS', color: '#4a3aa7', icon: 'graduation-cap' },
  { name: 'Insurance', kind: 'EXPENSE', bucket: 'NEEDS', color: '#256abf', icon: 'shield' },
  { name: 'Loan Repayment', kind: 'EXPENSE', bucket: 'NEEDS', color: '#9c3b3a', icon: 'landmark' },
  { name: 'Family Support', kind: 'EXPENSE', bucket: 'NEEDS', color: '#d55181', icon: 'users' },
  // POS-agent and ATM withdrawals. Cash leaves the tracked accounts here; what it buys is invisible unless you keep a Cash account.
  { name: 'Cash Withdrawal', kind: 'EXPENSE', bucket: 'WANTS', color: '#c98500', icon: 'banknote' },
  { name: 'Bank Charges', kind: 'EXPENSE', bucket: 'NEEDS', color: '#8a8984', icon: 'receipt' },
  { name: 'Taxes & Levies', kind: 'EXPENSE', bucket: 'NEEDS', color: '#52514e', icon: 'scale' },
  // Wants
  { name: 'Eating Out', kind: 'EXPENSE', bucket: 'WANTS', color: '#eb6834', icon: 'utensils' },
  { name: 'Subscriptions', kind: 'EXPENSE', bucket: 'WANTS', color: '#9085e9', icon: 'repeat' },
  { name: 'Shopping', kind: 'EXPENSE', bucket: 'WANTS', color: '#e87ba4', icon: 'shopping-bag' },
  { name: 'Entertainment', kind: 'EXPENSE', bucket: 'WANTS', color: '#d95926', icon: 'film' },
  { name: 'Travel', kind: 'EXPENSE', bucket: 'WANTS', color: '#199e70', icon: 'plane' },
  { name: 'Personal Care', kind: 'EXPENSE', bucket: 'WANTS', color: '#e66767', icon: 'sparkles' },
  { name: 'Gifts & Donations', kind: 'EXPENSE', bucket: 'WANTS', color: '#d55181', icon: 'hand-heart' },
  { name: 'Betting & Gaming', kind: 'EXPENSE', bucket: 'WANTS', color: '#9c3b3a', icon: 'dice-5' },
  { name: 'Miscellaneous', kind: 'EXPENSE', bucket: 'WANTS', color: '#8a8984', icon: 'more-horizontal' },
  // Savings & transfers
  { name: 'Savings & Investments', kind: 'SAVINGS', bucket: 'SAVINGS', color: '#008300', icon: 'piggy-bank' },
  { name: 'Own Account Transfer', kind: 'TRANSFER', bucket: 'NONE', color: '#8a8984', icon: 'arrow-left-right' },
  // Money you lend and get back: neither income nor spending. Repayments of your own loans stay under "Loan Repayment" (spending).
  { name: 'Money Lent Out', kind: 'LOAN', bucket: 'NONE', color: '#eda100', icon: 'handshake' },
  { name: 'Loan Repaid to Me', kind: 'LOAN', bucket: 'NONE', color: '#1baf7a', icon: 'undo-2' },
];

export interface DefaultRule {
  category: string;
  pattern: string;
  direction?: 'INFLOW' | 'OUTFLOW';
  priority: number;
}

/** Regex rules tuned for Nigerian bank & fintech narrations. Users can edit/delete them. */
export const DEFAULT_RULES: DefaultRule[] = [
  { category: 'Taxes & Levies', pattern: '\\b(stamp duty|emtl|electronic money transfer levy|withholding tax|wht)\\b', direction: 'OUTFLOW', priority: 10 },
  { category: 'Bank Charges', pattern: '\\b(sms alert|sms charges?|alert charges?|vat on|maintenance fee|card maint|acct maint|account maintenance|commission on|nip charges?|transfer fee|transfer charges?|atm withdrawal fee|withdrawal fee|withdrawal charges?|wdl fee|cot)\\b', direction: 'OUTFLOW', priority: 20 },
  // Runs after Bank Charges (20) so "ATM WITHDRAWAL FEE" stays a charge.
  { category: 'Cash Withdrawal', pattern: '(\\bpos\\s*/\\s*wdl|\\bpos\\s+(cash\\s+)?withdrawal|\\bpos\\s+cash\\b|\\batm\\s*/\\s*wdl|\\batm\\s+(cash\\s+)?withdrawal|\\bcash\\s+withdrawal|\\bcardless\\s+withdrawal|\\bwdl\\b)', direction: 'OUTFLOW', priority: 22 },
  { category: 'Refunds & Reversals', pattern: '\\b(reversal|refund|rvsl|chargeback)\\b', direction: 'INFLOW', priority: 25 },
  { category: 'Loan Received', pattern: '\\b(loan disburs\\w*|loan credit|loan proceeds|carbon|fairmoney|palmcredit|branch international|renmoney|quickcheck|lendigo|aella|kiakia|specta)\\b', direction: 'INFLOW', priority: 28 },
  { category: 'Salary', pattern: '\\b(salary|payroll|sal for|wages)\\b', direction: 'INFLOW', priority: 30 },
  { category: 'Investment Returns', pattern: '\\b(interest|dividend|coupon)\\b', direction: 'INFLOW', priority: 35 },
  { category: 'Savings & Investments', pattern: '\\b(piggyvest|cowrywise|risevest|bamboo|trove|chaka|stanbic ibtc asset|arm investment|meristem|treasury bill|t-bill|fixed deposit)\\b', direction: 'OUTFLOW', priority: 40 },
  { category: 'Betting & Gaming', pattern: '\\b(bet9ja|sportybet|betking|1xbet|nairabet|merrybet|bangbet|msport)\\b', direction: 'OUTFLOW', priority: 45 },
  { category: 'Airtime & Data', pattern: '\\b(airtime|data bundle|data purchase|mtn|glo|airtel|9mobile|vtu|recharge)\\b', direction: 'OUTFLOW', priority: 50 },
  { category: 'Subscriptions', pattern: '\\b(netflix|spotify|apple\\.com|itunes|youtube|google \\*|dstv|gotv|showmax|startimes|prime video|chatgpt|openai|anthropic|claude|icloud|canva|notion|github)\\b', direction: 'OUTFLOW', priority: 55 },
  { category: 'Utilities', pattern: '\\b(ikedc|ekedc|aedc|phed|ibedc|eedc|kedco|phcn|prepaid meter|electricity|water board|lawma|waste)\\b', direction: 'OUTFLOW', priority: 60 },
  { category: 'Transport', pattern: '\\b(uber|bolt|indrive|rida|lagride|taxify|brt|cowry card|toll|lcc)\\b', direction: 'OUTFLOW', priority: 65 },
  { category: 'Fuel', pattern: '\\b(fuel|filling station|petrol|nnpc|total ?energies|mobil|conoil|ardova|oando|mrs oil|ap filling)\\b', direction: 'OUTFLOW', priority: 70 },
  { category: 'Eating Out', pattern: '\\b(chowdeck|glovo|jumia food|heyfood|kfc|chicken republic|dominos|domino\'s|mr biggs|tantalizers|cold stone|burger|pizza|restaurant|eatery|cafe|lounge|suya)\\b', direction: 'OUTFLOW', priority: 75 },
  { category: 'Food & Groceries', pattern: '\\b(shoprite|spar|ebeano|market square|justrite|foodco|prince ebeano|hubmart|grocer|supermarket|market)\\b', direction: 'OUTFLOW', priority: 80 },
  { category: 'Shopping', pattern: '\\b(jumia|konga|amazon|aliexpress|temu|shein|zara|h&m|slot|pointek|mall)\\b', direction: 'OUTFLOW', priority: 85 },
  { category: 'Health', pattern: '\\b(pharmacy|hospital|clinic|medplus|healthplus|lab|diagnostic|hmo|reliance health|hygeia|axa mansard health)\\b', direction: 'OUTFLOW', priority: 90 },
  { category: 'Education', pattern: '\\b(school fees?|tuition|udemy|coursera|university|academy|waec|jamb)\\b', direction: 'OUTFLOW', priority: 95 },
  { category: 'Rent & Housing', pattern: '\\b(rent|landlord|service charge|estate dues|caretaker)\\b', direction: 'OUTFLOW', priority: 100 },
  { category: 'Loan Repayment', pattern: '\\b(loan repayment|loan repay|carbon|fairmoney|palmcredit|branch international|renmoney|quickcheck)\\b', direction: 'OUTFLOW', priority: 105 },
  { category: 'Travel', pattern: '\\b(air peace|arik|ibom air|united nigeria|dana air|overland|booking\\.com|airbnb|hotel|wakanow|travelstart)\\b', direction: 'OUTFLOW', priority: 110 },
];
