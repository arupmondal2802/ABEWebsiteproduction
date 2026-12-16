import { eq } from 'drizzle-orm';
import { handleUserDataRoute } from './worker/routes/userData.js';
import { handleAdminAuthRoute } from './worker/routes/adminAuth.js';
import { handleCustomerAuthRoute } from './worker/routes/customerAuth.js';
import { handleMainContentRoute } from './worker/routes/mainContent.js';
import { handleRazorpayRoute } from './worker/routes/razorpay.js';
import { handleGeoRoute } from './worker/routes/geo.js';
import { db, schema } from './worker/db.js';
import { slugify } from './dom-helpers.js';
import { OUR_PRODUCTS } from './lib/productsCatalog.js';
import {
  SITE_URL,
  SERVICE_AREAS,
  PRIVATE_NOINDEX_PREFIXES,
  getRouteSeoConfig,
  buildServiceDetailSeo,
} from './lib/seo.js';

function withSecurityHeaders(response) {
  if (!response) return response;
  const newHeaders = new Headers(response.headers);
  newHeaders.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  newHeaders.set('X-Content-Type-Options', 'nosniff');
  newHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  newHeaders.set(
    'Content-Security-Policy',
    "default-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:; style-src 'self' 'unsafe-inline' https: fonts.googleapis.com cdnjs.cloudflare.com unpkg.com; img-src 'self' data: https: blob:; media-src 'self' data: https: blob:; font-src 'self' data: https: fonts.gstatic.com cdnjs.cloudflare.com; connect-src 'self' https: wss: blob:; frame-src 'self' https: blob: about:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors *;"
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders
  });
}

