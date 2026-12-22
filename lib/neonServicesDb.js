// Pure Node/Vite Neon PostgreSQL + preview persistence layer for services and admin auth.
// Uses @neondatabase/serverless parameterized queries matching db/schema.ts column-for-column.
import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { sanitizePageVisitPayload, aggregateTrafficMetrics } from './trafficAnalytics.js';
import { PPF_STUDIO_CONFIG_KEY, normalizePpfStudioConfig } from './ppfStudioConfig.js';

const PREVIEW_STORE_PATH = '/tmp/abigengine-preview-services.json';
const PREVIEW_ADMIN_HASH_PATH = '/tmp/abigengine-preview-admin-hash.json';
const PREVIEW_PPF_CONFIG_PATH = '/tmp/abigengine-preview-ppf-studio.json';
const ADMIN_COOKIE = 'abe_admin_sess';
const CUSTOMER_COOKIE = 'abe_customer_sess';
const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;
const CUSTOMER_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
export const DEV_MANAGER_MOBILE = '9635590551';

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
        lower.includes('your-database') ||
        lower.includes('your_msg91') ||
        lower.includes('your-msg91') ||
        lower === 'null' ||
        lower === 'undefined'
    );
};

export const getConfiguredMsg91AuthKey = () => {
    const cleaned = String(process.env.MSG91_AUTH_KEY || '')
        .trim()
        .replace(/^["']|["']$/g, '')
        .trim();
    if (!cleaned || isLikelyPlaceholderValue(cleaned)) return '';
    return cleaned;
};

export const parseMsg91WidgetJwtMeta = (accessToken) => {
    const token = String(accessToken || '').trim();
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
    try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
        if (!payload || typeof payload !== 'object') return null;
        if (!payload.requestId && !payload.companyId) return null;
        return payload;
    } catch {
        return null;
    }
};

let envDotfilesHydrated = false;
const hydrateEnvFromDotfilesOnce = () => {
    if (envDotfilesHydrated) return;
    envDotfilesHydrated = true;
    for (const filename of ['.env.local', '.env']) {
        try {
            const filePath = path.resolve(process.cwd(), filename);
            if (!fsSync.existsSync(filePath)) continue;
            const raw = fsSync.readFileSync(filePath, 'utf8');
            for (const line of raw.split(/\r?\n/)) {
                const trimmed = line.trim();
                if (!trimmed || trimmed.startsWith('#')) continue;
                const eqIdx = trimmed.indexOf('=');
                if (eqIdx <= 0) continue;
                const key = trimmed.slice(0, eqIdx).trim();
                let val = trimmed.slice(eqIdx + 1).trim();
                if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                    val = val.slice(1, -1);
                }
                if (!process.env[key] && val) {
                    process.env[key] = val;
                }
            }
        } catch {
            // Ignore unreadable local env files
        }
    }
};

export const getConfiguredDatabaseUrl = () => {
    hydrateEnvFromDotfilesOnce();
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
    if (dbUrl) {
        try {
            const sql = neon(dbUrl);
            const rows = await sql`SELECT password_hash FROM admin_auth WHERE id = 1 LIMIT 1`;
            if (rows[0]?.password_hash) return rows[0].password_hash;
        } catch {
            // Fall through to env fallback
        }
    }
    const envHash = String(process.env.ADMIN_PASSWORD_HASH || '').trim();
    if (envHash && PBKDF2_HASH_REGEX.test(envHash)) {
        return envHash;
    }
    if (!dbUrl) {
        try {
            const raw = await fs.readFile(PREVIEW_ADMIN_HASH_PATH, 'utf8');
            const parsed = JSON.parse(raw);
            if (parsed?.passwordHash && PBKDF2_HASH_REGEX.test(parsed.passwordHash)) {
                return parsed.passwordHash;
            }
        } catch {
            return null;
        }
    }
    return null;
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

export async function setPreviewAdminPasswordHash(passwordHash) {
    await fs.writeFile(
        PREVIEW_ADMIN_HASH_PATH,
        JSON.stringify({ passwordHash, updatedAt: new Date().toISOString() }),
        'utf8'
    );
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

export const normalizeCustomerMobile = (mobile) => String(mobile || '').replace(/\D/g, '').slice(-10);

export const signCustomerSessionToken = (mobile) => {
    const normalized = normalizeCustomerMobile(mobile);
    const payload = { role: 'customer', mobile: normalized, exp: Date.now() + CUSTOMER_SESSION_TTL_SECONDS * 1000 };
    const payloadB64 = b64u(JSON.stringify(payload));
    const sig = crypto.createHmac('sha256', getSessionSecret()).update(payloadB64).digest('base64url');
    return `${payloadB64}.${sig}`;
};

export const verifyCustomerSessionToken = (token) => {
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
        if (payload.role !== 'customer' || !payload.mobile) return null;
        if (payload.exp && Date.now() > payload.exp) return null;
        return payload;
    } catch {
        return null;
    }
};

export const extractCustomerTokenFromHeaders = (headers = {}) => {
    const cookieHeader = headers.cookie || headers.Cookie || '';
    for (const part of String(cookieHeader).split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        const k = part.slice(0, idx).trim();
        const v = part.slice(idx + 1).trim();
        if (k === CUSTOMER_COOKIE) return decodeURIComponent(v);
    }
    return '';
};

export const getVerifiedCustomerFromHeaders = (headers = {}) => {
    const token = extractCustomerTokenFromHeaders(headers);
    return verifyCustomerSessionToken(token);
};

export const isAuthorizedDevManagerCustomer = (payload) =>
    Boolean(payload && payload.role === 'customer' && normalizeCustomerMobile(payload.mobile) === DEV_MANAGER_MOBILE);

export const buildCustomerSetCookieHeader = (token, isSecure = true) => {
    const attrs = isSecure
        ? 'HttpOnly; Secure; SameSite=None; Partitioned; Path=/'
        : 'HttpOnly; SameSite=Lax; Path=/';
    return `${CUSTOMER_COOKIE}=${encodeURIComponent(token)}; ${attrs}; Max-Age=${CUSTOMER_SESSION_TTL_SECONDS}`;
};

export const buildCustomerClearCookieHeader = (isSecure = true) => {
    const attrs = isSecure
        ? 'HttpOnly; Secure; SameSite=None; Partitioned; Path=/'
        : 'HttpOnly; SameSite=Lax; Path=/';
    return `${CUSTOMER_COOKIE}=; ${attrs}; Max-Age=0`;
};

export const verifySameOriginHeaders = (headers = {}) => {
    const origin = headers.origin || headers.Origin;
    if (origin) {
        try {
            const originHost = new URL(origin).host.toLowerCase();
            const expectedHost = String(headers['x-forwarded-host'] || headers.host || headers.Host || '')
                .split(',')[0]
                .trim()
                .toLowerCase();
            return Boolean(expectedHost && originHost === expectedHost);
        } catch {
            return false;
        }
    }
    const requestedWith = headers['x-requested-with'] || headers['X-Requested-With'] || '';
    return requestedWith === 'XMLHttpRequest';
};

export const verifyMsg91AccessTokenNode = async (accessToken) => {
    const authKey = getConfiguredMsg91AuthKey();
    const token = String(accessToken || '').trim();
    if (!authKey) {
        return { mobile: null, status: 500, reason: 'OTP verification is not configured on the server (missing MSG91_AUTH_KEY).' };
    }
    if (!token) {
        return { mobile: null, status: 400, reason: 'accessToken is required.' };
    }
    let response;
    let rawBody = '';
    try {
        response = await fetch('https://control.msg91.com/api/v5/widget/verifyAccessToken', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'authkey': authKey,
            },
            body: JSON.stringify({ 'access-token': token }),
        });
        rawBody = await response.text();
    } catch {
        return { mobile: null, status: 502, reason: 'Could not reach MSG91 verification service.' };
    }
    let data = null;
    try {
        data = JSON.parse(rawBody);
    } catch {
        return { mobile: null, status: 401, reason: 'Invalid response from MSG91 verification service.' };
    }
    const isSuccess = response.ok && (data?.type === 'success' || data?.status === 'success');
    if (!isSuccess) {
        const providerMsg = typeof data?.message === 'string' ? data.message : '';
        if (providerMsg === 'AuthenticationFailure') {
            return {
                mobile: null,
                status: 401,
                reason: 'MSG91 rejected MSG91_AUTH_KEY (AuthenticationFailure). Check that Settings -> Secrets uses your MSG91 Authkey (not widget tokenAuth) and that IP Security is disabled or allows cloud requests.',
            };
        }
        const detail = providerMsg ? ` (${providerMsg})` : '';
        return { mobile: null, status: 401, reason: `OTP verification failed${detail}.` };
    }
    const rawIdentifier =
        typeof data.message === 'string'
            ? data.message
            : (data.data?.mobile || data.mobile || '');
    const mobile = normalizeCustomerMobile(rawIdentifier);
    if (mobile.length !== 10) {
        return { mobile: null, status: 401, reason: 'Verified OTP did not contain a valid 10-digit mobile number.' };
    }
    return { mobile, status: 200, reason: '' };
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

