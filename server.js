// server.js
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fetch from 'node-fetch';

import { createPageTemplate } from './lib/template.js';
import { renderHomePageToString } from './pages/home.js';
import { renderCarWashPageToString } from './pages/carWash.js';
import { renderCarCarePageToString } from './pages/carCare.js';
import { renderTyreReplacementPageToString } from './pages/tyreReplacement.js';
import { renderBatteryReplacementPageToString } from './pages/batteryReplacement.js';
import { renderServicingPageToString } from './pages/servicing.js';
import { renderServiceDetailPageToString } from './pages/serviceDetail.js';
import { renderAllServicesPageToString } from './pages/allServices.js';
import { slugToTitle, slugify } from './dom-helpers.js';
import { MAIN_BACKEND_URL } from './config.js';
import { normalizeBannersList } from './lib/bannerHelpers.js';
import { HOMEPAGE_BANNERS } from './lib/productsCatalog.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// --- Simple In-Memory Cache for SSR ---
const ssrCache = new Map();
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes

// --- Security Headers Middleware ---
app.use((req, res, next) => {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const cspDirectives = [
        "default-src 'self' https: data: blob:",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:",
        "style-src 'self' 'unsafe-inline' https: fonts.googleapis.com cdnjs.cloudflare.com unpkg.com",
        "img-src 'self' data: https: blob:",
        "media-src 'self' data: https: blob:",
        "font-src 'self' data: https: fonts.gstatic.com cdnjs.cloudflare.com",
        "connect-src 'self' https: wss: blob:",
        "frame-src 'self' https: blob: about:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors *"
    ];
    res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
    next();
});

const fetchFromApi = async (action, params = {}) => {
    const cacheKey = `${action}-${JSON.stringify(params)}`;
    if (ssrCache.has(cacheKey)) {
        const cached = ssrCache.get(cacheKey);
        if (Date.now() - cached.timestamp < CACHE_TTL_MS) {
            console.log(`[SSR Cache] HIT for ${cacheKey}`);
            return cached.data;
        }
    }
    console.log(`[SSR Cache] MISS for ${cacheKey}`);

    const url = new URL(MAIN_BACKEND_URL);
    url.searchParams.append('action', action);
    for (const key in params) {
        url.searchParams.append(key, params[key]);
    }
    const apiResponse = await fetch(url.toString());
    if (!apiResponse.ok) {
        throw new Error(`API failed for action '${action}' with status ${apiResponse.status}`);
    }
    const data = await apiResponse.json();
    if (data.status !== 'success') {
        throw new Error(data.message || `Failed to fetch data for action '${action}'.`);
    }
    
    ssrCache.set(cacheKey, { timestamp: Date.now(), data });
    return data;
};

// Serve robots.txt
app.get('/robots.txt', (req, res) => {
    res.type('text/plain');
    res.send(`User-agent: *
Allow: /
Sitemap: https://abigengine.com/sitemap.xml
`);
});

