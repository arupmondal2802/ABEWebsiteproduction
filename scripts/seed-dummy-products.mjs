// DEV-ONLY demo data for the "Our Products" storefront (pages/products.js): product categories,
// products, and hero/promo banners — so the page can be reviewed without hand-entering a catalogue.
// (Offers need nothing here: the storefront's "Offers for you" strip reads the existing coupons.)
//
// SAFETY: this only ever connects to the database in .dev.vars (the one `wrangler dev` uses), and
// refuses to run if that is the same database as NEON_DATABASE_URL in .env.local (production, per
// DEPLOY.md). It never touches users, orders, coupons or any row it didn't create: products use ids
// "dummy_product_NN", banners are titled "[Demo] ...", and a category is only removed if nothing
// else still uses it. Placeholder images come from placehold.co.
//
// Usage: node scripts/seed-dummy-products.mjs            add / refresh the demo data (safe to re-run)
//        node scripts/seed-dummy-products.mjs --remove   delete exactly what this script added
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REMOVE = process.argv.includes('--remove');

const readEnvFile = (name) => {
  const file = path.join(ROOT, name);
  if (!fs.existsSync(file)) return {};
  const entries = fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]);
  return Object.fromEntries(entries);
};
// Neon's pooled and direct endpoints differ only by "-pooler" in the host — same database.
const hostOf = (url) => new URL(url).hostname.replace(/-pooler(?=\.)/, '');

const devUrl = readEnvFile('.dev.vars').DATABASE_URL;
const prodUrl = readEnvFile('.env.local').NEON_DATABASE_URL;
if (!devUrl) {
  console.error('DATABASE_URL is not set in .dev.vars — nothing to seed.');
  process.exit(1);
}
if (prodUrl && hostOf(devUrl) === hostOf(prodUrl)) {
  console.error(`REFUSING: .dev.vars points at ${hostOf(devUrl)}, which is the production database (NEON_DATABASE_URL). Demo data is dev-only.`);
  process.exit(1);
}
console.log(`Target database: ${hostOf(devUrl)}  (dev — from .dev.vars; production host is ${prodUrl ? hostOf(prodUrl) : 'unknown'})`);

// ── Demo data ────────────────────────────────────────────────────────────────

const img = (w, h, bg, fg, text) => `https://placehold.co/${w}x${h}/${bg}/${fg}.webp?text=${encodeURIComponent(text).replace(/%20/g, '+')}`;

const CATEGORIES = [
  { name: 'Seat Covers', sortOrder: 1, bg: 'ffe0b2', fg: '5d4037', icon: 'Seat', features: ['Universal fit for most cars', 'Easy to install', 'Durable, easy-to-clean material'] },
  { name: 'Car Care Kits', sortOrder: 2, bg: 'c8e6c9', fg: '1b5e20', icon: 'Care', features: ['Safe on all paint finishes', 'Streak-free result', 'Made for regular home use'] },
  { name: 'Electronics & Gadgets', sortOrder: 3, bg: 'c5cae9', fg: '1a237e', icon: 'Tech', features: ['Plug and play', '12V car socket compatible', '6-month warranty'] },
  { name: 'Interior Accessories', sortOrder: 4, bg: 'f8bbd0', fg: '880e4f', icon: 'Trim', features: ['Custom look and feel', 'Easy to fit, no tools needed', 'Long-lasting finish'] },
  { name: 'Tools & Emergency', sortOrder: 5, bg: 'ffccbc', fg: 'bf360c', icon: 'Tools', features: ['Compact and portable', 'Ready for emergencies', 'Heavy-duty build'] },
];
const UNCATEGORIZED = { bg: 'e0e0e0', fg: '424242', features: ['Quality checked', 'Great value'] };

