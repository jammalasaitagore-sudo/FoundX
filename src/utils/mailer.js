import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

/**
 * SMTP mailer.
 *
 * Configure it with SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM.
 * If those are missing the app still runs - every send is logged and skipped,
 * so the site never breaks because of email.
 */

let transporter = null;
let warned = false;

export function mailerConfigured() {
  const { host, user, pass } = env.smtp;
  return Boolean(host && user && pass);
}

function getTransporter() {
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure, // true for 465, false for 587 / 2525 / 1025
    auth: { user: env.smtp.user, pass: env.smtp.pass },
    pool: true,
    maxConnections: 2,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  return transporter;
}

/** Verifies the SMTP connection. Used by `npm run email:test`. */
export async function verifyMailer() {
  if (!mailerConfigured()) {
    return { ok: false, reason: 'SMTP is not configured (SMTP_HOST / SMTP_USER / SMTP_PASS).' };
  }
  try {
    await getTransporter().verify();
    return { ok: true, host: env.smtp.host, port: env.smtp.port };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

/**
 * Sends one email. Never throws: a failed email must not fail the request
 * that triggered it.
 */
export async function sendMail({ to, subject, html, text, replyTo }) {
  if (!to) return { sent: false, reason: 'no recipient' };

  if (!mailerConfigured()) {
    if (!warned) {
      console.warn('[mail] SMTP not configured - emails are skipped. Set SMTP_HOST, SMTP_USER and SMTP_PASS in .env.');
      warned = true;
    }
    console.log(`[mail] skipped "${subject}" -> ${to}`);
    return { sent: false, reason: 'not_configured' };
  }

  try {
    const info = await getTransporter().sendMail({
      from: env.smtp.from,
      to,
      subject,
      text: text ?? subject,
      html,
      replyTo: replyTo ?? env.smtp.replyTo,
    });
    console.log(`[mail] sent "${subject}" -> ${to} (${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    console.warn(`[mail] failed "${subject}" -> ${to}: ${error.message}`);
    return { sent: false, reason: error.message };
  }
}
