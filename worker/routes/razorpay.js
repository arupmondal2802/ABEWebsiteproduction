const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

const cleanSecret = (val) => String(val || '').trim().replace(/^["']|["']$/g, '').trim();

const getRazorpayMode = (keyId) => (keyId.startsWith('rzp_live_') ? 'live' : 'test');

const hexToBytes = (hex) => {
  if (typeof hex !== 'string' || hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
};

export async function handleRazorpayRoute(request, env, url) {
  const path = url.pathname.replace(/^\/api\/razorpay\/?/, '');
  const keyId = cleanSecret(env?.RAZORPAY_KEY_ID);
  const keySecret = cleanSecret(env?.RAZORPAY_KEY_SECRET);

  if (path === 'config' && request.method === 'GET') {
    if (!keyId || !keySecret) {
      return json({ success: false, error: 'Payment gateway is not configured.' }, 500);
    }
    return json({ success: true, keyId, mode: getRazorpayMode(keyId) });
  }

  if (request.method !== 'POST' || (path !== 'create-order' && path !== 'verify-payment')) {
    return json({ success: false, error: 'Not found.' }, 404);
  }
  if (!keyId || !keySecret) {
    console.error('[Razorpay] RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET secrets are not set.');
    return json({ success: false, error: 'Payment gateway is not configured.' }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, error: 'Invalid request body.' }, 400);
  }

  try {
    if (path === 'create-order') {
      const amount = Number(body?.amount);
      const receipt = String(body?.receipt || `ABE-${Date.now()}`).trim().slice(0, 40);
      if (!Number.isFinite(amount) || amount <= 0) {
        return json({ success: false, error: 'A valid amount is required.' }, 400);
      }
      const auth = btoa(`${keyId}:${keySecret}`);
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Math.round(amount * 100), currency: 'INR', receipt }),
      });
      const order = await response.json();
      if (!response.ok) throw new Error(order.error?.description || 'Razorpay order creation failed');
      return json({ success: true, order, keyId, mode: getRazorpayMode(keyId) });
    }

    // verify-payment
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
    const signature = hexToBytes(razorpay_signature);
    if (!razorpay_order_id || !razorpay_payment_id || !signature) {
      return json({ success: true, verified: false });
    }
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw', encoder.encode(keySecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']
    );
    const verified = await crypto.subtle.verify(
      'HMAC', key, signature, encoder.encode(`${razorpay_order_id}|${razorpay_payment_id}`)
    );
    return json({ success: true, verified });
  } catch (err) {
    console.error('[Razorpay]', err.message);
    return json({ success: false, error: err.message }, 500);
  }
}
