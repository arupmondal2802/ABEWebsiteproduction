import {
  verifyAdminPassword,
  createAdminPasswordHash,
  getAdminPasswordHash,
  setAdminPasswordHash,
  issueAdminSessionCookie,
  issueAdminSessionToken,
  clearAdminSessionCookie,
  requireAdminSession,
} from '../auth.js';

const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...extraHeaders } });

export async function handleAdminAuthRoute(request, env, url) {
  const path = url.pathname.replace(/^\/api\/admin\/?/, '');

  // Lets the admin panel check "am I currently logged in" on page load — the real session lives
  // in an httpOnly cookie the page's own JS can't read, so this is the only reliable way to know.
  if (path === 'me' && request.method === 'GET') {
    const { error } = await requireAdminSession(request, env);
    if (error) return error;
    return json({ status: 'success', authenticated: true, storage: env?.DATABASE_URL ? 'neon' : 'unconfigured' });
  }

  if (path === 'login' && request.method === 'POST') {
    const body = await request.json();
    const password = body?.password;
    const storedHash = await getAdminPasswordHash(env);
    if (!password || !storedHash || !(await verifyAdminPassword(password, storedHash))) {
      return json({ status: 'error', message: 'Incorrect password.' }, 401);
    }
    const token = await issueAdminSessionToken(env);
    const cookie = await issueAdminSessionCookie(env);
    return json({ status: 'success', token, storage: env?.DATABASE_URL ? 'neon' : 'unconfigured' }, 200, { 'Set-Cookie': cookie });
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
    if (String(newPassword).length < 8) {
      return json({ status: 'error', message: 'New password must be at least 8 characters.' }, 400);
    }

    const storedHash = await getAdminPasswordHash(env);
    if (!storedHash || !(await verifyAdminPassword(currentPassword, storedHash))) {
      return json({ status: 'error', message: 'Current password is incorrect.' }, 400);
    }

    const newHash = await createAdminPasswordHash(newPassword);
    await setAdminPasswordHash(env, newHash);
    return json({ status: 'success', message: 'Password updated successfully.' });
  }

  return json({ status: 'error', message: 'Not found.' }, 404);
}
