import * as state from './state.js';
import { calculateServicePrice } from './lib/utils.js';
import { classifyTrafficAttribution } from './lib/trafficAnalytics.js';
import { trackPageVisit } from './api.js';
import { ensureAnalyticsStubs, GA4_MEASUREMENT_ID } from './lib/thirdPartyScripts.js';

const parseAnalyticsPrice = (rawPrice) => {
    if (typeof rawPrice === 'number') {
        return Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice) : 0;
    }
    const parsed = parseFloat(String(rawPrice || '').replace(/[^\d.]/g, ''));
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
};

const pushDataLayer = (payload) => {
    if (typeof window === 'undefined') return;
    ensureAnalyticsStubs();
    window.dataLayer.push(payload);
};

const trackGtag = (command, eventName, params = {}) => {
    if (typeof window === 'undefined') return;
    ensureAnalyticsStubs();
    if (typeof window.gtag === 'function') {
        window.gtag(command, eventName, params);
    }
};

/**
 * Helper to ensure fbq queue stub exists before calling (Meta Pixel).
 */
const trackFB = (eventName, params = {}) => {
    if (typeof window === 'undefined') return;
    ensureAnalyticsStubs();
    if (typeof window.fbq === 'function') {
        window.fbq('track', eventName, params);
    }
};

/**
 * Transforms a service object from the application's state into a GA4-compliant item object.
 */
const transformServiceToAnalyticsItem = (service, quantity, addons = []) => {
    if (!service) return null;

    const { price: basePrice } = calculateServicePrice(service);
    const addonsPrice = addons.reduce((sum, addon) => sum + (parseFloat(addon.price) || 0), 0);
    const finalPrice = basePrice + addonsPrice;

    const addonNames = addons.map(a => a.name).sort().join(', ');
    const variantName = addonNames ? `With ${addonNames}` : '';

    return {
        item_id: service.id,
        item_name: service.title,
        price: finalPrice,
        item_brand: service.tyreBrand || 'A Big Engine',
        item_category: service.segment,
        item_variant: variantName,
        quantity: quantity
    };
};

export const trackViewItemList = (services, categoryName) => {
    if (!Array.isArray(services) || services.length === 0) return;

    const items = services.map((service, index) => {
        const item = transformServiceToAnalyticsItem(service, 1);
        if (item) {
            item.index = index;
            item.item_list_name = categoryName;
            item.item_list_id = categoryName.toLowerCase().replace(/\s+/g, '_');
        }
        return item;
    }).filter(Boolean);

    if (items.length > 0) {
        pushDataLayer({ ecommerce: null });
        pushDataLayer({
            event: 'view_item_list',
            ecommerce: {
                item_list_id: categoryName.toLowerCase().replace(/\s+/g, '_'),
                item_list_name: categoryName,
                items: items
            }
        });
    }
};

export const trackViewItem = (service) => {
    const item = transformServiceToAnalyticsItem(service, 1);
    if (!item) return;

    // GA4 / GTM DataLayer
    pushDataLayer({ ecommerce: null });
    pushDataLayer({
        event: 'view_item',
        ecommerce: {
            currency: 'INR',
            value: item.price,
            items: [item]
        }
    });

    // Meta Pixel (queued cleanly if fbevents.js hasn't finished downloading yet)
    trackFB('ViewContent', {
        content_name: item.item_name,
        content_category: item.item_category,
        content_ids: [item.item_id],
        content_type: 'product',
        value: item.price,
        currency: 'INR'
    });
};

export const trackShare = (service, method = 'web_share') => {
    if (!service || typeof window === 'undefined') return;
    const seg = String(service.segment || '').trim().toLowerCase();
    const contentType = seg === 'our products' || seg === 'products' ? 'product' : 'service';
    pushDataLayer({
        event: 'share',
        method,
        content_type: contentType,
        item_id: service.id
    });
};

export const trackAddToCart = (service, quantity, addons = []) => {
    const item = transformServiceToAnalyticsItem(service, quantity, addons);
    if (!item) return;

    // GA4 / GTM DataLayer
    pushDataLayer({ ecommerce: null });
    pushDataLayer({
        event: 'add_to_cart',
        ecommerce: {
            currency: 'INR',
            value: item.price * item.quantity,
            items: [item]
        }
    });

    // Meta Pixel
    trackFB('AddToCart', {
        content_name: item.item_name,
        content_ids: [item.item_id],
        content_type: 'product',
        value: item.price * item.quantity,
        currency: 'INR'
    });
};

export const trackRemoveFromCart = (cartItem) => {
    const service = state.services.find(s => s.id === cartItem.id);
    if (!service) return;

    const item = transformServiceToAnalyticsItem(service, cartItem.quantity, cartItem.addons);
    if (!item) return;

    pushDataLayer({ ecommerce: null });
    pushDataLayer({
        event: 'remove_from_cart',
        ecommerce: {
            currency: 'INR',
            value: item.price * item.quantity,
            items: [item]
        }
    });
};

