import { money } from './format';

export interface ParsedNotification {
  rawText: string;
  bankName: string;
  amount: number;
  amountFormatted: string;
  direction: 'INFLOW' | 'OUTFLOW';
  counterparty: string;
  suggestedCategory: string;
  balanceAfter?: number;
}

export function parseBankAlertNotification(text: string, bankHint?: string): ParsedNotification {
  const isDebit = /debit|debited|spent|paid|transfer out|withdrawal|sent/i.test(text);
  const direction: 'INFLOW' | 'OUTFLOW' = isDebit ? 'OUTFLOW' : 'INFLOW';

  // Extract amount
  const amountMatch = text.match(/(?:NGN|₦|\$)\s*([\d,]+\.?\d*)/i);
  const rawAmount = amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : 1000;

  // Extract merchant / counterparty
  let counterparty = 'Bank Transaction';
  if (/chowdeck/i.test(text)) counterparty = 'Chowdeck';
  else if (/bolt/i.test(text)) counterparty = 'Bolt Ride Lagos';
  else if (/alx/i.test(text)) counterparty = 'ALX Technology';
  else if (/filmhouse/i.test(text)) counterparty = 'Filmhouse Cinema';
  else if (/netflix/i.test(text)) counterparty = 'Netflix';
  else if (/uber/i.test(text)) counterparty = 'Uber';
  else if (/spotify/i.test(text)) counterparty = 'Spotify';
  else {
    const byMatch = text.match(/(?:by|at|to|from|desc:)\s+([^\s./]+(?:\s+[^\s./]+)?)/i);
    if (byMatch && byMatch[1]) {
      counterparty = byMatch[1].trim();
    }
  }

  // Suggest category based on counterparty
  let category = 'General Spend';
  if (/chowdeck|restaurant|food|canteen/i.test(counterparty + text)) category = 'Food & Dining';
  else if (/bolt|uber|ride|transport|fuel|filling station/i.test(counterparty + text)) category = 'Transportation';
  else if (/alx|salary|tech|income|payroll/i.test(counterparty + text)) category = 'Salary & Wages';
  else if (/filmhouse|cinema|movie|netflix|spotify/i.test(counterparty + text)) category = 'Entertainment & Leisure';

  // Extract balance
  const balMatch = text.match(/(?:bal|balance):\s*(?:NGN|₦|\$)\s*([\d,]+\.?\d*)/i);
  const balanceAfter = balMatch ? parseFloat(balMatch[1].replace(/,/g, '')) : undefined;

  return {
    rawText: text,
    bankName: bankHint || 'Bank Alert',
    amount: rawAmount,
    amountFormatted: money(rawAmount, 'NGN', { decimals: true }),
    direction,
    counterparty,
    suggestedCategory: category,
    balanceAfter,
  };
}
