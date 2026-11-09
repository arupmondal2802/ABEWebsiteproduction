import { setButtonLoadingState } from '../dom-helpers.js';
import * as api from '../api.js';

// Placements the storefront actually reads (pages/home.js, pages/products.js). Placement is free
// text in the DB, so anything else typed here is stored but not displayed anywhere.
const KNOWN_BANNER_PLACEMENTS = ['home-body', 'tyre-replacement', 'products-hero', 'products-promo'];

let reelsCache = [];
let testimonialsCache = [];
let bannersCache = [];
let editingReelId = null;
let editingTestimonialId = null;
let editingBannerId = null;

// ── Reels ────────────────────────────────────────────────────────────────────

const renderReelsTable = () => {
    if (reelsCache.length === 0) return '<p class="admin-empty">No reels yet. Create one below.</p>';
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>Order</th><th>Title</th><th>Video URL</th><th>Actions</th></tr></thead>
                <tbody>
                    ${reelsCache.map(r => `
                        <tr>
                            <td>${r.sortOrder ?? '—'}</td>
                            <td><strong>${r.title}</strong></td>
                            <td style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${r.videoUrl}</td>
                            <td class="action-cell">
                                <button class="admin-btn-sm edit-reel-btn" data-id="${r.id}">Edit</button>
                                <button class="admin-btn-sm danger delete-reel-btn" data-id="${r.id}">Delete</button>
                            </td>
                        </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
};

const renderReelForm = () => {
    const editing = editingReelId ? reelsCache.find(r => r.id === editingReelId) : null;
    return `
    <div class="admin-card">
        <h3>${editingReelId ? 'Edit Reel' : 'Add New Reel'}</h3>
        <div class="admin-form-grid">
            <div class="form-group"><label>Title *</label><input type="text" id="reel-title" class="form-group-input" value="${editing?.title || ''}"></div>
            <div class="form-group"><label>Video URL *</label><input type="text" id="reel-video-url" class="form-group-input" placeholder="https://....mp4" value="${editing?.videoUrl || ''}"></div>
            <div class="form-group"><label>Order</label><input type="number" id="reel-sort-order" class="form-group-input" value="${editing?.sortOrder ?? 0}"></div>
        </div>
        <div style="margin-top:14px;display:flex;gap:10px;align-items:center">
            <button class="auth-btn" id="save-reel-btn" style="max-width:200px"><i class="fas fa-save"></i> ${editingReelId ? 'Update Reel' : 'Create Reel'}</button>
            <button class="admin-btn-sm" id="cancel-reel-edit-btn" style="${editingReelId ? '' : 'display:none'}">Cancel Edit</button>
        </div>
        <div id="save-reel-msg" style="margin-top:10px;font-size:14px"></div>
    </div>`;
};

const resetReelForm = () => { editingReelId = null; const a = document.getElementById('reel-form-area'); if (a) a.innerHTML = renderReelForm(); };

const handleSaveReel = async () => {
    const btn = document.getElementById('save-reel-btn');
    const msgEl = document.getElementById('save-reel-msg');
    const title = document.getElementById('reel-title')?.value.trim();
    const videoUrl = document.getElementById('reel-video-url')?.value.trim();
    if (!title || !videoUrl) { msgEl.textContent = 'Title and Video URL are required.'; msgEl.style.color = '#ef4444'; return; }

    setButtonLoadingState(btn, true);
    const success = await api.saveReel({ id: editingReelId, title, videoUrl, sortOrder: Number(document.getElementById('reel-sort-order')?.value) || 0 });
    setButtonLoadingState(btn, false);
    if (success) { await loadHomepageContentData(); resetReelForm(); }
    else { msgEl.textContent = 'Failed to save reel.'; msgEl.style.color = '#ef4444'; }
};

// ── Testimonials ─────────────────────────────────────────────────────────────

const renderTestimonialsTable = () => {
    if (testimonialsCache.length === 0) return '<p class="admin-empty">No testimonials yet. Create one below.</p>';
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>Order</th><th>Text</th><th>Customer</th><th>Actions</th></tr></thead>
                <tbody>
                    ${testimonialsCache.map(t => `
                        <tr>
                            <td>${t.sortOrder ?? '—'}</td>
                            <td>${t.text}</td>
                            <td>${t.customerName || '—'}</td>
                            <td class="action-cell">
                                <button class="admin-btn-sm edit-testimonial-btn" data-id="${t.id}">Edit</button>
                                <button class="admin-btn-sm danger delete-testimonial-btn" data-id="${t.id}">Delete</button>
                            </td>
                        </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
};

const renderTestimonialForm = () => {
    const editing = editingTestimonialId ? testimonialsCache.find(t => t.id === editingTestimonialId) : null;
    return `
    <div class="admin-card">
        <h3>${editingTestimonialId ? 'Edit Testimonial' : 'Add New Testimonial'}</h3>
        <div class="form-group"><label>Quote *</label><textarea id="testimonial-text" class="form-group-input" rows="2">${editing?.text || ''}</textarea></div>
        <div class="admin-form-grid" style="margin-top:6px">
            <div class="form-group"><label>Customer Name</label><input type="text" id="testimonial-customer-name" class="form-group-input" value="${editing?.customerName || ''}"></div>
            <div class="form-group"><label>Media URL (image or .mp4)</label><input type="text" id="testimonial-media-url" class="form-group-input" value="${editing?.mediaUrl || ''}"></div>
            <div class="form-group"><label>Order</label><input type="number" id="testimonial-sort-order" class="form-group-input" value="${editing?.sortOrder ?? 0}"></div>
        </div>
        <div style="margin-top:14px;display:flex;gap:10px;align-items:center">
            <button class="auth-btn" id="save-testimonial-btn" style="max-width:200px"><i class="fas fa-save"></i> ${editingTestimonialId ? 'Update' : 'Create'}</button>
            <button class="admin-btn-sm" id="cancel-testimonial-edit-btn" style="${editingTestimonialId ? '' : 'display:none'}">Cancel Edit</button>
        </div>
        <div id="save-testimonial-msg" style="margin-top:10px;font-size:14px"></div>
    </div>`;
};

const resetTestimonialForm = () => { editingTestimonialId = null; const a = document.getElementById('testimonial-form-area'); if (a) a.innerHTML = renderTestimonialForm(); };

const handleSaveTestimonial = async () => {
    const btn = document.getElementById('save-testimonial-btn');
    const msgEl = document.getElementById('save-testimonial-msg');
    const text = document.getElementById('testimonial-text')?.value.trim();
    if (!text) { msgEl.textContent = 'Quote text is required.'; msgEl.style.color = '#ef4444'; return; }

    setButtonLoadingState(btn, true);
    const success = await api.saveTestimonial({
        id: editingTestimonialId, text,
        customerName: document.getElementById('testimonial-customer-name')?.value || '',
        mediaUrl: document.getElementById('testimonial-media-url')?.value || '',
        sortOrder: Number(document.getElementById('testimonial-sort-order')?.value) || 0,
    });
    setButtonLoadingState(btn, false);
    if (success) { await loadHomepageContentData(); resetTestimonialForm(); }
    else { msgEl.textContent = 'Failed to save testimonial.'; msgEl.style.color = '#ef4444'; }
};

// ── Banners ──────────────────────────────────────────────────────────────────

const renderBannersTable = () => {
    if (bannersCache.length === 0) return '<p class="admin-empty">No banners yet. Create one below.</p>';
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead><tr><th>Order</th><th>Title</th><th>Placement</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                    ${bannersCache.map(b => `
                        <tr class="${b.status === 'active' ? '' : 'row-inactive'}">
                            <td>${b.sortOrder ?? '—'}</td>
                            <td><strong>${b.title}</strong></td>
                            <td>${b.placement}</td>
                            <td><span class="status-badge ${b.status === 'active' ? 'active' : 'inactive'}">${b.status}</span></td>
                            <td class="action-cell">
                                <button class="admin-btn-sm edit-banner-btn" data-id="${b.id}">Edit</button>
                                <button class="admin-btn-sm danger delete-banner-btn" data-id="${b.id}">Delete</button>
                            </td>
                        </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
};

const renderBannerForm = () => {
    const editing = editingBannerId ? bannersCache.find(b => b.id === editingBannerId) : null;
    const existingPlacements = [...new Set(bannersCache.map(b => b.placement))];
    return `
    <div class="admin-card">
        <h3>${editingBannerId ? 'Edit Banner' : 'Add New Banner'}</h3>
        <div class="admin-form-grid">
            <div class="form-group"><label>Title *</label><input type="text" id="banner-title" class="form-group-input" value="${editing?.title || ''}"></div>
            <div class="form-group"><label>Image URL *</label><input type="text" id="banner-image-url" class="form-group-input" value="${editing?.imageUrl || ''}"></div>
            <div class="form-group"><label>Link URL</label><input type="text" id="banner-link-url" class="form-group-input" value="${editing?.linkUrl || ''}"></div>
            <div class="form-group">
                <label>Placement</label>
                <input type="text" id="banner-placement" class="form-group-input" list="banner-placement-options" value="${editing?.placement || 'home-body'}">
                <datalist id="banner-placement-options">${[...KNOWN_BANNER_PLACEMENTS, ...existingPlacements].filter((v, i, arr) => arr.indexOf(v) === i).map(p => `<option value="${p}">`).join('')}</datalist>
                <small style="display:block;margin-top:6px;color:var(--text-muted);line-height:1.5">
                    <strong>home-body</strong> — homepage carousel · <strong>tyre-replacement</strong> — Tyre page ·
                    <strong>products-hero</strong> — big rotating banner at the top of Our Products (wide image, ~1600×500) ·
                    <strong>products-promo</strong> — offer banners between Our Products shelves (~800×400)
                </small>
            </div>
            <div class="form-group">
                <label>Status</label>
                <select id="banner-status" class="form-group-input">
                    <option value="active" ${editing?.status !== 'inactive' ? 'selected' : ''}>Active</option>
                    <option value="inactive" ${editing?.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                </select>
            </div>
            <div class="form-group">
                <label>Scaling</label>
                <select id="banner-scaling" class="form-group-input">
                    <option value="cover" ${editing?.scaling !== 'contain' ? 'selected' : ''}>Cover</option>
                    <option value="contain" ${editing?.scaling === 'contain' ? 'selected' : ''}>Contain</option>
                </select>
            </div>
            <div class="form-group"><label>Order</label><input type="number" id="banner-sort-order" class="form-group-input" value="${editing?.sortOrder ?? 0}"></div>
        </div>
        <div style="margin-top:14px;display:flex;gap:10px;align-items:center">
            <button class="auth-btn" id="save-banner-btn" style="max-width:200px"><i class="fas fa-save"></i> ${editingBannerId ? 'Update' : 'Create'}</button>
            <button class="admin-btn-sm" id="cancel-banner-edit-btn" style="${editingBannerId ? '' : 'display:none'}">Cancel Edit</button>
        </div>
        <div id="save-banner-msg" style="margin-top:10px;font-size:14px"></div>
    </div>`;
};

const resetBannerForm = () => { editingBannerId = null; const a = document.getElementById('banner-form-area'); if (a) a.innerHTML = renderBannerForm(); };

const handleSaveBanner = async () => {
    const btn = document.getElementById('save-banner-btn');
    const msgEl = document.getElementById('save-banner-msg');
    const title = document.getElementById('banner-title')?.value.trim();
    const imageUrl = document.getElementById('banner-image-url')?.value.trim();
    if (!title || !imageUrl) { msgEl.textContent = 'Title and Image URL are required.'; msgEl.style.color = '#ef4444'; return; }

    setButtonLoadingState(btn, true);
    const success = await api.saveBanner({
        id: editingBannerId, title, imageUrl,
        linkUrl: document.getElementById('banner-link-url')?.value || '',
        placement: document.getElementById('banner-placement')?.value || 'home-body',
        status: document.getElementById('banner-status')?.value || 'active',
        scaling: document.getElementById('banner-scaling')?.value || 'cover',
        sortOrder: Number(document.getElementById('banner-sort-order')?.value) || 0,
    });
    setButtonLoadingState(btn, false);
    if (success) { await loadHomepageContentData(); resetBannerForm(); }
    else { msgEl.textContent = 'Failed to save banner.'; msgEl.style.color = '#ef4444'; }
};

// ── Shared wiring ────────────────────────────────────────────────────────────

export const renderHomepageContentSection = () => `
    <div class="admin-card"><h3>Reels</h3><div id="reel-table-area"><p class="admin-empty">Loading reels...</p></div></div>
    <div id="reel-form-area">${renderReelForm()}</div>

    <div class="admin-card"><h3>Testimonials</h3><div id="testimonial-table-area"><p class="admin-empty">Loading testimonials...</p></div></div>
    <div id="testimonial-form-area">${renderTestimonialForm()}</div>

    <div class="admin-card"><h3>Banners</h3><div id="banner-table-area"><p class="admin-empty">Loading banners...</p></div></div>
    <div id="banner-form-area">${renderBannerForm()}</div>`;

export const loadHomepageContentData = async () => {
    let data;
    try {
        data = await api.fetchHomepageData();
    } catch (e) {
        console.error('Failed to load homepage content for admin:', e);
        return;
    }
    reelsCache = data.reels || [];
    testimonialsCache = (data.testimonials || []).filter(t => t.id !== undefined);
    bannersCache = (data.banners || []).filter(b => b.id !== undefined); // defensive: a banner with no id has no row to edit/delete via this table's actions

    const reelTableArea = document.getElementById('reel-table-area');
    if (reelTableArea) reelTableArea.innerHTML = renderReelsTable();
    const testimonialTableArea = document.getElementById('testimonial-table-area');
    if (testimonialTableArea) testimonialTableArea.innerHTML = renderTestimonialsTable();
    const bannerTableArea = document.getElementById('banner-table-area');
    if (bannerTableArea) bannerTableArea.innerHTML = renderBannersTable();
};

export const bindHomepageContentListeners = (container) => {
    container.addEventListener('click', async (e) => {
        const editReelBtn = e.target.closest('.edit-reel-btn');
        const deleteReelBtn = e.target.closest('.delete-reel-btn');
        const saveReelBtn = e.target.closest('#save-reel-btn');
        const cancelReelBtn = e.target.closest('#cancel-reel-edit-btn');
        if (editReelBtn) { editingReelId = Number(editReelBtn.dataset.id); document.getElementById('reel-form-area').innerHTML = renderReelForm(); }
        if (deleteReelBtn) {
            const reel = reelsCache.find(r => r.id === Number(deleteReelBtn.dataset.id));
            if (reel && confirm(`Delete reel "${reel.title}"?`)) { const success = await api.deleteReel(reel.id); if (success) await loadHomepageContentData(); }
        }
        if (saveReelBtn) handleSaveReel();
        if (cancelReelBtn) resetReelForm();

        const editTestimonialBtn = e.target.closest('.edit-testimonial-btn');
        const deleteTestimonialBtn = e.target.closest('.delete-testimonial-btn');
        const saveTestimonialBtn = e.target.closest('#save-testimonial-btn');
        const cancelTestimonialBtn = e.target.closest('#cancel-testimonial-edit-btn');
        if (editTestimonialBtn) { editingTestimonialId = Number(editTestimonialBtn.dataset.id); document.getElementById('testimonial-form-area').innerHTML = renderTestimonialForm(); }
        if (deleteTestimonialBtn) {
            const t = testimonialsCache.find(x => x.id === Number(deleteTestimonialBtn.dataset.id));
            if (t && confirm(`Delete this testimonial?`)) { const success = await api.deleteTestimonial(t.id); if (success) await loadHomepageContentData(); }
        }
        if (saveTestimonialBtn) handleSaveTestimonial();
        if (cancelTestimonialBtn) resetTestimonialForm();

        const editBannerBtn = e.target.closest('.edit-banner-btn');
        const deleteBannerBtn = e.target.closest('.delete-banner-btn');
        const saveBannerBtn = e.target.closest('#save-banner-btn');
        const cancelBannerBtn = e.target.closest('#cancel-banner-edit-btn');
        if (editBannerBtn) { editingBannerId = Number(editBannerBtn.dataset.id); document.getElementById('banner-form-area').innerHTML = renderBannerForm(); }
        if (deleteBannerBtn) {
            const b = bannersCache.find(x => x.id === Number(deleteBannerBtn.dataset.id));
            if (b && confirm(`Delete banner "${b.title}"?`)) { const success = await api.deleteBanner(b.id); if (success) await loadHomepageContentData(); }
        }
        if (saveBannerBtn) handleSaveBanner();
        if (cancelBannerBtn) resetBannerForm();
    });
};
