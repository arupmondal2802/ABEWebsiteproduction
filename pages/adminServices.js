import { setButtonLoadingState } from '../dom-helpers.js';
import * as api from '../api.js';

// Car-size tags used sitewide for per-size pricing (confirmed in index.js's hardcoded addon
// catalog and lib/utils.js's calculateServicePrice). Kept as a fixed list here rather than
// pulled from the Car Database admin section, since that section doesn't exist until the next
// sub-phase — safe to wire up as a live lookup later without changing this form's shape.
const CAR_SIZE_TAGS = ['micro', 'hatchback', 'sedan', 'crossover', 'suv', 'luxury'];
const SIZE_PRICED_SEGMENTS = ['car wash', 'car care'];

// Canonical segment spellings — must be exact Title Case: server.js derives the API category
// from the URL slug via slugToTitle (capitalizes each hyphen-separated word), so a segment here
// has to round-trip through slugify/slugToTitle to the site's actual routes. Spare Parts is
// included (a real segment used elsewhere in the codebase) but labelled so admins know that
// category page isn't live yet. Our Products is live: managed from the "Products" nav entry
// (see pages/admin.js) and shown on the storefront at /services/our-products (pages/products.js).
const CANONICAL_SEGMENTS = ['Car Wash', 'Car Care', 'Tyre Replacement', 'Battery Replacement', 'Servicing', 'Our Products', 'Spare Parts'];
const NOT_LIVE_SEGMENTS = ['Spare Parts'];
const PRODUCTS_SEGMENT = 'Our Products';
const NEW_SEGMENT_SENTINEL = '__new__';

// Builds the dropdown's option list: canonical spellings first, then any other segment already
// present in the DB (so a legacy/typo'd value from before this dropdown existed doesn't vanish),
// then the segment currently being edited if it's not already covered — deduped case/whitespace-
// insensitively so a service is never silently re-filed under a different-looking option.
const buildSegmentOptions = (currentSegment) => {
    const seen = new Map(); // trim+lowercase key -> display string (first spelling wins)
    const add = (s) => {
        const v = (s || '').trim();
        if (!v) return;
        const k = v.toLowerCase();
        if (!seen.has(k)) seen.set(k, v);
    };
    CANONICAL_SEGMENTS.forEach(add);
    servicesCache.forEach(s => add(s.segment));
    add(currentSegment);
    return [...seen.values()];
};

// Reads the segment the form currently represents: the select's value, unless "+ Add new
// category…" is chosen, in which case it's whatever was typed into the reveal input.
const effectiveSegmentValue = () => {
    const select = document.getElementById('svc-segment');
    if (!select) return '';
    return select.value === NEW_SEGMENT_SENTINEL
        ? (document.getElementById('svc-segment-new')?.value || '')
        : select.value;
};

const isProductsSegment = (segment) => (segment || '').trim().toLowerCase() === PRODUCTS_SEGMENT.toLowerCase();

let servicesCache = [];
let productCategoriesCache = [];
let editingServiceId = null;
let editingImageUrls = [];
let editingGalleryUrls = [];
let editingFeatures = [];
let editingIncludedFeatures = []; // array of strings; stored as [{name}] on save
let editingAddons = []; // array of {name, price}
let editingSpecifications = []; // array of {label, value}
let editingSizePricing = []; // array of {tag, price, mrp}
let showTyreFieldsOverride = false;
let showSizePricingOverride = false;

const segmentKind = (segment) => {
    const s = (segment || '').trim().toLowerCase();
    if (s === 'tyre replacement') return 'tyre';
    if (SIZE_PRICED_SEGMENTS.includes(s)) return 'sized';
    return 'plain';
};

// ── Product categories (fed by pages/adminProductCategories.js) ──────────────

const productCategoryOptionsHtml = (selectedId) => `
    <option value="">— Uncategorized —</option>
    ${productCategoriesCache.map(c => `<option value="${c.id}" ${Number(selectedId) === c.id ? 'selected' : ''}>${c.name}${c.status === 'inactive' ? ' (hidden)' : ''}</option>`).join('')}`;

