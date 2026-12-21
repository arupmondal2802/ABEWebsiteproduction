import * as state from '../state.js';
// Circular import (hubs.js imports haversineDistance/getCoordsForPincode/reverseGeocode
// from this file): safe here because both sides only reference each other from inside
// function bodies invoked later, never at module-evaluation time.
import { getResolvedHubForSegmentSync, calculateConvenienceFee } from './hubs.js';
import { getRouteSeoConfig, SITE_URL, DEFAULT_OG_IMAGE } from './seo.js';

const originCoords = { lat: 23.4063, lon: 88.5022 }; // Krishnanagar 741101
const pincodeCoordsCache = new Map();

/**
 * Formats a Date as a 'YYYY-MM-DD' string using its LOCAL date components.
 * `date.toISOString().split('T')[0]` is a common trap here: toISOString() converts
 * to UTC first, so in any timezone ahead of UTC (e.g. IST, UTC+5:30) local midnight
 * becomes 18:30 UTC the *previous* day, silently shifting the date back by one.
 */
export function toLocalDateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export async function getCoordsForPincode(pincode) {
    if (pincodeCoordsCache.has(pincode)) {
        return pincodeCoordsCache.get(pincode);
    }
    try {
        const response = await fetch(`/api/geo/pincode?pincode=${encodeURIComponent(pincode)}`, { method: 'GET', credentials: 'same-origin' });
        if (!response.ok) throw new Error('Failed to fetch coordinates from geocoding service.');
        const data = await response.json();
        if (data && typeof data.lat === 'number' && typeof data.lon === 'number') {
            const coords = { lat: data.lat, lon: data.lon };
            pincodeCoordsCache.set(pincode, coords);
            return coords;
        }
        pincodeCoordsCache.set(pincode, null);
        return null;
    } catch (error) {
        console.error(`Could not geocode pincode ${pincode}:`, error);
        return null;
    }
}

/**
 * Reverse-geocodes coordinates, returning `{ address: {...}, display_name, ... }`
 * or null on failure. Shared by any UI that needs to turn a map pin into a
 * human-readable address.
 *
 * Served by our own Worker (`/api/geo/reverse`), which calls Google and translates
 * the result into this shape - the Google key stays server-side, and callers here
 * are unaffected by which provider actually answered.
 */
export async function reverseGeocode(lat, lon) {
    try {
        const response = await fetch(`/api/geo/reverse?lat=${lat}&lon=${lon}`, { method: 'GET', credentials: 'same-origin' });
        if (!response.ok) throw new Error('Failed to fetch from geocoding service');
        const data = await response.json();
        return data?.address ? data : null;
    } catch (error) {
        console.error('Reverse geocoding failed:', error);
        return null;
    }
}

