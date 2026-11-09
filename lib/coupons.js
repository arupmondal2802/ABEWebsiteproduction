import * as state from '../state.js';

// A coupon's `appliesTo` is 'all' (default), 'services', or 'products'. A cart's "scope" (see
// pages/cart.js's getCartScope()) is 'services', 'products', 'mixed', or null (nothing resolvable
// yet). Scoped coupons require a PURE cart of that kind — a mixed cart (a doorstep service plus
// an "Our Products" item in the same order) can only redeem an 'all' coupon, since discounting
// just one side of a mixed order isn't something this cart applies per-item.
const scopeMatches = (coupon, cartScope) => {
    const appliesTo = coupon.appliesTo || 'all';
    if (appliesTo === 'all') return true;
    if (!cartScope) return true; // nothing resolvable in the cart yet — don't block on a technicality
    if (cartScope === 'mixed') return false;
    return appliesTo === cartScope;
};

/**
 * Active, non-expired coupons the customer can actually use at their resolved hub -
 * i.e. unrestricted (hubIds empty) or explicitly listing hubId. Used to show customers
 * which offers apply to them instead of requiring them to already know a code.
 */
export const getEligibleCoupons = (hubId = null, cartScope = null) => {
    const now = new Date();
    return (state.coupons || []).filter(c => {
        if (!c.isActive) return false;
        if (c.expiryDate && new Date(c.expiryDate + 'T23:59:59') < now) return false;
        // Hub restriction is a doorstep-service concept (coverage radius around a physical hub)
        // and doesn't apply to Products Only coupons — see hubIds' handling in validateCoupon.
        if (c.appliesTo !== 'products' && Array.isArray(c.hubIds) && c.hubIds.length > 0 && !c.hubIds.includes(hubId)) return false;
        if (!scopeMatches(c, cartScope)) return false;
        return true;
    });
};

export const validateCoupon = (code, orderTotal, hubId = null, cartScope = null) => {
    if (!code) return { valid: false, message: 'Enter a coupon code.' };
    const normalizedCode = code.trim().toUpperCase();
    const coupon = (state.coupons || []).find(c => String(c.code).toUpperCase() === normalizedCode && c.isActive);
    if (!coupon) return { valid: false, message: 'Invalid or inactive coupon code.' };

    if (coupon.expiryDate && new Date(coupon.expiryDate + 'T23:59:59') < new Date()) {
        return { valid: false, message: 'This coupon has expired.' };
    }
    if (!scopeMatches(coupon, cartScope)) {
        if (cartScope === 'mixed') {
            return { valid: false, message: `This coupon can't be combined with a cart that mixes services and products.` };
        }
        const label = coupon.appliesTo === 'products' ? 'product orders' : 'service orders';
        return { valid: false, message: `This coupon is only valid for ${label}.` };
    }
    if (coupon.minOrder && orderTotal < coupon.minOrder) {
        return { valid: false, message: `Minimum order of ₹${coupon.minOrder} required.` };
    }
    if (coupon.appliesTo !== 'products' && Array.isArray(coupon.hubIds) && coupon.hubIds.length > 0 && !coupon.hubIds.includes(hubId)) {
        return { valid: false, message: 'This coupon is not valid for your area.' };
    }

    const raw = coupon.type === 'percentage'
        ? (orderTotal * coupon.value) / 100
        : coupon.value;
    const discount = coupon.maxDiscount ? Math.min(raw, coupon.maxDiscount) : raw;
    return { valid: true, coupon, discount: Math.min(parseFloat(discount.toFixed(2)), orderTotal) };
};
