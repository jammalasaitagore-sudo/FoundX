/**
 * FoundX doctor - checks every moving part in one command.
 *
 *   npm run doctor
 *
 * Verifies the environment, the Supabase connection, the schema, the seed data,
 * the storage bucket, authentication, admin access and (if configured) SMTP.
 * Exit code is 0 only when everything passes.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { env } from '../src/config/env.js';
import { supabaseAdmin, supabasePublic } from '../src/config/supabase.js';
import { mailerConfigured, verifyMailer } from '../src/utils/mailer.js';

const results = [];

function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  const mark = ok === true ? 'PASS' : ok === 'skip' ? 'SKIP' : 'FAIL';
  console.log(`  ${mark}  ${name}${detail ? '  —  ' + detail : ''}`);
}

function friendlyError(error) {
  const message = error?.message ?? String(error);
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|timeout/i.test(message)) {
    return `cannot reach ${env.supabaseUrl} — check the URL and your internet connection`;
  }
  return message;
}

async function countRows(table) {
  const { count, error } = await supabaseAdmin.from(table).select('id', { count: 'exact', head: true });
  if (error) return { error: friendlyError(error) };
  return { count: count ?? 0 };
}

async function main() {
  console.log('\nFoundX doctor\n' + '='.repeat(58) + '\n');

  /* 1. Runtime ------------------------------------------------------- */
  const major = Number(process.versions.node.split('.')[0]);
  record('Node.js version', major >= 20, `v${process.versions.node}`);
  const envFile = fs.existsSync(new URL('../.env', import.meta.url)) || fs.existsSync('.env');
  record('Environment file', envFile, envFile ? '.env found' : 'no .env file - using process environment');

  const keyProblems = [];
  if (!/^https:\/\/.+\.supabase\.(co|in)$/.test(env.supabaseUrl)) keyProblems.push('SUPABASE_URL');
  if (!env.supabaseAnonKey.startsWith('sb_publishable_') && env.supabaseAnonKey.length < 30) {
    keyProblems.push('SUPABASE_ANON_KEY');
  }
  if (!env.supabaseServiceRoleKey.startsWith('sb_secret_') && env.supabaseServiceRoleKey.length < 30) {
    keyProblems.push('SUPABASE_SERVICE_ROLE_KEY');
  }
  if (env.supabaseAnonKey === env.supabaseServiceRoleKey) keyProblems.push('anon and secret keys are identical');
  record('Supabase credentials present', keyProblems.length === 0, keyProblems.join(', '));

  /* 2. Connectivity -------------------------------------------------- */
  const categories = await countRows('categories');
  const reachable = !categories.error;
  record('Supabase reachable', reachable, reachable ? env.supabaseUrl : categories.error);

  if (!reachable) {
    console.log('\nCannot continue without a database connection.\n');
    summary();
    return;
  }

  /* 3. Schema -------------------------------------------------------- */
  for (const table of ['profiles', 'categories', 'items', 'claims', 'notifications']) {
    const result = await countRows(table);
    record(`Table ${table}`, !result.error, result.error ? 'missing - run supabase/setup_all.sql' : `${result.count} rows`);
  }

  const { data: view, error: viewError } = await supabaseAdmin.from('admin_stats').select('*').maybeSingle();
  record('View admin_stats', !viewError, viewError ? viewError.message : 'available');

  /* 4. Seed data ----------------------------------------------------- */
  const items = await countRows('items');
  record('Sample items (need 10+)', (items.count ?? 0) >= 10, `${items.count ?? 0} items - run "npm run seed" if 0`);

  record('Categories (need 9)', (categories.count ?? 0) >= 9, `${categories.count ?? 0} categories`);

  const users = await countRows('profiles');
  record('Demo accounts (need 4)', (users.count ?? 0) >= 4, `${users.count ?? 0} profiles - run "npm run seed" if 0`);

  /* 5. Storage ------------------------------------------------------- */
  const { data: buckets, error: bucketError } = await supabaseAdmin.storage.listBuckets();
  const hasBucket = !bucketError && buckets?.some((bucket) => bucket.id === env.storageBucket);
  record(
    `Storage bucket "${env.storageBucket}"`,
    hasBucket,
    bucketError ? bucketError.message : hasBucket ? 'exists' : 'missing - run the SQL again',
  );

  /* 6. Authentication ------------------------------------------------ */
  const demoEmail = 'sai.tagore@foundx.edu';
  const demoPassword = process.env.SEED_PASSWORD || 'FoundX@2026';
  const { data: login, error: loginError } = await supabasePublic.auth.signInWithPassword({
    email: demoEmail,
    password: demoPassword,
  });
  const loggedIn = !loginError && Boolean(login?.session);
  record('Student login', loggedIn, loggedIn ? demoEmail : loginError?.message ?? 'no session');

  const { data: adminLogin, error: adminError } = await supabasePublic.auth.signInWithPassword({
    email: 'admin@foundx.edu',
    password: demoPassword,
  });
  const adminOk = !adminError && Boolean(adminLogin?.session);
  record('Admin login', adminOk, adminOk ? 'admin@foundx.edu' : adminError?.message ?? 'no session');

  if (adminOk) {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', adminLogin.user.id)
      .maybeSingle();
    record('Admin role in profiles', profile?.role === 'admin', profile?.role ?? 'missing');
  }

  /* 7. Email --------------------------------------------------------- */
  if (!mailerConfigured()) {
    record('SMTP', 'skip', 'not configured (emails will be logged, not sent)');
  } else {
    const verified = await verifyMailer();
    record('SMTP connection', verified.ok, verified.ok ? `${env.smtp.host}:${env.smtp.port}` : verified.reason);
  }

  /* 8. App config ---------------------------------------------------- */
  record('Public URL', Boolean(env.publicUrl), env.publicUrl);
  record('Upload limit', env.maxUploadMb > 0, `${env.maxUploadMb} MB`);

  summary();
}

function summary() {
  const failed = results.filter((row) => row.ok === false);
  const passed = results.filter((row) => row.ok === true).length;
  const skipped = results.filter((row) => row.ok === 'skip').length;

  console.log('\n' + '='.repeat(58));
  console.log(`  ${passed} passed · ${failed.length} failed · ${skipped} skipped`);

  if (failed.length) {
    console.log('\n  Fix these first:');
    failed.forEach((row) => console.log(`   - ${row.name}${row.detail ? ': ' + row.detail : ''}`));
    console.log('');
    process.exit(1);
  }

  console.log('\n  Everything checks out. Start the server with: npm start\n');
  process.exit(0);
}

main().catch((error) => {
  console.error('\nDoctor could not run:', error.message);
  console.error('Most often this means the network is down or .env is incomplete.\n');
  process.exit(1);
});
