import type { Direction, MatchType } from '../../models/index.js';

export interface RuleLike {
  id: string;
  categoryId: string;
  pattern: string;
  matchType: MatchType;
  direction: Direction | null;
  priority: number;
}

export interface CompiledRule extends RuleLike {
  test: (narration: string) => boolean;
}

export const MAX_PATTERN_LENGTH = 300;

export function validatePattern(pattern: string, matchType: MatchType): string | null {
  if (!pattern.trim()) return 'Pattern cannot be empty';
  if (pattern.length > MAX_PATTERN_LENGTH) return `Pattern must be at most ${MAX_PATTERN_LENGTH} characters`;
  if (matchType === 'REGEX') {
    try {
      new RegExp(pattern, 'i');
    } catch (e) {
      return `Invalid regular expression: ${(e as Error).message}`;
    }
  }
  return null;
}

export function compileRules(rules: RuleLike[]): CompiledRule[] {
  return [...rules]
    .sort((a, b) => a.priority - b.priority)
    .flatMap((rule) => {
      if (rule.matchType === 'REGEX') {
        try {
          const re = new RegExp(rule.pattern, 'i');
          return [{ ...rule, test: (n: string) => re.test(n) }];
        } catch {
          return []; // A broken rule should never break an import.
        }
      }
      const needle = rule.pattern.toLowerCase();
      return [{ ...rule, test: (n: string) => n.toLowerCase().includes(needle) }];
    });
}

/** First matching rule by priority wins. Narration is capped to bound regex cost. */
export function categorize(rules: CompiledRule[], narration: string, direction: Direction): string | null {
  const text = narration.slice(0, 500);
  for (const rule of rules) {
    if (rule.direction && rule.direction !== direction) continue;
    if (rule.test(text)) return rule.categoryId;
  }
  return null;
}

const NOISE = new Set([
  'NIP', 'TRF', 'TRANSFER', 'TRANS', 'FROM', 'TO', 'POS', 'WEB', 'PURCHASE', 'PMT', 'PAYMENT', 'MOB', 'UTO', 'FIP', 'USSD',
  'ONLINE', 'VIA', 'REF', 'NG', 'LANG', 'LA', 'NGA', 'NGN', 'WDL', 'ATM', 'CARD', 'DEBIT', 'CREDIT', 'FT', 'IFO', 'BO', 'FBN',
  'GTB', 'GTBANK', 'UBA', 'ZENITH', 'ACCESS', 'KUDA', 'OPAY', 'PALMPAY', 'MONIEPOINT', 'WEMA', 'FCMB', 'STERLING', 'FIDELITY',
  'ECOBANK', 'STANBIC', 'UNION', 'POLARIS', 'PROVIDUS', 'KEYSTONE', 'BANK', 'MFB', 'LTD', 'LIMITED', 'NIGERIA', 'PLC', 'INWARD',
  'OUTWARD', 'INSTANT', 'CR', 'DR', 'AND', 'THE', 'FOR', 'OF', 'NEFT', 'RTGS', 'CIP', 'CIB', 'APP', 'TXN', 'TRX', 'IB', 'MB',
  'AUTO', 'SUBSCR', 'SUBSCRIPTION', 'ORDER', 'TRIP', 'RIDE', 'HELP', 'PMTS', 'MKTPLACE', 'EU', 'US', 'GB', 'UK', 'INC', 'LLC', 'TECHNOLOGIES',
  // Locations that trail merchant names in card narrations
  'LAGOS', 'LEKKI', 'IKEJA', 'VI', 'IKOYI', 'YABA', 'SURULERE', 'AJAH', 'ABUJA', 'WUSE', 'GARKI', 'PH', 'IBADAN', 'CHEVRON',
  'ADMIRALTY', 'LOS', 'GATOS', 'SAN', 'FRANCISCO', 'STOCKHOLM', 'LONDON', 'DUBLIN', 'SINGAPORE', 'AMSTERDAM', 'NIGERIA',
]);

/**
 * Extracts a stable merchant / counterparty label from a raw bank narration, e.g.
 *   "NIP/TRF FROM JOHN DOE/GTB/0987654321" → "John Doe"
 *   "POS WEB PURCHASE SHOPRITE LEKKI LANG NG" → "Shoprite Lekki"
 *   "UBER *TRIP HELP.UBER.COM" → "Uber"
 */
export function extractCounterparty(narration: string): string | null {
  let s = narration.toUpperCase();
  if (s.includes('*')) s = s.split('*')[0]!;
  s = s
    .replace(/\b[A-Z0-9-]+\.(COM|NET|IO|CO|NG|ORG)(\.[A-Z]{2})?\b/g, (m) => m.split('.')[0]!)
    .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g, ' ')
    .replace(/[A-Z]*\d[A-Z0-9]{4,}/g, ' ') // references / account numbers / session ids
    .replace(/\b\d+\b/g, ' ');

  const segments = s.split(/[/|:\;,-]+/);
  for (const seg of segments) {
    const words = seg
      .replace(/[^A-Z&' ]/g, ' ')
      .split(/\s+/)
      .filter((w, i, all) => w.length > 1 && !NOISE.has(w) && all.indexOf(w) === i);
    if (words.length === 0) continue;
    return words
      .slice(0, 2)
      .map((w) => w[0] + w.slice(1).toLowerCase())
      .join(' ');
  }
  return null;
}
