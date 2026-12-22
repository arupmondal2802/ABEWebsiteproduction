// server.js
import express from 'express';
import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'url';
import fetch from 'node-fetch';

import { createPageTemplate } from './lib/template.js';
import { renderHomePageToString } from './pages/home.js';
import { renderCarWashPageToString } from './pages/carWash.js';
import { renderCarCarePageToString } from './pages/carCare.js';
import { renderPpfCeramicGraphenePageToString } from './pages/ppfCeramicGraphene.js';
import { renderTyreReplacementPageToString } from './pages/tyreReplacement.js';
import { renderBatteryReplacementPageToString } from './pages/batteryReplacement.js';
import { renderServicingPageToString } from './pages/servicing.js';
import { renderDentingPaintingPageToString } from './pages/dentingPainting.js';
import { renderSparePartsPageToString } from './pages/spareParts.js';
import { renderServiceDetailPageToString } from './pages/serviceDetail.js';
import { renderAllServicesPageToString } from './pages/allServices.js';
import { renderAreaLandingPageToString } from './pages/areaLanding.js';
import { slugToTitle, slugify } from './dom-helpers.js';
import { MAIN_BACKEND_URL } from './config.js';
import { normalizeBannersList } from './lib/bannerHelpers.js';
import { HOMEPAGE_BANNERS, OUR_PRODUCTS, PRODUCT_CATEGORIES } from './lib/productsCatalog.js';
import { MAX_BULK_SERVICES_ROWS, normalizeBulkServicePayloadItem } from './lib/csvServices.js';
import { MAX_BULK_CAR_ROWS, normalizeBulkCarPayloadItem } from './lib/csvCarDatabase.js';
import {
    getConfiguredDatabaseUrl,
    fetchAllServicesFromNeon,
    fetchServicesBySegmentFromNeon,
    fetchServiceByIdFromNeon,
    upsertServicesInNeon,
    deleteServiceInNeon,
    fetchProductCategoriesFromNeon,
    createAdminPasswordHash,
    verifyAdminPassword,
    getEffectiveAdminHash,
    setAdminPasswordHashInNeon,
    setPreviewAdminPasswordHash,
    signAdminSessionToken,
    verifyAdminSessionToken,
    extractAdminTokenFromHeaders,
    buildAdminSetCookieHeader,
    buildAdminClearCookieHeader,
    signCustomerSessionToken,
    getVerifiedCustomerFromHeaders,
    isAuthorizedDevManagerCustomer,
    buildCustomerSetCookieHeader,
    buildCustomerClearCookieHeader,
    verifySameOriginHeaders,
    verifyMsg91AccessTokenNode,
    readPreviewStore,
    writePreviewStore,
    ALLOWED_ORDER_STATUSES,
    fetchAllOrdersFromNeon,
    insertOrdersInNeon,
    updateOrderStatusInNeon,
    readPreviewOrders,
    writePreviewOrders,
    fetchUserProfileFromNeon,
    upsertUserProfileInNeon,
    fetchAllCustomersFromNeon,
    upsertPreviewCustomer,
    fetchPreviewCustomersWithCounts,
    recordPageVisitInNeon,
    fetchTrafficAnalyticsFromNeon,
    recordPreviewPageVisit,
    fetchPreviewTrafficAnalytics,
    getConfiguredCrmWebhookApiKey,
    sanitizeEnquiryPayload,
    fetchEnquiriesFromNeon,
    insertEnquiryInNeon,
    readPreviewEnquiries,
    insertPreviewEnquiry,
    buildCarDataTreeFromTables,
    fetchCarDataFromNeon,
    fetchCarBrandsFromNeon,
    fetchCarModelsFromNeon,
    fetchCarVariantsFromNeon,
    saveCarBrandInNeon,
    deleteCarBrandInNeon,
    saveCarModelInNeon,
    deleteCarModelInNeon,
    saveCarVariantInNeon,
    deleteCarVariantInNeon,
    bulkUpsertCarDatabaseInNeon,
    readPreviewCarDb,
    savePreviewCarBrand,
    deletePreviewCarBrand,
    savePreviewCarModel,
    deletePreviewCarModel,
    savePreviewCarVariant,
    deletePreviewCarVariant,
    bulkUpsertPreviewCarDb,
    fetchPpfStudioConfigFromNeon,
    savePpfStudioConfigInNeon,
    deletePpfStudioConfigInNeon,
    readPreviewPpfStudioConfig,
    writePreviewPpfStudioConfig,
    deletePreviewPpfStudioConfig,
} from './lib/neonServicesDb.js';
import { normalizePpfStudioConfig } from './lib/ppfStudioConfig.js';
import { forwardLeadToCrm } from './lib/crmWebhook.js';
import { validateOrderServicingMinCapServer } from './lib/cartRules.js';
import {
    SITE_URL,
    SERVICE_AREAS,
    PRIVATE_NOINDEX_PREFIXES,
    getRouteSeoConfig,
    buildServiceDetailSeo,
} from './lib/seo.js';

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

const NEON_API_URL = process.env.NEON_API_URL || 'https://abigengine.in';

const clearServicesSsrCache = () => {
    for (const key of ssrCache.keys()) {
        if (key.startsWith('getAllServices-') || key.startsWith('getServicesByCategory-')) {
            ssrCache.delete(key);
        }
    }
};

const mergePreviewStoreIntoList = async (list, filterCategory = null) => {
    const { servicesMap, deletedIds } = await readPreviewStore();
    const byId = new Map();
    for (const item of (list || [])) {
        if (!item?.id || deletedIds.has(item.id)) continue;
        byId.set(item.id, item);
    }
    for (const [id, item] of servicesMap.entries()) {
        if (deletedIds.has(id)) continue;
        if (filterCategory && String(item.segment || '').trim().toLowerCase() !== String(filterCategory).trim().toLowerCase()) {
            byId.delete(id);
            continue;
        }
        byId.set(id, item);
    }
    return Array.from(byId.values());
};

