import { setButtonLoadingState } from '../dom-helpers.js';
import * as api from '../api.js';

let carBrandsCache = [];
let carModelsCache = [];
let carVariantsCache = [];
let editingBrandId = null;
let editingModelId = null; // { id, brandId } while editing; brandId is fixed at creation, carried in the form
let editingVariantId = null;
let addingModelForBrandId = null; // brand id currently showing an "add model" form
let addingVariantForModelId = null; // model id currently showing an "add variant" form

// <details> open/closed state must be tracked explicitly, not left to the browser's native
// toggle — every write re-renders the tree via innerHTML, which would otherwise silently
// collapse everything back to closed on every single edit/add/delete.
let openBrandIds = new Set();
let openModelIds = new Set();

// ── Tree render ──────────────────────────────────────────────────────────────

const renderVariantRow = (v) => `
    <tr>
        <td>${v.version}</td>
        <td>${v.yearRange || '—'}</td>
        <td>${v.fuelType || '—'}</td>
        <td>${v.tag || '—'}</td>
        <td>${v.frontTyresSpec || '—'}</td>
        <td class="action-cell">
            <button class="admin-btn-sm edit-variant-btn" data-id="${v.id}">Edit</button>
            <button class="admin-btn-sm danger delete-variant-btn" data-id="${v.id}">Delete</button>
        </td>
    </tr>`;

const renderVariantForm = (modelId, editing) => `
    <div class="variant-form-wrap" data-model-id="${modelId}" data-id="${editing?.id || ''}">
        <div class="admin-form-grid" style="margin-top:8px">
            <div class="form-group"><label>Version *</label><input type="text" class="form-group-input variant-version-input" value="${editing?.version || ''}"></div>
            <div class="form-group"><label>Year Range</label><input type="text" class="form-group-input variant-year-range-input" value="${editing?.yearRange || ''}"></div>
            <div class="form-group"><label>Fuel Type</label><input type="text" class="form-group-input variant-fuel-type-input" value="${editing?.fuelType || ''}"></div>
            <div class="form-group"><label>Car-size Tag</label><input type="text" class="form-group-input variant-tag-input" placeholder="e.g. hatchback" value="${editing?.tag || ''}"></div>
            <div class="form-group"><label>Front Tyre Spec</label><input type="text" class="form-group-input variant-front-spec-input" value="${editing?.frontTyresSpec || ''}"></div>
            <div class="form-group"><label>Front Width</label><input type="text" class="form-group-input variant-front-width-input" value="${editing?.frontTyresWidth || ''}"></div>
            <div class="form-group"><label>Front Profile</label><input type="text" class="form-group-input variant-front-profile-input" value="${editing?.frontTyresProfile || ''}"></div>
            <div class="form-group"><label>Front Radius</label><input type="text" class="form-group-input variant-front-radius-input" value="${editing?.frontTyresRadius || ''}"></div>
            <div class="form-group"><label>Rear Tyre Spec</label><input type="text" class="form-group-input variant-rear-spec-input" value="${editing?.rearTyresSpec || ''}"></div>
            <div class="form-group"><label>Rear Width</label><input type="text" class="form-group-input variant-rear-width-input" value="${editing?.rearTyresWidth || ''}"></div>
            <div class="form-group"><label>Rear Profile</label><input type="text" class="form-group-input variant-rear-profile-input" value="${editing?.rearTyresProfile || ''}"></div>
            <div class="form-group"><label>Rear Radius</label><input type="text" class="form-group-input variant-rear-radius-input" value="${editing?.rearTyresRadius || ''}"></div>
        </div>
        <div style="margin-top:10px;display:flex;gap:10px">
            <button class="admin-btn-sm save-variant-btn">${editing ? 'Update Variant' : 'Add Variant'}</button>
            <button class="admin-btn-sm cancel-variant-btn">Cancel</button>
        </div>
    </div>`;

