// One-off migration: pulls data from the live "User Data backend" Google Apps Script and bulk-
// inserts it into the new Postgres schema (db/schema.ts). Safe to re-run — every insert is
// an upsert keyed on the same primary key the source used.
//
// Uses the plain `pg` driver (not @neondatabase/serverless) so this works against ANY Postgres —
// local, Neon, whatever DATABASE_URL points at. The Neon-specific edge driver is only required
// inside the Cloudflare Worker itself, which can't hold a raw TCP connection; a normal Node
// script like this one has no such restriction, and Neon accepts plain TCP+SSL connections fine.
//
// Usage: npm run db:migrate-sheets   (reads DATABASE_URL from .env.local)
import pg from 'pg';

const USER_DATA_BACKEND_URL = process.env.USER_DATA_BACKEND_URL
  || 'https://script.google.com/macros/s/AKfycbywFH4doHPx65ymiiQieH8WpkOBn2Spfio5_SlL05Wa09FGPA44H3Z0aJR5byZusBPc/exec';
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

// Minimal tagged-template shim so every `sql\`...${x}...\`` call below stays unchanged regardless
// of driver — mirrors @neondatabase/serverless's neon() calling convention (returns rows directly).
const sql = async (strings, ...values) => {
  let text = strings[0];
  for (let i = 0; i < values.length; i++) text += `$${i + 1}` + strings[i + 1];
  const result = await client.query(text, values);
  return result.rows;
};

const normalizeMobile = (mobile) => String(mobile || '').replace(/\D/g, '').slice(-10);

const fetchAction = async (action) => {
  const url = new URL(USER_DATA_BACKEND_URL);
  url.searchParams.set('action', action);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`${action} failed: HTTP ${res.status}`);
  const data = await res.json();
  if (data.status !== 'success') throw new Error(`${action} failed: ${data.message}`);
  return data;
};

const parseJsonArray = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim().startsWith('[')) return [];
  try { return JSON.parse(raw); } catch { return []; }
};

// getAllData does NOT apply the address-JSON-parse / legacy-flat-field backward-compat logic
// that getUserData applies — reimplement it here (see Code-user-data-backend.md getUserData).
const parseAddresses = (rawUser) => {
  let addresses = parseJsonArray(rawUser.addresses);
  if (addresses.length === 0 && (rawUser.street || rawUser.city || rawUser.pincode)) {
    addresses = [{
      id: `addr_${Date.now()}`,
      name: 'Default Address',
      street: rawUser.street || '',
      city: rawUser.city || '',
      pincode: rawUser.pincode || '',
      lat: null,
      lon: null,
    }];
  }
  return addresses;
};

const migrateHubs = async () => {
  const { hubs } = await fetchAction('getHubs');
  console.log(`Migrating ${hubs.length} hubs...`);
  for (const h of hubs) {
    const timeSlots = parseJsonArray(h.timeSlots);
    await sql`
      INSERT INTO hubs (hub_id, name, lat, lon, is_active, radius_km_car_wash, radius_km_car_care,
        radius_km_tyre_replacement, time_slots, capacity_per_slot, min_booking_window_hours,
        free_radius_km_car_wash, free_radius_km_car_care, free_radius_km_tyre_replacement, charge_per_km)
      VALUES (${h.hubId}, ${h.name || ''}, ${h.lat || 0}, ${h.lon || 0}, ${h.isActive !== false},
        ${h.radiusKm_carWash || 0}, ${h.radiusKm_carCare || 0}, ${h.radiusKm_tyreReplacement || 0},
        ${timeSlots}, ${h.capacityPerSlot || 0}, ${h.minBookingWindowHours || 0},
        ${h.freeRadiusKm_carWash || 0}, ${h.freeRadiusKm_carCare || 0}, ${h.freeRadiusKm_tyreReplacement || 0}, ${h.chargePerKm || 0})
      ON CONFLICT (hub_id) DO UPDATE SET
        name = EXCLUDED.name, lat = EXCLUDED.lat, lon = EXCLUDED.lon, is_active = EXCLUDED.is_active,
        radius_km_car_wash = EXCLUDED.radius_km_car_wash, radius_km_car_care = EXCLUDED.radius_km_car_care,
        radius_km_tyre_replacement = EXCLUDED.radius_km_tyre_replacement, time_slots = EXCLUDED.time_slots,
        capacity_per_slot = EXCLUDED.capacity_per_slot, min_booking_window_hours = EXCLUDED.min_booking_window_hours,
        free_radius_km_car_wash = EXCLUDED.free_radius_km_car_wash, free_radius_km_car_care = EXCLUDED.free_radius_km_car_care,
        free_radius_km_tyre_replacement = EXCLUDED.free_radius_km_tyre_replacement, charge_per_km = EXCLUDED.charge_per_km`;
  }
  return hubs.length;
};

