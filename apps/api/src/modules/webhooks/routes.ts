import type { FastifyPluginAsync } from 'fastify';
import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import {
  Account,
  Category,
  InvestmentProfile,
  InvestmentProposal,
  Rule,
  Transaction,
  User,
  WebhookEventLog,
} from '../../models/index.js';
import { CowrywiseEmbedService, verifyCowrywiseWebhook } from '../investments/cowrywise.service.js';
import { executeProposalNow } from '../investments/execution.service.js';
import {
  DEFAULT_BANK_SENDERS,
  exchangeCodeForTokens,
  fetchBankAlertEmailsFromGmail,
  getGoogleAuthUrl,
  getGoogleUserInfo,
  refreshGoogleAccessToken,
} from './gmailClient.js';

interface BankAlertParseResult {
  direction: 'INFLOW' | 'OUTFLOW';
  amountMinor: number;
  counterparty: string;
  accountLast4?: string;
  balanceAfterMinor?: number;
  bankName: string;
}

/**
 * Robust regex parser for major Nigerian & global banks:
 * GTBank, Zenith, Access, FirstBank, UBA, Kuda, OPay, PalmPay, Moniepoint, Stanbic, FCMB, Wema/ALAT, etc.
 */
function parseBankAlert(text: string, senderEmail = ''): BankAlertParseResult | null {
  const cleanText = text.replace(/\r\n/g, '\n');

  // Step 0: Marketing & Promotional Email Guard
  // Rejects marketing emails, discount vouchers, and newsletters unless explicit transaction alert header exists
  const isPromoOrMarketing = /(?:voucher|reward|discount|cashback|bonus|promo|newsletter|terms\s*&\s*conditions|special\s*offer|congratulations|survey|digest|daily\s*report|weekly\s*summary|win\s|claim\s*your|how\s*does\s*it\s*work|valued\s*customer|expiry\s*dates?)/i.test(cleanText);

  const hasExplicitTxnKeyword = /(?:transaction\s*alert|debit\s*alert|credit\s*alert|transfer\s*successful|payment\s*successful|debited\s*for|credited\s*with|spent\s*at|received\s*from|paid\s*to\s+[A-Za-z]+|transfer\s*result)/i.test(cleanText);

  if (isPromoOrMarketing && !hasExplicitTxnKeyword) {
    return null;
  }

  // Detect bank name first for specialized parsing rules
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

  // Step 1: Direction Detection (INFLOW vs OUTFLOW)
  const isCredit = /credit|credited|received|deposit|transfer in|inflow|paid to you/i.test(cleanText);
  const isDebit = /debit|debited|spent|paid|transfer out|withdrawal|sent|purchase/i.test(cleanText);

  let direction: 'INFLOW' | 'OUTFLOW' = 'OUTFLOW';
  if (isCredit && !isDebit) {
    direction = 'INFLOW';
  } else if (isDebit && !isCredit) {
    direction = 'OUTFLOW';
  } else if (isCredit && isDebit) {
    const creditPos = cleanText.search(/credit|credited|received/i);
    const debitPos = cleanText.search(/debit|debited|spent/i);
    direction = creditPos !== -1 && creditPos < debitPos ? 'INFLOW' : 'OUTFLOW';
  }

  // Step 2: Extract Amount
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

  // Step 3: Extract Merchant / Counterparty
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

  if (!counterparty || counterparty.length < 2) {
    counterparty = `${bankName} Alert`;
  }

  // Step 4: Account Last 4
  const accMatch = cleanText.match(/(?:acct?|account|a\/c|card|wallet)\s*(?:no\.?|number|ending)?\s*[\*\d]*(\d{4})/i);
  const accountLast4 = accMatch ? accMatch[1] : undefined;

  // Step 5: Running Balance
  const balMatch = cleanText.match(/(?:bal|balance|avail(?:able)?\s*bal(?:ance)?):\s*(?:NGN|₦|\$)?\s*([\d,]+\.?\d*)/i);
  const balanceAfterMinor = balMatch ? Math.round(parseFloat(balMatch[1].replace(/,/g, '')) * 100) : undefined;

  return {
    direction,
    amountMinor,
    counterparty,
    accountLast4,
    balanceAfterMinor,
    bankName,
  };
}

