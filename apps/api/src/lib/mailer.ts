import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const transport = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

function parseMailFrom(mailFrom: string): { name?: string; email: string } {
  const match = mailFrom.match(/^(?:"?([^"]*)"?\s)?<([^>]+)>$/);
  if (match && match[2]) {
    return { name: match[1]?.trim() || undefined, email: match[2].trim() };
  }
  return { email: mailFrom.trim() };
}

async function sendBrevoMail(mail: Mail): Promise<void> {
  const sender = parseMailFrom(env.MAIL_FROM);
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'api-key': env.BREVO_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email: mail.to }],
      subject: mail.subject,
      htmlContent: mail.html,
      textContent: mail.text,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${errText}`);
  }
}

export async function sendMail(mail: Mail): Promise<void> {
  if (env.BREVO_API_KEY) {
    await sendBrevoMail(mail);
    return;
  }
  if (transport) {
    await transport.sendMail({ from: env.MAIL_FROM, ...mail });
    return;
  }
  // No SMTP/Brevo configured: surface the message in the server log so local dev still works.
  console.info(`\n[mail] to=${mail.to} subject="${mail.subject}"\n${mail.text}\n`);
}

export function passwordResetEmail(name: string, link: string, ttlMinutes: number): Omit<Mail, 'to'> {
  return {
    subject: 'Reset your Ledger password',
    text: `Hi ${name},\n\nSomeone (hopefully you) asked to reset your Ledger password.\nUse this link within ${ttlMinutes} minutes:\n\n${link}\n\nIf you didn't request this, you can ignore this email — your password won't change.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#0b0b0b">
  <h2 style="margin:0 0 16px">Reset your password</h2>
  <p>Hi ${escapeHtml(name)},</p>
  <p>Someone (hopefully you) asked to reset your Ledger password. This link expires in ${ttlMinutes} minutes.</p>
  <p style="margin:24px 0"><a href="${link}" style="background:#0f5132;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">Choose a new password</a></p>
  <p style="color:#52514e;font-size:13px">If you didn't request this, ignore this email — your password won't change.</p>
</div>`,
  };
}

export function passwordChangedEmail(name: string): Omit<Mail, 'to'> {
  return {
    subject: 'Your Ledger password was changed',
    text: `Hi ${name},\n\nYour Ledger password was just changed and all other sessions were signed out.\nIf this wasn't you, reset your password immediately.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto"><p>Hi ${escapeHtml(name)},</p><p>Your Ledger password was just changed and all other sessions were signed out.</p><p>If this wasn't you, reset your password immediately.</p></div>`,
  };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
