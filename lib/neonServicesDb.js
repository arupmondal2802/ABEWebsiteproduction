// Pure Node/Vite Neon PostgreSQL + preview persistence layer for services and admin auth.
// Uses @neondatabase/serverless parameterized queries matching db/schema.ts column-for-column.
import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { sanitizePageVisitPayload, aggregateTrafficMetrics } from './trafficAnalytics.js';

const PREVIEW_STORE_PATH = '/tmp/abigengine-preview-services.json';
const ADMIN_COOKIE = 'abe_admin_sess';
const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;

// Ephemeral fallback secret ONLY if SESSION_SECRET is unset (never written to disk or .env.example).
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const getSessionSecret = () => process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET;

const isLikelyPlaceholderValue = (val) => {
    const lower = String(val || '').trim().toLowerCase();
    if (!lower) return true;
    return (
        lower === 'placeholder' ||
        lower.includes('placeholder') ||
        lower.includes('changeme') ||
        lower.includes('example.com') ||
        lower.includes('your_database') ||
        lower.includes('your-database')
    );
};

export const getConfiguredDatabaseUrl = () => {
    const raw = (process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || '').trim();
    if (isLikelyPlaceholderValue(raw)) return '';
    try {
        const parsed = new URL(raw);
        if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') return '';
        const host = (parsed.hostname || '').toLowerCase();
        if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1' || !host.includes('.')) {
            return '';
        }
        if (isLikelyPlaceholderValue(host)) return '';
        return raw;
    } catch {
        return '';
    }
};

const mapServiceRow = (row) => {
    if (!row) return null;
    return {
        id: row.id,
        segment: row.segment || '',
        productCategoryId: row.product_category_id !== null && row.product_category_id !== undefined
            ? Number(row.product_category_id)
            : null,
        title: row.title || '',
        description: row.description || '',
        tagline: row.tagline || '',
        estimatedTime: row.estimated_time || '',
        promoText: row.promo_text || '',
        price: row.price !== undefined && row.price !== null ? String(row.price) : null,
        mrp: row.mrp ?? null,
        sizePricing: row.size_pricing ?? null,
        imageUrls: Array.isArray(row.image_urls) ? row.image_urls : [],
        galleryUrls: Array.isArray(row.gallery_urls) ? row.gallery_urls : [],
        features: Array.isArray(row.features) ? row.features : [],
        includedFeatures: Array.isArray(row.included_features) ? row.included_features : [],
        specifications: row.specifications && typeof row.specifications === 'object' ? row.specifications : {},
        addons: Array.isArray(row.addons) ? row.addons : [],
        isAddon: !!row.is_addon,
        comparisonTable: row.comparison_table ?? null,
        faqs: row.faqs ?? null,
        tyreBrand: row.tyre_brand ?? null,
        tyreModel: row.tyre_model ?? null,
        tyreWidth: row.tyre_width ?? null,
        tyreProfile: row.tyre_profile ?? null,
        tyreRadius: row.tyre_radius ?? null,
        tyreLoadIndex: row.tyre_load_index ?? null,
        tyreSpeedRating: row.tyre_speed_rating ?? null,
    };
};

// ── Neon PostgreSQL Queries ──────────────────────────────────────────────────

export async function fetchAllServicesFromNeon(dbUrl) {
    const sql = neon(dbUrl);
    const rows = await sql`
        SELECT id, segment, product_category_id, title, description, tagline, estimated_time,
               promo_text, price, mrp, size_pricing, image_urls, gallery_urls, features,
               included_features, specifications, addons, is_addon, comparison_table, faqs,
               tyre_brand, tyre_model, tyre_width, tyre_profile, tyre_radius,
               tyre_load_index, tyre_speed_rating
        FROM services
        ORDER BY segment ASC, title ASC
    `;
    return rows.map(mapServiceRow);
}

export async function fetchServicesBySegmentFromNeon(dbUrl, segment) {
    const sql = neon(dbUrl);
    const rows = await sql`
        SELECT id, segment, product_category_id, title, description, tagline, estimated_time,
               promo_text, price, mrp, size_pricing, image_urls, gallery_urls, features,
               included_features, specifications, addons, is_addon, comparison_table, faqs,
               tyre_brand, tyre_model, tyre_width, tyre_profile, tyre_radius,
               tyre_load_index, tyre_speed_rating
        FROM services
        WHERE lower(segment) = lower(${String(segment || '')})
        ORDER BY title ASC
    `;
    return rows.map(mapServiceRow);
}

export async function fetchServiceByIdFromNeon(dbUrl, id) {
    const sql = neon(dbUrl);
    const rows = await sql`
        SELECT id, segment, product_category_id, title, description, tagline, estimated_time,
               promo_text, price, mrp, size_pricing, image_urls, gallery_urls, features,
               included_features, specifications, addons, is_addon, comparison_table, faqs,
               tyre_brand, tyre_model, tyre_width, tyre_profile, tyre_radius,
               tyre_load_index, tyre_speed_rating
        FROM services
        WHERE id = ${String(id || '')}
        LIMIT 1
    `;
    return rows.length > 0 ? mapServiceRow(rows[0]) : null;
}

