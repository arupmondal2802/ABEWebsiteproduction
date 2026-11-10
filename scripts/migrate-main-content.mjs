// One-off migration: pulls data from the live "Main Content backend" Google Apps Script and
// bulk-inserts it into the new Postgres schema (db/schema.ts). Uses the plain `pg` driver (not
// @neondatabase/serverless) — see scripts/migrate-user-data.mjs's header comment for why.
//
// IMPORTANT — unlike migrate-user-data.mjs, this script is NOT safely re-runnable forever for
// every domain it touches:
//   - services: HAS a stable id (ON CONFLICT (id) DO UPDATE) — safe to re-run anytime.
//   - reels / testimonials / banners / car_brands / car_models / car_variants: the source Sheets
//     have NO stable id at all (rows are positional; the car-data tree literally uses names as
//     keys). This script DELETEs and re-inserts these wholesale on every run. That's fine as a
//     one-time backfill BEFORE the admin CMS goes live for writes, but running it again AFTER
//     real admin edits exist would silently wipe them. Do not add this to any recurring job.
//
// Usage: npm run db:migrate-main-content   (reads DATABASE_URL from .env.local)
import pg from 'pg';
import { HOMEPAGE_BANNERS } from '../lib/productsCatalog.js';

const MAIN_CONTENT_BACKEND_URL = process.env.MAIN_CONTENT_BACKEND_URL
  || 'https://script.google.com/macros/s/AKfycbxzQSenquX_QqEgMibJJ8ThzeRAYrApactMiEOTGr7jlDGM-Kc5wJxNez0lOlDZKO9B/exec';
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add it to .env.local (or export it) before running this.');
  process.exit(1);
}

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: /sslmode=require/.test(DATABASE_URL) ? { rejectUnauthorized: false } : false,
});
await client.connect();

const sql = async (strings, ...values) => {
  let text = strings[0];
  for (let i = 0; i < values.length; i++) text += `$${i + 1}` + strings[i + 1];
  const result = await client.query(text, values);
  return result.rows;
};

const fetchAction = async (action) => {
  const url = new URL(MAIN_CONTENT_BACKEND_URL);
  url.searchParams.set('action', action);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`${action} failed: HTTP ${res.status}`);
  const data = await res.json();
  if (data.status !== 'success') throw new Error(`${action} failed: ${data.message}`);
  return data;
};

