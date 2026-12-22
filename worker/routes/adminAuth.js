import {
  verifyAdminPassword,
  createAdminPasswordHash,
  getAdminPasswordHash,
  setAdminPasswordHash,
  issueAdminSessionCookie,
  issueAdminSessionToken,
  clearAdminSessionCookie,
  requireAdminSession,
  getVerifiedCustomerSession,
  isDevManagerCustomerPayload,
  verifySameOriginWorkerRequest,
} from '../auth.js';
import { getWorkerDatabaseUrl } from '../db.js';

const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...extraHeaders } });

export async function handleAdminAuthRoute(request, env, url) {
  const path = url.pathname.replace(/^\/api\/admin\/?/, '');
  const customerPayload = await getVerifiedCustomerSession(request, env);
  const devManagerEligible = isDevManagerCustomerPayload(customerPayload);

  const storageStatus = getWorkerDatabaseUrl(env) ? 'neon' : 'unconfigured';

  // Lets the admin panel check "am I currently logged in" on page load — the real session lives
  // in an httpOnly cookie the page's own JS can't read, so this is the only reliable way to know.
  if (path === 'me' && request.method === 'GET') {
    const { error } = await requireAdminSession(request, env);
    if (error) {
      return json({
        status: 'error',
        authenticated: false,
        storage: storageStatus,
        devManagerEligible,
        message: 'Admin session required.',
      }, 401);
    }
    return json({
      status: 'success',
      authenticated: true,
      storage: storageStatus,
      devManagerEligible,
    });
  }

  if (path === 'login' && request.method === 'POST') {
    if (!getWorkerDatabaseUrl(env)) {
      return json({
        status: 'error',
        code: 'NEON_DATABASE_NOT_CONFIGURED',
        storage: storageStatus,
        message: 'Neon PostgreSQL (DATABASE_URL) is not configured on this server.',
      }, 503);
    }
    const body = await request.json();
    const password = body?.password;
    const storedHash = await getAdminPasswordHash(env);
    if (!password || !storedHash || !(await verifyAdminPassword(password, storedHash))) {
      return json({ status: 'error', message: 'Incorrect password.' }, 401);
    }
    const token = await issueAdminSessionToken(env);
    const cookie = await issueAdminSessionCookie(env);
    return json({ status: 'success', token, storage: storageStatus }, 200, { 'Set-Cookie': cookie });
  }

  if (path === 'logout' && request.method === 'POST') {
    return json({ status: 'success' }, 200, { 'Set-Cookie': clearAdminSessionCookie() });
  }

  if (path === 'change-password' && request.method === 'POST') {
    const { error } = await requireAdminSession(request, env);
    if (error) return error;

    const body = await request.json();
    const currentPassword = body?.currentPassword;
    const newPassword = body?.newPassword;
    if (!currentPassword || !newPassword) {
      return json({ status: 'error', message: 'Current and new password are required.' }, 400);
    }
    if (String(newPassword).length < 8 || String(newPassword).length > 128) {
      return json({ status: 'error', message: 'New password must be between 8 and 128 characters.' }, 400);
    }

    if (!getWorkerDatabaseUrl(env)) {
      return json({
        status: 'error',
        code: 'NEON_DATABASE_NOT_CONFIGURED',
        storage: storageStatus,
        message: 'Neon PostgreSQL (DATABASE_URL) is not configured on this server.',
      }, 503);
    }
    const storedHash = await getAdminPasswordHash(env);
    if (!storedHash || !(await verifyAdminPassword(currentPassword, storedHash))) {
      return json({ status: 'error', message: 'Current password is incorrect.' }, 400);
    }

    const newHash = await createAdminPasswordHash(newPassword);
    await setAdminPasswordHash(env, newHash);
    return json({ status: 'success', message: 'Password updated successfully.' });
  }

  if (path === 'reset-password-hash' && request.method === 'POST') {
    if (!verifySameOriginWorkerRequest(request)) {
      return json({ status: 'error', message: 'Invalid request origin.' }, 403);
    }
    if (!customerPayload) {
      return json({ status: 'error', message: 'Verified customer login required.' }, 401);
    }
    if (!devManagerEligible) {
      return json({ status: 'error', message: 'Restricted exclusively to Development Manager Arup Mondal.' }, 403);
    }

    const body = await request.json().catch(() => ({}));
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 8 || newPassword.length > 128) {
      return json({ status: 'error', message: 'New password must be between 8 and 128 characters.' }, 400);
    }

    const newHash = await createAdminPasswordHash(newPassword);
    await setAdminPasswordHash(env, newHash);
    const token = await issueAdminSessionToken(env);
    const cookie = await issueAdminSessionCookie(env);
    return json(
      { status: 'success', token, storage: storageStatus, message: 'Admin password hash reset successfully.' },
      200,
      { 'Set-Cookie': cookie }
    );
  }

  return json({ status: 'error', message: 'Not found.' }, 404);
}
