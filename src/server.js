import { app } from './app.js';
import { env } from './config/env.js';
import { supabaseAdmin } from './config/supabase.js';

/**
 * One-time bootstrap for hosts without a shell (free Render instances).
 * When SEED_ON_START=true and the items table is empty, the demo accounts and
 * sample listings are created right after the server starts listening.
 * Safe to leave enabled: it never touches a database that already has items.
 */
async function bootstrapIfEmpty() {
  if (process.env.SEED_ON_START !== 'true') return;

  try {
    const { count, error } = await supabaseAdmin
      .from('items')
      .select('id', { count: 'exact', head: true })
      .abortSignal(AbortSignal.timeout(10000));

    if (error) {
      console.warn('[FoundX] Seed skipped - could not read items:', error.message);
      return;
    }
    if (count && count > 0) {
      console.log(`[FoundX] Seed skipped - ${count} items already present.`);
      return;
    }

    const { runSeed } = await import('../scripts/seed.js');
    await runSeed();
    console.log('[FoundX] Database seeded with demo data.');
  } catch (error) {
    console.error('[FoundX] Auto-seed failed:', error.message || error);
  }
}

const server = app.listen(env.port, () => {
  console.log('');
  console.log('  FoundX - Campus Lost and Found Portal');
  console.log('  ---------------------------------------------');
  console.log(`  Listening: port ${env.port}`);
  console.log(`  API      : http://localhost:${env.port}/api`);
  console.log(`  Health   : http://localhost:${env.port}/api/health`);
  console.log(`  Frontend : http://localhost:${env.port}/`);
  console.log(`  Mode     : ${env.nodeEnv}`);
  console.log('');
});

// Seeding runs AFTER the port is open, so a host health check never waits for
// it. On a database that already has items this is a single count query.
void bootstrapIfEmpty();

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error('');
    console.error(`[FoundX] Port ${env.port} is already in use.`);
    console.error('  Another server is probably still running in a different window.');
    console.error('  Close it, or change PORT in .env (for example PORT=4001) and start again.');
    console.error('');
    process.exit(1);
  }
  if (error.code === 'EACCES') {
    console.error(`[FoundX] Permission denied on port ${env.port}. Ports below 1024 need admin rights.`);
    process.exit(1);
  }
  throw error;
});

function shutdown(signal) {
  console.log(`\n[FoundX] ${signal} received, closing server...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('[FoundX] Unhandled promise rejection:', reason);
});