// Serve sitemap.xml
app.get('/sitemap.xml', async (req, res) => {
    try {
        const { services } = await fetchFromApi('getAllServices');
        
        const baseUrl = 'https://abigengine.com';
        const staticPages = [
            '', '/home', '/services', '/about-us', '/services/car-wash',
            '/services/car-care', '/services/tyre-replacement', '/services/battery-replacement',
            '/services/servicing'
        ];

        const serviceUrls = services.map(service => {
            const slug = slugify(service.segment);
            return `/services/${slug}/${service.slug}`;
        });

        const allUrls = [...staticPages, ...serviceUrls];

        const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    ${allUrls.map(url => `
    <url>
        <loc>${baseUrl}${url}</loc>
        <changefreq>weekly</changefreq>
        <priority>${url === '' ? '1.0' : '0.8'}</priority>
    </url>`).join('')}
</urlset>`;

        res.header('Content-Type', 'application/xml');
        res.send(sitemap);
    } catch (error) {
        console.error('Sitemap Error:', error);
        res.status(500).send('Error generating sitemap');
    }
});

// SSR route for the homepage
app.get('/', async (req, res) => {
    try {
        const homepageData = await fetchFromApi('getHomepageData');
        // Normalize banners directly from the database or updated catalog
        const dbBanners = normalizeBannersList(homepageData.banners || []);
        homepageData.banners = (HOMEPAGE_BANNERS && HOMEPAGE_BANNERS.length > 0)
            ? HOMEPAGE_BANNERS
            : dbBanners;
        const pageContent = renderHomePageToString(homepageData);
        const fullHtml = createPageTemplate({
            title: 'A Big Engine | Doorstep Car Service in Krishnanagar',
            description: 'Get premium doorstep car service in Krishnanagar with A Big Engine. We offer expert car washing, detailing, tyre replacement, battery installation, and wheel alignment at your home.',
            content: pageContent,
            initialState: homepageData,
            canonicalUrl: 'https://abigengine.com/'
        });
        res.send(fullHtml);
    } catch (error) {
        console.error('SSR Error (Homepage):', error);
        res.status(200).sendFile(path.resolve(__dirname, 'index.html'));
    }
});

// SSR route for All Services overview
app.get('/services', async (req, res) => {
    try {
        const { services } = await fetchFromApi('getAllServices');
        const pageContent = `<div id="all-services-content" class="service-page-container">${renderAllServicesPageToString({ services })}</div>`;
        const fullHtml = createPageTemplate({
            title: 'All Doorstep Car Services in Krishnanagar | A Big Engine',
            description: 'Explore all professional doorstep car services from A Big Engine in Krishnanagar. Car washing, periodic maintenance, ceramic detailing, tyre replacement, and battery installation.',
            content: pageContent,
            initialState: { services },
            canonicalUrl: 'https://abigengine.com/services'
        });
        res.send(fullHtml);
    } catch (error) {
        console.error('SSR Error (/services):', error);
        res.status(200).sendFile(path.resolve(__dirname, 'index.html'));
    }
});

// SSR route for all service pages
app.get('/services/:categorySlug/:serviceSlug?', async (req, res, next) => {
    if (['spare-parts', 'our-products'].includes(req.params.categorySlug)) {
        return next();
    }
    try {
        const { categorySlug, serviceSlug } = req.params;
        const categoryName = slugToTitle(categorySlug);
        let pageContent = '', initialState = {}, title = '', description = '';
        const canonicalUrl = `https://abigengine.com${req.path}`;

        if (serviceSlug) { 
            const { services } = await fetchFromApi('getAllServices');
            const service = services.find(s => slugify(s.segment) === categorySlug && s.slug === serviceSlug);
            if (!service) return res.status(404).sendFile(path.resolve(__dirname, 'index.html'));
            pageContent = renderServiceDetailPageToString(service);
            initialState = { services: [service] };
            title = `${service.title} | A Big Engine`;
            description = service.description || service.tagline || `Details for ${service.title}.`;
        } else {
            const { services } = await fetchFromApi('getServicesByCategory', { category: categoryName });
            const data = { services };
            initialState = { services };
            title = `${categoryName} | A Big Engine`;
            description = `Browse our ${categoryName} services.`;

            switch (categorySlug) {
                case 'car-wash': pageContent = renderCarWashPageToString(data); break;
                case 'car-care': pageContent = renderCarCarePageToString(data); break;
                case 'tyre-replacement': pageContent = renderTyreReplacementPageToString(data); break;
                case 'battery-replacement': pageContent = renderBatteryReplacementPageToString(data); break;
                case 'servicing': pageContent = renderServicingPageToString(data); break;
                default: return res.status(404).sendFile(path.resolve(__dirname, 'index.html'));
            }
        }
        const fullHtml = createPageTemplate({ title, description, content: pageContent, initialState, canonicalUrl });
        res.send(fullHtml);
    } catch (error) {
        console.error(`SSR Error (${req.path}):`, error);
        res.status(200).sendFile(path.resolve(__dirname, 'index.html'));
    }
});

// ── Razorpay Payment API ─────────────────────────────────────────────────────
app.use(express.json());

const RZP_KEY_ID     = process.env.RAZORPAY_KEY_ID     || '';
const RZP_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';

app.post('/api/razorpay/create-order', async (req, res) => {
    try {
        const { amount, receipt } = req.body;
        const auth = Buffer.from(`${RZP_KEY_ID}:${RZP_KEY_SECRET}`).toString('base64');
        const response = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ amount: Math.round(amount * 100), currency: 'INR', receipt }),
        });
        const order = await response.json();
        if (!response.ok) throw new Error(order.error?.description || 'Razorpay order creation failed');
        res.json({ success: true, order });
    } catch (err) {
        console.error('[Razorpay]', err.message);
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/razorpay/verify-payment', async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
        const { createHmac } = await import('node:crypto');
        const expected = createHmac('sha256', RZP_KEY_SECRET)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest('hex');
        res.json({ success: true, verified: expected === razorpay_signature });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});
// ─────────────────────────────────────────────────────────────────────────────

