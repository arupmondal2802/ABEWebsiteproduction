import { escapeHtml } from '../lib/utils.js';
import { setButtonLoadingState } from '../dom-helpers.js';
import * as api from '../api.js';

let leadsCache = [];
let searchQuery = '';
let isLoading = false;
let loadError = '';
let leadsStorageMode = 'unknown';
let lastSyncedAt = null;

const formatLastSynced = () => {
    if (!lastSyncedAt) return '';
    return ` · Last synced ${lastSyncedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
};

export const setLeadsStorageMode = (mode) => {
    leadsStorageMode = mode || 'unknown';
};

const renderLeadsStorageBanner = () => {
    if (leadsStorageMode === 'neon') {
        return `<div class="admin-bulk-storage-badge neon"><i class="fas fa-database"></i> Connected to Neon PostgreSQL — Customer leads synced directly from Neon${formatLastSynced()}.</div>`;
    }
    if (leadsStorageMode === 'preview-cache' || leadsStorageMode === 'unconfigured') {
        return `<div class="admin-bulk-storage-badge preview"><i class="fas fa-exclamation-triangle"></i> Neon PostgreSQL Not Connected on this server (<code>DATABASE_URL</code> missing here — Cloudflare Worker secrets are separate from AI Studio preview secrets). Add <code>DATABASE_URL</code> in this environment's Secrets to sync live leads, or redeploy your updated app to Cloudflare to view them on <code>abigengine.in</code>.</div>`;
    }
    return '';
};

const formatLeadsLoadError = (error) => {
    if (error?.status === 401) {
        return 'Admin session expired. Please log in again to load customer leads from Neon.';
    }
    if (error?.status === 404) {
        return 'Leads endpoint (/api/user-data/enquiries) returned 404 on this server. Redeploy the latest Cloudflare Worker so it matches this frontend.';
    }
    if (error?.status === 503 || error?.code === 'NEON_DATABASE_NOT_CONFIGURED') {
        return error.message || 'Neon PostgreSQL (DATABASE_URL) is not configured on this server.';
    }
    return error?.message
        ? `Could not load customer leads: ${error.message}`
        : 'Could not load leads right now. Please try refreshing.';
};

const formatLeadDate = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return escapeHtml(String(value));
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const getFilteredLeads = () => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leadsCache;
    return leadsCache.filter((lead) =>
        [lead.name, lead.mobile, lead.car, lead.address, lead.service, lead.price, lead.status]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(q))
    );
};

