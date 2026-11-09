import { setButtonLoadingState } from '../dom-helpers.js';
import * as api from '../api.js';
import { setProductCategoryOptions } from './adminServices.js';

let categoriesCache = [];
let editingCategoryId = null;

const renderCategoriesTable = () => {
    if (categoriesCache.length === 0) return '<p class="admin-empty">No product categories yet. Create one below.</p>';
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>Order</th><th>Icon</th><th>Name</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                    ${categoriesCache.map(c => `
                        <tr class="${c.status === 'active' ? '' : 'row-inactive'}">
                            <td>${c.sortOrder ?? 0}</td>
                            <td>${c.imageUrl ? `<img src="${c.imageUrl}" alt="" style="width:36px;height:36px;object-fit:contain;border-radius:8px;background:var(--bg-tertiary)">` : '—'}</td>
                            <td><strong>${c.name}</strong></td>
                            <td><span class="status-badge ${c.status === 'active' ? 'active' : 'inactive'}">${c.status}</span></td>
                            <td class="action-cell">
                                <button class="admin-btn-sm edit-product-category-btn" data-id="${c.id}">Edit</button>
                                <button class="admin-btn-sm danger delete-product-category-btn" data-id="${c.id}">Delete</button>
                            </td>
                        </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
};

const renderCategoryForm = () => {
    const editing = editingCategoryId ? categoriesCache.find(c => c.id === editingCategoryId) : null;
    return `
    <div class="admin-card">
        <h3>${editingCategoryId ? 'Edit Category' : 'Add New Category'}</h3>
        <div class="admin-form-grid">
            <div class="form-group"><label>Name *</label><input type="text" id="pcat-name" class="form-group-input" placeholder="e.g. Seat Covers" value="${editing?.name || ''}"></div>
            <div class="form-group"><label>Icon URL <span style="font-weight:400;color:var(--text-muted)">(square works best)</span></label><input type="text" id="pcat-image-url" class="form-group-input" placeholder="https://..." value="${editing?.imageUrl || ''}"></div>
            <div class="form-group"><label>Order (lowest first)</label><input type="number" id="pcat-sort-order" class="form-group-input" value="${editing?.sortOrder ?? 0}"></div>
            <div class="form-group">
                <label>Status</label>
                <select id="pcat-status" class="form-group-input">
                    <option value="active" ${editing?.status !== 'inactive' ? 'selected' : ''}>Active</option>
                    <option value="inactive" ${editing?.status === 'inactive' ? 'selected' : ''}>Inactive (hide category, keep its products)</option>
                </select>
            </div>
        </div>
        <div style="margin-top:14px;display:flex;gap:10px;align-items:center">
            <button class="auth-btn" id="save-product-category-btn" style="max-width:200px"><i class="fas fa-save"></i> ${editingCategoryId ? 'Update' : 'Create'}</button>
            <button class="admin-btn-sm" id="cancel-product-category-edit-btn" style="${editingCategoryId ? '' : 'display:none'}">Cancel Edit</button>
        </div>
        <div id="save-product-category-msg" style="margin-top:10px;font-size:14px"></div>
    </div>`;
};

const resetCategoryForm = () => {
    editingCategoryId = null;
    const area = document.getElementById('product-category-form-area');
    if (area) area.innerHTML = renderCategoryForm();
};

const handleSaveCategory = async () => {
    const btn = document.getElementById('save-product-category-btn');
    const msgEl = document.getElementById('save-product-category-msg');
    const name = document.getElementById('pcat-name')?.value.trim();
    if (!name) { msgEl.textContent = 'Name is required.'; msgEl.style.color = '#ef4444'; return; }

    setButtonLoadingState(btn, true);
    const success = await api.saveProductCategory({
        id: editingCategoryId, name,
        imageUrl: document.getElementById('pcat-image-url')?.value.trim() || '',
        status: document.getElementById('pcat-status')?.value || 'active',
        sortOrder: Number(document.getElementById('pcat-sort-order')?.value) || 0,
    });
    setButtonLoadingState(btn, false);
    if (success) { await loadProductCategoriesData(); resetCategoryForm(); }
    else { msgEl.textContent = 'Failed to save category.'; msgEl.style.color = '#ef4444'; }
};

export const renderProductCategoriesSection = () => `
    <div class="admin-card">
        <h3>Product Categories</h3>
        <p style="color:var(--text-secondary);font-size:14px;margin-bottom:12px">These build the category strip and shelves on the Our Products page. Assign a product to a category from Catalog → Products → Edit. A category with no products is hidden from the storefront until it has one.</p>
        <div id="product-category-table-area"><p class="admin-empty">Loading categories...</p></div>
    </div>
    <div id="product-category-form-area">${renderCategoryForm()}</div>`;

export const loadProductCategoriesData = async () => {
    categoriesCache = await api.fetchProductCategories();
    const tableArea = document.getElementById('product-category-table-area');
    if (tableArea) tableArea.innerHTML = renderCategoriesTable();
    // Keep the product form's category dropdown in step with what was just added/renamed/removed.
    setProductCategoryOptions(categoriesCache);
};

export const bindProductCategoriesListeners = (container) => {
    container.addEventListener('click', async (e) => {
        const editBtn = e.target.closest('.edit-product-category-btn');
        const deleteBtn = e.target.closest('.delete-product-category-btn');
        const saveBtn = e.target.closest('#save-product-category-btn');
        const cancelBtn = e.target.closest('#cancel-product-category-edit-btn');

        if (editBtn) {
            editingCategoryId = Number(editBtn.dataset.id);
            document.getElementById('product-category-form-area').innerHTML = renderCategoryForm();
        }
        if (deleteBtn) {
            const category = categoriesCache.find(c => c.id === Number(deleteBtn.dataset.id));
            if (category && confirm(`Delete category "${category.name}"? Its products stay in the catalog but become uncategorized.`)) {
                const success = await api.deleteProductCategory(category.id);
                if (success) { await loadProductCategoriesData(); if (editingCategoryId === category.id) resetCategoryForm(); }
            }
        }
        if (saveBtn) handleSaveCategory();
        if (cancelBtn) resetCategoryForm();
    });
};
