import { eq, and, ne, desc, gte, inArray, sql as rawSql } from 'drizzle-orm';
import { db, withTransaction, schema, getWorkerDatabaseUrl } from '../db.js';
import { requireAdminSession, requireCustomerSession } from '../auth.js';
import { sanitizePageVisitPayload, aggregateTrafficMetrics } from '../../lib/trafficAnalytics.js';
import { forwardLeadToCrm, formatLeadPrice } from '../../lib/crmWebhook.js';
import { validateOrderServicingMinCapServer } from '../../lib/cartRules.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (data = {}) => json({ status: 'success', ...data });
const notFound = () => json({ status: 'error', message: 'Not found.' }, 404);
const neonNotConfigured = () =>
  json(
    {
      status: 'error',
      code: 'NEON_DATABASE_NOT_CONFIGURED',
      message: 'Neon PostgreSQL (DATABASE_URL) is not configured on this server.',
    },
    503
  );

const withAdmin = (handler) => async (request, env, ...args) => {
  const { error } = await requireAdminSession(request, env);
  if (error) return error;
  return handler(request, env, ...args);
};

const withCustomer = (handler) => async (request, env, ...args) => {
  const { payload, error } = await requireCustomerSession(request, env);
  if (error) return error;
  return handler(request, env, payload, ...args);
};

// ---- Row <-> wire-format mappers (mirror the shape Code-user-data-backend.md used to return) ----

const reviewRowToReview = (row) => ({
  reviewId: row.reviewId,
  serviceId: row.serviceId,
  userId: row.userMobile,
  userName: row.userName,
  rating: row.rating,
  comment: row.comment,
  timestamp: row.createdAt,
});

const hubRowToHub = (row) => ({
  hubId: row.hubId,
  name: row.name,
  lat: row.lat,
  lon: row.lon,
  isActive: row.isActive,
  radiusKm_carWash: row.radiusKmCarWash,
  radiusKm_carCare: row.radiusKmCarCare,
  radiusKm_tyreReplacement: row.radiusKmTyreReplacement,
  timeSlots: row.timeSlots,
  capacityPerSlot: row.capacityPerSlot,
  minBookingWindowHours: row.minBookingWindowHours,
  freeRadiusKm_carWash: row.freeRadiusKmCarWash,
  freeRadiusKm_carCare: row.freeRadiusKmCarCare,
  freeRadiusKm_tyreReplacement: row.freeRadiusKmTyreReplacement,
  chargePerKm: row.chargePerKm,
});

const normalizeIsoDateOrNull = (val) => {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  const s = String(val).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
};

const orderRowToOrder = (row) => ({
  id: row.id !== undefined && row.id !== null ? Number(row.id) : undefined,
  orderId: row.orderId,
  userId: row.userMobile,
  userName: row.userName,
  orderDate: row.orderDate instanceof Date ? row.orderDate.toISOString() : row.orderDate,
  totalAmount: Number(row.totalAmount),
  paymentMethod: row.paymentMethod,
  razorpayPaymentId: row.razorpayPaymentId,
  status: row.status,
  shippingAddress: row.shippingAddress,
  serviceTypes: row.serviceTypes,
  itemName: row.itemName,
  itemThumbnailSrc: row.itemThumbnailSrc,
  itemQuantity: row.itemQuantity,
  bookingDate: row.bookingDate instanceof Date
    ? row.bookingDate.toISOString().slice(0, 10)
    : (row.bookingDate || ''),
  bookingTime: row.bookingTime,
  itemPrice: Number(row.itemPrice),
  itemAddons: row.itemAddons,
  hubId: row.hubId,
  car_brand: row.carAtOrderBrand,
  car_model: row.carAtOrderModel,
  car_version: row.carAtOrderVersion,
  car_tag: row.carAtOrderTag,
  car_reg_no: row.carAtOrderRegNo,
  car_colour: row.carAtOrderColour,
});

const slotBlockRowToBlock = (row) => ({
  blockId: row.blockId,
  hubId: row.hubId,
  type: row.type,
  date: row.date,
  daysOfWeek: row.daysOfWeek,
  time: row.time,
  reason: row.reason,
});

const couponRowToCoupon = (row) => ({
  code: row.code,
  type: row.type,
  value: Number(row.value),
  minOrder: Number(row.minOrder),
  maxDiscount: row.maxDiscount === null ? null : Number(row.maxDiscount),
  expiryDate: row.expiryDate,
  isActive: row.isActive,
  hubIds: row.hubIds,
  appliesTo: row.appliesTo || 'all',
});

const addonAvailabilityRowToEntry = (row) => ({ id: row.id, hubIds: row.hubIds });

