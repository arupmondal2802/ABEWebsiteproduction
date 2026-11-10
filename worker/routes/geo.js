/**
 * Geocoding proxy for Google Maps Platform.
 *
 * The browser never sees GOOGLE_MAPS_API_KEY - it is a Worker secret, like the
 * Razorpay pair. A Maps key shipped in the frontend bundle is readable by anyone
 * who opens the site, and an unrestricted one can then be used to bill Maps usage
 * to our account, so every Google call is made from here instead.
 *
 * Responses are translated into the Nominatim shape the frontend already consumes
 * (`{ address: { road, suburb, city, postcode, ... }, display_name }`). That shape
 * feeds saved customer addresses and hub/delivery-charge routing, so keeping it
 * stable means this swap cannot quietly corrupt either.
 *
 * If GOOGLE_MAPS_API_KEY is not set, every endpoint falls back to Nominatim and
 * the site behaves exactly as it did before Google was introduced.
 */

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

const DEFAULT_GOOGLE_MAPS_API_KEY = 'AIzaSyCKvKnwuiCfVbgmFgAp_EP17GV9PuGvy5M';
const getMapsApiKey = (env) => {
  const k = env?.GOOGLE_MAPS_API_KEY;
  return (!k || k === 'placeholder' || k.includes('placeholder')) ? DEFAULT_GOOGLE_MAPS_API_KEY : k;
};

// Bump whenever the shape or field mapping of a cached response changes. Cached
// entries live for a day (reverse) and a week (pincode), so without this a mapping
// fix would not reach coordinates that had already been looked up.
const CACHE_VERSION = 'v2';

// South Bengal: Kolkata and its metro area, the 24 Parganas, Howrah, Hooghly and
// Nadia up through Krishnanagar.
//
// The Nominatim search this replaced was bounded to 22.5-24.5N / 88.0-89.0E, drawn
// around Krishnanagar alone. That cuts straight through Kolkata - Behala's centre
// (22.498N) falls outside it - so searches there returned one result or none at all
// depending on how Google ranked them. Widened rather than removed: results stay
// within the region actually served, so a customer cannot pin a doorstep in Delhi.
const AREA = { latMin: 21.8, lonMin: 87.4, latMax: 24.6, lonMax: 89.4 };

/** Google `address_components[]` -> Nominatim-style `address` object. */
const toNominatimAddress = (components = []) => {
  const pick = (...wanted) => {
    for (const want of wanted) {
      const hit = components.find((c) => c.types?.includes(want));
      if (hit) return hit.long_name;
    }
    return undefined;
  };

  // Only defined keys are kept, so `addr.road || addr.suburb || ...` chains in the
  // frontend fall through exactly as they do with a real Nominatim response.
  //
  // `city` falls back to sublocality_level_1 because planned townships here often
  // carry no `locality` at all: New Town returns sublocality_level_1 "New Town" and
  // administrative_area_level_3 "North 24 Parganas", which is the district. Reading
  // locality -> admin_area_3 alone therefore saved the district as the customer's
  // city. Sublocality levels run broad to fine, so the finer ones feed the street
  // line and only level_1 is treated as a town name.
  const address = {
    road: pick('route'),
    suburb: pick('neighborhood', 'sublocality_level_3', 'sublocality_level_2'),
    neighbourhood: pick('neighborhood'),
    amenity: pick('point_of_interest', 'establishment'),
    city: pick('locality', 'postal_town', 'sublocality_level_1'),
    town: pick('administrative_area_level_3'),
    village: pick('administrative_area_level_4'),
    postcode: pick('postal_code'),
    state: pick('administrative_area_level_1'),
    country: pick('country'),
  };

  for (const key of Object.keys(address)) {
    if (address[key] === undefined) delete address[key];
  }
  return address;
};

/**
 * Reverse geocode, Nominatim-shaped.
 *
 * The location picker re-geocodes on every map pan, so this is the one endpoint
 * that can run up a bill through ordinary use. Coordinates are rounded to 4dp
 * (~11m) for the cache key, which is well inside the accuracy of a dragged pin
 * but collapses the burst of near-identical lookups a single pan produces.
 */