export function haversineDistance(coords1, coords2) {
    function toRad(x) {
        return x * Math.PI / 180;
    }
    const R = 6371; 
    const dLat = toRad(coords2.lat - coords1.lat);
    const dLon = toRad(coords2.lon - coords1.lon);
    const lat1 = toRad(coords1.lat);
    const lat2 = toRad(coords2.lat);

    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

export const getDeliveryChargeForPincode = async (pincode) => {
    if (!pincode || pincode.length !== 6) {
        return null;
    }

    const RUNNING_COST_PER_KM = 5;

    if (pincode === '741101') {
        return 0; 
    }

    const userCoords = await getCoordsForPincode(pincode);
    if (!userCoords) {
        showNotification(`Could not verify pincode ${pincode}. Unable to calculate delivery cost.`, "error");
        return null;
    }

    const distance = haversineDistance(originCoords, userCoords);
    const totalKilometersRun = distance * 2; 
    const totalDeliveryCost = (totalKilometersRun * RUNNING_COST_PER_KM * 2) / 3;
    
    return Math.round(totalDeliveryCost);
};

export const updateDeliveryCharge = async () => {
    const pincode = state.isLoggedIn ? state.userDetails?.addresses?.[0]?.pincode : state.guestPincode;
    if (pincode) {
        const charge = await getDeliveryChargeForPincode(pincode);
        state.setDeliveryCharge(charge);
    } else {
        state.setDeliveryCharge(null);
    }
    return !!pincode;
};

export async function updateUserLocation(forcePrompt=false){if(state.userLocation&&!forcePrompt){return true;}
if(!navigator.geolocation){showNotification("Geolocation is not supported for dynamic pricing.","info");return false;}
try{const position=await new Promise((resolve,reject)=>{navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:false,timeout:10000,maximumAge:600000});});const{latitude,longitude}=position.coords;const userCoords={lat:latitude,lon:longitude};state.setUserLocation(userCoords);return true;}catch(error){let msg="Could not get your location. Showing base prices for tyres.";if(error?.code===1){msg="Enable location access to see accurate tyre prices including delivery.";}
showNotification(msg,"info",5000);console.error("Geolocation error:",error);state.setUserLocation(null);return false;}}
export const normalizeMobile=(mobile)=>{if(!mobile)return"";return String(mobile).replace(/\D/g,'').slice(-10);};
export const escapeHtml = (value) => {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};
export const isOurProductsService = (service) => {
    const seg = service?.segment?.trim().toLowerCase() || '';
    return seg === 'our products' || seg === 'products';
};
export const isServicePriceHidden = (service) => {
    if (!service) return false;
    return !state.isLoggedIn && !isOurProductsService(service);
};
export const showNotification=(message,type='info',duration=3000)=>{const container=document.getElementById('notification-container');if(!container)return;const notification=document.createElement('div');notification.className=`notification ${type}`;let iconClass='fa-info-circle';if(type==='success')iconClass='fa-check-circle';if(type==='error')iconClass='fa-exclamation-circle';const icon=document.createElement('i');icon.className=`fas ${iconClass}`;const textSpan=document.createElement('span');textSpan.textContent=message;notification.appendChild(icon);notification.appendChild(textSpan);container.appendChild(notification);void notification.offsetWidth;notification.classList.add('show');setTimeout(()=>{notification.classList.remove('show');notification.addEventListener('transitionend',()=>{notification.remove();},{once:true});},duration);};
export const updatePageMetadata = (title, description, imageUrl, structuredData, canonicalPathOverride) => {
    const pathname = canonicalPathOverride || (window.location.pathname === '/home' ? '/' : window.location.pathname) || '/';
    const routeSeo = getRouteSeoConfig(pathname, SITE_URL);
    const finalTitle = title || routeSeo.title;
    const finalDescription = description || routeSeo.description;
    const finalCanonicalUrl = new URL(routeSeo.canonicalPath || pathname, SITE_URL).href;
    const finalImage = imageUrl || routeSeo.imageUrl || DEFAULT_OG_IMAGE;
    const finalStructuredData = structuredData !== undefined ? structuredData : routeSeo.structuredData;

    document.title = finalTitle;

    const setMetaTag = (attr, key, value) => {
        if (!value) return;
        let tag = document.querySelector(`meta[${attr}="${key}"]`);
        if (!tag) {
            tag = document.createElement('meta');
            tag.setAttribute(attr, key);
            document.head.appendChild(tag);
        }
        tag.setAttribute('content', value);
    };

    setMetaTag('name', 'description', finalDescription);
    setMetaTag('name', 'robots', routeSeo.robots || 'index, follow, max-image-preview:large');
    setMetaTag('property', 'og:title', finalTitle);
    setMetaTag('property', 'og:description', finalDescription);
    setMetaTag('property', 'og:url', finalCanonicalUrl);
    setMetaTag('property', 'og:image', finalImage);
    setMetaTag('name', 'twitter:title', finalTitle);
    setMetaTag('name', 'twitter:description', finalDescription);
    setMetaTag('name', 'twitter:image', finalImage);

    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
        canonicalLink = document.createElement('link');
        canonicalLink.setAttribute('rel', 'canonical');
        document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', finalCanonicalUrl);

    let ldJsonScript = document.getElementById('ld-json-script');
    if (!ldJsonScript) {
        ldJsonScript = document.createElement('script');
        ldJsonScript.type = 'application/ld+json';
        ldJsonScript.id = 'ld-json-script';
        document.head.appendChild(ldJsonScript);
    }
    if (finalStructuredData) {
        ldJsonScript.textContent = JSON.stringify(finalStructuredData, null, 2);
    } else {
        ldJsonScript.textContent = '';
    }
};

export const updateCartCountBadge=()=>{const count=state.cart.length;const badge=document.getElementById('cart-item-count');const mobileBadge=document.getElementById('mobile-order-count');if(badge){badge.textContent=count;badge.classList.toggle('hidden',count===0);}
if(mobileBadge){const uniqueOrderIds=new Set(state.userOrders.map(o=>o.orderId));const loggedInOrderCount=uniqueOrderIds.size;mobileBadge.textContent=loggedInOrderCount;mobileBadge.classList.toggle('hidden',loggedInOrderCount===0);}};