// Called whenever the category list is (re)loaded or edited. If the product form's dropdown is
// already on screen, rebuild just its options in place so an in-progress edit isn't reset.
export const setProductCategoryOptions = (categories) => {
    productCategoriesCache = categories || [];
    const select = document.getElementById('svc-product-category');
    if (select) {
        const current = select.value;
        select.innerHTML = productCategoryOptionsHtml(current);
    }
};

const productCategoryName = (id) => productCategoriesCache.find(c => c.id === id)?.name || '';

// ── List/table ───────────────────────────────────────────────────────────────

export const renderServicesTable = (filterSegment) => {
    const effectiveFilter = filterSegment && filterSegment !== 'all' ? filterSegment : null;
    const rows = effectiveFilter
        ? servicesCache.filter(s => s.segment === effectiveFilter)
        : servicesCache;
    // Canonical segments always appear in the filter (even with 0 services yet) so a freshly
    // enabled category — e.g. "Our Products" before the first product is added — can still be
    // filtered to and isn't only reachable once a service already exists under it.
    const segments = buildSegmentOptions();
    const filterBar = `
        <div class="form-group" style="max-width:260px;margin-bottom:10px">
            <label>Filter by category</label>
            <select id="service-segment-filter" class="form-group-input">
                <option value="all" ${!filterSegment || filterSegment === 'all' ? 'selected' : ''}>All (${servicesCache.length})</option>
                ${segments.map(seg => `<option value="${seg}" ${filterSegment === seg ? 'selected' : ''}>${seg} (${servicesCache.filter(s => s.segment === seg).length})</option>`).join('')}
            </select>
        </div>`;
    if (rows.length === 0) {
        return `${filterBar}<p class="admin-empty">${effectiveFilter ? `No services yet under "${effectiveFilter}".` : 'No services yet.'} Create one below.</p>`;
    }
    return `${filterBar}
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>Title</th><th>Category</th><th>Price</th><th>Actions</th></tr></thead>
                <tbody>
                    ${rows.map(s => `
                        <tr>
                            <td><strong>${s.title || '(untitled)'}</strong>${s.isAddon ? ' <span class="status-badge addon">Add-on</span>' : ''}</td>
                            <td>${s.segment || '—'}${isProductsSegment(s.segment) ? ` <span style="color:var(--text-muted)">· ${productCategoryName(s.productCategoryId) || 'Uncategorized'}</span>` : ''}</td>
                            <td>${s.price ? '₹' + s.price : (s.sizePricing ? 'Size-based' : '—')}</td>
                            <td class="action-cell">
                                <button class="admin-btn-sm edit-service-btn" data-id="${s.id}">Edit</button>
                                <button class="admin-btn-sm danger delete-service-btn" data-id="${s.id}">Delete</button>
                            </td>
                        </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
};

// ── Chip-list helpers (mirrors the existing hub time-slot chip pattern) ──────

const renderStringChips = (items, removeClass) => {
    if (items.length === 0) return '<span class="admin-empty" style="padding:6px 0;display:inline-block">None added yet.</span>';
    return items.map((item, i) => `<span class="hub-slot-chip">${item} <button type="button" class="${removeClass}" data-index="${i}" aria-label="Remove">&times;</button></span>`).join('');
};

const renderPairChips = (items, removeClass, formatFn) => {
    if (items.length === 0) return '<span class="admin-empty" style="padding:6px 0;display:inline-block">None added yet.</span>';
    return items.map((item, i) => `<span class="hub-slot-chip">${formatFn(item)} <button type="button" class="${removeClass}" data-index="${i}" aria-label="Remove">&times;</button></span>`).join('');
};

// ── Form ─────────────────────────────────────────────────────────────────────