function buildRobotsTxt() {
  return [
    'User-agent: *',
    'Allow: /',
    ...PRIVATE_NOINDEX_PREFIXES.map((prefix) => `Disallow: ${prefix}`),
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function handleSitemapXml(env) {
  const urls = new Map();
  const today = new Date().toISOString().split('T')[0];

  const addUrl = (path, priority = '0.8', changefreq = 'weekly', lastmod = today) => {
    const clean = path === '/' ? '/' : `/${String(path).replace(/^\/+/, '')}`;
    if (!urls.has(clean)) {
      urls.set(clean, { loc: `${SITE_URL}${clean === '/' ? '/' : clean}`, priority, changefreq, lastmod });
    }
  };

  addUrl('/', '1.0', 'daily', today);
  addUrl('/services', '0.9', 'daily', today);
  addUrl('/areas', '0.9', 'weekly', today);
  addUrl('/about-us', '0.7', 'monthly', today);

  [
    '/services/car-wash',
    '/services/car-care',
    '/services/ppf-ceramic-graphene',
    '/services/servicing',
    '/services/denting-painting',
    '/services/tyre-replacement',
    '/services/battery-replacement',
    '/services/our-products',
  ].forEach((p) => addUrl(p, '0.9', 'weekly', today));

  SERVICE_AREAS.forEach((area) => {
    addUrl(`/areas/${area.slug}`, '0.9', 'weekly', today);
  });

  let servicesList = [];
  if (env?.DATABASE_URL) {
    try {
      servicesList = await db(env).select({
        segment: schema.services.segment,
        title: schema.services.title,
        updatedAt: schema.services.updatedAt,
      }).from(schema.services);
    } catch (err) {
      console.warn('[Sitemap] DB query failed, falling back to static products:', err?.message || err);
    }
  }

  if (!servicesList || servicesList.length === 0) {
    servicesList = OUR_PRODUCTS;
  }

  servicesList.forEach((svc) => {
    if (!svc?.segment || !svc?.title) return;
    const segSlug = slugify(svc.segment);
    const svcSlug = svc.slug || slugify(svc.title);
    if (!segSlug || !svcSlug) return;
    const lastmod = svc.updatedAt ? new Date(svc.updatedAt).toISOString().split('T')[0] : today;
    addUrl(`/services/${segSlug}/${svcSlug}`, '0.8', 'weekly', lastmod);
  });

  const xmlBody = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...Array.from(urls.values()).map(
      (entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <lastmod>${escapeXml(entry.lastmod)}</lastmod>
    <changefreq>${escapeXml(entry.changefreq)}</changefreq>
    <priority>${escapeXml(entry.priority)}</priority>
  </url>`
    ),
    '</urlset>',
  ].join('\n');

  return withSecurityHeaders(
    new Response(xmlBody, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  );
}

async function resolveRouteSeo(url, env) {
  const pathname = url.pathname || '/';
  const segments = pathname.replace(/\/+$/, '').split('/').filter(Boolean);

  if (segments[0] === 'services' && segments.length === 3 && env?.DATABASE_URL) {
    const [, categorySlug, serviceSlug] = segments;
    try {
      const allServices = await db(env).select().from(schema.services);
      const matched =
        allServices.find((s) => slugify(s.segment) === categorySlug && slugify(s.title) === serviceSlug) ||
        allServices.find((s) => slugify(s.title) === serviceSlug);

      if (matched) {
        let matchedReviews = [];
        try {
          matchedReviews = await db(env)
            .select()
            .from(schema.reviews)
            .where(eq(schema.reviews.serviceId, matched.id));
        } catch (_) {}
        return buildServiceDetailSeo({ ...matched, slug: slugify(matched.title) }, matchedReviews, SITE_URL);
      }
    } catch (err) {
      console.warn('[SEO Worker] Service detail lookup failed:', err?.message || err);
    }
  }

  return getRouteSeoConfig(`${pathname}${url.search || ''}`, SITE_URL);
}

async function rewriteHtmlWithSeo(response, url, env) {
  const contentType = response.headers.get('Content-Type') || '';
  if (!contentType.includes('text/html')) {
    return response;
  }

  const Rewriter = globalThis.HTMLRewriter;
  if (!Rewriter) {
    return response;
  }

  const seo = await resolveRouteSeo(url, env);
  const canonicalHref = `${SITE_URL}${seo.canonicalPath === '/' ? '/' : seo.canonicalPath}`;
  const jsonLdString = seo.structuredData ? JSON.stringify(seo.structuredData).replace(/</g, '\\u003c') : '';

  return new Rewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(seo.title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', seo.description);
      },
    })
    .on('meta[name="robots"]', {
      element(el) {
        el.setAttribute('content', seo.robots || 'index, follow');
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', canonicalHref);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', seo.title);
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', seo.description);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute('content', seo.imageUrl);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', canonicalHref);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute('content', seo.title);
      },
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute('content', seo.description);
      },
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute('content', seo.imageUrl);
      },
    })
    .on('script#ld-json-script', {
      element(el) {
        el.setInnerContent(jsonLdString, { html: true });
      },
    })
    .transform(response);
}

export default {
  // ctx is needed so the geo route can populate the edge cache via waitUntil
  // without holding the response open.
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/robots.txt') {
      return withSecurityHeaders(
        new Response(buildRobotsTxt(), {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        })
      );
    }

    if (url.pathname === '/sitemap.xml') {
      return handleSitemapXml(env);
    }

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
      const contentType = response.headers.get('Content-Type') || '';
      if (contentType.includes('text/html')) {
        const seoResponse = await rewriteHtmlWithSeo(response, url, env);
        return withSecurityHeaders(seoResponse);
      }
      return withSecurityHeaders(response);
    }

    // If not found (404), and it's a navigation request (not an API/image),
    // serve index.html to support Single Page Application (SPA) routing with route-specific SEO tags.
    if (!url.pathname.startsWith('/api') && !url.pathname.match(/\.(js|css|png|jpg|jpeg|gif|ico|json|webp|svg|woff|woff2|txt|xml)$/)) {
      const spaResponse = await env.ASSETS.fetch(new URL('/index.html', request.url));
      const seoResponse = await rewriteHtmlWithSeo(spaResponse, url, env);
      return withSecurityHeaders(seoResponse);
    }

    return withSecurityHeaders(response);
  },
};