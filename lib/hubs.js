import * as state from '../state.js';
import * as api from '../api.js';
import { haversineDistance, getCoordsForPincode } from './utils.js';

let hubsLoadPromise = null;

/**
 * Guarantees state.hubs/state.slotBlocks are populated before hub resolution runs.
 * The app prefetches these on boot, but this is a safety net in case that fetch is
 * still in flight, failed, or hasn't happened yet for some other reason.
 */
export const ensureHubsLoaded = async () => {
    if (state.hubs.length > 0) return;
    if (!hubsLoadPromise) {
        hubsLoadPromise = Promise.all([api.fetchHubs(), api.fetchSlotBlocks()])
            .then(([hubs, slotBlocks]) => {
                state.setHubs(hubs);
                state.setSlotBlocks(slotBlocks);
            })
            .finally(() => { hubsLoadPromise = null; });
    }
    await hubsLoadPromise;
};

const segmentRadiusKey = (segment) => {
    const s = (segment || '').trim().toLowerCase();
    if (s === 'car wash') return 'radiusKm_carWash';
    if (s === 'car care') return 'radiusKm_carCare';
    if (s === 'tyre replacement') return 'radiusKm_tyreReplacement';
    return null;
};

/**
 * Finds the closest active hub that actually covers `coords` within its
 * per-segment radius. Returns null if no hub covers the location (i.e. "not serviceable").
 */
export const findNearestHub = (coords, segment) => {
    if (!coords) return null;
    const radiusKey = segmentRadiusKey(segment);
    if (!radiusKey) return null;

    let nearest = null;
    let nearestDistance = Infinity;
    (state.hubs || []).forEach(hub => {
        if (!hub.isActive) return;
        const maxDistance = parseFloat(hub[radiusKey]) || 0;
        if (maxDistance <= 0) return;
        const distance = haversineDistance(coords, { lat: hub.lat, lon: hub.lon });
        if (distance <= maxDistance && distance < nearestDistance) {
            nearestDistance = distance;
            nearest = hub;
        }
    });

    return nearest ? { hub: nearest, distanceKm: nearestDistance } : null;
};

const segmentFreeRadiusKey = (segment) => {
    const s = (segment || '').trim().toLowerCase();
    if (s === 'car wash') return 'freeRadiusKm_carWash';
    if (s === 'car care') return 'freeRadiusKm_carCare';
    if (s === 'tyre replacement') return 'freeRadiusKm_tyreReplacement';
    return null;
};

/**
 * Synchronously resolves {hub, distanceKm} for a segment using whatever location is
 * already known in memory (state.userLocation or saved address) - a non-async sibling
 * of findNearestHub()+getCustomerCoords() for use inside synchronous pricing code paths
 * (calculateServicePrice runs on every render, so it can't await a geolocation prompt).
 */
export const getResolvedHubForSegmentSync = (segment) => {
    let coords = state.userLocation;
    if (!coords && state.isLoggedIn && state.userDetails?.addresses?.length) {
        const primary = state.userDetails.addresses[0];
        const lat = parseFloat(primary?.lat);
        const lon = parseFloat(primary?.lon);
        if (!isNaN(lat) && !isNaN(lon) && (lat !== 0 || lon !== 0)) {
            coords = { lat, lon };
        }
    }
    if (!coords) return null;
    return findNearestHub(coords, segment);
};

/**
 * Distance-based convenience fee: free within the hub's configured free radius for this
 * segment, then chargePerKm per km beyond it. A hub with chargePerKm unset/0 has the fee
 * disabled entirely, so existing hubs stay at ₹0 until an admin explicitly configures a rate.
 */
export const calculateConvenienceFee = (distanceKm, hub, segment) => {
    if (!hub) return 0;
    const chargePerKm = parseFloat(hub.chargePerKm) || 0;
    if (chargePerKm <= 0) return 0;
    const freeRadiusKey = segmentFreeRadiusKey(segment);
    if (!freeRadiusKey) return 0;
    const freeRadius = parseFloat(hub[freeRadiusKey]) || 0;
    if (distanceKm <= freeRadius) return 0;
    return Math.round((distanceKm - freeRadius) * chargePerKm);
};

/**
 * Resolves the customer's coordinates, preferring the location they've explicitly
 * confirmed via the "Delivering to" picker (state.userLocation - restored from
 * localStorage on boot, so it survives reloads), then their saved primary address,
 * then falling back to a live geolocation prompt. Returns null if none are available.
 */