export async function insertOrdersInNeon(dbUrl, items) {
    const sql = neon(dbUrl);
    const list = Array.isArray(items) ? items : [items];
    if (list.length === 0) return [];

    const batchOrderId = String(list.find((i) => i.orderId)?.orderId || `ABE-${Date.now()}`).trim();
    const resolveMobile = (item) => String(item.userId || item.userMobile || '').replace(/\D/g, '').slice(-10) || '0000000000';

    const mobiles = [...new Set(list.map(resolveMobile))];
    for (const mobile of mobiles) {
        const sample = list.find((i) => resolveMobile(i) === mobile);
        const nameParts = String(sample?.userName || '').trim().split(/\s+/).filter(Boolean);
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
            const mobile = resolveMobile(item);
            const bookingDate = normalizeIsoDateOrNull(item.bookingDate);
            const bookingTime = item.bookingTime && String(item.bookingTime).trim() ? String(item.bookingTime).trim() : null;
            const hubId = item.hubId && String(item.hubId).trim() ? String(item.hubId).trim() : null;
            const addons = parseOrderAddons(item.itemAddons);
            const rawStatus = String(item.status || '').trim();
            const status = ALLOWED_ORDER_STATUSES.includes(rawStatus)
                ? rawStatus
                : (item.paymentMethod === 'Pay Online' ? 'Paid' : 'Placed');
            return txn`
                INSERT INTO orders (
                    order_id, user_mobile, user_name, order_date, total_amount,
                    payment_method, razorpay_payment_id, status, shipping_address,
                    service_types, item_name, item_thumbnail_src, item_quantity,
                    booking_date, booking_time, item_price, item_addons,
                    car_at_order_brand, car_at_order_model, car_at_order_version,
                    car_at_order_tag, car_at_order_reg_no, car_at_order_colour, hub_id
                ) VALUES (
                    ${String(item.orderId || batchOrderId).trim() || batchOrderId},
                    ${mobile},
                    ${String(item.userName || '')},
                    ${item.orderDate ? new Date(item.orderDate) : new Date()},
                    ${String(Number(item.totalAmount) || 0)},
                    ${String(item.paymentMethod || '')},
                    ${String(item.razorpayPaymentId || '')},
                    ${status},
                    ${String(item.shippingAddress || '')},
                    ${String(item.serviceTypes || '')},
                    ${String(item.itemName || '')},
                    ${String(item.itemThumbnailSrc || '')},
                    ${Math.max(1, Number(item.itemQuantity) || 1)},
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

// ── Customer Leads / Enquiries (Neon PostgreSQL + Preview Fallback) ──────────

const PREVIEW_ENQUIRIES_PATH = '/tmp/abigengine-preview-enquiries.json';
const MAX_PREVIEW_ENQUIRIES = 1000;
let neonEnquiriesTableEnsured = false;

export const getConfiguredCrmWebhookApiKey = () => {
    const cleaned = String(process.env.CRM_WEBHOOK_API_KEY || '')
        .trim()
        .replace(/^["']|["']$/g, '')
        .trim();
    if (!cleaned || isLikelyPlaceholderValue(cleaned)) return '';
    return cleaned;
};

async function ensureNeonEnquiriesTable(sql) {
    if (neonEnquiriesTableEnsured) return;
    try {
        await sql`
            CREATE TABLE IF NOT EXISTS enquiries (
                id bigserial PRIMARY KEY NOT NULL,
                created_at timestamp with time zone DEFAULT now() NOT NULL,
                name text NOT NULL,
                mobile text NOT NULL,
                car text,
                address text,
                service text,
                price text,
                status text DEFAULT 'Verified' NOT NULL
            )
        `;
        await sql`ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS price text`;
        await sql`ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS status text DEFAULT 'Verified' NOT NULL`;
        neonEnquiriesTableEnsured = true;
    } catch (err) {
        console.warn('[Neon] Could not ensure enquiries table:', err?.message || err);
    }
}

export function normalizeEnquiryPrice(rawPrice) {
    if (rawPrice === null || rawPrice === undefined) return '';
    if (typeof rawPrice === 'number') {
        return Number.isFinite(rawPrice) && rawPrice > 0 ? `₹${Math.round(rawPrice)}` : '';
    }
    const str = String(rawPrice).trim();
    if (!str) return '';
    const num = parseFloat(str.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(num) || num <= 0) return '';
    return `₹${Math.round(num)}`;
}

export function sanitizeEnquiryPayload(raw = {}) {
    const name = String(raw.name || '').trim().slice(0, 200);
    const mobile = String(raw.mobile || '').replace(/\D/g, '').slice(-10);
    const car = String(raw.car || '').trim().slice(0, 200);
    const address = String(raw.address || '').trim().slice(0, 400);
    const service = String(raw.service || '').trim().slice(0, 200);
    const price = normalizeEnquiryPrice(raw.price);
    const rawStatus = String(raw.status || '').trim().toLowerCase();
    const status = rawStatus === 'unverified' ? 'Unverified' : 'Verified';
    const rawId = Number(raw.enquiryId);
    const enquiryId = Number.isInteger(rawId) && rawId > 0 ? rawId : null;
    const skipCrmForward = Boolean(raw.skipCrmForward);
    const source = String(raw.source || '').trim().slice(0, 100) || 'Website';
    return { enquiryId, name, mobile, car, address, service, price, status, skipCrmForward, source };
}

export async function fetchEnquiriesFromNeon(dbUrl) {
    const sql = neon(dbUrl);
    await ensureNeonEnquiriesTable(sql);
    const rows = await sql`
        SELECT id, created_at AS "createdAt", name, mobile, car, address, service,
               COALESCE(price, '') AS price,
               COALESCE(NULLIF(status, ''), 'Verified') AS status
        FROM enquiries
        ORDER BY created_at DESC, id DESC
        LIMIT 500
    `;
    return rows;
}

export async function insertEnquiryInNeon(dbUrl, entry) {
    const clean = sanitizeEnquiryPayload(entry);
    const sql = neon(dbUrl);
    await ensureNeonEnquiriesTable(sql);

    if (clean.enquiryId) {
        const updated = await sql`
            UPDATE enquiries
            SET name = ${clean.name},
                car = ${clean.car},
                address = ${clean.address},
                service = ${clean.service},
                price = ${clean.price},
                status = ${clean.status}
            WHERE id = ${clean.enquiryId} AND mobile = ${clean.mobile}
            RETURNING id, created_at AS "createdAt", name, mobile, car, address, service, price, status
        `;
        if (updated[0]) return updated[0];
    }

    const rows = await sql`
        INSERT INTO enquiries (name, mobile, car, address, service, price, status)
        VALUES (${clean.name}, ${clean.mobile}, ${clean.car}, ${clean.address}, ${clean.service}, ${clean.price}, ${clean.status})
        RETURNING id, created_at AS "createdAt", name, mobile, car, address, service, price, status
    `;
    return rows[0] || {
        id: Date.now(),
        createdAt: new Date().toISOString(),
        name: clean.name,
        mobile: clean.mobile,
        car: clean.car,
        address: clean.address,
        service: clean.service,
        price: clean.price,
        status: clean.status,
    };
}

export async function readPreviewEnquiries() {
    try {
        const raw = await fs.readFile(PREVIEW_ENQUIRIES_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed.enquiries) ? parsed.enquiries : [];
        return list.map((item) => ({
            ...item,
            price: item.price || '',
            status: item.status || 'Verified',
        }));
    } catch {
        return [];
    }
}

export async function insertPreviewEnquiry(entry) {
    const clean = sanitizeEnquiryPayload(entry);
    const enquiries = await readPreviewEnquiries();

    if (clean.enquiryId) {
        const idx = enquiries.findIndex((item) => Number(item.id) === clean.enquiryId && item.mobile === clean.mobile);
        if (idx >= 0) {
            enquiries[idx] = {
                ...enquiries[idx],
                name: clean.name,
                car: clean.car,
                address: clean.address,
                service: clean.service,
                price: clean.price,
                status: clean.status,
            };
            const dir = path.dirname(PREVIEW_ENQUIRIES_PATH);
            await fs.mkdir(dir, { recursive: true });
            const tmpPath = `${PREVIEW_ENQUIRIES_PATH}.tmp.${process.pid}`;
            await fs.writeFile(tmpPath, JSON.stringify({ enquiries }), 'utf8');
            await fs.rename(tmpPath, PREVIEW_ENQUIRIES_PATH);
            return enquiries[idx];
        }
    }

    const record = {
        id: Date.now(),
        createdAt: new Date().toISOString(),
        name: clean.name,
        mobile: clean.mobile,
        car: clean.car,
        address: clean.address,
        service: clean.service,
        price: clean.price,
        status: clean.status,
    };
    enquiries.unshift(record);
    const trimmed = enquiries.slice(0, MAX_PREVIEW_ENQUIRIES);
    const dir = path.dirname(PREVIEW_ENQUIRIES_PATH);
    await fs.mkdir(dir, { recursive: true });
    const tmpPath = `${PREVIEW_ENQUIRIES_PATH}.tmp.${process.pid}`;
    await fs.writeFile(tmpPath, JSON.stringify({ enquiries: trimmed }), 'utf8');
    await fs.rename(tmpPath, PREVIEW_ENQUIRIES_PATH);
    return record;
}

// ── Car Database (Neon PostgreSQL + Preview Fallback) ────────────────────────

const PREVIEW_CAR_DB_PATH = '/tmp/abigengine-preview-car-db.json';

const sortBrandsForDisplay = (brands = []) =>
    [...brands].sort((a, b) => {
        const aOrder = a.sortOrder !== null && a.sortOrder !== undefined ? Number(a.sortOrder) : null;
        const bOrder = b.sortOrder !== null && b.sortOrder !== undefined ? Number(b.sortOrder) : null;
        if (aOrder !== null && bOrder !== null && aOrder !== bOrder) return aOrder - bOrder;
        if (aOrder !== null && bOrder === null) return -1;
        if (aOrder === null && bOrder !== null) return 1;
        return String(a.name || '').localeCompare(String(b.name || ''));
    });

export function buildCarDataTreeFromTables(brandRows = [], modelRows = [], variantRows = []) {
    const sortedBrands = sortBrandsForDisplay(brandRows);
    const modelsByBrand = new Map();
    modelRows.forEach((m) => {
        if (!modelsByBrand.has(m.brandId)) modelsByBrand.set(m.brandId, []);
        modelsByBrand.get(m.brandId).push(m);
    });
    const variantsByModel = new Map();
    variantRows.forEach((v) => {
        if (!variantsByModel.has(v.modelId)) variantsByModel.set(v.modelId, []);
        variantsByModel.get(v.modelId).push(v);
    });

    return sortedBrands.map((b) => ({
        name: b.name,
        logo: b.logo || '',
        models: Object.fromEntries(
            (modelsByBrand.get(b.id) || [])
                .sort((a, c) => String(a.name || '').localeCompare(String(c.name || '')))
                .map((m) => [
                    m.name,
                    {
                        image: m.image || '',
                        variants: Object.fromEntries(
                            (variantsByModel.get(m.id) || [])
                                .sort((a, c) => String(a.version || '').localeCompare(String(c.version || '')))
                                .map((v) => [
                                    v.version,
                                    {
                                        version: v.version,
                                        year_range: v.yearRange || '',
                                        fuel_type: v.fuelType || '',
                                        tag: v.tag || '',
                                        front_tyres: {
                                            full_spec: v.frontTyresSpec || '',
                                            width: v.frontTyresWidth || '',
                                            profile: v.frontTyresProfile || '',
                                            radius: v.frontTyresRadius || '',
                                        },
                                        rear_tyres: {
                                            full_spec: v.rearTyresSpec || '',
                                            width: v.rearTyresWidth || '',
                                            profile: v.rearTyresProfile || '',
                                            radius: v.rearTyresRadius || '',
                                        },
                                    },
                                ])
                        ),
                    },
                ])
        ),
    }));
}

const mapCarBrandRow = (r) => ({
    id: Number(r.id),
    name: r.name || '',
    logo: r.logo || '',
    sortOrder: r.sort_order !== null && r.sort_order !== undefined ? Number(r.sort_order) : null,
});

const mapCarModelRow = (r) => ({
    id: Number(r.id),
    brandId: Number(r.brand_id),
    name: r.name || '',
    image: r.image || '',
});

const mapCarVariantRow = (r) => ({
    id: Number(r.id),
    modelId: Number(r.model_id),
    version: r.version || '',
    yearRange: r.year_range || '',
    fuelType: r.fuel_type || '',
    tag: r.tag || '',
    frontTyresSpec: r.front_tyres_spec || '',
    frontTyresWidth: r.front_tyres_width || '',
    frontTyresProfile: r.front_tyres_profile || '',
    frontTyresRadius: r.front_tyres_radius || '',
    rearTyresSpec: r.rear_tyres_spec || '',
    rearTyresWidth: r.rear_tyres_width || '',
    rearTyresProfile: r.rear_tyres_profile || '',
    rearTyresRadius: r.rear_tyres_radius || '',
});

const ensuredCarSchemaUrls = new Set();
async function ensureCarTablesInNeon(sql, dbUrl) {
    if (ensuredCarSchemaUrls.has(dbUrl)) return;
    await sql`
        CREATE TABLE IF NOT EXISTS car_brands (
            id BIGSERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            logo TEXT NOT NULL DEFAULT '',
            sort_order INTEGER
        )
    `;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_car_brands_name ON car_brands (name)`;
    await sql`
        CREATE TABLE IF NOT EXISTS car_models (
            id BIGSERIAL PRIMARY KEY,
            brand_id BIGINT NOT NULL REFERENCES car_brands(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            image TEXT NOT NULL DEFAULT ''
        )
    `;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_car_models_brand_name ON car_models (brand_id, name)`;
    await sql`
        CREATE TABLE IF NOT EXISTS car_variants (
            id BIGSERIAL PRIMARY KEY,
            model_id BIGINT NOT NULL REFERENCES car_models(id) ON DELETE CASCADE,
            version TEXT NOT NULL,
            year_range TEXT NOT NULL DEFAULT '',
            fuel_type TEXT NOT NULL DEFAULT '',
            tag TEXT NOT NULL DEFAULT '',
            front_tyres_spec TEXT NOT NULL DEFAULT '',
            front_tyres_width TEXT NOT NULL DEFAULT '',
            front_tyres_profile TEXT NOT NULL DEFAULT '',
            front_tyres_radius TEXT NOT NULL DEFAULT '',
            rear_tyres_spec TEXT NOT NULL DEFAULT '',
            rear_tyres_width TEXT NOT NULL DEFAULT '',
            rear_tyres_profile TEXT NOT NULL DEFAULT '',
            rear_tyres_radius TEXT NOT NULL DEFAULT ''
        )
    `;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_car_variants_model_version ON car_variants (model_id, version)`;
    ensuredCarSchemaUrls.add(dbUrl);
}

export async function fetchCarBrandsFromNeon(dbUrl) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const rows = await sql`
        SELECT id, name, logo, sort_order
        FROM car_brands
        ORDER BY sort_order ASC NULLS LAST, name ASC
    `;
    return rows.map(mapCarBrandRow);
}

