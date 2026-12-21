// Drizzle schema for the "User Data backend" — replaces the Users / Orders / Reviews / Hubs /
// SlotBlocks / Coupons / AddonAvailability Google Sheet tabs described in Code-user-data-backend.md.
//
// Edit this file, then run `npm run db:generate` to produce a versioned SQL migration in
// db/migrations/, and `npm run db:migrate` to apply pending migrations to whatever Postgres
// DATABASE_URL points at (local dev or Neon).
import {
  pgTable,
  varchar,
  text,
  boolean,
  doublePrecision,
  integer,
  smallint,
  bigint,
  bigserial,
  numeric,
  date,
  timestamp,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const users = pgTable('users', {
  mobile: varchar('mobile', { length: 10 }).primaryKey(), // normalized last-10-digits (see normalizeMobile)
  firstName: text('first_name').notNull().default(''),
  lastName: text('last_name').notNull().default(''),
  carNumber: text('car_number').notNull().default(''),
  carBrand: text('car_brand').notNull().default(''),
  carModel: text('car_model').notNull().default(''),
  carVersion: text('car_version').notNull().default(''),
  carTag: text('car_tag').notNull().default(''),
  carFuelType: text('car_fuel_type').notNull().default(''),
  carYearRange: text('car_year_range').notNull().default(''),
  carFrontTyresSpec: text('car_front_tyres_spec').notNull().default(''),
  carFrontTyresWidth: text('car_front_tyres_width').notNull().default(''),
  carFrontTyresProfile: text('car_front_tyres_profile').notNull().default(''),
  carFrontTyresRadius: text('car_front_tyres_radius').notNull().default(''),
  carRearTyresSpec: text('car_rear_tyres_spec').notNull().default(''),
  carRearTyresWidth: text('car_rear_tyres_width').notNull().default(''),
  carRearTyresProfile: text('car_rear_tyres_profile').notNull().default(''),
  carRearTyresRadius: text('car_rear_tyres_radius').notNull().default(''),
  garageCars: jsonb('garage_cars').notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userAddresses = pgTable('user_addresses', {
  userMobile: varchar('user_mobile', { length: 10 })
    .notNull()
    .references(() => users.mobile, { onDelete: 'cascade' }),
  addressId: text('address_id').notNull(),
  name: text('name').notNull().default(''),
  street: text('street').notNull().default(''),
  city: text('city').notNull().default(''),
  pincode: text('pincode').notNull().default(''),
  lat: doublePrecision('lat'),
  lon: doublePrecision('lon'),
  sortOrder: integer('sort_order').notNull().default(0), // preserves array order; addresses[0] = primary/default
}, (table) => ({
  pk: primaryKey({ columns: [table.userMobile, table.addressId] }),
}));

export const hubs = pgTable('hubs', {
  hubId: text('hub_id').primaryKey(),
  name: text('name').notNull().default(''),
  lat: doublePrecision('lat').notNull().default(0),
  lon: doublePrecision('lon').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  radiusKmCarWash: doublePrecision('radius_km_car_wash').notNull().default(0),
  radiusKmCarCare: doublePrecision('radius_km_car_care').notNull().default(0),
  radiusKmTyreReplacement: doublePrecision('radius_km_tyre_replacement').notNull().default(0),
  timeSlots: text('time_slots').array().notNull().default(sql`'{}'::text[]`),
  capacityPerSlot: integer('capacity_per_slot').notNull().default(0), // 0 = unlimited (unset)
  minBookingWindowHours: doublePrecision('min_booking_window_hours').notNull().default(0),
  freeRadiusKmCarWash: doublePrecision('free_radius_km_car_wash').notNull().default(0),
  freeRadiusKmCarCare: doublePrecision('free_radius_km_car_care').notNull().default(0),
  freeRadiusKmTyreReplacement: doublePrecision('free_radius_km_tyre_replacement').notNull().default(0),
  chargePerKm: doublePrecision('charge_per_km').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const orders = pgTable('orders', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), // surrogate PK; one row = one cart line item
  orderId: text('order_id').notNull(), // batch id shared across line items from one checkout
  userMobile: varchar('user_mobile', { length: 10 })
    .notNull()
    .references(() => users.mobile),
  userName: text('user_name').notNull().default(''),
  orderDate: timestamp('order_date', { withTimezone: true }).notNull().defaultNow(),
  totalAmount: numeric('total_amount', { precision: 10, scale: 2 }).notNull().default('0'),
  paymentMethod: text('payment_method').notNull().default(''),
  razorpayPaymentId: text('razorpay_payment_id').notNull().default(''),
  status: text('status').notNull().default('Placed'),
  shippingAddress: text('shipping_address').notNull().default(''), // plain formatted string, not JSON
  serviceTypes: text('service_types').notNull().default(''), // comma-joined string, not JSON
  itemName: text('item_name').notNull().default(''),
  itemThumbnailSrc: text('item_thumbnail_src').notNull().default(''),
  itemQuantity: integer('item_quantity').notNull().default(1),
  bookingDate: date('booking_date'),
  bookingTime: text('booking_time'), // kept as text label ("09:00 AM") to match hubs.timeSlots
  itemPrice: numeric('item_price', { precision: 10, scale: 2 }).notNull().default('0'),
  itemAddons: jsonb('item_addons').notNull().default([]),
  carAtOrderBrand: text('car_at_order_brand').notNull().default(''),
  carAtOrderModel: text('car_at_order_model').notNull().default(''),
  carAtOrderVersion: text('car_at_order_version').notNull().default(''),
  carAtOrderTag: text('car_at_order_tag').notNull().default(''),
  carAtOrderRegNo: text('car_at_order_reg_no').notNull().default(''),
  carAtOrderColour: text('car_at_order_colour').notNull().default(''),
  hubId: text('hub_id').references(() => hubs.hubId),
}, (table) => ({
  orderIdIdx: index('idx_orders_order_id').on(table.orderId),
  userMobileIdx: index('idx_orders_user_mobile').on(table.userMobile),
  hubSlotIdx: index('idx_orders_hub_slot')
    .on(table.hubId, table.bookingDate, table.bookingTime)
    .where(sql`${table.status} <> 'cancelled'`),
}));

export const reviews = pgTable('reviews', {
  reviewId: text('review_id').primaryKey(),
  serviceId: text('service_id').notNull(),
  userMobile: varchar('user_mobile', { length: 10 })
    .notNull()
    .references(() => users.mobile),
  userName: text('user_name').notNull().default(''),
  rating: smallint('rating').notNull().default(0),
  comment: text('comment').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userServiceIdx: uniqueIndex('idx_reviews_user_service').on(table.userMobile, table.serviceId),
  serviceIdIdx: index('idx_reviews_service_id').on(table.serviceId),
}));

export const slotBlocks = pgTable('slot_blocks', {
  blockId: text('block_id').primaryKey(), // always server-generated
  hubId: text('hub_id')
    .notNull()
    .references(() => hubs.hubId, { onDelete: 'cascade' }),
  type: text('type').notNull(), // 'date' | 'recurring'
  date: date('date'), // used when type = 'date'
  daysOfWeek: smallint('days_of_week').array().notNull().default(sql`'{}'::smallint[]`), // used when type = 'recurring'; 0=Sun..6=Sat
  time: text('time').notNull(),
  reason: text('reason').notNull().default(''),
}, (table) => ({
  hubIdIdx: index('idx_slot_blocks_hub_id').on(table.hubId),
  typeCheck: check('slot_blocks_type_check', sql`${table.type} IN ('date', 'recurring')`),
}));

export const coupons = pgTable('coupons', {
  code: text('code').primaryKey(), // always stored uppercase
  type: text('type').notNull(), // 'percentage' | 'fixed' (matches the admin UI's <select> values exactly)
  value: numeric('value', { precision: 10, scale: 2 }).notNull().default('0'),
  minOrder: numeric('min_order', { precision: 10, scale: 2 }).notNull().default('0'),
  maxDiscount: numeric('max_discount', { precision: 10, scale: 2 }), // NULL = uncapped
  expiryDate: date('expiry_date'),
  isActive: boolean('is_active').notNull().default(true),
  hubIds: text('hub_ids').array().notNull().default(sql`'{}'::text[]`), // empty array = works at every hub
  // 'all' (default, today's behaviour) | 'services' | 'products' — a cart that mixes a doorstep
  // service with an "Our Products" item can only redeem an 'all' coupon; scoped coupons require
  // a pure cart of that kind. See lib/coupons.js's scopeMatches().
  appliesTo: text('applies_to').notNull().default('all'),
}, (table) => ({
  typeCheck: check('coupons_type_check', sql`${table.type} IN ('percentage', 'fixed')`),
  appliesToCheck: check('coupons_applies_to_check', sql`${table.appliesTo} IN ('all', 'services', 'products')`),
}));

export const addonAvailability = pgTable('addon_availability', {
  id: text('id').primaryKey(), // matches an id from lib/addonProducts.js
  hubIds: text('hub_ids').array().notNull().default(sql`'{}'::text[]`),
});

export const enquiries = pgTable('enquiries', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  name: text('name').notNull(),
  mobile: text('mobile').notNull(),
  car: text('car'),
  address: text('address'),
  service: text('service'),
  price: text('price'),
  status: text('status').notNull().default('Verified'),
});

// --- Main Content backend: services / homepage content / car database ---
// Replaces the "Services" (dynamic per-category sheets), Reels, Testimonials, Banners, and
// CarDatabase Google Sheet tabs described in Code-main-backend.md.

// Admin-managed sub-categories for the "Our Products" storefront (the Flipkart-style icon strip
// and per-category shelves in pages/products.js). Separate from services.segment, which is the
// top-level service line ("Car Wash", "Our Products", ...) — a category only ever groups products.
export const productCategories = pgTable('product_categories', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  name: text('name').notNull(),
  imageUrl: text('image_url').notNull().default(''), // icon shown in the category strip
  sortOrder: integer('sort_order').notNull().default(0),
  status: text('status').notNull().default('active'), // 'inactive' hides it from the storefront
}, (table) => ({
  nameIdx: uniqueIndex('idx_product_categories_name').on(table.name),
}));

