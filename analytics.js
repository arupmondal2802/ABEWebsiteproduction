import * as state from './state.js';
import { calculateServicePrice } from './lib/utils.js';

/**
 * Helper to ensure fbq exists before calling (Meta Pixel)
 */
const trackFB = (eventName, params = {}) => {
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
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ ecommerce: null });
        window.dataLayer.push({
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

    // GA4
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({
        event: 'view_item',
        ecommerce: {
            currency: 'INR',
            value: item.price,
            items: [item]
        }
    });

    // Meta Pixel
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
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
        event: 'share',
        method,
        content_type: contentType,
        item_id: service.id
    });
};

export const trackAddToCart = (service, quantity, addons = []) => {
    const item = transformServiceToAnalyticsItem(service, quantity, addons);
    if (!item) return;

    // GA4
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({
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

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({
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

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({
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

    // GA4
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({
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
         } catch(e) { console.error('Could not parse addons for purchase event', e); }

         return transformServiceToAnalyticsItem(service, orderItem.itemQuantity, addons);
    }).filter(Boolean);

    // GA4
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({
        event: 'purchase',
        ecommerce: {
            transaction_id: transactionId,
            value: totalValue,
            shipping: shipping,
            currency: 'INR',
            items: items
        }
    });

    // Meta Pixel
    trackFB('Purchase', {
        value: totalValue,
        currency: 'INR',
        content_ids: items.map(i => i.item_id),
        content_type: 'product'
    });
};