export const calculateServicePrice = (service, overrideCarInfo = null) => {
    if (!service) return { price: 0, mrp: 0, isStartingPrice: false };

    let price;
    let mrp = 0;
    let isStartingPrice = false;
    const selectedCarInfo = overrideCarInfo || state.getActiveCarInfo();
    const selectedVariant = selectedCarInfo?.selectedVariant;
    const serviceSegment = service.segment?.toLowerCase().trim();
    const isDynamicPriceService = [
        'car wash',
        'car care',
        'ppf ceramic graphene',
        'ppf / ceramic / graphene',
        'ppf / graphene / ceramic',
        'ppf, ceramic & graphene',
    ].includes(serviceSegment || '');
    const hasSizePricing = service.sizePricing && typeof service.sizePricing === 'object' && Object.keys(service.sizePricing).length > 0;
    const hasSizeMrp = service.mrp && typeof service.mrp === 'object' && Object.keys(service.mrp).length > 0;

    if (isDynamicPriceService && hasSizePricing) {
        if (selectedVariant) {
            const carSize = selectedVariant.tag?.toLowerCase().trim();
            if (carSize) {
                const sizeKey = Object.keys(service.sizePricing).find(k => k.trim().toLowerCase() === carSize);
                if (sizeKey) {
                    price = parseFloat(service.sizePricing[sizeKey]);
                }
                if (hasSizeMrp) {
                    const mrpKey = Object.keys(service.mrp).find(k => k.trim().toLowerCase() === carSize);
                    if (mrpKey) {
                        mrp = parseFloat(service.mrp[mrpKey]);
                    }
                }
            }
        }
        
        if (price === undefined || price === null || isNaN(price)) {
            const prices = Object.values(service.sizePricing).map(p => parseFloat(p)).filter(p => !isNaN(p) && p > 0);
            if (prices.length > 0) {
                price = Math.min(...prices);
                if (!selectedVariant) { 
                    isStartingPrice = true;
                    // Find the size key corresponding to the minimum price to get the correct starting MRP
                    const startSizeKey = Object.keys(service.sizePricing).find(key => parseFloat(service.sizePricing[key]) === price);
                    if (startSizeKey && hasSizeMrp) {
                         const matchingMrpKey = Object.keys(service.mrp).find(k => k.toLowerCase() === startSizeKey.toLowerCase());
                         if (matchingMrpKey) mrp = parseFloat(service.mrp[matchingMrpKey]);
                    }
                }
            }
        }

    } else if (serviceSegment === 'tyre replacement') {
        price = parseFloat(String(service.price).replace(/[^\d.]/g, '')) || 0;
        mrp = parseFloat(String(service.mrp).replace(/[^\d.]/g, '')) || 0;
        isStartingPrice = false;

    } else {
        price = parseFloat(String(service.price).replace(/[^\d.]/g, '')) || 0;
        mrp = parseFloat(String(service.mrp).replace(/[^\d.]/g, '')) || 0;
        isStartingPrice = false;
    }

    if (price === undefined || price === null || isNaN(price)) {
        price = parseFloat(String(service.price).replace(/[^\d.]/g, '')) || 0;
        mrp = parseFloat(String(service.mrp).replace(/[^\d.]/g, '')) || 0;
        isStartingPrice = false;
    }

    // Distance-based convenience fee: free within the resolved hub's configured radius
    // for this segment, then charged per km beyond it (0 for hubs that haven't been
    // configured with a rate, and for segments without hub coverage at all).
    let convenienceFee = 0;
    if (isDynamicPriceService || serviceSegment === 'tyre replacement') {
        const hubResult = getResolvedHubForSegmentSync(service.segment);
        if (hubResult) {
            convenienceFee = calculateConvenienceFee(hubResult.distanceKm, hubResult.hub, service.segment);
            price = (price || 0) + convenienceFee;
        }
    }

    return { price: price || 0, mrp: mrp || 0, isStartingPrice, convenienceFee };
};

export const calculateCartTotals = () => {
    const subtotal = state.cart.reduce((sum, item) => sum + (item.totalPrice * item.quantity), 0);
    const allServices = state.services;
    const tyreItems = state.cart.filter(item => {
        const service = allServices.find(s => s.id === item.id);
        return service && service.segment?.toLowerCase() === 'tyre replacement';
    });
    const tyreQuantity = tyreItems.reduce((sum, item) => sum + item.quantity, 0);
    let bulkTyreDiscount = 0;
    const totalDeliveryCost = state.deliveryCharge || 0;
    if (tyreQuantity >= 3 && totalDeliveryCost > 0) {
        bulkTyreDiscount = (tyreQuantity - 1) * totalDeliveryCost;
    }
    const genericDeliveryCharge = 0;
    const total = subtotal - bulkTyreDiscount;
    return { subtotal, bulkTyreDiscount, genericDeliveryCharge, total, tyreQuantity };
};