export const SERVICING_MIN_ORDER_THRESHOLD = 1499; // Payable cart total must be strictly > 1499 (i.e. >= 1500)
export const MIN_SERVICE_ORDER_THRESHOLD = SERVICING_MIN_ORDER_THRESHOLD;

// Only Washing & Detailing ("car wash") and Detailing & Paint Correction ("car care") services,
// plus physical storefront items ("our products" / "products"), are exempt from the > ₹1,499 cap.
const EXEMPT_MIN_ORDER_SEGMENTS = new Set([
    'car wash',
    'washing & detailing',
    'car care',
    'ceramic & polishing',
    'detailing & paint correction',
    'ppf ceramic graphene',
    'ppf / ceramic / graphene',
    'ppf / graphene / ceramic',
    'ppf, ceramic & graphene',
    'paint protection film',
    'our products',
    'products',
]);

export const isServicingSegment = (segment) => {
    const seg = String(segment || '').trim().toLowerCase();
    return seg === 'servicing' || seg === 'car servicing' || seg === 'car servicing & repair';
};

export const isDentingPaintingSegment = (segment) => {
    const seg = String(segment || '').trim().toLowerCase();
    return seg === 'denting & painting' || seg === 'denting painting' || seg === 'denting and painting';
};

export const isExemptFromMinServiceOrder = (segment) => {
    const seg = String(segment || '').trim().toLowerCase();
    return !!seg && EXEMPT_MIN_ORDER_SEGMENTS.has(seg);
};

/**
 * Returns true if the segment is a service subject to the > ₹1,499 minimum order cap
 * (all services except Washing & Detailing and Ceramic & Polishing).
 */
export const requiresMinServiceOrder = (segment) => {
    const seg = String(segment || '').trim().toLowerCase();
    if (!seg) return false;
    return !EXEMPT_MIN_ORDER_SEGMENTS.has(seg);
};

/**
 * Checks whether any non-addon line in the cart requires the > ₹1,499 minimum order total.
 */
export const cartHasServicingItem = (cart = [], services = []) => {
    if (!Array.isArray(cart) || cart.length === 0) return false;
    return cart.some((item) => {
        if (!item || item.isAddon) return false;
        const catalogMatch = Array.isArray(services) && services.length > 0
            ? services.find((s) => s.id === item.id || (item.itemId && s.id === item.itemId))
            : null;
        const segment = catalogMatch?.segment || item.segment || '';
        return requiresMinServiceOrder(segment);
    });
};

export const cartRequiresMinServiceOrder = cartHasServicingItem;

/**
 * Validates that any cart containing non-exempt services (everything except Washing & Detailing
 * and Ceramic & Polishing) has a payable total above ₹1,499.
 */
export const validateServicingMinOrder = (cart = [], totalAmount = 0, services = []) => {
    const requiresMinCap = cartHasServicingItem(cart, services);
    const numericTotal = Number(totalAmount) || 0;

    if (!requiresMinCap || numericTotal > MIN_SERVICE_ORDER_THRESHOLD) {
        return {
            valid: true,
            hasServicing: requiresMinCap,
            requiresMinCap,
            threshold: MIN_SERVICE_ORDER_THRESHOLD,
            totalAmount: numericTotal,
            amountNeeded: 0,
            message: '',
        };
    }

    const amountNeeded = Math.max(1, Math.ceil(MIN_SERVICE_ORDER_THRESHOLD + 1 - numericTotal));
    return {
        valid: false,
        hasServicing: true,
        requiresMinCap: true,
        threshold: MIN_SERVICE_ORDER_THRESHOLD,
        totalAmount: numericTotal,
        amountNeeded,
        message: `Orders for these services require a cart total above ₹${MIN_SERVICE_ORDER_THRESHOLD.toLocaleString('en-IN')} (only Washing & Detailing and Detailing & Paint Correction have no minimum cap). Add ₹${amountNeeded.toLocaleString('en-IN')} more to place your order.`,
    };
};

export const validateMinServiceOrder = validateServicingMinOrder;

/**
 * Server-side validation helper for POST /api/user-data/orders.
 * Checks incoming order items against the authoritative service catalog (by ID or title)
 * with fallback to item.segment, and rejects non-exempt service orders totaling <= ₹1,499.
 */
export const validateOrderServicingMinCapServer = (orderItems = [], catalogServices = []) => {
    if (!Array.isArray(orderItems) || orderItems.length === 0) {
        return { valid: true, message: '' };
    }

    const serviceById = new Map();
    const serviceByTitle = new Map();
    for (const s of catalogServices || []) {
        if (s?.id) serviceById.set(String(s.id).trim(), s);
        if (s?.title) serviceByTitle.set(String(s.title).trim().toLowerCase(), s);
    }

    const requiresMinCap = orderItems.some((item) => {
        if (!item) return false;
        const itemId = String(item.itemId || item.id || '').trim();
        const itemNameLower = String(item.itemName || item.name || '').trim().toLowerCase();
        const catalogMatch = (itemId && serviceById.get(itemId))
            || (itemNameLower && serviceByTitle.get(itemNameLower));
        if (catalogMatch) {
            return requiresMinServiceOrder(catalogMatch.segment);
        }
        return requiresMinServiceOrder(item.segment);
    });

    if (!requiresMinCap) {
        return { valid: true, message: '' };
    }

    const reportedTotals = orderItems
        .map((item) => Number(item?.totalAmount))
        .filter((n) => Number.isFinite(n));
    const effectiveOrderTotal = reportedTotals.length > 0 ? Math.min(...reportedTotals) : 0;

    if (effectiveOrderTotal > MIN_SERVICE_ORDER_THRESHOLD) {
        return { valid: true, message: '' };
    }

    const amountNeeded = Math.max(1, Math.ceil(MIN_SERVICE_ORDER_THRESHOLD + 1 - effectiveOrderTotal));
    return {
        valid: false,
        hasServicing: true,
        requiresMinCap: true,
        threshold: MIN_SERVICE_ORDER_THRESHOLD,
        amountNeeded,
        message: `Orders for these services must be above ₹${MIN_SERVICE_ORDER_THRESHOLD.toLocaleString('en-IN')} (only Washing & Detailing and Detailing & Paint Correction are exempt). Add ₹${amountNeeded.toLocaleString('en-IN')} more to place this order.`,
    };
};

export const validateOrderMinCapServer = validateOrderServicingMinCapServer;
