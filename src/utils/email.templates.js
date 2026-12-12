/**
 * Email templates. Deliberately inline-styled and table-free so they render
 * the same in Gmail, Outlook and a phone.
 */
import { env } from '../config/env.js';

/** Escapes user-supplied text before it goes into an HTML email. */
const esc = (value = '') =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const BRAND = '#4f46e5';
const INK = '#0f172a';
const MUTED = '#64748b';

function layout({ heading, intro, body, action, actionUrl, footer }) {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f4f5fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <div style="max-width:560px;margin:0 auto;padding:28px 16px;">
      <div style="font-weight:800;font-size:20px;color:${INK};letter-spacing:-0.02em;padding-bottom:18px;">
        Found<span style="color:${BRAND}">X</span>
        <span style="font-weight:500;font-size:13px;color:${MUTED};">&nbsp;campus lost &amp; found</span>
      </div>

      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:26px;">
        <h1 style="margin:0 0 12px;font-size:20px;color:${INK};letter-spacing:-0.01em;">${heading}</h1>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">${intro}</p>
        ${body ? `<div style="font-size:15px;line-height:1.6;color:#334155;">${body}</div>` : ''}
        ${
          actionUrl
            ? `<p style="margin:22px 0 6px;">
                 <a href="${actionUrl}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 18px;border-radius:9px;">${action}</a>
               </p>
               <p style="margin:10px 0 0;font-size:12px;color:${MUTED};word-break:break-all;">${actionUrl}</p>`
            : ''
        }
      </div>

      <p style="margin:18px 4px 0;font-size:12px;line-height:1.6;color:${MUTED};">
        ${footer ?? 'You are receiving this because you have a FoundX account at Sai University.'}
      </p>
    </div>
  </body>
</html>`;
}

const link = (path) => `${env.publicUrl}${path}`;

export function welcomeEmail({ name, email }) {
  return {
    subject: 'Welcome to FoundX',
    html: layout({
      heading: `Welcome, ${name.split(' ')[0]}`,
      intro:
        'Your FoundX account is ready. You can now report lost items, post things you have found, and claim items that belong to you.',
      body: `
        <p style="margin:0 0 10px;"><strong>Three things worth knowing</strong></p>
        <ul style="margin:0 0 4px;padding-left:18px;">
          <li>Post a lost or found report in under a minute.</li>
          <li>FoundX flags listings that look like the same object.</li>
          <li>Claims are verified by the person who posted the item.</li>
        </ul>`,
      action: 'Open FoundX',
      actionUrl: link('/'),
      footer: `This message was sent to ${email}.`,
    }),
    text: `Welcome to FoundX, ${name}.\n\nYour account is ready. Report lost items, post found ones, and claim what is yours at ${link('/')}.`,
  };
}

const TYPE_COPY = {
  claim_received: { heading: 'Someone claimed your item', action: 'Review the claim' },
  claim_approved: { heading: 'Your claim was approved', action: 'View the item' },
  claim_rejected: { heading: 'Your claim was rejected', action: 'View the item' },
  duplicate_alert: { heading: 'A similar item was just reported', action: 'Compare the listings' },
  item_resolved: { heading: 'An item was marked resolved', action: 'View the item' },
  system: { heading: 'FoundX update', action: 'Open FoundX' },
};

export function notificationEmail({ name, type, title, body, linkPath }) {
  const copy = TYPE_COPY[type] ?? TYPE_COPY.system;

  return {
    subject: title,
    html: layout({
      heading: copy.heading,
      intro: name ? `Hi ${name.split(' ')[0]},` : 'Hello,',
      body: `<p style="margin:0;">${esc(body ?? title)}</p>`,
      action: copy.action,
      actionUrl: linkPath ? link(linkPath) : link('/dashboard.html'),
      footer: 'You can turn these emails off by removing SMTP settings from the server environment.',
    }),
    text: `${copy.heading}\n\n${body ?? title}\n\n${linkPath ? link(linkPath) : link('/dashboard.html')}`,
  };
}