const envMapsKey = process.env.GOOGLE_MAPS_API_KEY;
const GOOGLE_MAPS_KEY = (!envMapsKey || envMapsKey === 'placeholder' || envMapsKey.includes('placeholder'))
  ? 'AIzaSyCKvKnwuiCfVbgmFgAp_EP17GV9PuGvy5M'
  : envMapsKey;

app.get('/api/geo/config', (req, res) => {
    res.json({ apiKey: GOOGLE_MAPS_KEY });
});

app.get('/api/geo/reverse', async (req, res) => {
    try {
        const lat = parseFloat(req.query.lat || '23.4068');
        const lon = parseFloat(req.query.lon || '88.4992');
        if (GOOGLE_MAPS_KEY) {
            const googleUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&region=in&key=${GOOGLE_MAPS_KEY}`;
            const r = await fetch(googleUrl);
            const data = await r.json();
            if (data.status === 'OK' && data.results && data.results.length > 0) {
                const best = data.results[0];
                const comps = best.address_components || [];
                const pick = (...types) => {
                    for (const t of types) {
                        const hit = comps.find((c) => c.types && c.types.includes(t));
                        if (hit) return hit.long_name;
                    }
                    return undefined;
                };
                return res.json({
                    address: {
                        road: pick('route'),
                        suburb: pick('neighborhood', 'sublocality_level_3', 'sublocality_level_2'),
                        city: pick('locality', 'postal_town', 'sublocality_level_1') || 'Krishnanagar',
                        state: pick('administrative_area_level_1') || 'West Bengal',
                        postcode: pick('postal_code') || '741101',
                        country: pick('country') || 'India',
                    },
                    display_name: best.formatted_address || '',
                    lat: String(lat),
                    lon: String(lon),
                });
            }
        }
        const osmRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`, {
            headers: { 'User-Agent': 'abigengine-site/1.0' }
        });
        const osmData = await osmRes.json();
        res.json(osmData);
    } catch (err) {
        res.status(500).json({ error: 'Reverse geocode failed', message: err.message });
    }
});

app.get('/api/geo/search', async (req, res) => {
    try {
        const query = (req.query.q || '').trim();
        if (query.length < 3) return res.json([]);
        if (GOOGLE_MAPS_KEY) {
            const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Goog-Api-Key': GOOGLE_MAPS_KEY,
                    'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location,places.types',
                },
                body: JSON.stringify({
                    textQuery: query,
                    regionCode: 'IN',
                    pageSize: 5,
                    locationRestriction: {
                        rectangle: {
                            low: { latitude: 21.8, longitude: 87.4 },
                            high: { latitude: 24.6, longitude: 89.4 },
                        },
                    },
                }),
            });
            const data = await response.json();
            if (response.ok && data.places) {
                const results = data.places.map((p) => ({
                    lat: String(p.location?.latitude ?? ''),
                    lon: String(p.location?.longitude ?? ''),
                    display_name: p.formattedAddress ? `${p.displayName?.text || ''}, ${p.formattedAddress}` : (p.displayName?.text || ''),
                    type: p.types?.[0] || 'place',
                }));
                return res.json(results);
            }
        }
        res.json([]);
    } catch (err) {
        res.status(500).json({ error: 'Search failed', message: err.message });
    }
});

app.get('/api/geo/pincode', async (req, res) => {
    try {
        const pincode = (req.query.pincode || '').trim();
        if (!/^\d{6}$/.test(pincode)) return res.status(400).json({ error: 'Invalid pincode' });
        if (GOOGLE_MAPS_KEY) {
            const googleUrl = `https://maps.googleapis.com/maps/api/geocode/json?components=postal_code:${encodeURIComponent(pincode)}|country:IN&key=${GOOGLE_MAPS_KEY}`;
            const r = await fetch(googleUrl);
            const data = await r.json();
            if (data.status === 'OK' && data.results && data.results[0]?.geometry?.location) {
                const loc = data.results[0].geometry.location;
                return res.json({ lat: loc.lat, lon: loc.lng });
            }
        }
        res.status(404).json({ error: 'Pincode not found' });
    } catch (err) {
        res.status(500).json({ error: 'Pincode lookup failed', message: err.message });
    }
});
// ─────────────────────────────────────────────────────────────────────────────

// Serve static files
app.use(express.static(path.resolve(__dirname, ''), {
    maxAge: '1d',
    setHeaders: (res, path) => {
        if (path.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
        } else if (path.match(/\.(jpg|jpeg|png|gif|webp|svg|woff|woff2|ttf)$/)) {
             res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
    }
}));

// Fallback
app.get('*', (req, res) => {
    res.sendFile(path.resolve(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Server is running and listening on http://localhost:${PORT}`);
});