const renderModelBlock = (model) => {
    const variants = carVariantsCache.filter(v => v.modelId === model.id);
    const isEditing = editingModelId === model.id;
    const isAddingVariant = addingVariantForModelId === model.id;
    const editingVariant = editingVariantId ? variants.find(v => v.id === editingVariantId) : null;
    return `
    <details class="admin-tree-node" data-model-node-id="${model.id}" ${openModelIds.has(model.id) ? 'open' : ''}>
        <summary>
            <strong>${model.name}</strong> <span class="admin-empty">(${variants.length} variant${variants.length === 1 ? '' : 's'})</span>
            <button class="admin-btn-sm edit-model-btn" data-id="${model.id}">Edit</button>
            <button class="admin-btn-sm add-variant-btn" data-model-id="${model.id}">Add Variant</button>
            <button class="admin-btn-sm danger delete-model-btn" data-id="${model.id}">Delete</button>
        </summary>
        <div style="padding:10px 0 10px 20px">
            ${isEditing ? `
                <div class="admin-form-grid">
                    <div class="form-group"><label>Model Name *</label><input type="text" id="edit-model-name" class="form-group-input" value="${model.name}"></div>
                    <div class="form-group"><label>Image URL</label><input type="text" id="edit-model-image" class="form-group-input" value="${model.image || ''}"></div>
                </div>
                <div style="margin-top:8px;display:flex;gap:10px">
                    <button class="admin-btn-sm save-model-edit-btn" data-id="${model.id}" data-brand-id="${model.brandId}">Save</button>
                    <button class="admin-btn-sm cancel-model-edit-btn">Cancel</button>
                </div>` : ''}
            ${variants.length > 0 ? `
                <div class="admin-table-wrap">
                    <table class="admin-table">
                        <thead><tr><th>Version</th><th>Years</th><th>Fuel</th><th>Tag</th><th>Front Tyre</th><th>Actions</th></tr></thead>
                        <tbody>${variants.map(renderVariantRow).join('')}</tbody>
                    </table>
                </div>` : '<p class="admin-empty">No variants yet.</p>'}
            ${isAddingVariant ? renderVariantForm(model.id, null) : ''}
            ${editingVariant ? renderVariantForm(model.id, editingVariant) : ''}
        </div>
    </details>`;
};