export const trackViewCart = (cart) => {
    if (!cart || cart.length === 0) return;

    const items = cart.map(cartItem => {
        const service = state.services.find(s => s.id === cartItem.id);
        if (!service) return null;
        return transformServiceToAnalyticsItem(service, cartItem.quantity, cartItem.addons);
    }).filter(Boolean);

    const totalValue = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    pushDataLayer({ ecommerce: null });
    pushDataLayer({
        event: 'view_cart',
        ecommerce: {
            currency: 'INR',
            value: totalValue,
            items: items
        }
    });
};

export const trackBeginCheckout = (cart) => {
    if (!cart || cart.length === 0) return;

    const items = cart.map(cartItem => {
        const service = state.services.find(s => s.id === cartItem.id);
        if (!service) return null;
        return transformServiceToAnalyticsItem(service, cartItem.quantity, cartItem.addons);
    }).filter(Boolean);

    const totalValue = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    // GA4 / GTM DataLayer
    pushDataLayer({ ecommerce: null });
    pushDataLayer({
        event: 'begin_checkout',
        ecommerce: {
            currency: 'INR',
            value: totalValue,
            items: items
        }
    });

    // Meta Pixel
    trackFB('InitiateCheckout', {
        num_items: items.length,
        value: totalValue,
        currency: 'INR',
        content_ids: items.map(i => i.item_id),
        content_type: 'product'
    });
};

export const trackPurchase = (orderItems, transactionId, totalValue, shipping) => {
    if (!orderItems || orderItems.length === 0) return;

    const items = orderItems.map(orderItem => {
        const service = state.services.find(s => s.title === orderItem.itemName);
        if (!service) return null;

        let addons = [];
        try {
            if (orderItem.itemAddons && typeof orderItem.itemAddons === 'string' && orderItem.itemAddons.trim() !== '[]') {
                const parsed = JSON.parse(orderItem.itemAddons);
                if (Array.isArray(parsed)) addons = parsed;
            }
        } catch (e) { console.error('Could not parse addons for purchase event', e); }

        return transformServiceToAnalyticsItem(service, orderItem.itemQuantity, addons);
    }).filter(Boolean);

    const numericValue = Number(totalValue) || 0;

    // GA4 / GTM DataLayer
    pushDataLayer({ ecommerce: null });
    pushDataLayer({
        event: 'purchase',
        ecommerce: {
            transaction_id: transactionId,
            value: numericValue,
            shipping: Number(shipping) || 0,
            currency: 'INR',
            items: items
        }
    });

    // Meta Pixel
    trackFB('Purchase', {
        value: numericValue,
        currency: 'INR',
        content_ids: items.map(i => i.item_id),
        content_type: 'product',
        num_items: items.length
    });
};

export const trackLead = ({
    service = '',
    car = '',
    price = '',
    source = 'Website',
    status = 'Unverified',
    method = 'get_prices',
} = {}) => {
    if (typeof window === 'undefined') return;
    const numericValue = parseAnalyticsPrice(price);
    const serviceLabel = String(service || 'Service Enquiry').trim();
    const carLabel = String(car || '').trim();

    // GTM DataLayer
    pushDataLayer({
        event: 'generate_lead',
        currency: 'INR',
        value: numericValue,
        lead_source: source,
        lead_status: status,
        lead_method: method,
        item_name: serviceLabel,
        car_model: carLabel,
    });

    // Direct GA4 measurement
    trackGtag('event', 'generate_lead', {
        send_to: GA4_MEASUREMENT_ID,
        currency: 'INR',
        value: numericValue,
        lead_source: source,
        method,
        item_name: serviceLabel,
    });

    // Meta Pixel Lead conversion
    trackFB('Lead', {
        content_name: serviceLabel,
        content_category: carLabel || 'Automotive Service',
        value: numericValue,
        currency: 'INR',
        status,
    });
};

export const trackLeadVerified = ({
    service = '',
    car = '',
    price = '',
    method = 'otp',
} = {}) => {
    if (typeof window === 'undefined') return;
    const numericValue = parseAnalyticsPrice(price);
    const serviceLabel = String(service || 'Service Enquiry').trim();
    const carLabel = String(car || '').trim();

    pushDataLayer({
        event: 'otp_verified',
        method,
        item_name: serviceLabel,
        car_model: carLabel,
        value: numericValue,
        currency: 'INR',
    });

    trackGtag('event', 'otp_verified', {
        send_to: GA4_MEASUREMENT_ID,
        method,
        item_name: serviceLabel,
        value: numericValue,
        currency: 'INR',
    });

    trackFB('CompleteRegistration', {
        content_name: serviceLabel,
        status: true,
        value: numericValue,
        currency: 'INR',
    });
};

// --- Page Visitor & Organic Traffic Tracking ---

const VISITOR_KEY = 'abe_visitor_id';
const SESSION_KEY = 'abe_session_id';
const SESSION_IS_NEW_KEY = 'abe_session_is_new';
const SESSION_ATTRIB_KEY = 'abe_session_attribution';
const BOT_UA_PATTERN = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|pagespeed|gtmetrix/i;

let lastTrackedPath = '';
let lastTrackedAt = 0;

