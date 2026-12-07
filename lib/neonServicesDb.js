// Pure Node/Vite Neon PostgreSQL + preview persistence layer for services and admin auth.
// Uses @neondatabase/serverless parameterized queries matching db/schema.ts column-for-column.
import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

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
