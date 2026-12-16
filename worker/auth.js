import { eq } from 'drizzle-orm';
import { parseCookies, verifySession, signSession, buildSetCookie, buildClearCookie } from './session.js';
// Dynamically imported (not a static import) so this module stays loadable by plain Node scripts
// (scripts/hash-admin-password.mjs, scripts/seed-admin-password.mjs) that only need
// createAdminPasswordHash/verifyAdminPassword — those never touch Postgres, and Node can't
// natively load db.js's db/schema.ts import without a TS loader.
const loadDb = () => import('./db.js');

const ADMIN_COOKIE = 'abe_admin_sess';
const CUSTOMER_COOKIE = 'abe_customer_sess';
const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const CUSTOMER_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

export const jsonError = (message, status = 401) =>
  new Response(JSON.stringify({ status: 'error', message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export const requireAdminSession = async (request, env) => {
  const cookies = parseCookies(request);
  const authHeader = request.headers.get('Authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearerToken || cookies[ADMIN_COOKIE];
  const payload = await verifySession(token, env.SESSION_SECRET);
  if (!payload || payload.role !== 'admin') return { error: jsonError('Admin session required.') };
  return { payload };
};

export const DEV_MANAGER_MOBILE = '9635590551';

export const getVerifiedCustomerSession = async (request, env) => {
  const cookies = parseCookies(request);
  const payload = await verifySession(cookies[CUSTOMER_COOKIE], env.SESSION_SECRET);
  if (!payload || payload.role !== 'customer' || !payload.mobile) return null;
  return payload;
};

export const isDevManagerCustomerPayload = (payload) =>
  Boolean(payload && payload.role === 'customer' && normalizeMobile(payload.mobile) === DEV_MANAGER_MOBILE);

export const verifySameOriginWorkerRequest = (request) => {
  const origin = request.headers.get('Origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const expectedHost = (request.headers.get('X-Forwarded-Host') || request.headers.get('Host') || '').split(',')[0].trim().toLowerCase();
      if (expectedHost && originHost === expectedHost) return true;
      return false;
    } catch {
      return false;
    }
  }
  return request.headers.get('X-Requested-With') === 'XMLHttpRequest';
};

export const requireCustomerSession = async (request, env) => {
  const payload = await getVerifiedCustomerSession(request, env);
  if (!payload) return { error: jsonError('Login required.') };
  return { payload };
};

export const issueAdminSessionToken = async (env) =>
  signSession({ role: 'admin', exp: Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000 }, env.SESSION_SECRET);

export const issueAdminSessionCookie = async (env) => {
  const token = await issueAdminSessionToken(env);
  return buildSetCookie(ADMIN_COOKIE, token, { maxAgeSeconds: ADMIN_SESSION_TTL_SECONDS });
};

export const issueCustomerSessionCookie = async (mobile, env) => {
  const token = await signSession({ role: 'customer', mobile, exp: Date.now() + CUSTOMER_SESSION_TTL_SECONDS * 1000 }, env.SESSION_SECRET);
  return buildSetCookie(CUSTOMER_COOKIE, token, { maxAgeSeconds: CUSTOMER_SESSION_TTL_SECONDS });
};

export const clearAdminSessionCookie = () => buildClearCookie(ADMIN_COOKIE);
export const clearCustomerSessionCookie = () => buildClearCookie(CUSTOMER_COOKIE);

// --- Admin password hashing (PBKDF2 via Web Crypto — no bcrypt dependency needed/available in Workers) ---

const DEFAULT_PBKDF2_ITERATIONS = 100000;

const toHex = (bytes) => Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => new Uint8Array(hex.match(/.{2}/g).map((b) => parseInt(b, 16)));

const deriveHash = async (password, saltHex, iterations) => {
  const salt = fromHex(saltHex);
  const keyMaterial = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, keyMaterial, 256);
  return toHex(bits);
};

// Run once locally to provision the ADMIN_PASSWORD_HASH secret — not used at request time.
// See scripts/hash-admin-password.mjs.
export const createAdminPasswordHash = async (password, iterations = DEFAULT_PBKDF2_ITERATIONS) => {
  const saltHex = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const hashHex = await deriveHash(password, saltHex, iterations);
  return `${saltHex}:${iterations}:${hashHex}`;
};

export const verifyAdminPassword = async (password, storedHash) => {
  const [saltHex, iterationsStr, expectedHex] = (storedHash || '').split(':');
  if (!saltHex || !iterationsStr || !expectedHex) return false;
  const actualHex = await deriveHash(password, saltHex, parseInt(iterationsStr, 10));
  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i++) diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  return diff === 0;
};

// The admin password hash lives in Postgres (single row, id=1), not a Worker secret — secrets set
// via `wrangler secret put` are write-only from inside a running Worker, so a self-service
// "change password" screen would be impossible if it stayed as env.ADMIN_PASSWORD_HASH.
export const getAdminPasswordHash = async (env) => {
  const { db, schema } = await loadDb();
  const rows = await db(env).select().from(schema.adminAuth).where(eq(schema.adminAuth.id, 1)).limit(1);
  return rows[0]?.passwordHash || null;
};

export const setAdminPasswordHash = async (env, passwordHash) => {
  const { db, schema } = await loadDb();
  await db(env)
    .insert(schema.adminAuth)
    .values({ id: 1, passwordHash, updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.adminAuth.id, set: { passwordHash, updatedAt: new Date() } });
};

// --- MSG91 access-token verification ---

// Mirrors the Apps Script's normalizeMobile() exactly — every mobile stored/looked-up anywhere
// in this system (users.mobile PK, orders.user_mobile, session identity) is the last 10 digits.
export const normalizeMobile = (mobile) => String(mobile || '').replace(/\D/g, '').slice(-10);

// NOTE: endpoint path + response shape assumed from MSG91's v5 widget docs; MSG91's own docs site
// is JS-rendered and wouldn't yield the exact spec via search/fetch, so this is being verified
// against a real response (see the console.error logging below) rather than trusted blindly.
export const verifyMsg91AccessToken = async (accessToken, env) => {
  const authKey = String(env.MSG91_AUTH_KEY || '').trim().replace(/^["']|["']$/g, '').trim();
  const token = String(accessToken || '').trim();
  if (!authKey) {
    console.error('[verifyMsg91AccessToken] MSG91_AUTH_KEY is not set.');
    return { mobile: null, status: 500, reason: 'OTP verification is not configured on the server (missing MSG91_AUTH_KEY).' };
  }
  if (!token) {
    return { mobile: null, status: 400, reason: 'accessToken is required.' };
  }

  let response;
  let rawBody = '';
  try {
    response = await fetch('https://control.msg91.com/api/v5/widget/verifyAccessToken', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'authkey': authKey,
      },
      body: JSON.stringify({ 'access-token': token }),
    });
    rawBody = await response.text();
    console.error(`[verifyMsg91AccessToken] HTTP ${response.status}, body: ${rawBody}`);
  } catch (err) {
    console.error('[verifyMsg91AccessToken] Network error:', err);
    return { mobile: null, status: 502, reason: 'Could not reach MSG91 verification service.' };
  }

  let data = null;
  try {
    data = JSON.parse(rawBody);
  } catch {
    console.error('[verifyMsg91AccessToken] Response was not JSON.');
    return { mobile: null, status: 401, reason: 'Invalid response from MSG91 verification service.' };
  }

  const isSuccess = response.ok && (data?.type === 'success' || data?.status === 'success');
  if (!isSuccess) {
    const providerMsg = typeof data?.message === 'string' ? data.message : '';
    if (providerMsg === 'AuthenticationFailure') {
      return {
        mobile: null,
        status: 401,
        reason: 'MSG91 rejected MSG91_AUTH_KEY (AuthenticationFailure). Check that MSG91_AUTH_KEY is your MSG91 Authkey (not widget tokenAuth) and disable IP Security on it for serverless workers.',
      };
    }
    const detail = providerMsg ? ` (${providerMsg})` : '';
    return { mobile: null, status: 401, reason: `OTP verification failed${detail}.` };
  }

  const rawIdentifier =
    typeof data.message === 'string'
      ? data.message
      : (data.data?.mobile || data.mobile || '');
  const mobile = normalizeMobile(rawIdentifier); // MSG91 sends the mobile with country code (e.g. 91XXXXXXXXXX)
  if (mobile.length !== 10) {
    return { mobile: null, status: 401, reason: 'Verified OTP did not contain a valid 10-digit mobile number.' };
  }
  return { mobile, status: 200, reason: '' };
};