export async function fetchCarModelsFromNeon(dbUrl) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const rows = await sql`
        SELECT id, brand_id, name, image
        FROM car_models
        ORDER BY name ASC
    `;
    return rows.map(mapCarModelRow);
}

export async function fetchCarVariantsFromNeon(dbUrl) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const rows = await sql`
        SELECT id, model_id, version, year_range, fuel_type, tag,
               front_tyres_spec, front_tyres_width, front_tyres_profile, front_tyres_radius,
               rear_tyres_spec, rear_tyres_width, rear_tyres_profile, rear_tyres_radius
        FROM car_variants
        ORDER BY version ASC
    `;
    return rows.map(mapCarVariantRow);
}

export async function fetchCarDataFromNeon(dbUrl) {
    const [brands, models, variants] = await Promise.all([
        fetchCarBrandsFromNeon(dbUrl),
        fetchCarModelsFromNeon(dbUrl),
        fetchCarVariantsFromNeon(dbUrl),
    ]);
    return buildCarDataTreeFromTables(brands, models, variants);
}

export async function saveCarBrandInNeon(dbUrl, body = {}, id = null) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const name = String(body.name || '').trim();
    const logo = String(body.logo || '').trim();
    const hasSortOrder = body.sortOrder !== undefined;
    const sortOrder = !hasSortOrder || body.sortOrder === null || body.sortOrder === '' || !Number.isFinite(Number(body.sortOrder))
        ? null
        : Math.trunc(Number(body.sortOrder));

    if (id) {
        const rows = hasSortOrder
            ? await sql`
                UPDATE car_brands
                SET name = ${name}, logo = ${logo}, sort_order = ${sortOrder}
                WHERE id = ${Number(id)}
                RETURNING id
              `
            : await sql`
                UPDATE car_brands
                SET name = ${name}, logo = ${logo}
                WHERE id = ${Number(id)}
                RETURNING id
              `;
        return rows[0] ? Number(rows[0].id) : null;
    }

    const rows = await sql`
        INSERT INTO car_brands (name, logo, sort_order)
        VALUES (${name}, ${logo}, ${sortOrder})
        RETURNING id
    `;
    return rows[0] ? Number(rows[0].id) : null;
}

