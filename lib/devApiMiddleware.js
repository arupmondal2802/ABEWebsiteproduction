// lib/devApiMiddleware.js
// Built-in dev server API handler for AI Studio environment.
// Resolves /api/* routes directly without requiring external ports (e.g. 8787 or 3001).

import {
  PRODUCT_CATEGORIES,
  OUR_PRODUCTS,
  HOMEPAGE_BANNERS,
} from './productsCatalog.js';
import { normalizeBannersList } from './bannerHelpers.js';
import { SITE_URL, SERVICE_AREAS, PRIVATE_NOINDEX_PREFIXES } from './seo.js';
import { slugify } from '../dom-helpers.js';
import { MAX_BULK_SERVICES_ROWS, normalizeBulkServicePayloadItem } from './csvServices.js';
import { MAX_BULK_CAR_ROWS, normalizeBulkCarPayloadItem } from './csvCarDatabase.js';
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
  getConfiguredMsg91AuthKey,
  parseMsg91WidgetJwtMeta,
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
} from './neonServicesDb.js';
import { normalizePpfStudioConfig } from './ppfStudioConfig.js';
import { forwardLeadToCrm } from './crmWebhook.js';
import { validateOrderServicingMinCapServer } from './cartRules.js';

const NEON_API_URL =
  process.env.NEON_API_URL ||
  'https://abigengine.in';

const MAIN_CONTENT_URL =
  process.env.MAIN_CONTENT_BACKEND_URL ||
  'https://script.google.com/macros/s/AKfycbxzQSenquX_QqEgMibJJ8ThzeRAYrApactMiEOTGr7jlDGM-Kc5wJxNez0lOlDZKO9B/exec';

const USER_DATA_URL =
  process.env.USER_DATA_BACKEND_URL ||
  'https://script.google.com/macros/s/AKfycbywFH4doHPx65ymiiQieH8WpkOBn2Spfio5_SlL05Wa09FGPA44H3Z0aJR5byZusBPc/exec';

const MAX_JSON_BODY_BYTES = 5 * 1024 * 1024; // 5 MB

// Simple in-memory cache with short TTL for fresh database updates
const cache = new Map();
const CACHE_TTL = 15 * 1000; // 15 seconds to reflect database updates quickly

const clearServicesCache = () => {
  for (const key of cache.keys()) {
    if (key.startsWith('services-')) cache.delete(key);
  }
};

const getCachedOrFetch = async (key, fetchFn, fallbackData) => {
  const now = Date.now();
  if (cache.has(key)) {
    const entry = cache.get(key);
    if (now - entry.time < CACHE_TTL) {
      return entry.data;
    }
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const data = await fetchFn(controller.signal);
    clearTimeout(timeout);
    if (data && data.status === 'success') {
      cache.set(key, { data, time: now });
      return data;
    }
  } catch (err) {
    console.warn(`[Dev API] Fetch failed for ${key}, using cached or fallback:`, err.message);
  }

  if (cache.has(key)) {
    return cache.get(key).data;
  }
  return fallbackData;
};

// In-memory data store for mutations + disk-backed service preview store
const memoryStore = {
  reviews: [],
  orders: [],
  enquiries: [],
  profile: null,
  devSessionMobile: null,
  hubs: null,
  slotBlocks: [],
  coupons: null,
  addonAvailability: null,
  banners: null,
  servicesMap: new Map(),
  deletedServiceIds: new Set(),
};

let previewOrdersLoadedPromise = null;
const ensurePreviewOrdersLoaded = async () => {
  if (!previewOrdersLoadedPromise) {
    previewOrdersLoadedPromise = readPreviewOrders()
      .then((orders) => {
        if (Array.isArray(orders) && orders.length > 0 && memoryStore.orders.length === 0) {
          memoryStore.orders.push(...orders);
        }
      })
      .catch((err) => {
        console.warn('[Dev API] Could not load preview orders store:', err.message);
      });
  }
  return previewOrdersLoadedPromise;
};

const parseSafeOrderAddons = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const normalizeOrderItemPayload = (raw = {}) => ({
  orderId: String(raw.orderId || `ABE-${Date.now()}`).trim(),
  userId: String(raw.userId || raw.userMobile || '').replace(/\D/g, '').slice(-10),
  userName: String(raw.userName || '').trim(),
  orderDate: raw.orderDate || new Date().toISOString(),
  totalAmount: Number(raw.totalAmount) || 0,
  paymentMethod: String(raw.paymentMethod || '').trim(),
  razorpayPaymentId: String(raw.razorpayPaymentId || '').trim(),
  status: String(raw.status || 'Placed').trim() || 'Placed',
  shippingAddress: String(raw.shippingAddress || '').trim(),
  serviceTypes: String(raw.serviceTypes || '').trim(),
  itemName: String(raw.itemName || '').trim(),
  itemThumbnailSrc: String(raw.itemThumbnailSrc || '').trim(),
  itemQuantity: Math.max(1, Number(raw.itemQuantity) || 1),
  bookingDate: String(raw.bookingDate || '').trim(),
  bookingTime: String(raw.bookingTime || '').trim(),
  hubId: String(raw.hubId || '').trim(),
  itemPrice: Number(raw.itemPrice) || 0,
  itemAddons: parseSafeOrderAddons(raw.itemAddons),
  car_brand: String(raw.car_brand || '').trim(),
  car_model: String(raw.car_model || '').trim(),
  car_version: String(raw.car_version || '').trim(),
  car_tag: String(raw.car_tag || '').trim(),
  car_reg_no: String(raw.car_reg_no || '').trim(),
  car_colour: String(raw.car_colour || '').trim(),
});

let previewStoreLoadedPromise = null;
const ensurePreviewStoreLoaded = async () => {
  if (!previewStoreLoadedPromise) {
    previewStoreLoadedPromise = readPreviewStore()
      .then(({ servicesMap, deletedIds }) => {
        for (const [id, svc] of servicesMap.entries()) {
          if (!memoryStore.servicesMap.has(id)) memoryStore.servicesMap.set(id, svc);
        }
        for (const id of deletedIds) memoryStore.deletedServiceIds.add(id);
      })
      .catch((err) => {
        console.warn('[Dev API] Could not load preview services store:', err.message);
      });
  }
  return previewStoreLoadedPromise;
};

