import { env } from '../../config/env.js';

export interface GmailEmailMessage {
  id: string;
  threadId?: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  bodyText: string;
}

/**
  * Generates the Google OAuth2 consent URL for Gmail read-only access.
  */
export function getGoogleAuthUrl(state: string, overrideRedirectUri?: string): string {
  const redirectUri = overrideRedirectUri || env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/api/webhooks/google/callback';
  const clientId = env.GOOGLE_CLIENT_ID;

  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID environment variable is not configured.');
  }

  const scopes = [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
  ].join(' ');

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopes,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
  * Exchanges Google OAuth authorization code for Access Token & Refresh Token.
  */
export async function exchangeCodeForTokens(code: string, overrideRedirectUri?: string): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  id_token?: string;
}> {
  const redirectUri = overrideRedirectUri || env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/api/webhooks/google/callback';
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured.');
  }

  const bodyParams = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: bodyParams.toString(),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Google Token Exchange Failed (${res.status}): ${errorText}`);
  }

  return res.json();
}

/**
  * Refreshes an expired Google OAuth access token using a refresh token.
  */
export async function refreshGoogleAccessToken(refreshToken: string): Promise<{
  access_token: string;
  expires_in: number;
}> {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured.');
  }

  const bodyParams = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: bodyParams.toString(),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Google Token Refresh Failed (${res.status}): ${errorText}`);
  }

  return res.json();
}

/**
  * Fetches the user's Google Email address using their OAuth access token.
  */
export async function getGoogleUserInfo(accessToken: string): Promise<{ email: string; name?: string }> {
  const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Failed to fetch Google User Info (${res.status}): ${errorText}`);
  }

  return res.json();
}

/**
  * Helper to recursively extract and decode plain text or HTML body from MIME parts.
  */
function extractBodyFromPayload(payload: any): string {
  if (!payload) return '';

  if (payload.body && payload.body.data) {
    try {
      return Buffer.from(payload.body.data, 'base64url').toString('utf-8');
    } catch {
      return '';
    }
  }

  if (payload.parts && Array.isArray(payload.parts)) {
    let plainText = '';
    let htmlText = '';

    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body && part.body.data) {
        plainText += Buffer.from(part.body.data, 'base64url').toString('utf-8') + '\n';
      } else if (part.mimeType === 'text/html' && part.body && part.body.data) {
        htmlText += Buffer.from(part.body.data, 'base64url').toString('utf-8') + '\n';
      } else if (part.parts) {
        const subBody = extractBodyFromPayload(part);
        if (subBody) plainText += subBody + '\n';
      }
    }

    if (plainText.trim()) return plainText;

    // Strip basic HTML tags if plain text is not present
    if (htmlText.trim()) {
      return htmlText.replace(/<style[\s\S]*?<\/style>/gi, '')
                     .replace(/<script[\s\S]*?<\/script>/gi, '')
                     .replace(/<[^>]+>/g, ' ')
                     .replace(/\s+/g, ' ');
    }
  }

  return '';
}

export const DEFAULT_BANK_SENDERS = [
  'alert@gtbank.com',
  'alerts@kudabank.com',
  'no-reply@opayweb.com',
  'alert@zenithbank.com',
  'accessbankplc.com',
  'firstbanknigeria.com',
  'moniepoint.com',
  'palmpay.com',
  'stanbic.com',
  'fcmb.com',
  'wemabank.com',
];

/**
  * Queries Gmail REST API for real bank alert emails, downloads messages, and decodes Base64Url MIME bodies.
  */
export async function fetchBankAlertEmailsFromGmail(
  accessToken: string,
  maxResults = 50,
  customFilterSenders?: string[],
  daysBack?: number,
  afterTimestamp?: Date,
): Promise<GmailEmailMessage[]> {
  const senders = customFilterSenders && customFilterSenders.length > 0 ? customFilterSenders : DEFAULT_BANK_SENDERS;
  const senderParts = senders.map((s) => `from:${s.trim()}`).join(' OR ');
  const subjectParts = 'subject:debit OR subject:credit OR subject:transaction OR subject:alert OR subject:transfer';
  const excludePromo = '-subject:(voucher OR reward OR discount OR promo OR offer OR newsletter OR cashback OR survey OR "terms and conditions" OR "how to")';

  let timeFilter = '';
  if (afterTimestamp && !isNaN(afterTimestamp.getTime())) {
    // 5-min overlap buffer to ensure zero boundary drops
    const epochSec = Math.max(0, Math.floor(afterTimestamp.getTime() / 1000) - 300);
    timeFilter = `after:${epochSec}`;
  } else if (daysBack) {
    timeFilter = `newer_than:${daysBack}d`;
  }

  const bankQuery = `((${senderParts}) OR (${subjectParts})) ${excludePromo} ${timeFilter}`.trim();

  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(bankQuery)}&maxResults=${maxResults}`;

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!listRes.ok) {
    const errText = await listRes.text();
    throw new Error(`Gmail API List Messages Failed (${listRes.status}): ${errText}`);
  }

  const listData = (await listRes.json()) as { messages?: { id: string; threadId: string }[] };
  if (!listData.messages || listData.messages.length === 0) {
    return [];
  }

  const messages: GmailEmailMessage[] = [];

  for (const msgRef of listData.messages.slice(0, maxResults)) {
    try {
      const msgUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msgRef.id}?format=full`;
      const msgRes = await fetch(msgUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!msgRes.ok) continue;

      const msgData = await msgRes.json();
      const headers = msgData.payload?.headers || [];

      const getHeader = (name: string) => {
        const found = headers.find((h: any) => h.name && h.name.toLowerCase() === name.toLowerCase());
        return found ? found.value : '';
      };

      const subject = getHeader('Subject');
      const from = getHeader('From');
      const date = getHeader('Date');
      const snippet = msgData.snippet || '';
      const bodyText = extractBodyFromPayload(msgData.payload) || snippet;

      messages.push({
        id: msgRef.id,
        threadId: msgRef.threadId,
        subject,
        from,
        date,
        snippet,
        bodyText,
      });
    } catch {
      // Continue processing other emails if single message fetch fails
    }
  }

  return messages;
}
