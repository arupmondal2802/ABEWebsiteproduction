import { escapeHtml } from '../lib/utils.js';
import { setButtonLoadingState } from '../dom-helpers.js';
import * as api from '../api.js';

let customersCache = [];
let searchQuery = '';
let isLoading = false;
let loadError = '';
let customersStorageMode = 'unknown';
let lastSyncedAt = null;

const formatLastSynced = () => {
    if (!lastSyncedAt) return '';
    return ` · Last synced ${lastSyncedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
};

export const setCustomersStorageMode = (mode) => {
    customersStorageMode = mode || 'unknown';
};

const renderCustomersStorageBanner = () => {
    if (customersStorageMode === 'neon') {
        return `<div class="admin-bulk-storage-badge neon"><i class="fas fa-database"></i> Connected to Neon PostgreSQL — Registered customers synced directly from Neon${formatLastSynced()}.</div>`;
    }
    if (customersStorageMode === 'preview-cache' || customersStorageMode === 'unconfigured') {
        return `<div class="admin-bulk-storage-badge preview"><i class="fas fa-exclamation-triangle"></i> Neon PostgreSQL Not Connected on this server (<code>DATABASE_URL</code> missing here — Cloudflare Worker secrets are separate from AI Studio preview secrets). Add <code>DATABASE_URL</code> in this environment's Secrets to sync live customers, or redeploy your updated app to Cloudflare to view them on <code>abigengine.in</code>.</div>`;
    }
    return '';
};

const formatCustomersLoadError = (error) => {
    if (error?.status === 401) {
        return 'Admin session expired. Please log in again to load customers from Neon.';
    }
    if (error?.status === 404) {
        return 'Customers endpoint (/api/user-data/customers) returned 404 on this server. Redeploy the latest Cloudflare Worker so it matches this frontend.';
    }
    if (error?.status === 503 || error?.code === 'NEON_DATABASE_NOT_CONFIGURED') {
        return error.message || 'Neon PostgreSQL (DATABASE_URL) is not configured on this server.';
    }
    return error?.message
        ? `Could not load customers: ${error.message}`
        : 'Could not load customers right now. Please try refreshing.';
};

const formatCustomerDate = (value) => {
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

const formatCarSummary = (carObj) => {
    if (!carObj) return '';
    const v = carObj.selectedVariant || carObj;
    const label = [v.brand || carObj.brand, v.model || carObj.model].filter(Boolean).join(' ') || carObj.carBrandModel || '';
    const subParts = [v.name || carObj.variant, v.tag, carObj.fuelType || v.fuel_type, carObj.registrationNumber].filter(Boolean);
    return `${label} ${subParts.join(' ')}`.trim();
};

const getFilteredCustomers = () => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customersCache;
    return customersCache.filter((cust) => {
        const fullName = `${cust.firstName || ''} ${cust.lastName || ''}`.trim();
        const activeCarText = cust.selectedVariant ? formatCarSummary(cust.selectedVariant) : '';
        const garageText = Array.isArray(cust.garageCars)
            ? cust.garageCars.map(formatCarSummary).join(' ')
            : '';
        const addressText = Array.isArray(cust.addresses)
            ? cust.addresses.map((a) => `${a.name || ''} ${a.street || ''} ${a.city || ''} ${a.pincode || ''}`).join(' ')
            : '';
        return [fullName, cust.mobile, cust.carNumber, activeCarText, garageText, addressText]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(q));
    });
};

const renderActiveCarCell = (cust) => {
    const v = cust.selectedVariant;
    if (!v || (!v.brand && !v.model)) {
        return '<span class="admin-customer-car-meta">Not selected</span>';
    }
    const title = [v.brand, v.model].filter(Boolean).join(' ');
    const meta = [v.name, v.tag, v.fuel_type].filter(Boolean).join(' · ');
    return `
        <div class="admin-customer-cars-list">
            <div class="admin-customer-car-line">
                <strong>${escapeHtml(title)}</strong>
            </div>
            ${meta ? `<span class="admin-customer-car-meta">${escapeHtml(meta)}</span>` : ''}
        </div>
    `;
};

const renderGarageCarsCell = (cust) => {
    const garage = Array.isArray(cust.garageCars) ? cust.garageCars : [];
    if (garage.length === 0) {
        if (cust.selectedVariant?.brand || cust.selectedVariant?.model) {
            return renderActiveCarCell(cust);
        }
        return '<span class="admin-customer-car-meta">No saved cars</span>';
    }
    return `
        <div class="admin-customer-cars-list">
            ${garage.map((c) => {
                const v = c.selectedVariant || c;
                const title = [c.brand || v.brand, c.model || v.model].filter(Boolean).join(' ') || c.carBrandModel || 'Car';
                const details = [c.variant || v.name, c.fuelType || v.fuel_type, c.registrationNumber].filter(Boolean).join(' · ');
                return `
                    <div class="admin-customer-car-line">
                        <span><strong>${escapeHtml(title)}</strong>${details ? ` <span class="admin-customer-car-meta">(${escapeHtml(details)})</span>` : ''}</span>
                    </div>
                `;
            }).join('')}
        </div>
    `;
};

const renderAddressCell = (cust) => {
    const addresses = Array.isArray(cust.addresses) ? cust.addresses : [];
    if (addresses.length === 0) return '—';
    const primary = addresses[0];
    const line = [primary.street, primary.city, primary.pincode].filter(Boolean).join(', ') || primary.name || 'Saved';
    const extraCount = addresses.length > 1 ? ` (+${addresses.length - 1} more)` : '';
    return `${escapeHtml(line)}${extraCount ? `<span class="admin-customer-car-meta">${escapeHtml(extraCount)}</span>` : ''}`;
};

