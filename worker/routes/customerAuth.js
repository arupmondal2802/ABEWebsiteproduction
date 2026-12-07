import { verifyMsg91AccessToken, issueCustomerSessionCookie, clearCustomerSessionCookie } from '../auth.js';

const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...extraHeaders } });

export async function handleCustomerAuthRoute(request, env, url) {
  const path = url.pathname.replace(/^\/api\/auth\/?/, '');

  if (path === 'verify-otp' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const accessToken = body?.accessToken;
    if (!accessToken) return json({ status: 'error', message: 'accessToken is required.' }, 400);

    const { mobile: verifiedMobile, status, reason } = await verifyMsg91AccessToken(accessToken, env);
    if (!verifiedMobile) {
      return json({ status: 'error', message: reason || 'OTP verification failed.' }, status || 401);
    }
    if (!env.SESSION_SECRET) {
      console.error('[verify-otp] SESSION_SECRET is not set.');
      return json({ status: 'error', message: 'Customer session signing is not configured on the server (missing SESSION_SECRET).' }, 500);
    }

    const cookie = await issueCustomerSessionCookie(verifiedMobile, env);
    return json({ status: 'success', mobile: verifiedMobile }, 200, { 'Set-Cookie': cookie });
  }

  if (path === 'logout' && request.method === 'POST') {
    return json({ status: 'success' }, 200, { 'Set-Cookie': clearCustomerSessionCookie() });
  }

  return json({ status: 'error', message: 'Not found.' }, 404);
}
