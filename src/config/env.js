import 'dotenv/config';

/**
 * Reads and validates environment variables once, at start-up.
 * The server refuses to boot with a clear message instead of failing
 * later with a confusing Supabase error.
 */
const REQUIRED = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];

const missing = REQUIRED.filter((key) => !process.env[key] || !process.env[key].trim());

if (missing.length > 0) {
  // Do NOT exit. A host marks the whole deploy as failed when the process dies
  // at boot, which hides the real cause. Starting in a degraded state lets
  // /api/health name the missing variables instead.
  console.error('\n[FoundX] Missing environment variables: ' + missing.join(', '));
  console.error('[FoundX] Set them in the host dashboard (Render -> Environment), or copy .env.example to .env locally.\n');
}

const supabaseUrl = (process.env.SUPABASE_URL || '').trim();

if (supabaseUrl && !/^https:\/\/.+\.supabase\.(co|in)$/.test(supabaseUrl)) {
  console.warn('[FoundX] Warning: SUPABASE_URL does not look like a Supabase project URL.');
}

const port = Number(process.env.PORT || 4000);
const smtpPort = Number(process.env.SMTP_PORT || 587);
const smtpUser = (process.env.SMTP_USER || '').trim();

export const env = {
  port,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: (process.env.NODE_ENV || 'development') === 'production',
  configurationErrors: missing,
  supabaseUrl,
  supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  storageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'item-images',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 5),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:4000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),

  // Public base URL, used to build links inside emails.
  publicUrl: (process.env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/+$/, ''),

  // Optional SMTP. Leave blank to run without email.
  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: smtpPort,
    secure:
      (process.env.SMTP_SECURE || '').toLowerCase() === 'true' || smtpPort === 465,
    user: smtpUser,
    pass: (process.env.SMTP_PASS || '').trim(),
    from: (process.env.SMTP_FROM || '').trim() || `FoundX <${smtpUser || 'no-reply@foundx.local'}>`,
    replyTo: (process.env.SMTP_REPLY_TO || '').trim() || undefined,
  },
};