export const getCustomerCoords = async () => {
    if (state.userLocation) {
        return state.userLocation;
    }

    if (state.isLoggedIn && state.userDetails?.addresses?.length) {
        const primary = state.userDetails.addresses[0];
        const lat = parseFloat(primary?.lat);
        const lon = parseFloat(primary?.lon);
        if (!isNaN(lat) && !isNaN(lon) && (lat !== 0 || lon !== 0)) {
            return { lat, lon };
        }
    }

    if (!navigator.geolocation) return null;

    try {
        const position = await new Promise((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 })
        );
        const coords = { lat: position.coords.latitude, lon: position.coords.longitude };
        state.setUserLocation(coords);
        return coords;
    } catch (error) {
        return null;
    }
};

/**
 * Synchronously resolves the customer's "home" hub by pure distance (no segment/radius
 * gating, unlike findNearestHub) from whatever location is already known in memory -
 * used for coupon hub-eligibility at cart/checkout render time, where triggering a live
 * geolocation prompt mid-render would be poor UX. Returns null if no location is known yet
 * (e.g. customer never opened the location picker and has no saved address) - restricted
 * coupons simply won't apply in that case, unrestricted ones still will.
 */
export const getResolvedHubIdSync = () => {
    let coords = state.userLocation;
    if (!coords && state.isLoggedIn && state.userDetails?.addresses?.length) {
        const primary = state.userDetails.addresses[0];
        const lat = parseFloat(primary?.lat);
        const lon = parseFloat(primary?.lon);
        if (!isNaN(lat) && !isNaN(lon) && (lat !== 0 || lon !== 0)) {
            coords = { lat, lon };
        }
    }
    if (!coords) return null;

    let nearest = null;
    let nearestDistance = Infinity;
    (state.hubs || []).forEach(hub => {
        if (!hub.isActive) return;
        const distance = haversineDistance(coords, { lat: hub.lat, lon: hub.lon });
        if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = hub;
        }
    });
    return nearest ? nearest.hubId : null;
};

/**
 * Powers the informational "Check Service Availability" pincode widget on service pages.
 */
export const checkServiceAvailability = async (pincode, serviceSegment) => {
    if (!pincode || pincode.length !== 6) {
        return { available: false, message: "Invalid Pincode" };
    }

    await ensureHubsLoaded();
    const userCoords = await getCoordsForPincode(pincode);
    if (!userCoords) {
        return { available: false, message: "Could not verify pincode." };
    }

    const result = findNearestHub(userCoords, serviceSegment);
    if (result) {
        return { available: true, message: `Available in your area! Nearest hub: ${result.hub.name}` };
    }
    return { available: false, message: "Not available in your area yet. Coming soon!" };
};

const parseSlotDateTime = (dateStr, timeStr) => {
    const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(timeStr || '').trim());
    if (!match) return null;
    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const period = match[3].toUpperCase();
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;

    const [year, month, day] = String(dateStr).split('-').map(Number);
    if (!year || !month || !day) return null;
    return new Date(year, month - 1, day, hours, minutes, 0, 0);
};

/**
 * True if a hub+date+time is blocked by a one-off ('date') or recurring ('recurring',
 * matched by day-of-week) admin block. Blocks are always scoped to a single hubId.
 */
export const isSlotBlocked = (hubId, dateStr, timeStr, slotBlocks) => {
    const dayOfWeek = new Date(`${dateStr}T00:00:00`).getDay();
    return (slotBlocks || []).some(block => {
        if (String(block.hubId) !== String(hubId) || block.time !== timeStr) return false;
        if (block.type === 'date') return block.date === dateStr;
        if (block.type === 'recurring') {
            return Array.isArray(block.daysOfWeek) && block.daysOfWeek.map(Number).includes(dayOfWeek);
        }
        return false;
    });
};

/**
 * True if the slot is still bookable given the hub's minimum advance-booking window.
 */
export const isWithinBookingWindow = (hub, dateStr, timeStr) => {
    const minHours = parseFloat(hub?.minBookingWindowHours) || 0;
    if (minHours <= 0) return true;
    const slotDateTime = parseSlotDateTime(dateStr, timeStr);
    if (!slotDateTime) return true;
    const cutoff = new Date(Date.now() + minHours * 60 * 60 * 1000);
    return slotDateTime >= cutoff;
};
