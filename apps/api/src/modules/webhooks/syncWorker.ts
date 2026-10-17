import crypto from 'node:crypto';
import { Account, Rule, Transaction, User } from '../../models/index.js';
import { DEFAULT_BANK_SENDERS, fetchBankAlertEmailsFromGmail, refreshGoogleAccessToken } from './gmailClient.js';

interface BankAlertParseResult {
  direction: 'INFLOW' | 'OUTFLOW';
  amountMinor: number;
  counterparty: string;
  accountLast4?: string;
  balanceAfterMinor?: number;
  bankName: string;
}

function parseBankAlertWorker(text: string, senderEmail = ''): BankAlertParseResult | null {
  const cleanText = text.replace(/\r\n/g, '\n');

  const isPromoOrMarketing = /(?:voucher|reward|discount|cashback|bonus|promo|newsletter|terms\s*&\s*conditions|special\s*offer|congratulations|survey|digest|daily\s*report|weekly\s*summary|win\s|claim\s*your|how\s*does\s*it\s*work|valued\s*customer|expiry\s*dates?)/i.test(cleanText);
  const hasExplicitTxnKeyword = /(?:transaction\s*alert|debit\s*alert|credit\s*alert|transfer\s*successful|payment\s*successful|debited\s*for|credited\s*with|spent\s*at|received\s*from|paid\s*to\s+[A-Za-z]+|transfer\s*result)/i.test(cleanText);

  if (isPromoOrMarketing && !hasExplicitTxnKeyword) {
    return null;
  }

  let bankName = 'Bank Alert';
  const senderAndBody = `${cleanText}\n${senderEmail}`.toLowerCase();
  if (/gtb|guaranty/i.test(senderAndBody)) bankName = 'GTBank';
  else if (/kuda/i.test(senderAndBody)) bankName = 'Kuda Bank';
  else if (/opay/i.test(senderAndBody)) bankName = 'OPay';
  else if (/zenith/i.test(senderAndBody)) bankName = 'Zenith Bank';
  else if (/access/i.test(senderAndBody)) bankName = 'Access Bank';
  else if (/firstbank|fbn/i.test(senderAndBody)) bankName = 'FirstBank';
  else if (/moniepoint/i.test(senderAndBody)) bankName = 'Moniepoint';
  else if (/palmpay/i.test(senderAndBody)) bankName = 'PalmPay';
  else if (/stanbic/i.test(senderAndBody)) bankName = 'Stanbic IBTC';
  else if (/fcmb/i.test(senderAndBody)) bankName = 'FCMB';
  else if (/wema|alat/i.test(senderAndBody)) bankName = 'Wema Bank';

  const isCredit = /credit|credited|received|deposit|transfer in|inflow|paid to you/i.test(cleanText);
  const isDebit = /debit|debited|spent|paid|transfer out|withdrawal|sent|purchase/i.test(cleanText);

  let direction: 'INFLOW' | 'OUTFLOW' = 'OUTFLOW';
  if (isCredit && !isDebit) direction = 'INFLOW';
  else if (isDebit && !isCredit) direction = 'OUTFLOW';
  else if (isCredit && isDebit) {
    const creditPos = cleanText.search(/credit|credited|received/i);
    const debitPos = cleanText.search(/debit|debited|spent/i);
    direction = creditPos !== -1 && creditPos < debitPos ? 'INFLOW' : 'OUTFLOW';
  }

  let rawAmount = 0;
  const txnAmountMatch = cleanText.match(/(?:txn|transaction|amount|amt|debited|credited|value|spent)\s*(?:of|is|:)?\s*(?:NGN|₦|\$|EUR|GBP)?\s*([\d,]+\.\d{2}|[\d,]+)/i);
  if (txnAmountMatch && txnAmountMatch[1]) {
    rawAmount = parseFloat(txnAmountMatch[1].replace(/,/g, ''));
  } else {
    const generalAmountMatch = cleanText.match(/(?:NGN|₦|\$|EUR|GBP)\s*([\d,]+\.?\d*)/i);
    if (generalAmountMatch && generalAmountMatch[1]) {
      rawAmount = parseFloat(generalAmountMatch[1].replace(/,/g, ''));
    }
  }

  if (isNaN(rawAmount) || rawAmount <= 0) return null;
  const amountMinor = Math.round(rawAmount * 100);

  let counterparty = '';
  if (/chowdeck/i.test(cleanText)) counterparty = 'Chowdeck';
  else if (/bolt/i.test(cleanText)) counterparty = 'Bolt';
  else if (/uber/i.test(cleanText)) counterparty = 'Uber';
  else if (/filmhouse/i.test(cleanText)) counterparty = 'Filmhouse Cinema';
  else if (/netflix/i.test(cleanText)) counterparty = 'Netflix';
  else if (/spotify/i.test(cleanText)) counterparty = 'Spotify';
  else if (/flutterwave|flw/i.test(cleanText)) counterparty = 'Flutterwave';
  else if (/paystack/i.test(cleanText)) counterparty = 'Paystack';
  else if (/interswitch/i.test(cleanText)) counterparty = 'Interswitch';
  else if (/alx/i.test(cleanText)) counterparty = 'ALX Technology';

  if (!counterparty) {
    const partyMatch = cleanText.match(/(?:at|to|from|by|desc|description|merchant|narration|remarks|beneficiary|sender):\s*([^\n\r,;/]+)/i)
      || cleanText.match(/(?:paid to|transfer to|received from|sent to|spent at)\s+([^\n\r,;/]+)/i)
      || cleanText.match(/(?:POS|WEB|TRF|TRANSFER)\s*[/|-]\s*([^\n\r,;/]+)/i);

    if (partyMatch && partyMatch[1]) {
      counterparty = partyMatch[1]
        .replace(/^(POS|WEB|TRF|ATM|TRANSFER|DEBIT|CREDIT|\/)+/gi, '')
        .replace(/[\d\-*]{4,}$/g, '')
        .trim();
    }
  }

  if (!counterparty || counterparty.length < 2) counterparty = `${bankName} Alert`;

  const accMatch = cleanText.match(/(?:acct?|account|a\/c|card|wallet)\s*(?:no\.?|number|ending)?\s*[\*\d]*(\d{4})/i);
  const accountLast4 = accMatch ? accMatch[1] : undefined;

  const balMatch = cleanText.match(/(?:bal|balance|avail(?:able)?\s*bal(?:ance)?):\s*(?:NGN|₦|\$)?\s*([\d,]+\.?\d*)/i);
  const balanceAfterMinor = balMatch ? Math.round(parseFloat(balMatch[1].replace(/,/g, '')) * 100) : undefined;

  return { direction, amountMinor, counterparty, accountLast4, balanceAfterMinor, bankName };
}