// [category name | null, title, price, mrp | null, tagline]
const PRODUCTS = [
  ['Seat Covers', 'Leather Seat Cover Set', '4999', '8999', 'Premium leatherette, full-car set'],
  ['Seat Covers', 'Fabric Seat Cover Pair', '1499', '1999', 'Breathable fabric for daily comfort'],
  ['Seat Covers', 'Bucket Seat Cover', '999', null, 'Sporty look, snug fit'],
  ['Seat Covers', 'Steering Wheel Cover', '499', '899', 'Soft-grip cover for better control'],
  ['Seat Covers', 'Neck Rest Cushion Pair', '699', '1299', 'Memory foam, adjustable strap'],
  ['Car Care Kits', 'Microfibre Cloth Pack of 6', '299', '499', 'Scratch-free drying and polishing'],
  ['Car Care Kits', 'Interior Cleaner 500ml', '349', null, 'Dashboard, seats and door panels'],
  ['Car Care Kits', 'Dashboard Polish', '249', '399', 'Deep shine with UV protection'],
  ['Car Care Kits', 'Wax & Shine Combo Kit', '1299', '2499', 'Wash, wax and finish in one box'],
  ['Car Care Kits', 'Glass Cleaner Spray', '199', '299', 'Crystal-clear, streak-free glass'],
  ['Electronics & Gadgets', 'Car Vacuum Cleaner', '1799', '2999', 'Powerful handheld, 12V socket'],
  ['Electronics & Gadgets', 'Dash Camera Full HD', '3999', '5999', '1080p loop recording with night vision'],
  ['Electronics & Gadgets', 'Bluetooth FM Transmitter', '599', null, 'Hands-free calls and music streaming'],
  ['Electronics & Gadgets', 'Digital Tyre Inflator', '1999', '2499', 'Auto shut-off at target pressure'],
  ['Electronics & Gadgets', 'Magnetic Phone Holder', '399', '799', 'Strong magnet, 360° rotation'],
  ['Interior Accessories', 'Floor Mat Set', '1299', '1999', 'All-weather mats, 5 pieces'],
  ['Interior Accessories', 'Car Perfume Gel', '149', '249', 'Long-lasting fragrance for the cabin'],
  ['Interior Accessories', 'Back Seat Organizer', '599', '999', 'Multi-pocket, keeps the cabin tidy'],
  ['Interior Accessories', 'Foldable Sun Shade', '349', '599', 'Keeps the cabin cooler in summer'],
  ['Tools & Emergency', 'Jump Starter Cable', '899', '1499', 'Heavy-duty copper clamps'],
  ['Tools & Emergency', 'Tyre Repair Kit', '449', '699', 'Fix a puncture on the roadside'],
  ['Tools & Emergency', 'First Aid Kit', '299', null, 'Compact kit for the glove box'],
  ['Tools & Emergency', 'Tow Rope', '549', '799', '3-tonne rated, reflective ends'],
  [null, 'Air Freshener Vent Clip', '99', '149', 'Clips onto the AC vent'],
  [null, 'Microfibre Wash Mitt', '199', null, 'Gentle on paint, holds lots of foam'],
];

const productId = (index) => `dummy_product_${String(index + 1).padStart(2, '0')}`;
const DEMO_BANNER_PREFIX = '[Demo]';
const BANNERS = [
  { title: `${DEMO_BANNER_PREFIX} Hero - Mega Sale`, imageUrl: img(1600, 500, '010350', 'ffffff', 'Mega Sale - Up to 50% off'), linkUrl: '/services/our-products?view=deals', placement: 'products-hero', sortOrder: 1 },
  { title: `${DEMO_BANNER_PREFIX} Hero - Seat Covers`, imageUrl: img(1600, 500, 'b71c1c', 'ffffff', 'New Arrivals - Seat Covers'), linkUrl: '/services/our-products?category=seat-covers', placement: 'products-hero', sortOrder: 2 },
  { title: `${DEMO_BANNER_PREFIX} Hero - Free Delivery`, imageUrl: img(1600, 500, '1b5e20', 'ffffff', 'Free Doorstep Delivery'), linkUrl: '', placement: 'products-hero', sortOrder: 3 },
  { title: `${DEMO_BANNER_PREFIX} Promo - Car Care Combos`, imageUrl: img(800, 400, '4a148c', 'ffffff', 'Car Care Combos'), linkUrl: '/services/our-products?category=car-care-kits', placement: 'products-promo', sortOrder: 1 },
  { title: `${DEMO_BANNER_PREFIX} Promo - Gadgets`, imageUrl: img(800, 400, '006064', 'ffffff', 'Smart Gadgets'), linkUrl: '/services/our-products?category=electronics-gadgets', placement: 'products-promo', sortOrder: 2 },
];

// ── Run ──────────────────────────────────────────────────────────────────────

const connection = new URL(devUrl);
connection.searchParams.delete('channel_binding'); // not understood by the plain pg driver
const client = new pg.Client({ connectionString: connection.toString() });
await client.connect();

const scalar = async (text, values = []) => (await client.query(text, values)).rows[0];