export async function deleteCarBrandInNeon(dbUrl, id) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const rows = await sql`DELETE FROM car_brands WHERE id = ${Number(id)} RETURNING id`;
    return rows.length > 0;
}

export async function saveCarModelInNeon(dbUrl, body = {}, id = null) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const brandId = Number(body.brandId);
    const name = String(body.name || '').trim();
    const image = String(body.image || '').trim();
    if (id) {
        const rows = await sql`
            UPDATE car_models
            SET brand_id = ${brandId}, name = ${name}, image = ${image}
            WHERE id = ${Number(id)}
            RETURNING id
        `;
        return rows[0] ? Number(rows[0].id) : null;
    }
    const rows = await sql`
        INSERT INTO car_models (brand_id, name, image)
        VALUES (${brandId}, ${name}, ${image})
        RETURNING id
    `;
    return rows[0] ? Number(rows[0].id) : null;
}

export async function deleteCarModelInNeon(dbUrl, id) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const rows = await sql`DELETE FROM car_models WHERE id = ${Number(id)} RETURNING id`;
    return rows.length > 0;
}

export async function saveCarVariantInNeon(dbUrl, body = {}, id = null) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const modelId = Number(body.modelId);
    const version = String(body.version || '').trim();
    const yearRange = String(body.yearRange || '').trim();
    const fuelType = String(body.fuelType || '').trim();
    const tag = String(body.tag || '').trim();
    const frontSpec = String(body.front_tyres?.full_spec ?? body.frontTyresSpec ?? '').trim();
    const frontWidth = String(body.front_tyres?.width ?? body.frontTyresWidth ?? '').trim();
    const frontProfile = String(body.front_tyres?.profile ?? body.frontTyresProfile ?? '').trim();
    const frontRadius = String(body.front_tyres?.radius ?? body.frontTyresRadius ?? '').trim();
    const rearSpec = String(body.rear_tyres?.full_spec ?? body.rearTyresSpec ?? '').trim();
    const rearWidth = String(body.rear_tyres?.width ?? body.rearTyresWidth ?? '').trim();
    const rearProfile = String(body.rear_tyres?.profile ?? body.rearTyresProfile ?? '').trim();
    const rearRadius = String(body.rear_tyres?.radius ?? body.rearTyresRadius ?? '').trim();

    if (id) {
        const rows = await sql`
            UPDATE car_variants
            SET model_id = ${modelId}, version = ${version}, year_range = ${yearRange},
                fuel_type = ${fuelType}, tag = ${tag},
                front_tyres_spec = ${frontSpec}, front_tyres_width = ${frontWidth},
                front_tyres_profile = ${frontProfile}, front_tyres_radius = ${frontRadius},
                rear_tyres_spec = ${rearSpec}, rear_tyres_width = ${rearWidth},
                rear_tyres_profile = ${rearProfile}, rear_tyres_radius = ${rearRadius}
            WHERE id = ${Number(id)}
            RETURNING id
        `;
        return rows[0] ? Number(rows[0].id) : null;
    }

    const rows = await sql`
        INSERT INTO car_variants (
            model_id, version, year_range, fuel_type, tag,
            front_tyres_spec, front_tyres_width, front_tyres_profile, front_tyres_radius,
            rear_tyres_spec, rear_tyres_width, rear_tyres_profile, rear_tyres_radius
        ) VALUES (
            ${modelId}, ${version}, ${yearRange}, ${fuelType}, ${tag},
            ${frontSpec}, ${frontWidth}, ${frontProfile}, ${frontRadius},
            ${rearSpec}, ${rearWidth}, ${rearProfile}, ${rearRadius}
        )
        RETURNING id
    `;
    return rows[0] ? Number(rows[0].id) : null;
}

export async function deleteCarVariantInNeon(dbUrl, id) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const rows = await sql`DELETE FROM car_variants WHERE id = ${Number(id)} RETURNING id`;
    return rows.length > 0;
}