const extractUrls = (raw) => (String(raw).match(/https?:\/\/[^\s",\[\]{}]+/g) || []);

// For a field whose column is text[]. Handles: already an array, a JSON-array-looking string, or
// a raw unparsed string (the live API's own recovery already failed) — logs a warning in the last case.
const toTextArray = (raw, { serviceId, field, urlLike }) => {
  if (Array.isArray(raw)) return raw;
  if (raw === undefined || raw === null || raw === '') return [];
  console.warn(`[services] ${serviceId}: field '${field}' was an unparsed string, recovering — raw: ${String(raw).slice(0, 200)}`);
  if (urlLike) return extractUrls(raw);
  return String(raw).split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
};

// For a field whose column is jsonb and the app expects an array shape.
const toJsonArray = (raw, { serviceId, field }) => {
  if (Array.isArray(raw)) return raw;
  if (raw === undefined || raw === null || raw === '') return [];
  console.warn(`[services] ${serviceId}: field '${field}' was an unparsed string, defaulting to [] — raw: ${String(raw).slice(0, 200)}`);
  return [];
};

// For a field whose column is jsonb and the app expects an object shape.
const toJsonObject = (raw, { serviceId, field }) => {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (raw === undefined || raw === null || raw === '') return {};
  console.warn(`[services] ${serviceId}: field '${field}' was an unparsed string, defaulting to {} — raw: ${String(raw).slice(0, 200)}`);
  return {};
};

// mrp/sizePricing/comparisonTable/faqs: nullable jsonb, no forced shape — pass through whatever
// the source has (including the confirmed-legitimate scalar-string mrp case), only guard against
// an unparsed-string sizePricing (which the app always expects to be an object or absent).
const toNullableJsonAsIs = (raw) => (raw === undefined || raw === '' ? null : raw);

// The live sheet has genuine id collisions — confirmed 30 groups (29 of 4 rows, 1 of 5), all
// within Tyre Replacement, each group being entirely different tyre products (not the same
// product duplicated) that share one id, almost certainly a copy-paste error when bulk-adding
// rows. `id` is the Postgres primary key, so naively upserting would silently keep only the last
// row of each group and permanently lose the other real catalog items (confirmed: 91 rows would
// vanish this way). Fix: keep the first occurrence's original id (preserves whatever the live
// site's `.find()`-based lookups already resolve that id to), give every subsequent occurrence a
// suffixed id, and log every change clearly so it's visible and can be tidied up properly later
// (these suffixed ids are a safe stopgap, not a good permanent identifier).
const dedupeServiceIds = (services) => {
  const seen = new Map();
  let collisions = 0;
  const result = services.map((s) => {
    const count = (seen.get(s.id) || 0) + 1;
    seen.set(s.id, count);
    if (count === 1) return s;
    collisions++;
    const newId = `${s.id}__dup${count}`;
    console.warn(`[services] id collision: '${s.id}' used by multiple different products — reassigning "${s.title}" (segment: ${s.segment}) to '${newId}'`);
    return { ...s, id: newId };
  });
  return { services: result, collisions };
};

const migrateServices = async () => {
  const { services: rawServices } = await fetchAction('getAllServices');
  const { services, collisions } = dedupeServiceIds(rawServices);
  console.log(`Migrating ${services.length} services (${collisions} id collision(s) resolved)...`);
  for (const s of services) {
    if (s.mrp !== undefined && s.mrp !== null && typeof s.mrp !== 'object') {
      console.log(`[services] ${s.id} (${s.segment}) has scalar mrp: ${s.mrp}`);
    }
    if (typeof s.sizePricing === 'string') {
      console.warn(`[services] ${s.id}: sizePricing was an unparsed string, dropping — raw: ${String(s.sizePricing).slice(0, 200)}`);
    }
    if (s.price !== undefined && String(s.price).replace(/[^\d.]/g, '') === '' && s.price !== '') {
      console.warn(`[services] ${s.id}: price '${s.price}' has no parseable digits.`);
    }

    await sql`
      INSERT INTO services (id, segment, title, description, tagline, estimated_time, promo_text,
        price, mrp, size_pricing, image_urls, gallery_urls, features, included_features,
        specifications, addons, comparison_table, faqs, tyre_brand, tyre_model, tyre_width,
        tyre_profile, tyre_radius, tyre_load_index, tyre_speed_rating)
      VALUES (${s.id}, ${s.segment || ''}, ${s.title || ''}, ${s.description || ''}, ${s.tagline || ''},
        ${s.estimatedTime || ''}, ${s.promoText || ''},
        ${s.price !== undefined && s.price !== null ? String(s.price) : null},
        ${JSON.stringify(toNullableJsonAsIs(s.mrp))},
        ${typeof s.sizePricing === 'object' && s.sizePricing !== null ? JSON.stringify(s.sizePricing) : null},
        ${toTextArray(s.imageUrls, { serviceId: s.id, field: 'imageUrls', urlLike: true })},
        ${toTextArray(s.galleryUrls, { serviceId: s.id, field: 'galleryUrls', urlLike: true })},
        ${toTextArray(s.features, { serviceId: s.id, field: 'features', urlLike: false })},
        ${JSON.stringify(toJsonArray(s.includedFeatures, { serviceId: s.id, field: 'includedFeatures' }))},
        ${JSON.stringify(toJsonObject(s.specifications, { serviceId: s.id, field: 'specifications' }))},
        ${JSON.stringify(toJsonArray(s.addons, { serviceId: s.id, field: 'addons' }))},
        ${typeof s.comparisonTable === 'string' ? null : JSON.stringify(toNullableJsonAsIs(s.comparisonTable))},
        ${typeof s.faqs === 'string' ? null : JSON.stringify(toNullableJsonAsIs(s.faqs))},
        ${s.tyre_brand || null}, ${s.tyre_model || null}, ${s.tyre_width || null},
        ${s.tyre_profile || null}, ${s.tyre_radius || null}, ${s.tyre_loadIndex || null}, ${s.tyre_speedRating || null})
      ON CONFLICT (id) DO UPDATE SET
        segment = EXCLUDED.segment, title = EXCLUDED.title, description = EXCLUDED.description,
        tagline = EXCLUDED.tagline, estimated_time = EXCLUDED.estimated_time, promo_text = EXCLUDED.promo_text,
        price = EXCLUDED.price, mrp = EXCLUDED.mrp, size_pricing = EXCLUDED.size_pricing,
        image_urls = EXCLUDED.image_urls, gallery_urls = EXCLUDED.gallery_urls, features = EXCLUDED.features,
        included_features = EXCLUDED.included_features, specifications = EXCLUDED.specifications,
        addons = EXCLUDED.addons, comparison_table = EXCLUDED.comparison_table, faqs = EXCLUDED.faqs,
        tyre_brand = EXCLUDED.tyre_brand, tyre_model = EXCLUDED.tyre_model, tyre_width = EXCLUDED.tyre_width,
        tyre_profile = EXCLUDED.tyre_profile, tyre_radius = EXCLUDED.tyre_radius,
        tyre_load_index = EXCLUDED.tyre_load_index, tyre_speed_rating = EXCLUDED.tyre_speed_rating,
        updated_at = now()`;
  }
  return services.length;
};

const migrateHomepageContent = async () => {
  const { reels, testimonials, banners } = await fetchAction('getHomepageData');

  console.log(`Migrating ${reels.length} reels...`);
  await sql`DELETE FROM reels`;
  for (let i = 0; i < reels.length; i++) {
    const r = reels[i];
    await sql`INSERT INTO reels (title, video_url, sort_order) VALUES (${r.title || ''}, ${r.videoUrl || r.mediaUrl || ''}, ${i})`;
  }

  console.log(`Migrating ${testimonials.length} testimonials...`);
  await sql`DELETE FROM testimonials`;
  for (let i = 0; i < testimonials.length; i++) {
    const t = testimonials[i];
    await sql`
      INSERT INTO testimonials (text, customer_name, media_url, sort_order)
      VALUES (${t.text || t.title || ''}, ${t.customerName || ''}, ${t.mediaUrl || t.videoUrl || ''}, ${i})`;
  }

  const bannersToMigrate = HOMEPAGE_BANNERS && HOMEPAGE_BANNERS.length > 0 ? HOMEPAGE_BANNERS : banners;
  console.log(`Migrating ${bannersToMigrate.length} banners...`);
  await sql`DELETE FROM banners`;
  for (let i = 0; i < bannersToMigrate.length; i++) {
    const b = bannersToMigrate[i];
    await sql`
      INSERT INTO banners (id, title, image_url, link_url, placement, status, scaling, sort_order)
      OVERRIDING SYSTEM VALUE
      VALUES (${b.id || (i + 1)}, ${b.title || ''}, ${b.imageUrl || b.image_url || ''}, ${b.linkUrl || b.link_url || ''}, ${b.placement || 'home-body'},
        ${b.status || 'active'}, ${b.scaling || 'cover'}, ${b.sortOrder ?? b.sort_order ?? i})`;
  }

  return { reels: reels.length, testimonials: testimonials.length, banners: bannersToMigrate.length };
};

const migrateCarData = async () => {
  const { carData } = await fetchAction('getCarData');
  console.log(`Migrating ${carData.length} car brands (with their models/variants)...`);

  await sql`DELETE FROM car_brands`; // cascades to car_models -> car_variants

  let modelCount = 0;
  let variantCount = 0;
  for (const brand of carData) {
    const [brandRow] = await sql`INSERT INTO car_brands (name, logo) VALUES (${brand.name || ''}, ${brand.logo || ''}) RETURNING id`;
    const models = brand.models || {};
    for (const modelName of Object.keys(models)) {
      const model = models[modelName];
      const [modelRow] = await sql`
        INSERT INTO car_models (brand_id, name, image) VALUES (${brandRow.id}, ${modelName}, ${model.image || ''}) RETURNING id`;
      modelCount++;
      const variants = model.variants || {};
      for (const versionName of Object.keys(variants)) {
        const v = variants[versionName];
        await sql`
          INSERT INTO car_variants (model_id, version, year_range, fuel_type, tag,
            front_tyres_spec, front_tyres_width, front_tyres_profile, front_tyres_radius,
            rear_tyres_spec, rear_tyres_width, rear_tyres_profile, rear_tyres_radius)
          VALUES (${modelRow.id}, ${versionName}, ${v.year_range || ''}, ${v.fuel_type || ''}, ${v.tag || ''},
            ${v.front_tyres?.full_spec || ''}, ${v.front_tyres?.width || ''}, ${v.front_tyres?.profile || ''}, ${v.front_tyres?.radius || ''},
            ${v.rear_tyres?.full_spec || ''}, ${v.rear_tyres?.width || ''}, ${v.rear_tyres?.profile || ''}, ${v.rear_tyres?.radius || ''})`;
        variantCount++;
      }
    }
  }

  return { brands: carData.length, models: modelCount, variants: variantCount };
};

const main = async () => {
  console.log(`Migrating from ${MAIN_CONTENT_BACKEND_URL}\n`);
  const serviceCount = await migrateServices();
  const homepageCounts = await migrateHomepageContent();
  const carCounts = await migrateCarData();

  console.log('\nDone. Row counts inserted:');
  console.table({
    services: serviceCount,
    reels: homepageCounts.reels,
    testimonials: homepageCounts.testimonials,
    banners: homepageCounts.banners,
    carBrands: carCounts.brands,
    carModels: carCounts.models,
    carVariants: carCounts.variants,
  });
  console.log('\nNow validate: compare these counts against the live sheet tabs, and re-check any row flagged');
  console.log('above with a warning against what the live category page currently renders.');
};

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(() => client.end());