export const services = pgTable('services', {
  id: text('id').primaryKey(), // stable id the frontend relies on (cart, reviews.serviceId, data-id attrs)
  segment: text('segment').notNull().default(''), // free text category, e.g. "Car Wash" — NOT an enum; a new segment is just a new value, no schema change needed
  productCategoryId: bigint('product_category_id', { mode: 'number' })
    .references(() => productCategories.id, { onDelete: 'set null' }), // only meaningful for segment "Our Products"; deleting a category just leaves its products uncategorized
  title: text('title').notNull().default(''),
  description: text('description').notNull().default(''),
  tagline: text('tagline').notNull().default(''),
  estimatedTime: text('estimated_time').notNull().default(''),
  promoText: text('promo_text').notNull().default(''),
  price: text('price'), // scalar only — never an object anywhere in the frontend (lib/utils.js calculateServicePrice)
  mrp: jsonb('mrp'), // dual-shape: object keyed by car-size tag (Car Wash/Care) OR scalar string (everything else) — preserved as-is
  sizePricing: jsonb('size_pricing'), // object keyed by car-size tag, e.g. {"micro":400,...} — Car Wash/Car Care only
  imageUrls: text('image_urls').array().notNull().default(sql`'{}'::text[]`),
  galleryUrls: text('gallery_urls').array().notNull().default(sql`'{}'::text[]`),
  features: text('features').array().notNull().default(sql`'{}'::text[]`), // plain string array
  includedFeatures: jsonb('included_features').notNull().default([]), // array of {name}
  specifications: jsonb('specifications').notNull().default({}), // key -> value
  addons: jsonb('addons').notNull().default([]), // array of {name, price}
  // An add-on (Bug And Tar Remover, Chrome Polish, ...) is only done alongside a main Car Wash /
  // Car Care service, so the cart won't check out an order made up of add-ons alone — see
  // getUnaccompaniedAddons() in lib/addonProducts.js. Admin-toggled per service.
  isAddon: boolean('is_addon').notNull().default(false),
  comparisonTable: jsonb('comparison_table'),
  faqs: jsonb('faqs'),
  tyreBrand: text('tyre_brand'),
  tyreModel: text('tyre_model'),
  tyreWidth: text('tyre_width'),
  tyreProfile: text('tyre_profile'),
  tyreRadius: text('tyre_radius'),
  tyreLoadIndex: text('tyre_load_index'),
  tyreSpeedRating: text('tyre_speed_rating'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  segmentIdx: index('idx_services_segment').on(table.segment),
}));