export async function bulkUpsertCarDatabaseInNeon(dbUrl, entries = []) {
    const sql = neon(dbUrl);
    await ensureCarTablesInNeon(sql, dbUrl);
    const [existingBrands, existingModels, existingVariants] = await Promise.all([
        fetchCarBrandsFromNeon(dbUrl),
        fetchCarModelsFromNeon(dbUrl),
        fetchCarVariantsFromNeon(dbUrl),
    ]);

    const brandByLowerName = new Map();
    for (const b of existingBrands) {
        const bKey = String(b.name || '').trim().toLowerCase();
        if (bKey) brandByLowerName.set(bKey, { ...b });
    }

    const modelByKey = new Map();
    for (const m of existingModels) {
        const mKey = `${m.brandId}::${String(m.name || '').trim().toLowerCase()}`;
        modelByKey.set(mKey, { ...m });
    }

    const variantByKey = new Map();
    for (const v of existingVariants) {
        const vKey = `${v.modelId}::${String(v.version || '').trim().toLowerCase()}`;
        variantByKey.set(vKey, { ...v });
    }

    // 1. Coalesce brands in memory & batch-insert new brands
    const desiredBrands = new Map();
    for (const entry of entries) {
        const bName = String(entry.brand || '').trim();
        if (!bName) continue;
        const bKey = bName.toLowerCase();
        const prev = desiredBrands.get(bKey) || { name: bName, logo: '', sortOrder: null };
        desiredBrands.set(bKey, {
            name: prev.name || bName,
            logo: entry.brandLogo ? String(entry.brandLogo) : prev.logo,
            sortOrder: (entry.sortOrder !== null && entry.sortOrder !== undefined) ? Number(entry.sortOrder) : prev.sortOrder,
        });
    }

    const newBrandsToInsert = [];
    const brandsToUpdate = [];
    for (const [bKey, bSpec] of desiredBrands.entries()) {
        const existing = brandByLowerName.get(bKey);
        if (!existing) {
            newBrandsToInsert.push({ bKey, ...bSpec });
        } else {
            const nextLogo = bSpec.logo || existing.logo;
            const nextSort = (bSpec.sortOrder !== null && bSpec.sortOrder !== undefined) ? bSpec.sortOrder : existing.sortOrder;
            if (nextLogo !== existing.logo || nextSort !== existing.sortOrder) {
                existing.logo = nextLogo || '';
                existing.sortOrder = nextSort;
                brandsToUpdate.push({ id: existing.id, logo: existing.logo, sortOrder: existing.sortOrder });
            }
        }
    }

    let brandsCreated = 0;
    if (newBrandsToInsert.length > 0) {
        const payload = JSON.stringify(newBrandsToInsert.map((b) => ({
            name: b.name,
            logo: b.logo || '',
            sortOrder: b.sortOrder ?? null,
        })));
        const inserted = await sql`
            INSERT INTO car_brands (name, logo, sort_order)
            SELECT x.name, COALESCE(x.logo, ''), x."sortOrder"
            FROM jsonb_to_recordset(${payload}::jsonb)
              AS x(name text, logo text, "sortOrder" int)
            ON CONFLICT (name) DO UPDATE SET
                logo = CASE WHEN EXCLUDED.logo <> '' THEN EXCLUDED.logo ELSE car_brands.logo END,
                sort_order = COALESCE(EXCLUDED.sort_order, car_brands.sort_order)
            RETURNING id, name, logo, sort_order
        `;
        for (const row of inserted) {
            const mapped = mapCarBrandRow(row);
            brandByLowerName.set(String(mapped.name || '').trim().toLowerCase(), mapped);
        }
        brandsCreated = inserted.length;
    }

    for (const upd of brandsToUpdate) {
        await sql`UPDATE car_brands SET logo = ${upd.logo}, sort_order = ${upd.sortOrder} WHERE id = ${upd.id}`;
    }

    // 2. Coalesce models in memory & batch-insert new models
    const desiredModels = new Map();
    for (const entry of entries) {
        const bKey = String(entry.brand || '').trim().toLowerCase();
        const mName = String(entry.model || '').trim();
        if (!bKey || !mName) continue;
        const brandObj = brandByLowerName.get(bKey);
        if (!brandObj) continue;
        const mKey = `${brandObj.id}::${mName.toLowerCase()}`;
        const prev = desiredModels.get(mKey) || { brandId: brandObj.id, name: mName, image: '' };
        desiredModels.set(mKey, {
            brandId: brandObj.id,
            name: prev.name || mName,
            image: entry.modelImage ? String(entry.modelImage) : prev.image,
        });
    }

    const newModelsToInsert = [];
    const modelsToUpdate = [];
    for (const [mKey, mSpec] of desiredModels.entries()) {
        const existing = modelByKey.get(mKey);
        if (!existing) {
            newModelsToInsert.push({ mKey, ...mSpec });
        } else {
            const nextImage = mSpec.image || existing.image;
            if (nextImage !== existing.image) {
                existing.image = nextImage || '';
                modelsToUpdate.push({ id: existing.id, image: existing.image });
            }
        }
    }

    let modelsCreated = 0;
    if (newModelsToInsert.length > 0) {
        const payload = JSON.stringify(newModelsToInsert.map((m) => ({
            brandId: Number(m.brandId),
            name: m.name,
            image: m.image || '',
        })));
        const inserted = await sql`
            INSERT INTO car_models (brand_id, name, image)
            SELECT x."brandId", x.name, COALESCE(x.image, '')
            FROM jsonb_to_recordset(${payload}::jsonb)
              AS x("brandId" bigint, name text, image text)
            ON CONFLICT (brand_id, name) DO UPDATE SET
                image = CASE WHEN EXCLUDED.image <> '' THEN EXCLUDED.image ELSE car_models.image END
            RETURNING id, brand_id, name, image
        `;
        for (const row of inserted) {
            const mapped = mapCarModelRow(row);
            modelByKey.set(`${mapped.brandId}::${String(mapped.name || '').trim().toLowerCase()}`, mapped);
        }
        modelsCreated = inserted.length;
    }

    for (const upd of modelsToUpdate) {
        await sql`UPDATE car_models SET image = ${upd.image} WHERE id = ${upd.id}`;
    }

    // 3. Coalesce variants in memory (later row wins on duplicates) & batch-insert / update
    const desiredVariants = new Map();
    for (const entry of entries) {
        const bKey = String(entry.brand || '').trim().toLowerCase();
        const mName = String(entry.model || '').trim();
        const vName = String(entry.version || '').trim();
        if (!bKey || !mName || !vName) continue;
        const brandObj = brandByLowerName.get(bKey);
        const modelObj = brandObj ? modelByKey.get(`${brandObj.id}::${mName.toLowerCase()}`) : null;
        if (!modelObj) continue;
        const vKey = `${modelObj.id}::${vName.toLowerCase()}`;
        const prev = desiredVariants.get(vKey);
        desiredVariants.set(vKey, {
            modelId: modelObj.id,
            version: prev?.version || vName,
            yearRange: entry.yearRange || prev?.yearRange || '',
            fuelType: entry.fuelType || prev?.fuelType || '',
            tag: entry.tag || prev?.tag || '',
            frontTyresSpec: entry.frontTyresSpec || prev?.frontTyresSpec || '',
            frontTyresWidth: entry.frontTyresWidth || prev?.frontTyresWidth || '',
            frontTyresProfile: entry.frontTyresProfile || prev?.frontTyresProfile || '',
            frontTyresRadius: entry.frontTyresRadius || prev?.frontTyresRadius || '',
            rearTyresSpec: entry.rearTyresSpec || prev?.rearTyresSpec || '',
            rearTyresWidth: entry.rearTyresWidth || prev?.rearTyresWidth || '',
            rearTyresProfile: entry.rearTyresProfile || prev?.rearTyresProfile || '',
            rearTyresRadius: entry.rearTyresRadius || prev?.rearTyresRadius || '',
        });
    }

    const newVariantsToInsert = [];
    const variantsToUpdate = [];
    for (const [vKey, vSpec] of desiredVariants.entries()) {
        const existingVariant = variantByKey.get(vKey);
        if (!existingVariant) {
            newVariantsToInsert.push(vSpec);
        } else {
            const merged = {
                ...existingVariant,
                yearRange: vSpec.yearRange || existingVariant.yearRange || '',
                fuelType: vSpec.fuelType || existingVariant.fuelType || '',
                tag: vSpec.tag || existingVariant.tag || '',
                frontTyresSpec: vSpec.frontTyresSpec || existingVariant.frontTyresSpec || '',
                frontTyresWidth: vSpec.frontTyresWidth || existingVariant.frontTyresWidth || '',
                frontTyresProfile: vSpec.frontTyresProfile || existingVariant.frontTyresProfile || '',
                frontTyresRadius: vSpec.frontTyresRadius || existingVariant.frontTyresRadius || '',
                rearTyresSpec: vSpec.rearTyresSpec || existingVariant.rearTyresSpec || '',
                rearTyresWidth: vSpec.rearTyresWidth || existingVariant.rearTyresWidth || '',
                rearTyresProfile: vSpec.rearTyresProfile || existingVariant.rearTyresProfile || '',
                rearTyresRadius: vSpec.rearTyresRadius || existingVariant.rearTyresRadius || '',
            };
            variantByKey.set(vKey, merged);
            variantsToUpdate.push(merged);
        }
    }

    let variantsCreated = 0;
    if (newVariantsToInsert.length > 0) {
        const payload = JSON.stringify(newVariantsToInsert.map((v) => ({
            modelId: Number(v.modelId),
            version: v.version,
            yearRange: v.yearRange || '',
            fuelType: v.fuelType || '',
            tag: v.tag || '',
            frontTyresSpec: v.frontTyresSpec || '',
            frontTyresWidth: v.frontTyresWidth || '',
            frontTyresProfile: v.frontTyresProfile || '',
            frontTyresRadius: v.frontTyresRadius || '',
            rearTyresSpec: v.rearTyresSpec || '',
            rearTyresWidth: v.rearTyresWidth || '',
            rearTyresProfile: v.rearTyresProfile || '',
            rearTyresRadius: v.rearTyresRadius || '',
        })));
        const inserted = await sql`
            INSERT INTO car_variants (
                model_id, version, year_range, fuel_type, tag,
                front_tyres_spec, front_tyres_width, front_tyres_profile, front_tyres_radius,
                rear_tyres_spec, rear_tyres_width, rear_tyres_profile, rear_tyres_radius
            )
            SELECT
                x."modelId",
                x.version,
                COALESCE(x."yearRange", ''),
                COALESCE(x."fuelType", ''),
                COALESCE(x.tag, ''),
                COALESCE(x."frontTyresSpec", ''),
                COALESCE(x."frontTyresWidth", ''),
                COALESCE(x."frontTyresProfile", ''),
                COALESCE(x."frontTyresRadius", ''),
                COALESCE(x."rearTyresSpec", ''),
                COALESCE(x."rearTyresWidth", ''),
                COALESCE(x."rearTyresProfile", ''),
                COALESCE(x."rearTyresRadius", '')
            FROM jsonb_to_recordset(${payload}::jsonb) AS x(
                "modelId" bigint,
                version text,
                "yearRange" text,
                "fuelType" text,
                tag text,
                "frontTyresSpec" text,
                "frontTyresWidth" text,
                "frontTyresProfile" text,
                "frontTyresRadius" text,
                "rearTyresSpec" text,
                "rearTyresWidth" text,
                "rearTyresProfile" text,
                "rearTyresRadius" text
            )
            ON CONFLICT (model_id, version) DO UPDATE SET
                year_range = CASE WHEN EXCLUDED.year_range <> '' THEN EXCLUDED.year_range ELSE car_variants.year_range END,
                fuel_type = CASE WHEN EXCLUDED.fuel_type <> '' THEN EXCLUDED.fuel_type ELSE car_variants.fuel_type END,
                tag = CASE WHEN EXCLUDED.tag <> '' THEN EXCLUDED.tag ELSE car_variants.tag END,
                front_tyres_spec = CASE WHEN EXCLUDED.front_tyres_spec <> '' THEN EXCLUDED.front_tyres_spec ELSE car_variants.front_tyres_spec END,
                front_tyres_width = CASE WHEN EXCLUDED.front_tyres_width <> '' THEN EXCLUDED.front_tyres_width ELSE car_variants.front_tyres_width END,
                front_tyres_profile = CASE WHEN EXCLUDED.front_tyres_profile <> '' THEN EXCLUDED.front_tyres_profile ELSE car_variants.front_tyres_profile END,
                front_tyres_radius = CASE WHEN EXCLUDED.front_tyres_radius <> '' THEN EXCLUDED.front_tyres_radius ELSE car_variants.front_tyres_radius END,
                rear_tyres_spec = CASE WHEN EXCLUDED.rear_tyres_spec <> '' THEN EXCLUDED.rear_tyres_spec ELSE car_variants.rear_tyres_spec END,
                rear_tyres_width = CASE WHEN EXCLUDED.rear_tyres_width <> '' THEN EXCLUDED.rear_tyres_width ELSE car_variants.rear_tyres_width END,
                rear_tyres_profile = CASE WHEN EXCLUDED.rear_tyres_profile <> '' THEN EXCLUDED.rear_tyres_profile ELSE car_variants.rear_tyres_profile END,
                rear_tyres_radius = CASE WHEN EXCLUDED.rear_tyres_radius <> '' THEN EXCLUDED.rear_tyres_radius ELSE car_variants.rear_tyres_radius END
            RETURNING id
        `;
        variantsCreated = inserted.length;
    }

    if (variantsToUpdate.length > 0) {
        const payload = JSON.stringify(variantsToUpdate.map((v) => ({
            id: Number(v.id),
            yearRange: v.yearRange || '',
            fuelType: v.fuelType || '',
            tag: v.tag || '',
            frontTyresSpec: v.frontTyresSpec || '',
            frontTyresWidth: v.frontTyresWidth || '',
            frontTyresProfile: v.frontTyresProfile || '',
            frontTyresRadius: v.frontTyresRadius || '',
            rearTyresSpec: v.rearTyresSpec || '',
            rearTyresWidth: v.rearTyresWidth || '',
            rearTyresProfile: v.rearTyresProfile || '',
            rearTyresRadius: v.rearTyresRadius || '',
        })));
        await sql`
            UPDATE car_variants AS cv
            SET
                year_range = COALESCE(u."yearRange", ''),
                fuel_type = COALESCE(u."fuelType", ''),
                tag = COALESCE(u.tag, ''),
                front_tyres_spec = COALESCE(u."frontTyresSpec", ''),
                front_tyres_width = COALESCE(u."frontTyresWidth", ''),
                front_tyres_profile = COALESCE(u."frontTyresProfile", ''),
                front_tyres_radius = COALESCE(u."frontTyresRadius", ''),
                rear_tyres_spec = COALESCE(u."rearTyresSpec", ''),
                rear_tyres_width = COALESCE(u."rearTyresWidth", ''),
                rear_tyres_profile = COALESCE(u."rearTyresProfile", ''),
                rear_tyres_radius = COALESCE(u."rearTyresRadius", '')
            FROM jsonb_to_recordset(${payload}::jsonb) AS u(
                id bigint,
                "yearRange" text,
                "fuelType" text,
                tag text,
                "frontTyresSpec" text,
                "frontTyresWidth" text,
                "frontTyresProfile" text,
                "frontTyresRadius" text,
                "rearTyresSpec" text,
                "rearTyresWidth" text,
                "rearTyresProfile" text,
                "rearTyresRadius" text
            )
            WHERE cv.id = u.id
        `;
    }

    return {
        brandsCreated,
        brandsUpdated: brandsToUpdate.length,
        modelsCreated,
        modelsUpdated: modelsToUpdate.length,
        variantsCreated,
        variantsUpdated: variantsToUpdate.length,
        totalProcessed: entries.length,
    };
}