const toExpressWireService = (s) => ({
    id: s.id,
    segment: s.segment || '',
    productCategoryId: s.productCategoryId ?? null,
    title: s.title || '',
    description: s.description || '',
    tagline: s.tagline || '',
    estimatedTime: s.estimatedTime || '',
    promoText: s.promoText || '',
    price: s.price !== undefined && s.price !== null ? String(s.price) : null,
    mrp: s.mrp ?? null,
    sizePricing: s.sizePricing ?? null,
    imageUrls: Array.isArray(s.imageUrls) ? s.imageUrls : [],
    galleryUrls: Array.isArray(s.galleryUrls) ? s.galleryUrls : [],
    features: Array.isArray(s.features) ? s.features : [],
    includedFeatures: Array.isArray(s.includedFeatures) ? s.includedFeatures : [],
    specifications: s.specifications || {},
    addons: Array.isArray(s.addons) ? s.addons : [],
    isAddon: !!s.isAddon,
    comparisonTable: s.comparisonTable ?? null,
    faqs: s.faqs ?? null,
    tyreBrand: s.tyre_brand ?? s.tyreBrand ?? null,
    tyreModel: s.tyre_model ?? s.tyreModel ?? null,
    tyreWidth: s.tyre_width ?? s.tyreWidth ?? null,
    tyreProfile: s.tyre_profile ?? s.tyreProfile ?? null,
    tyreRadius: s.tyre_radius ?? s.tyreRadius ?? null,
    tyreLoadIndex: s.tyre_loadIndex ?? s.tyreLoadIndex ?? null,
    tyreSpeedRating: s.tyre_speedRating ?? s.tyreSpeedRating ?? null,
});

const fetchFromApi = async (action, params = {}) => {
    const dbUrl = getConfiguredDatabaseUrl();
    if (dbUrl) {
        if (action === 'getAllServices') {
            const services = await fetchAllServicesFromNeon(dbUrl);
            return { status: 'success', services };
        }
        if (action === 'getServicesByCategory' && params.category) {
            const services = await fetchServicesBySegmentFromNeon(dbUrl, params.category);
            return { status: 'success', services };
        }
        if (action === 'getCarData') {
            const carData = await fetchCarDataFromNeon(dbUrl);
            return { status: 'success', carData };
        }
    }

    const cacheKey = `${action}-${JSON.stringify(params)}`;
    if (ssrCache.has(cacheKey)) {
        const cached = ssrCache.get(cacheKey);
        if (Date.now() - cached.timestamp < CACHE_TTL_MS) {
            console.log(`[SSR Cache] HIT for ${cacheKey}`);
            return cached.data;
        }
    }
    console.log(`[SSR Cache] MISS for ${cacheKey}`);

    let neonEndpoint = null;
    if (action === 'getHomepageData') {
        neonEndpoint = `${NEON_API_URL}/api/content/homepage`;
    } else if (action === 'getAllServices') {
        neonEndpoint = `${NEON_API_URL}/api/content/services`;
    } else if (action === 'getServicesByCategory' && params.category) {
        neonEndpoint = `${NEON_API_URL}/api/content/services?category=${encodeURIComponent(params.category)}`;
    } else if (action === 'getCarData') {
        neonEndpoint = `${NEON_API_URL}/api/content/car-data`;
    } else if (action === 'getReviews') {
        neonEndpoint = `${NEON_API_URL}/api/user-data/reviews`;
    }

    if (neonEndpoint) {
        try {
            const neonRes = await fetch(neonEndpoint);
            if (neonRes.ok) {
                const neonData = await neonRes.json();
                if (neonData && neonData.status === 'success') {
                    if (action === 'getAllServices') {
                        neonData.services = await mergePreviewStoreIntoList(neonData.services || []);
                    } else if (action === 'getServicesByCategory') {
                        neonData.services = await mergePreviewStoreIntoList(neonData.services || [], params.category);
                    }
                    ssrCache.set(cacheKey, { timestamp: Date.now(), data: neonData });
                    return neonData;
                }
            }
        } catch (err) {
            console.warn(`[SSR] Neon API fetch failed for ${action}, falling back:`, err.message);
        }
    }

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
    if (action === 'getAllServices') {
        data.services = await mergePreviewStoreIntoList(data.services || []);
    } else if (action === 'getServicesByCategory') {
        data.services = await mergePreviewStoreIntoList(data.services || [], params.category);
    }

    ssrCache.set(cacheKey, { timestamp: Date.now(), data });
    return data;
};

// Serve robots.txt
app.get('/robots.txt', (req, res) => {
    res.type('text/plain');
    res.send([
        'User-agent: *',
        'Allow: /',
        ...PRIVATE_NOINDEX_PREFIXES.map((prefix) => `Disallow: ${prefix}`),
        `Sitemap: ${SITE_URL}/sitemap.xml`,
        ''
    ].join('\n'));
});