export const publicWebhookRoutes: FastifyPluginAsync = async (app) => {
  // A. Google OAuth Redirect Callback Handler (PUBLIC - called by Google browser redirect)
  app.get('/google/callback', async (req, reply) => {
    const query = req.query as { code?: string; state?: string; error?: string; redirect_uri?: string };
    if (query.error || !query.code) {
      return reply.type('text/html').send(`
        <!DOCTYPE html>
        <html>
          <body style="font-family: sans-serif; text-align: center; padding: 40px; background: #0b0f17; color: #ef4444;">
            <h2>Google OAuth Authorization Failed</h2>
            <p>${query.error || 'No authorization code received'}</p>
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'GOOGLE_AUTH_ERROR', error: '${query.error || 'No code'}' }, '*');
                setTimeout(() => window.close(), 2000);
              }
            </script>
          </body>
        </html>
      `);
    }

    try {
      const tokenRes = await exchangeCodeForTokens(query.code, query.redirect_uri);
      const userInfo = await getGoogleUserInfo(tokenRes.access_token);
      let targetUser = null;
      if (query.state && query.state !== 'guest' && query.state.length === 24) {
        targetUser = await User.findById(query.state);
      }
      if (!targetUser && userInfo.email) {
        targetUser = await User.findOne({ email: userInfo.email.toLowerCase() });
      }
      if (!targetUser) {
        targetUser = await User.findOne().sort({ createdAt: 1 });
      }

      if (targetUser) {
        const expiresAt = new Date(Date.now() + tokenRes.expires_in * 1000);
        await User.findByIdAndUpdate(targetUser._id, {
          googleAccessToken: tokenRes.access_token,
          ...(tokenRes.refresh_token ? { googleRefreshToken: tokenRes.refresh_token } : {}),
          googleTokenExpiresAt: expiresAt,
          googleConnectedEmail: userInfo.email,
          googleScope: tokenRes.scope,
        });
      }

      return reply.type('text/html').send(`
        <!DOCTYPE html>
        <html>
          <head><title>Google Connected - Ledja</title></head>
          <body style="font-family: system-ui, -apple-system, sans-serif; text-align: center; padding: 50px 20px; background: #090d16; color: #f8fafc;">
            <div style="max-width: 420px; margin: 0 auto; background: #131b2e; border: 1px solid #1e293b; border-radius: 20px; padding: 32px;">
              <div style="width: 56px; height: 56px; background: rgba(74,222,128,0.15); border-radius: 16px; margin: 0 auto 16px; display: flex; align-items: center; justify-content: center; font-size: 28px;">
                ⚡
              </div>
              <h2 style="margin: 0 0 8px; font-size: 20px; font-weight: 700; color: #4ade80;">Google OAuth Connected!</h2>
              <p style="margin: 0 0 20px; font-size: 13px; color: #94a3b8;">Connected Email: <strong style="color: #f8fafc;">${userInfo.email}</strong></p>
              <button onclick="closeWin()" style="background: #2563eb; color: #fff; border: none; padding: 10px 20px; border-radius: 12px; font-weight: 600; cursor: pointer; font-size: 13px;">
                Close Window & Return to Ledja
              </button>
            </div>
            <script>
              function closeWin() {
                try {
                  if (window.opener) {
                    window.opener.postMessage({ type: 'GOOGLE_AUTH_SUCCESS', email: '${userInfo.email}' }, '*');
                  }
                } catch(e) {}
                window.close();
                self.close();
                window.open('', '_self', '').close();
              }
              closeWin();
              setTimeout(closeWin, 400);
              setTimeout(closeWin, 1000);
            </script>
          </body>
        </html>
      `);
    } catch (err: any) {
      return reply.type('text/html').send(`
        <!DOCTYPE html>
        <html>
          <body style="font-family: sans-serif; text-align: center; padding: 40px; background: #0b0f17; color: #f87171;">
            <h2>Google Connection Failed</h2>
            <p>${err.message}</p>
          </body>
        </html>
      `);
    }
  });

  // B. Email Alert Webhook (Postmark / SES / Inbound)
  app.post('/email-alert', async (req, reply) => {
    const payload = req.body as { From?: string; To?: string; Subject?: string; TextBody?: string; HtmlBody?: string };
    const rawText = `${payload.Subject || ''}\n${payload.TextBody || payload.HtmlBody || ''}`;
    const sender = payload.From || '';

    let user = null;
    if (payload.To && payload.To.includes('@sync.ledja.app')) {
      const aliasPrefix = payload.To.split('@')[0];
      user = await User.findOne({ email: new RegExp(`^${aliasPrefix}`, 'i') });
    }
    if (!user) {
      return reply.code(404).send({ error: 'USER_NOT_FOUND', message: 'Target user for sync alias not found' });
    }

    const parsed = parseBankAlert(rawText, sender);
    if (!parsed) {
      return reply.code(422).send({ error: 'UNPARSABLE_EMAIL', message: 'Could not parse transaction details from email' });
    }

    let account = await Account.findOne({ userId: user._id, archived: false, ...(parsed.accountLast4 ? { accountNumberLast4: parsed.accountLast4 } : {}) });
    if (!account) {
      account = await Account.findOne({ userId: user._id, archived: false });
    }
    if (!account) {
      account = await Account.create({
        userId: user._id,
        name: `${parsed.bankName} Account`,
        institution: parsed.bankName,
        accountNumberLast4: parsed.accountLast4 || '4829',
        currency: 'NGN',
      });
    }

    const dedupeHash = crypto.createHash('sha256').update(`${account._id}-${parsed.amountMinor}-${parsed.counterparty}-${new Date().toISOString().slice(0, 10)}`).digest('hex');

    const transaction = await Transaction.findOneAndUpdate(
      { accountId: account._id, dedupeHash },
      {
        $setOnInsert: {
          userId: user._id,
          accountId: account._id,
          direction: parsed.direction,
          amountMinor: parsed.amountMinor,
          date: new Date(),
          narration: payload.Subject || parsed.counterparty,
          counterparty: parsed.counterparty,
          balanceAfterMinor: parsed.balanceAfterMinor,
          dedupeHash,
          autoCategorized: false,
        },
      },
      { upsert: true, new: true },
    );

    return reply.code(200).send({
      success: true,
      parsed: {
        ...parsed,
        amount: parsed.amountMinor / 100,
      },
      transaction,
    });
  });

  // C. Cowrywise Webhook Auto-Execution Endpoint
  app.post('/cowrywise', async (req, reply) => {
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
    const signature = req.headers['x-cowrywise-signature'] as string | undefined;

    // Verify signature if client secret is configured and not in mock mode
    if (env.COWRYWISE_CLIENT_SECRET && env.WEALTH_PROVIDER !== 'mock') {
      const isValid = verifyCowrywiseWebhook(rawBody, signature, env.COWRYWISE_CLIENT_SECRET);
      if (!isValid) {
        return reply.code(401).send({ error: 'INVALID_SIGNATURE', message: 'Cowrywise webhook signature verification failed' });
      }
    }

    const payload = (req.body ?? {}) as Record<string, any>;
    const eventId = String(payload.event_id || payload.id || req.headers['x-event-id'] || crypto.randomUUID());
    const eventType = String(payload.event || payload.event_type || 'unknown');

    // Idempotency: Ignore duplicate event deliveries
    const existingLog = await WebhookEventLog.findOne({ eventId });
    if (existingLog) {
      return reply.code(200).send({ ok: true, message: 'Duplicate event ignored', duplicate: true });
    }

    await WebhookEventLog.create({
      eventId,
      eventType,
      payload,
      processedAt: new Date(),
    });

    // Check for wallet funding event
    if (eventType === 'wallet.funded' || eventType === 'deposit.successful' || eventType === 'transfer.success') {
      const data = payload.data || {};
      const walletId = data.wallet_id || payload.wallet_id;
      const accountNumber = data.account_number || payload.account_number;
      const amount = Number(data.amount || payload.amount || 0);
      const newBalance = data.balance !== undefined ? Number(data.balance) : undefined;

      const profile = await InvestmentProfile.findOne({
        $or: [
          ...(walletId ? [{ cowrywiseWalletIdNgn: walletId }] : []),
          ...(accountNumber ? [{ virtualNubanAccountNumber: accountNumber }] : []),
        ],
      });

      if (!profile) {
        return reply.code(200).send({ ok: true, message: 'No matching investment profile for funded wallet' });
      }

      // Update wallet balance in memory and database
      if (newBalance !== undefined) {
        profile.cachedWalletBalanceNgn = newBalance;
      } else {
        profile.cachedWalletBalanceNgn = (profile.cachedWalletBalanceNgn || 0) + amount;
      }
      if (walletId) {
        CowrywiseEmbedService.getMockProvider().setWalletBalance(walletId, profile.cachedWalletBalanceNgn);
      }
      await profile.save();

      // Query awaiting proposals for this user (FIFO)
      const awaitingProposals = await InvestmentProposal.find({
        userId: profile.userId,
        status: { $in: ['APPROVED_AWAITING_FUNDS', 'PARTIALLY_FUNDED'] },
      }).sort({ createdAt: 1 });

      const executed = [];
      for (const proposal of awaitingProposals) {
        if (profile.cachedWalletBalanceNgn >= proposal.proposedAmount) {
          const execRes = await executeProposalNow(proposal, profile);
          executed.push(execRes.proposal);
        } else if (proposal.status === 'APPROVED_AWAITING_FUNDS' && profile.cachedWalletBalanceNgn >= 5000) {
          proposal.status = 'PARTIALLY_FUNDED';
          await proposal.save();
        }
      }

      return reply.code(200).send({
        ok: true,
        event: eventType,
        walletId: profile.cowrywiseWalletIdNgn,
        newBalance: profile.cachedWalletBalanceNgn,
        executedCount: executed.length,
        executed,
      });
    }

    return reply.code(200).send({ ok: true, message: `Ignored unhandled event: ${eventType}` });
  });
};