const seedPreviewTablesFromCarData = (carData = []) => {
    const carBrands = [];
    const carModels = [];
    const carVariants = [];
    let brandSeq = 1;
    let modelSeq = 1;
    let variantSeq = 1;

    for (const b of (Array.isArray(carData) ? carData : [])) {
        if (!b?.name) continue;
        const brandId = brandSeq++;
        carBrands.push({
            id: brandId,
            name: String(b.name).trim(),
            logo: String(b.logo || ''),
            sortOrder: b.sortOrder !== undefined && b.sortOrder !== null ? Number(b.sortOrder) : null,
        });
        const modelsObj = b.models && typeof b.models === 'object' ? b.models : {};
        for (const [modelName, modelInfo] of Object.entries(modelsObj)) {
            const modelId = modelSeq++;
            carModels.push({
                id: modelId,
                brandId,
                name: String(modelName).trim(),
                image: String(modelInfo?.image || ''),
            });
            const variantsObj = modelInfo?.variants && typeof modelInfo.variants === 'object' ? modelInfo.variants : {};
            for (const [verName, verInfo] of Object.entries(variantsObj)) {
                const version = String(verInfo?.version || verName || '').trim();
                if (!version) continue;
                carVariants.push({
                    id: variantSeq++,
                    modelId,
                    version,
                    yearRange: String(verInfo?.year_range || ''),
                    fuelType: String(verInfo?.fuel_type || ''),
                    tag: String(verInfo?.tag || ''),
                    frontTyresSpec: String(verInfo?.front_tyres?.full_spec || ''),
                    frontTyresWidth: String(verInfo?.front_tyres?.width || ''),
                    frontTyresProfile: String(verInfo?.front_tyres?.profile || ''),
                    frontTyresRadius: String(verInfo?.front_tyres?.radius || ''),
                    rearTyresSpec: String(verInfo?.rear_tyres?.full_spec || ''),
                    rearTyresWidth: String(verInfo?.rear_tyres?.width || ''),
                    rearTyresProfile: String(verInfo?.rear_tyres?.profile || ''),
                    rearTyresRadius: String(verInfo?.rear_tyres?.radius || ''),
                });
            }
        }
    }

    return {
        carBrands,
        carModels,
        carVariants,
        nextBrandId: brandSeq,
        nextModelId: modelSeq,
        nextVariantId: variantSeq,
    };
};