// Serve sitemap.xml
app.get('/sitemap.xml', async (req, res) => {
    const today = new Date().toISOString().split('T')[0];
    const urlMap = new Map();
    const addUrl = (routePath, priority = '0.8', changefreq = 'weekly', lastmod = today) => {
        const clean = routePath === '/' ? '/' : `/${String(routePath).replace(/^\/+/, '')}`;
        if (!urlMap.has(clean)) {
            urlMap.set(clean, { loc: `${SITE_URL}${clean}`, priority, changefreq, lastmod });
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

    SERVICE_AREAS.forEach((area) => addUrl(`/areas/${area.slug}`, '0.9', 'weekly', today));

    try {
        const { services = [] } = await fetchFromApi('getAllServices');
        services.forEach((service) => {
            if (!service?.segment || !service?.title) return;
            const segSlug = slugify(service.segment);
            const svcSlug = service.slug || slugify(service.title);
            if (segSlug && svcSlug) addUrl(`/services/${segSlug}/${svcSlug}`, '0.8', 'weekly', today);
        });
    } catch (error) {
        console.warn('Sitemap services fetch failed, using static catalog:', error.message);
        OUR_PRODUCTS.forEach((service) => {
            const segSlug = slugify(service.segment);
            const svcSlug = service.slug || slugify(service.title);
            if (segSlug && svcSlug) addUrl(`/services/${segSlug}/${svcSlug}`, '0.8', 'weekly', today);
        });
    }

    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Array.from(urlMap.values()).map((u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

    res.header('Content-Type', 'application/xml');
    res.send(sitemap);
});

// SSR route for the homepage
app.get('/', async (req, res) => {
    try {
        const homepageData = await fetchFromApi('getHomepageData');
        const dbBanners = normalizeBannersList(homepageData.banners || []);
        homepageData.banners = (HOMEPAGE_BANNERS && HOMEPAGE_BANNERS.length > 0)
            ? HOMEPAGE_BANNERS
            : dbBanners;
        const seo = getRouteSeoConfig('/', SITE_URL);
        const pageContent = renderHomePageToString(homepageData);
        const fullHtml = createPageTemplate({
            title: seo.title,
            description: seo.description,
            content: pageContent,
            initialState: homepageData,
            canonicalUrl: `${SITE_URL}/`,
            imageUrl: seo.imageUrl,
            structuredData: seo.structuredData,
            robots: seo.robots,
        });
        res.send(fullHtml);
    } catch (error) {
        console.error('SSR Error (Homepage):', error);
        res.status(200).sendFile(path.resolve(__dirname, 'index.html'));
    }
});

// SSR route for About Us
app.get('/about-us', (req, res) => {
    const seo = getRouteSeoConfig('/about-us', SITE_URL);
    const fullHtml = createPageTemplate({
        title: seo.title,
        description: seo.description,
        content: '<div id="home-content" class="hidden"></div><div id="about-us-content"></div>',
        canonicalUrl: `${SITE_URL}/about-us`,
        imageUrl: seo.imageUrl,
        structuredData: seo.structuredData,
        robots: seo.robots,
    });
    res.send(fullHtml);
});

// SSR routes for Serviceable Areas
app.get('/areas/:citySlug?', (req, res) => {
    const citySlug = (req.params.citySlug || '').toLowerCase();
    const matchedArea = SERVICE_AREAS.find((a) => a.slug === citySlug);
    const routePath = matchedArea ? `/areas/${matchedArea.slug}` : '/areas';
    const seo = getRouteSeoConfig(routePath, SITE_URL);
    const areaHtml = renderAreaLandingPageToString(citySlug);
    const fullHtml = createPageTemplate({
        title: seo.title,
        description: seo.description,
        content: `<div id="home-content" class="hidden"></div><div id="areas-content" class="service-page-container">${areaHtml}</div>`,
        canonicalUrl: `${SITE_URL}${seo.canonicalPath}`,
        imageUrl: seo.imageUrl,
        structuredData: seo.structuredData,
        robots: seo.robots,
    });
    res.send(fullHtml);
});

// SSR route for All Services overview
app.get('/services', async (req, res) => {
    try {
        const { services } = await fetchFromApi('getAllServices');
        const seo = getRouteSeoConfig('/services', SITE_URL);
        const pageContent = `<div id="all-services-content" class="service-page-container">${renderAllServicesPageToString({ services })}</div>`;
        const fullHtml = createPageTemplate({
            title: seo.title,
            description: seo.description,
            content: pageContent,
            initialState: { services },
            canonicalUrl: `${SITE_URL}/services`,
            imageUrl: seo.imageUrl,
            structuredData: seo.structuredData,
            robots: seo.robots,
        });
        res.send(fullHtml);
    } catch (error) {
        console.error('SSR Error (/services):', error);
        res.status(200).sendFile(path.resolve(__dirname, 'index.html'));
    }
});

// SSR route for all service pages
app.get('/services/:categorySlug/:serviceSlug?', async (req, res) => {
    try {
        const { categorySlug, serviceSlug } = req.params;
        const categoryName = categorySlug === 'denting-painting' ? 'Denting & Painting' : slugToTitle(categorySlug);
        let pageContent = '', initialState = {};
        let seo = getRouteSeoConfig(req.originalUrl || req.path, SITE_URL);
        let canonicalUrl = `${SITE_URL}${seo.canonicalPath}`;

        if (categorySlug === 'spare-parts' && !serviceSlug) {
            pageContent = `<div id="home-content" class="hidden"></div><div id="spare-parts-content" class="service-page-container">${renderSparePartsPageToString()}</div>`;
        } else if (serviceSlug) {
            const [{ services = [] }, reviewsPayload] = await Promise.all([
                fetchFromApi('getAllServices'),
                fetchFromApi('getReviews').catch(() => ({ reviews: [] })),
            ]);
            const service = services.find((s) => slugify(s.segment) === categorySlug && (s.slug || slugify(s.title)) === serviceSlug);
            if (!service) return res.status(404).sendFile(path.resolve(__dirname, 'index.html'));
            const normalizedService = { ...service, slug: service.slug || slugify(service.title) };
            const serviceReviews = (reviewsPayload.reviews || []).filter((r) => r.serviceId === normalizedService.id);
            seo = buildServiceDetailSeo(normalizedService, serviceReviews, SITE_URL);
            canonicalUrl = `${SITE_URL}${seo.canonicalPath}`;
            pageContent = renderServiceDetailPageToString(normalizedService, serviceReviews);
            initialState = { services: [normalizedService], reviews: serviceReviews };
        } else if (categorySlug === 'ppf-ceramic-graphene' && !serviceSlug) {
            const dbUrl = getConfiguredDatabaseUrl();
            const [ppfRes, carCareRes, studioCfgPayload] = await Promise.all([
                fetchFromApi('getServicesByCategory', { category: 'PPF Ceramic Graphene' }).catch(() => ({ services: [] })),
                fetchFromApi('getServicesByCategory', { category: 'Car Care' }).catch(() => ({ services: [] })),
                (dbUrl ? fetchPpfStudioConfigFromNeon(dbUrl) : readPreviewPpfStudioConfig()).catch(() => ({
                    config: normalizePpfStudioConfig(null),
                    isCustom: false,
                })),
            ]);
            const seenIds = new Set();
            const mergedServices = [...(ppfRes?.services || []), ...(carCareRes?.services || [])].filter((svc) => {
                const key = svc?.id || svc?.title;
                if (!key || seenIds.has(key)) return false;
                seenIds.add(key);
                return true;
            });
            const ppfStudioConfig = normalizePpfStudioConfig(studioCfgPayload?.config || null);
            initialState = { services: mergedServices, ppfStudioConfig };
            pageContent = `<div id="home-content" class="hidden"></div><div id="ppf-ceramic-graphene-content" class="service-page-container ppf-page-shell">${renderPpfCeramicGraphenePageToString({ services: mergedServices, ppfStudioConfig })}</div>`;
        } else if (categorySlug === 'our-products') {
            const { services = OUR_PRODUCTS } = await fetchFromApi('getServicesByCategory', { category: 'Our Products' }).catch(() => ({ services: OUR_PRODUCTS }));
            initialState = { services };
            pageContent = `<div id="home-content" class="hidden"></div><div id="our-products-content" class="service-page-container"></div>`;
        } else {
            const { services } = await fetchFromApi('getServicesByCategory', { category: categoryName });
            const data = { services };
            initialState = { services };

            switch (categorySlug) {
                case 'car-wash': pageContent = renderCarWashPageToString(data); break;
                case 'car-care': pageContent = renderCarCarePageToString(data); break;
                case 'tyre-replacement': pageContent = renderTyreReplacementPageToString(data); break;
                case 'battery-replacement': pageContent = renderBatteryReplacementPageToString(data); break;
                case 'servicing': pageContent = renderServicingPageToString(data); break;
                case 'denting-painting': pageContent = renderDentingPaintingPageToString(data); break;
                default: return res.status(404).sendFile(path.resolve(__dirname, 'index.html'));
            }
        }
        const fullHtml = createPageTemplate({
            title: seo.title,
            description: seo.description,
            content: pageContent,
            initialState,
            canonicalUrl,
            imageUrl: seo.imageUrl,
            structuredData: seo.structuredData,
            robots: seo.robots,
        });
        res.send(fullHtml);
    } catch (error) {
        console.error(`SSR Error (${req.path}):`, error);
        res.status(200).sendFile(path.resolve(__dirname, 'index.html'));
    }
});

// ── JSON API Middleware, Admin Auth, Services Neon DB & Razorpay ────────────
app.use(express.json({ limit: '5mb' }));

const isExpressSecure = (req) =>
    req.secure || String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';

const requireExpressAdmin = (req, res, next) => {
    const dbUrl = getConfiguredDatabaseUrl();
    if (!dbUrl) return next();
    const token = extractAdminTokenFromHeaders(req.headers);
    if (!verifyAdminSessionToken(token)) {
        return res.status(401).json({ status: 'error', message: 'Admin authentication required.' });
    }
    next();
};

app.get('/api/admin/me', async (req, res) => {
    const dbUrl = getConfiguredDatabaseUrl();
    const customerPayload = getVerifiedCustomerFromHeaders(req.headers);
    const devManagerEligible = isAuthorizedDevManagerCustomer(customerPayload);
    if (!dbUrl) {
        return res.json({ status: 'success', authenticated: true, storage: 'preview-cache', needsSetup: false, devManagerEligible });
    }
    const token = extractAdminTokenFromHeaders(req.headers);
    if (verifyAdminSessionToken(token)) {
        return res.json({ status: 'success', authenticated: true, storage: 'neon', needsSetup: false, devManagerEligible });
    }
    const storedHash = await getEffectiveAdminHash(dbUrl);
    return res.status(401).json({
        status: 'error',
        authenticated: false,
        storage: 'neon',
        needsSetup: !storedHash,
        devManagerEligible,
        message: storedHash ? 'Authentication required.' : 'Set an initial admin password.',
    });
});

app.post('/api/admin/setup', async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return res.status(400).json({ status: 'error', message: 'Setup requires DATABASE_URL.' });
        const existingHash = await getEffectiveAdminHash(dbUrl);
        if (existingHash) return res.status(403).json({ status: 'error', message: 'Admin password is already configured.' });
        const pw = String(req.body?.password || '');
        if (pw.length < 8 || pw.length > 128) return res.status(400).json({ status: 'error', message: 'Password must be between 8 and 128 characters.' });
        const newHash = await createAdminPasswordHash(pw);
        await setAdminPasswordHashInNeon(dbUrl, newHash);
        const token = signAdminSessionToken();
        res.setHeader('Set-Cookie', buildAdminSetCookieHeader(token, isExpressSecure(req)));
        res.json({ status: 'success', token, storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/admin/login', async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return res.json({ status: 'success', storage: 'preview-cache' });
        const pw = String(req.body?.password || '');
        const storedHash = await getEffectiveAdminHash(dbUrl);
        if (!pw || !storedHash || !(await verifyAdminPassword(pw, storedHash))) {
            return res.status(401).json({ status: 'error', message: 'Incorrect password.' });
        }
        const token = signAdminSessionToken();
        res.setHeader('Set-Cookie', buildAdminSetCookieHeader(token, isExpressSecure(req)));
        res.json({ status: 'success', token, storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/admin/logout', (req, res) => {
    res.setHeader('Set-Cookie', buildAdminClearCookieHeader(isExpressSecure(req)));
    res.json({ status: 'success' });
});

app.post('/api/admin/change-password', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return res.json({ status: 'success', message: 'Preview mode — password not persisted without DATABASE_URL.' });
        const currentPassword = String(req.body?.currentPassword || '');
        const newPassword = String(req.body?.newPassword || '');
        if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
            return res.status(400).json({ status: 'error', message: 'Current password and an 8-128 char new password are required.' });
        }
        const storedHash = await getEffectiveAdminHash(dbUrl);
        if (!storedHash || !(await verifyAdminPassword(currentPassword, storedHash))) {
            return res.status(400).json({ status: 'error', message: 'Current password is incorrect.' });
        }
        const newHash = await createAdminPasswordHash(newPassword);
        await setAdminPasswordHashInNeon(dbUrl, newHash);
        res.json({ status: 'success', message: 'Password updated successfully.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/admin/reset-password-hash', async (req, res) => {
    try {
        if (!verifySameOriginHeaders(req.headers)) {
            return res.status(403).json({ status: 'error', message: 'Invalid request origin.' });
        }
        const customerPayload = getVerifiedCustomerFromHeaders(req.headers);
        if (!customerPayload) {
            return res.status(401).json({ status: 'error', message: 'Verified customer login required.' });
        }
        if (!isAuthorizedDevManagerCustomer(customerPayload)) {
            return res.status(403).json({ status: 'error', message: 'Restricted exclusively to Development Manager Arup Mondal.' });
        }
        const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
        if (newPassword.length < 8 || newPassword.length > 128) {
            return res.status(400).json({ status: 'error', message: 'New password must be between 8 and 128 characters.' });
        }
        const newHash = await createAdminPasswordHash(newPassword);
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            await setAdminPasswordHashInNeon(dbUrl, newHash);
        } else {
            await setPreviewAdminPasswordHash(newHash);
        }
        const token = signAdminSessionToken();
        res.setHeader('Set-Cookie', buildAdminSetCookieHeader(token, isExpressSecure(req)));
        res.json({
            status: 'success',
            token,
            storage: dbUrl ? 'neon' : 'preview-cache',
            message: dbUrl
                ? 'Admin password hash reset successfully in Neon PostgreSQL.'
                : 'Admin password hash reset in preview storage.',
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/auth/verify-otp', async (req, res) => {
    try {
        const accessToken = String(req.body?.accessToken || '').trim();
        if (!accessToken) {
            return res.status(400).json({ status: 'error', message: 'accessToken is required.' });
        }
        const { mobile: verifiedMobile, status, reason } = await verifyMsg91AccessTokenNode(accessToken);
        if (!verifiedMobile) {
            return res.status(status || 401).json({ status: 'error', message: reason || 'OTP verification failed.' });
        }
        const token = signCustomerSessionToken(verifiedMobile);
        res.setHeader('Set-Cookie', buildCustomerSetCookieHeader(token, isExpressSecure(req)));
        res.json({ status: 'success', mobile: verifiedMobile });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/auth/logout', (req, res) => {
    res.setHeader('Set-Cookie', buildCustomerClearCookieHeader(isExpressSecure(req)));
    res.json({ status: 'success' });
});

app.get('/api/content/product-categories', async (req, res) => {
    const dbUrl = getConfiguredDatabaseUrl();
    if (dbUrl) {
        try {
            const productCategories = await fetchProductCategoriesFromNeon(dbUrl);
            return res.json({ status: 'success', productCategories, storage: 'neon' });
        } catch (err) {
            console.warn('[Express] product-categories Neon read failed:', err.message);
        }
    }
    res.json({ status: 'success', productCategories: PRODUCT_CATEGORIES });
});

app.get('/api/content/ppf-studio-config', async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const payload = await fetchPpfStudioConfigFromNeon(dbUrl).catch(() => ({
                config: normalizePpfStudioConfig(null),
                isCustom: false,
                updatedAt: null,
            }));
            return res.json({ status: 'success', ...payload, storage: 'neon' });
        }
        const preview = await readPreviewPpfStudioConfig();
        res.json({ status: 'success', ...preview, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

const handleExpressSavePpfStudioConfig = async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        const incoming = req.body?.config ?? req.body;
        if (dbUrl) {
            const saved = await savePpfStudioConfigInNeon(dbUrl, incoming);
            return res.json({ status: 'success', message: 'PPF Studio configuration saved.', ...saved, storage: 'neon' });
        }
        const saved = await writePreviewPpfStudioConfig(incoming);
        res.json({ status: 'success', message: 'PPF Studio configuration saved in preview storage.', ...saved, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

app.put('/api/content/ppf-studio-config', requireExpressAdmin, handleExpressSavePpfStudioConfig);
app.post('/api/content/ppf-studio-config', requireExpressAdmin, handleExpressSavePpfStudioConfig);

app.delete('/api/content/ppf-studio-config', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        const resetRes = dbUrl
            ? await deletePpfStudioConfigInNeon(dbUrl)
            : await deletePreviewPpfStudioConfig();
        res.json({
            status: 'success',
            message: 'PPF Studio configuration reset to defaults.',
            ...resetRes,
            storage: dbUrl ? 'neon' : 'preview-cache',
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/content/services', async (req, res) => {
    try {
        const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
        const catLower = category.toLowerCase();
        const dbUrl = getConfiguredDatabaseUrl();

        if (dbUrl) {
            const activeCategories = await fetchProductCategoriesFromNeon(dbUrl).catch(() => PRODUCT_CATEGORIES);
            const matchedCat = catLower
                ? activeCategories.find((c) => c.name.toLowerCase() === catLower || c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') === catLower)
                : null;
            if (matchedCat) {
                const prodServices = await fetchServicesBySegmentFromNeon(dbUrl, 'Our Products');
                return res.json({ status: 'success', services: prodServices.filter((p) => p.productCategoryId === matchedCat.id), storage: 'neon' });
            }
            const services = category
                ? await fetchServicesBySegmentFromNeon(dbUrl, category)
                : await fetchAllServicesFromNeon(dbUrl);
            return res.json({ status: 'success', services, storage: 'neon' });
        }

        const data = category
            ? await fetchFromApi('getServicesByCategory', { category }).catch(() => ({ services: catLower === 'our products' ? OUR_PRODUCTS : [] }))
            : await fetchFromApi('getAllServices').catch(() => ({ services: OUR_PRODUCTS }));
        const baseList = !category
            ? [...(data.services || []), ...OUR_PRODUCTS.filter((p) => !(data.services || []).some((s) => s.id === p.id))]
            : (data.services || []);
        const merged = await mergePreviewStoreIntoList(baseList, category || null);
        res.json({ status: 'success', services: merged, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/content/services/:id', async (req, res) => {
    try {
        const id = req.params.id;
        if (!id || id === 'bulk') return res.status(404).json({ status: 'error', message: 'Not found.' });
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const service = await fetchServiceByIdFromNeon(dbUrl, id);
            if (!service) return res.status(404).json({ status: 'error', message: `Service ${id} not found.` });
            return res.json({ status: 'success', service, storage: 'neon' });
        }
        const { services = [] } = await fetchFromApi('getAllServices').catch(() => ({ services: OUR_PRODUCTS }));
        const merged = await mergePreviewStoreIntoList([...services, ...OUR_PRODUCTS]);
        const matched = merged.find((s) => s.id === id);
        if (!matched) return res.status(404).json({ status: 'error', message: `Service ${id} not found.` });
        res.json({ status: 'success', service: matched, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/content/services/bulk', requireExpressAdmin, async (req, res) => {
    try {
        const incoming = req.body?.services;
        if (!Array.isArray(incoming) || incoming.length === 0) {
            return res.status(400).json({ status: 'error', message: 'services array must contain at least one item.' });
        }
        if (incoming.length > MAX_BULK_SERVICES_ROWS) {
            return res.status(400).json({ status: 'error', message: `Bulk upload is limited to ${MAX_BULK_SERVICES_ROWS} services per request.` });
        }
        const validationErrors = [];
        const normalizedItems = [];
        incoming.forEach((item, idx) => {
            const resItem = normalizeBulkServicePayloadItem(item, idx);
            if (!resItem.ok) validationErrors.push(resItem.error);
            else normalizedItems.push(resItem.service);
        });
        if (validationErrors.length > 0) {
            return res.status(400).json({ status: 'error', message: validationErrors[0], errors: validationErrors.slice(0, 20) });
        }

        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const ids = await upsertServicesInNeon(dbUrl, normalizedItems);
            clearServicesSsrCache();
            return res.json({
                status: 'success',
                message: `Saved ${ids.length} service(s) to Neon PostgreSQL.`,
                savedCount: ids.length,
                ids,
                storage: 'neon',
            });
        }

        const { servicesMap, deletedIds } = await readPreviewStore();
        const ids = [];
        for (const svc of normalizedItems) {
            deletedIds.delete(svc.id);
            servicesMap.set(svc.id, toExpressWireService(svc));
            ids.push(svc.id);
        }
        await writePreviewStore(servicesMap, deletedIds);
        clearServicesSsrCache();
        res.json({
            status: 'success',
            message: `Saved ${ids.length} service(s) to preview storage.`,
            savedCount: ids.length,
            ids,
            storage: 'preview-cache',
            warning: 'DATABASE_URL is not configured in Secrets yet — saved to local preview storage only.',
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.put('/api/content/services/:id', requireExpressAdmin, async (req, res) => {
    try {
        const id = req.params.id;
        if (!id || id === 'bulk') return res.status(400).json({ status: 'error', message: 'Invalid service id.' });
        const resItem = normalizeBulkServicePayloadItem({ ...req.body, id }, 0);
        if (!resItem.ok) return res.status(400).json({ status: 'error', message: resItem.error });

        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            await upsertServicesInNeon(dbUrl, [resItem.service]);
            clearServicesSsrCache();
            return res.json({ status: 'success', message: 'Service saved to Neon PostgreSQL.', storage: 'neon' });
        }
        const { servicesMap, deletedIds } = await readPreviewStore();
        deletedIds.delete(id);
        servicesMap.set(id, toExpressWireService(resItem.service));
        await writePreviewStore(servicesMap, deletedIds);
        clearServicesSsrCache();
        res.json({ status: 'success', message: 'Service saved successfully.', storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/content/services/:id', requireExpressAdmin, async (req, res) => {
    try {
        const id = req.params.id;
        if (!id || id === 'bulk') return res.status(400).json({ status: 'error', message: 'Invalid service id.' });
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const deleted = await deleteServiceInNeon(dbUrl, id);
            clearServicesSsrCache();
            if (!deleted) return res.status(404).json({ status: 'error', message: `Service ${id} not found.` });
            return res.json({ status: 'success', message: 'Service deleted from Neon PostgreSQL.', storage: 'neon' });
        }
        const { servicesMap, deletedIds } = await readPreviewStore();
        servicesMap.delete(id);
        deletedIds.add(id);
        await writePreviewStore(servicesMap, deletedIds);
        clearServicesSsrCache();
        res.json({ status: 'success', message: 'Service deleted successfully.', storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

const fetchExpressSeedCarData = async () => {
    try {
        const neonRes = await fetch(`${NEON_API_URL}/api/content/car-data`);
        if (neonRes.ok) {
            const neonJson = await neonRes.json();
            if (neonJson?.status === 'success' && Array.isArray(neonJson.carData)) return neonJson.carData;
        }
    } catch (_) {}
    try {
        const url = new URL(MAIN_BACKEND_URL);
        url.searchParams.append('action', 'getCarData');
        const r = await fetch(url.toString());
        const json = await r.json();
        return Array.isArray(json?.carData) ? json.carData : [];
    } catch (_) {
        return [];
    }
};

app.get('/api/content/car-data', async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const carData = await fetchCarDataFromNeon(dbUrl);
            return res.json({ status: 'success', carData, storage: 'neon' });
        }
        const preview = await readPreviewCarDb(fetchExpressSeedCarData);
        const carData = buildCarDataTreeFromTables(preview.carBrands, preview.carModels, preview.carVariants);
        res.json({ status: 'success', carData, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

const sendNeonCarConfigError = (res) =>
    res.status(503).json({
        status: 'error',
        code: 'NEON_DATABASE_NOT_CONFIGURED',
        storage: 'preview-cache',
        message: 'Neon PostgreSQL (DATABASE_URL) is not configured on this server. Car database uploads cannot be saved permanently without DATABASE_URL — please add your Neon connection string in Secrets (DATABASE_URL).',
    });

app.post('/api/content/car-database/bulk', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);

        const incoming = req.body?.rows;
        if (!Array.isArray(incoming) || incoming.length === 0) {
            return res.status(400).json({ status: 'error', message: 'rows array must contain at least one car entry.' });
        }
        if (incoming.length > MAX_BULK_CAR_ROWS) {
            return res.status(400).json({ status: 'error', message: `Bulk upload is limited to ${MAX_BULK_CAR_ROWS} rows per request.` });
        }
        const validationErrors = [];
        const normalizedEntries = [];
        incoming.forEach((item, idx) => {
            const resItem = normalizeBulkCarPayloadItem(item, idx);
            if (!resItem.ok) validationErrors.push(resItem.error);
            else normalizedEntries.push(resItem.entry);
        });
        if (validationErrors.length > 0) {
            return res.status(400).json({ status: 'error', message: validationErrors[0], errors: validationErrors.slice(0, 20) });
        }

        const stats = await bulkUpsertCarDatabaseInNeon(dbUrl, normalizedEntries);
        ssrCache.delete('getCarData-{}');
        return res.json({
            status: 'success',
            message: `Processed ${normalizedEntries.length} car row(s) permanently in Neon PostgreSQL.`,
            savedCount: normalizedEntries.length,
            stats,
            storage: 'neon',
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/content/car-brands', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) return res.json({ status: 'success', carBrands: await fetchCarBrandsFromNeon(dbUrl), storage: 'neon' });
        const preview = await readPreviewCarDb(fetchExpressSeedCarData);
        res.json({ status: 'success', carBrands: preview.carBrands, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/content/car-brands', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);
        const id = await saveCarBrandInNeon(dbUrl, req.body || {}, null);
        ssrCache.delete('getCarData-{}');
        res.json({ status: 'success', message: 'Car brand created permanently in Neon.', id, storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.put('/api/content/car-brands/:id', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);
        const id = await saveCarBrandInNeon(dbUrl, req.body || {}, req.params.id);
        ssrCache.delete('getCarData-{}');
        if (!id) return res.status(404).json({ status: 'error', message: 'Car brand not found.' });
        res.json({ status: 'success', message: 'Car brand updated permanently in Neon.', id, storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/content/car-brands/:id', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);
        const deleted = await deleteCarBrandInNeon(dbUrl, req.params.id);
        ssrCache.delete('getCarData-{}');
        if (!deleted) return res.status(404).json({ status: 'error', message: 'Car brand not found.' });
        res.json({ status: 'success', message: 'Car brand deleted from Neon.', storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/content/car-models', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) return res.json({ status: 'success', carModels: await fetchCarModelsFromNeon(dbUrl), storage: 'neon' });
        const preview = await readPreviewCarDb(fetchExpressSeedCarData);
        res.json({ status: 'success', carModels: preview.carModels, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/content/car-models', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);
        const id = await saveCarModelInNeon(dbUrl, req.body || {}, null);
        ssrCache.delete('getCarData-{}');
        res.json({ status: 'success', message: 'Car model created permanently in Neon.', id, storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.put('/api/content/car-models/:id', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);
        const id = await saveCarModelInNeon(dbUrl, req.body || {}, req.params.id);
        ssrCache.delete('getCarData-{}');
        if (!id) return res.status(404).json({ status: 'error', message: 'Car model not found.' });
        res.json({ status: 'success', message: 'Car model updated permanently in Neon.', id, storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/content/car-models/:id', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);
        const deleted = await deleteCarModelInNeon(dbUrl, req.params.id);
        ssrCache.delete('getCarData-{}');
        if (!deleted) return res.status(404).json({ status: 'error', message: 'Car model not found.' });
        res.json({ status: 'success', message: 'Car model deleted from Neon.', storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/content/car-variants', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) return res.json({ status: 'success', carVariants: await fetchCarVariantsFromNeon(dbUrl), storage: 'neon' });
        const preview = await readPreviewCarDb(fetchExpressSeedCarData);
        res.json({ status: 'success', carVariants: preview.carVariants, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/content/car-variants', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);
        const id = await saveCarVariantInNeon(dbUrl, req.body || {}, null);
        ssrCache.delete('getCarData-{}');
        res.json({ status: 'success', message: 'Car variant created permanently in Neon.', id, storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.put('/api/content/car-variants/:id', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);
        const id = await saveCarVariantInNeon(dbUrl, req.body || {}, req.params.id);
        ssrCache.delete('getCarData-{}');
        if (!id) return res.status(404).json({ status: 'error', message: 'Car variant not found.' });
        res.json({ status: 'success', message: 'Car variant updated permanently in Neon.', id, storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/content/car-variants/:id', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (!dbUrl) return sendNeonCarConfigError(res);
        const deleted = await deleteCarVariantInNeon(dbUrl, req.params.id);
        ssrCache.delete('getCarData-{}');
        if (!deleted) return res.status(404).json({ status: 'error', message: 'Car variant not found.' });
        res.json({ status: 'success', message: 'Car variant deleted from Neon.', storage: 'neon' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/user-data/orders', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const orders = await fetchAllOrdersFromNeon(dbUrl);
            return res.json({ status: 'success', orders, storage: 'neon' });
        }
        const orders = await readPreviewOrders();
        res.json({ status: 'success', orders, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/user-data/orders', async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        const verifiedCustomer = getVerifiedCustomerFromHeaders(req.headers);
        if (dbUrl && !verifiedCustomer?.mobile) {
            return res.status(401).json({ status: 'error', message: 'Login required to place an order.' });
        }
        const rawItems = Array.isArray(req.body) ? req.body : [req.body];
        const filteredRaw = rawItems.filter(Boolean);
        const batchOrderId = String(filteredRaw.find((r) => r?.orderId)?.orderId || `ABE-${Date.now()}`).trim();
        const items = filteredRaw.map((raw) => ({
            orderId: String(raw.orderId || batchOrderId).trim() || batchOrderId,
            userId: verifiedCustomer?.mobile || String(raw.userId || raw.userMobile || '').replace(/\D/g, '').slice(-10),
            userName: String(raw.userName || '').trim(),
            orderDate: raw.orderDate || new Date().toISOString(),
            totalAmount: Number(raw.totalAmount) || 0,
            paymentMethod: String(raw.paymentMethod || '').trim(),
            razorpayPaymentId: String(raw.razorpayPaymentId || '').trim(),
            status: ALLOWED_ORDER_STATUSES.includes(String(raw.status || '').trim())
                ? String(raw.status).trim()
                : (raw.paymentMethod === 'Pay Online' ? 'Paid' : 'Placed'),
            shippingAddress: String(raw.shippingAddress || '').trim(),
            serviceTypes: String(raw.serviceTypes || '').trim(),
            itemName: String(raw.itemName || '').trim(),
            itemThumbnailSrc: String(raw.itemThumbnailSrc || '').trim(),
            itemQuantity: Math.max(1, Number(raw.itemQuantity) || 1),
            bookingDate: String(raw.bookingDate || '').trim(),
            bookingTime: String(raw.bookingTime || '').trim(),
            hubId: String(raw.hubId || '').trim(),
            itemPrice: Number(raw.itemPrice) || 0,
            itemAddons: Array.isArray(raw.itemAddons)
                ? raw.itemAddons
                : (() => {
                    try {
                        const parsed = JSON.parse(raw.itemAddons || '[]');
                        return Array.isArray(parsed) ? parsed : [];
                    } catch {
                        return [];
                    }
                })(),
            car_brand: String(raw.car_brand || '').trim(),
            car_model: String(raw.car_model || '').trim(),
            car_version: String(raw.car_version || '').trim(),
            car_tag: String(raw.car_tag || '').trim(),
            car_reg_no: String(raw.car_reg_no || '').trim(),
            car_colour: String(raw.car_colour || '').trim(),
        }));
        if (items.length === 0) {
            return res.status(400).json({ status: 'error', message: 'Order payload must include at least one item.' });
        }
        const catalogServices = dbUrl
            ? await fetchAllServicesFromNeon(dbUrl).catch(() => [])
            : await (async () => {
                const { services = [] } = await fetchFromApi('getAllServices').catch(() => ({ services: OUR_PRODUCTS }));
                return mergePreviewStoreIntoList([...services, ...OUR_PRODUCTS]);
            })();
        const servicingCapCheck = validateOrderServicingMinCapServer(filteredRaw, catalogServices);
        if (!servicingCapCheck.valid) {
            return res.status(400).json({ status: 'error', message: servicingCapCheck.message });
        }
        if (dbUrl) {
            await insertOrdersInNeon(dbUrl, items);
            return res.json({ status: 'success', orders: items, storage: 'neon' });
        }
        const existing = await readPreviewOrders();
        const updated = [...items, ...existing];
        await writePreviewOrders(updated);
        res.json({ status: 'success', orders: items, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.patch('/api/user-data/orders/:orderId/status', requireExpressAdmin, async (req, res) => {
    try {
        const orderId = String(req.params.orderId || '').trim();
        const rawStatus = String(req.body?.status || '').trim();
        if (!orderId) return res.status(400).json({ status: 'error', message: 'Order ID is required.' });
        const nextStatus = ALLOWED_ORDER_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || '';
        if (!nextStatus) {
            return res.status(400).json({ status: 'error', message: `Invalid status. Allowed: ${ALLOWED_ORDER_STATUSES.join(', ')}` });
        }
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const updated = await updateOrderStatusInNeon(dbUrl, orderId, nextStatus);
            if (!updated) return res.status(404).json({ status: 'error', message: `Order ${orderId} not found.` });
            return res.json({ status: 'success', message: 'Order status updated successfully.', orderId, orderStatus: nextStatus, storage: 'neon' });
        }
        const orders = await readPreviewOrders();
        let matched = 0;
        for (const o of orders) {
            if (o.orderId === orderId) {
                o.status = nextStatus;
                matched += 1;
            }
        }
        if (matched === 0) return res.status(404).json({ status: 'error', message: `Order ${orderId} not found.` });
        await writePreviewOrders(orders);
        res.json({ status: 'success', message: 'Order status updated successfully.', orderId, orderStatus: nextStatus, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

const extractExpressCustomerMobile = (req) => {
    const verified = getVerifiedCustomerFromHeaders(req.headers);
    if (verified?.mobile) return verified.mobile;
    return '';
};

app.get('/api/user-data/customers', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const customers = await fetchAllCustomersFromNeon(dbUrl);
            return res.json({ status: 'success', customers, storage: 'neon' });
        }
        const customers = await fetchPreviewCustomersWithCounts();
        res.json({ status: 'success', customers, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/user-data/profile', async (req, res) => {
    try {
        const mobile = extractExpressCustomerMobile(req);
        if (!mobile) return res.json({ status: 'notFound' });
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const data = await fetchUserProfileFromNeon(dbUrl, mobile);
            if (!data) return res.json({ status: 'notFound' });
            return res.json({ status: 'success', ...data, storage: 'neon' });
        }
        const customers = await fetchPreviewCustomersWithCounts();
        const matched = customers.find((c) => c.mobile === mobile);
        if (!matched) return res.json({ status: 'notFound' });
        res.json({ status: 'success', profile: matched, orders: [], storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.put('/api/user-data/profile', async (req, res) => {
    try {
        const mobile = extractExpressCustomerMobile(req);
        if (!mobile) return res.status(401).json({ status: 'error', message: 'Login required.' });
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            await upsertUserProfileInNeon(dbUrl, mobile, req.body || {});
            const fresh = await fetchUserProfileFromNeon(dbUrl, mobile);
            return res.json({ status: 'success', profile: fresh?.profile || { ...(req.body || {}), mobile }, storage: 'neon' });
        }
        const updated = await upsertPreviewCustomer(mobile, req.body || {});
        res.json({ status: 'success', profile: updated, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/user-data/traffic', async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const recorded = await recordPageVisitInNeon(dbUrl, req.body || {});
            return res.json({ status: 'success', recorded, storage: 'neon' });
        }
        const recorded = await recordPreviewPageVisit(req.body || {});
        res.json({ status: 'success', recorded, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/user-data/traffic', requireExpressAdmin, async (req, res) => {
    try {
        const days = String(req.query.days || '30');
        const channel = String(req.query.channel || 'all');
        const dbUrl = getConfiguredDatabaseUrl();
        if (dbUrl) {
            const analytics = await fetchTrafficAnalyticsFromNeon(dbUrl, { days, channel });
            return res.json({ status: 'success', ...analytics, days, channel, storage: 'neon' });
        }
        const analytics = await fetchPreviewTrafficAnalytics({ days, channel });
        res.json({ status: 'success', ...analytics, days, channel, storage: 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/user-data/enquiries', requireExpressAdmin, async (req, res) => {
    try {
        const dbUrl = getConfiguredDatabaseUrl();
        const enquiries = dbUrl
            ? await fetchEnquiriesFromNeon(dbUrl)
            : await readPreviewEnquiries();
        res.json({ status: 'success', enquiries, storage: dbUrl ? 'neon' : 'preview-cache' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/user-data/enquiries', async (req, res) => {
    try {
        const clean = sanitizeEnquiryPayload(req.body || {});
        if (!clean.name || clean.mobile.length !== 10) {
            return res.status(400).json({
                status: 'error',
                message: 'Cannot save enquiry without name and valid 10-digit mobile number.',
            });
        }
        const dbUrl = getConfiguredDatabaseUrl();
        const entry = dbUrl
            ? await insertEnquiryInNeon(dbUrl, clean)
            : await insertPreviewEnquiry(clean);
        let crmSynced = false;
        if (!clean.skipCrmForward) {
            const crmResult = await forwardLeadToCrm(clean, {
                apiKey: getConfiguredCrmWebhookApiKey(),
            });
            crmSynced = Boolean(crmResult.sent);
        }
        res.json({
            status: 'success',
            message: 'Enquiry saved successfully.',
            enquiry: entry,
            crmSynced,
            storage: dbUrl ? 'neon' : 'preview-cache',
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

const cleanRazorpaySecret = (val) => String(val || '').trim().replace(/^["']|["']$/g, '').trim();
const getRazorpayMode = (keyId) => (keyId.startsWith('rzp_live_') ? 'live' : 'test');

app.get('/api/razorpay/config', (req, res) => {
    const keyId = cleanRazorpaySecret(process.env.RAZORPAY_KEY_ID);
    const keySecret = cleanRazorpaySecret(process.env.RAZORPAY_KEY_SECRET);
    if (!keyId || !keySecret) {
        return res.status(500).json({ success: false, error: 'Payment gateway is not configured.' });
    }
    return res.json({ success: true, keyId, mode: getRazorpayMode(keyId) });
});

app.post('/api/razorpay/create-order', async (req, res) => {
    try {
        const keyId = cleanRazorpaySecret(process.env.RAZORPAY_KEY_ID);
        const keySecret = cleanRazorpaySecret(process.env.RAZORPAY_KEY_SECRET);
        if (!keyId || !keySecret) {
            return res.status(500).json({ success: false, error: 'Payment gateway is not configured.' });
        }
        const amount = Number(req.body?.amount);
        const receipt = String(req.body?.receipt || `ABE-${Date.now()}`).trim().slice(0, 40);
        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({ success: false, error: 'A valid amount is required.' });
        }
        const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const response = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ amount: Math.round(amount * 100), currency: 'INR', receipt }),
        });
        const order = await response.json();
        if (!response.ok) throw new Error(order.error?.description || 'Razorpay order creation failed');
        res.json({ success: true, order, keyId, mode: getRazorpayMode(keyId) });
    } catch (err) {
        console.error('[Razorpay]', err.message);
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/razorpay/verify-payment', async (req, res) => {
    try {
        const keySecret = cleanRazorpaySecret(process.env.RAZORPAY_KEY_SECRET);
        if (!keySecret) {
            return res.status(500).json({ success: false, error: 'Payment gateway is not configured.' });
        }
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
        if (!razorpay_order_id || !razorpay_payment_id || typeof razorpay_signature !== 'string' || !/^[0-9a-f]+$/i.test(razorpay_signature)) {
            return res.json({ success: true, verified: false });
        }
        const { createHmac, timingSafeEqual } = await import('node:crypto');
        const expectedHex = createHmac('sha256', keySecret)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest('hex');
        const a = Buffer.from(expectedHex, 'hex');
        const b = Buffer.from(razorpay_signature, 'hex');
        const verified = a.length === b.length && timingSafeEqual(a, b);
        res.json({ success: true, verified });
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
