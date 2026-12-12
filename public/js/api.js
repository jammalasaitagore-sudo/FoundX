/**
 * FoundX API client (ES6 module).
 * Wraps fetch with the bearer token, a single error type and JSON parsing,
 * so pages never repeat boilerplate.
 */

/** Must match the version the server reports. Checked by the guard at the end of this file. */
export const CLIENT_VERSION = '1.6.5';

const TOKEN_KEY = 'foundx.token';
const USER_KEY = 'foundx.user';

export const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY);
  },
  get user() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  },
  save({ access_token: accessToken, user }) {
    if (accessToken) localStorage.setItem(TOKEN_KEY, accessToken);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  updateUser(user) {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
  get isLoggedIn() {
    return Boolean(localStorage.getItem(TOKEN_KEY));
  },
  get isAdmin() {
    return this.user?.role === 'admin';
  },
};

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * @param {string} path   e.g. '/items?limit=8'
 * @param {object} opts   { method, body, formData, auth }
 */
export async function api(path, { method = 'GET', body, formData, auth = true } = {}) {
  const headers = { Accept: 'application/json' };
  const token = session.token;

  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (formData) {
    payload = formData; // the browser sets the multipart boundary
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response;
  try {
    // A hung request must surface as an error, not an endless skeleton.
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: payload,
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new ApiError('The server took too long to answer. Check your connection and try again.', 0, 'timeout');
    }
    throw new ApiError('Cannot reach the server. Is it running?', 0, 'network_error');
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // A dead session must leave the page, not just clear storage: otherwise the
    // header still shows a name and every action fails with a cryptic error.
    if (response.status === 401 && session.isLoggedIn) {
      session.clear();
      const next = encodeURIComponent(location.pathname + location.search);
      location.replace(`/login.html?expired=1&next=${next}`);
      throw new ApiError('Your session has expired. Please log in again.', 401, 'session_expired');
    }
    throw new ApiError(
      data?.error?.message || `Request failed with status ${response.status}`,
      response.status,
      data?.error?.code,
      data?.error?.details,
    );
  }

  return data;
}

/** Redirects to the login page, remembering where the user was going. */
export function requireLogin() {
  if (session.isLoggedIn) return true;
  const next = encodeURIComponent(location.pathname + location.search);
  location.replace(`/login.html?next=${next}`);
  // Throwing stops the calling module: without this the page keeps running its
  // requests against no session and paints a broken dashboard first.
  throw new Error('Redirecting to login');
}

/** Keeps a page admin-only on the client; the API enforces it for real. */
export function requireAdmin() {
  requireLogin();
  if (!session.isAdmin) {
    location.replace('/dashboard.html');
    throw new Error('Administrator access required');
  }
  return true;
}

/** Query-string helper. */
export function param(name, fallback = '') {
  return new URLSearchParams(location.search).get(name) ?? fallback;
}

/**
 * Stale-build guard.
 *
 * A browser can end up running JavaScript from one deploy against HTML from
 * another - a half-updated cache, or a host still serving a previous build.
 * The page then fails silently: no header, endless skeletons. If the server
 * reports a different version from the one compiled into this file, reload
 * once. The sessionStorage flag stops a reload loop.
 */
if (typeof window !== 'undefined') {
  window.setTimeout(async () => {
    try {
      const response = await fetch('/api/health', { cache: 'no-store' });
      const body = await response.json();
      const serverVersion = body?.data?.version;
      if (!serverVersion || serverVersion === CLIENT_VERSION) return;
      if (sessionStorage.getItem('foundx.version-reload') === CLIENT_VERSION) return;
      sessionStorage.setItem('foundx.version-reload', CLIENT_VERSION);
      const url = new URL(location.href);
      url.searchParams.set('v', CLIENT_VERSION);
      location.replace(url.toString());
    } catch {
      /* offline, or the health route is unavailable: nothing to do */
    }
  }, 1500);
}