export const webhookRoutes: FastifyPluginAsync = async (app) => {
  // 1. Device Notification / SMS Alert API Endpoint
  app.post('/notification-alert', async (req, reply) => {
    const userId = req.user.sub;
    const body = req.body as { rawText: string; bankName?: string };

    if (!body.rawText) {
      return reply.code(400).send({ error: 'INVALID_INPUT', message: 'rawText is required' });
    }

    const parsed = parseBankAlert(body.rawText, body.bankName || '');
    if (!parsed) {
      return reply.code(422).send({ error: 'UNPARSABLE_ALERT', message: 'Could not extract transaction amount from notification text' });
    }

    let account = await Account.findOne({ userId, archived: false, ...(parsed.accountLast4 ? { accountNumberLast4: parsed.accountLast4 } : {}) });
    if (!account) {
      account = await Account.findOne({ userId, archived: false });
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

    const rules = await Rule.find({ userId }).sort({ priority: 1 });
    let categoryId: string | null = null;
    let autoCategorized = false;

    for (const r of rules) {
      if (r.direction && r.direction !== parsed.direction) continue;
      const match = r.matchType === 'REGEX' ? new RegExp(r.pattern, 'i').test(parsed.counterparty) : parsed.counterparty.toLowerCase().includes(r.pattern.toLowerCase());
      if (match) {
        categoryId = r.categoryId.toString();
        autoCategorized = true;
        break;
      }
    }

    if (!categoryId) {
      const defaultCategory = await Category.findOne({ userId, name: { $regex: /General|Expense|Food|Transport/i } });
      if (defaultCategory) categoryId = defaultCategory._id.toString();
    }

    const dedupeHash = crypto.createHash('sha256').update(`${account._id}-${parsed.amountMinor}-${parsed.counterparty}-${new Date().toISOString().slice(0, 10)}`).digest('hex');

    let transaction;
    try {
      transaction = await Transaction.create({
        userId,
        accountId: account._id,
        categoryId,
        direction: parsed.direction,
        amountMinor: parsed.amountMinor,
        date: new Date(),
        narration: body.rawText,
        counterparty: parsed.counterparty,
        balanceAfterMinor: parsed.balanceAfterMinor,
        dedupeHash,
        autoCategorized,
      });
    } catch (e: any) {
      if (e.code === 11000) {
        transaction = await Transaction.findOne({ accountId: account._id, dedupeHash });
      } else {
        throw e;
      }
    }

    return reply.code(200).send({
      success: true,
      parsed: {
        ...parsed,
        amount: parsed.amountMinor / 100,
      },
      transaction,
    });
  });

  // 2. Google OAuth 2.0 & Gmail Live Sync Endpoints (SECURED)

  // A. Generate Google Authorization Consent URL
  app.get('/google/auth-url', async (req, reply) => {
    const userId = req.user?.sub;
    const query = req.query as { redirect_uri?: string };
    const isConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
    if (!isConfigured) {
      return reply.code(200).send({
        configured: false,
        message: 'Google OAuth Client ID & Secret are not configured in environment variables.',
        authUrl: null,
      });
    }

    try {
      const authUrl = getGoogleAuthUrl(userId || 'guest', query.redirect_uri);
      return reply.code(200).send({ configured: true, authUrl });
    } catch (err: any) {
      return reply.code(500).send({ error: 'AUTH_URL_GEN_FAILED', message: err.message });
    }
  });

  // C. Query Google OAuth Connection Status & Custom Filters for Current User
  app.get('/google/status', async (req, reply) => {
    const userId = req.user.sub;
    const user = await User.findById(userId);
    const isConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

    const emailFilters = user?.googleEmailFilters && user.googleEmailFilters.length > 0
      ? user.googleEmailFilters
      : DEFAULT_BANK_SENDERS;

    return reply.code(200).send({
      configured: isConfigured,
      connected: Boolean(user?.googleRefreshToken || user?.googleAccessToken),
      connectedEmail: user?.googleConnectedEmail || null,
      tokenExpiresAt: user?.googleTokenExpiresAt || null,
      lastGoogleSyncAt: user?.lastGoogleSyncAt || null,
      emailFilters,
    });
  });

  // D. Save Custom Bank Email Filters
  app.put('/google/filters', async (req, reply) => {
    const userId = req.user.sub;
    const body = req.body as { filters?: string[] };
    const filters = (body.filters || []).map((f) => f.trim().toLowerCase()).filter(Boolean);

    await User.findByIdAndUpdate(userId, { googleEmailFilters: filters });
    return reply.code(200).send({ success: true, emailFilters: filters });
  });

  // E. Live Gmail Bank Alert Email Reader & Parser Engine (Incremental via lastGoogleSyncAt)
  app.post('/google/sync-live', async (req, reply) => {
    const userId = req.user.sub;
    const user = await User.findById(userId);
    const body = (req.body || {}) as { maxResults?: number; daysBack?: number; forceFullScan?: boolean; emails?: { subject: string; body: string; from: string }[] };
    const maxResults = body.maxResults || 50;
    const scanStartTime = new Date();

    let emailsToProcess: { id?: string; from: string; subject: string; body: string }[] = [];
    let isLiveGmailFetch = false;

    // Try fetching real emails from Gmail API using OAuth token
    if (user?.googleAccessToken || user?.googleRefreshToken) {
      let accessToken = user.googleAccessToken;

      // Token Refresh check
      if (!accessToken || (user.googleTokenExpiresAt && user.googleTokenExpiresAt.getTime() - Date.now() < 60000)) {
        if (user.googleRefreshToken) {
          try {
            const refreshed = await refreshGoogleAccessToken(user.googleRefreshToken);
            accessToken = refreshed.access_token;
            const expiresAt = new Date(Date.now() + refreshed.expires_in * 1000);
            await User.findByIdAndUpdate(userId, {
              googleAccessToken: accessToken,
              googleTokenExpiresAt: expiresAt,
            });
          } catch (refreshErr) {
            console.error('[Google OAuth] Token refresh failed:', refreshErr);
          }
        }
      }

      if (accessToken) {
        try {
          isLiveGmailFetch = true;
          const sendersToFilter = user?.googleEmailFilters && user.googleEmailFilters.length > 0
            ? user.googleEmailFilters
            : DEFAULT_BANK_SENDERS;
          
          // Use user.lastGoogleSyncAt as incremental delimiter unless forceFullScan is true
          const delimiter = body.forceFullScan ? undefined : user?.lastGoogleSyncAt || undefined;
          const fetchedMessages = await fetchBankAlertEmailsFromGmail(accessToken, maxResults, sendersToFilter, body.daysBack, delimiter);
          if (fetchedMessages.length > 0) {
            emailsToProcess = fetchedMessages.map((m) => ({
              id: m.id,
              from: m.from,
              subject: m.subject,
              body: m.bodyText,
            }));
          }
        } catch (gmailErr: any) {
          console.error('[Gmail API] Error fetching bank alert messages:', gmailErr);
          if (gmailErr.message && (gmailErr.message.includes('403') || gmailErr.message.includes('insufficient') || gmailErr.message.includes('SCOPE'))) {
            await User.findByIdAndUpdate(userId, { googleAccessToken: null, googleRefreshToken: null });
            return reply.code(200).send({
              success: false,
              count: 0,
              duplicates: 0,
              totalProcessed: 0,
              isLiveGmailFetch: false,
              message: 'Gmail API Permission Error (403): Your OAuth token does not have Gmail Read permissions, or Gmail API is not enabled in Google Cloud Console. Click "Connect Google" to re-authorize.',
              transactions: [],
            });
          }
        }
      }
    }

    // Fallback: If no live OAuth messages retrieved or user supplied test alert text
    if (emailsToProcess.length === 0 && body.emails && body.emails.length > 0) {
      emailsToProcess = body.emails;
    }

    if (emailsToProcess.length === 0) {
      return reply.code(200).send({
        success: true,
        count: 0,
        duplicates: 0,
        totalProcessed: 0,
        isLiveGmailFetch,
        message: isLiveGmailFetch
          ? 'Live Gmail API query completed: 0 bank alert emails found matching your filters.'
          : 'No emails found to scan. Click "Connect Google" or provide bank alert text.',
        transactions: [],
      });
    }

    const syncedTxns: any[] = [];
    let duplicatesCount = 0;

    for (const em of emailsToProcess) {
      const fullText = `${em.subject}\n${em.body}`;
      const parsed = parseBankAlert(fullText, em.from);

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
          .update(`${account._id}-${parsed.amountMinor}-${parsed.counterparty}-${em.id || em.subject}`)
          .digest('hex');

        const existing = await Transaction.findOne({ accountId: account._id, dedupeHash });
        if (existing) {
          duplicatesCount++;
          syncedTxns.push(existing);
        } else {
          const txn = await Transaction.create({
            userId,
            accountId: account._id,
            direction: parsed.direction,
            amountMinor: parsed.amountMinor,
            date: new Date(),
            narration: em.subject || `${parsed.bankName} Alert`,
            counterparty: parsed.counterparty,
            balanceAfterMinor: parsed.balanceAfterMinor,
            dedupeHash,
            autoCategorized: true,
          });
          syncedTxns.push(txn);
        }
      }
    }

    const newCount = syncedTxns.length - duplicatesCount;

    return reply.code(200).send({
      success: true,
      count: newCount,
      duplicates: duplicatesCount,
      totalProcessed: emailsToProcess.length,
      isLiveGmailFetch,
      transactions: syncedTxns,
    });
  });

  // E. Disconnect Google OAuth Access
  app.post('/google/disconnect', async (req, reply) => {
    const userId = req.user.sub;
    await User.findByIdAndUpdate(userId, {
      googleAccessToken: null,
      googleRefreshToken: null,
      googleTokenExpiresAt: null,
      googleConnectedEmail: null,
      googleScope: null,
    });
    return reply.code(200).send({ success: true, message: 'Google OAuth disconnected successfully.' });
  });
};