const toWireService = (s) => ({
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

const mergeLocalServiceOverrides = (list, filterCategory = null) => {
  const byId = new Map();
  for (const item of (list || [])) {
    if (!item?.id || memoryStore.deletedServiceIds.has(item.id)) continue;
    byId.set(item.id, item);
  }
  for (const [id, item] of memoryStore.servicesMap.entries()) {
    if (memoryStore.deletedServiceIds.has(id)) continue;
    if (filterCategory && String(item.segment || '').trim().toLowerCase() !== filterCategory.trim().toLowerCase()) {
      byId.delete(id);
      continue;
    }
    byId.set(id, item);
  }
  return Array.from(byId.values());
};

const isRequestSecure = (req) => {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto === 'https' || Boolean(req.socket?.encrypted);
};

const isAdminAuthenticated = (req, dbUrl) => {
  if (!dbUrl) return true;
  const token = extractAdminTokenFromHeaders(req.headers);
  return Boolean(verifyAdminSessionToken(token));
};

export function devApiPlugin() {
  return {
    name: 'dev-api-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url) return next();
        const reqPath = req.url.split('?')[0];

        if (reqPath === '/robots.txt') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end([
            'User-agent: *',
            'Allow: /',
            ...PRIVATE_NOINDEX_PREFIXES.map((p) => `Disallow: ${p}`),
            `Sitemap: ${SITE_URL}/sitemap.xml`,
            '',
          ].join('\n'));
          return;
        }

        if (reqPath === '/sitemap.xml') {
          const today = new Date().toISOString().split('T')[0];
          const urlMap = new Map();
          const addUrl = (routePath, priority = '0.8', changefreq = 'weekly') => {
            const clean = routePath === '/' ? '/' : `/${String(routePath).replace(/^\/+/, '')}`;
            if (!urlMap.has(clean)) urlMap.set(clean, { loc: `${SITE_URL}${clean}`, priority, changefreq });
          };
          addUrl('/', '1.0', 'daily');
          addUrl('/services', '0.9', 'daily');
          addUrl('/areas', '0.9', 'weekly');
          addUrl('/about-us', '0.7', 'monthly');
          [
            '/services/car-wash',
            '/services/car-care',
            '/services/ppf-ceramic-graphene',
            '/services/servicing',
            '/services/denting-painting',
            '/services/tyre-replacement',
            '/services/battery-replacement',
            '/services/our-products',
          ].forEach((p) => addUrl(p, '0.9', 'weekly'));
          SERVICE_AREAS.forEach((a) => addUrl(`/areas/${a.slug}`, '0.9', 'weekly'));

          const dbUrl = getConfiguredDatabaseUrl();
          let sitemapServices = [];
          if (dbUrl) {
            try {
              sitemapServices = await fetchAllServicesFromNeon(dbUrl);
            } catch (err) {
              console.warn('[Sitemap] Neon DB read failed, using fallback:', err.message);
            }
          }
          if (sitemapServices.length === 0) {
            await ensurePreviewStoreLoaded();
            const allData = await getCachedOrFetch(
              'services-all',
              async (signal) => {
                try {
                  const neonRes = await fetch(`${NEON_API_URL}/api/content/services`, { signal });
                  if (neonRes.ok) {
                    const neonJson = await neonRes.json();
                    if (neonJson?.status === 'success') return neonJson;
                  }
                } catch (_) {}
                return { status: 'success', services: OUR_PRODUCTS };
              },
              { status: 'success', services: OUR_PRODUCTS }
            );
            sitemapServices = mergeLocalServiceOverrides(allData.services || []);
          }
          sitemapServices.forEach((s) => {
            if (!s?.segment || !s?.title) return;
            const segSlug = slugify(s.segment);
            const svcSlug = s.slug || slugify(s.title);
            if (segSlug && svcSlug) addUrl(`/services/${segSlug}/${svcSlug}`, '0.8', 'weekly');
          });
          OUR_PRODUCTS.forEach((p) => {
            const segSlug = slugify(p.segment);
            const svcSlug = p.slug || slugify(p.title);
            if (segSlug && svcSlug) addUrl(`/services/${segSlug}/${svcSlug}`, '0.8', 'weekly');
          });

          const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Array.from(urlMap.values()).map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n')}\n</urlset>`;
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/xml; charset=utf-8');
          res.end(xml);
          return;
        }

        if (!req.url.startsWith('/api/')) {
          return next();
        }

        const url = new URL(req.url, 'http://localhost:3000');
        const pathname = url.pathname;
        const method = req.method || 'GET';
        const dbUrl = getConfiguredDatabaseUrl();

        const sendJson = (data, statusCode = 200, extraHeaders = {}) => {
          res.statusCode = statusCode;
          res.setHeader('Content-Type', 'application/json');
          for (const [k, v] of Object.entries(extraHeaders)) {
            res.setHeader(k, v);
          }
          res.end(JSON.stringify(data));
        };

        const readBody = () =>
          new Promise((resolve, reject) => {
            let body = '';
            let bytes = 0;
            req.on('data', (chunk) => {
              bytes += chunk.length;
              if (bytes > MAX_JSON_BODY_BYTES) {
                reject(new Error('Request payload exceeds 5 MB limit.'));
                req.destroy();
                return;
              }
              body += chunk;
            });
            req.on('end', () => {
              try {
                resolve(body ? JSON.parse(body) : {});
              } catch {
                resolve({});
              }
            });
            req.on('error', reject);
          });

        try {
          // --- Main Content Domain ---
          if (pathname === '/api/content/homepage') {
            const rawData = await getCachedOrFetch(
              'homepage',
              async (signal) => {
                try {
                  const neonRes = await fetch(`${NEON_API_URL}/api/content/homepage`, { signal });
                  if (neonRes.ok) {
                    const neonJson = await neonRes.json();
                    if (neonJson?.status === 'success') return neonJson;
                  }
                } catch (_) {
                  // fall back to legacy backend
                }
                const r = await fetch(`${MAIN_CONTENT_URL}?action=getHomepageData`, { signal });
                return await r.json();
              },
              { status: 'success', reels: [], testimonials: [], banners: HOMEPAGE_BANNERS }
            );

            const dbBanners = normalizeBannersList(rawData.banners || []);
            const databaseBanners = (memoryStore.banners && memoryStore.banners.length > 0)
              ? memoryStore.banners
              : (dbBanners.length > 0 ? dbBanners : normalizeBannersList(HOMEPAGE_BANNERS));

            return sendJson({
              status: 'success',
              reels: rawData.reels || [],
              testimonials: rawData.testimonials || [],
              banners: databaseBanners,
            });
          }

          if (pathname.startsWith('/api/content/services')) {
            const pathParts = pathname.split('/').filter(Boolean);
            const singleId = pathParts[3] ? decodeURIComponent(pathParts[3]) : null;
            if (!dbUrl) {
              await ensurePreviewStoreLoaded();
            }

            if (method === 'POST' && singleId === 'bulk') {
              if (!isAdminAuthenticated(req, dbUrl)) {
                return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
              }
              const body = await readBody();
              const incoming = body?.services;
              if (!Array.isArray(incoming) || incoming.length === 0) {
                return sendJson({ status: 'error', message: 'services array must contain at least one item.' }, 400);
              }
              if (incoming.length > MAX_BULK_SERVICES_ROWS) {
                return sendJson({ status: 'error', message: `Bulk upload is limited to ${MAX_BULK_SERVICES_ROWS} services per request.` }, 400);
              }
              const validationErrors = [];
              const normalizedItems = [];
              incoming.forEach((item, idx) => {
                const resItem = normalizeBulkServicePayloadItem(item, idx);
                if (!resItem.ok) validationErrors.push(resItem.error);
                else normalizedItems.push(resItem.service);
              });
              if (validationErrors.length > 0) {
                return sendJson({ status: 'error', message: validationErrors[0], errors: validationErrors.slice(0, 20) }, 400);
              }

              if (dbUrl) {
                const savedIds = await upsertServicesInNeon(dbUrl, normalizedItems);
                clearServicesCache();
                return sendJson({
                  status: 'success',
                  message: `Saved ${savedIds.length} service(s) to Neon PostgreSQL.`,
                  savedCount: savedIds.length,
                  ids: savedIds,
                  storage: 'neon',
                });
              }

              const savedIds = [];
              for (const svc of normalizedItems) {
                memoryStore.deletedServiceIds.delete(svc.id);
                memoryStore.servicesMap.set(svc.id, toWireService(svc));
                savedIds.push(svc.id);
              }
              await writePreviewStore(memoryStore.servicesMap, memoryStore.deletedServiceIds);
              clearServicesCache();
              return sendJson({
                status: 'success',
                message: `Saved ${savedIds.length} service(s) to preview storage.`,
                savedCount: savedIds.length,
                ids: savedIds,
                storage: 'preview-cache',
                warning: 'DATABASE_URL is not configured in Secrets yet — saved to local preview storage only.',
              });
            }

            if (method === 'PUT' && singleId && singleId !== 'bulk') {
              if (!isAdminAuthenticated(req, dbUrl)) {
                return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
              }
              const requireNeon = url.searchParams.get('requireNeon') === '1';
              if (requireNeon && !dbUrl) {
                return sendJson({
                  status: 'error',
                  code: 'NEON_DATABASE_NOT_CONFIGURED',
                  message: 'Neon PostgreSQL is not configured (missing DATABASE_URL). Add your Neon DATABASE_URL to Secrets or .env.local so PPF, Ceramic & Graphene packages save permanently in Neon.',
                }, 503);
              }
              const body = await readBody();
              const resItem = normalizeBulkServicePayloadItem({ ...body, id: singleId }, 0);
              if (!resItem.ok) {
                return sendJson({ status: 'error', message: resItem.error }, 400);
              }
              if (dbUrl) {
                await upsertServicesInNeon(dbUrl, [resItem.service]);
                clearServicesCache();
                return sendJson({ status: 'success', message: 'Service saved permanently in Neon PostgreSQL.', service: resItem.service, storage: 'neon' });
              }
              memoryStore.deletedServiceIds.delete(singleId);
              memoryStore.servicesMap.set(singleId, toWireService(resItem.service));
              await writePreviewStore(memoryStore.servicesMap, memoryStore.deletedServiceIds);
              clearServicesCache();
              return sendJson({ status: 'success', message: 'Service saved successfully.', storage: 'preview-cache' });
            }

            if (method === 'DELETE' && singleId && singleId !== 'bulk') {
              if (!isAdminAuthenticated(req, dbUrl)) {
                return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
              }
              const requireNeon = url.searchParams.get('requireNeon') === '1';
              if (requireNeon && !dbUrl) {
                return sendJson({
                  status: 'error',
                  code: 'NEON_DATABASE_NOT_CONFIGURED',
                  message: 'Neon PostgreSQL is not configured (missing DATABASE_URL). Add your Neon DATABASE_URL to Secrets or .env.local before deleting packages.',
                }, 503);
              }
              if (dbUrl) {
                const deleted = await deleteServiceInNeon(dbUrl, singleId);
                clearServicesCache();
                if (!deleted) return sendJson({ status: 'error', message: `Service ${singleId} not found.` }, 404);
                return sendJson({ status: 'success', message: 'Service deleted from Neon PostgreSQL.', storage: 'neon' });
              }
              memoryStore.servicesMap.delete(singleId);
              memoryStore.deletedServiceIds.add(singleId);
              await writePreviewStore(memoryStore.servicesMap, memoryStore.deletedServiceIds);
              clearServicesCache();
              return sendJson({ status: 'success', message: 'Service deleted successfully.', storage: 'preview-cache' });
            }

            if (singleId && method === 'GET') {
              if (dbUrl) {
                const matched = await fetchServiceByIdFromNeon(dbUrl, singleId);
                if (!matched) return sendJson({ status: 'error', message: `Service ${singleId} not found.` }, 404);
                return sendJson({ status: 'success', service: matched, storage: 'neon' });
              }
              const allData = await getCachedOrFetch(
                'services-all',
                async (signal) => {
                  try {
                    const neonRes = await fetch(`${NEON_API_URL}/api/content/services`, { signal });
                    if (neonRes.ok) {
                      const neonJson = await neonRes.json();
                      if (neonJson?.status === 'success') return neonJson;
                    }
                  } catch (_) {}
                  const r = await fetch(`${MAIN_CONTENT_URL}?action=getAllServices`, { signal });
                  return await r.json();
                },
                { status: 'success', services: OUR_PRODUCTS }
              );
              const merged = mergeLocalServiceOverrides([...(allData.services || []), ...OUR_PRODUCTS]);
              const matched = merged.find((s) => s.id === singleId);
              if (matched) return sendJson({ status: 'success', service: matched, storage: 'preview-cache' });
              return sendJson({ status: 'error', message: `Service ${singleId} not found.` }, 404);
            }

            const category = url.searchParams.get('category');
            const catLower = (category || '').trim().toLowerCase();

            // Direct Neon PostgreSQL reads when DATABASE_URL is configured
            if (dbUrl) {
              const activeCategories = await fetchProductCategoriesFromNeon(dbUrl).catch(() => PRODUCT_CATEGORIES);
              const matchedCat = catLower
                ? activeCategories.find(
                    (c) => c.name.toLowerCase() === catLower || c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') === catLower
                  )
                : null;
              if (matchedCat) {
                const prodServices = await fetchServicesBySegmentFromNeon(dbUrl, 'Our Products');
                const filtered = prodServices.filter((p) => p.productCategoryId === matchedCat.id);
                return sendJson({ status: 'success', services: filtered, storage: 'neon' });
              }
              const services = category
                ? await fetchServicesBySegmentFromNeon(dbUrl, category)
                : await fetchAllServicesFromNeon(dbUrl);
              return sendJson({ status: 'success', services, storage: 'neon' });
            }

            // Check if category is a sub-category of "Our Products" (e.g. "Cleaning Products")
            const categoriesData = await getCachedOrFetch(
              'product-categories',
              async (signal) => {
                try {
                  const neonRes = await fetch(`${NEON_API_URL}/api/content/product-categories`, { signal });
                  if (neonRes.ok) {
                    const neonJson = await neonRes.json();
                    if (neonJson?.status === 'success') return neonJson;
                  }
                } catch (_) {}
                return { status: 'success', productCategories: PRODUCT_CATEGORIES };
              },
              { status: 'success', productCategories: PRODUCT_CATEGORIES }
            );
            const activeCategories = categoriesData.productCategories || PRODUCT_CATEGORIES;
            const matchedCat = catLower
              ? activeCategories.find(
                  (c) => c.name.toLowerCase() === catLower || c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') === catLower
                )
              : null;

            if (matchedCat) {
              const prodData = await getCachedOrFetch(
                'services-Our Products',
                async (signal) => {
                  try {
                    const neonRes = await fetch(`${NEON_API_URL}/api/content/services?category=${encodeURIComponent('Our Products')}`, { signal });
                    if (neonRes.ok) {
                      const neonJson = await neonRes.json();
                      if (neonJson?.status === 'success') return neonJson;
                    }
                  } catch (_) {}
                  return { status: 'success', services: OUR_PRODUCTS };
                },
                { status: 'success', services: OUR_PRODUCTS }
              );
              const sourceProducts = (prodData.services && prodData.services.length > 0) ? prodData.services : OUR_PRODUCTS;
              const mergedProducts = mergeLocalServiceOverrides(sourceProducts, 'Our Products');
              const filtered = mergedProducts.filter((p) => p.productCategoryId === matchedCat.id);
              return sendJson({ status: 'success', services: filtered, storage: 'preview-cache' });
            }

            const cacheKey = category ? `services-${category}` : 'services-all';
            const data = await getCachedOrFetch(
              cacheKey,
              async (signal) => {
                try {
                  const neonUrl = category
                    ? `${NEON_API_URL}/api/content/services?category=${encodeURIComponent(category)}`
                    : `${NEON_API_URL}/api/content/services`;
                  const neonRes = await fetch(neonUrl, { signal });
                  if (neonRes.ok) {
                    const neonJson = await neonRes.json();
                    if (neonJson?.status === 'success') return neonJson;
                  }
                } catch (_) {
                  // fall back to legacy backend below
                }

                if (catLower === 'our products' || catLower === 'products') {
                  return { status: 'success', services: OUR_PRODUCTS };
                }

                const fetchUrl = category
                  ? `${MAIN_CONTENT_URL}?action=getServicesByCategory&category=${encodeURIComponent(category)}`
                  : `${MAIN_CONTENT_URL}?action=getAllServices`;
                const r = await fetch(fetchUrl, { signal });
                return await r.json();
              },
              { status: 'success', services: catLower === 'our products' ? OUR_PRODUCTS : [] }
            );

            // If fetching all services (no category), ensure OUR_PRODUCTS and persistent preview store edits are included
            if (!category) {
              const existingIds = new Set((data.services || []).map((s) => s.id));
              const combined = [...(data.services || [])];
              for (const prod of OUR_PRODUCTS) {
                if (!existingIds.has(prod.id)) {
                  combined.push(prod);
                  existingIds.add(prod.id);
                }
              }
              return sendJson({ status: 'success', services: mergeLocalServiceOverrides(combined), storage: 'preview-cache' });
            }

            return sendJson({ ...data, services: mergeLocalServiceOverrides(data.services || [], category), storage: 'preview-cache' });
          }

          if (pathname === '/api/content/car-data') {
            if (dbUrl) {
              const carData = await fetchCarDataFromNeon(dbUrl);
              return sendJson({ status: 'success', carData, storage: 'neon' });
            }
            const fetchSeedCarData = async () => {
              const cached = await getCachedOrFetch(
                'car-data',
                async (signal) => {
                  try {
                    const neonRes = await fetch(`${NEON_API_URL}/api/content/car-data`, { signal });
                    if (neonRes.ok) {
                      const neonJson = await neonRes.json();
                      if (neonJson?.status === 'success') return neonJson;
                    }
                  } catch (_) {}
                  const r = await fetch(`${MAIN_CONTENT_URL}?action=getCarData`, { signal });
                  return await r.json();
                },
                { status: 'success', carData: [] }
              );
              return cached?.carData || [];
            };
            const previewCarDb = await readPreviewCarDb(fetchSeedCarData);
            const carData = buildCarDataTreeFromTables(
              previewCarDb.carBrands,
              previewCarDb.carModels,
              previewCarDb.carVariants
            );
            return sendJson({ status: 'success', carData, storage: 'preview-cache' });
          }

          if (pathname === '/api/content/car-database/bulk' && method === 'POST') {
            if (!isAdminAuthenticated(req, dbUrl)) {
              return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
            }
            if (!dbUrl) {
              return sendJson(
                {
                  status: 'error',
                  code: 'NEON_DATABASE_NOT_CONFIGURED',
                  storage: 'preview-cache',
                  message: 'Neon PostgreSQL (DATABASE_URL) is not configured on this server. Car database uploads cannot be saved permanently without DATABASE_URL — please add your Neon connection string in Secrets (DATABASE_URL).',
                },
                503
              );
            }
            const body = await readBody();
            const incoming = body?.rows;
            if (!Array.isArray(incoming) || incoming.length === 0) {
              return sendJson({ status: 'error', message: 'rows array must contain at least one car entry.' }, 400);
            }
            if (incoming.length > MAX_BULK_CAR_ROWS) {
              return sendJson({ status: 'error', message: `Bulk upload is limited to ${MAX_BULK_CAR_ROWS} rows per request.` }, 400);
            }
            const validationErrors = [];
            const normalizedEntries = [];
            incoming.forEach((item, idx) => {
              const resItem = normalizeBulkCarPayloadItem(item, idx);
              if (!resItem.ok) validationErrors.push(resItem.error);
              else normalizedEntries.push(resItem.entry);
            });
            if (validationErrors.length > 0) {
              return sendJson({ status: 'error', message: validationErrors[0], errors: validationErrors.slice(0, 20) }, 400);
            }

            const stats = await bulkUpsertCarDatabaseInNeon(dbUrl, normalizedEntries);
            cache.delete('car-data');
            return sendJson({
              status: 'success',
              message: `Processed ${normalizedEntries.length} car row(s) permanently in Neon PostgreSQL.`,
              savedCount: normalizedEntries.length,
              stats,
              storage: 'neon',
            });
          }

          if (pathname.startsWith('/api/content/car-brands') || pathname.startsWith('/api/content/car-models') || pathname.startsWith('/api/content/car-variants')) {
            if (!isAdminAuthenticated(req, dbUrl)) {
              return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
            }
            const parts = pathname.split('/').filter(Boolean);
            const resource = parts[2];
            const rawId = parts[3] ? Number(decodeURIComponent(parts[3])) : null;
            const id = Number.isInteger(rawId) && rawId > 0 ? rawId : null;

            const fetchSeedCarData = async () => {
              try {
                const r = await fetch(`${NEON_API_URL}/api/content/car-data`);
                if (r.ok) {
                  const j = await r.json();
                  if (j?.status === 'success' && Array.isArray(j.carData)) return j.carData;
                }
              } catch (_) {}
              return [];
            };

            const requireNeonForCarWrite = () => {
              if (!dbUrl) {
                sendJson(
                  {
                    status: 'error',
                    code: 'NEON_DATABASE_NOT_CONFIGURED',
                    storage: 'preview-cache',
                    message: 'Neon PostgreSQL (DATABASE_URL) is not configured. Car database edits require DATABASE_URL in Secrets to save permanently.',
                  },
                  503
                );
                return false;
              }
              return true;
            };

            if (resource === 'car-brands') {
              if (method === 'GET' && !id) {
                if (dbUrl) return sendJson({ status: 'success', carBrands: await fetchCarBrandsFromNeon(dbUrl), storage: 'neon' });
                const preview = await readPreviewCarDb(fetchSeedCarData);
                return sendJson({ status: 'success', carBrands: preview.carBrands, storage: 'preview-cache' });
              }
              if ((method === 'POST' && !id) || (method === 'PUT' && id)) {
                if (!requireNeonForCarWrite()) return;
                const body = await readBody();
                const savedId = await saveCarBrandInNeon(dbUrl, body, id);
                cache.delete('car-data');
                if (!savedId) return sendJson({ status: 'error', message: 'Car brand not found.' }, 404);
                return sendJson({ status: 'success', message: 'Car brand saved permanently in Neon.', id: savedId, storage: 'neon' });
              }
              if (method === 'DELETE' && id) {
                if (!requireNeonForCarWrite()) return;
                const deleted = await deleteCarBrandInNeon(dbUrl, id);
                cache.delete('car-data');
                if (!deleted) return sendJson({ status: 'error', message: 'Car brand not found.' }, 404);
                return sendJson({ status: 'success', message: 'Car brand deleted from Neon.', storage: 'neon' });
              }
            }

            if (resource === 'car-models') {
              if (method === 'GET' && !id) {
                if (dbUrl) return sendJson({ status: 'success', carModels: await fetchCarModelsFromNeon(dbUrl), storage: 'neon' });
                const preview = await readPreviewCarDb(fetchSeedCarData);
                return sendJson({ status: 'success', carModels: preview.carModels, storage: 'preview-cache' });
              }
              if ((method === 'POST' && !id) || (method === 'PUT' && id)) {
                if (!requireNeonForCarWrite()) return;
                const body = await readBody();
                const savedId = await saveCarModelInNeon(dbUrl, body, id);
                cache.delete('car-data');
                if (!savedId) return sendJson({ status: 'error', message: 'Car model not found.' }, 404);
                return sendJson({ status: 'success', message: 'Car model saved permanently in Neon.', id: savedId, storage: 'neon' });
              }
              if (method === 'DELETE' && id) {
                if (!requireNeonForCarWrite()) return;
                const deleted = await deleteCarModelInNeon(dbUrl, id);
                cache.delete('car-data');
                if (!deleted) return sendJson({ status: 'error', message: 'Car model not found.' }, 404);
                return sendJson({ status: 'success', message: 'Car model deleted from Neon.', storage: 'neon' });
              }
            }

            if (resource === 'car-variants') {
              if (method === 'GET' && !id) {
                if (dbUrl) return sendJson({ status: 'success', carVariants: await fetchCarVariantsFromNeon(dbUrl), storage: 'neon' });
                const preview = await readPreviewCarDb(fetchSeedCarData);
                return sendJson({ status: 'success', carVariants: preview.carVariants, storage: 'preview-cache' });
              }
              if ((method === 'POST' && !id) || (method === 'PUT' && id)) {
                if (!requireNeonForCarWrite()) return;
                const body = await readBody();
                const savedId = await saveCarVariantInNeon(dbUrl, body, id);
                cache.delete('car-data');
                if (!savedId) return sendJson({ status: 'error', message: 'Car variant not found.' }, 404);
                return sendJson({ status: 'success', message: 'Car variant saved permanently in Neon.', id: savedId, storage: 'neon' });
              }
              if (method === 'DELETE' && id) {
                if (!requireNeonForCarWrite()) return;
                const deleted = await deleteCarVariantInNeon(dbUrl, id);
                cache.delete('car-data');
                if (!deleted) return sendJson({ status: 'error', message: 'Car variant not found.' }, 404);
                return sendJson({ status: 'success', message: 'Car variant deleted from Neon.', storage: 'neon' });
              }
            }
          }

          if (pathname === '/api/content/ppf-studio-config') {
            if (method === 'GET') {
              if (dbUrl) {
                const payload = await fetchPpfStudioConfigFromNeon(dbUrl).catch(() => ({
                  config: normalizePpfStudioConfig(null),
                  isCustom: false,
                  updatedAt: null,
                }));
                return sendJson({ status: 'success', ...payload, storage: 'neon' });
              }
              return sendJson({
                status: 'success',
                config: normalizePpfStudioConfig(null),
                isCustom: false,
                updatedAt: null,
                storage: 'unconfigured',
              });
            }
            if (method === 'PUT' || method === 'POST') {
              if (!isAdminAuthenticated(req, dbUrl)) {
                return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
              }
              if (!dbUrl) {
                return sendJson({
                  status: 'error',
                  code: 'NEON_DATABASE_NOT_CONFIGURED',
                  message: 'Neon PostgreSQL is not configured (missing DATABASE_URL). Add your Neon DATABASE_URL to Secrets or .env.local so pricing tiers, coverage plans, and specs save permanently in Neon.',
                }, 503);
              }
              const body = await readBody();
              const incomingConfig = body?.config ?? body;
              const saved = await savePpfStudioConfigInNeon(dbUrl, incomingConfig);
              return sendJson({
                status: 'success',
                message: 'PPF, Ceramic & Graphene configuration saved permanently in Neon PostgreSQL.',
                ...saved,
                storage: 'neon',
              });
            }
            if (method === 'DELETE') {
              if (!isAdminAuthenticated(req, dbUrl)) {
                return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
              }
              if (!dbUrl) {
                return sendJson({
                  status: 'error',
                  code: 'NEON_DATABASE_NOT_CONFIGURED',
                  message: 'Neon PostgreSQL is not configured (missing DATABASE_URL). Add your Neon DATABASE_URL to Secrets or .env.local before resetting configuration.',
                }, 503);
              }
              const resetRes = await deletePpfStudioConfigInNeon(dbUrl);
              return sendJson({
                status: 'success',
                message: 'PPF, Ceramic & Graphene configuration reset to defaults in Neon PostgreSQL.',
                ...resetRes,
                storage: 'neon',
              });
            }
          }

          if (pathname === '/api/content/product-categories') {
            if (dbUrl) {
              const productCategories = await fetchProductCategoriesFromNeon(dbUrl).catch(() => PRODUCT_CATEGORIES);
              return sendJson({ status: 'success', productCategories, storage: 'neon' });
            }
            const data = await getCachedOrFetch(
              'product-categories',
              async (signal) => {
                try {
                  const neonRes = await fetch(`${NEON_API_URL}/api/content/product-categories`, { signal });
                  if (neonRes.ok) {
                    const neonJson = await neonRes.json();
                    if (neonJson?.status === 'success') return neonJson;
                  }
                } catch (_) {}
                return { status: 'success', productCategories: PRODUCT_CATEGORIES };
              },
              { status: 'success', productCategories: PRODUCT_CATEGORIES }
            );
            return sendJson(data);
          }

          if (pathname.startsWith('/api/content/banners')) {
            const pathParts = pathname.split('/').filter(Boolean);
            const bannerId = pathParts[3] ? decodeURIComponent(pathParts[3]) : null;

            if (method === 'GET') {
              const banners = (memoryStore.banners && memoryStore.banners.length > 0)
                ? memoryStore.banners
                : normalizeBannersList(HOMEPAGE_BANNERS);
              return sendJson({ status: 'success', banners });
            }

            if (!memoryStore.banners) {
              memoryStore.banners = [...HOMEPAGE_BANNERS];
            }

            if (method === 'POST') {
              const body = await readBody();
              const newBanner = {
                id: body.id || Date.now(),
                ...body,
              };
              memoryStore.banners.push(newBanner);
              cache.delete('homepage');
              return sendJson({ status: 'success', banner: newBanner });
            }

            if (method === 'PUT') {
              const body = await readBody();
              const idx = memoryStore.banners.findIndex((b) => String(b.id) === String(bannerId));
              if (idx !== -1) {
                memoryStore.banners[idx] = { ...memoryStore.banners[idx], ...body };
              } else {
                memoryStore.banners.push(body);
              }
              cache.delete('homepage');
              return sendJson({ status: 'success', banner: body });
            }

            if (method === 'DELETE') {
              memoryStore.banners = memoryStore.banners.filter((b) => String(b.id) !== String(bannerId));
              cache.delete('homepage');
              return sendJson({ status: 'success', deleted: bannerId });
            }
          }

          // --- User Data Domain ---
          if (pathname === '/api/user-data/reviews') {
            if (method === 'GET') {
              const liveData = await getCachedOrFetch(
                'reviews',
                async (signal) => {
                  try {
                    const neonRes = await fetch(`${NEON_API_URL}/api/user-data/reviews`, { signal });
                    if (neonRes.ok) {
                      const neonJson = await neonRes.json();
                      if (neonJson?.status === 'success') return neonJson;
                    }
                  } catch (_) {}
                  const r = await fetch(`${USER_DATA_URL}?action=getReviews`, { signal });
                  return await r.json();
                },
                { status: 'success', reviews: [] }
              );
              const allReviews = [...(liveData.reviews || []), ...memoryStore.reviews];
              return sendJson({ status: 'success', reviews: allReviews });
            } else if (method === 'POST') {
              const body = await readBody();
              const newReview = {
                reviewId: `review_${Date.now()}`,
                ...body,
                createdAt: new Date().toISOString(),
              };
              memoryStore.reviews.unshift(newReview);
              return sendJson({ status: 'success', review: newReview });
            }
          }

          if (pathname === '/api/user-data/hubs') {
            if (method === 'GET') {
              const data = await getCachedOrFetch(
                'hubs',
                async (signal) => {
                  try {
                    const neonRes = await fetch(`${NEON_API_URL}/api/user-data/hubs`, { signal });
                    if (neonRes.ok) {
                      const neonJson = await neonRes.json();
                      if (neonJson?.status === 'success') return neonJson;
                    }
                  } catch (_) {}
                  const r = await fetch(`${USER_DATA_URL}?action=getHubs`, { signal });
                  return await r.json();
                },
                { status: 'success', hubs: [] }
              );
              return sendJson(memoryStore.hubs || data);
            } else {
              const body = await readBody();
              return sendJson({ status: 'success', hub: body });
            }
          }

          if (pathname === '/api/user-data/slot-blocks') {
            if (method === 'GET') {
              const data = await getCachedOrFetch(
                'slot-blocks',
                async (signal) => {
                  try {
                    const neonRes = await fetch(`${NEON_API_URL}/api/user-data/slot-blocks`, { signal });
                    if (neonRes.ok) {
                      const neonJson = await neonRes.json();
                      if (neonJson?.status === 'success') return neonJson;
                    }
                  } catch (_) {}
                  const r = await fetch(`${USER_DATA_URL}?action=getSlotBlocks`, { signal });
                  return await r.json();
                },
                { status: 'success', slotBlocks: [] }
              );
              const blocks = [...(data.slotBlocks || []), ...memoryStore.slotBlocks];
              return sendJson({ status: 'success', slotBlocks: blocks });
            } else if (method === 'POST') {
              const body = await readBody();
              memoryStore.slotBlocks.push(body);
              return sendJson({ status: 'success', block: body });
            }
          }

          if (pathname === '/api/user-data/coupons') {
            if (method === 'GET') {
              const data = await getCachedOrFetch(
                'coupons',
                async (signal) => {
                  try {
                    const neonRes = await fetch(`${NEON_API_URL}/api/user-data/coupons`, { signal });
                    if (neonRes.ok) {
                      const neonJson = await neonRes.json();
                      if (neonJson?.status === 'success') return neonJson;
                    }
                  } catch (_) {}
                  const r = await fetch(`${USER_DATA_URL}?action=getCoupons`, { signal });
                  return await r.json();
                },
                { status: 'success', coupons: [] }
              );
              return sendJson(memoryStore.coupons || data);
            } else {
              const body = await readBody();
              return sendJson({ status: 'success', coupon: body });
            }
          }

          if (pathname === '/api/user-data/addon-availability') {
            if (method === 'GET') {
              const data = await getCachedOrFetch(
                'addon-availability',
                async (signal) => {
                  try {
                    const neonRes = await fetch(`${NEON_API_URL}/api/user-data/addon-availability`, { signal });
                    if (neonRes.ok) {
                      const neonJson = await neonRes.json();
                      if (neonJson?.status === 'success') return neonJson;
                    }
                  } catch (_) {}
                  const r = await fetch(`${USER_DATA_URL}?action=getAddonAvailability`, { signal });
                  return await r.json();
                },
                { status: 'success', addonAvailability: [] }
              );
              return sendJson(memoryStore.addonAvailability || data);
            } else {
              const body = await readBody();
              return sendJson({ status: 'success', addonAvailability: body });
            }
          }

          if (pathname === '/api/user-data/booking-counts') {
            if (!dbUrl) {
              await ensurePreviewOrdersLoaded();
              const hubId = url.searchParams.get('hubId') || '';
              const date = url.searchParams.get('date') || '';
              const counts = {};
              if (hubId && date) {
                for (const o of memoryStore.orders) {
                  if (
                    o.hubId === hubId &&
                    o.bookingDate === date &&
                    String(o.status || '').toLowerCase() !== 'cancelled' &&
                    o.bookingTime
                  ) {
                    counts[o.bookingTime] = (counts[o.bookingTime] || 0) + 1;
                  }
                }
              }
              return sendJson({ status: 'success', counts });
            }
            return sendJson({ status: 'success', counts: {} });
          }

          if (pathname === '/api/user-data/profile') {
            if (!dbUrl) await ensurePreviewOrdersLoaded();
            const verifiedCustomer = getVerifiedCustomerFromHeaders(req.headers);
            const sessionMobile = verifiedCustomer?.mobile || (!dbUrl ? String(memoryStore.devSessionMobile || memoryStore.profile?.mobile || '').replace(/\D/g, '').slice(-10) : '');
            if (method === 'GET') {
              if (dbUrl) {
                if (!sessionMobile) return sendJson({ status: 'notFound' }, 200);
                const data = await fetchUserProfileFromNeon(dbUrl, sessionMobile);
                if (!data) return sendJson({ status: 'notFound' }, 200);
                return sendJson({ status: 'success', ...data, storage: 'neon' });
              }
              if (memoryStore.profile) {
                return sendJson({ status: 'success', profile: memoryStore.profile, orders: memoryStore.orders, storage: 'preview-cache' });
              }
              if (sessionMobile) {
                const customers = await fetchPreviewCustomersWithCounts(memoryStore.orders);
                const matched = customers.find((c) => c.mobile === sessionMobile);
                if (matched) {
                  memoryStore.profile = matched;
                  return sendJson({ status: 'success', profile: matched, orders: memoryStore.orders, storage: 'preview-cache' });
                }
              }
              return sendJson({ status: 'notFound' }, 200);
            } else {
              const body = await readBody();
              if (dbUrl) {
                if (!verifiedCustomer?.mobile) {
                  return sendJson({ status: 'error', message: 'Verified customer login required.' }, 401);
                }
                const targetMobile = verifiedCustomer.mobile;
                await upsertUserProfileInNeon(dbUrl, targetMobile, body);
                const fresh = await fetchUserProfileFromNeon(dbUrl, targetMobile);
                return sendJson({ status: 'success', profile: fresh?.profile || { ...body, mobile: targetMobile }, storage: 'neon' });
              }
              const targetMobile = String(verifiedCustomer?.mobile || body.mobile || sessionMobile || '9403893552').replace(/\D/g, '').slice(-10);
              memoryStore.devSessionMobile = targetMobile;
              const updated = await upsertPreviewCustomer(targetMobile, body);
              memoryStore.profile = updated;
              return sendJson({ status: 'success', profile: updated, storage: 'preview-cache' });
            }
          }

          if (pathname === '/api/user-data/customers' && method === 'GET') {
            if (!isAdminAuthenticated(req, dbUrl)) {
              return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
            }
            if (dbUrl) {
              const customers = await fetchAllCustomersFromNeon(dbUrl);
              return sendJson({ status: 'success', customers, storage: 'neon' });
            }
            await ensurePreviewOrdersLoaded();
            const customers = await fetchPreviewCustomersWithCounts(memoryStore.orders);
            return sendJson({ status: 'success', customers, storage: 'preview-cache' });
          }

          if (pathname === '/api/user-data/orders') {
            if (method === 'GET') {
              if (!isAdminAuthenticated(req, dbUrl)) {
                return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
              }
              if (dbUrl) {
                const orders = await fetchAllOrdersFromNeon(dbUrl);
                return sendJson({ status: 'success', orders, storage: 'neon' });
              }
              await ensurePreviewOrdersLoaded();
              return sendJson({ status: 'success', orders: memoryStore.orders, storage: 'preview-cache' });
            }
            if (method === 'POST') {
              const verifiedCustomer = getVerifiedCustomerFromHeaders(req.headers);
              if (dbUrl && !verifiedCustomer?.mobile) {
                return sendJson({ status: 'error', message: 'Login required to place an order.' }, 401);
              }
              const body = await readBody();
              const rawItems = (Array.isArray(body) ? body : [body]).filter(Boolean);
              const batchOrderId = String(rawItems.find((r) => r?.orderId)?.orderId || `ABE-${Date.now()}`).trim();
              const items = rawItems.map((raw) => ({
                ...normalizeOrderItemPayload({ ...raw, orderId: raw.orderId || batchOrderId }),
                ...(verifiedCustomer?.mobile ? { userId: verifiedCustomer.mobile } : {}),
              }));
              if (items.length === 0) {
                return sendJson({ status: 'error', message: 'Order payload must include at least one item.' }, 400);
              }
              let catalogServices;
              if (dbUrl) {
                catalogServices = await fetchAllServicesFromNeon(dbUrl).catch(() => []);
              } else {
                const cachedAll = cache.get('services-all')?.data?.services;
                if (Array.isArray(cachedAll) && cachedAll.length > 0) {
                  catalogServices = [...cachedAll, ...memoryStore.servicesMap.values()];
                } else {
                  const previewAll = await getCachedOrFetch(
                    'services-all',
                    async (signal) => {
                      try {
                        const neonRes = await fetch(`${NEON_API_URL}/api/content/services`, { signal });
                        if (neonRes.ok) {
                          const neonJson = await neonRes.json();
                          if (neonJson?.status === 'success') return neonJson;
                        }
                      } catch (_) {}
                      try {
                        const r = await fetch(`${MAIN_CONTENT_URL}?action=getAllServices`, { signal });
                        return await r.json();
                      } catch (_) {}
                      return { status: 'success', services: OUR_PRODUCTS };
                    },
                    { status: 'success', services: OUR_PRODUCTS }
                  );
                  catalogServices = mergeLocalServiceOverrides([
                    ...(previewAll?.services || []),
                    ...OUR_PRODUCTS,
                  ]);
                }
              }
              const servicingCapCheck = validateOrderServicingMinCapServer(rawItems, catalogServices);
              if (!servicingCapCheck.valid) {
                return sendJson({ status: 'error', message: servicingCapCheck.message }, 400);
              }
              if (dbUrl) {
                await insertOrdersInNeon(dbUrl, items);
                return sendJson({ status: 'success', orders: items, storage: 'neon' });
              }
              await ensurePreviewOrdersLoaded();
              memoryStore.orders.unshift(...items);
              await writePreviewOrders(memoryStore.orders);
              return sendJson({ status: 'success', orders: items, storage: 'preview-cache' });
            }
          }

          if (pathname.startsWith('/api/user-data/orders/') && pathname.endsWith('/status') && method === 'PATCH') {
            if (!isAdminAuthenticated(req, dbUrl)) {
              return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
            }
            const parts = pathname.split('/').filter(Boolean);
            // ['api', 'user-data', 'orders', orderId, 'status']
            const orderId = parts[3] ? decodeURIComponent(parts[3]) : '';
            if (!orderId) {
              return sendJson({ status: 'error', message: 'Order ID is required.' }, 400);
            }
            const body = await readBody();
            const rawStatus = String(body?.status || '').trim();
            const nextStatus = ALLOWED_ORDER_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || '';
            if (!nextStatus) {
              return sendJson(
                { status: 'error', message: `Invalid status. Allowed: ${ALLOWED_ORDER_STATUSES.join(', ')}` },
                400
              );
            }
            if (dbUrl) {
              const updated = await updateOrderStatusInNeon(dbUrl, orderId, nextStatus);
              if (!updated) {
                return sendJson({ status: 'error', message: `Order ${orderId} not found.` }, 404);
              }
              return sendJson({
                status: 'success',
                message: 'Order status updated successfully.',
                orderId,
                orderStatus: nextStatus,
                storage: 'neon',
              });
            }
            await ensurePreviewOrdersLoaded();
            let matchedCount = 0;
            for (const o of memoryStore.orders) {
              if (o.orderId === orderId) {
                o.status = nextStatus;
                matchedCount += 1;
              }
            }
            if (matchedCount === 0) {
              return sendJson({ status: 'error', message: `Order ${orderId} not found.` }, 404);
            }
            await writePreviewOrders(memoryStore.orders);
            return sendJson({
              status: 'success',
              message: 'Order status updated successfully.',
              orderId,
              orderStatus: nextStatus,
              storage: 'preview-cache',
            });
          }

          if (pathname === '/api/user-data/enquiries') {
            if (method === 'GET') {
              if (!isAdminAuthenticated(req, dbUrl)) {
                return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
              }
              const enquiries = dbUrl
                ? await fetchEnquiriesFromNeon(dbUrl)
                : await readPreviewEnquiries();
              return sendJson({
                status: 'success',
                enquiries,
                storage: dbUrl ? 'neon' : 'preview-cache',
              });
            }
            if (method === 'POST') {
              const body = await readBody();
              const clean = sanitizeEnquiryPayload(body);
              if (!clean.name || clean.mobile.length !== 10) {
                return sendJson(
                  { status: 'error', message: 'Cannot save enquiry without name and valid 10-digit mobile number.' },
                  400
                );
              }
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
              return sendJson({
                status: 'success',
                message: 'Enquiry saved successfully.',
                enquiry: entry,
                crmSynced,
                storage: dbUrl ? 'neon' : 'preview-cache',
              });
            }
          }

          if (pathname === '/api/user-data/traffic') {
            if (method === 'POST') {
              const body = await readBody();
              if (dbUrl) {
                const recorded = await recordPageVisitInNeon(dbUrl, body);
                return sendJson({ status: 'success', recorded, storage: 'neon' });
              }
              const recorded = await recordPreviewPageVisit(body);
              return sendJson({ status: 'success', recorded, storage: 'preview-cache' });
            }
            if (method === 'GET') {
              if (!isAdminAuthenticated(req, dbUrl)) {
                return sendJson({ status: 'error', message: 'Admin authentication required.' }, 401);
              }
              const days = url.searchParams.get('days') || '30';
              const channel = url.searchParams.get('channel') || 'all';
              if (dbUrl) {
                const analytics = await fetchTrafficAnalyticsFromNeon(dbUrl, { days, channel });
                return sendJson({ status: 'success', ...analytics, days, channel, storage: 'neon' });
              }
              const analytics = await fetchPreviewTrafficAnalytics({ days, channel });
              return sendJson({ status: 'success', ...analytics, days, channel, storage: 'preview-cache' });
            }
          }

          // --- Geo Domain ---
          if (pathname.startsWith('/api/geo/')) {
            const geoAction = pathname.replace('/api/geo/', '');
            const envKey = process.env.GOOGLE_MAPS_API_KEY;
            const mapsApiKey = (!envKey || envKey === 'placeholder' || envKey.includes('placeholder'))
              ? 'AIzaSyCKvKnwuiCfVbgmFgAp_EP17GV9PuGvy5M'
              : envKey;

            if (geoAction === 'config') {
              return sendJson({ apiKey: mapsApiKey });
            }

            if (geoAction === 'reverse' || geoAction === 'reverse-geocode') {
              const lat = parseFloat(url.searchParams.get('lat') || '23.4068');
              const lon = parseFloat(url.searchParams.get('lon') || '88.4992');

              if (mapsApiKey) {
                try {
                  const googleUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&region=in&key=${mapsApiKey}`;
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

                    const address = {
                      road: pick('route'),
                      suburb: pick('neighborhood', 'sublocality_level_3', 'sublocality_level_2'),
                      city: pick('locality', 'postal_town', 'sublocality_level_1') || 'Krishnanagar',
                      state: pick('administrative_area_level_1') || 'West Bengal',
                      postcode: pick('postal_code') || '741101',
                      country: pick('country') || 'India',
                    };

                    return sendJson({
                      address,
                      display_name: best.formatted_address || '',
                      lat: String(lat),
                      lon: String(lon),
                    });
                  }
                } catch (err) {
                  console.warn('[Geo] Google reverse geocode failed, falling back to Nominatim:', err.message);
                }
              }

              // Fallback to OpenStreetMap/Nominatim
              try {
                const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&addressdetails=1`;
                const r = await fetch(nominatimUrl, { headers: { 'User-Agent': 'ABigEngine-Dev/1.0' } });
                const json = await r.json();
                return sendJson(json);
              } catch (e) {
                return sendJson({
                  display_name: 'Krishnanagar, Nadia, West Bengal, India',
                  address: { city: 'Krishnanagar', state: 'West Bengal', postcode: '741101' },
                });
              }
            }

            if (geoAction === 'search' || geoAction === 'geocode') {
              const q = url.searchParams.get('q') || '';

              if (mapsApiKey && q.length >= 2) {
                try {
                  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'X-Goog-Api-Key': mapsApiKey,
                      'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location,places.types',
                    },
                    body: JSON.stringify({
                      textQuery: q,
                      regionCode: 'IN',
                      pageSize: 5,
                    }),
                  });
                  const data = await r.json();

                  if (r.ok && data.places && data.places.length > 0) {
                    const results = data.places.map((p) => ({
                      lat: String(p.location?.latitude ?? ''),
                      lon: String(p.location?.longitude ?? ''),
                      display_name: [p.displayName?.text, p.formattedAddress].filter(Boolean).join(', '),
                      type: p.types?.[0] || 'place',
                    })).filter((p) => p.lat && p.lon);

                    return sendJson(results);
                  }
                } catch (err) {
                  console.warn('[Geo] Google Places searchText failed, falling back:', err.message);
                }
              }

              // Fallback
              try {
                const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&addressdetails=1&countrycodes=in&limit=5`;
                const r = await fetch(nominatimUrl, { headers: { 'User-Agent': 'ABigEngine-Dev/1.0' } });
                const json = await r.json();
                return sendJson(json);
              } catch (e) {
                return sendJson([]);
              }
            }

            if (geoAction === 'pincode') {
              const pincode = url.searchParams.get('pincode') || '';
              if (mapsApiKey && pincode) {
                try {
                  const googleUrl = `https://maps.googleapis.com/maps/api/geocode/json?components=postal_code:${encodeURIComponent(pincode)}|country:IN&key=${mapsApiKey}`;
                  const r = await fetch(googleUrl);
                  const data = await r.json();
                  if (data.status === 'OK' && data.results && data.results[0]?.geometry?.location) {
                    const loc = data.results[0].geometry.location;
                    return sendJson({ lat: loc.lat, lon: loc.lng });
                  }
                } catch (err) {
                  console.warn('[Geo] Google pincode geocoding failed:', err.message);
                }
              }

              return sendJson({ lat: 23.4063, lon: 88.5022 });
            }

            return sendJson({ status: 'success' });
          }

          // --- Auth Domain ---
          if (pathname === '/api/auth/verify-otp') {
            const body = await readBody().catch(() => ({}));
            const msg91Key = getConfiguredMsg91AuthKey();
            let verifiedMobile = '';
            if (msg91Key) {
              const verification = await verifyMsg91AccessTokenNode(body?.accessToken);
              if (!verification.mobile) {
                return sendJson({ status: 'error', message: verification.reason || 'OTP verification failed.' }, verification.status || 401);
              }
              verifiedMobile = verification.mobile;
            } else if (dbUrl) {
              return sendJson({ status: 'error', message: 'OTP verification is not configured on the server (missing MSG91_AUTH_KEY).' }, 500);
            } else {
              const jwtMeta = parseMsg91WidgetJwtMeta(body?.accessToken);
              if (!jwtMeta) {
                return sendJson({ status: 'error', message: 'Invalid OTP verification token.' }, 401);
              }
              const enteredMobile = String(body?.mobile || memoryStore.devSessionMobile || '').replace(/\D/g, '').slice(-10);
              if (enteredMobile.length !== 10) {
                return sendJson({ status: 'error', message: 'Valid 10-digit mobile number is required.' }, 400);
              }
              verifiedMobile = enteredMobile;
            }
            memoryStore.devSessionMobile = verifiedMobile;
            const customerToken = signCustomerSessionToken(verifiedMobile);
            return sendJson(
              { status: 'success', mobile: verifiedMobile },
              200,
              { 'Set-Cookie': buildCustomerSetCookieHeader(customerToken, isRequestSecure(req)) }
            );
          }

          if (pathname === '/api/auth/logout') {
            memoryStore.profile = null;
            memoryStore.devSessionMobile = null;
            return sendJson(
              { status: 'success' },
              200,
              { 'Set-Cookie': buildCustomerClearCookieHeader(isRequestSecure(req)) }
            );
          }

          const verifiedCustomer = getVerifiedCustomerFromHeaders(req.headers);
          const devManagerEligible = isAuthorizedDevManagerCustomer(verifiedCustomer);

          if (pathname === '/api/admin/me' && method === 'GET') {
            if (!dbUrl) {
              return sendJson({
                status: 'success',
                authenticated: true,
                storage: 'preview-cache',
                needsSetup: false,
                devManagerEligible,
              });
            }
            if (isAdminAuthenticated(req, dbUrl)) {
              return sendJson({
                status: 'success',
                authenticated: true,
                storage: 'neon',
                needsSetup: false,
                devManagerEligible,
              });
            }
            const storedHash = await getEffectiveAdminHash(dbUrl);
            return sendJson(
              {
                status: 'error',
                authenticated: false,
                storage: 'neon',
                needsSetup: !storedHash,
                devManagerEligible,
                message: storedHash ? 'Authentication required.' : 'Set an initial admin password.',
              },
              401
            );
          }

          if (pathname === '/api/admin/setup' && method === 'POST') {
            if (!dbUrl) {
              return sendJson({ status: 'error', message: 'Setup requires DATABASE_URL.' }, 400);
            }
            const existingHash = await getEffectiveAdminHash(dbUrl);
            if (existingHash) {
              return sendJson({ status: 'error', message: 'Admin password is already configured.' }, 403);
            }
            const body = await readBody();
            const pw = String(body?.password || '');
            if (pw.length < 8 || pw.length > 128) {
              return sendJson({ status: 'error', message: 'Password must be between 8 and 128 characters.' }, 400);
            }
            const newHash = await createAdminPasswordHash(pw);
            await setAdminPasswordHashInNeon(dbUrl, newHash);
            const token = signAdminSessionToken();
            return sendJson(
              { status: 'success', token, storage: 'neon' },
              200,
              { 'Set-Cookie': buildAdminSetCookieHeader(token, isRequestSecure(req)) }
            );
          }

          if (pathname === '/api/admin/login' && method === 'POST') {
            if (!dbUrl) {
              return sendJson({ status: 'success', storage: 'preview-cache' });
            }
            const body = await readBody();
            const pw = String(body?.password || '');
            const storedHash = await getEffectiveAdminHash(dbUrl);
            if (!pw || !storedHash || !(await verifyAdminPassword(pw, storedHash))) {
              return sendJson({ status: 'error', message: 'Incorrect password.' }, 401);
            }
            const token = signAdminSessionToken();
            return sendJson(
              { status: 'success', token, storage: 'neon' },
              200,
              { 'Set-Cookie': buildAdminSetCookieHeader(token, isRequestSecure(req)) }
            );
          }

          if (pathname === '/api/admin/logout' && method === 'POST') {
            return sendJson(
              { status: 'success' },
              200,
              { 'Set-Cookie': buildAdminClearCookieHeader(isRequestSecure(req)) }
            );
          }

          if (pathname === '/api/admin/change-password' && method === 'POST') {
            if (!isAdminAuthenticated(req, dbUrl)) {
              return sendJson({ status: 'error', message: 'Authentication required.' }, 401);
            }
            if (!dbUrl) {
              return sendJson({ status: 'success', message: 'Preview mode — password not persisted without DATABASE_URL.' });
            }
            const body = await readBody();
            const currentPassword = String(body?.currentPassword || '');
            const newPassword = String(body?.newPassword || '');
            if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
              return sendJson({ status: 'error', message: 'Current password and an 8-128 char new password are required.' }, 400);
            }
            const storedHash = await getEffectiveAdminHash(dbUrl);
            if (!storedHash || !(await verifyAdminPassword(currentPassword, storedHash))) {
              return sendJson({ status: 'error', message: 'Current password is incorrect.' }, 400);
            }
            const newHash = await createAdminPasswordHash(newPassword);
            await setAdminPasswordHashInNeon(dbUrl, newHash);
            return sendJson({ status: 'success', message: 'Password updated successfully.' });
          }

          if (pathname === '/api/admin/reset-password-hash' && method === 'POST') {
            if (!verifySameOriginHeaders(req.headers)) {
              return sendJson({ status: 'error', message: 'Invalid request origin.' }, 403);
            }
            if (!verifiedCustomer) {
              return sendJson({ status: 'error', message: 'Verified customer login required.' }, 401);
            }
            if (!devManagerEligible) {
              return sendJson({ status: 'error', message: 'Restricted exclusively to Development Manager Arup Mondal.' }, 403);
            }
            const body = await readBody();
            const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
            if (newPassword.length < 8 || newPassword.length > 128) {
              return sendJson({ status: 'error', message: 'New password must be between 8 and 128 characters.' }, 400);
            }
            const newHash = await createAdminPasswordHash(newPassword);
            if (dbUrl) {
              await setAdminPasswordHashInNeon(dbUrl, newHash);
            } else {
              await setPreviewAdminPasswordHash(newHash);
            }
            const token = signAdminSessionToken();
            return sendJson(
              {
                status: 'success',
                token,
                storage: dbUrl ? 'neon' : 'preview-cache',
                message: dbUrl
                  ? 'Admin password hash reset successfully in Neon PostgreSQL.'
                  : 'Admin password hash reset in preview storage.',
              },
              200,
              { 'Set-Cookie': buildAdminSetCookieHeader(token, isRequestSecure(req)) }
            );
          }

          // --- Razorpay Domain ---
          if (pathname.startsWith('/api/razorpay/')) {
            const rzpPath = pathname.replace(/^\/api\/razorpay\/?/, '');
            const cleanSecret = (val) => {
              const s = String(val || '').trim().replace(/^["']|["']$/g, '').trim();
              return !s || s.toLowerCase().includes('placeholder') ? '' : s;
            };
            const keyId = cleanSecret(process.env.RAZORPAY_KEY_ID);
            const keySecret = cleanSecret(process.env.RAZORPAY_KEY_SECRET);
            const mode = keyId.startsWith('rzp_live_') ? 'live' : 'test';

            if (rzpPath === 'config' && method === 'GET') {
              if (!keyId || !keySecret) {
                return sendJson({ success: false, error: 'Payment gateway is not configured (missing RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).' }, 500);
              }
              return sendJson({ success: true, keyId, mode });
            }

            if (rzpPath === 'create-order' && method === 'POST') {
              if (!keyId || !keySecret) {
                return sendJson({ success: false, error: 'Payment gateway is not configured (missing RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).' }, 500);
              }
              const body = await readBody();
              const amount = Number(body?.amount);
              const receipt = String(body?.receipt || `ABE-${Date.now()}`).trim().slice(0, 40);
              if (!Number.isFinite(amount) || amount <= 0) {
                return sendJson({ success: false, error: 'A valid amount is required.' }, 400);
              }
              const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
              const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
                method: 'POST',
                headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount: Math.round(amount * 100), currency: 'INR', receipt }),
              });
              const order = await rzpRes.json().catch(() => ({}));
              if (!rzpRes.ok) {
                return sendJson({ success: false, error: order?.error?.description || 'Razorpay order creation failed.' }, 500);
              }
              return sendJson({ success: true, order, keyId, mode });
            }

            if (rzpPath === 'verify-payment' && method === 'POST') {
              if (!keySecret) {
                return sendJson({ success: false, error: 'Payment gateway is not configured.' }, 500);
              }
              const body = await readBody();
              const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body || {};
              if (!razorpay_order_id || !razorpay_payment_id || typeof razorpay_signature !== 'string' || !/^[0-9a-f]+$/i.test(razorpay_signature)) {
                return sendJson({ success: true, verified: false });
              }
              const { createHmac, timingSafeEqual } = await import('node:crypto');
              const expectedHex = createHmac('sha256', keySecret)
                .update(`${razorpay_order_id}|${razorpay_payment_id}`)
                .digest('hex');
              const a = Buffer.from(expectedHex, 'hex');
              const b = Buffer.from(razorpay_signature, 'hex');
              const verified = a.length === b.length && timingSafeEqual(a, b);
              return sendJson({ success: true, verified });
            }

            return sendJson({ success: false, error: 'Not found.' }, 404);
          }

          // Default fallback for any unhandled /api/* route
          return sendJson({ status: 'success', data: null });
        } catch (error) {
          console.error(`[Dev API Error] ${method} ${pathname}:`, error?.message || error);
          return sendJson({ status: 'error', message: error?.message || 'Internal server error' }, 500);
        }
      });
    },
  };
}