export async function readPreviewCarDb(seedCarDataFn = null) {
    try {
        const raw = await fs.readFile(PREVIEW_CAR_DB_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.carBrands)) {
            return {
                carBrands: parsed.carBrands,
                carModels: Array.isArray(parsed.carModels) ? parsed.carModels : [],
                carVariants: Array.isArray(parsed.carVariants) ? parsed.carVariants : [],
                nextBrandId: Number(parsed.nextBrandId) || (parsed.carBrands.length + 1),
                nextModelId: Number(parsed.nextModelId) || ((parsed.carModels?.length || 0) + 1),
                nextVariantId: Number(parsed.nextVariantId) || ((parsed.carVariants?.length || 0) + 1),
            };
        }
    } catch {
        // Initialize from seedCarDataFn below
    }

    if (typeof seedCarDataFn === 'function') {
        try {
            const seedData = await seedCarDataFn();
            if (Array.isArray(seedData) && seedData.length > 0) {
                const seeded = seedPreviewTablesFromCarData(seedData);
                await writePreviewCarDb(seeded);
                return seeded;
            }
        } catch {
            // Fall through to empty preview car db
        }
    }

    return { carBrands: [], carModels: [], carVariants: [], nextBrandId: 1, nextModelId: 1, nextVariantId: 1 };
}

export async function writePreviewCarDb(store) {
    const dir = path.dirname(PREVIEW_CAR_DB_PATH);
    await fs.mkdir(dir, { recursive: true });
    const payload = JSON.stringify({
        carBrands: store.carBrands || [],
        carModels: store.carModels || [],
        carVariants: store.carVariants || [],
        nextBrandId: Number(store.nextBrandId) || 1,
        nextModelId: Number(store.nextModelId) || 1,
        nextVariantId: Number(store.nextVariantId) || 1,
    });
    const tmpPath = `${PREVIEW_CAR_DB_PATH}.tmp.${process.pid}`;
    await fs.writeFile(tmpPath, payload, 'utf8');
    await fs.rename(tmpPath, PREVIEW_CAR_DB_PATH);
}

export async function savePreviewCarBrand(body = {}, id = null, seedFn = null) {
    const store = await readPreviewCarDb(seedFn);
    const hasSortOrder = body.sortOrder !== undefined;
    const sortOrder = !hasSortOrder || body.sortOrder === null || body.sortOrder === '' || !Number.isFinite(Number(body.sortOrder))
        ? null
        : Math.trunc(Number(body.sortOrder));
    if (id) {
        const idx = store.carBrands.findIndex((b) => Number(b.id) === Number(id));
        if (idx === -1) return null;
        store.carBrands[idx] = {
            ...store.carBrands[idx],
            name: String(body.name || '').trim(),
            logo: String(body.logo || '').trim(),
            ...(hasSortOrder ? { sortOrder } : {}),
        };
        await writePreviewCarDb(store);
        return store.carBrands[idx].id;
    }
    const newId = store.nextBrandId++;
    store.carBrands.push({
        id: newId,
        name: String(body.name || '').trim(),
        logo: String(body.logo || '').trim(),
        sortOrder,
    });
    await writePreviewCarDb(store);
    return newId;
}

export async function deletePreviewCarBrand(id, seedFn = null) {
    const store = await readPreviewCarDb(seedFn);
    const before = store.carBrands.length;
    store.carBrands = store.carBrands.filter((b) => Number(b.id) !== Number(id));
    if (store.carBrands.length === before) return false;
    const removedModelIds = new Set(
        store.carModels.filter((m) => Number(m.brandId) === Number(id)).map((m) => Number(m.id))
    );
    store.carModels = store.carModels.filter((m) => Number(m.brandId) !== Number(id));
    store.carVariants = store.carVariants.filter((v) => !removedModelIds.has(Number(v.modelId)));
    await writePreviewCarDb(store);
    return true;
}

export async function savePreviewCarModel(body = {}, id = null, seedFn = null) {
    const store = await readPreviewCarDb(seedFn);
    if (id) {
        const idx = store.carModels.findIndex((m) => Number(m.id) === Number(id));
        if (idx === -1) return null;
        store.carModels[idx] = {
            ...store.carModels[idx],
            brandId: Number(body.brandId),
            name: String(body.name || '').trim(),
            image: String(body.image || '').trim(),
        };
        await writePreviewCarDb(store);
        return store.carModels[idx].id;
    }
    const newId = store.nextModelId++;
    store.carModels.push({
        id: newId,
        brandId: Number(body.brandId),
        name: String(body.name || '').trim(),
        image: String(body.image || '').trim(),
    });
    await writePreviewCarDb(store);
    return newId;
}

export async function deletePreviewCarModel(id, seedFn = null) {
    const store = await readPreviewCarDb(seedFn);
    const before = store.carModels.length;
    store.carModels = store.carModels.filter((m) => Number(m.id) !== Number(id));
    if (store.carModels.length === before) return false;
    store.carVariants = store.carVariants.filter((v) => Number(v.modelId) !== Number(id));
    await writePreviewCarDb(store);
    return true;
}

export async function savePreviewCarVariant(body = {}, id = null, seedFn = null) {
    const store = await readPreviewCarDb(seedFn);
    const nextFields = {
        modelId: Number(body.modelId),
        version: String(body.version || '').trim(),
        yearRange: String(body.yearRange || '').trim(),
        fuelType: String(body.fuelType || '').trim(),
        tag: String(body.tag || '').trim(),
        frontTyresSpec: String(body.front_tyres?.full_spec || '').trim(),
        frontTyresWidth: String(body.front_tyres?.width || '').trim(),
        frontTyresProfile: String(body.front_tyres?.profile || '').trim(),
        frontTyresRadius: String(body.front_tyres?.radius || '').trim(),
        rearTyresSpec: String(body.rear_tyres?.full_spec || '').trim(),
        rearTyresWidth: String(body.rear_tyres?.width || '').trim(),
        rearTyresProfile: String(body.rear_tyres?.profile || '').trim(),
        rearTyresRadius: String(body.rear_tyres?.radius || '').trim(),
    };
    if (id) {
        const idx = store.carVariants.findIndex((v) => Number(v.id) === Number(id));
        if (idx === -1) return null;
        store.carVariants[idx] = { ...store.carVariants[idx], ...nextFields };
        await writePreviewCarDb(store);
        return store.carVariants[idx].id;
    }
    const newId = store.nextVariantId++;
    store.carVariants.push({ id: newId, ...nextFields });
    await writePreviewCarDb(store);
    return newId;
}

export async function deletePreviewCarVariant(id, seedFn = null) {
    const store = await readPreviewCarDb(seedFn);
    const before = store.carVariants.length;
    store.carVariants = store.carVariants.filter((v) => Number(v.id) !== Number(id));
    if (store.carVariants.length === before) return false;
    await writePreviewCarDb(store);
    return true;
}