export async function upsertServicesInNeon(dbUrl, services) {
    const sql = neon(dbUrl);
    const deduped = Array.from(new Map(services.map((s) => [s.id, s])).values());
    const CHUNK_SIZE = 50;

    for (let i = 0; i < deduped.length; i += CHUNK_SIZE) {
        const chunk = deduped.slice(i, i + CHUNK_SIZE);
        await sql.transaction((txn) =>
            chunk.map((s) => txn`
                INSERT INTO services (
                    id, segment, product_category_id, title, description, tagline,
                    estimated_time, promo_text, price, mrp, size_pricing,
                    image_urls, gallery_urls, features, included_features,
                    specifications, addons, is_addon, comparison_table, faqs,
                    tyre_brand, tyre_model, tyre_width, tyre_profile,
                    tyre_radius, tyre_load_index, tyre_speed_rating, updated_at
                ) VALUES (
                    ${s.id},
                    ${s.segment || ''},
                    ${s.productCategoryId !== undefined && s.productCategoryId !== null ? Number(s.productCategoryId) : null},
                    ${s.title || ''},
                    ${s.description || ''},
                    ${s.tagline || ''},
                    ${s.estimatedTime || ''},
                    ${s.promoText || ''},
                    ${s.price !== undefined && s.price !== null ? String(s.price) : null},
                    ${s.mrp !== undefined && s.mrp !== null ? JSON.stringify(s.mrp) : null}::jsonb,
                    ${s.sizePricing !== undefined && s.sizePricing !== null ? JSON.stringify(s.sizePricing) : null}::jsonb,
                    ${Array.isArray(s.imageUrls) ? s.imageUrls : []}::text[],
                    ${Array.isArray(s.galleryUrls) ? s.galleryUrls : []}::text[],
                    ${Array.isArray(s.features) ? s.features : []}::text[],
                    ${JSON.stringify(Array.isArray(s.includedFeatures) ? s.includedFeatures : [])}::jsonb,
                    ${JSON.stringify(s.specifications && typeof s.specifications === 'object' ? s.specifications : {})}::jsonb,
                    ${JSON.stringify(Array.isArray(s.addons) ? s.addons : [])}::jsonb,
                    ${Boolean(s.isAddon)},
                    ${s.comparisonTable !== undefined && s.comparisonTable !== null ? JSON.stringify(s.comparisonTable) : null}::jsonb,
                    ${s.faqs !== undefined && s.faqs !== null ? JSON.stringify(s.faqs) : null}::jsonb,
                    ${s.tyre_brand ?? s.tyreBrand ?? null},
                    ${s.tyre_model ?? s.tyreModel ?? null},
                    ${s.tyre_width ?? s.tyreWidth ?? null},
                    ${s.tyre_profile ?? s.tyreProfile ?? null},
                    ${s.tyre_radius ?? s.tyreRadius ?? null},
                    ${s.tyre_loadIndex ?? s.tyreLoadIndex ?? null},
                    ${s.tyre_speedRating ?? s.tyreSpeedRating ?? null},
                    NOW()
                )
                ON CONFLICT (id) DO UPDATE SET
                    segment = EXCLUDED.segment,
                    product_category_id = EXCLUDED.product_category_id,
                    title = EXCLUDED.title,
                    description = EXCLUDED.description,
                    tagline = EXCLUDED.tagline,
                    estimated_time = EXCLUDED.estimated_time,
                    promo_text = EXCLUDED.promo_text,
                    price = EXCLUDED.price,
                    mrp = EXCLUDED.mrp,
                    size_pricing = EXCLUDED.size_pricing,
                    image_urls = EXCLUDED.image_urls,
                    gallery_urls = EXCLUDED.gallery_urls,
                    features = EXCLUDED.features,
                    included_features = EXCLUDED.included_features,
                    specifications = EXCLUDED.specifications,
                    addons = EXCLUDED.addons,
                    is_addon = EXCLUDED.is_addon,
                    comparison_table = EXCLUDED.comparison_table,
                    faqs = EXCLUDED.faqs,
                    tyre_brand = EXCLUDED.tyre_brand,
                    tyre_model = EXCLUDED.tyre_model,
                    tyre_width = EXCLUDED.tyre_width,
                    tyre_profile = EXCLUDED.tyre_profile,
                    tyre_radius = EXCLUDED.tyre_radius,
                    tyre_load_index = EXCLUDED.tyre_load_index,
                    tyre_speed_rating = EXCLUDED.tyre_speed_rating,
                    updated_at = NOW()
            `)
        );
    }

    return deduped.map((s) => s.id);
}

export async function deleteServiceInNeon(dbUrl, id) {
    const sql = neon(dbUrl);
    const rows = await sql`
        DELETE FROM services WHERE id = ${String(id || '')} RETURNING id
    `;
    return rows.length > 0;
}