const renderLeadsTable = () => {
    if (isLoading && leadsCache.length === 0) {
        return '<p class="admin-empty">Loading leads...</p>';
    }
    if (loadError) {
        const countEl = document.getElementById('admin-leads-count');
        if (countEl) countEl.textContent = 'Sync error';
        return `<p class="admin-empty" style="color:#ef4444">${escapeHtml(loadError)}</p>`;
    }

    const filtered = getFilteredLeads();
    const countLabel = searchQuery.trim()
        ? `${filtered.length} of ${leadsCache.length} leads`
        : `${leadsCache.length} lead${leadsCache.length === 1 ? '' : 's'}`;

    const countEl = document.getElementById('admin-leads-count');
    if (countEl) countEl.textContent = countLabel;

    if (leadsCache.length === 0) {
        if (leadsStorageMode === 'preview-cache' || leadsStorageMode === 'unconfigured') {
            return '<p class="admin-empty">No leads in local preview storage. Connect Neon <code>DATABASE_URL</code> to view live customer leads and enquiries.</p>';
        }
        return '<p class="admin-empty">No customer leads yet. "Get Prices" submissions and general enquiries will appear here.</p>';
    }
    if (filtered.length === 0) {
        return '<p class="admin-empty">No leads match your search.</p>';
    }

    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Date &amp; Time</th>
                        <th>Customer</th>
                        <th>Mobile</th>
                        <th>Car Model</th>
                        <th>Address / Area</th>
                        <th>Service</th>
                        <th>Selected Price</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.map((lead) => {
                        const digits = String(lead.mobile || '').replace(/\D/g, '').slice(-10);
                        const formattedMobile = digits ? `+91 ${digits}` : escapeHtml(lead.mobile || '—');
                        const isUnverified = String(lead.status || '').toLowerCase() === 'unverified';
                        const statusLabel = isUnverified ? 'Unverified' : 'Verified';
                        const statusClass = isUnverified ? 'inactive' : 'active';
                        const priceText = lead.price ? escapeHtml(String(lead.price)) : '—';
                        return `
                        <tr>
                            <td class="admin-lead-date">${escapeHtml(formatLeadDate(lead.createdAt))}</td>
                            <td><strong>${escapeHtml(lead.name || '—')}</strong></td>
                            <td>
                                <div class="admin-lead-mobile-cell">
                                    <span class="admin-lead-mobile-num">${formattedMobile}</span>
                                    ${digits.length === 10 ? `
                                        <span class="admin-lead-actions">
                                            <a href="tel:+91${digits}" class="admin-lead-action-link" title="Call customer" aria-label="Call ${escapeHtml(lead.name || digits)}">
                                                <i class="fas fa-phone"></i>
                                            </a>
                                            <a href="https://wa.me/91${digits}" target="_blank" rel="noopener noreferrer" class="admin-lead-action-link whatsapp" title="Message on WhatsApp" aria-label="WhatsApp ${escapeHtml(lead.name || digits)}">
                                                <i class="fab fa-whatsapp"></i>
                                            </a>
                                        </span>
                                    ` : ''}
                                </div>
                            </td>
                            <td>${escapeHtml(lead.car || '—')}</td>
                            <td>${escapeHtml(lead.address || '—')}</td>
                            <td>${escapeHtml(lead.service || 'General')}</td>
                            <td><strong>${priceText}</strong></td>
                            <td><span class="status-badge ${statusClass}">${statusLabel}</span></td>
                        </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>`;
};

export const renderLeadsSection = () => `
    <div class="admin-card">
        <div class="admin-leads-header">
            <div>
                <h3 style="margin-bottom:4px">Customer Leads &amp; Enquiries</h3>
                <p style="color:var(--text-secondary);font-size:14px;margin:0">Includes unverified Step 1 Get Prices leads, OTP-verified leads, and general enquiries.</p>
            </div>
            <button type="button" class="admin-btn-sm" id="refresh-leads-btn">
                <i class="fas fa-rotate-right"></i> Refresh
            </button>
        </div>
        <div id="admin-leads-storage-banner">${renderLeadsStorageBanner()}</div>
        <div class="admin-leads-toolbar">
            <div class="admin-leads-search">
                <i class="fas fa-search" aria-hidden="true"></i>
                <input type="search" id="leads-search-input" class="form-group-input" placeholder="Search by name, mobile, car, area, service, price, or status..." value="${escapeHtml(searchQuery)}">
            </div>
            <span id="admin-leads-count" class="admin-leads-count">0 leads</span>
        </div>
        <div id="leads-table-area">${renderLeadsTable()}</div>
    </div>`;

export const loadLeadsData = async () => {
    const refreshBtn = document.getElementById('refresh-leads-btn');
    isLoading = true;
    loadError = '';
    if (refreshBtn) setButtonLoadingState(refreshBtn, true);

    try {
        const res = await api.fetchEnquiries({ withMeta: true });
        leadsCache = Array.isArray(res?.enquiries) ? res.enquiries : [];
        if (res?.storage) leadsStorageMode = res.storage;
        lastSyncedAt = new Date();
    } catch (error) {
        console.error('Failed to load admin leads:', error);
        if (error?.code === 'NEON_DATABASE_NOT_CONFIGURED') leadsStorageMode = 'unconfigured';
        loadError = formatLeadsLoadError(error);
    } finally {
        isLoading = false;
        if (refreshBtn) setButtonLoadingState(refreshBtn, false);
        const bannerEl = document.getElementById('admin-leads-storage-banner');
        if (bannerEl) bannerEl.innerHTML = renderLeadsStorageBanner();
        const area = document.getElementById('leads-table-area');
        if (area) area.innerHTML = renderLeadsTable();
    }
};

export const bindLeadsListeners = (container) => {
    container.addEventListener('click', async (e) => {
        if (e.target.closest('#refresh-leads-btn')) {
            await loadLeadsData();
        }
    });

    container.addEventListener('input', (e) => {
        if (e.target.id === 'leads-search-input') {
            searchQuery = e.target.value || '';
            const area = document.getElementById('leads-table-area');
            if (area) area.innerHTML = renderLeadsTable();
        }
    });
};