export async function bulkUpsertPreviewCarDb(entries = [], seedFn = null) {
    const store = await readPreviewCarDb(seedFn);
    const brandByLowerName = new Map(
        store.carBrands.map((b) => [String(b.name || '').trim().toLowerCase(), b])
    );
    const modelByKey = new Map(
        store.carModels.map((m) => [`${m.brandId}::${String(m.name || '').trim().toLowerCase()}`, m])
    );
    const variantByKey = new Map(
        store.carVariants.map((v) => [`${v.modelId}::${String(v.version || '').trim().toLowerCase()}`, v])
    );

    let brandsCreated = 0;
    const updatedBrandIds = new Set();
    let modelsCreated = 0;
    const updatedModelIds = new Set();
    let variantsCreated = 0;
    const updatedVariantIds = new Set();

    for (const entry of entries) {
        const bName = String(entry.brand || '').trim();
        if (!bName) continue;
        const bKey = bName.toLowerCase();

        let brandObj = brandByLowerName.get(bKey);
        if (!brandObj) {
            brandObj = {
                id: store.nextBrandId++,
                name: bName,
                logo: String(entry.brandLogo || ''),
                sortOrder: entry.sortOrder !== null && entry.sortOrder !== undefined ? Number(entry.sortOrder) : null,
            };
            store.carBrands.push(brandObj);
            brandByLowerName.set(bKey, brandObj);
            brandsCreated += 1;
        } else {
            const nextLogo = entry.brandLogo ? String(entry.brandLogo) : brandObj.logo;
            const nextSort = (entry.sortOrder !== null && entry.sortOrder !== undefined)
                ? Number(entry.sortOrder)
                : brandObj.sortOrder;
            if (nextLogo !== brandObj.logo || nextSort !== brandObj.sortOrder) {
                brandObj.logo = nextLogo || '';
                brandObj.sortOrder = nextSort;
                updatedBrandIds.add(brandObj.id);
            }
        }

        const mName = String(entry.model || '').trim();
        if (!mName) continue;
        const mKey = `${brandObj.id}::${mName.toLowerCase()}`;

        let modelObj = modelByKey.get(mKey);
        if (!modelObj) {
            modelObj = {
                id: store.nextModelId++,
                brandId: brandObj.id,
                name: mName,
                image: String(entry.modelImage || ''),
            };
            store.carModels.push(modelObj);
            modelByKey.set(mKey, modelObj);
            modelsCreated += 1;
        } else {
            const nextImage = entry.modelImage ? String(entry.modelImage) : modelObj.image;
            if (nextImage !== modelObj.image) {
                modelObj.image = nextImage || '';
                updatedModelIds.add(modelObj.id);
            }
        }

        const vName = String(entry.version || '').trim();
        if (!vName) continue;
        const vKey = `${modelObj.id}::${vName.toLowerCase()}`;

        const existingVariant = variantByKey.get(vKey);
        if (!existingVariant) {
            const newVariant = {
                id: store.nextVariantId++,
                modelId: modelObj.id,
                version: vName,
                yearRange: String(entry.yearRange || ''),
                fuelType: String(entry.fuelType || ''),
                tag: String(entry.tag || ''),
                frontTyresSpec: String(entry.frontTyresSpec || ''),
                frontTyresWidth: String(entry.frontTyresWidth || ''),
                frontTyresProfile: String(entry.frontTyresProfile || ''),
                frontTyresRadius: String(entry.frontTyresRadius || ''),
                rearTyresSpec: String(entry.rearTyresSpec || ''),
                rearTyresWidth: String(entry.rearTyresWidth || ''),
                rearTyresProfile: String(entry.rearTyresProfile || ''),
                rearTyresRadius: String(entry.rearTyresRadius || ''),
            };
            store.carVariants.push(newVariant);
            variantByKey.set(vKey, newVariant);
            variantsCreated += 1;
        } else {
            existingVariant.yearRange = entry.yearRange || existingVariant.yearRange || '';
            existingVariant.fuelType = entry.fuelType || existingVariant.fuelType || '';
            existingVariant.tag = entry.tag || existingVariant.tag || '';
            existingVariant.frontTyresSpec = entry.frontTyresSpec || existingVariant.frontTyresSpec || '';
            existingVariant.frontTyresWidth = entry.frontTyresWidth || existingVariant.frontTyresWidth || '';
            existingVariant.frontTyresProfile = entry.frontTyresProfile || existingVariant.frontTyresProfile || '';
            existingVariant.frontTyresRadius = entry.frontTyresRadius || existingVariant.frontTyresRadius || '';
            existingVariant.rearTyresSpec = entry.rearTyresSpec || existingVariant.rearTyresSpec || '';
            existingVariant.rearTyresWidth = entry.rearTyresWidth || existingVariant.rearTyresWidth || '';
            existingVariant.rearTyresProfile = entry.rearTyresProfile || existingVariant.rearTyresProfile || '';
            existingVariant.rearTyresRadius = entry.rearTyresRadius || existingVariant.rearTyresRadius || '';
            updatedVariantIds.add(existingVariant.id);
        }
    }

    await writePreviewCarDb(store);
    return {
        brandsCreated,
        brandsUpdated: updatedBrandIds.size,
        modelsCreated,
        modelsUpdated: updatedModelIds.size,
        variantsCreated,
        variantsUpdated: updatedVariantIds.size,
        totalProcessed: entries.length,
    };
}

// ── PPF, Ceramic & Graphene Studio Config (Neon + Preview Persistence) ───────

const ensureSiteConfigsTableNeon = async (sql) => {
    await sql`
        CREATE TABLE IF NOT EXISTS site_configs (
            key TEXT PRIMARY KEY,
            value JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `;
};

export async function fetchPpfStudioConfigFromNeon(dbUrl) {
    const sql = neon(dbUrl);
    await ensureSiteConfigsTableNeon(sql);
    const rows = await sql`
        SELECT value, updated_at
        FROM site_configs
        WHERE key = ${PPF_STUDIO_CONFIG_KEY}
        LIMIT 1
    `;
    const raw = rows.length > 0 ? rows[0].value : null;
    return {
        config: normalizePpfStudioConfig(raw),
        isCustom: rows.length > 0,
        updatedAt: rows[0]?.updated_at || null,
    };
}

export async function savePpfStudioConfigInNeon(dbUrl, configPayload) {
    const normalized = normalizePpfStudioConfig(configPayload);
    const sql = neon(dbUrl);
    await ensureSiteConfigsTableNeon(sql);
    const rows = await sql`
        INSERT INTO site_configs (key, value, updated_at)
        VALUES (${PPF_STUDIO_CONFIG_KEY}, ${JSON.stringify(normalized)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET
            value = EXCLUDED.value,
            updated_at = NOW()
        RETURNING updated_at
    `;
    return {
        config: normalized,
        isCustom: true,
        updatedAt: rows[0]?.updated_at || new Date().toISOString(),
    };
}

export async function deletePpfStudioConfigInNeon(dbUrl) {
    const sql = neon(dbUrl);
    await ensureSiteConfigsTableNeon(sql);
    await sql`DELETE FROM site_configs WHERE key = ${PPF_STUDIO_CONFIG_KEY}`;
    return {
        config: normalizePpfStudioConfig(null),
        isCustom: false,
        updatedAt: null,
    };
}

export async function readPreviewPpfStudioConfig() {
    try {
        const raw = await fs.readFile(PREVIEW_PPF_CONFIG_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.config) {
            return {
                config: normalizePpfStudioConfig(parsed.config),
                isCustom: true,
                updatedAt: parsed.updatedAt || null,
            };
        }
    } catch {
        // Not saved yet; return defaults
    }
    return {
        config: normalizePpfStudioConfig(null),
        isCustom: false,
        updatedAt: null,
    };
}

export async function writePreviewPpfStudioConfig(configPayload) {
    const normalized = normalizePpfStudioConfig(configPayload);
    const updatedAt = new Date().toISOString();
    const dir = path.dirname(PREVIEW_PPF_CONFIG_PATH);
    await fs.mkdir(dir, { recursive: true });
    const tmpPath = `${PREVIEW_PPF_CONFIG_PATH}.tmp.${process.pid}`;
    await fs.writeFile(tmpPath, JSON.stringify({ config: normalized, updatedAt }, null, 2), 'utf8');
    await fs.rename(tmpPath, PREVIEW_PPF_CONFIG_PATH);
    return {
        config: normalized,
        isCustom: true,
        updatedAt,
    };
}

export async function deletePreviewPpfStudioConfig() {
    try {
        await fs.unlink(PREVIEW_PPF_CONFIG_PATH);
    } catch {
        // Ignore missing file
    }
    return {
        config: normalizePpfStudioConfig(null),
        isCustom: false,
        updatedAt: null,
    };
}


