import * as state from '../state.js';
import * as api from '../api.js';

export const ADDON_PRODUCTS = [
    { id: 'addon-trim-restoration',      name: 'Trim Restoration',           price: 595,  icon: 'fa-paint-brush', image: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20Care%20Video%20%26%20Images/Trim%20restoration.webp' },
    { id: 'addon-headlight-restoration', name: 'Head Light Restoration',      price: 600,  icon: 'fa-lightbulb',   image: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20Care%20Video%20%26%20Images/Head%20Light%20Restoration.webp' },
    { id: 'addon-chrome-polish',         name: 'Chrome Polish',               price: 370,  icon: 'fa-star',        image: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20Care%20Video%20%26%20Images/New%20Chrome.webp' },
    { id: 'addon-bug-tar-remover',       name: 'Bug And Tar Remover',         price: 250,  icon: 'fa-bug',         image: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20Care%20Video%20%26%20Images/Bird%20Droppings.webp' },
    { id: 'addon-odor-blast',            name: 'Odor Blast',                  price: 700,  icon: 'fa-wind',        image: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20Care%20Video%20%26%20Images/Oder%20blaster%20s1.webp' },
    { id: 'addon-ac-cleaning',           name: 'AC Cleaning + Neutralizer',   price: 999,  icon: 'fa-snowflake',   image: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20Care%20Video%20%26%20Images/Ac%20Cleaning%20%2BNeturalizer.webp' },
    { id: 'addon-windscreen-repellent',  name: 'Windscreen Repellent',        price: 510,  icon: 'fa-tint',        image: null },
];

/**
 * Hub IDs an addon is restricted to, per the admin panel's "Boost Add-ons" card
 * (state.addonAvailability, fetched from the AddonAvailability sheet). No entry
 * or an empty list means "available at every hub" - same convention as coupons.
 */
const getAddonHubIds = (addonId) => {
    const entry = (state.addonAvailability || []).find(a => a.id === addonId);
    return Array.isArray(entry?.hubIds) ? entry.hubIds : [];
};

/**
 * Addon products the customer can actually see at their resolved hub. Mirrors
 * getEligibleCoupons() in lib/coupons.js: unrestricted addons always pass,
 * restricted ones only pass if hubId (possibly null, if location isn't known
 * yet) is in their allowed list.
 */
export const getAddonProductsForHub = (hubId = null) => {
    return ADDON_PRODUCTS.filter(addon => {
        const hubIds = getAddonHubIds(addon.id);
        return hubIds.length === 0 || hubIds.includes(hubId);
    });
};

// ── Add-ons need a main service ──────────────────────────────────────────────
// Add-ons — the cart's "Boost Your Service" lines above, plus any service the admin flagged
// "Add-on" (services.isAddon, e.g. the Car Care "Bug And Tar Remover") — are done during a Car Wash
// / Car Care visit, so an order made up of add-ons alone can't be checked out.

const MAIN_SERVICE_SEGMENTS = ['car wash', 'car care'];

// Segment + add-on flag of the service behind a cart line: live from state.services when it's
// loaded (so re-flagging a service applies at once), else the snapshot addToCart() keeps on the
// line. null for a line from before that snapshot existed whose service isn't loaded yet.
const getCartLineService = (item) => {
    const service = state.services.find(s => s.id === item.id);
    if (service) return { segment: service.segment, isAddon: !!service.isAddon };
    if (item.segment !== undefined) return { segment: item.segment, isAddon: !!item.isAddonService };
    return null;
};

const isAddonLine = (item) => item.isAddon || !!getCartLineService(item)?.isAddon;

const isMainServiceLine = (item) => {
    if (item.isAddon) return false;
    const service = getCartLineService(item);
    return !!service && !service.isAddon && MAIN_SERVICE_SEGMENTS.includes(service.segment?.trim().toLowerCase());
};

/**
 * The cart's add-on lines when there's no main Car Wash / Car Care service for them to go with —
 * empty when the cart can check out. The cart page and every checkout step refuse a non-empty one.
 */
export const getUnaccompaniedAddons = (cart = state.cart) => {
    const addons = cart.filter(isAddonLine);
    return addons.length > 0 && !cart.some(isMainServiceLine) ? addons : [];
};

// "Bug And Tar Remover is an add-on, so it ..." / "A, B and C are add-ons, so they ..."
export const describeUnaccompaniedAddons = (addons) => {
    const names = [...new Set(addons.map(item => item.name))];
    const several = names.length > 1;
    const list = several ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    return `${list} ${several ? 'are add-ons, so they' : 'is an add-on, so it'} can only be booked with a main Car Wash or Car Care service in the same order.`;
};

// Opening /my-order or a checkout page directly leaves state.services empty, so a line added before
// addToCart() kept a snapshot can't be classified until the catalog loads. Resolves true if it
// had to load anything (callers re-check then); a failed load is retried on the next call.
let servicesLoad = null;
export const loadServicesForCartLines = async (cart = state.cart) => {
    if (!cart.some(item => !item.isAddon && !getCartLineService(item))) return false;
    if (!servicesLoad) {
        servicesLoad = api.fetchAllServices().then(services => state.setServices(services)).catch(err => {
            console.error('Failed to load services for the cart:', err);
            servicesLoad = null;
        });
    }
    await servicesLoad;
    return true;
};