const migrateUsersOrdersReviews = async () => {
  const { users, orders, reviews } = await fetchAction('getAllData');

  console.log(`Migrating ${users.length} users...`);
  let skippedUsers = 0;
  for (const u of users) {
    const mobile = normalizeMobile(u.mobile);
    if (!mobile) { console.warn('Skipping user with unparseable mobile:', u.mobile); skippedUsers++; continue; }
    const variant = u.selectedVariant || {};
    const addresses = parseAddresses(u);
    // Some rows in the live sheet store tyre specs under non-prefixed column names
    // (front_tyres_spec instead of car_front_tyres_spec) — a pre-existing inconsistency the
    // original system's own getAllData reconstruction silently drops (it only ever reads the
    // car_-prefixed names). Fall back to the raw flat fields so this real data isn't lost.
    const frontSpec = variant.front_tyres?.full_spec || u.front_tyres_spec || '';
    const frontWidth = variant.front_tyres?.width || u.front_tyres_width || '';
    const frontProfile = variant.front_tyres?.profile || u.front_tyres_profile || '';
    const frontRadius = variant.front_tyres?.radius || u.front_tyres_radius || '';
    const rearSpec = variant.rear_tyres?.full_spec || u.rear_tyres_spec || '';
    const rearWidth = variant.rear_tyres?.width || u.rear_tyres_width || '';
    const rearProfile = variant.rear_tyres?.profile || u.rear_tyres_profile || '';
    const rearRadius = variant.rear_tyres?.radius || u.rear_tyres_radius || '';
    await sql`
      INSERT INTO users (mobile, first_name, last_name, car_number, car_brand, car_model, car_version, car_tag,
        car_fuel_type, car_year_range, car_front_tyres_spec, car_front_tyres_width, car_front_tyres_profile,
        car_front_tyres_radius, car_rear_tyres_spec, car_rear_tyres_width, car_rear_tyres_profile, car_rear_tyres_radius)
      VALUES (${mobile}, ${u.firstName || ''}, ${u.lastName || ''}, ${u.carNumber || ''},
        ${variant.brand || ''}, ${variant.model || ''}, ${variant.name || ''}, ${variant.tag || ''},
        ${variant.fuel_type || ''}, ${variant.year_range || ''},
        ${frontSpec}, ${frontWidth}, ${frontProfile}, ${frontRadius},
        ${rearSpec}, ${rearWidth}, ${rearProfile}, ${rearRadius})
      ON CONFLICT (mobile) DO UPDATE SET
        first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name, car_number = EXCLUDED.car_number,
        car_brand = EXCLUDED.car_brand, car_model = EXCLUDED.car_model, car_version = EXCLUDED.car_version,
        car_tag = EXCLUDED.car_tag, car_fuel_type = EXCLUDED.car_fuel_type, car_year_range = EXCLUDED.car_year_range,
        car_front_tyres_spec = EXCLUDED.car_front_tyres_spec, car_front_tyres_width = EXCLUDED.car_front_tyres_width,
        car_front_tyres_profile = EXCLUDED.car_front_tyres_profile, car_front_tyres_radius = EXCLUDED.car_front_tyres_radius,
        car_rear_tyres_spec = EXCLUDED.car_rear_tyres_spec, car_rear_tyres_width = EXCLUDED.car_rear_tyres_width,
        car_rear_tyres_profile = EXCLUDED.car_rear_tyres_profile, car_rear_tyres_radius = EXCLUDED.car_rear_tyres_radius`;

    for (let i = 0; i < addresses.length; i++) {
      const a = addresses[i];
      await sql`
        INSERT INTO user_addresses (user_mobile, address_id, name, street, city, pincode, lat, lon, sort_order)
        VALUES (${mobile}, ${a.id || `addr_${i}`}, ${a.name || ''}, ${a.street || ''}, ${a.city || ''}, ${a.pincode || ''}, ${a.lat ?? null}, ${a.lon ?? null}, ${i})
        ON CONFLICT (user_mobile, address_id) DO UPDATE SET
          name = EXCLUDED.name, street = EXCLUDED.street, city = EXCLUDED.city, pincode = EXCLUDED.pincode,
          lat = EXCLUDED.lat, lon = EXCLUDED.lon, sort_order = EXCLUDED.sort_order`;
    }
  }

  console.log(`Migrating ${orders.length} order line items...`);
  // orders has no natural per-row unique key from the source (order_id is shared across every
  // line item in one checkout), so make this step idempotent by replacing per order_id instead
  // of relying on ON CONFLICT — re-running the script always converges to exactly the source data.
  const sourceOrderIds = [...new Set(orders.map((o) => o.orderId).filter(Boolean))];
  if (sourceOrderIds.length > 0) {
    await sql`DELETE FROM orders WHERE order_id = ANY(${sourceOrderIds})`;
  }
  let skippedOrders = 0;
  let stubUsersForOrders = 0;
  for (const o of orders) {
    const mobile = normalizeMobile(o.userId);
    if (!mobile) { skippedOrders++; continue; }
    if (o.itemsJson) console.warn(`Order ${o.orderId} has a legacy itemsJson field — inspect manually, it is not migrated.`);
    // The Sheets system never enforced this relationship, so some real orders reference a mobile
    // number with no matching Users row (e.g. a profile save that never went through). Postgres's
    // FK does enforce it, so — same safety net the Worker's saveOrders route uses at runtime —
    // create a minimal stub user rather than dropping the order. Never overwrites a real profile.
    const stubResult = await sql`INSERT INTO users (mobile) VALUES (${mobile}) ON CONFLICT (mobile) DO NOTHING RETURNING mobile`;
    if (stubResult.length > 0) stubUsersForOrders++;
    await sql`
      INSERT INTO orders (order_id, user_mobile, user_name, order_date, total_amount, payment_method,
        razorpay_payment_id, status, shipping_address, service_types, item_name, item_thumbnail_src,
        item_quantity, booking_date, booking_time, item_price, item_addons, car_at_order_brand,
        car_at_order_model, car_at_order_version, car_at_order_tag, car_at_order_reg_no, car_at_order_colour, hub_id)
      VALUES (${o.orderId}, ${mobile}, ${o.userName || ''}, ${o.orderDate || new Date().toISOString()},
        ${o.totalAmount || 0}, ${o.paymentMethod || ''}, ${o.razorpayPaymentId || ''}, ${o.status || 'Placed'},
        ${o.shippingAddress || ''}, ${o.serviceTypes || ''}, ${o.itemName || ''}, ${o.itemThumbnailSrc || ''},
        ${o.itemQuantity || 1}, ${o.bookingDate || null}, ${o.bookingTime || null}, ${o.itemPrice || 0},
        ${o.itemAddons || '[]'}, ${o.carAtOrder_brand || ''}, ${o.carAtOrder_model || ''}, ${o.carAtOrder_version || ''},
        ${o.carAtOrder_tag || ''}, ${o.car_reg_no || ''}, ${o.car_colour || ''}, ${o.hubId || null})`;
  }
  if (skippedOrders) console.warn(`Skipped ${skippedOrders} orders with an unparseable userId/mobile.`);
  if (stubUsersForOrders) console.warn(`Created ${stubUsersForOrders} minimal stub user row(s) for orders whose mobile had no matching Users entry — worth a manual look.`);

  console.log(`Migrating ${reviews.length} reviews...`);
  let skippedReviews = 0;
  for (const r of reviews) {
    const mobile = normalizeMobile(r.userId);
    if (!mobile) { console.warn('Skipping review with unparseable userId:', r.userId); skippedReviews++; continue; }
    await sql`INSERT INTO users (mobile) VALUES (${mobile}) ON CONFLICT (mobile) DO NOTHING`;
    await sql`
      INSERT INTO reviews (review_id, service_id, user_mobile, user_name, rating, comment, created_at)
      VALUES (${r.reviewId || `review_${Date.now()}`}, ${r.serviceId}, ${mobile}, ${r.userName || ''}, ${r.rating || 0}, ${r.comment || ''}, ${r.timestamp || new Date().toISOString()})
      ON CONFLICT (review_id) DO UPDATE SET
        service_id = EXCLUDED.service_id, user_mobile = EXCLUDED.user_mobile, user_name = EXCLUDED.user_name,
        rating = EXCLUDED.rating, comment = EXCLUDED.comment`;
  }

  return {
    users: users.length - skippedUsers,
    orders: orders.length - skippedOrders,
    reviews: reviews.length - skippedReviews,
  };
};