export async function fetchProductCategoriesFromNeon(dbUrl) {
    const sql = neon(dbUrl);
    const rows = await sql`
        SELECT id, name, image_url, sort_order, status
        FROM product_categories
        ORDER BY sort_order ASC, name ASC
    `;
    return rows.map((r) => ({
        id: Number(r.id),
        name: r.name || '',
        imageUrl: r.image_url || '',
        sortOrder: Number(r.sort_order) || 0,
        status: r.status || 'active',
    }));
}

// ── Admin Auth (mirrors worker/auth.js & worker/session.js) ──────────────────

const derivePbkdf2Hex = async (password, saltHex, iterations) => {
    const salt = new Uint8Array((saltHex.match(/.{2}/g) || []).map((b) => parseInt(b, 16)));
    const keyMaterial = await crypto.webcrypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
    );
    const bits = await crypto.webcrypto.subtle.deriveBits(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        keyMaterial,
        256
    );
    return Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

export const createAdminPasswordHash = async (password, iterations = 100000) => {
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = await derivePbkdf2Hex(password, saltHex, iterations);
    return `${saltHex}:${iterations}:${hashHex}`;
};

export const verifyAdminPassword = async (password, storedHash) => {
    const [saltHex, iterationsStr, expectedHex] = String(storedHash || '').split(':');
    if (!saltHex || !iterationsStr || !expectedHex) return false;
    const iterations = parseInt(iterationsStr, 10);
    if (!Number.isFinite(iterations) || iterations <= 0) return false;
    const actualHex = await derivePbkdf2Hex(password, saltHex, iterations);
    if (actualHex.length !== expectedHex.length) return false;
    let diff = 0;
    for (let i = 0; i < actualHex.length; i++) diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
    return diff === 0;
};

const PBKDF2_HASH_REGEX = /^[0-9a-f]{16,}:\d+:[0-9a-f]{32,}$/i;

export async function getEffectiveAdminHash(dbUrl) {
    const envHash = String(process.env.ADMIN_PASSWORD_HASH || '').trim();
    if (envHash && PBKDF2_HASH_REGEX.test(envHash)) {
        return envHash;
    }
    if (!dbUrl) return null;
    try {
        const sql = neon(dbUrl);
        const rows = await sql`SELECT password_hash FROM admin_auth WHERE id = 1 LIMIT 1`;
        return rows[0]?.password_hash || null;
    } catch {
        return null;
    }
}

export async function setAdminPasswordHashInNeon(dbUrl, passwordHash) {
    if (!dbUrl) return;
    const sql = neon(dbUrl);
    await sql`
        INSERT INTO admin_auth (id, password_hash, updated_at)
        VALUES (1, ${passwordHash}, NOW())
        ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = NOW()
    `;
}

const b64u = (buf) => Buffer.from(buf).toString('base64url');

export const signAdminSessionToken = () => {
    const payload = { role: 'admin', exp: Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000 };
    const payloadB64 = b64u(JSON.stringify(payload));
    const sig = crypto.createHmac('sha256', getSessionSecret()).update(payloadB64).digest('base64url');
    return `${payloadB64}.${sig}`;
};

export const verifyAdminSessionToken = (token) => {
    if (!token || !token.includes('.')) return null;
    const [payloadB64, sigB64] = token.split('.');
    if (!payloadB64 || !sigB64) return null;
    const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payloadB64).digest('base64url');
    const actualBuf = Buffer.from(sigB64);
    const expectedBuf = Buffer.from(expectedSig);
    if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
        return null;
    }
    try {
        const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
        if (payload.role !== 'admin') return null;
        if (payload.exp && Date.now() > payload.exp) return null;
        return payload;
    } catch {
        return null;
    }
};

export const extractAdminTokenFromHeaders = (headers = {}) => {
    const authHeader = headers.authorization || headers.Authorization || '';
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    const cookieHeader = headers.cookie || headers.Cookie || '';
    for (const part of String(cookieHeader).split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        const k = part.slice(0, idx).trim();
        const v = part.slice(idx + 1).trim();
        if (k === ADMIN_COOKIE) return decodeURIComponent(v);
    }
    return '';
};

export const buildAdminSetCookieHeader = (token, isSecure = true) => {
    const attrs = isSecure
        ? 'HttpOnly; Secure; SameSite=None; Partitioned; Path=/'
        : 'HttpOnly; SameSite=Lax; Path=/';
    return `${ADMIN_COOKIE}=${encodeURIComponent(token)}; ${attrs}; Max-Age=${ADMIN_SESSION_TTL_SECONDS}`;
};

export const buildAdminClearCookieHeader = (isSecure = true) => {
    const attrs = isSecure
        ? 'HttpOnly; Secure; SameSite=None; Partitioned; Path=/'
        : 'HttpOnly; SameSite=Lax; Path=/';
    return `${ADMIN_COOKIE}=; ${attrs}; Max-Age=0`;
};

// ── Orders (Neon PostgreSQL + Preview Fallback) ─────────────────────────────

export const ALLOWED_ORDER_STATUSES = [
    'Placed',
    'Paid',
    'Confirmed',
    'Assigned',
    'In Progress',
    'Delivered',
    'Completed',
    'Cancelled',
];

const PREVIEW_ORDERS_PATH = '/tmp/abigengine-preview-orders.json';

