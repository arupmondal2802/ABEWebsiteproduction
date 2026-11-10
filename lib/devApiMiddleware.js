// lib/devApiMiddleware.js
// Built-in dev server API handler for AI Studio environment.
// Resolves /api/* routes directly without requiring external ports (e.g. 8787 or 3001).

import {
  PRODUCT_CATEGORIES,
  OUR_PRODUCTS,
  HOMEPAGE_BANNERS,
} from './productsCatalog.js';
import { normalizeBannersList } from './bannerHelpers.js';

const MAIN_CONTENT_URL =
  process.env.MAIN_CONTENT_BACKEND_URL ||
  'https://script.google.com/macros/s/AKfycbxzQSenquX_QqEgMibJJ8ThzeRAYrApactMiEOTGr7jlDGM-Kc5wJxNez0lOlDZKO9B/exec';

const USER_DATA_URL =
  process.env.USER_DATA_BACKEND_URL ||
  'https://script.google.com/macros/s/AKfycbywFH4doHPx65ymiiQieH8WpkOBn2Spfio5_SlL05Wa09FGPA44H3Z0aJR5byZusBPc/exec';

// Simple in-memory cache with short TTL for fresh database updates
const cache = new Map();
const CACHE_TTL = 15 * 1000; // 15 seconds to reflect database updates quickly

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

// In-memory data store for mutations (orders, profiles, reviews, blocks)
const memoryStore = {
  reviews: [],
  orders: [],
  enquiries: [],
  profile: null,
  hubs: null,
  slotBlocks: [],
  coupons: null,
  addonAvailability: null,
  banners: [...HOMEPAGE_BANNERS],
};

export function devApiPlugin() {
  return {
    name: 'dev-api-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) {
          return next();
        }

        const url = new URL(req.url, 'http://localhost:3000');
        const pathname = url.pathname;
        const method = req.method || 'GET';

        const sendJson = (data, statusCode = 200) => {
          res.statusCode = statusCode;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
        };

        const readBody = () =>
          new Promise((resolve) => {
            let body = '';
            req.on('data', (chunk) => {
              body += chunk;
            });
            req.on('end', () => {
              try {
                resolve(body ? JSON.parse(body) : {});
              } catch {
                resolve({});
              }
            });
          });

        try {
          // --- Main Content Domain ---
          if (pathname === '/api/content/homepage') {
            const rawData = await getCachedOrFetch(
              'homepage',
              async (signal) => {
                const r = await fetch(`${MAIN_CONTENT_URL}?action=getHomepageData`, { signal });
                return await r.json();
              },
              { status: 'success', reels: [], testimonials: [], banners: [] }
            );

            // Fetch updated banners from database / memoryStore
            const databaseBanners = (memoryStore.banners && memoryStore.banners.length > 0)
              ? memoryStore.banners
              : normalizeBannersList(rawData.banners || []);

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

            if (singleId) {
              const matchedProd = OUR_PRODUCTS.find((p) => p.id === singleId);
              if (matchedProd) return sendJson({ status: 'success', service: matchedProd });
            }

            const category = url.searchParams.get('category');
            const catLower = (category || '').trim().toLowerCase();

            if (
              catLower === 'our products' ||
              catLower === 'products' ||
              catLower === 'services- segments asc' ||
              catLower === 'services-segmentsasc'
            ) {
              return sendJson({ status: 'success', services: OUR_PRODUCTS });
            }

            const matchedCat = PRODUCT_CATEGORIES.find(
              (c) => c.name.toLowerCase() === catLower || c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') === catLower
            );
            if (matchedCat) {
              const filtered = OUR_PRODUCTS.filter((p) => p.productCategoryId === matchedCat.id);
              return sendJson({ status: 'success', services: filtered });
            }

            const cacheKey = category ? `services-${category}` : 'services-all';
            const fetchUrl = category
              ? `${MAIN_CONTENT_URL}?action=getServicesByCategory&category=${encodeURIComponent(category)}`
              : `${MAIN_CONTENT_URL}?action=getAllServices`;

            const data = await getCachedOrFetch(
              cacheKey,
              async (signal) => {
                const r = await fetch(fetchUrl, { signal });
                return await r.json();
              },
              { status: 'success', services: [] }
            );

            // If fetching all services (no category), include OUR_PRODUCTS
            if (!category) {
              const existingIds = new Set((data.services || []).map((s) => s.id));
              const combined = [...(data.services || [])];
              for (const prod of OUR_PRODUCTS) {
                if (!existingIds.has(prod.id)) {
                  combined.push(prod);
                  existingIds.add(prod.id);
                }
              }
              return sendJson({ status: 'success', services: combined });
            }

            return sendJson(data);
          }

          if (pathname === '/api/content/car-data') {
            const data = await getCachedOrFetch(
              'car-data',
              async (signal) => {
                const r = await fetch(`${MAIN_CONTENT_URL}?action=getCarData`, { signal });
                return await r.json();
              },
              { status: 'success', carData: [] }
            );
            return sendJson(data);
          }

          if (pathname === '/api/content/product-categories') {
            return sendJson({ status: 'success', productCategories: PRODUCT_CATEGORIES });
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
            return sendJson({ status: 'success', counts: {} });
          }

          if (pathname === '/api/user-data/profile') {
            if (method === 'GET') {
              if (memoryStore.profile) {
                return sendJson({ status: 'success', profile: memoryStore.profile, orders: memoryStore.orders });
              }
              return sendJson({ status: 'notFound' }, 200);
            } else {
              const body = await readBody();
              memoryStore.profile = { ...memoryStore.profile, ...body };
              return sendJson({ status: 'success', profile: memoryStore.profile });
            }
          }

          if (pathname === '/api/user-data/orders') {
            if (method === 'GET') {
              return sendJson({ status: 'success', orders: memoryStore.orders });
            } else {
              const body = await readBody();
              const newOrders = Array.isArray(body) ? body : [body];
              memoryStore.orders.push(...newOrders);
              return sendJson({ status: 'success', orders: newOrders });
            }
          }

          if (pathname === '/api/user-data/enquiries') {
            const body = await readBody();
            memoryStore.enquiries.push(body);
            return sendJson({ status: 'success', message: 'Enquiry received' });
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
            return sendJson({ status: 'success', mobile: '919403893552' });
          }

          if (pathname === '/api/auth/logout') {
            memoryStore.profile = null;
            return sendJson({ status: 'success' });
          }

          if (pathname === '/api/admin/me') {
            return sendJson({ status: 'success', authenticated: true });
          }

          if (pathname === '/api/admin/login') {
            return sendJson({ status: 'success' });
          }

          // --- Razorpay Domain ---
          if (pathname === '/api/razorpay/create-order') {
            return sendJson({
              success: true,
              order: {
                id: `order_${Date.now()}`,
                amount: 50000,
                currency: 'INR',
              },
            });
          }

          if (pathname === '/api/razorpay/verify-payment') {
            return sendJson({ success: true, verified: true });
          }

          // Default fallback for any unhandled /api/* route
          return sendJson({ status: 'success', data: null });
        } catch (error) {
          console.error(`[Dev API Error] ${method} ${pathname}:`, error);
          return sendJson({ status: 'error', message: error.message }, 500);
        }
      });
    },
  };
}