export const renderServiceForm = () => {
    const editing = editingServiceId ? servicesCache.find(s => s.id === editingServiceId) : null;
    const kind = segmentKind(editing?.segment);
    const showTyre = kind === 'tyre' || showTyreFieldsOverride;
    const showSized = kind === 'sized' || showSizePricingOverride;
    const segmentOptions = buildSegmentOptions(editing?.segment);
    const currentSegmentKey = (editing?.segment || '').trim().toLowerCase();

    return `
    <div class="admin-card">
        <h3 id="service-form-title">${editingServiceId ? 'Edit Service' : 'Add New Service'}</h3>
        <div class="admin-form-grid">
            <div class="form-group">
                <label>Title *</label>
                <input type="text" id="svc-title" class="form-group-input" value="${editing?.title || ''}">
            </div>
            <div class="form-group">
                <label>Category (segment) *</label>
                <select id="svc-segment" class="form-group-input">
                    ${currentSegmentKey ? '' : '<option value="" selected disabled>Select a category</option>'}
                    ${segmentOptions.map(s => `<option value="${s}" ${s.toLowerCase() === currentSegmentKey ? 'selected' : ''}>${s}${NOT_LIVE_SEGMENTS.includes(s) ? ' (not live yet)' : ''}</option>`).join('')}
                    <option value="${NEW_SEGMENT_SENTINEL}">+ Add new category…</option>
                </select>
                <input type="text" id="svc-segment-new" class="form-group-input" style="margin-top:8px;display:none" placeholder="New category name, e.g. Detailing">
            </div>
            <div class="form-group" id="svc-product-category-group" style="${isProductsSegment(editing?.segment) ? '' : 'display:none'}">
                <label>Product Category <span style="font-weight:400;color:var(--text-muted)">(shelf on the Products page)</span></label>
                <select id="svc-product-category" class="form-group-input">${productCategoryOptionsHtml(editing?.productCategoryId)}</select>
            </div>
            <div class="form-group">
                <label>Tagline</label>
                <input type="text" id="svc-tagline" class="form-group-input" value="${editing?.tagline || ''}">
            </div>
            <div class="form-group">
                <label>Estimated Time</label>
                <input type="text" id="svc-estimated-time" class="form-group-input" placeholder="e.g. 45 mins" value="${editing?.estimatedTime || ''}">
            </div>
            <div class="form-group">
                <label>Promo Text</label>
                <input type="text" id="svc-promo-text" class="form-group-input" value="${editing?.promoText || ''}">
            </div>
            <div class="form-group">
                <label>Price (₹)</label>
                <input type="text" id="svc-price" class="form-group-input" value="${editing?.price ?? ''}">
            </div>
            <div class="form-group">
                <label>MRP (₹, optional strike-through price)</label>
                <input type="text" id="svc-mrp" class="form-group-input" value="${typeof editing?.mrp === 'string' || typeof editing?.mrp === 'number' ? editing.mrp : ''}">
            </div>
        </div>
        <div class="form-group" style="margin-top:6px">
            <label>Description</label>
            <textarea id="svc-description" class="form-group-input" rows="3">${editing?.description || ''}</textarea>
        </div>

        <div class="form-group" style="margin-top:10px">
            <label class="day-checkbox"><input type="checkbox" id="svc-is-addon" ${editing?.isAddon ? 'checked' : ''}> Add-on service — customers can't check out with it unless the order also has a main Car Wash / Car Care service</label>
        </div>

        <div class="form-group" style="margin-top:10px">
            <label class="day-checkbox"><input type="checkbox" id="svc-show-tyre-fields" ${showTyre ? 'checked' : ''}> Show Tyre Details fields</label>
            <label class="day-checkbox"><input type="checkbox" id="svc-show-size-pricing" ${showSized ? 'checked' : ''}> Show Size Pricing fields</label>
        </div>

        <div id="svc-tyre-fields" class="admin-form-grid" style="margin-top:10px;${showTyre ? '' : 'display:none'}">
            <div class="form-group"><label>Tyre Brand</label><input type="text" id="svc-tyre-brand" class="form-group-input" value="${editing?.tyreBrand || ''}"></div>
            <div class="form-group"><label>Tyre Model</label><input type="text" id="svc-tyre-model" class="form-group-input" value="${editing?.tyreModel || ''}"></div>
            <div class="form-group"><label>Width</label><input type="text" id="svc-tyre-width" class="form-group-input" value="${editing?.tyreWidth || ''}"></div>
            <div class="form-group"><label>Profile</label><input type="text" id="svc-tyre-profile" class="form-group-input" value="${editing?.tyreProfile || ''}"></div>
            <div class="form-group"><label>Radius</label><input type="text" id="svc-tyre-radius" class="form-group-input" value="${editing?.tyreRadius || ''}"></div>
            <div class="form-group"><label>Load Index</label><input type="text" id="svc-tyre-load-index" class="form-group-input" value="${editing?.tyreLoadIndex || ''}"></div>
            <div class="form-group"><label>Speed Rating</label><input type="text" id="svc-tyre-speed-rating" class="form-group-input" value="${editing?.tyreSpeedRating || ''}"></div>
        </div>

        <div id="svc-size-pricing-fields" class="form-group" style="margin-top:10px;${showSized ? '' : 'display:none'}">
            <label>Size Pricing (price + MRP per car size)</label>
            <div class="hub-slot-chip-row">
                <select id="svc-size-tag-input" class="form-group-input" style="max-width:140px">${CAR_SIZE_TAGS.map(t => `<option value="${t}">${t}</option>`).join('')}</select>
                <input type="number" id="svc-size-price-input" class="form-group-input" style="max-width:110px" placeholder="Price">
                <input type="number" id="svc-size-mrp-input" class="form-group-input" style="max-width:110px" placeholder="MRP (optional)">
                <button type="button" class="admin-btn-sm" id="svc-add-size-price-btn">Add</button>
            </div>
            <div id="svc-size-pricing-chips" class="hub-slot-chips">${renderPairChips(editingSizePricing, 'svc-remove-size-price-btn', (p) => `${p.tag}: ₹${p.price}${p.mrp ? ' (MRP ₹' + p.mrp + ')' : ''}`)}</div>
        </div>

        <div class="form-group" style="margin-top:10px">
            <label>Image URLs</label>
            <div class="hub-slot-chip-row">
                <input type="text" id="svc-image-url-input" class="form-group-input" placeholder="https://...">
                <button type="button" class="admin-btn-sm" id="svc-add-image-url-btn">Add</button>
            </div>
            <div id="svc-image-urls-chips" class="hub-slot-chips">${renderStringChips(editingImageUrls, 'svc-remove-image-url-btn')}</div>
        </div>

        <div class="form-group" style="margin-top:10px">
            <label>Gallery URLs</label>
            <div class="hub-slot-chip-row">
                <input type="text" id="svc-gallery-url-input" class="form-group-input" placeholder="https://...">
                <button type="button" class="admin-btn-sm" id="svc-add-gallery-url-btn">Add</button>
            </div>
            <div id="svc-gallery-urls-chips" class="hub-slot-chips">${renderStringChips(editingGalleryUrls, 'svc-remove-gallery-url-btn')}</div>
        </div>

        <div class="form-group" style="margin-top:10px">
            <label>Features</label>
            <div class="hub-slot-chip-row">
                <input type="text" id="svc-feature-input" class="form-group-input" placeholder="e.g. Foam wash">
                <button type="button" class="admin-btn-sm" id="svc-add-feature-btn">Add</button>
            </div>
            <div id="svc-features-chips" class="hub-slot-chips">${renderStringChips(editingFeatures, 'svc-remove-feature-btn')}</div>
        </div>

        <div class="form-group" style="margin-top:10px">
            <label>Included Features</label>
            <div class="hub-slot-chip-row">
                <input type="text" id="svc-included-feature-input" class="form-group-input" placeholder="e.g. Free pickup & drop">
                <button type="button" class="admin-btn-sm" id="svc-add-included-feature-btn">Add</button>
            </div>
            <div id="svc-included-features-chips" class="hub-slot-chips">${renderStringChips(editingIncludedFeatures, 'svc-remove-included-feature-btn')}</div>
        </div>

        <div class="form-group" style="margin-top:10px">
            <label>Add-ons (name + price)</label>
            <div class="hub-slot-chip-row">
                <input type="text" id="svc-addon-name-input" class="form-group-input" placeholder="Add-on name">
                <input type="number" id="svc-addon-price-input" class="form-group-input" style="max-width:110px" placeholder="Price">
                <button type="button" class="admin-btn-sm" id="svc-add-addon-btn">Add</button>
            </div>
            <div id="svc-addons-chips" class="hub-slot-chips">${renderPairChips(editingAddons, 'svc-remove-addon-btn', (a) => `${a.name}: ₹${a.price}`)}</div>
        </div>

        <div class="form-group" style="margin-top:10px">
            <label>Specifications (label + value)</label>
            <div class="hub-slot-chip-row">
                <input type="text" id="svc-spec-label-input" class="form-group-input" placeholder="Label">
                <input type="text" id="svc-spec-value-input" class="form-group-input" placeholder="Value">
                <button type="button" class="admin-btn-sm" id="svc-add-spec-btn">Add</button>
            </div>
            <div id="svc-specs-chips" class="hub-slot-chips">${renderPairChips(editingSpecifications, 'svc-remove-spec-btn', (p) => `${p.label}: ${p.value}`)}</div>
        </div>

        <div class="admin-form-grid" style="margin-top:10px">
            <div class="form-group">
                <label>Comparison Table (advanced — raw JSON)</label>
                <textarea id="svc-comparison-table" class="form-group-input" rows="4" placeholder="[]">${editing?.comparisonTable ? JSON.stringify(editing.comparisonTable, null, 2) : ''}</textarea>
            </div>
            <div class="form-group">
                <label>FAQs (advanced — raw JSON)</label>
                <textarea id="svc-faqs" class="form-group-input" rows="4" placeholder="[]">${editing?.faqs ? JSON.stringify(editing.faqs, null, 2) : ''}</textarea>
            </div>
        </div>

        <div style="margin-top:18px;display:flex;gap:10px;align-items:center">
            <button class="auth-btn" id="save-service-btn" style="max-width:220px"><i class="fas fa-save"></i> ${editingServiceId ? 'Update Service' : 'Create Service'}</button>
            <button class="admin-btn-sm" id="cancel-service-edit-btn" style="${editingServiceId ? '' : 'display:none'}">Cancel Edit</button>
        </div>
        <div id="save-service-msg" style="margin-top:10px;font-size:14px"></div>
    </div>`;
};