try {
  const ready = await scalar(`SELECT
      to_regclass('public.product_categories') IS NOT NULL AS has_table,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'services' AND column_name = 'product_category_id') AS has_column`);
  if (!ready.has_table || !ready.has_column) {
    console.error('The dev database is missing migration 0005. Run first:  npx dotenv -e .dev.vars -- npx drizzle-kit migrate');
    process.exit(1);
  }

  await client.query('BEGIN');

  if (REMOVE) {
    const products = await client.query(`DELETE FROM services WHERE id LIKE 'dummy\\_product\\_%'`);
    const banners = await client.query(`DELETE FROM banners WHERE title LIKE $1`, [`${DEMO_BANNER_PREFIX}%`]);
    // Only categories nothing else uses any more — never one a real product was filed under.
    const categories = await client.query(
      `DELETE FROM product_categories WHERE name = ANY($1)
         AND NOT EXISTS (SELECT 1 FROM services WHERE services.product_category_id = product_categories.id)`,
      [CATEGORIES.map((c) => c.name)],
    );
    await client.query('COMMIT');
    console.log(`Removed: ${products.rowCount} products, ${banners.rowCount} banners, ${categories.rowCount} categories.`);
  } else {
    const categoryIds = new Map();
    for (const c of CATEGORIES) {
      // The no-op update is just how Postgres hands back the id of an already-existing category
      // without overwriting anything an admin may have edited on it.
      const { rows } = await client.query(
        `INSERT INTO product_categories (name, image_url, sort_order, status) VALUES ($1, $2, $3, 'active')
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [c.name, img(120, 120, c.bg, c.fg, c.icon), c.sortOrder],
      );
      categoryIds.set(c.name, rows[0].id);
    }

    for (const [index, [categoryName, title, price, mrp, tagline]] of PRODUCTS.entries()) {
      const category = CATEGORIES.find((c) => c.name === categoryName);
      const palette = category || UNCATEGORIZED;
      const main = img(600, 600, palette.bg, palette.fg, title);
      // Alternate between "Image URLs only" and "Image + Gallery URLs" so both admin styles are exercised.
      const gallery = index % 2 === 0 ? [main, img(600, 600, palette.fg, palette.bg, `${title} - detail`)] : [];
      await client.query(
        `INSERT INTO services (id, segment, product_category_id, title, description, tagline, estimated_time, promo_text,
                               price, mrp, image_urls, gallery_urls, features, included_features, specifications, addons, updated_at)
         VALUES ($1, 'Our Products', $2, $3, $4, $5, '', $6, $7, $8::jsonb, $9, $10, $11, $12::jsonb, $13::jsonb, '[]'::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET
           product_category_id = EXCLUDED.product_category_id, title = EXCLUDED.title, description = EXCLUDED.description,
           tagline = EXCLUDED.tagline, promo_text = EXCLUDED.promo_text, price = EXCLUDED.price, mrp = EXCLUDED.mrp,
           image_urls = EXCLUDED.image_urls, gallery_urls = EXCLUDED.gallery_urls, features = EXCLUDED.features,
           included_features = EXCLUDED.included_features, specifications = EXCLUDED.specifications, updated_at = now()`,
        [
          productId(index),
          category ? categoryIds.get(category.name) : null,
          title,
          `${title}. Demo product added to preview the Our Products storefront — edit or delete it from Admin → Products.`,
          tagline,
          index % 6 === 0 ? 'Best Seller' : '',
          price,
          mrp === null ? null : JSON.stringify(mrp), // admin stores a scalar MRP as a JSON string
          [main],
          gallery,
          palette.features,
          JSON.stringify(palette.features.map((name) => ({ name }))),
          JSON.stringify({ Warranty: '6 Months', Fitment: 'Universal', 'Sold by': 'A Big Engine' }),
        ],
      );
    }

    // Banners have no stable id, so refresh = drop last run's "[Demo]" ones and re-add.
    await client.query(`DELETE FROM banners WHERE title LIKE $1`, [`${DEMO_BANNER_PREFIX}%`]);
    for (const b of BANNERS) {
      await client.query(
        `INSERT INTO banners (title, image_url, link_url, placement, status, scaling, sort_order) VALUES ($1, $2, $3, $4, 'active', 'cover', $5)`,
        [b.title, b.imageUrl, b.linkUrl, b.placement, b.sortOrder],
      );
    }

    await client.query('COMMIT');
    console.log(`Seeded: ${CATEGORIES.length} categories, ${PRODUCTS.length} products, ${BANNERS.length} banners.`);
  }
} catch (err) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Failed — rolled back, nothing was changed:', err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