const renderCustomersTable = () => {
    if (isLoading && customersCache.length === 0) {
        return '<p class="admin-empty">Loading customers...</p>';
    }
    if (loadError) {
        const countEl = document.getElementById('admin-customers-count');
        if (countEl) countEl.textContent = 'Sync error';
        return `<p class="admin-empty" style="color:#ef4444">${escapeHtml(loadError)}</p>`;
    }

    const filtered = getFilteredCustomers();
    const countLabel = searchQuery.trim()
        ? `${filtered.length} of ${customersCache.length} customers`
        : `${customersCache.length} customer${customersCache.length === 1 ? '' : 's'}`;

    const countEl = document.getElementById('admin-customers-count');
    if (countEl) countEl.textContent = countLabel;

    if (customersCache.length === 0) {
        if (customersStorageMode === 'preview-cache' || customersStorageMode === 'unconfigured') {
            return '<p class="admin-empty">No customers in local preview storage. Connect Neon <code>DATABASE_URL</code> to view registered customers.</p>';
        }
        return '<p class="admin-empty">No registered customers yet. Customers who verify via OTP and log in will appear here.</p>';
    }
    if (filtered.length === 0) {
        return '<p class="admin-empty">No customers match your search.</p>';
    }

    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Customer</th>
                        <th>Mobile</th>
                        <th>Active Profile Car</th>
                        <th>Saved Garage</th>
                        <th>Address</th>
                        <th>Orders</th>
                        <th>Last Updated</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.map((cust) => {
                        const fullName = `${cust.firstName || ''} ${cust.lastName || ''}`.trim() || 'Customer';
                        const digits = String(cust.mobile || '').replace(/\D/g, '').slice(-10);
                        const formattedMobile = digits ? `+91 ${digits}` : escapeHtml(cust.mobile || '—');
                        return `
                        <tr>
                            <td><strong>${escapeHtml(fullName)}</strong></td>
                            <td>
                                <div class="admin-lead-mobile-cell">
                                    <span class="admin-lead-mobile-num">${formattedMobile}</span>
                                    ${digits.length === 10 ? `
                                        <span class="admin-lead-actions">
                                            <a href="tel:+91${digits}" class="admin-lead-action-link" title="Call customer" aria-label="Call ${escapeHtml(fullName)}">
                                                <i class="fas fa-phone"></i>
                                            </a>
                                            <a href="https://wa.me/91${digits}" target="_blank" rel="noopener noreferrer" class="admin-lead-action-link whatsapp" title="Message on WhatsApp" aria-label="WhatsApp ${escapeHtml(fullName)}">
                                                <i class="fab fa-whatsapp"></i>
                                            </a>
                                        </span>
                                    ` : ''}
                                </div>
                            </td>
                            <td>${renderActiveCarCell(cust)}</td>
                            <td>${renderGarageCarsCell(cust)}</td>
                            <td>${renderAddressCell(cust)}</td>
                            <td class="admin-customer-count">${Number(cust.orderCount) || 0}</td>
                            <td class="admin-lead-date">${escapeHtml(formatCustomerDate(cust.updatedAt || cust.createdAt))}</td>
                        </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>`;
};

export const renderCustomersSection = () => `
    <div class="admin-card">
        <div class="admin-leads-header">
            <div>
                <h3 style="margin-bottom:4px">Customers List</h3>
                <p style="color:var(--text-secondary);font-size:14px;margin:0">Registered customers, their active profile vehicles, and saved garage cars.</p>
            </div>
            <button type="button" class="admin-btn-sm" id="refresh-customers-btn">
                <i class="fas fa-rotate-right"></i> Refresh
            </button>
        </div>
        <div id="admin-customers-storage-banner">${renderCustomersStorageBanner()}</div>
        <div class="admin-leads-toolbar">
            <div class="admin-leads-search">
                <i class="fas fa-search" aria-hidden="true"></i>
                <input type="search" id="customers-search-input" class="form-group-input" placeholder="Search by name, mobile, car model, variant, reg no, or address..." value="${escapeHtml(searchQuery)}">
            </div>
            <span id="admin-customers-count" class="admin-leads-count">0 customers</span>
        </div>
        <div id="customers-table-area">${renderCustomersTable()}</div>
    </div>`;

export const loadCustomersData = async () => {
    const refreshBtn = document.getElementById('refresh-customers-btn');
    isLoading = true;
    loadError = '';
    if (refreshBtn) setButtonLoadingState(refreshBtn, true);

    try {
        const res = await api.fetchAdminCustomers({ withMeta: true });
        customersCache = Array.isArray(res?.customers) ? res.customers : [];
        if (res?.storage) customersStorageMode = res.storage;
        lastSyncedAt = new Date();
    } catch (error) {
        console.error('Failed to load admin customers:', error);
        if (error?.code === 'NEON_DATABASE_NOT_CONFIGURED') customersStorageMode = 'unconfigured';
        loadError = formatCustomersLoadError(error);
    } finally {
        isLoading = false;
        if (refreshBtn) setButtonLoadingState(refreshBtn, false);
        const bannerEl = document.getElementById('admin-customers-storage-banner');
        if (bannerEl) bannerEl.innerHTML = renderCustomersStorageBanner();
        const area = document.getElementById('customers-table-area');
        if (area) area.innerHTML = renderCustomersTable();
    }
};

export const bindCustomersListeners = (container) => {
    container.addEventListener('click', async (e) => {
        if (e.target.closest('#refresh-customers-btn')) {
            await loadCustomersData();
        }
    });

    container.addEventListener('input', (e) => {
        if (e.target.id === 'customers-search-input') {
            searchQuery = e.target.value || '';
            const area = document.getElementById('customers-table-area');
            if (area) area.innerHTML = renderCustomersTable();
        }
    });
};