const resetEditingLists = (editing) => {
    editingImageUrls = Array.isArray(editing?.imageUrls) ? [...editing.imageUrls] : [];
    editingGalleryUrls = Array.isArray(editing?.galleryUrls) ? [...editing.galleryUrls] : [];
    editingFeatures = Array.isArray(editing?.features) ? [...editing.features] : [];
    editingIncludedFeatures = Array.isArray(editing?.includedFeatures) ? editing.includedFeatures.map(f => (typeof f === 'string' ? f : f?.name || '')).filter(Boolean) : [];
    editingAddons = Array.isArray(editing?.addons) ? editing.addons.map(a => ({ name: a.name || '', price: a.price ?? '' })) : [];
    editingSpecifications = editing?.specifications && typeof editing.specifications === 'object'
        ? Object.entries(editing.specifications).map(([label, value]) => ({ label, value }))
        : [];
    editingSizePricing = editing?.sizePricing && typeof editing.sizePricing === 'object'
        ? Object.keys(editing.sizePricing).map(tag => ({ tag, price: editing.sizePricing[tag], mrp: editing?.mrp?.[tag] ?? '' }))
        : [];
    showTyreFieldsOverride = false;
    showSizePricingOverride = false;
};

export const resetServiceForm = () => {
    editingServiceId = null;
    resetEditingLists(null);
    const formArea = document.getElementById('service-form-area');
    if (formArea) formArea.innerHTML = renderServiceForm();
};