const generateAnonId = (prefix) => {
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
        }
    } catch {}
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
};

const detectDeviceType = () => {
    const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
    if (/ipad|tablet|playbook|silk/i.test(ua) || (width >= 600 && width <= 1024 && /mobi|android/i.test(ua))) {
        return 'Tablet';
    }
    if (/mobi|iphone|ipod|android.*mobile/i.test(ua) || width < 640) {
        return 'Mobile';
    }
    return 'Desktop';
};

const resolveVisitorAndSession = () => {
    let visitorId = '';
    let isNewVisitor = false;
    try {
        visitorId = localStorage.getItem(VISITOR_KEY) || '';
        if (!visitorId) {
            visitorId = generateAnonId('v');
            localStorage.setItem(VISITOR_KEY, visitorId);
            isNewVisitor = true;
            sessionStorage.setItem(SESSION_IS_NEW_KEY, '1');
        } else {
            isNewVisitor = sessionStorage.getItem(SESSION_IS_NEW_KEY) === '1';
        }
    } catch {
        visitorId = generateAnonId('v');
        isNewVisitor = true;
    }

    let sessionId = '';
    try {
        sessionId = sessionStorage.getItem(SESSION_KEY) || '';
        if (!sessionId) {
            sessionId = generateAnonId('s');
            sessionStorage.setItem(SESSION_KEY, sessionId);
        }
    } catch {
        sessionId = generateAnonId('s');
    }

    return { visitorId, sessionId, isNewVisitor };
};

const resolveSessionAttribution = () => {
    let stored = null;
    try {
        const raw = sessionStorage.getItem(SESSION_ATTRIB_KEY);
        if (raw) stored = JSON.parse(raw);
    } catch {}

    const params = new URLSearchParams(window.location.search || '');
    const utmSource = params.get('utm_source') || '';
    const utmMedium = params.get('utm_medium') || '';
    const utmCampaign = params.get('utm_campaign') || '';
    const hasPaidClickId = Boolean(
        params.get('gclid') || params.get('msclkid') || params.get('gad_source') || params.get('wbraid') || params.get('gbraid')
    );

    const hasCampaignOverride = Boolean(utmSource || utmMedium || hasPaidClickId);
    if (stored && !hasCampaignOverride) {
        return { attribution: stored, isLanding: false };
    }

    const attribution = classifyTrafficAttribution({
        referrerUrl: document.referrer || '',
        currentHost: window.location.hostname || '',
        utmSource,
        utmMedium,
        utmCampaign,
        hasPaidClickId,
    });

    const isLanding = !stored;
    try {
        sessionStorage.setItem(SESSION_ATTRIB_KEY, JSON.stringify({
            ...attribution,
            referrerUrl: (document.referrer || '').slice(0, 500),
        }));
    } catch {}

    return {
        attribution: {
            ...attribution,
            referrerUrl: (document.referrer || '').slice(0, 500),
        },
        isLanding,
    };
};

export const trackPageView = (pageName = '', pathOverride = '') => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (BOT_UA_PATTERN.test(navigator.userAgent || '')) return;

    const currentPath = String(pathOverride || window.location.pathname || '/').split('?')[0] || '/';
    if (pageName === 'admin' || currentPath === '/admin' || currentPath.startsWith('/admin/')) return;

    const now = Date.now();
    if (lastTrackedPath === currentPath && now - lastTrackedAt < 2000) return;
    lastTrackedPath = currentPath;
    lastTrackedAt = now;

    const { visitorId, sessionId, isNewVisitor } = resolveVisitorAndSession();
    const { attribution, isLanding } = resolveSessionAttribution();

    // 1. GTM DataLayer page_view
    pushDataLayer({
        event: 'page_view',
        page_path: currentPath,
        page_title: document.title || '',
        page_name: pageName || 'page',
        traffic_channel: attribution.trafficChannel,
        traffic_source: attribution.trafficSource,
    });

    // 2. Direct GA4 page_view (for both initial load and SPA navigation)
    trackGtag('event', 'page_view', {
        send_to: GA4_MEASUREMENT_ID,
        page_path: currentPath,
        page_title: document.title || '',
        page_location: window.location.href,
        traffic_channel: attribution.trafficChannel,
        traffic_source: attribution.trafficSource,
    });

    // 3. Meta Pixel PageView (skip duplicate on initial load if <head> snippet already fired it)
    if (window.__abeInitialFbPageViewFired) {
        window.__abeInitialFbPageViewFired = false;
    } else {
        trackFB('PageView');
    }

    // 4. First-party organic traffic analytics
    trackPageVisit({
        visitorId,
        sessionId,
        path: currentPath,
        pageName: pageName || 'page',
        referrerHost: attribution.referrerHost || '',
        referrerUrl: attribution.referrerUrl || '',
        trafficChannel: attribution.trafficChannel,
        trafficSource: attribution.trafficSource,
        utmSource: attribution.utmSource || '',
        utmMedium: attribution.utmMedium || '',
        utmCampaign: attribution.utmCampaign || '',
        deviceType: detectDeviceType(),
        isNewVisitor,
        isLanding,
    });
};