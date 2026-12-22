import { updatePageMetadata, showNotification } from '../lib/utils.js';
import { setButtonLoadingState } from '../dom-helpers.js';
import { loadLeaflet } from '../lib/leaflet.js';
import { ADDON_PRODUCTS } from '../lib/addonProducts.js';
import * as api from '../api.js';
import { renderServicesSection, loadServicesData, bindServicesListeners, setAdminStorageMode } from './adminServices.js';
import { renderHomepageContentSection, loadHomepageContentData, bindHomepageContentListeners } from './adminHomepageContent.js';
import { renderCarDatabaseSection, loadCarDatabaseData, bindCarDatabaseListeners, setCarDbStorageMode } from './adminCarDatabase.js';
import { renderProductCategoriesSection, loadProductCategoriesData, bindProductCategoriesListeners } from './adminProductCategories.js';
import { renderLeadsSection, loadLeadsData, bindLeadsListeners, setLeadsStorageMode } from './adminLeads.js';
import { renderOrdersSection, loadOrdersData, bindOrdersListeners, setOrdersStorageMode } from './adminOrders.js';
import { renderCustomersSection, loadCustomersData, bindCustomersListeners, setCustomersStorageMode } from './adminCustomers.js';
import { renderTrafficSection, loadTrafficData, bindTrafficListeners } from './adminTraffic.js';
import { renderPpfStudioSection, loadPpfStudioData, bindPpfStudioListeners, setPpfStudioStorageMode } from './adminPpfStudio.js';

const DEFAULT_TIME_SLOTS = ['09:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '01:00 PM', '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM', '06:00 PM'];
const DEFAULT_HUB_COORDS = { lat: 23.4063, lon: 88.5022 }; // Krishnanagar - matches the site's existing default location
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

let hubsCache = [];
let slotBlocksCache = [];
let couponsCache = [];
let addonAvailabilityCache = [];
let editingHubId = null;
let editingCouponCode = null;
let editingAddonId = null;
let editingTimeSlots = [...DEFAULT_TIME_SLOTS];
let hubMap = null;
let hubMarker = null;
let isDevManagerEligible = false;

const generateStrongPassword = () => {
    const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => charset[b % charset.length]).join('');
};

// Admin auth now lives entirely server-side (a real session cookie the Worker verifies on every
// write) — there is no more client-stored password hash or forgeable "logged in" flag to check.
const logout = async () => {
    await api.adminLogout();
    renderAdminPage();
};

// ── Sidebar navigation ───────────────────────────────────────────────────────

const NAV_GROUPS = [
    { label: 'Catalog', items: [
        { id: 'services', label: 'Services', icon: 'fa-tags' },
        { id: 'products', label: 'Products', icon: 'fa-shopping-bag' },
        { id: 'product-categories', label: 'Product Categories', icon: 'fa-layer-group' },
        { id: 'cars', label: 'Car Database', icon: 'fa-car' },
    ] },
    { label: 'Orders & Bookings', items: [
        { id: 'orders', label: 'Booked Orders', icon: 'fa-receipt' },
    ] },
    { label: 'Customers & Leads', items: [
        { id: 'customers', label: 'Customers List', icon: 'fa-users' },
        { id: 'leads', label: 'Customer Leads', icon: 'fa-user-check' },
    ] },
    { label: 'PPF, Ceramic & Graphene', items: [
        { id: 'ppf-studio', label: 'Packages, Tiers & Coverage', icon: 'fa-shield-alt' },
    ] },
    { label: 'Homepage & Content', items: [
        { id: 'homepage', label: 'Reels, Testimonials & Banners', icon: 'fa-house' },
    ] },
    { label: 'Operations', items: [
        { id: 'hubs', label: 'Hubs & Outlets', icon: 'fa-map-marker-alt' },
        { id: 'slot-blocks', label: 'Blocked Slots', icon: 'fa-calendar-times' },
    ] },
    { label: 'Marketing & Analytics', items: [
        { id: 'traffic', label: 'Traffic & Visitors', icon: 'fa-chart-line' },
        { id: 'coupons', label: 'Coupons', icon: 'fa-percent' },
        { id: 'addons', label: 'Boost Add-ons', icon: 'fa-plus-circle' },
    ] },
    { label: 'Account', items: [
        { id: 'account', label: 'Change Password', icon: 'fa-key' },
    ] },
];
const DEFAULT_SECTION = 'services';
let activeSection = DEFAULT_SECTION;

const renderSidebarNav = () => NAV_GROUPS.map(group => `
    <div class="admin-nav-group">
        <div class="admin-nav-group-label">${group.label}</div>
        ${group.items.map(item => `
            <button type="button" class="admin-nav-item ${activeSection === item.id ? 'active' : ''}" data-section="${item.id}">
                <i class="fas ${item.icon}"></i> ${item.label}
            </button>`).join('')}
    </div>`).join('');

const renderMobileNavSelect = () => `
    <select id="admin-mobile-nav-select" class="admin-mobile-nav-select" aria-label="Admin section">
        ${NAV_GROUPS.map(group => `
            <optgroup label="${group.label}">
                ${group.items.map(item => `<option value="${item.id}" ${activeSection === item.id ? 'selected' : ''}>${item.label}</option>`).join('')}
            </optgroup>`).join('')}
    </select>`;

// "Products" is a dedicated nav entry but not a separate CRUD system — physical products are
// just services filed under the "Our Products" segment, so it reuses the exact same Services
// table/form (renderServicesSection/loadServicesData/bindServicesListeners in adminServices.js)
// pre-filtered to that segment, instead of duplicating the whole form for a second time.
const PRODUCTS_SEGMENT = 'Our Products';

const switchSection = (sectionId) => {
    activeSection = sectionId;
    const targetSection = sectionId === 'products' ? 'services' : sectionId;
    document.querySelectorAll('.admin-section').forEach(el => {
        el.style.display = el.dataset.section === targetSection ? '' : 'none';
    });
    document.querySelectorAll('.admin-nav-item').forEach(el => {
        el.classList.toggle('active', el.dataset.section === sectionId);
    });
    const mobileSelect = document.getElementById('admin-mobile-nav-select');
    if (mobileSelect) mobileSelect.value = sectionId;
    document.querySelector('.admin-main')?.scrollIntoView({ behavior: 'instant', block: 'start' });

    if (sectionId === 'products') {
        const filterSelect = document.getElementById('service-segment-filter');
        if (filterSelect && filterSelect.value !== PRODUCTS_SEGMENT) {
            filterSelect.value = PRODUCTS_SEGMENT;
            filterSelect.dispatchEvent(new Event('change', { bubbles: true }));
        }
        // Quality-of-life: if the "Add New Service" form is sitting at its blank/new state,
        // pre-select "Our Products" so creating a product doesn't require picking it manually.
        const segmentSelect = document.getElementById('svc-segment');
        if (segmentSelect && segmentSelect.value === '') {
            segmentSelect.value = PRODUCTS_SEGMENT;
            segmentSelect.dispatchEvent(new Event('change', { bubbles: true }));
        }
    } else if (sectionId === 'orders') {
        loadOrdersData(hubsCache);
    } else if (sectionId === 'customers') {
        loadCustomersData();
    } else if (sectionId === 'leads') {
        loadLeadsData();
    } else if (sectionId === 'traffic') {
        loadTrafficData();
    }
};

// ── Coupons ──────────────────────────────────────────────────────────────────

const COUPON_SCOPE_LABELS = { all: 'All Orders', services: 'Services Only', products: 'Products Only' };
const couponScopeBadge = (appliesTo) => {
    const scope = COUPON_SCOPE_LABELS[appliesTo] ? appliesTo : 'all';
    return `<span class="status-badge scope-${scope}">${COUPON_SCOPE_LABELS[scope]}</span>`;
};

