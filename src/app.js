import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { env } from './config/env.js';
import { supabaseAdmin } from './config/supabase.js';
import { ApiError } from './utils/ApiError.js';
import apiRoutes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '..', 'public');

export const app = express();

// Behind Render / Railway / Vercel proxies, so rate limiting sees the real IP.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: false, // the static front-end loads Google Fonts
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

/**
 * CORS applies to the API only.
 *
 * Mounting it globally was a bug: browsers fetch ES modules in CORS mode, so a
 * request for /js/home.js arrives with an Origin header. The middleware then
 * rejected it with 403, every module failed to load, and the page rendered
 * with no data and no working buttons. Static files need no CORS headers.
 */
const corsOptions = {
  origin(origin, callback) {
    // No Origin header: same-origin navigation, curl, or a server-to-server call.
    if (!origin) return callback(null, true);
    if (env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(ApiError.forbidden(`Origin ${origin} is not allowed by CORS.`));
  },
  credentials: true,
};

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

if (!env.isProduction) {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Global API rate limit.
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: 'rate_limited', message: 'Too many requests. Please try again shortly.' },
    },
  }),
);

/** Liveness + database connectivity probe. */
app.get('/api/health', async (_req, res) => {
  const startedAt = Date.now();
  let database = 'unreachable';
  let detail;

  // A cold connection to a remote Postgres can take a second or two, so the
  // probe retries once (4s each). A plain `select id limit 1` avoids an
  // exact-count round trip. Healthy responses return in a few hundred ms.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const { error } = await supabaseAdmin
        .from('categories')
        .select('id')
        .limit(1)
        .abortSignal(AbortSignal.timeout(4000));

      if (!error) {
        database = 'connected';
        detail = undefined;
        break;
      }
      database = 'error';
      detail = error.message;
    } catch (error) {
      database = 'error';
      detail = error?.name === 'AbortError' || /abort/i.test(error?.message ?? '')
        ? 'Database did not answer within 4s (cold connection or slow network)'
        : error?.message ?? 'Unknown database error';
    }
  }

  const configured = (env.configurationErrors ?? []).length === 0;

  // Always answer 200: a host that fails its health check takes the site
  // offline, which hides the diagnostic. The body carries the truth.
  res.status(200).json({
    success: configured && database === 'connected',
    data: {
      status: configured && database === 'connected' ? 'ok' : 'degraded',
      service: 'FoundX API',
      version: '1.6.8',
      environment: env.nodeEnv,
      database,
      configured,
      ...(configured ? {} : { missing_env: env.configurationErrors }),
      ...(detail ? { database_error: detail } : {}),
      latency_ms: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    },
  });
});

app.use(
  '/api',
  (req, res, next) => {
    // CORS only applies to cross-origin requests. A same-origin POST (login,
    // claims) still sends an Origin header, and must never be rejected because
    // CORS_ORIGINS happens to be unset or stale on the host.
    const origin = req.headers.origin;
    const self = `${req.protocol}://${req.get('host')}`;
    if (!origin || origin === self) return next();
    return cors(corsOptions)(req, res, next);
  },
  apiRoutes,
);

// Static front-end (Phase 4 pages live here).
//
// ES modules are cached aggressively by browsers. After a deploy, a stale
// module can run against a fresh page and fail silently - no nav, endless
// skeletons. Every script and stylesheet is forced to revalidate, so a
// browser can never run yesterday's JavaScript against today's HTML.
app.use((req, res, next) => {
  if (/\.(?:js|css)$/i.test(req.path)) {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  }
  next();
});

app.use(express.static(publicDir, { extensions: ['html'] }));

// Older notification links used /items/:id; keep them working.
app.get('/items/:id', (req, res) => res.redirect(301, `/item.html?id=${encodeURIComponent(req.params.id)}`));

// A browser that mistypes a URL must get a real page, not raw JSON.
// API clients (Accept: application/json) still receive the JSON error.
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  if (!req.accepts('html')) return next();
  res.status(404).sendFile(path.join(publicDir, '404.html'));
});

app.use(notFoundHandler);
app.use(errorHandler);