const parseOrderAddons = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw !== 'string' || !raw.trim()) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const mapOrderRow = (row) => ({
    id: row.id !== undefined && row.id !== null ? Number(row.id) : undefined,
    orderId: row.order_id || '',
    userId: row.user_mobile || '',
    userName: row.user_name || '',
    orderDate: row.order_date instanceof Date ? row.order_date.toISOString() : (row.order_date || ''),
    totalAmount: Number(row.total_amount) || 0,
    paymentMethod: row.payment_method || '',
    razorpayPaymentId: row.razorpay_payment_id || '',
    status: row.status || 'Placed',
    shippingAddress: row.shipping_address || '',
    serviceTypes: row.service_types || '',
    itemName: row.item_name || '',
    itemThumbnailSrc: row.item_thumbnail_src || '',
    itemQuantity: Number(row.item_quantity) || 1,
    bookingDate: row.booking_date instanceof Date
        ? row.booking_date.toISOString().slice(0, 10)
        : (row.booking_date || ''),
    bookingTime: row.booking_time || '',
    itemPrice: Number(row.item_price) || 0,
    itemAddons: Array.isArray(row.item_addons) ? row.item_addons : parseOrderAddons(row.item_addons),
    hubId: row.hub_id || '',
    car_brand: row.car_at_order_brand || '',
    car_model: row.car_at_order_model || '',
    car_version: row.car_at_order_version || '',
    car_tag: row.car_at_order_tag || '',
    car_reg_no: row.car_at_order_reg_no || '',
    car_colour: row.car_at_order_colour || '',
});

export async function fetchAllOrdersFromNeon(dbUrl) {
    const sql = neon(dbUrl);
    const rows = await sql`
        SELECT id, order_id, user_mobile, user_name, order_date, total_amount,
               payment_method, razorpay_payment_id, status, shipping_address,
               service_types, item_name, item_thumbnail_src, item_quantity,
               booking_date, booking_time, item_price, item_addons,
               car_at_order_brand, car_at_order_model, car_at_order_version,
               car_at_order_tag, car_at_order_reg_no, car_at_order_colour, hub_id
        FROM orders
        ORDER BY order_date DESC, id DESC
        LIMIT 1000
    `;
    return rows.map(mapOrderRow);
}

export async function insertOrdersInNeon(dbUrl, items) {
    const sql = neon(dbUrl);
    const list = Array.isArray(items) ? items : [items];
    if (list.length === 0) return [];

    const mobiles = [...new Set(
        list.map((i) => String(i.userId || i.userMobile || '').replace(/\D/g, '').slice(-10)).filter((m) => m.length > 0)
    )];
    for (const mobile of mobiles) {
        const sample = list.find((i) => String(i.userId || i.userMobile || '').replace(/\D/g, '').slice(-10) === mobile);
        const nameParts = String(sample?.userName || '').trim().split(/\s+/);
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ');
        await sql`
            INSERT INTO users (mobile, first_name, last_name)
            VALUES (${mobile}, ${firstName}, ${lastName})
            ON CONFLICT (mobile) DO NOTHING
        `;
    }

    await sql.transaction((txn) =>
        list.map((item) => {
            const mobile = String(item.userId || item.userMobile || '').replace(/\D/g, '').slice(-10) || '0000000000';
            const bookingDate = item.bookingDate && String(item.bookingDate).trim() ? String(item.bookingDate).trim() : null;
            const bookingTime = item.bookingTime && String(item.bookingTime).trim() ? String(item.bookingTime).trim() : null;
            const hubId = item.hubId && String(item.hubId).trim() ? String(item.hubId).trim() : null;
            const addons = parseOrderAddons(item.itemAddons);
            return txn`
                INSERT INTO orders (
                    order_id, user_mobile, user_name, order_date, total_amount,
                    payment_method, razorpay_payment_id, status, shipping_address,
                    service_types, item_name, item_thumbnail_src, item_quantity,
                    booking_date, booking_time, item_price, item_addons,
                    car_at_order_brand, car_at_order_model, car_at_order_version,
                    car_at_order_tag, car_at_order_reg_no, car_at_order_colour, hub_id
                ) VALUES (
                    ${String(item.orderId || `ABE-${Date.now()}`)},
                    ${mobile},
                    ${String(item.userName || '')},
                    ${item.orderDate ? new Date(item.orderDate) : new Date()},
                    ${String(Number(item.totalAmount) || 0)},
                    ${String(item.paymentMethod || '')},
                    ${String(item.razorpayPaymentId || '')},
                    ${String(item.status || 'Placed')},
                    ${String(item.shippingAddress || '')},
                    ${String(item.serviceTypes || '')},
                    ${String(item.itemName || '')},
                    ${String(item.itemThumbnailSrc || '')},
                    ${Number(item.itemQuantity) || 1},
                    ${bookingDate},
                    ${bookingTime},
                    ${String(Number(item.itemPrice) || 0)},
                    ${JSON.stringify(addons)}::jsonb,
                    ${String(item.car_brand || '')},
                    ${String(item.car_model || '')},
                    ${String(item.car_version || '')},
                    ${String(item.car_tag || '')},
                    ${String(item.car_reg_no || '')},
                    ${String(item.car_colour || '')},
                    ${hubId}
                )
            `;
        })
    );

    return list;
}