const renderCouponTable = () => {
    if (couponsCache.length === 0) return '<p class="admin-empty">No coupons yet. Create one below.</p>';
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Code</th><th>Type</th><th>Discount</th><th>Min Order</th>
                        <th>Max Disc.</th><th>Expiry</th><th>Scope</th><th>Hubs</th><th>Status</th><th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${couponsCache.map(c => {
                        const hubsLabel = c.appliesTo === 'products'
                            ? 'N/A (Products)'
                            : (!Array.isArray(c.hubIds) || c.hubIds.length === 0
                                ? 'All Hubs'
                                : c.hubIds.map(id => hubsCache.find(h => h.hubId === id)?.name || id).join(', '));
                        return `
                        <tr class="${c.isActive ? '' : 'row-inactive'}">
                            <td><strong>${c.code}</strong></td>
                            <td>${c.type === 'percentage' ? 'Percentage' : 'Flat Amount'}</td>
                            <td>${c.type === 'percentage' ? `${c.value}% off` : `₹${c.value} off`}</td>
                            <td>${c.minOrder ? '₹' + c.minOrder : '—'}</td>
                            <td>${c.maxDiscount ? '₹' + c.maxDiscount : '—'}</td>
                            <td>${c.expiryDate || 'No expiry'}</td>
                            <td>${couponScopeBadge(c.appliesTo)}</td>
                            <td>${hubsLabel}</td>
                            <td><span class="status-badge ${c.isActive ? 'active' : 'inactive'}">${c.isActive ? 'Active' : 'Inactive'}</span></td>
                            <td class="action-cell">
                                <button class="admin-btn-sm edit-coupon-btn" data-code="${c.code}">Edit</button>
                                <button class="admin-btn-sm toggle-coupon-btn" data-code="${c.code}">${c.isActive ? 'Deactivate' : 'Activate'}</button>
                                <button class="admin-btn-sm danger delete-coupon-btn" data-code="${c.code}">Delete</button>
                            </td>
                        </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>`;
};

const renderCouponForm = () => {
    const editing = editingCouponCode ? couponsCache.find(c => c.code === editingCouponCode) : null;
    const selectedHubIds = Array.isArray(editing?.hubIds) ? editing.hubIds : [];
    const isAllHubs = selectedHubIds.length === 0;
    return `
    <div class="admin-card">
        <h3 id="coupon-form-title">${editingCouponCode ? 'Edit Coupon' : 'Create New Coupon'}</h3>
        <div class="admin-form-grid">
            <div class="form-group">
                <label>Coupon Code *</label>
                <input type="text" id="ac-code" class="form-group-input" placeholder="e.g. SAVE20" style="text-transform:uppercase" value="${editing?.code || ''}" ${editingCouponCode ? 'disabled' : ''}>
            </div>
            <div class="form-group">
                <label>Discount Type *</label>
                <select id="ac-type" class="form-group-input">
                    <option value="percentage" ${editing?.type !== 'fixed' ? 'selected' : ''}>Percentage (%) — e.g. 10% off</option>
                    <option value="fixed" ${editing?.type === 'fixed' ? 'selected' : ''}>Flat Amount (₹) — e.g. ₹50 off</option>
                </select>
            </div>
            <div class="form-group">
                <label>Discount Value *</label>
                <input type="number" id="ac-value" class="form-group-input" placeholder="e.g. 10" min="1" value="${editing?.value || ''}">
            </div>
            <div class="form-group">
                <label>Order Type *</label>
                <select id="ac-applies-to" class="form-group-input">
                    <option value="all" ${!editing || editing.appliesTo === 'all' ? 'selected' : ''}>All Orders</option>
                    <option value="services" ${editing?.appliesTo === 'services' ? 'selected' : ''}>Services Only (Car Wash, Care, Tyre, Battery, Servicing)</option>
                    <option value="products" ${editing?.appliesTo === 'products' ? 'selected' : ''}>Products Only (Our Products)</option>
                </select>
            </div>
            <div class="form-group">
                <label>Min Order Amount (₹)</label>
                <input type="number" id="ac-min" class="form-group-input" placeholder="0 = no minimum" min="0" value="${editing?.minOrder || ''}">
            </div>
            <div class="form-group">
                <label>Max Discount Cap (₹)</label>
                <input type="number" id="ac-max" class="form-group-input" placeholder="Leave empty = no cap" min="0" value="${editing?.maxDiscount ?? ''}">
            </div>
            <div class="form-group">
                <label>Expiry Date</label>
                <input type="date" id="ac-expiry" class="form-group-input" value="${editing?.expiryDate || ''}">
            </div>
        </div>

        <div id="coupon-hub-restriction-group" class="form-group" style="margin-top:14px;${editing?.appliesTo === 'products' ? 'display:none' : ''}">
            <label>Hub Restriction</label>
            <p style="font-size:12px;color:var(--text-secondary);margin:-2px 0 8px">Doorstep-service coverage areas — not applicable to Products Only coupons.</p>
            <label class="day-checkbox"><input type="checkbox" id="coupon-all-hubs-checkbox" ${isAllHubs ? 'checked' : ''}> All Hubs</label>
            <div id="coupon-hub-picker" class="hub-days-checkboxes" style="margin-top:8px;${isAllHubs ? 'display:none' : ''}">
                ${hubsCache.map(h => `<label class="day-checkbox"><input type="checkbox" class="coupon-hub-checkbox" value="${h.hubId}" ${selectedHubIds.includes(h.hubId) ? 'checked' : ''}> ${h.name}</label>`).join('') || '<span class="admin-empty" style="padding:4px 0">No hubs configured yet.</span>'}
            </div>
        </div>

        <div style="margin-top:18px;display:flex;gap:10px;align-items:center">
            <button class="auth-btn" id="save-coupon-btn" style="max-width:220px">
                <i class="fas fa-save"></i> ${editingCouponCode ? 'Update Coupon' : 'Create Coupon'}
            </button>
            <button class="admin-btn-sm" id="cancel-coupon-edit-btn" style="${editingCouponCode ? '' : 'display:none'}">Cancel Edit</button>
        </div>
        <div id="create-coupon-msg" style="margin-top:10px;font-size:14px"></div>
    </div>`;
};

const resetCouponForm = () => {
    editingCouponCode = null;
    const formArea = document.getElementById('coupon-form-area');
    if (formArea) formArea.innerHTML = renderCouponForm();
};

const handleEditCoupon = (code) => {
    editingCouponCode = code;
    const formArea = document.getElementById('coupon-form-area');
    if (!formArea) return;
    formArea.innerHTML = renderCouponForm();
    formArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const handleSaveCoupon = async () => {
    const btn = document.getElementById('save-coupon-btn');
    const msgEl = document.getElementById('create-coupon-msg');
    const code = (document.getElementById('ac-code')?.value || '').trim().toUpperCase();
    const type = document.getElementById('ac-type')?.value;
    const value = parseFloat(document.getElementById('ac-value')?.value);
    const minOrder = parseFloat(document.getElementById('ac-min')?.value) || 0;
    const maxDiscount = parseFloat(document.getElementById('ac-max')?.value) || null;
    const expiryDate = document.getElementById('ac-expiry')?.value || null;
    const appliesTo = document.getElementById('ac-applies-to')?.value || 'all';
    const isAllHubs = document.getElementById('coupon-all-hubs-checkbox')?.checked;
    // Products aren't tied to a doorstep-service hub, so a Products Only coupon is always unrestricted
    // regardless of whatever the (hidden) hub picker still holds from before Order Type was switched.
    const hubIds = (appliesTo === 'products' || isAllHubs) ? [] : Array.from(document.querySelectorAll('.coupon-hub-checkbox:checked')).map(cb => cb.value);

    if (!code) { msgEl.textContent = 'Coupon code is required.'; msgEl.style.color = '#ef4444'; return; }
    if (!value || value <= 0) { msgEl.textContent = 'Discount value must be greater than 0.'; msgEl.style.color = '#ef4444'; return; }
    if (type === 'percentage' && value > 100) { msgEl.textContent = 'Percentage discount cannot exceed 100%.'; msgEl.style.color = '#ef4444'; return; }
    if (!editingCouponCode && couponsCache.find(c => c.code === code)) { msgEl.textContent = 'A coupon with this code already exists.'; msgEl.style.color = '#ef4444'; return; }

    setButtonLoadingState(btn, true);
    const existing = editingCouponCode ? couponsCache.find(c => c.code === editingCouponCode) : null;
    const couponData = { code, type, value, minOrder, maxDiscount, expiryDate, isActive: existing ? existing.isActive : true, hubIds, appliesTo };

    const success = await api.saveCoupon(couponData);
    setButtonLoadingState(btn, false);
    if (success) {
        msgEl.textContent = `✓ Coupon "${code}" saved successfully!`;
        msgEl.style.color = '#22c55e';
        await loadAdminData();
        resetCouponForm();
    } else {
        msgEl.textContent = 'Failed to save coupon.';
        msgEl.style.color = '#ef4444';
    }
};

// ── Hubs & Outlets ───────────────────────────────────────────────────────────

const renderHubsTable = () => {
    if (hubsCache.length === 0) return '<p class="admin-empty">No hubs yet. Add one below.</p>';
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Name</th><th>Coordinates</th><th>Wash Radius</th><th>Care Radius</th><th>Tyre Radius</th>
                        <th>Capacity/Slot</th><th>Booking Window</th><th>Free Radius (Wash/Care/Tyre)</th><th>Fee Beyond</th><th>Status</th><th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${hubsCache.map(h => `
                        <tr class="${h.isActive ? '' : 'row-inactive'}">
                            <td><strong>${h.name}</strong></td>
                            <td>${Number(h.lat).toFixed(4)}, ${Number(h.lon).toFixed(4)}</td>
                            <td>${h.radiusKm_carWash || 0} km</td>
                            <td>${h.radiusKm_carCare || 0} km</td>
                            <td>${h.radiusKm_tyreReplacement || 0} km</td>
                            <td>${h.capacityPerSlot || '— (unlimited)'}</td>
                            <td>${h.minBookingWindowHours || 0} hrs</td>
                            <td>${h.freeRadiusKm_carWash || 0} km / ${h.freeRadiusKm_carCare || 0} km / ${h.freeRadiusKm_tyreReplacement || 0} km</td>
                            <td>${h.chargePerKm ? '₹' + h.chargePerKm + '/km' : '— (no fee)'}</td>
                            <td><span class="status-badge ${h.isActive ? 'active' : 'inactive'}">${h.isActive ? 'Active' : 'Inactive'}</span></td>
                            <td class="action-cell">
                                <button class="admin-btn-sm edit-hub-btn" data-hub-id="${h.hubId}">Edit</button>
                                <button class="admin-btn-sm toggle-hub-btn" data-hub-id="${h.hubId}">${h.isActive ? 'Deactivate' : 'Activate'}</button>
                                <button class="admin-btn-sm danger delete-hub-btn" data-hub-id="${h.hubId}">Delete</button>
                            </td>
                        </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
};

const renderSlotChipsHtml = () => {
    if (editingTimeSlots.length === 0) return '<span class="admin-empty" style="padding:6px 0;display:inline-block">No slots added yet.</span>';
    return editingTimeSlots.map((slot, i) => `
        <span class="hub-slot-chip">${slot} <button type="button" class="remove-slot-chip-btn" data-index="${i}" aria-label="Remove ${slot}">&times;</button></span>
    `).join('');
};

const renderHubForm = () => `
    <div class="admin-card">
        <h3 id="hub-form-title">${editingHubId ? 'Edit Hub' : 'Add New Hub'}</h3>
        <div class="admin-form-grid">
            <div class="form-group">
                <label>Hub Name *</label>
                <input type="text" id="hub-name" class="form-group-input" placeholder="e.g. Krishnanagar Outlet">
            </div>
            <div class="form-group">
                <label>Car Wash Radius (km)</label>
                <input type="number" id="hub-radius-wash" class="form-group-input" min="0" step="0.1" placeholder="e.g. 10">
            </div>
            <div class="form-group">
                <label>Car Care Radius (km)</label>
                <input type="number" id="hub-radius-care" class="form-group-input" min="0" step="0.1" placeholder="e.g. 25">
            </div>
            <div class="form-group">
                <label>Tyre Replacement Radius (km)</label>
                <input type="number" id="hub-radius-tyre" class="form-group-input" min="0" step="0.1" placeholder="e.g. 25">
            </div>
            <div class="form-group">
                <label>Capacity per Slot</label>
                <input type="number" id="hub-capacity" class="form-group-input" min="0" placeholder="0 = unlimited">
            </div>
            <div class="form-group">
                <label>Min. Booking Window (hours)</label>
                <input type="number" id="hub-booking-window" class="form-group-input" min="0" step="0.5" placeholder="e.g. 2">
            </div>
            <div class="form-group">
                <label>Free Radius - Car Wash (km)</label>
                <input type="number" id="hub-free-radius-wash" class="form-group-input" min="0" step="0.1" placeholder="0 = no free radius">
            </div>
            <div class="form-group">
                <label>Free Radius - Car Care (km)</label>
                <input type="number" id="hub-free-radius-care" class="form-group-input" min="0" step="0.1" placeholder="0 = no free radius">
            </div>
            <div class="form-group">
                <label>Free Radius - Tyre Replacement (km)</label>
                <input type="number" id="hub-free-radius-tyre" class="form-group-input" min="0" step="0.1" placeholder="0 = no free radius">
            </div>
            <div class="form-group">
                <label>Convenience Fee (₹/km beyond free radius)</label>
                <input type="number" id="hub-charge-per-km" class="form-group-input" min="0" step="0.5" placeholder="0 = no fee">
            </div>
        </div>

        <div class="form-group" style="margin-top:14px">
            <div class="hub-map-label-row">
                <label style="margin:0">Location (drag the pin, or type coordinates directly)</label>
                <button type="button" class="admin-btn-sm" id="hub-use-location-btn"><i class="fas fa-crosshairs"></i> Use Current Location</button>
            </div>
            <div class="admin-form-grid" style="margin-bottom:10px">
                <div class="form-group">
                    <label>Latitude</label>
                    <input type="number" id="hub-lat" class="form-group-input" step="0.000001" placeholder="e.g. 23.4063">
                </div>
                <div class="form-group">
                    <label>Longitude</label>
                    <input type="number" id="hub-lon" class="form-group-input" step="0.000001" placeholder="e.g. 88.5022">
                </div>
            </div>
            <div id="hub-map" class="hub-map-container"></div>
        </div>

        <div class="form-group" style="margin-top:14px">
            <label>Time Slots</label>
            <div class="hub-slot-chip-row">
                <input type="text" id="hub-slot-input" class="form-group-input" placeholder="e.g. 09:00 AM" style="max-width:160px">
                <button type="button" class="admin-btn-sm" id="hub-add-slot-btn">Add Slot</button>
            </div>
            <div id="hub-slot-chips" class="hub-slot-chips">${renderSlotChipsHtml()}</div>
        </div>

        <div style="margin-top:18px;display:flex;gap:10px;align-items:center">
            <button class="auth-btn" id="save-hub-btn" style="max-width:220px">
                <i class="fas fa-save"></i> ${editingHubId ? 'Update Hub' : 'Save Hub'}
            </button>
            <button class="admin-btn-sm" id="cancel-hub-edit-btn" style="${editingHubId ? '' : 'display:none'}">Cancel Edit</button>
        </div>
        <div id="save-hub-msg" style="margin-top:10px;font-size:14px"></div>
    </div>`;

const initHubMap = async (lat, lon) => {
    // Everything here runs inside one try/catch (not just the loadLeaflet await) because
    // this fires unawaited from resetHubForm()/handleEditHub() - any uncaught throw here
    // (e.g. a stale Leaflet container reference) becomes an unhandled rejection that trips
    // the app's global error boundary and blanks the entire page, not just this widget.
    try {
        await loadLeaflet();
        const mapContainer = document.getElementById('hub-map');
        if (!mapContainer) return;

        const centerLat = lat != null ? lat : DEFAULT_HUB_COORDS.lat;
        const centerLon = lon != null ? lon : DEFAULT_HUB_COORDS.lon;

        if (hubMap) {
            hubMap.remove();
            hubMap = null;
            hubMarker = null;
        }

        hubMap = L.map('hub-map').setView([centerLat, centerLon], lat != null ? 15 : 12);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(hubMap);

        hubMarker = L.marker([centerLat, centerLon], { draggable: true }).addTo(hubMap);
        hubMarker.on('dragend', (event) => {
            const latlng = event.target.getLatLng();
            document.getElementById('hub-lat').value = latlng.lat;
            document.getElementById('hub-lon').value = latlng.lng;
        });

        document.getElementById('hub-lat').value = centerLat;
        document.getElementById('hub-lon').value = centerLon;
    } catch (error) {
        console.error('Failed to initialize hub map:', error);
        showNotification('Could not load the map. You can still fill in the form manually.', 'error');
    }
};

const resetHubForm = () => {
    editingHubId = null;
    editingTimeSlots = [...DEFAULT_TIME_SLOTS];
    const formArea = document.getElementById('hub-form-area');
    if (!formArea) return;
    formArea.innerHTML = renderHubForm();
    initHubMap(null, null);
};

const handleEditHub = (hubId) => {
    const hub = hubsCache.find(h => h.hubId === hubId);
    if (!hub) return;
    editingHubId = hubId;
    editingTimeSlots = Array.isArray(hub.timeSlots) && hub.timeSlots.length > 0 ? [...hub.timeSlots] : [...DEFAULT_TIME_SLOTS];

    const formArea = document.getElementById('hub-form-area');
    if (!formArea) return;
    formArea.innerHTML = renderHubForm();

    document.getElementById('hub-name').value = hub.name || '';
    document.getElementById('hub-radius-wash').value = hub.radiusKm_carWash || '';
    document.getElementById('hub-radius-care').value = hub.radiusKm_carCare || '';
    document.getElementById('hub-radius-tyre').value = hub.radiusKm_tyreReplacement || '';
    document.getElementById('hub-capacity').value = hub.capacityPerSlot || '';
    document.getElementById('hub-booking-window').value = hub.minBookingWindowHours || '';
    document.getElementById('hub-free-radius-wash').value = hub.freeRadiusKm_carWash || '';
    document.getElementById('hub-free-radius-care').value = hub.freeRadiusKm_carCare || '';
    document.getElementById('hub-free-radius-tyre').value = hub.freeRadiusKm_tyreReplacement || '';
    document.getElementById('hub-charge-per-km').value = hub.chargePerKm || '';

    initHubMap(hub.lat, hub.lon);
    formArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const handleSaveHub = async () => {
    const btn = document.getElementById('save-hub-btn');
    const msgEl = document.getElementById('save-hub-msg');
    const name = document.getElementById('hub-name')?.value.trim();
    const lat = parseFloat(document.getElementById('hub-lat')?.value);
    const lon = parseFloat(document.getElementById('hub-lon')?.value);
    const radiusWash = parseFloat(document.getElementById('hub-radius-wash')?.value) || 0;
    const radiusCare = parseFloat(document.getElementById('hub-radius-care')?.value) || 0;
    const radiusTyre = parseFloat(document.getElementById('hub-radius-tyre')?.value) || 0;
    const capacity = parseInt(document.getElementById('hub-capacity')?.value, 10) || 0;
    const bookingWindow = parseFloat(document.getElementById('hub-booking-window')?.value) || 0;
    const freeRadiusWash = parseFloat(document.getElementById('hub-free-radius-wash')?.value) || 0;
    const freeRadiusCare = parseFloat(document.getElementById('hub-free-radius-care')?.value) || 0;
    const freeRadiusTyre = parseFloat(document.getElementById('hub-free-radius-tyre')?.value) || 0;
    const chargePerKm = parseFloat(document.getElementById('hub-charge-per-km')?.value) || 0;

    if (!name) { msgEl.textContent = 'Hub name is required.'; msgEl.style.color = '#ef4444'; return; }
    if (isNaN(lat) || isNaN(lon)) { msgEl.textContent = 'Please set a location on the map.'; msgEl.style.color = '#ef4444'; return; }
    if (editingTimeSlots.length === 0) { msgEl.textContent = 'Add at least one time slot.'; msgEl.style.color = '#ef4444'; return; }

    setButtonLoadingState(btn, true);
    const hubId = editingHubId || ('hub_' + Date.now());
    const existing = hubsCache.find(h => h.hubId === editingHubId);
    const hubData = {
        hubId,
        name,
        lat,
        lon,
        isActive: existing ? existing.isActive : true,
        radiusKm_carWash: radiusWash,
        radiusKm_carCare: radiusCare,
        radiusKm_tyreReplacement: radiusTyre,
        timeSlots: editingTimeSlots,
        capacityPerSlot: capacity,
        minBookingWindowHours: bookingWindow,
        freeRadiusKm_carWash: freeRadiusWash,
        freeRadiusKm_carCare: freeRadiusCare,
        freeRadiusKm_tyreReplacement: freeRadiusTyre,
        chargePerKm,
    };

    const success = await api.saveHub(hubData);
    setButtonLoadingState(btn, false);
    if (success) {
        msgEl.textContent = `✓ Hub "${name}" saved successfully!`;
        msgEl.style.color = '#22c55e';
        await loadAdminData();
        resetHubForm();
    } else {
        msgEl.textContent = 'Failed to save hub.';
        msgEl.style.color = '#ef4444';
    }
};

// ── Blocked Slots ────────────────────────────────────────────────────────────

const renderSlotBlocksTable = () => {
    if (slotBlocksCache.length === 0) return '<p class="admin-empty">No blocked slots yet.</p>';
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>Hub</th><th>When</th><th>Time</th><th>Reason</th><th>Actions</th></tr></thead>
                <tbody>
                    ${slotBlocksCache.map(b => {
                        const hub = hubsCache.find(h => h.hubId === b.hubId);
                        const hubName = hub ? hub.name : b.hubId;
                        const whenText = b.type === 'date'
                            ? `On ${b.date}`
                            : `Every ${(b.daysOfWeek || []).map(d => DAY_NAMES[d]).join(', ') || '—'}`;
                        return `
                        <tr>
                            <td><strong>${hubName}</strong></td>
                            <td>${whenText}</td>
                            <td>${b.time}</td>
                            <td>${b.reason || '—'}</td>
                            <td class="action-cell"><button class="admin-btn-sm danger delete-block-btn" data-block-id="${b.blockId}">Delete</button></td>
                        </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>`;
};

const renderSlotBlockForm = () => `
    <div class="admin-card">
        <h3>Block a Slot</h3>
        <div class="admin-form-grid">
            <div class="form-group">
                <label>Hub *</label>
                <select id="block-hub-select" class="form-group-input">
                    <option value="">Select a hub</option>
                    ${hubsCache.map(h => `<option value="${h.hubId}">${h.name}</option>`).join('')}
                </select>
            </div>
            <div class="form-group">
                <label>Block Type *</label>
                <select id="block-type-select" class="form-group-input">
                    <option value="date">Specific Date</option>
                    <option value="recurring">Recurring (weekly)</option>
                </select>
            </div>
            <div class="form-group" id="block-date-group">
                <label>Date</label>
                <input type="date" id="block-date-input" class="form-group-input">
            </div>
            <div class="form-group" id="block-days-group" style="display:none">
                <label>Repeats On</label>
                <div class="hub-days-checkboxes">
                    ${DAY_NAMES.map((d, i) => `
                        <label class="day-checkbox"><input type="checkbox" value="${i}" class="block-day-checkbox"> ${d}</label>
                    `).join('')}
                </div>
            </div>
            <div class="form-group">
                <label>Time *</label>
                <select id="block-time-select" class="form-group-input">
                    <option value="">Select hub first</option>
                </select>
            </div>
            <div class="form-group">
                <label>Reason (optional)</label>
                <input type="text" id="block-reason-input" class="form-group-input" placeholder="e.g. Staff on leave">
            </div>
        </div>
        <button class="auth-btn" id="add-block-btn" style="max-width:220px;margin-top:8px">
            <i class="fas fa-ban"></i> Add Block
        </button>
        <div id="add-block-msg" style="margin-top:10px;font-size:14px"></div>
    </div>`;

const populateBlockTimeOptions = () => {
    const hubSelect = document.getElementById('block-hub-select');
    const timeSelect = document.getElementById('block-time-select');
    if (!hubSelect || !timeSelect) return;
    const hub = hubsCache.find(h => h.hubId === hubSelect.value);
    const slots = hub && Array.isArray(hub.timeSlots) ? hub.timeSlots : [];
    timeSelect.innerHTML = slots.length > 0
        ? slots.map(s => `<option value="${s}">${s}</option>`).join('')
        : '<option value="">Select hub first</option>';
};

const handleAddBlock = async () => {
    const btn = document.getElementById('add-block-btn');
    const msgEl = document.getElementById('add-block-msg');
    const hubId = document.getElementById('block-hub-select')?.value;
    const type = document.getElementById('block-type-select')?.value;
    const date = document.getElementById('block-date-input')?.value;
    const time = document.getElementById('block-time-select')?.value;
    const reason = document.getElementById('block-reason-input')?.value.trim();
    const daysOfWeek = Array.from(document.querySelectorAll('.block-day-checkbox:checked')).map(cb => parseInt(cb.value, 10));

    if (!hubId) { msgEl.textContent = 'Please select a hub.'; msgEl.style.color = '#ef4444'; return; }
    if (!time) { msgEl.textContent = 'Please select a time.'; msgEl.style.color = '#ef4444'; return; }
    if (type === 'date' && !date) { msgEl.textContent = 'Please pick a date.'; msgEl.style.color = '#ef4444'; return; }
    if (type === 'recurring' && daysOfWeek.length === 0) { msgEl.textContent = 'Pick at least one day.'; msgEl.style.color = '#ef4444'; return; }

    setButtonLoadingState(btn, true);
    const success = await api.saveSlotBlock({ hubId, type, date: type === 'date' ? date : '', daysOfWeek: type === 'recurring' ? daysOfWeek : [], time, reason });
    setButtonLoadingState(btn, false);

    if (success) {
        msgEl.textContent = '✓ Slot blocked successfully!';
        msgEl.style.color = '#22c55e';
        await loadAdminData();
    } else {
        msgEl.textContent = 'Failed to save block.';
        msgEl.style.color = '#ef4444';
    }
};

// ── Boost Add-ons (Hub Availability) ────────────────────────────────────────

const getAddonHubIds = (addonId) => {
    const entry = addonAvailabilityCache.find(a => a.id === addonId);
    return Array.isArray(entry?.hubIds) ? entry.hubIds : [];
};

const renderAddonAvailabilityTable = () => `
    <div class="admin-table-wrap">
        <table class="admin-table">
            <thead><tr><th>Add-on</th><th>Price</th><th>Available At</th><th>Actions</th></tr></thead>
            <tbody>
                ${ADDON_PRODUCTS.map(addon => {
                    const hubIds = getAddonHubIds(addon.id);
                    const hubsLabel = hubIds.length === 0
                        ? 'All Hubs'
                        : hubIds.map(id => hubsCache.find(h => h.hubId === id)?.name || id).join(', ');
                    return `
                    <tr>
                        <td><strong>${addon.name}</strong></td>
                        <td>₹${addon.price}</td>
                        <td>${hubsLabel}</td>
                        <td class="action-cell"><button class="admin-btn-sm edit-addon-avail-btn" data-addon-id="${addon.id}">Edit</button></td>
                    </tr>`;
                }).join('')}
            </tbody>
        </table>
    </div>`;

const renderAddonAvailabilityForm = () => {
    const addon = editingAddonId ? ADDON_PRODUCTS.find(a => a.id === editingAddonId) : null;
    if (!addon) return '';
    const selectedHubIds = getAddonHubIds(addon.id);
    const isAllHubs = selectedHubIds.length === 0;
    return `
    <div class="admin-card">
        <h3>Edit Availability — ${addon.name}</h3>
        <div class="form-group" style="margin-top:6px">
            <label>Available At</label>
            <label class="day-checkbox"><input type="checkbox" id="addon-all-hubs-checkbox" ${isAllHubs ? 'checked' : ''}> All Hubs</label>
            <div id="addon-hub-picker" class="hub-days-checkboxes" style="margin-top:8px;${isAllHubs ? 'display:none' : ''}">
                ${hubsCache.map(h => `<label class="day-checkbox"><input type="checkbox" class="addon-hub-checkbox" value="${h.hubId}" ${selectedHubIds.includes(h.hubId) ? 'checked' : ''}> ${h.name}</label>`).join('') || '<span class="admin-empty" style="padding:4px 0">No hubs configured yet.</span>'}
            </div>
        </div>
        <div style="margin-top:18px;display:flex;gap:10px;align-items:center">
            <button class="auth-btn" id="save-addon-avail-btn" style="max-width:220px"><i class="fas fa-save"></i> Save</button>
            <button class="admin-btn-sm" id="cancel-addon-avail-edit-btn">Cancel</button>
        </div>
        <div id="save-addon-avail-msg" style="margin-top:10px;font-size:14px"></div>
    </div>`;
};

const resetAddonAvailabilityForm = () => {
    editingAddonId = null;
    const formArea = document.getElementById('addon-avail-form-area');
    if (formArea) formArea.innerHTML = '';
};

const handleEditAddonAvailability = (addonId) => {
    editingAddonId = addonId;
    const formArea = document.getElementById('addon-avail-form-area');
    if (!formArea) return;
    formArea.innerHTML = renderAddonAvailabilityForm();
    formArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const handleSaveAddonAvailability = async () => {
    const btn = document.getElementById('save-addon-avail-btn');
    const msgEl = document.getElementById('save-addon-avail-msg');
    const isAllHubs = document.getElementById('addon-all-hubs-checkbox')?.checked;
    const hubIds = isAllHubs ? [] : Array.from(document.querySelectorAll('.addon-hub-checkbox:checked')).map(cb => cb.value);

    setButtonLoadingState(btn, true);
    const success = await api.saveAddonAvailability({ id: editingAddonId, hubIds });
    setButtonLoadingState(btn, false);
    if (success) {
        msgEl.textContent = `✓ Availability saved!`;
        msgEl.style.color = '#22c55e';
        await loadAdminData();
        resetAddonAvailabilityForm();
    } else {
        msgEl.textContent = 'Failed to save availability.';
        msgEl.style.color = '#ef4444';
    }
};

// ── Data loading & dashboard wiring ─────────────────────────────────────────

const loadAdminData = async () => {
    const [hubs, slotBlocks, coupons, addonAvailability] = await Promise.all([api.fetchHubs(), api.fetchSlotBlocks(), api.fetchCoupons(), api.fetchAddonAvailability()]);
    hubsCache = hubs;
    slotBlocksCache = slotBlocks;
    couponsCache = coupons;
    addonAvailabilityCache = addonAvailability;

    const hubTableArea = document.getElementById('hub-table-area');
    if (hubTableArea) hubTableArea.innerHTML = renderHubsTable();

    const blockFormArea = document.getElementById('slot-block-form-area');
    if (blockFormArea) blockFormArea.innerHTML = renderSlotBlockForm();

    const blockTableArea = document.getElementById('slot-blocks-table-area');
    if (blockTableArea) blockTableArea.innerHTML = renderSlotBlocksTable();

    const couponTableArea = document.getElementById('coupon-table-area');
    if (couponTableArea) couponTableArea.innerHTML = renderCouponTable();

    const couponFormArea = document.getElementById('coupon-form-area');
    if (couponFormArea) couponFormArea.innerHTML = renderCouponForm();

    const addonAvailTableArea = document.getElementById('addon-avail-table-area');
    if (addonAvailTableArea) addonAvailTableArea.innerHTML = renderAddonAvailabilityTable();

    const addonAvailFormArea = document.getElementById('addon-avail-form-area');
    if (addonAvailFormArea) addonAvailFormArea.innerHTML = renderAddonAvailabilityForm();

    // Load every admin section independently so a failure in one catalog endpoint
    // (for example, an older Worker missing a newer route) never blocks Orders, Customers, or Leads.
    const results = await Promise.allSettled([
        loadProductCategoriesData(),
        loadServicesData(),
        loadHomepageContentData(),
        loadPpfStudioData(),
        loadCarDatabaseData(),
        loadOrdersData(hubsCache),
        loadCustomersData(),
        loadLeadsData(),
        loadTrafficData(),
    ]);
    results.forEach((r, idx) => {
        if (r.status === 'rejected') {
            console.error(`[Admin] Section loader #${idx} failed:`, r.reason);
        }
    });
};

const sectionStyle = (id) => activeSection === id ? '' : 'display:none';

const renderDevManagerHashResetBox = ({ expanded = false, mode = 'login' } = {}) => {
    if (!isDevManagerEligible) return '';
    return `
    <div class="admin-card dev-manager-reset-card" id="dev-manager-reset-card" data-mode="${mode}">
        <div class="dev-manager-header">
            <span class="dev-manager-badge"><i class="fas fa-user-shield"></i> Development Manager &middot; Arup Mondal (9635590551)</span>
        </div>
        <h3>Admin Hash Password Reset</h3>
        <p class="dev-manager-desc">
            ${mode === 'login'
                ? 'Exclusive access: reset the server admin password hash directly without the previous password and enter the Admin Panel.'
                : 'Exclusive access: reset the server admin password hash directly without entering the current password.'}
        </p>
        ${expanded ? '' : `
            <button type="button" class="dev-manager-reset-toggle-btn" id="dm-open-reset-btn">
                <i class="fas fa-rotate-right"></i> Reset Admin Hash Password
            </button>
        `}
        <div id="dm-reset-form-wrap" class="${expanded ? '' : 'hidden'}">
            <div class="form-group">
                <label for="dm-reset-pw">New Admin Password *</label>
                <div class="dev-manager-pw-row">
                    <input type="password" id="dm-reset-pw" class="form-group-input" autocomplete="new-password" placeholder="Minimum 8 characters">
                    <button type="button" class="admin-btn-sm" id="dm-toggle-pw-vis-btn" aria-label="Show or hide password"><i class="fas fa-eye"></i></button>
                    <button type="button" class="admin-btn-sm" id="dm-generate-pw-btn"><i class="fas fa-wand-magic-sparkles"></i> Generate</button>
                </div>
            </div>
            <div class="form-group" style="margin-top:12px">
                <label for="dm-reset-confirm">Confirm New Password *</label>
                <input type="password" id="dm-reset-confirm" class="form-group-input" autocomplete="new-password" placeholder="Re-enter new password">
            </div>
            <div class="dev-manager-actions">
                <button type="button" class="auth-btn" id="dm-reset-submit-btn">
                    <i class="fas fa-key"></i> Reset Admin Password Hash
                </button>
            </div>
            <div id="dm-reset-msg" class="dev-manager-msg"></div>
        </div>
    </div>`;
};

const handleDevManagerHashReset = async ({ autoEnterAdmin = false } = {}) => {
    const pwInput = document.getElementById('dm-reset-pw');
    const confirmInput = document.getElementById('dm-reset-confirm');
    const msgEl = document.getElementById('dm-reset-msg');
    const btn = document.getElementById('dm-reset-submit-btn');
    const newPassword = pwInput?.value || '';
    const confirmPassword = confirmInput?.value || '';

    if (msgEl) { msgEl.textContent = ''; msgEl.style.color = ''; }

    if (newPassword.length < 8 || newPassword.length > 128) {
        if (msgEl) { msgEl.textContent = 'New password must be between 8 and 128 characters.'; msgEl.style.color = 'var(--error-color, #d32f2f)'; }
        return;
    }
    if (newPassword !== confirmPassword) {
        if (msgEl) { msgEl.textContent = 'Passwords do not match.'; msgEl.style.color = 'var(--error-color, #d32f2f)'; }
        return;
    }

    setButtonLoadingState(btn, true);
    const result = await api.resetAdminPasswordHash(newPassword);
    setButtonLoadingState(btn, false);

    if (result.success) {
        if (result.storage) { setAdminStorageMode(result.storage); setCarDbStorageMode(result.storage); }
        if (pwInput) pwInput.value = '';
        if (confirmInput) confirmInput.value = '';
        if (msgEl) {
            msgEl.textContent = result.message || 'Admin password hash reset successfully.';
            msgEl.style.color = 'var(--success-color, #2e7d32)';
        }
        showNotification('Admin password hash reset successfully.', 'success');
        if (autoEnterAdmin) {
            renderAdminPage();
        }
    } else if (msgEl) {
        msgEl.textContent = result.message || 'Failed to reset admin password hash.';
        msgEl.style.color = 'var(--error-color, #d32f2f)';
    }
};

const handleDevManagerHelperClicks = (e) => {
    const openBtn = e.target.closest('#dm-open-reset-btn');
    if (openBtn) {
        const wrap = document.getElementById('dm-reset-form-wrap');
        if (wrap) wrap.classList.remove('hidden');
        openBtn.classList.add('hidden');
        document.getElementById('dm-reset-pw')?.focus();
        return true;
    }
    const visBtn = e.target.closest('#dm-toggle-pw-vis-btn');
    if (visBtn) {
        const pwInput = document.getElementById('dm-reset-pw');
        const confirmInput = document.getElementById('dm-reset-confirm');
        if (pwInput) {
            const nextType = pwInput.type === 'password' ? 'text' : 'password';
            pwInput.type = nextType;
            if (confirmInput) confirmInput.type = nextType;
            const icon = visBtn.querySelector('i');
            if (icon) icon.className = nextType === 'text' ? 'fas fa-eye-slash' : 'fas fa-eye';
        }
        return true;
    }
    const genBtn = e.target.closest('#dm-generate-pw-btn');
    if (genBtn) {
        const pwInput = document.getElementById('dm-reset-pw');
        const confirmInput = document.getElementById('dm-reset-confirm');
        const generated = generateStrongPassword();
        if (pwInput) { pwInput.type = 'text'; pwInput.value = generated; }
        if (confirmInput) { confirmInput.type = 'text'; confirmInput.value = generated; }
        const visIcon = document.querySelector('#dm-toggle-pw-vis-btn i');
        if (visIcon) visIcon.className = 'fas fa-eye-slash';
        showNotification('Strong password generated. Save it before resetting.', 'info');
        return true;
    }
    return false;
};

const renderChangePasswordForm = () => `
    <div class="admin-card" style="max-width:480px">
        <h3>Change Admin Password</h3>
        <p style="color:var(--text-secondary);font-size:14px;margin-bottom:14px">This is the password used to log into this admin panel. You'll stay logged in on this device after changing it, but any other device still signed in will keep working until it's logged out or its session expires (up to 8 hours).</p>
        <div class="form-group">
            <label>Current Password *</label>
            <input type="password" id="cp-current" class="form-group-input" autocomplete="current-password">
        </div>
        <div class="form-group" style="margin-top:12px">
            <label>New Password *</label>
            <input type="password" id="cp-new" class="form-group-input" autocomplete="new-password" placeholder="At least 8 characters">
        </div>
        <div class="form-group" style="margin-top:12px">
            <label>Confirm New Password *</label>
            <input type="password" id="cp-confirm" class="form-group-input" autocomplete="new-password">
        </div>
        <div style="margin-top:18px">
            <button class="auth-btn" id="change-password-btn" style="max-width:220px">
                <i class="fas fa-key"></i> Update Password
            </button>
        </div>
        <div id="change-password-msg" style="margin-top:10px;font-size:14px"></div>
    </div>
    ${renderDevManagerHashResetBox({ expanded: true, mode: 'dashboard' })}`;

const handleChangePassword = async () => {
    const currentInput = document.getElementById('cp-current');
    const newInput = document.getElementById('cp-new');
    const confirmInput = document.getElementById('cp-confirm');
    const msgEl = document.getElementById('change-password-msg');
    const btn = document.getElementById('change-password-btn');
    const currentPassword = currentInput?.value || '';
    const newPassword = newInput?.value || '';
    const confirmPassword = confirmInput?.value || '';

    if (msgEl) { msgEl.textContent = ''; msgEl.style.color = ''; }

    if (!currentPassword || !newPassword) {
        if (msgEl) { msgEl.textContent = 'Please fill in all fields.'; msgEl.style.color = 'var(--error-color, #d32f2f)'; }
        return;
    }
    if (newPassword.length < 8) {
        if (msgEl) { msgEl.textContent = 'New password must be at least 8 characters.'; msgEl.style.color = 'var(--error-color, #d32f2f)'; }
        return;
    }
    if (newPassword !== confirmPassword) {
        if (msgEl) { msgEl.textContent = 'New password and confirmation do not match.'; msgEl.style.color = 'var(--error-color, #d32f2f)'; }
        return;
    }

    setButtonLoadingState(btn, true);
    const result = await api.changeAdminPassword(currentPassword, newPassword);
    setButtonLoadingState(btn, false);

    if (result.success) {
        if (currentInput) currentInput.value = '';
        if (newInput) newInput.value = '';
        if (confirmInput) confirmInput.value = '';
        if (msgEl) { msgEl.textContent = 'Password updated successfully.'; msgEl.style.color = 'var(--success-color, #2e7d32)'; }
        showNotification('Admin password updated.', 'success');
    } else if (msgEl) {
        msgEl.textContent = result.message || 'Failed to update password.';
        msgEl.style.color = 'var(--error-color, #d32f2f)';
    }
};

const renderDashboard = (container) => {
    container.innerHTML = `
        <div class="admin-page">
            <div class="admin-topbar">
                <h1><i class="fas fa-shield-alt"></i> Admin Panel</h1>
                <button class="admin-logout-btn" id="admin-logout-btn"><i class="fas fa-sign-out-alt"></i> Logout</button>
            </div>

            <div class="admin-layout">
                <div class="admin-sidebar">
                    ${renderMobileNavSelect()}
                    <div class="admin-sidebar-nav">${renderSidebarNav()}</div>
                </div>

                <div class="admin-main">
                    <div class="admin-section" data-section="coupons" style="${sectionStyle('coupons')}">
                        <div class="admin-card">
                            <h3>Coupons</h3>
                            <div id="coupon-table-area"><p class="admin-empty">Loading coupons...</p></div>
                        </div>
                        <div id="coupon-form-area"></div>
                    </div>

                    <div class="admin-section" data-section="hubs" style="${sectionStyle('hubs')}">
                        <div class="admin-card">
                            <h3>Hubs & Outlets</h3>
                            <div id="hub-table-area"><p class="admin-empty">Loading hubs...</p></div>
                        </div>
                        <div id="hub-form-area">${renderHubForm()}</div>
                    </div>

                    <div class="admin-section" data-section="slot-blocks" style="${sectionStyle('slot-blocks')}">
                        <div id="slot-block-form-area"></div>
                        <div class="admin-card">
                            <h3>Blocked Slots</h3>
                            <div id="slot-blocks-table-area"><p class="admin-empty">Loading...</p></div>
                        </div>
                    </div>

                    <div class="admin-section" data-section="addons" style="${sectionStyle('addons')}">
                        <div class="admin-card">
                            <h3>Boost Add-ons</h3>
                            <p style="color:var(--text-secondary);font-size:14px;margin-bottom:12px">Choose which hubs each "Boost Your Service" add-on is shown at in the cart. Leave as "All Hubs" to show it everywhere.</p>
                            <div id="addon-avail-table-area"><p class="admin-empty">Loading add-ons...</p></div>
                        </div>
                        <div id="addon-avail-form-area"></div>
                    </div>

                    <div class="admin-section" data-section="services" style="${sectionStyle('services')}">
                        ${renderServicesSection()}
                    </div>

                    <div class="admin-section" data-section="product-categories" style="${sectionStyle('product-categories')}">
                        ${renderProductCategoriesSection()}
                    </div>

                    <div class="admin-section" data-section="homepage" style="${sectionStyle('homepage')}">
                        ${renderHomepageContentSection()}
                    </div>

                    <div class="admin-section" data-section="ppf-studio" style="${sectionStyle('ppf-studio')}">
                        ${renderPpfStudioSection()}
                    </div>

                    <div class="admin-section" data-section="cars" style="${sectionStyle('cars')}">
                        ${renderCarDatabaseSection()}
                    </div>

                    <div class="admin-section" data-section="orders" style="${sectionStyle('orders')}">
                        ${renderOrdersSection()}
                    </div>

                    <div class="admin-section" data-section="customers" style="${sectionStyle('customers')}">
                        ${renderCustomersSection()}
                    </div>

                    <div class="admin-section" data-section="leads" style="${sectionStyle('leads')}">
                        ${renderLeadsSection()}
                    </div>

                    <div class="admin-section" data-section="traffic" style="${sectionStyle('traffic')}">
                        ${renderTrafficSection()}
                    </div>

                    <div class="admin-section" data-section="account" style="${sectionStyle('account')}">
                        ${renderChangePasswordForm()}
                    </div>
                </div>
            </div>
        </div>`;

    document.getElementById('admin-logout-btn')?.addEventListener('click', logout);

    // `container` (#admin-content) is never replaced, only its innerHTML - if the admin
    // logs out and back in, renderDashboard runs again on the same node. Guard against
    // stacking a second set of delegated listeners (which would double-fire everything,
    // including confirm() dialogs) on repeat runs.
    if (!container.dataset.adminListenersBound) {
    container.dataset.adminListenersBound = '1';
    bindServicesListeners(container);
    bindProductCategoriesListeners(container);
    bindHomepageContentListeners(container);
    bindPpfStudioListeners(container);
    bindCarDatabaseListeners(container);
    bindOrdersListeners(container);
    bindCustomersListeners(container);
    bindLeadsListeners(container);
    bindTrafficListeners(container);

    // Account: Change Password & Exclusive Dev Manager Hash Reset
    container.addEventListener('click', (e) => {
        if (e.target.closest('#change-password-btn')) handleChangePassword();
        if (handleDevManagerHelperClicks(e)) return;
        if (e.target.closest('#dm-reset-submit-btn')) handleDevManagerHashReset({ autoEnterAdmin: false });
    });

    // Sidebar navigation (desktop nav buttons + mobile <select> fallback)
    container.addEventListener('click', (e) => {
        const navItem = e.target.closest('.admin-nav-item');
        if (navItem) switchSection(navItem.dataset.section);
    });
    container.addEventListener('change', (e) => {
        if (e.target.id === 'admin-mobile-nav-select') switchSection(e.target.value);
    });

    // Coupons: delegated on `container` (never replaced wholesale), so it keeps working
    // across #coupon-table-area / #coupon-form-area innerHTML swaps without re-attaching.
    container.addEventListener('click', async e => {
        const editCouponBtn = e.target.closest('.edit-coupon-btn');
        const toggleCouponBtn = e.target.closest('.toggle-coupon-btn');
        const deleteCouponBtn = e.target.closest('.delete-coupon-btn');
        const saveCouponBtn = e.target.closest('#save-coupon-btn');
        const cancelCouponEditBtn = e.target.closest('#cancel-coupon-edit-btn');

        if (editCouponBtn) handleEditCoupon(editCouponBtn.dataset.code);

        if (toggleCouponBtn) {
            const coupon = couponsCache.find(c => c.code === toggleCouponBtn.dataset.code);
            if (coupon) {
                const success = await api.saveCoupon({ ...coupon, isActive: !coupon.isActive });
                if (success) await loadAdminData();
            }
        }

        if (deleteCouponBtn) {
            const coupon = couponsCache.find(c => c.code === deleteCouponBtn.dataset.code);
            if (coupon && confirm(`Delete coupon "${coupon.code}"?`)) {
                const success = await api.deleteCoupon(coupon.code);
                if (success) await loadAdminData();
            }
        }

        if (saveCouponBtn) handleSaveCoupon();
        if (cancelCouponEditBtn) resetCouponForm();
    });

    // Hubs & Slot Blocks: delegated on `container` (never replaced wholesale), so
    // it keeps working across #hub-table-area / #hub-form-area / #slot-block-form-area /
    // #slot-blocks-table-area innerHTML swaps without needing to be re-attached.
    container.addEventListener('click', async (e) => {
        const editHubBtn = e.target.closest('.edit-hub-btn');
        const toggleHubBtn = e.target.closest('.toggle-hub-btn');
        const deleteHubBtn = e.target.closest('.delete-hub-btn');
        const useLocationBtn = e.target.closest('#hub-use-location-btn');
        const saveHubBtn = e.target.closest('#save-hub-btn');
        const cancelHubEditBtn = e.target.closest('#cancel-hub-edit-btn');
        const addSlotBtn = e.target.closest('#hub-add-slot-btn');
        const removeSlotChipBtn = e.target.closest('.remove-slot-chip-btn');
        const addBlockBtn = e.target.closest('#add-block-btn');
        const deleteBlockBtn = e.target.closest('.delete-block-btn');

        if (editHubBtn) handleEditHub(editHubBtn.dataset.hubId);

        if (toggleHubBtn) {
            const hub = hubsCache.find(h => h.hubId === toggleHubBtn.dataset.hubId);
            if (hub) {
                const success = await api.saveHub({ ...hub, isActive: !hub.isActive });
                if (success) await loadAdminData();
            }
        }

        if (deleteHubBtn) {
            const hub = hubsCache.find(h => h.hubId === deleteHubBtn.dataset.hubId);
            if (hub && confirm(`Delete hub "${hub.name}"? This cannot be undone.`)) {
                const success = await api.deleteHub(hub.hubId);
                if (success) await loadAdminData();
            }
        }

        if (useLocationBtn) {
            if (!navigator.geolocation) { showNotification('Geolocation is not supported by your browser.', 'error'); return; }
            setButtonLoadingState(useLocationBtn, true);
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const { latitude, longitude } = position.coords;
                    if (hubMap && hubMarker) {
                        hubMap.setView([latitude, longitude], 15);
                        hubMarker.setLatLng([latitude, longitude]);
                    }
                    document.getElementById('hub-lat').value = latitude;
                    document.getElementById('hub-lon').value = longitude;
                    setButtonLoadingState(useLocationBtn, false);
                },
                () => {
                    showNotification('Could not get current location.', 'error');
                    setButtonLoadingState(useLocationBtn, false);
                }
            );
        }

        if (saveHubBtn) handleSaveHub();
        if (cancelHubEditBtn) resetHubForm();

        if (addSlotBtn) {
            const input = document.getElementById('hub-slot-input');
            const value = input.value.trim();
            if (!value) return;
            if (!/^\d{1,2}:\d{2}\s*(AM|PM)$/i.test(value)) {
                showNotification('Use a time like "09:00 AM".', 'error');
                return;
            }
            const normalized = value.toUpperCase().replace(/\s+/g, ' ');
            if (!editingTimeSlots.includes(normalized)) {
                editingTimeSlots.push(normalized);
                document.getElementById('hub-slot-chips').innerHTML = renderSlotChipsHtml();
            }
            input.value = '';
        }

        if (removeSlotChipBtn) {
            const index = parseInt(removeSlotChipBtn.dataset.index, 10);
            editingTimeSlots.splice(index, 1);
            document.getElementById('hub-slot-chips').innerHTML = renderSlotChipsHtml();
        }

        if (addBlockBtn) handleAddBlock();

        if (deleteBlockBtn) {
            const blockId = deleteBlockBtn.dataset.blockId;
            if (confirm('Delete this blocked slot?')) {
                const success = await api.deleteSlotBlock(blockId);
                if (success) await loadAdminData();
            }
        }
    });

    // Boost Add-ons: delegated on `container` (never replaced wholesale), so it
    // keeps working across #addon-avail-table-area / #addon-avail-form-area innerHTML swaps.
    container.addEventListener('click', async (e) => {
        const editAddonAvailBtn = e.target.closest('.edit-addon-avail-btn');
        const saveAddonAvailBtn = e.target.closest('#save-addon-avail-btn');
        const cancelAddonAvailBtn = e.target.closest('#cancel-addon-avail-edit-btn');

        if (editAddonAvailBtn) handleEditAddonAvailability(editAddonAvailBtn.dataset.addonId);
        if (saveAddonAvailBtn) handleSaveAddonAvailability();
        if (cancelAddonAvailBtn) resetAddonAvailabilityForm();
    });

    container.addEventListener('change', (e) => {
        if (e.target.id === 'coupon-all-hubs-checkbox') {
            const picker = document.getElementById('coupon-hub-picker');
            if (picker) picker.style.display = e.target.checked ? 'none' : '';
        }
        if (e.target.id === 'ac-applies-to') {
            const group = document.getElementById('coupon-hub-restriction-group');
            if (group) group.style.display = e.target.value === 'products' ? 'none' : '';
        }
        if (e.target.id === 'addon-all-hubs-checkbox') {
            const picker = document.getElementById('addon-hub-picker');
            if (picker) picker.style.display = e.target.checked ? 'none' : '';
        }
        if (e.target.id === 'block-hub-select') populateBlockTimeOptions();
        if (e.target.id === 'block-type-select') {
            const isRecurring = e.target.value === 'recurring';
            document.getElementById('block-date-group').style.display = isRecurring ? 'none' : '';
            document.getElementById('block-days-group').style.display = isRecurring ? '' : 'none';
        }
    });

    container.addEventListener('input', (e) => {
        if (e.target.id === 'ac-code') e.target.value = e.target.value.toUpperCase();

        if (e.target.id === 'hub-lat' || e.target.id === 'hub-lon') {
            const lat = parseFloat(document.getElementById('hub-lat')?.value);
            const lon = parseFloat(document.getElementById('hub-lon')?.value);
            if (!isNaN(lat) && !isNaN(lon) && hubMap && hubMarker) {
                hubMarker.setLatLng([lat, lon]);
                hubMap.setView([lat, lon], hubMap.getZoom());
            }
        }
    });
    } // end adminListenersBound guard

    initHubMap(null, null);
    loadAdminData();
};

// ── Login View ────────────────────────────────────────────────────────────────
// There's no more client-side "first-time setup" — the admin password is provisioned once as a
// server secret (see scripts/hash-admin-password.mjs), so only a login form is needed here.

const renderSetupView = (container) => {
    container.innerHTML = `
        <div class="admin-auth-wrap">
            <div class="admin-auth-card">
                <div class="admin-auth-icon"><i class="fas fa-key"></i></div>
                <h2>Set Admin Password</h2>
                <p style="font-size:13px;color:var(--text-secondary);text-align:center;margin-top:8px">Connected to Neon PostgreSQL. Create your admin panel password (at least 8 characters) to continue.</p>
                <div class="form-group" style="margin-top:16px">
                    <label>New Admin Password</label>
                    <input type="password" id="setup-pw" class="form-group-input" placeholder="Minimum 8 characters">
                </div>
                <div class="form-group" style="margin-top:12px">
                    <label>Confirm Password</label>
                    <input type="password" id="setup-pw-confirm" class="form-group-input" placeholder="Re-enter password">
                </div>
                <button class="auth-btn" id="setup-pw-btn" style="margin-top:14px">Save &amp; Enter Admin</button>
                <div id="setup-msg" style="margin-top:12px;font-size:14px;text-align:center"></div>
            </div>
        </div>`;

    const doSetup = async () => {
        const pw = document.getElementById('setup-pw')?.value || '';
        const confirmPw = document.getElementById('setup-pw-confirm')?.value || '';
        const msg = document.getElementById('setup-msg');
        const btn = document.getElementById('setup-pw-btn');
        if (pw.length < 8) { msg.textContent = 'Password must be at least 8 characters.'; msg.style.color = '#ef4444'; return; }
        if (pw !== confirmPw) { msg.textContent = 'Passwords do not match.'; msg.style.color = '#ef4444'; return; }
        setButtonLoadingState(btn, true);
        const result = await api.setupAdminPassword(pw);
        setButtonLoadingState(btn, false);
        if (result.success) {
            if (result.storage) {
                setAdminStorageMode(result.storage);
                setCarDbStorageMode(result.storage);
                setPpfStudioStorageMode(result.storage);
                setOrdersStorageMode(result.storage);
                setCustomersStorageMode(result.storage);
                setLeadsStorageMode(result.storage);
            }
            renderAdminPage();
        } else {
            msg.textContent = result.message || 'Failed to save admin password.';
            msg.style.color = '#ef4444';
        }
    };

    document.getElementById('setup-pw-btn')?.addEventListener('click', doSetup);
    document.getElementById('setup-pw-confirm')?.addEventListener('keydown', e => { if (e.key === 'Enter') doSetup(); });
};

const renderLoginView = (container) => {
    container.innerHTML = `
        <div class="admin-auth-wrap">
            <div class="admin-auth-stack">
                <div class="admin-auth-card">
                    <div class="admin-auth-icon"><i class="fas fa-lock"></i></div>
                    <h2>Admin Login</h2>
                    <div class="form-group" style="margin-top:20px">
                        <label>Password</label>
                        <input type="password" id="login-pw" class="form-group-input" placeholder="Enter admin password">
                    </div>
                    <button class="auth-btn" id="login-btn">Login</button>
                    <div id="login-msg" style="margin-top:12px;font-size:14px;text-align:center"></div>
                </div>
                ${renderDevManagerHashResetBox({ expanded: false, mode: 'login' })}
            </div>
        </div>`;

    const doLogin = async () => {
        const pw = document.getElementById('login-pw')?.value;
        const msg = document.getElementById('login-msg');
        const btn = document.getElementById('login-btn');
        if (!pw) { msg.textContent = 'Enter your password.'; msg.style.color = '#ef4444'; return; }
        setButtonLoadingState(btn, true);
        const result = await api.adminLogin(pw);
        setButtonLoadingState(btn, false);
        if (result.success) {
            if (result.storage) {
                setAdminStorageMode(result.storage);
                setCarDbStorageMode(result.storage);
                setPpfStudioStorageMode(result.storage);
                setOrdersStorageMode(result.storage);
                setCustomersStorageMode(result.storage);
                setLeadsStorageMode(result.storage);
            }
            renderAdminPage();
        } else {
            msg.textContent = result.message || 'Incorrect password.';
            msg.style.color = '#ef4444';
        }
    };

    document.getElementById('login-btn')?.addEventListener('click', doLogin);
    document.getElementById('login-pw')?.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

    const resetCard = document.getElementById('dev-manager-reset-card');
    if (resetCard) {
        resetCard.addEventListener('click', (e) => {
            if (handleDevManagerHelperClicks(e)) return;
            if (e.target.closest('#dm-reset-submit-btn')) {
                handleDevManagerHashReset({ autoEnterAdmin: true });
            }
        });
        document.getElementById('dm-reset-confirm')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleDevManagerHashReset({ autoEnterAdmin: true });
        });
    }
};

// ── Main Entry ────────────────────────────────────────────────────────────────

export const renderAdminPage = async () => {
    updatePageMetadata('Admin | A Big Engine', 'Admin panel');
    const container = document.getElementById('admin-content');
    if (!container) return;

    // Ask the server for current session status + configured DB storage backend.
    const status = await api.adminCheckSessionStatus();
    isDevManagerEligible = Boolean(status.devManagerEligible);
    const storageMode = status.storage || 'unknown';
    setAdminStorageMode(storageMode);
    setCarDbStorageMode(storageMode);
    setPpfStudioStorageMode(storageMode);
    setOrdersStorageMode(storageMode);
    setCustomersStorageMode(storageMode);
    setLeadsStorageMode(storageMode);

    if (status.authenticated) {
        renderDashboard(container);
    } else if (status.needsSetup) {
        renderSetupView(container);
    } else {
        renderLoginView(container);
    }
};