const renderBrandBlock = (brand) => {
    const models = carModelsCache.filter(m => m.brandId === brand.id);
    const isEditing = editingBrandId === brand.id;
    const isAddingModel = addingModelForBrandId === brand.id;
    return `
    <details class="admin-tree-node" data-brand-node-id="${brand.id}" ${openBrandIds.has(brand.id) ? 'open' : ''}>
        <summary>
            ${brand.sortOrder != null ? `<span class="status-badge active" title="Display order in the car picker">#${brand.sortOrder}</span>` : ''}
            ${brand.logo ? `<img src="${brand.logo}" alt="" style="width:20px;height:20px;object-fit:contain;vertical-align:middle;margin-right:6px">` : ''}
            <strong>${brand.name}</strong> <span class="admin-empty">(${models.length} model${models.length === 1 ? '' : 's'})</span>
            <button class="admin-btn-sm edit-brand-btn" data-id="${brand.id}">Edit</button>
            <button class="admin-btn-sm add-model-btn" data-brand-id="${brand.id}">Add Model</button>
            <button class="admin-btn-sm danger delete-brand-btn" data-id="${brand.id}">Delete</button>
        </summary>
        <div style="padding:10px 0 10px 20px">
            ${isEditing ? `
                <div class="admin-form-grid">
                    <div class="form-group"><label>Brand Name *</label><input type="text" id="edit-brand-name" class="form-group-input" value="${brand.name}"></div>
                    <div class="form-group"><label>Logo URL</label><input type="text" id="edit-brand-logo" class="form-group-input" value="${brand.logo || ''}"></div>
                    <div class="form-group"><label>Display Order (lowest first)</label><input type="number" id="edit-brand-sort-order" class="form-group-input" placeholder="Blank = A–Z after ordered brands" value="${brand.sortOrder ?? ''}"></div>
                </div>
                <div style="margin-top:8px;display:flex;gap:10px">
                    <button class="admin-btn-sm save-brand-edit-btn" data-id="${brand.id}">Save</button>
                    <button class="admin-btn-sm cancel-brand-edit-btn">Cancel</button>
                </div>` : ''}
            ${isAddingModel ? `
                <div class="admin-form-grid">
                    <div class="form-group"><label>Model Name *</label><input type="text" id="new-model-name" class="form-group-input"></div>
                    <div class="form-group"><label>Image URL</label><input type="text" id="new-model-image" class="form-group-input"></div>
                </div>
                <div style="margin-top:8px;display:flex;gap:10px">
                    <button class="admin-btn-sm save-new-model-btn" data-brand-id="${brand.id}">Add Model</button>
                    <button class="admin-btn-sm cancel-new-model-btn">Cancel</button>
                </div>` : ''}
            ${models.map(renderModelBlock).join('') || (isAddingModel ? '' : '<p class="admin-empty">No models yet.</p>')}
        </div>
    </details>`;
};

export const renderCarDatabaseSection = () => `
    <div class="admin-card">
        <h3>Car Database</h3>
        <p style="color:var(--text-secondary);font-size:14px;margin-bottom:12px">Brand → Model → Variant. Click a row to expand it. Brands are listed in the same order customers see them in the car picker: brands with a Display Order first (lowest number first), then the rest A–Z. Edit a brand to set or clear its order.</p>
        <div id="car-db-tree-area"><p class="admin-empty">Loading car database...</p></div>
        <div style="margin-top:14px">
            <div class="admin-form-grid">
                <div class="form-group"><label>New Brand Name</label><input type="text" id="new-brand-name" class="form-group-input"></div>
                <div class="form-group"><label>Logo URL</label><input type="text" id="new-brand-logo" class="form-group-input"></div>
                <div class="form-group"><label>Display Order (lowest first)</label><input type="number" id="new-brand-sort-order" class="form-group-input" placeholder="Blank = A–Z after ordered brands"></div>
            </div>
            <button class="admin-btn-sm" id="save-new-brand-btn" style="margin-top:8px">Add Brand</button>
            <div id="save-brand-msg" style="margin-top:10px;font-size:14px"></div>
        </div>
    </div>`;

const renderTree = () => {
    if (carBrandsCache.length === 0) return '<p class="admin-empty">No brands yet. Add one below.</p>';
    return carBrandsCache.map(renderBrandBlock).join('');
};

const refreshTree = () => { const a = document.getElementById('car-db-tree-area'); if (a) a.innerHTML = renderTree(); };

// Blank means "no fixed position" (null), not 0 — 0 would pin the brand above every ordered one.
const readSortOrder = (inputId) => {
    const raw = document.getElementById(inputId)?.value.trim();
    return raw ? Number(raw) : null;
};

export const loadCarDatabaseData = async () => {
    const [brands, models, variants] = await Promise.all([api.fetchCarBrandsAdmin(), api.fetchCarModelsAdmin(), api.fetchCarVariantsAdmin()]);
    carBrandsCache = brands;
    carModelsCache = models;
    carVariantsCache = variants;
    refreshTree();
};

export const bindCarDatabaseListeners = (container) => {
    // `toggle` doesn't bubble, so a normal (bubble-phase) delegated listener would never see it —
    // capture-phase listening on an ancestor still reaches it, since capture happens on the way
    // down to the actual target regardless of the bubbles flag. Keeps openBrandIds/openModelIds
    // in sync whenever the admin expands/collapses a row by clicking it directly (not via a
    // button), so a plain expand/collapse click also survives the next refreshTree().
    container.addEventListener('toggle', (e) => {
        const brandId = e.target.dataset?.brandNodeId;
        const modelId = e.target.dataset?.modelNodeId;
        if (brandId !== undefined) { if (e.target.open) openBrandIds.add(Number(brandId)); else openBrandIds.delete(Number(brandId)); }
        if (modelId !== undefined) { if (e.target.open) openModelIds.add(Number(modelId)); else openModelIds.delete(Number(modelId)); }
    }, true);

    container.addEventListener('click', async (e) => {
        // Action buttons (Edit/Add.../Delete) sit inside <summary> so they're reachable without
        // expanding the row first — but any click inside <summary> also triggers the browser's
        // native <details> open/close toggle. Without this, clicking e.g. "Add Model" would
        // simultaneously collapse the very row whose form it just opened.
        if (e.target.closest('summary') && e.target.closest('button')) {
            e.preventDefault();
        }

        // Brand: add
        if (e.target.closest('#save-new-brand-btn')) {
            const btn = e.target.closest('#save-new-brand-btn');
            const name = document.getElementById('new-brand-name')?.value.trim();
            const msgEl = document.getElementById('save-brand-msg');
            if (!name) { msgEl.textContent = 'Brand name is required.'; msgEl.style.color = '#ef4444'; return; }
            setButtonLoadingState(btn, true);
            const success = await api.saveCarBrand({ name, logo: document.getElementById('new-brand-logo')?.value || '', sortOrder: readSortOrder('new-brand-sort-order') });
            setButtonLoadingState(btn, false);
            if (success) { document.getElementById('new-brand-name').value = ''; document.getElementById('new-brand-logo').value = ''; document.getElementById('new-brand-sort-order').value = ''; await loadCarDatabaseData(); }
            else { msgEl.textContent = 'Failed to add brand.'; msgEl.style.color = '#ef4444'; }
            return;
        }
        // Brand: edit toggle / save / cancel
        const editBrandBtn = e.target.closest('.edit-brand-btn');
        if (editBrandBtn) { editingBrandId = Number(editBrandBtn.dataset.id); openBrandIds.add(editingBrandId); refreshTree(); return; }
        const cancelBrandEditBtn = e.target.closest('.cancel-brand-edit-btn');
        if (cancelBrandEditBtn) { editingBrandId = null; refreshTree(); return; }
        const saveBrandEditBtn = e.target.closest('.save-brand-edit-btn');
        if (saveBrandEditBtn) {
            const id = Number(saveBrandEditBtn.dataset.id);
            const name = document.getElementById('edit-brand-name')?.value.trim();
            if (!name) return;
            const success = await api.saveCarBrand({ id, name, logo: document.getElementById('edit-brand-logo')?.value || '', sortOrder: readSortOrder('edit-brand-sort-order') });
            if (success) { editingBrandId = null; await loadCarDatabaseData(); }
            return;
        }
        const deleteBrandBtn = e.target.closest('.delete-brand-btn');
        if (deleteBrandBtn) {
            const id = Number(deleteBrandBtn.dataset.id);
            const brand = carBrandsCache.find(b => b.id === id);
            const modelCount = carModelsCache.filter(m => m.brandId === id).length;
            const variantCount = carVariantsCache.filter(v => carModelsCache.some(m => m.brandId === id && m.id === v.modelId)).length;
            if (brand && confirm(`Delete "${brand.name}" and its ${modelCount} model(s) / ${variantCount} variant(s)? This cannot be undone.`)) {
                const success = await api.deleteCarBrand(id);
                if (success) await loadCarDatabaseData();
            }
            return;
        }

        // Model: add toggle / save / cancel
        const addModelBtn = e.target.closest('.add-model-btn');
        if (addModelBtn) { addingModelForBrandId = Number(addModelBtn.dataset.brandId); openBrandIds.add(addingModelForBrandId); refreshTree(); return; }
        const cancelNewModelBtn = e.target.closest('.cancel-new-model-btn');
        if (cancelNewModelBtn) { addingModelForBrandId = null; refreshTree(); return; }
        const saveNewModelBtn = e.target.closest('.save-new-model-btn');
        if (saveNewModelBtn) {
            const brandId = Number(saveNewModelBtn.dataset.brandId);
            const name = document.getElementById('new-model-name')?.value.trim();
            if (!name) return;
            const success = await api.saveCarModel({ brandId, name, image: document.getElementById('new-model-image')?.value || '' });
            if (success) { addingModelForBrandId = null; await loadCarDatabaseData(); }
            return;
        }
        const editModelBtn = e.target.closest('.edit-model-btn');
        if (editModelBtn) { editingModelId = Number(editModelBtn.dataset.id); openModelIds.add(editingModelId); refreshTree(); return; }
        const cancelModelEditBtn = e.target.closest('.cancel-model-edit-btn');
        if (cancelModelEditBtn) { editingModelId = null; refreshTree(); return; }
        const saveModelEditBtn = e.target.closest('.save-model-edit-btn');
        if (saveModelEditBtn) {
            const id = Number(saveModelEditBtn.dataset.id);
            const brandId = Number(saveModelEditBtn.dataset.brandId);
            const name = document.getElementById('edit-model-name')?.value.trim();
            if (!name) return;
            const success = await api.saveCarModel({ id, brandId, name, image: document.getElementById('edit-model-image')?.value || '' });
            if (success) { editingModelId = null; await loadCarDatabaseData(); }
            return;
        }
        const deleteModelBtn = e.target.closest('.delete-model-btn');
        if (deleteModelBtn) {
            const id = Number(deleteModelBtn.dataset.id);
            const model = carModelsCache.find(m => m.id === id);
            const variantCount = carVariantsCache.filter(v => v.modelId === id).length;
            if (model && confirm(`Delete "${model.name}" and its ${variantCount} variant(s)? This cannot be undone.`)) {
                const success = await api.deleteCarModel(id);
                if (success) await loadCarDatabaseData();
            }
            return;
        }

        // Variant: add toggle / save / cancel
        const addVariantBtn = e.target.closest('.add-variant-btn');
        if (addVariantBtn) { addingVariantForModelId = Number(addVariantBtn.dataset.modelId); editingVariantId = null; openModelIds.add(addingVariantForModelId); refreshTree(); return; }
        const cancelVariantBtn = e.target.closest('.cancel-variant-btn');
        if (cancelVariantBtn) { addingVariantForModelId = null; editingVariantId = null; refreshTree(); return; }
        const editVariantBtn = e.target.closest('.edit-variant-btn');
        if (editVariantBtn) { editingVariantId = Number(editVariantBtn.dataset.id); addingVariantForModelId = null; refreshTree(); return; }
        const saveVariantBtn = e.target.closest('.save-variant-btn');
        if (saveVariantBtn) {
            const scope = saveVariantBtn.closest('.variant-form-wrap');
            const modelId = Number(scope.dataset.modelId);
            const id = scope.dataset.id ? Number(scope.dataset.id) : null;
            const version = scope.querySelector('.variant-version-input')?.value.trim();
            if (!version) return;
            const variantData = {
                id, modelId, version,
                yearRange: scope.querySelector('.variant-year-range-input')?.value || '',
                fuelType: scope.querySelector('.variant-fuel-type-input')?.value || '',
                tag: scope.querySelector('.variant-tag-input')?.value || '',
                front_tyres: {
                    full_spec: scope.querySelector('.variant-front-spec-input')?.value || '',
                    width: scope.querySelector('.variant-front-width-input')?.value || '',
                    profile: scope.querySelector('.variant-front-profile-input')?.value || '',
                    radius: scope.querySelector('.variant-front-radius-input')?.value || '',
                },
                rear_tyres: {
                    full_spec: scope.querySelector('.variant-rear-spec-input')?.value || '',
                    width: scope.querySelector('.variant-rear-width-input')?.value || '',
                    profile: scope.querySelector('.variant-rear-profile-input')?.value || '',
                    radius: scope.querySelector('.variant-rear-radius-input')?.value || '',
                },
            };
            const success = await api.saveCarVariant(variantData);
            if (success) { addingVariantForModelId = null; editingVariantId = null; await loadCarDatabaseData(); }
            return;
        }
        const deleteVariantBtn = e.target.closest('.delete-variant-btn');
        if (deleteVariantBtn) {
            const id = Number(deleteVariantBtn.dataset.id);
            if (confirm('Delete this variant? This cannot be undone.')) {
                const success = await api.deleteCarVariant(id);
                if (success) await loadCarDatabaseData();
            }
        }
    });
};