export const reels = pgTable('reels', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  title: text('title').notNull().default(''),
  videoUrl: text('video_url').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0), // sheet row order disappears once these are DB rows — this replaces it
});

export const testimonials = pgTable('testimonials', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  text: text('text').notNull().default(''),
  customerName: text('customer_name').notNull().default(''),
  mediaUrl: text('media_url').notNull().default(''), // image or .mp4 — home.js sniffs by extension
  sortOrder: integer('sort_order').notNull().default(0),
});

export const banners = pgTable('banners', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  title: text('title').notNull().default(''),
  imageUrl: text('image_url').notNull().default(''),
  linkUrl: text('link_url').notNull().default(''),
  placement: text('placement').notNull().default('home-body'), // free text — confirmed real values: 'home-body', 'tyre-replacement'
  status: text('status').notNull().default('active'),
  scaling: text('scaling').notNull().default('cover'),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const carBrands = pgTable('car_brands', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  name: text('name').notNull(),
  logo: text('logo').notNull().default(''),
  // Picker position, lowest first. Nullable rather than default 0 so that pinning a handful of
  // brands to the top doesn't require numbering every other one — unset brands follow, A→Z.
  sortOrder: integer('sort_order'),
}, (table) => ({
  nameIdx: uniqueIndex('idx_car_brands_name').on(table.name),
}));