const migrateSlotBlocks = async () => {
  const { slotBlocks } = await fetchAction('getSlotBlocks');
  console.log(`Migrating ${slotBlocks.length} slot blocks...`);
  for (const b of slotBlocks) {
    const daysOfWeek = parseJsonArray(b.daysOfWeek);
    await sql`
      INSERT INTO slot_blocks (block_id, hub_id, type, date, days_of_week, time, reason)
      VALUES (${b.blockId}, ${b.hubId}, ${b.type}, ${b.date || null}, ${daysOfWeek}, ${b.time}, ${b.reason || ''})
      ON CONFLICT (block_id) DO UPDATE SET
        hub_id = EXCLUDED.hub_id, type = EXCLUDED.type, date = EXCLUDED.date,
        days_of_week = EXCLUDED.days_of_week, time = EXCLUDED.time, reason = EXCLUDED.reason`;
  }
  return slotBlocks.length;
};

const migrateCoupons = async () => {
  const { coupons } = await fetchAction('getCoupons');
  console.log(`Migrating ${coupons.length} coupons...`);
  for (const c of coupons) {
    const hubIds = parseJsonArray(c.hubIds);
    const code = String(c.code || '').trim().toUpperCase();
    if (!code) continue;
    await sql`
      INSERT INTO coupons (code, type, value, min_order, max_discount, expiry_date, is_active, hub_ids)
      VALUES (${code}, ${c.type || 'percentage'}, ${c.value || 0}, ${c.minOrder || 0},
        ${(c.maxDiscount === '' || c.maxDiscount == null) ? null : c.maxDiscount}, ${c.expiryDate || null}, ${c.isActive !== false}, ${hubIds})
      ON CONFLICT (code) DO UPDATE SET
        type = EXCLUDED.type, value = EXCLUDED.value, min_order = EXCLUDED.min_order,
        max_discount = EXCLUDED.max_discount, expiry_date = EXCLUDED.expiry_date,
        is_active = EXCLUDED.is_active, hub_ids = EXCLUDED.hub_ids`;
  }
  return coupons.length;
};