const handleEditService = (id) => {
    editingServiceId = id;
    resetEditingLists(servicesCache.find(s => s.id === id));
    const formArea = document.getElementById('service-form-area');
    if (formArea) formArea.innerHTML = renderServiceForm();
    formArea?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const parseJsonField = (textareaId, msgEl, label) => {
    const raw = document.getElementById(textareaId)?.value.trim();
    if (!raw) return { ok: true, value: null };
    try {
        return { ok: true, value: JSON.parse(raw) };
    } catch (e) {
        msgEl.textContent = `${label} is not valid JSON: ${e.message}`;
        msgEl.style.color = '#ef4444';
        return { ok: false, value: null };
    }
};

const handleSaveService = async () => {
    const btn = document.getElementById('save-service-btn');
    const msgEl = document.getElementById('save-service-msg');
    const title = document.getElementById('svc-title')?.value.trim();
    const segment = effectiveSegmentValue().trim();

    if (!title) { msgEl.textContent = 'Title is required.'; msgEl.style.color = '#ef4444'; return; }
    if (!segment) { msgEl.textContent = 'Category is required.'; msgEl.style.color = '#ef4444'; return; }

    const comparisonTable = parseJsonField('svc-comparison-table', msgEl, 'Comparison Table');
    if (!comparisonTable.ok) return;
    const faqs = parseJsonField('svc-faqs', msgEl, 'FAQs');
    if (!faqs.ok) return;

    const sizePricing = editingSizePricing.length > 0
        ? Object.fromEntries(editingSizePricing.map(p => [p.tag, Number(p.price) || 0]))
        : null;
    const sizeMrp = editingSizePricing.length > 0 && editingSizePricing.some(p => p.mrp !== '' && p.mrp != null)
        ? Object.fromEntries(editingSizePricing.filter(p => p.mrp !== '' && p.mrp != null).map(p => [p.tag, Number(p.mrp) || 0]))
        : null;
    const scalarMrp = document.getElementById('svc-mrp')?.value.trim();

    const serviceData = {
        id: editingServiceId || `service_${Date.now()}`,
        segment,
        // Always sent (null for non-products) so re-filing a product under another segment clears it.
        productCategoryId: isProductsSegment(segment) ? (Number(document.getElementById('svc-product-category')?.value) || null) : null,
        title,
        description: document.getElementById('svc-description')?.value || '',
        tagline: document.getElementById('svc-tagline')?.value || '',
        estimatedTime: document.getElementById('svc-estimated-time')?.value || '',
        promoText: document.getElementById('svc-promo-text')?.value || '',
        price: document.getElementById('svc-price')?.value || '',
        mrp: sizeMrp || (scalarMrp || null),
        sizePricing,
        imageUrls: editingImageUrls,
        galleryUrls: editingGalleryUrls,
        features: editingFeatures,
        includedFeatures: editingIncludedFeatures.map(name => ({ name })),
        addons: editingAddons.map(a => ({ name: a.name, price: Number(a.price) || 0 })),
        isAddon: !!document.getElementById('svc-is-addon')?.checked,
        specifications: Object.fromEntries(editingSpecifications.map(p => [p.label, p.value])),
        comparisonTable: comparisonTable.value,
        faqs: faqs.value,
        tyre_brand: document.getElementById('svc-tyre-brand')?.value || '',
        tyre_model: document.getElementById('svc-tyre-model')?.value || '',
        tyre_width: document.getElementById('svc-tyre-width')?.value || '',
        tyre_profile: document.getElementById('svc-tyre-profile')?.value || '',
        tyre_radius: document.getElementById('svc-tyre-radius')?.value || '',
        tyre_loadIndex: document.getElementById('svc-tyre-load-index')?.value || '',
        tyre_speedRating: document.getElementById('svc-tyre-speed-rating')?.value || '',
    };

    setButtonLoadingState(btn, true);
    const success = await api.saveService(serviceData);
    setButtonLoadingState(btn, false);
    if (success) {
        msgEl.textContent = `✓ Service "${title}" saved successfully!`;
        msgEl.style.color = '#22c55e';
        await loadServicesData();
        resetServiceForm();
    } else {
        msgEl.textContent = 'Failed to save service.';
        msgEl.style.color = '#ef4444';
    }
};

export const loadServicesData = async () => {
    servicesCache = await api.fetchAllServices();
    const tableArea = document.getElementById('service-table-area');
    if (tableArea) tableArea.innerHTML = renderServicesTable(document.getElementById('service-segment-filter')?.value);
    const formArea = document.getElementById('service-form-area');
    if (formArea && !formArea.innerHTML.trim()) formArea.innerHTML = renderServiceForm();
};

export const renderServicesSection = () => `
    <div class="admin-card">
        <h3>Services</h3>
        <div id="service-table-area"><p class="admin-empty">Loading services...</p></div>
    </div>
    <div id="service-form-area">${renderServiceForm()}</div>`;

export const bindServicesListeners = (container) => {
    container.addEventListener('change', (e) => {
        if (e.target.id === 'service-segment-filter') {
            document.getElementById('service-table-area').innerHTML = renderServicesTable(e.target.value);
        }
        if (e.target.id === 'svc-segment' || e.target.id === 'svc-segment-new') {
            if (e.target.id === 'svc-segment') {
                const newInput = document.getElementById('svc-segment-new');
                const isNew = e.target.value === NEW_SEGMENT_SENTINEL;
                if (newInput) {
                    newInput.style.display = isNew ? '' : 'none';
                    if (isNew) newInput.focus(); else newInput.value = '';
                }
            }
            const kind = segmentKind(effectiveSegmentValue());
            document.getElementById('svc-product-category-group').style.display = isProductsSegment(effectiveSegmentValue()) ? '' : 'none';
            document.getElementById('svc-tyre-fields').style.display = (kind === 'tyre' || showTyreFieldsOverride) ? '' : 'none';
            document.getElementById('svc-size-pricing-fields').style.display = (kind === 'sized' || showSizePricingOverride) ? '' : 'none';
        }
        if (e.target.id === 'svc-show-tyre-fields') {
            showTyreFieldsOverride = e.target.checked;
            document.getElementById('svc-tyre-fields').style.display = e.target.checked ? '' : (segmentKind(effectiveSegmentValue()) === 'tyre' ? '' : 'none');
        }
        if (e.target.id === 'svc-show-size-pricing') {
            showSizePricingOverride = e.target.checked;
            document.getElementById('svc-size-pricing-fields').style.display = e.target.checked ? '' : (segmentKind(effectiveSegmentValue()) === 'sized' ? '' : 'none');
        }
    });

    container.addEventListener('click', async (e) => {
        const editBtn = e.target.closest('.edit-service-btn');
        const deleteBtn = e.target.closest('.delete-service-btn');
        const saveBtn = e.target.closest('#save-service-btn');
        const cancelBtn = e.target.closest('#cancel-service-edit-btn');

        if (editBtn) handleEditService(editBtn.dataset.id);
        if (deleteBtn) {
            const service = servicesCache.find(s => s.id === deleteBtn.dataset.id);
            if (service && confirm(`Delete service "${service.title}"?`)) {
                const success = await api.deleteService(service.id);
                if (success) await loadServicesData();
            }
        }
        if (saveBtn) handleSaveService();
        if (cancelBtn) resetServiceForm();

        // Chip-list add/remove — string lists
        const addImage = e.target.closest('#svc-add-image-url-btn');
        if (addImage) {
            const input = document.getElementById('svc-image-url-input');
            if (input.value.trim()) { editingImageUrls.push(input.value.trim()); input.value = ''; document.getElementById('svc-image-urls-chips').innerHTML = renderStringChips(editingImageUrls, 'svc-remove-image-url-btn'); }
        }
        const removeImage = e.target.closest('.svc-remove-image-url-btn');
        if (removeImage) { editingImageUrls.splice(Number(removeImage.dataset.index), 1); document.getElementById('svc-image-urls-chips').innerHTML = renderStringChips(editingImageUrls, 'svc-remove-image-url-btn'); }

        const addGallery = e.target.closest('#svc-add-gallery-url-btn');
        if (addGallery) {
            const input = document.getElementById('svc-gallery-url-input');
            if (input.value.trim()) { editingGalleryUrls.push(input.value.trim()); input.value = ''; document.getElementById('svc-gallery-urls-chips').innerHTML = renderStringChips(editingGalleryUrls, 'svc-remove-gallery-url-btn'); }
        }
        const removeGallery = e.target.closest('.svc-remove-gallery-url-btn');
        if (removeGallery) { editingGalleryUrls.splice(Number(removeGallery.dataset.index), 1); document.getElementById('svc-gallery-urls-chips').innerHTML = renderStringChips(editingGalleryUrls, 'svc-remove-gallery-url-btn'); }

        const addFeature = e.target.closest('#svc-add-feature-btn');
        if (addFeature) {
            const input = document.getElementById('svc-feature-input');
            if (input.value.trim()) { editingFeatures.push(input.value.trim()); input.value = ''; document.getElementById('svc-features-chips').innerHTML = renderStringChips(editingFeatures, 'svc-remove-feature-btn'); }
        }
        const removeFeature = e.target.closest('.svc-remove-feature-btn');
        if (removeFeature) { editingFeatures.splice(Number(removeFeature.dataset.index), 1); document.getElementById('svc-features-chips').innerHTML = renderStringChips(editingFeatures, 'svc-remove-feature-btn'); }

        const addIncludedFeature = e.target.closest('#svc-add-included-feature-btn');
        if (addIncludedFeature) {
            const input = document.getElementById('svc-included-feature-input');
            if (input.value.trim()) { editingIncludedFeatures.push(input.value.trim()); input.value = ''; document.getElementById('svc-included-features-chips').innerHTML = renderStringChips(editingIncludedFeatures, 'svc-remove-included-feature-btn'); }
        }
        const removeIncludedFeature = e.target.closest('.svc-remove-included-feature-btn');
        if (removeIncludedFeature) { editingIncludedFeatures.splice(Number(removeIncludedFeature.dataset.index), 1); document.getElementById('svc-included-features-chips').innerHTML = renderStringChips(editingIncludedFeatures, 'svc-remove-included-feature-btn'); }

        // Chip-list add/remove — pair lists
        const addAddon = e.target.closest('#svc-add-addon-btn');
        if (addAddon) {
            const nameInput = document.getElementById('svc-addon-name-input');
            const priceInput = document.getElementById('svc-addon-price-input');
            if (nameInput.value.trim()) {
                editingAddons.push({ name: nameInput.value.trim(), price: priceInput.value || 0 });
                nameInput.value = ''; priceInput.value = '';
                document.getElementById('svc-addons-chips').innerHTML = renderPairChips(editingAddons, 'svc-remove-addon-btn', (a) => `${a.name}: ₹${a.price}`);
            }
        }
        const removeAddon = e.target.closest('.svc-remove-addon-btn');
        if (removeAddon) { editingAddons.splice(Number(removeAddon.dataset.index), 1); document.getElementById('svc-addons-chips').innerHTML = renderPairChips(editingAddons, 'svc-remove-addon-btn', (a) => `${a.name}: ₹${a.price}`); }

        const addSpec = e.target.closest('#svc-add-spec-btn');
        if (addSpec) {
            const labelInput = document.getElementById('svc-spec-label-input');
            const valueInput = document.getElementById('svc-spec-value-input');
            if (labelInput.value.trim()) {
                editingSpecifications.push({ label: labelInput.value.trim(), value: valueInput.value.trim() });
                labelInput.value = ''; valueInput.value = '';
                document.getElementById('svc-specs-chips').innerHTML = renderPairChips(editingSpecifications, 'svc-remove-spec-btn', (p) => `${p.label}: ${p.value}`);
            }
        }
        const removeSpec = e.target.closest('.svc-remove-spec-btn');
        if (removeSpec) { editingSpecifications.splice(Number(removeSpec.dataset.index), 1); document.getElementById('svc-specs-chips').innerHTML = renderPairChips(editingSpecifications, 'svc-remove-spec-btn', (p) => `${p.label}: ${p.value}`); }

        const addSizePrice = e.target.closest('#svc-add-size-price-btn');
        if (addSizePrice) {
            const tagInput = document.getElementById('svc-size-tag-input');
            const priceInput = document.getElementById('svc-size-price-input');
            const mrpInput = document.getElementById('svc-size-mrp-input');
            if (priceInput.value !== '') {
                editingSizePricing = editingSizePricing.filter(p => p.tag !== tagInput.value);
                editingSizePricing.push({ tag: tagInput.value, price: priceInput.value, mrp: mrpInput.value || '' });
                priceInput.value = ''; mrpInput.value = '';
                document.getElementById('svc-size-pricing-chips').innerHTML = renderPairChips(editingSizePricing, 'svc-remove-size-price-btn', (p) => `${p.tag}: ₹${p.price}${p.mrp ? ' (MRP ₹' + p.mrp + ')' : ''}`);
            }
        }
        const removeSizePrice = e.target.closest('.svc-remove-size-price-btn');
        if (removeSizePrice) { editingSizePricing.splice(Number(removeSizePrice.dataset.index), 1); document.getElementById('svc-size-pricing-chips').innerHTML = renderPairChips(editingSizePricing, 'svc-remove-size-price-btn', (p) => `${p.tag}: ₹${p.price}${p.mrp ? ' (MRP ₹' + p.mrp + ')' : ''}`); }
    });
};