export async function updateOrderStatusInNeon(dbUrl, orderId, status) {
    const sql = neon(dbUrl);
    const rows = await sql`
        UPDATE orders
        SET status = ${String(status)}
        WHERE order_id = ${String(orderId || '')}
        RETURNING id
    `;
    return rows.length > 0;
}

// ── Preview Disk Fallback (ONLY used when DATABASE_URL is not configured) ────

export async function readPreviewStore() {
    try {
        const raw = await fs.readFile(PREVIEW_STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        return {
            servicesMap: new Map(Object.entries(parsed.services || {})),
            deletedIds: new Set(Array.isArray(parsed.deletedIds) ? parsed.deletedIds : []),
        };
    } catch {
        return { servicesMap: new Map(), deletedIds: new Set() };
    }
}

export async function writePreviewStore(servicesMap, deletedIds) {
    const dir = path.dirname(PREVIEW_STORE_PATH);
    await fs.mkdir(dir, { recursive: true });
    const payload = JSON.stringify({
        services: Object.fromEntries(servicesMap.entries()),
        deletedIds: Array.from(deletedIds),
    });
    const tmpPath = `${PREVIEW_STORE_PATH}.tmp.${process.pid}`;
    await fs.writeFile(tmpPath, payload, 'utf8');
    await fs.rename(tmpPath, PREVIEW_STORE_PATH);
}

export async function readPreviewOrders() {
    try {
        const raw = await fs.readFile(PREVIEW_ORDERS_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed.orders) ? parsed.orders : [];
    } catch {
        return [];
    }
}

export async function writePreviewOrders(orders) {
    const dir = path.dirname(PREVIEW_ORDERS_PATH);
    await fs.mkdir(dir, { recursive: true });
    const payload = JSON.stringify({ orders: Array.isArray(orders) ? orders : [] });
    const tmpPath = `${PREVIEW_ORDERS_PATH}.tmp.${process.pid}`;
    await fs.writeFile(tmpPath, payload, 'utf8');
    await fs.rename(tmpPath, PREVIEW_ORDERS_PATH);
}

// ── Customers & Profile Garage (Neon PostgreSQL + Preview Fallback) ─────────

const PREVIEW_CUSTOMERS_PATH = '/tmp/abigengine-preview-customers.json';
let neonGarageColEnsured = false;

async function ensureNeonGarageCarsColumn(sql) {
    if (neonGarageColEnsured) return;
    try {
        await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS garage_cars jsonb DEFAULT '[]'::jsonb NOT NULL`;
        neonGarageColEnsured = true;
    } catch (err) {
        console.warn('[Neon] Could not ensure garage_cars column:', err?.message || err);
    }
}

const mapUserRowToCustomer = (row, addresses = [], orderCount = 0) => {
    const selectedVariant = row.car_brand
        ? {
            brand: row.car_brand || '',
            model: row.car_model || '',
            name: row.car_version || '',
            tag: row.car_tag || '',
            fuel_type: row.car_fuel_type || '',
            year_range: row.car_year_range || '',
            front_tyres: {
                full_spec: row.car_front_tyres_spec || '',
                width: row.car_front_tyres_width || '',
                profile: row.car_front_tyres_profile || '',
                radius: row.car_front_tyres_radius || '',
            },
            rear_tyres: {
                full_spec: row.car_rear_tyres_spec || '',
                width: row.car_rear_tyres_width || '',
                profile: row.car_rear_tyres_profile || '',
                radius: row.car_rear_tyres_radius || '',
            },
        }
        : null;

    let garageCars = [];
    if (Array.isArray(row.garage_cars)) {
        garageCars = row.garage_cars;
    } else if (typeof row.garage_cars === 'string' && row.garage_cars.trim()) {
        try {
            const parsed = JSON.parse(row.garage_cars);
            if (Array.isArray(parsed)) garageCars = parsed;
        } catch {}
    }

    return {
        mobile: row.mobile || '',
        firstName: row.first_name || '',
        lastName: row.last_name || '',
        carNumber: row.car_number || '',
        carBrandModel: row.car_brand ? `${row.car_brand} ${row.car_model || ''}`.trim() : '',
        selectedVariant,
        garageCars,
        addresses: Array.isArray(addresses) ? addresses : [],
        orderCount: Number(orderCount) || 0,
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : (row.created_at || ''),
        updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : (row.updated_at || ''),
    };
};

export async function fetchUserProfileFromNeon(dbUrl, mobile) {
    const normMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
    if (!normMobile) return null;
    const sql = neon(dbUrl);
    await ensureNeonGarageCarsColumn(sql);
    const userRows = await sql`
        SELECT * FROM users WHERE mobile = ${normMobile} LIMIT 1
    `;
    if (userRows.length === 0) return null;
    const addrRows = await sql`
        SELECT address_id AS id, name, street, city, pincode, lat, lon
        FROM user_addresses
        WHERE user_mobile = ${normMobile}
        ORDER BY sort_order ASC
    `;
    const orderRows = await sql`
        SELECT id, order_id, user_mobile, user_name, order_date, total_amount,
               payment_method, razorpay_payment_id, status, shipping_address,
               service_types, item_name, item_thumbnail_src, item_quantity,
               booking_date, booking_time, item_price, item_addons,
               car_at_order_brand, car_at_order_model, car_at_order_version,
               car_at_order_tag, car_at_order_reg_no, car_at_order_colour, hub_id
        FROM orders
        WHERE user_mobile = ${normMobile}
        ORDER BY order_date DESC, id DESC
    `;
    return {
        profile: mapUserRowToCustomer(userRows[0], addrRows, orderRows.length),
        orders: orderRows.map(mapOrderRow),
    };
}

export async function upsertUserProfileInNeon(dbUrl, mobile, body = {}) {
    const normMobile = String(mobile || body.mobile || '').replace(/\D/g, '').slice(-10);
    if (!normMobile) throw new Error('Valid 10-digit mobile number is required.');
    const sql = neon(dbUrl);
    await ensureNeonGarageCarsColumn(sql);

    const variant = body.selectedVariant || null;
    const addresses = Array.isArray(body.addresses) ? body.addresses : [];
    const hasGarageCars = Array.isArray(body.garageCars);
    const garageCarsJson = JSON.stringify(hasGarageCars ? body.garageCars : []);

    await sql`
        INSERT INTO users (
            mobile, first_name, last_name, car_number,
            car_brand, car_model, car_version, car_tag, car_fuel_type, car_year_range,
            car_front_tyres_spec, car_front_tyres_width, car_front_tyres_profile, car_front_tyres_radius,
            car_rear_tyres_spec, car_rear_tyres_width, car_rear_tyres_profile, car_rear_tyres_radius,
            garage_cars, updated_at
        ) VALUES (
            ${normMobile},
            ${String(body.firstName || '')},
            ${String(body.lastName || '')},
            ${String(body.carNumber || '')},
            ${String(variant?.brand || '')},
            ${String(variant?.model || '')},
            ${String(variant?.name || '')},
            ${String(variant?.tag || '')},
            ${String(variant?.fuel_type || '')},
            ${String(variant?.year_range || '')},
            ${String(variant?.front_tyres?.full_spec || '')},
            ${String(variant?.front_tyres?.width || '')},
            ${String(variant?.front_tyres?.profile || '')},
            ${String(variant?.front_tyres?.radius || '')},
            ${String(variant?.rear_tyres?.full_spec || '')},
            ${String(variant?.rear_tyres?.width || '')},
            ${String(variant?.rear_tyres?.profile || '')},
            ${String(variant?.rear_tyres?.radius || '')},
            ${garageCarsJson}::jsonb,
            NOW()
        )
        ON CONFLICT (mobile) DO UPDATE SET
            first_name = EXCLUDED.first_name,
            last_name = EXCLUDED.last_name,
            car_number = EXCLUDED.car_number,
            car_brand = EXCLUDED.car_brand,
            car_model = EXCLUDED.car_model,
            car_version = EXCLUDED.car_version,
            car_tag = EXCLUDED.car_tag,
            car_fuel_type = EXCLUDED.car_fuel_type,
            car_year_range = EXCLUDED.car_year_range,
            car_front_tyres_spec = EXCLUDED.car_front_tyres_spec,
            car_front_tyres_width = EXCLUDED.car_front_tyres_width,
            car_front_tyres_profile = EXCLUDED.car_front_tyres_profile,
            car_front_tyres_radius = EXCLUDED.car_front_tyres_radius,
            car_rear_tyres_spec = EXCLUDED.car_rear_tyres_spec,
            car_rear_tyres_width = EXCLUDED.car_rear_tyres_width,
            car_rear_tyres_profile = EXCLUDED.car_rear_tyres_profile,
            car_rear_tyres_radius = EXCLUDED.car_rear_tyres_radius,
            garage_cars = CASE WHEN ${hasGarageCars} THEN EXCLUDED.garage_cars ELSE users.garage_cars END,
            updated_at = NOW()
    `;

    await sql`DELETE FROM user_addresses WHERE user_mobile = ${normMobile}`;
    for (let i = 0; i < addresses.length; i++) {
        const a = addresses[i] || {};
        await sql`
            INSERT INTO user_addresses (
                user_mobile, address_id, name, street, city, pincode, lat, lon, sort_order
            ) VALUES (
                ${normMobile},
                ${String(a.id || `addr_${Date.now()}_${i}`)},
                ${String(a.name || '')},
                ${String(a.street || '')},
                ${String(a.city || '')},
                ${String(a.pincode || '')},
                ${a.lat ?? null},
                ${a.lon ?? null},
                ${i}
            )
        `;
    }

    return true;
}

export async function fetchAllCustomersFromNeon(dbUrl) {
    const sql = neon(dbUrl);
    await ensureNeonGarageCarsColumn(sql);
    const [userRows, addrRows, orderCounts] = await Promise.all([
        sql`SELECT * FROM users ORDER BY updated_at DESC LIMIT 500`,
        sql`SELECT user_mobile, address_id AS id, name, street, city, pincode, lat, lon FROM user_addresses ORDER BY sort_order ASC`,
        sql`SELECT user_mobile, COUNT(DISTINCT order_id)::int AS count FROM orders GROUP BY user_mobile`,
    ]);

    const addressesByMobile = new Map();
    for (const a of addrRows) {
        const list = addressesByMobile.get(a.user_mobile) || [];
        list.push({ id: a.id, name: a.name, street: a.street, city: a.city, pincode: a.pincode, lat: a.lat, lon: a.lon });
        addressesByMobile.set(a.user_mobile, list);
    }

    const orderCountByMobile = new Map();
    for (const c of orderCounts) {
        if (c.user_mobile) orderCountByMobile.set(c.user_mobile, Number(c.count) || 0);
    }

    return userRows.map((row) =>
        mapUserRowToCustomer(row, addressesByMobile.get(row.mobile) || [], orderCountByMobile.get(row.mobile) || 0)
    );
}

export async function readPreviewCustomers() {
    try {
        const raw = await fs.readFile(PREVIEW_CUSTOMERS_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed.customers) ? parsed.customers : [];
    } catch {
        return [];
    }
}

export async function writePreviewCustomers(customers) {
    const dir = path.dirname(PREVIEW_CUSTOMERS_PATH);
    await fs.mkdir(dir, { recursive: true });
    const payload = JSON.stringify({ customers: Array.isArray(customers) ? customers : [] });
    const tmpPath = `${PREVIEW_CUSTOMERS_PATH}.tmp.${process.pid}`;
    await fs.writeFile(tmpPath, payload, 'utf8');
    await fs.rename(tmpPath, PREVIEW_CUSTOMERS_PATH);
}

export async function upsertPreviewCustomer(mobile, body = {}) {
    const normMobile = String(mobile || body.mobile || '').replace(/\D/g, '').slice(-10);
    if (!normMobile) throw new Error('Valid 10-digit mobile number is required.');
    const customers = await readPreviewCustomers();
    const idx = customers.findIndex((c) => String(c.mobile || '').replace(/\D/g, '').slice(-10) === normMobile);
    const existing = idx >= 0 ? customers[idx] : null;
    const now = new Date().toISOString();
    const variant = body.selectedVariant !== undefined ? (body.selectedVariant || null) : (existing?.selectedVariant || null);
    const garageCars = Array.isArray(body.garageCars)
        ? body.garageCars
        : (Array.isArray(existing?.garageCars) ? existing.garageCars : []);
    const addresses = Array.isArray(body.addresses)
        ? body.addresses
        : (Array.isArray(existing?.addresses) ? existing.addresses : []);

    const nextCustomer = {
        mobile: normMobile,
        firstName: body.firstName !== undefined ? String(body.firstName || '') : (existing?.firstName || ''),
        lastName: body.lastName !== undefined ? String(body.lastName || '') : (existing?.lastName || ''),
        carNumber: body.carNumber !== undefined ? String(body.carNumber || '') : (existing?.carNumber || ''),
        carBrandModel: variant?.brand ? `${variant.brand} ${variant.model || ''}`.trim() : (body.carBrandModel || ''),
        selectedVariant: variant,
        garageCars,
        addresses,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
    };

    if (idx >= 0) {
        customers[idx] = nextCustomer;
    } else {
        customers.unshift(nextCustomer);
    }
    await writePreviewCustomers(customers);
    return nextCustomer;
}

export async function fetchPreviewCustomersWithCounts(ordersList = null) {
    const [customers, orders] = await Promise.all([
        readPreviewCustomers(),
        Array.isArray(ordersList) ? Promise.resolve(ordersList) : readPreviewOrders(),
    ]);
    const orderSetsByMobile = new Map();
    for (const o of orders) {
        const mob = String(o.userId || o.userMobile || '').replace(/\D/g, '').slice(-10);
        if (!mob || !o.orderId) continue;
        if (!orderSetsByMobile.has(mob)) orderSetsByMobile.set(mob, new Set());
        orderSetsByMobile.get(mob).add(o.orderId);
    }
    return customers
        .map((c) => {
            const mob = String(c.mobile || '').replace(/\D/g, '').slice(-10);
            return {
                ...c,
                orderCount: orderSetsByMobile.get(mob)?.size || 0,
            };
        })
        .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
}

// ── Page Visits & Organic Traffic (Neon PostgreSQL + Preview Fallback) ───────

const PREVIEW_TRAFFIC_PATH = '/tmp/abigengine-preview-traffic.json';
const MAX_PREVIEW_VISITS = 5000;
let neonPageVisitsTableEnsured = false;

async function ensureNeonPageVisitsTable(sql) {
    if (neonPageVisitsTableEnsured) return;
    try {
        await sql`
            CREATE TABLE IF NOT EXISTS page_visits (
                id bigserial PRIMARY KEY NOT NULL,
                visited_at timestamp with time zone DEFAULT now() NOT NULL,
                visitor_id varchar(64) NOT NULL,
                session_id varchar(64) NOT NULL,
                path text NOT NULL,
                page_name text DEFAULT '' NOT NULL,
                referrer_host text DEFAULT '' NOT NULL,
                referrer_url text DEFAULT '' NOT NULL,
                traffic_channel varchar(32) DEFAULT 'direct' NOT NULL,
                traffic_source text DEFAULT 'Direct' NOT NULL,
                utm_source text DEFAULT '' NOT NULL,
                utm_medium text DEFAULT '' NOT NULL,
                utm_campaign text DEFAULT '' NOT NULL,
                device_type varchar(16) DEFAULT 'Desktop' NOT NULL,
                is_new_visitor boolean DEFAULT true NOT NULL,
                is_landing boolean DEFAULT false NOT NULL
            )
        `;
        await sql`CREATE INDEX IF NOT EXISTS idx_page_visits_visited_at ON page_visits USING btree (visited_at)`;
        await sql`CREATE INDEX IF NOT EXISTS idx_page_visits_channel ON page_visits USING btree (traffic_channel)`;
        await sql`CREATE INDEX IF NOT EXISTS idx_page_visits_visitor_id ON page_visits USING btree (visitor_id)`;
        await sql`CREATE INDEX IF NOT EXISTS idx_page_visits_path ON page_visits USING btree (path)`;
        neonPageVisitsTableEnsured = true;
    } catch (err) {
        console.warn('[Neon] Could not ensure page_visits table:', err?.message || err);
    }
}

export async function recordPageVisitInNeon(dbUrl, rawPayload) {
    const visit = sanitizePageVisitPayload(rawPayload);
    if (!visit) return false;
    const sql = neon(dbUrl);
    await ensureNeonPageVisitsTable(sql);
    await sql`
        INSERT INTO page_visits (
            visited_at, visitor_id, session_id, path, page_name,
            referrer_host, referrer_url, traffic_channel, traffic_source,
            utm_source, utm_medium, utm_campaign, device_type,
            is_new_visitor, is_landing
        ) VALUES (
            ${visit.visitedAt},
            ${visit.visitorId},
            ${visit.sessionId},
            ${visit.path},
            ${visit.pageName},
            ${visit.referrerHost},
            ${visit.referrerUrl},
            ${visit.trafficChannel},
            ${visit.trafficSource},
            ${visit.utmSource},
            ${visit.utmMedium},
            ${visit.utmCampaign},
            ${visit.deviceType},
            ${visit.isNewVisitor},
            ${visit.isLanding}
        )
    `;
    return true;
}

export async function fetchTrafficAnalyticsFromNeon(dbUrl, { days = '30', channel = 'all' } = {}) {
    const sql = neon(dbUrl);
    await ensureNeonPageVisitsTable(sql);
    const numericDays = days === 'all' ? null : Math.max(1, parseInt(days, 10) || 30);

    let rows;
    if (numericDays) {
        const cutoff = new Date(Date.now() - numericDays * 24 * 60 * 60 * 1000);
        rows = await sql`
            SELECT id, visited_at, visitor_id, session_id, path, page_name,
                   referrer_host, referrer_url, traffic_channel, traffic_source,
                   utm_source, utm_medium, utm_campaign, device_type,
                   is_new_visitor, is_landing
            FROM page_visits
            WHERE visited_at >= ${cutoff}
            ORDER BY visited_at DESC
            LIMIT 25000
        `;
    } else {
        rows = await sql`
            SELECT id, visited_at, visitor_id, session_id, path, page_name,
                   referrer_host, referrer_url, traffic_channel, traffic_source,
                   utm_source, utm_medium, utm_campaign, device_type,
                   is_new_visitor, is_landing
            FROM page_visits
            ORDER BY visited_at DESC
            LIMIT 25000
        `;
    }

    return aggregateTrafficMetrics(rows, { days, channel });
}

export async function readPreviewVisits() {
    try {
        const raw = await fs.readFile(PREVIEW_TRAFFIC_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed.visits) ? parsed.visits : [];
    } catch {
        return [];
    }
}

export async function recordPreviewPageVisit(rawPayload) {
    const visit = sanitizePageVisitPayload(rawPayload);
    if (!visit) return false;
    const visits = await readPreviewVisits();
    visits.unshift({
        id: Date.now(),
        ...visit,
        visitedAt: visit.visitedAt instanceof Date ? visit.visitedAt.toISOString() : new Date().toISOString(),
    });
    const trimmed = visits.slice(0, MAX_PREVIEW_VISITS);
    const dir = path.dirname(PREVIEW_TRAFFIC_PATH);
    await fs.mkdir(dir, { recursive: true });
    const tmpPath = `${PREVIEW_TRAFFIC_PATH}.tmp.${process.pid}`;
    await fs.writeFile(tmpPath, JSON.stringify({ visits: trimmed }), 'utf8');
    await fs.rename(tmpPath, PREVIEW_TRAFFIC_PATH);
    return true;
}

export async function fetchPreviewTrafficAnalytics({ days = '30', channel = 'all' } = {}) {
    const visits = await readPreviewVisits();
    return aggregateTrafficMetrics(visits, { days, channel });
}