/**
 * Single user incremental scan runner using lastGoogleSyncAt timestamp delimiter.
 */
export async function runSingleUserGoogleSync(userId: string): Promise<{
  success: boolean;
  count: number;
  duplicates: number;
  lastGoogleSyncAt: Date;
}> {
  const user = await User.findById(userId);
  if (!user || (!user.googleAccessToken && !user.googleRefreshToken)) {
    return { success: false, count: 0, duplicates: 0, lastGoogleSyncAt: user?.lastGoogleSyncAt || new Date() };
  }

  let accessToken = user.googleAccessToken;

  // Auto Refresh token if expired
  if (!accessToken || (user.googleTokenExpiresAt && user.googleTokenExpiresAt.getTime() - Date.now() < 60000)) {
    if (user.googleRefreshToken) {
      try {
        const refreshed = await refreshGoogleAccessToken(user.googleRefreshToken);
        accessToken = refreshed.access_token;
        const expiresAt = new Date(Date.now() + refreshed.expires_in * 1000);
        await User.findByIdAndUpdate(userId, { googleAccessToken: accessToken, googleTokenExpiresAt: expiresAt });
      } catch (err) {
        console.error(`[Background Sync] Refresh token failed for user ${userId}:`, err);
        return { success: false, count: 0, duplicates: 0, lastGoogleSyncAt: user.lastGoogleSyncAt || new Date() };
      }
    }
  }

  if (!accessToken) {
    return { success: false, count: 0, duplicates: 0, lastGoogleSyncAt: user.lastGoogleSyncAt || new Date() };
  }

  const senders = user.googleEmailFilters && user.googleEmailFilters.length > 0 ? user.googleEmailFilters : DEFAULT_BANK_SENDERS;
  const lastDelimiter = user.lastGoogleSyncAt || undefined;
  const currentScanStartTime = new Date();

  try {
    const fetchedMessages = await fetchBankAlertEmailsFromGmail(accessToken, 50, senders, undefined, lastDelimiter);
    let newCount = 0;
    let duplicates = 0;

    for (const msg of fetchedMessages) {
      const parsed = parseBankAlertWorker(`${msg.subject}\n${msg.bodyText}`, msg.from);
      if (parsed) {
        let account = await Account.findOne({
          userId,
          archived: false,
          ...(parsed.accountLast4 ? { accountNumberLast4: parsed.accountLast4 } : {}),
        });
        if (!account) {
          account = await Account.findOne({ userId, archived: false, institution: new RegExp(parsed.bankName, 'i') });
        }
        if (!account) {
          account = await Account.create({
            userId,
            name: `${parsed.bankName} Main`,
            institution: parsed.bankName,
            accountNumberLast4: parsed.accountLast4 || '4829',
            currency: 'NGN',
            openingBalanceMinor: 0,
          });
        }

        const dedupeHash = crypto
          .createHash('sha256')
          .update(`${account._id}-${parsed.amountMinor}-${parsed.counterparty}-${msg.id}`)
          .digest('hex');

        const existing = await Transaction.findOne({ accountId: account._id, dedupeHash });
        if (existing) {
          duplicates++;
        } else {
          await Transaction.create({
            userId,
            accountId: account._id,
            direction: parsed.direction,
            amountMinor: parsed.amountMinor,
            date: new Date(),
            narration: msg.subject || `${parsed.bankName} Alert`,
            counterparty: parsed.counterparty,
            balanceAfterMinor: parsed.balanceAfterMinor,
            dedupeHash,
            autoCategorized: true,
          });
          newCount++;
        }
      }
    }

    // Update timestamp delimiter to currentScanStartTime
    await User.findByIdAndUpdate(userId, { lastGoogleSyncAt: currentScanStartTime });

    console.log(`[Background Sync] User ${user.email}: Synced ${newCount} new txns (${duplicates} dups) since ${lastDelimiter?.toISOString() || 'beginning'}`);

    return {
      success: true,
      count: newCount,
      duplicates,
      lastGoogleSyncAt: currentScanStartTime,
    };
  } catch (err) {
    console.error(`[Background Sync Error] User ${userId}:`, err);
    return { success: false, count: 0, duplicates: 0, lastGoogleSyncAt: user.lastGoogleSyncAt || new Date() };
  }
}