export const carModels = pgTable('car_models', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  brandId: bigint('brand_id', { mode: 'number' })
    .notNull()
    .references(() => carBrands.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  image: text('image').notNull().default(''),
}, (table) => ({
  brandNameIdx: uniqueIndex('idx_car_models_brand_name').on(table.brandId, table.name),
}));

export const carVariants = pgTable('car_variants', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  modelId: bigint('model_id', { mode: 'number' })
    .notNull()
    .references(() => carModels.id, { onDelete: 'cascade' }),
  version: text('version').notNull(), // e.g. "VXI", "ZXI+"
  yearRange: text('year_range').notNull().default(''),
  fuelType: text('fuel_type').notNull().default(''),
  tag: text('tag').notNull().default(''), // car-size tag; matches services.sizePricing/mrp object keys
  frontTyresSpec: text('front_tyres_spec').notNull().default(''),
  frontTyresWidth: text('front_tyres_width').notNull().default(''),
  frontTyresProfile: text('front_tyres_profile').notNull().default(''),
  frontTyresRadius: text('front_tyres_radius').notNull().default(''),
  rearTyresSpec: text('rear_tyres_spec').notNull().default(''),
  rearTyresWidth: text('rear_tyres_width').notNull().default(''),
  rearTyresProfile: text('rear_tyres_profile').notNull().default(''),
  rearTyresRadius: text('rear_tyres_radius').notNull().default(''),
}, (table) => ({
  modelVersionIdx: uniqueIndex('idx_car_variants_model_version').on(table.modelId, table.version),
}));

// Single-row table holding the admin login's password hash. Deliberately a DB row rather than a
// Worker secret (env vars/secrets are write-only from wrangler and unreadable/unwritable from
// inside a running Worker) — that's what makes a self-service "change password" screen possible.
export const adminAuth = pgTable('admin_auth', {
  id: integer('id').primaryKey().default(1),
  passwordHash: text('password_hash').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  singleRow: check('admin_auth_single_row', sql`${table.id} = 1`),
}));

export const pageVisits = pgTable('page_visits', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  visitedAt: timestamp('visited_at', { withTimezone: true }).notNull().defaultNow(),
  visitorId: varchar('visitor_id', { length: 64 }).notNull(),
  sessionId: varchar('session_id', { length: 64 }).notNull(),
  path: text('path').notNull(),
  pageName: text('page_name').notNull().default(''),
  referrerHost: text('referrer_host').notNull().default(''),
  referrerUrl: text('referrer_url').notNull().default(''),
  trafficChannel: varchar('traffic_channel', { length: 32 }).notNull().default('direct'),
  trafficSource: text('traffic_source').notNull().default('Direct'),
  utmSource: text('utm_source').notNull().default(''),
  utmMedium: text('utm_medium').notNull().default(''),
  utmCampaign: text('utm_campaign').notNull().default(''),
  deviceType: varchar('device_type', { length: 16 }).notNull().default('Desktop'),
  isNewVisitor: boolean('is_new_visitor').notNull().default(true),
  isLanding: boolean('is_landing').notNull().default(false),
}, (table) => ({
  visitedAtIdx: index('idx_page_visits_visited_at').on(table.visitedAt),
  channelIdx: index('idx_page_visits_channel').on(table.trafficChannel),
  visitorIdIdx: index('idx_page_visits_visitor_id').on(table.visitorId),
  pathIdx: index('idx_page_visits_path').on(table.path),
}));

export const siteConfigs = pgTable('site_configs', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