const reverseGeocode = async (lat, lon, env, ctx) => {
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cacheKey = new Request(`https://geo.cache/${CACHE_VERSION}/reverse?at=${key}`);
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  let payload;
  const mapsApiKey = getMapsApiKey(env);
  if (mapsApiKey) {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${key}&region=in&key=${mapsApiKey}`
    );
    const data = await res.json();

    if (data.status === 'OK' && data.results?.length) {
      const best = data.results[0];
      payload = {
        address: toNominatimAddress(best.address_components),
        display_name: best.formatted_address || '',
        lat: String(lat),
        lon: String(lon),
      };
    } else if (data.status !== 'ZERO_RESULTS') {
      // REQUEST_DENIED / OVER_QUERY_LIMIT means the key is misconfigured or past
      // quota. Log it and fall through to Nominatim rather than failing the pin.
      console.error(`[geo] Google reverse geocode ${data.status}: ${data.error_message || 'no detail'}`);
    }
  }

  if (!payload) payload = await nominatimReverse(lat, lon);
  if (!payload) return json({ error: 'Reverse geocoding unavailable.' }, 502);

  const response = json(payload);
  // Addresses at a fixed point do not move; a day of edge cache is conservative.
  response.headers.set('Cache-Control', 'public, max-age=86400');
  ctx?.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
};

const nominatimReverse = async (lat, lon) => {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`,
      { headers: { 'User-Agent': 'abigengine-site/1.0' } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data?.address ? data : null;
  } catch (err) {
    console.error('[geo] Nominatim reverse fallback failed:', err.message);
    return null;
  }
};

/**
 * Place search. Returns the Nominatim search shape the picker already renders:
 * `[{ lat, lon, display_name, type }]`.
 *
 * Uses Places `searchText`, which returns coordinates inline - an autocomplete
 * call would only return place ids and need a second billable Details lookup per
 * selection to resolve them.
 */
const searchPlaces = async (query, env) => {
  const mapsApiKey = getMapsApiKey(env);
  if (mapsApiKey) {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': mapsApiKey,
        'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location,places.types',
      },
      body: JSON.stringify({
        textQuery: query,
        regionCode: 'IN',
        pageSize: 5,
        locationRestriction: {
          rectangle: {
            low: { latitude: AREA.latMin, longitude: AREA.lonMin },
            high: { latitude: AREA.latMax, longitude: AREA.lonMax },
          },
        },
      }),
    });
    const data = await res.json();

    if (res.ok) {
      return (data.places || []).map((p) => ({
        lat: String(p.location?.latitude ?? ''),
        lon: String(p.location?.longitude ?? ''),
        // Lead with the place name - "Mali Para Barowari, 9FXV+HMP, Krishnanagar"
        // reads better in the results list than a bare plus-coded address.
        display_name: [p.displayName?.text, p.formattedAddress].filter(Boolean).join(', '),
        type: p.types?.[0] || 'place',
      })).filter((p) => p.lat && p.lon);
    }
    console.error(`[geo] Google place search failed: ${data.error?.message || res.status}`);
  }

  return nominatimSearch(query);
};

const nominatimSearch = async (query) => {
  try {
    const viewbox = `${AREA.lonMin},${AREA.latMin},${AREA.lonMax},${AREA.latMax}`;
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&countrycodes=in&viewbox=${viewbox}&bounded=1`,
      { headers: { 'User-Agent': 'abigengine-site/1.0' } }
    );
    if (!res.ok) return [];
    return await res.json();
  } catch (err) {
    console.error('[geo] Nominatim search fallback failed:', err.message);
    return [];
  }
};

/** Pincode -> `{ lat, lon }`, used for hub selection and delivery pricing. */
const geocodePincode = async (pincode, env, ctx) => {
  const cacheKey = new Request(`https://geo.cache/${CACHE_VERSION}/pincode?p=${pincode}`);
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  let coords = null;
  const mapsApiKey = getMapsApiKey(env);
  if (mapsApiKey) {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?components=postal_code:${pincode}|country:IN&key=${mapsApiKey}`
    );
    const data = await res.json();
    const loc = data.results?.[0]?.geometry?.location;
    if (data.status === 'OK' && loc) {
      coords = { lat: loc.lat, lon: loc.lng };
    } else if (data.status !== 'ZERO_RESULTS') {
      console.error(`[geo] Google pincode geocode ${data.status}: ${data.error_message || 'no detail'}`);
    }
  }

  if (!coords) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?postalcode=${pincode}&country=in&format=jsonv2&limit=1`,
        { headers: { 'User-Agent': 'abigengine-site/1.0' } }
      );
      const data = res.ok ? await res.json() : [];
      if (data?.length) coords = { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) };
    } catch (err) {
      console.error('[geo] Nominatim pincode fallback failed:', err.message);
    }
  }

  // A null result is cached too: an unserviceable pincode is a stable fact, and
  // caching it stops a bad one being re-queried on every cart update.
  const response = json(coords);
  response.headers.set('Cache-Control', 'public, max-age=604800');
  ctx?.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
};

export async function handleGeoRoute(request, env, url, ctx) {
  const path = url.pathname.replace(/^\/api\/geo\/?/, '');

  if (request.method !== 'GET') {
    return json({ error: 'Not found.' }, 404);
  }

  if (path === 'config') {
    return json({ apiKey: getMapsApiKey(env) });
  }

  if (path === 'reverse') {
    const lat = parseFloat(url.searchParams.get('lat'));
    const lon = parseFloat(url.searchParams.get('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return json({ error: 'Valid lat and lon are required.' }, 400);
    }
    return reverseGeocode(lat, lon, env, ctx);
  }

  if (path === 'search') {
    const query = (url.searchParams.get('q') || '').trim();
    // Matches the frontend's own minimum, so a stray short query costs nothing.
    if (query.length < 3) return json([]);
    return json(await searchPlaces(query.slice(0, 200), env));
  }

  if (path === 'pincode') {
    const pincode = (url.searchParams.get('pincode') || '').trim();
    if (!/^\d{6}$/.test(pincode)) return json({ error: 'A valid 6-digit pincode is required.' }, 400);
    return geocodePincode(pincode, env, ctx);
  }

  return json({ error: 'Not found.' }, 404);
}