/**
 * Background Sync Daemon: Iterates across all connected Google accounts in database every 15 minutes.
 */
export async function runAllBackgroundGoogleSyncs(): Promise<void> {
  const connectedUsers = await User.find({
    $or: [
      { googleAccessToken: { $ne: null } },
      { googleRefreshToken: { $ne: null } },
    ],
  });

  if (connectedUsers.length === 0) return;

  console.log(`[Background Sync Daemon] Starting incremental scan across ${connectedUsers.length} connected user(s)...`);
  for (const u of connectedUsers) {
    try {
      await runSingleUserGoogleSync(String(u._id));
    } catch (e) {
      console.error(`[Background Sync Daemon Error] Failed sync for user ${u.email}:`, e);
    }
  }
}

let syncIntervalHandle: NodeJS.Timeout | null = null;

export function startBackgroundSyncWorker(intervalMs = 15 * 60 * 1000): void {
  if (syncIntervalHandle) return;

  // Run initial scan 10 seconds after server boot
  setTimeout(() => {
    void runAllBackgroundGoogleSyncs();
  }, 10000);

  // Recurring background interval
  syncIntervalHandle = setInterval(() => {
    void runAllBackgroundGoogleSyncs();
  }, intervalMs);

  console.log(`[Background Sync Worker Started] Polling connected Gmail accounts every ${Math.round(intervalMs / 60000)} minutes.`);
}