const migrateAddonAvailability = async () => {
  const { addonAvailability } = await fetchAction('getAddonAvailability');
  console.log(`Migrating ${addonAvailability.length} addon-availability rows...`);
  for (const a of addonAvailability) {
    const hubIds = parseJsonArray(a.hubIds);
    await sql`
      INSERT INTO addon_availability (id, hub_ids) VALUES (${a.id}, ${hubIds})
      ON CONFLICT (id) DO UPDATE SET hub_ids = EXCLUDED.hub_ids`;
  }
  return addonAvailability.length;
};

const main = async () => {
  console.log(`Migrating from ${USER_DATA_BACKEND_URL}\n`);
  // Order matters: hubs first (users/orders/slot_blocks all have FKs into it), then users
  // (orders/reviews FK into it), then everything else.
  const hubCount = await migrateHubs();
  const { users, orders, reviews } = await migrateUsersOrdersReviews();
  const slotBlockCount = await migrateSlotBlocks();
  const couponCount = await migrateCoupons();
  const addonCount = await migrateAddonAvailability();

  console.log('\nDone. Row counts inserted:');
  console.table({ hubs: hubCount, users, orders, reviews, slotBlocks: slotBlockCount, coupons: couponCount, addonAvailability: addonCount });
  console.log('\nNow validate: compare these counts against the live sheet tabs, and spot-check a few real mobile numbers');
  console.log('against the equivalent live-Apps-Script response once the read routes are deployed.');
};

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(() => client.end());
