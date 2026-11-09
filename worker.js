import { handleUserDataRoute } from './worker/routes/userData.js';
import { handleAdminAuthRoute } from './worker/routes/adminAuth.js';
import { handleCustomerAuthRoute } from './worker/routes/customerAuth.js';
import { handleMainContentRoute } from './worker/routes/mainContent.js';
import { handleRazorpayRoute } from './worker/routes/razorpay.js';
import { handleGeoRoute } from './worker/routes/geo.js';

export default {
  // ctx is needed so the geo route can populate the edge cache via waitUntil
  // without holding the response open.
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/user-data/')) return handleUserDataRoute(request, env, url);
    if (url.pathname.startsWith('/api/admin/')) return handleAdminAuthRoute(request, env, url);
    if (url.pathname.startsWith('/api/auth/')) return handleCustomerAuthRoute(request, env, url);
    if (url.pathname.startsWith('/api/content/')) return handleMainContentRoute(request, env, url);
    if (url.pathname.startsWith('/api/razorpay/')) return handleRazorpayRoute(request, env, url);
    if (url.pathname.startsWith('/api/geo/')) return handleGeoRoute(request, env, url, ctx);

    // Attempt to fetch the static asset (CSS, JS, Images)
    let response = await env.ASSETS.fetch(request);

    // If the asset is found (200 OK) or it's a 304 (Not Modified), return it
    if (response.status >= 200 && response.status < 400) {
      return response;
    }

    // If not found (404), and it's a navigation request (not an API/image),
    // serve index.html to support Single Page Application (SPA) routing.
    if (!url.pathname.startsWith('/api') && !url.pathname.match(/\.(js|css|png|jpg|jpeg|gif|ico|json)$/)) {
       return await env.ASSETS.fetch(new URL("/index.html", request.url));
    }

    return response;
  },
};