const userRowToProfile = (row, addressRows) => {
  const profile = {
    mobile: row.mobile,
    firstName: row.firstName,
    lastName: row.lastName,
    carNumber: row.carNumber,
    garageCars: parseJsonArray(row.garageCars),
    addresses: addressRows.map((a) => ({
      id: a.addressId, name: a.name, street: a.street, city: a.city, pincode: a.pincode, lat: a.lat, lon: a.lon,
    })),
  };
  if (row.carBrand) {
    profile.selectedVariant = {
      brand: row.carBrand,
      model: row.carModel,
      name: row.carVersion,
      tag: row.carTag,
      fuel_type: row.carFuelType,
      year_range: row.carYearRange,
      front_tyres: { full_spec: row.carFrontTyresSpec, width: row.carFrontTyresWidth, profile: row.carFrontTyresProfile, radius: row.carFrontTyresRadius },
      rear_tyres: { full_spec: row.carRearTyresSpec, width: row.carRearTyresWidth, profile: row.carRearTyresProfile, radius: row.carRearTyresRadius },
    };
    profile.carBrandModel = `${row.carBrand} ${row.carModel}`.trim();
  } else {
    profile.selectedVariant = null;
    profile.carBrandModel = '';
  }
  return profile;
};

let garageCarsColumnEnsured = false;
const ensureUsersGarageCarsColumn = async (env) => {
  if (garageCarsColumnEnsured) return;
  try {
    await db(env).execute(rawSql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "garage_cars" jsonb DEFAULT '[]'::jsonb NOT NULL`);
    garageCarsColumnEnsured = true;
  } catch (err) {
    console.warn('[user-data] Could not ensure garage_cars column:', err?.message || err);
  }
};

const sanitizeGarageCarEntry = (car) => {
  if (!car || typeof car !== 'object') return null;
  const variant = car.selectedVariant && typeof car.selectedVariant === 'object' ? car.selectedVariant : null;
  const brand = String(car.brand || variant?.brand || '').trim();
  const model = String(car.model || variant?.model || '').trim();
  const variantName = String(car.variant || variant?.name || '').trim();
  if (!brand && !model && !variant) return null;
  return {
    id: String(car.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
    brand,
    model,
    variant: variantName,
    carBrandModel: String(car.carBrandModel || `${brand} ${model}`.trim()).trim(),
    selectedVariant: variant || { brand, model, name: variantName },
    registrationNumber: String(car.registrationNumber || '').trim().toUpperCase(),
    colour: String(car.colour || '').trim(),
    fuelType: String(car.fuelType || variant?.fuel_type || '').trim(),
  };
};

const parseJsonArray = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try { return JSON.parse(raw); } catch { return []; }
};

// ---- Reviews ----

const getReviews = async (env) => {
  const rows = await db(env).select().from(schema.reviews).orderBy(desc(schema.reviews.createdAt));
  return ok({ reviews: rows.map(reviewRowToReview) });
};

const saveReview = async (request, env, session) => {
  const body = await request.json();
  if (!body.serviceId) return json({ status: 'error', message: 'Cannot save review without serviceId.' }, 400);
  const reviewId = `review_${Date.now()}`;
  const setValues = { rating: body.rating || 0, comment: body.comment || '', userName: body.userName || '' };
  const rows = await db(env).insert(schema.reviews).values({
    reviewId,
    serviceId: body.serviceId,
    userMobile: session.mobile,
    userName: setValues.userName,
    rating: setValues.rating,
    comment: setValues.comment,
  }).onConflictDoUpdate({
    target: [schema.reviews.userMobile, schema.reviews.serviceId],
    set: setValues,
  }).returning({ reviewId: schema.reviews.reviewId });
  return ok({ message: 'Review saved successfully.', reviewId: rows[0]?.reviewId || reviewId });
};

// ---- Hubs ----

const getHubs = async (env) => {
  const rows = await db(env).select().from(schema.hubs).orderBy(schema.hubs.name);
  return ok({ hubs: rows.map(hubRowToHub) });
};

const saveHub = async (request, env, hubId) => {
  const body = await request.json();
  const values = {
    hubId,
    name: body.name || '',
    lat: body.lat || 0,
    lon: body.lon || 0,
    isActive: body.isActive !== false,
    radiusKmCarWash: body.radiusKm_carWash || 0,
    radiusKmCarCare: body.radiusKm_carCare || 0,
    radiusKmTyreReplacement: body.radiusKm_tyreReplacement || 0,
    timeSlots: Array.isArray(body.timeSlots) ? body.timeSlots : [],
    capacityPerSlot: body.capacityPerSlot || 0,
    minBookingWindowHours: body.minBookingWindowHours || 0,
    freeRadiusKmCarWash: body.freeRadiusKm_carWash || 0,
    freeRadiusKmCarCare: body.freeRadiusKm_carCare || 0,
    freeRadiusKmTyreReplacement: body.freeRadiusKm_tyreReplacement || 0,
    chargePerKm: body.chargePerKm || 0,
    updatedAt: new Date(),
  };
  await db(env).insert(schema.hubs).values(values).onConflictDoUpdate({ target: schema.hubs.hubId, set: values });
  return ok({ message: 'Hub saved successfully.' });
};

const deleteHub = async (request, env, hubId) => {
  const rows = await db(env).delete(schema.hubs).where(eq(schema.hubs.hubId, hubId)).returning({ hubId: schema.hubs.hubId });
  if (rows.length === 0) return json({ status: 'error', message: `Hub with ID ${hubId} not found.` }, 404);
  return ok({ message: 'Hub deleted successfully.' });
};

// ---- Slot blocks ----

const getSlotBlocks = async (env) => {
  const rows = await db(env).select().from(schema.slotBlocks).orderBy(schema.slotBlocks.hubId);
  return ok({ slotBlocks: rows.map(slotBlockRowToBlock) });
};

const saveSlotBlock = async (request, env) => {
  const body = await request.json();
  if (!body.hubId || !body.type || !body.time) {
    return json({ status: 'error', message: 'hubId, type, and time are required to save a slot block.' }, 400);
  }
  const blockId = `block_${Date.now()}`;
  await db(env).insert(schema.slotBlocks).values({
    blockId,
    hubId: body.hubId,
    type: body.type,
    date: body.type === 'date' ? (body.date || null) : null,
    daysOfWeek: body.type === 'recurring' ? (body.daysOfWeek || []) : [],
    time: body.time,
    reason: body.reason || '',
  });
  return ok({ message: 'Slot block created successfully.', blockId });
};

const deleteSlotBlock = async (request, env, blockId) => {
  const rows = await db(env).delete(schema.slotBlocks).where(eq(schema.slotBlocks.blockId, blockId)).returning({ blockId: schema.slotBlocks.blockId });
  if (rows.length === 0) return json({ status: 'error', message: `Slot block with ID ${blockId} not found.` }, 404);
  return ok({ message: 'Slot block deleted successfully.' });
};

// ---- Booking counts ----

const getBookingCounts = async (env, url) => {
  const hubId = url.searchParams.get('hubId');
  const date = url.searchParams.get('date');
  if (!hubId || !date) return json({ status: 'error', message: 'hubId and date are required.' }, 400);
  const rows = await db(env)
    .select({ bookingTime: schema.orders.bookingTime, count: rawSql`count(*)::int` })
    .from(schema.orders)
    .where(and(
      eq(schema.orders.hubId, hubId),
      eq(schema.orders.bookingDate, date),
      rawSql`lower(${schema.orders.status}) <> 'cancelled'`,
    ))
    .groupBy(schema.orders.bookingTime);
  const counts = {};
  rows.forEach((r) => { if (r.bookingTime) counts[r.bookingTime] = r.count; });
  return ok({ counts });
};

// ---- Coupons ----

const getCoupons = async (env) => {
  const rows = await db(env).select().from(schema.coupons).orderBy(schema.coupons.code);
  return ok({ coupons: rows.map(couponRowToCoupon) });
};

const saveCoupon = async (request, env, codeParam) => {
  const body = await request.json();
  const code = String(codeParam || body.code || '').trim().toUpperCase();
  if (!code) return json({ status: 'error', message: 'Cannot save coupon without a code.' }, 400);
  const values = {
    code,
    type: body.type || 'percentage',
    value: String(body.value || 0),
    minOrder: String(body.minOrder || 0),
    maxDiscount: (body.maxDiscount === '' || body.maxDiscount === undefined || body.maxDiscount === null) ? null : String(body.maxDiscount),
    expiryDate: body.expiryDate || null,
    isActive: body.isActive !== false,
    hubIds: body.hubIds || [],
    appliesTo: ['all', 'services', 'products'].includes(body.appliesTo) ? body.appliesTo : 'all',
  };
  await db(env).insert(schema.coupons).values(values).onConflictDoUpdate({ target: schema.coupons.code, set: values });
  return ok({ message: 'Coupon saved successfully.' });
};

const deleteCoupon = async (request, env, codeParam) => {
  const code = String(codeParam || '').trim().toUpperCase();
  const rows = await db(env).delete(schema.coupons).where(eq(schema.coupons.code, code)).returning({ code: schema.coupons.code });
  if (rows.length === 0) return json({ status: 'error', message: `Coupon with code ${codeParam} not found.` }, 404);
  return ok({ message: 'Coupon deleted successfully.' });
};

// ---- Addon availability ----

const getAddonAvailability = async (env) => {
  const rows = await db(env).select().from(schema.addonAvailability).orderBy(schema.addonAvailability.id);
  return ok({ addonAvailability: rows.map(addonAvailabilityRowToEntry) });
};

const saveAddonAvailability = async (request, env, id) => {
  const body = await request.json();
  const values = { id, hubIds: body.hubIds || [] };
  await db(env).insert(schema.addonAvailability).values(values).onConflictDoUpdate({ target: schema.addonAvailability.id, set: values });
  return ok({ message: 'Addon availability saved successfully.' });
};

// ---- Profile (getUserData / saveUserData) ----

const getProfile = async (request, env, session) => {
  await ensureUsersGarageCarsColumn(env);
  const database = db(env);
  const userRows = await database.select().from(schema.users).where(eq(schema.users.mobile, session.mobile));
  if (userRows.length === 0) return json({ status: 'notFound', message: 'User not found.' });
  const addressRows = await database.select().from(schema.userAddresses)
    .where(eq(schema.userAddresses.userMobile, session.mobile)).orderBy(schema.userAddresses.sortOrder);
  const orderRows = await database.select().from(schema.orders)
    .where(eq(schema.orders.userMobile, session.mobile)).orderBy(desc(schema.orders.orderDate));
  return ok({ profile: userRowToProfile(userRows[0], addressRows), orders: orderRows.map(orderRowToOrder) });
};

const saveProfile = async (request, env, session) => {
  await ensureUsersGarageCarsColumn(env);
  const body = await request.json();
  const mobile = session.mobile;
  const addresses = Array.isArray(body.addresses) ? body.addresses : [];
  const variant = body.selectedVariant || null;
  const hasGarageCarsField = Array.isArray(body.garageCars);
  const sanitizedGarageCars = hasGarageCarsField
    ? body.garageCars.map(sanitizeGarageCarEntry).filter(Boolean)
    : [];

  await withTransaction(env, async (tx) => {
    const baseValues = {
      mobile,
      firstName: body.firstName || '',
      lastName: body.lastName || '',
      carNumber: body.carNumber || '',
      carBrand: variant?.brand || '',
      carModel: variant?.model || '',
      carVersion: variant?.name || '',
      carTag: variant?.tag || '',
      carFuelType: variant?.fuel_type || '',
      carYearRange: variant?.year_range || '',
      carFrontTyresSpec: variant?.front_tyres?.full_spec || '',
      carFrontTyresWidth: variant?.front_tyres?.width || '',
      carFrontTyresProfile: variant?.front_tyres?.profile || '',
      carFrontTyresRadius: variant?.front_tyres?.radius || '',
      carRearTyresSpec: variant?.rear_tyres?.full_spec || '',
      carRearTyresWidth: variant?.rear_tyres?.width || '',
      carRearTyresProfile: variant?.rear_tyres?.profile || '',
      carRearTyresRadius: variant?.rear_tyres?.radius || '',
      updatedAt: new Date(),
    };
    const insertValues = hasGarageCarsField
      ? { ...baseValues, garageCars: sanitizedGarageCars }
      : baseValues;
    const updateValues = hasGarageCarsField
      ? { ...baseValues, garageCars: sanitizedGarageCars }
      : baseValues;

    await tx.insert(schema.users).values(insertValues).onConflictDoUpdate({ target: schema.users.mobile, set: updateValues });
    await tx.delete(schema.userAddresses).where(eq(schema.userAddresses.userMobile, mobile));
    if (addresses.length > 0) {
      await tx.insert(schema.userAddresses).values(addresses.map((a, i) => ({
        userMobile: mobile,
        addressId: a.id || `addr_${Date.now()}_${i}`,
        name: a.name || '',
        street: a.street || '',
        city: a.city || '',
        pincode: a.pincode || '',
        lat: a.lat ?? null,
        lon: a.lon ?? null,
        sortOrder: i,
      })));
    }
  });

  return ok({ message: 'User profile updated successfully.' });
};

const getCustomers = async (_request, env) => {
  if (!getWorkerDatabaseUrl(env)) return neonNotConfigured();
  await ensureUsersGarageCarsColumn(env);
  const database = db(env);
  const [userRows, addressRows, orderCountsRows] = await Promise.all([
    database.select().from(schema.users).orderBy(desc(schema.users.updatedAt)).limit(500),
    database.select().from(schema.userAddresses).orderBy(schema.userAddresses.sortOrder),
    database
      .select({
        userMobile: schema.orders.userMobile,
        count: rawSql`count(distinct ${schema.orders.orderId})::int`,
      })
      .from(schema.orders)
      .groupBy(schema.orders.userMobile),
  ]);

  const addressesByMobile = new Map();
  addressRows.forEach((a) => {
    const list = addressesByMobile.get(a.userMobile) || [];
    list.push(a);
    addressesByMobile.set(a.userMobile, list);
  });

  const orderCountByMobile = new Map();
  orderCountsRows.forEach((row) => {
    if (row.userMobile) orderCountByMobile.set(row.userMobile, Number(row.count) || 0);
  });

  const customers = userRows.map((row) => {
    const profile = userRowToProfile(row, addressesByMobile.get(row.mobile) || []);
    return {
      ...profile,
      orderCount: orderCountByMobile.get(row.mobile) || 0,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });

  return ok({ customers, storage: 'neon' });
};

// ---- Orders ----

const saveOrders = async (request, env, session) => {
  if (!getWorkerDatabaseUrl(env)) return neonNotConfigured();
  const items = await request.json();
  if (!Array.isArray(items) || items.length === 0) return ok({ message: 'No orders to save.' });

  const catalogServices = await db(env)
    .select({ id: schema.services.id, title: schema.services.title, segment: schema.services.segment })
    .from(schema.services)
    .catch(() => []);
  const servicingCapCheck = validateOrderServicingMinCapServer(items, catalogServices);
  if (!servicingCapCheck.valid) {
    return json({ status: 'error', message: servicingCapCheck.message }, 400);
  }

  try {
    await withTransaction(env, async (tx) => {
      const bookedItems = items.filter((i) => i.hubId && i.bookingDate && i.bookingTime);
      if (bookedItems.length > 0) {
        const hubIds = [...new Set(bookedItems.map((i) => i.hubId))];
        // Row-lock the involved hubs so concurrent bookings against the same hub serialize
        // (an improvement on the old single global LockService lock across every hub at once).
        const lockedHubs = await tx.select({ hubId: schema.hubs.hubId, capacityPerSlot: schema.hubs.capacityPerSlot })
          .from(schema.hubs).where(inArray(schema.hubs.hubId, hubIds)).for('update');
        const capacityByHub = Object.fromEntries(lockedHubs.map((h) => [h.hubId, h.capacityPerSlot]));

        const newSlotCounts = {};
        bookedItems.forEach((item) => {
          const key = `${item.hubId}|${item.bookingDate}|${item.bookingTime}`;
          newSlotCounts[key] = (newSlotCounts[key] || 0) + 1;
        });

        for (const key of Object.keys(newSlotCounts)) {
          const [hubId, bookingDate, bookingTime] = key.split('|');
          const capacity = capacityByHub[hubId] || 0;
          if (!capacity) continue; // 0/unconfigured = unlimited, don't block

          const existingRows = await tx.select({ count: rawSql`count(*)::int` }).from(schema.orders).where(and(
            eq(schema.orders.hubId, hubId),
            eq(schema.orders.bookingDate, bookingDate),
            eq(schema.orders.bookingTime, bookingTime),
            rawSql`lower(${schema.orders.status}) <> 'cancelled'`,
          ));
          const existingCount = existingRows[0]?.count || 0;
          if (existingCount + newSlotCounts[key] > capacity) {
            throw new Error(`Sorry, the ${bookingTime} slot on ${bookingDate} just got fully booked. Please choose another slot.`);
          }
        }
      }

      // Safety net: the FK requires the user row to exist even if a profile save raced with this call.
      const sampleName = String(items.find((i) => i.userName)?.userName || '').trim();
      const nameParts = sampleName ? sampleName.split(/\s+/) : [];
      const firstName = nameParts[0] || '';
      const lastName = nameParts.slice(1).join(' ');
      await tx.insert(schema.users).values({ mobile: session.mobile, firstName, lastName }).onConflictDoNothing();

      const batchOrderId = String(items.find((i) => i.orderId)?.orderId || `ABE-${Date.now()}`).trim();
      await tx.insert(schema.orders).values(items.map((item) => {
        const rawStatus = String(item.status || '').trim();
        const status = ALLOWED_ORDER_STATUSES.includes(rawStatus)
          ? rawStatus
          : (item.paymentMethod === 'Pay Online' ? 'Paid' : 'Placed');
        const hubId = item.hubId && String(item.hubId).trim() ? String(item.hubId).trim() : null;
        const bookingTime = item.bookingTime && String(item.bookingTime).trim() ? String(item.bookingTime).trim() : null;
        return {
          orderId: String(item.orderId || batchOrderId).trim() || batchOrderId,
          userMobile: session.mobile,
          userName: item.userName || '',
          totalAmount: String(Number(item.totalAmount) || 0),
          paymentMethod: item.paymentMethod || '',
          razorpayPaymentId: item.razorpayPaymentId || '',
          status,
          shippingAddress: item.shippingAddress || '',
          serviceTypes: item.serviceTypes || '',
          itemName: item.itemName || '',
          itemThumbnailSrc: item.itemThumbnailSrc || '',
          itemQuantity: Math.max(1, Number(item.itemQuantity) || 1),
          bookingDate: normalizeIsoDateOrNull(item.bookingDate),
          bookingTime,
          itemPrice: String(Number(item.itemPrice) || 0),
          itemAddons: parseJsonArray(item.itemAddons),
          carAtOrderBrand: item.car_brand || '',
          carAtOrderModel: item.car_model || '',
          carAtOrderVersion: item.car_version || '',
          carAtOrderTag: item.car_tag || '',
          carAtOrderRegNo: item.car_reg_no || '',
          carAtOrderColour: item.car_colour || '',
          hubId,
        };
      }));
    });
  } catch (err) {
    return json({ status: 'error', message: err.message || 'Failed to save orders.' }, 409);
  }

  return ok({ message: 'Orders saved successfully.', storage: 'neon' });
};

const ALLOWED_ORDER_STATUSES = [
  'Placed',
  'Paid',
  'Confirmed',
  'Assigned',
  'In Progress',
  'Delivered',
  'Completed',
  'Cancelled',
];

const getOrders = async (_request, env) => {
  if (!getWorkerDatabaseUrl(env)) return neonNotConfigured();
  const rows = await db(env).select().from(schema.orders).orderBy(desc(schema.orders.orderDate), desc(schema.orders.id)).limit(1000);
  return ok({ orders: rows.map(orderRowToOrder), storage: 'neon' });
};

const updateOrderStatus = async (request, env, orderId) => {
  if (!getWorkerDatabaseUrl(env)) return neonNotConfigured();
  const body = await request.json().catch(() => ({}));
  const rawStatus = String(body?.status || '').trim();
  if (!rawStatus) return json({ status: 'error', message: 'status is required.' }, 400);
  const nextStatus = ALLOWED_ORDER_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || '';
  if (!nextStatus) {
    return json({ status: 'error', message: `Invalid status "${rawStatus}". Allowed: ${ALLOWED_ORDER_STATUSES.join(', ')}` }, 400);
  }
  // Updates every line item sharing this order_id (the old Apps Script only patched the first
  // matching row, silently leaving other line items in a multi-item order stale — fixed here
  // since nothing depends on the old behavior; see plan notes).
  const rows = await db(env).update(schema.orders).set({ status: nextStatus })
    .where(eq(schema.orders.orderId, orderId)).returning({ id: schema.orders.id });
  if (rows.length === 0) return json({ status: 'error', message: `Order with ID ${orderId} not found.` }, 404);
  return ok({ message: 'Order status updated successfully.', orderId, orderStatus: nextStatus, storage: 'neon' });
};

// ---- Enquiries ----

let enquiriesColumnsEnsured = false;
const ensureEnquiriesColumns = async (env) => {
  if (enquiriesColumnsEnsured) return;
  try {
    const database = db(env);
    await database.execute(rawSql`
      CREATE TABLE IF NOT EXISTS "enquiries" (
        "id" bigserial PRIMARY KEY NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "name" text NOT NULL,
        "mobile" text NOT NULL,
        "car" text,
        "address" text,
        "service" text,
        "price" text,
        "status" text DEFAULT 'Verified' NOT NULL
      )
    `);
    await database.execute(rawSql`ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "price" text`);
    await database.execute(rawSql`ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'Verified' NOT NULL`);
    enquiriesColumnsEnsured = true;
  } catch (err) {
    console.warn('[user-data] Could not ensure enquiries columns:', err?.message || err);
  }
};

const getEnquiries = async (_request, env) => {
  if (!getWorkerDatabaseUrl(env)) return neonNotConfigured();
  await ensureEnquiriesColumns(env);
  const rows = await db(env).select().from(schema.enquiries).orderBy(desc(schema.enquiries.createdAt), desc(schema.enquiries.id)).limit(500);
  const enquiries = rows.map((row) => ({
    ...row,
    price: row.price || '',
    status: row.status || 'Verified',
  }));
  return ok({ enquiries, storage: 'neon' });
};

const saveEnquiry = async (request, env) => {
  if (!getWorkerDatabaseUrl(env)) return neonNotConfigured();
  await ensureEnquiriesColumns(env);
  const body = await request.json();
  const name = String(body.name || '').trim().slice(0, 200);
  const mobile = String(body.mobile || '').replace(/\D/g, '').slice(-10);
  const car = String(body.car || '').trim().slice(0, 200);
  const address = String(body.address || '').trim().slice(0, 400);
  const service = String(body.service || '').trim().slice(0, 200);
  const price = formatLeadPrice(body.price);
  const rawStatus = String(body.status || '').trim().toLowerCase();
  const status = rawStatus === 'unverified' ? 'Unverified' : 'Verified';
  const rawId = Number(body.enquiryId);
  const enquiryId = Number.isInteger(rawId) && rawId > 0 ? rawId : null;
  const skipCrmForward = Boolean(body.skipCrmForward);
  const source = String(body.source || '').trim().slice(0, 100) || 'Website';
  if (!name || mobile.length !== 10) {
    return json({ status: 'error', message: 'Cannot save enquiry without name and valid 10-digit mobile number.' }, 400);
  }

  let savedRow = null;
  if (enquiryId) {
    const updated = await db(env)
      .update(schema.enquiries)
      .set({ name, car, address, service, price, status })
      .where(and(eq(schema.enquiries.id, enquiryId), eq(schema.enquiries.mobile, mobile)))
      .returning();
    savedRow = updated[0] || null;
  }
  if (!savedRow) {
    const inserted = await db(env)
      .insert(schema.enquiries)
      .values({ name, mobile, car, address, service, price, status })
      .returning();
    savedRow = inserted[0] || { id: Date.now(), name, mobile, car, address, service, price, status };
  }

  let crmSynced = false;
  if (!skipCrmForward) {
    const crmResult = await forwardLeadToCrm(
      { name, mobile, car, address, service, price, source },
      { apiKey: env?.CRM_WEBHOOK_API_KEY || '' }
    );
    crmSynced = Boolean(crmResult.sent);
  }
  return ok({ message: 'Enquiry saved successfully.', enquiry: savedRow, crmSynced, storage: 'neon' });
};

// ---- Page Visits & Organic Traffic ----

let pageVisitsTableEnsured = false;
const ensurePageVisitsTable = async (env) => {
  if (pageVisitsTableEnsured) return;
  try {
    const database = db(env);
    await database.execute(rawSql`
      CREATE TABLE IF NOT EXISTS "page_visits" (
        "id" bigserial PRIMARY KEY NOT NULL,
        "visited_at" timestamp with time zone DEFAULT now() NOT NULL,
        "visitor_id" varchar(64) NOT NULL,
        "session_id" varchar(64) NOT NULL,
        "path" text NOT NULL,
        "page_name" text DEFAULT '' NOT NULL,
        "referrer_host" text DEFAULT '' NOT NULL,
        "referrer_url" text DEFAULT '' NOT NULL,
        "traffic_channel" varchar(32) DEFAULT 'direct' NOT NULL,
        "traffic_source" text DEFAULT 'Direct' NOT NULL,
        "utm_source" text DEFAULT '' NOT NULL,
        "utm_medium" text DEFAULT '' NOT NULL,
        "utm_campaign" text DEFAULT '' NOT NULL,
        "device_type" varchar(16) DEFAULT 'Desktop' NOT NULL,
        "is_new_visitor" boolean DEFAULT true NOT NULL,
        "is_landing" boolean DEFAULT false NOT NULL
      )
    `);
    await database.execute(rawSql`CREATE INDEX IF NOT EXISTS "idx_page_visits_visited_at" ON "page_visits" USING btree ("visited_at")`);
    await database.execute(rawSql`CREATE INDEX IF NOT EXISTS "idx_page_visits_channel" ON "page_visits" USING btree ("traffic_channel")`);
    await database.execute(rawSql`CREATE INDEX IF NOT EXISTS "idx_page_visits_visitor_id" ON "page_visits" USING btree ("visitor_id")`);
    await database.execute(rawSql`CREATE INDEX IF NOT EXISTS "idx_page_visits_path" ON "page_visits" USING btree ("path")`);
    pageVisitsTableEnsured = true;
  } catch (err) {
    console.warn('[user-data] Could not ensure page_visits table:', err?.message || err);
  }
};

const recordTrafficVisit = async (request, env) => {
  const raw = await request.json().catch(() => ({}));
  const visit = sanitizePageVisitPayload(raw);
  if (!visit) return ok({ recorded: false });
  await ensurePageVisitsTable(env);
  await db(env).insert(schema.pageVisits).values({
    visitedAt: visit.visitedAt,
    visitorId: visit.visitorId,
    sessionId: visit.sessionId,
    path: visit.path,
    pageName: visit.pageName,
    referrerHost: visit.referrerHost,
    referrerUrl: visit.referrerUrl,
    trafficChannel: visit.trafficChannel,
    trafficSource: visit.trafficSource,
    utmSource: visit.utmSource,
    utmMedium: visit.utmMedium,
    utmCampaign: visit.utmCampaign,
    deviceType: visit.deviceType,
    isNewVisitor: visit.isNewVisitor,
    isLanding: visit.isLanding,
  });
  return ok({ recorded: true });
};

const getTrafficAnalytics = async (env, url) => {
  if (!getWorkerDatabaseUrl(env)) return neonNotConfigured();
  await ensurePageVisitsTable(env);
  const daysParam = url.searchParams.get('days') || '30';
  const channelParam = url.searchParams.get('channel') || 'all';
  const numericDays = daysParam === 'all' ? null : Math.max(1, parseInt(daysParam, 10) || 30);

  let query = db(env)
    .select()
    .from(schema.pageVisits);

  if (numericDays) {
    const cutoff = new Date(Date.now() - numericDays * 24 * 60 * 60 * 1000);
    query = query.where(gte(schema.pageVisits.visitedAt, cutoff));
  }

  const rows = await query.orderBy(desc(schema.pageVisits.visitedAt)).limit(25000);
  const analytics = aggregateTrafficMetrics(rows, { days: daysParam, channel: channelParam });
  return ok({ ...analytics, days: daysParam, channel: channelParam, storage: 'neon' });
};

// ---- Router ----

export async function handleUserDataRoute(request, env, url) {
  const segments = url.pathname.replace(/^\/api\/user-data\/?/, '').split('/').filter(Boolean);
  const [resource, rawId, sub] = segments;
  let id = rawId;
  if (rawId) {
    try {
      id = decodeURIComponent(rawId);
    } catch {
      id = rawId;
    }
  }
  const method = request.method;

  try {
    if (resource === 'reviews') {
      if (method === 'GET' && !id) return getReviews(env);
      if (method === 'POST' && !id) return withCustomer(saveReview)(request, env);
    }
    if (resource === 'hubs') {
      if (method === 'GET' && !id) return getHubs(env);
      if (method === 'PUT' && id) return withAdmin(saveHub)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteHub)(request, env, id);
    }
    if (resource === 'slot-blocks') {
      if (method === 'GET' && !id) return getSlotBlocks(env);
      if (method === 'POST' && !id) return withAdmin(saveSlotBlock)(request, env);
      if (method === 'DELETE' && id) return withAdmin(deleteSlotBlock)(request, env, id);
    }
    if (resource === 'booking-counts' && method === 'GET') return getBookingCounts(env, url);
    if (resource === 'coupons') {
      if (method === 'GET' && !id) return getCoupons(env);
      if (method === 'PUT' && id) return withAdmin(saveCoupon)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteCoupon)(request, env, id);
    }
    if (resource === 'addon-availability') {
      if (method === 'GET' && !id) return getAddonAvailability(env);
      if (method === 'PUT' && id) return withAdmin(saveAddonAvailability)(request, env, id);
    }
    if (resource === 'profile') {
      if (method === 'GET') return withCustomer(getProfile)(request, env);
      if (method === 'PUT') return withCustomer(saveProfile)(request, env);
    }
    if (resource === 'customers') {
      if (method === 'GET' && !id) return withAdmin(getCustomers)(request, env);
    }
    if (resource === 'orders') {
      if (method === 'GET' && !id) return withAdmin(getOrders)(request, env);
      if (method === 'POST' && !id) return withCustomer(saveOrders)(request, env);
      if (method === 'PATCH' && id && sub === 'status') return withAdmin(updateOrderStatus)(request, env, id);
    }
    if (resource === 'enquiries') {
      if (method === 'GET' && !id) return withAdmin(getEnquiries)(request, env);
      if (method === 'POST' && !id) return saveEnquiry(request, env);
    }
    if (resource === 'traffic') {
      if (method === 'GET' && !id) return withAdmin((_req, e) => getTrafficAnalytics(e, url))(request, env);
      if (method === 'POST' && !id) return recordTrafficVisit(request, env);
    }

    return notFound();
  } catch (err) {
    console.error('[user-data]', err);
    return json({ status: 'error', message: err.message || 'Internal error.' }, 500);
  }
}
