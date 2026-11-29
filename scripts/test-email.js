/**
 * Checks the SMTP settings and sends a test email.
 *
 *   npm run email:test                  -> sends to SMTP_USER
 *   npm run email:test -- you@mail.com  -> sends to a specific address
 */
import 'dotenv/config';
import { env } from '../src/config/env.js';
import { mailerConfigured, sendMail, verifyMailer } from '../src/utils/mailer.js';
import { welcomeEmail } from '../src/utils/email.templates.js';

async function main() {
  console.log('\nFoundX — SMTP check\n');

  console.log(`  host   : ${env.smtp.host || '(not set)'}`);
  console.log(`  port   : ${env.smtp.port}  secure=${env.smtp.secure}`);
  console.log(`  user   : ${env.smtp.user ? env.smtp.user.replace(/(.{2}).*(@.*)?$/, '$1***$2') : '(not set)'}`);
  console.log(`  from   : ${env.smtp.from}`);
  console.log(`  app URL: ${env.publicUrl}\n`);

  if (!mailerConfigured()) {
    console.error('SMTP is not configured. Add SMTP_HOST, SMTP_USER and SMTP_PASS to .env first.\n');
    process.exit(1);
  }

  const verified = await verifyMailer();
  if (!verified.ok) {
    console.error(`Connection failed: ${verified.reason}\n`);
    console.error('Check the host/port, and for Gmail use an App Password (not your normal password).\n');
    process.exit(1);
  }
  console.log('  Connection OK\n');

  const to = process.argv[2] || env.smtp.user;
  const template = welcomeEmail({ name: 'FoundX Tester', email: to });

  const result = await sendMail({
    to,
    subject: `FoundX SMTP test — ${new Date().toLocaleString('en-IN')}`,
    html: template.html,
    text: template.text,
  });

  if (result.sent) {
    console.log(`\nTest email sent to ${to}. Check the inbox (and the spam folder).\n`);
  } else {
    console.error(`\nSend failed: ${result.reason}\n`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Email test failed:', error.message);
  process.exit(1);
});
