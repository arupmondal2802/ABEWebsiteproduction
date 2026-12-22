import { escapeHtml, showNotification } from '../lib/utils.js';
import { setButtonLoadingState } from '../dom-helpers.js';
import * as api from '../api.js';

export const ORDER_STATUSES = [
    'Placed',
    'Paid',
    'Confirmed',
    'Assigned',
    'In Progress',
    'Delivered',
    'Completed',
    'Cancelled',
];

let rawOrdersCache = [];
let hubsLookup = new Map();
let searchQuery = '';
let statusFilter = 'all';
let typeFilter = 'all';
let expandedOrderIds = new Set();
let selectedOrderIds = new Set();
let updatingOrderIds = new Set();
let pendingCancelOrderId = null;
let bulkStatusValue = 'Confirmed';
let isBulkUpdating = false;
let isLoading = false;
let loadError = '';
let ordersStorageMode = 'unknown';
let lastSyncedAt = null;

const normalizeOrderStatus = (raw) => {
    const val = String(raw || '').trim();
    if (!val) return 'Placed';
    const matched = ORDER_STATUSES.find((s) => s.toLowerCase() === val.toLowerCase());
    return matched || val;
};

const isKnownOrderStatus = (raw) => {
    const val = String(raw || '').trim().toLowerCase();
    return ORDER_STATUSES.some((s) => s.toLowerCase() === val);
};

const formatLastSynced = () => {
    if (!lastSyncedAt) return '';
    return ` · Last synced ${lastSyncedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
};

export const setOrdersStorageMode = (mode) => {
    ordersStorageMode = mode || 'unknown';
};

const renderOrdersStorageBanner = () => {
    if (ordersStorageMode === 'neon') {
        return `<div class="admin-bulk-storage-badge neon"><i class="fas fa-database"></i> Connected to Neon PostgreSQL — Live orders synced directly from Neon${formatLastSynced()}.</div>`;
    }
    if (ordersStorageMode === 'preview-cache' || ordersStorageMode === 'unconfigured') {
        return `<div class="admin-bulk-storage-badge preview"><i class="fas fa-exclamation-triangle"></i> Neon PostgreSQL Not Connected on this server (<code>DATABASE_URL</code> missing here — Cloudflare Worker secrets are separate from AI Studio preview secrets). Add <code>DATABASE_URL</code> in this environment's Secrets to sync live orders, or redeploy your updated app to Cloudflare to view them on <code>abigengine.in</code>.</div>`;
    }
    return '';
};

const formatOrdersLoadError = (error) => {
    if (error?.status === 401) {
        return 'Admin session expired. Please log in again to load booked orders from Neon.';
    }
    if (error?.status === 404) {
        return 'Orders endpoint (/api/user-data/orders) returned 404 on this server. Redeploy the latest Cloudflare Worker so it matches this frontend.';
    }
    if (error?.status === 503 || error?.code === 'NEON_DATABASE_NOT_CONFIGURED') {
        return error.message || 'Neon PostgreSQL (DATABASE_URL) is not configured on this server.';
    }
    return error?.message
        ? `Could not load booked orders: ${error.message}`
        : 'Could not load booked orders right now. Please try refreshing.';
};

const formatCurrency = (amount) => {
    const num = Number(amount) || 0;
    return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const formatOrderDateTime = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const formatBookingDate = (value) => {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

const parseAddonsList = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw !== 'string' || !raw.trim()) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const statusToClass = (status) => {
    const slug = String(status || 'Placed').toLowerCase().replace(/[^a-z0-9]+/g, '');
    return `status-${slug || 'placed'}`;
};

const safeThumbSrc = (src) => {
    const val = String(src || '').trim();
    if (!val) return '';
    if (val.startsWith('https://') || val.startsWith('http://') || val.startsWith('/') || val.startsWith('data:image/')) {
        return val;
    }
    return '';
};

const resolveHubName = (hubId) => {
    if (!hubId) return '';
    return hubsLookup.get(String(hubId)) || String(hubId);
};

const groupOrdersByOrderId = (rows) => {
    const map = new Map();
    for (const row of (rows || [])) {
        if (!row) continue;
        const hasRealOrderId = Boolean(row.orderId && String(row.orderId).trim());
        const orderId = hasRealOrderId ? String(row.orderId).trim() : `row-${row.id || Date.now()}`;
        const existing = map.get(orderId);
        const addons = parseAddonsList(row.itemAddons);
        const lineItem = {
            itemName: row.itemName || 'Service / Product',
            itemThumbnailSrc: row.itemThumbnailSrc || '',
            itemQuantity: Math.max(1, Number(row.itemQuantity) || 1),
            itemPrice: Number(row.itemPrice) || 0,
            bookingDate: row.bookingDate || '',
            bookingTime: row.bookingTime || '',
            hubId: row.hubId || '',
            addons,
        };

        if (!existing) {
            map.set(orderId, {
                orderId,
                hasRealOrderId,
                userId: String(row.userId || '').replace(/\D/g, '').slice(-10),
                userName: row.userName || 'Customer',
                orderDate: row.orderDate || '',
                totalAmount: Number(row.totalAmount) || 0,
                paymentMethod: row.paymentMethod || '—',
                razorpayPaymentId: row.razorpayPaymentId || '',
                status: normalizeOrderStatus(row.status),
                shippingAddress: row.shippingAddress || '',
                car_brand: row.car_brand || '',
                car_model: row.car_model || '',
                car_version: row.car_version || '',
                car_tag: row.car_tag || '',
                car_reg_no: row.car_reg_no || '',
                car_colour: row.car_colour || '',
                items: [lineItem],
            });
        } else {
            existing.items.push(lineItem);
            if (!existing.totalAmount && row.totalAmount) {
                existing.totalAmount = Number(row.totalAmount) || 0;
            }
            if (!existing.razorpayPaymentId && row.razorpayPaymentId) {
                existing.razorpayPaymentId = row.razorpayPaymentId;
            }
        }
    }

    return Array.from(map.values())
        .map((order) => {
            const scheduledItem = order.items.find((it) => it.bookingDate || it.bookingTime);
            const vehicleTitle = [order.car_brand, order.car_model].filter(Boolean).join(' ').trim();
            return {
                ...order,
                hasScheduledSlot: Boolean(scheduledItem),
                bookingDate: scheduledItem?.bookingDate || '',
                bookingTime: scheduledItem?.bookingTime || '',
                hubId: scheduledItem?.hubId || order.items.find((it) => it.hubId)?.hubId || '',
                vehicleTitle,
            };
        })
        .sort((a, b) => new Date(b.orderDate || 0).getTime() - new Date(a.orderDate || 0).getTime());
};

const getFilteredOrders = (groupedOrders) => {
    const q = searchQuery.trim().toLowerCase();
    return groupedOrders.filter((order) => {
        if (statusFilter !== 'all' && String(order.status).toLowerCase() !== statusFilter.toLowerCase()) {
            return false;
        }
        if (typeFilter === 'scheduled' && !order.hasScheduledSlot) return false;
        if (typeFilter === 'instant' && order.hasScheduledSlot) return false;

        if (!q) return true;
        const searchable = [
            order.orderId,
            order.userName,
            order.userId,
            order.shippingAddress,
            order.paymentMethod,
            order.razorpayPaymentId,
            order.status,
            order.vehicleTitle,
            order.car_version,
            order.car_reg_no,
            resolveHubName(order.hubId),
            ...order.items.map((it) => it.itemName),
        ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        return searchable.includes(q);
    });
};

const renderKpiStrip = (groupedOrders) => {
    const totalCount = groupedOrders.length;
    const completedCount = groupedOrders.filter((o) => ['Completed', 'Delivered'].includes(o.status)).length;
    const activeCount = groupedOrders.filter((o) => !['Completed', 'Delivered', 'Cancelled'].includes(o.status)).length;
    const revenue = groupedOrders
        .filter((o) => String(o.status).toLowerCase() !== 'cancelled')
        .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

    return `
        <div class="admin-orders-kpis">
            <div class="admin-orders-kpi">
                <span class="admin-orders-kpi-label">Total Orders</span>
                <strong class="admin-orders-kpi-value">${totalCount}</strong>
            </div>
            <div class="admin-orders-kpi">
                <span class="admin-orders-kpi-label">Active / Pending</span>
                <strong class="admin-orders-kpi-value">${activeCount}</strong>
            </div>
            <div class="admin-orders-kpi">
                <span class="admin-orders-kpi-label">Completed</span>
                <strong class="admin-orders-kpi-value">${completedCount}</strong>
            </div>
            <div class="admin-orders-kpi">
                <span class="admin-orders-kpi-label">Revenue (Excl. Cancelled)</span>
                <strong class="admin-orders-kpi-value">${escapeHtml(formatCurrency(revenue))}</strong>
            </div>
        </div>
    `;
};

const renderOrderDetailRow = (order) => {
    const vehicleDetails = [
        order.vehicleTitle,
        order.car_version,
        order.car_tag,
        order.car_colour ? `Colour: ${order.car_colour}` : '',
        order.car_reg_no ? `Reg: ${order.car_reg_no}` : '',
    ].filter(Boolean);

    const isUpdating = updatingOrderIds.has(order.orderId);
    const isPendingCancel = pendingCancelOrderId === order.orderId;

    return `
        <tr class="admin-order-detail-row">
            <td colspan="8">
                <div class="admin-order-detail-grid">
                    <div class="admin-order-detail-panel">
                        <h4>Booked Items (${order.items.length})</h4>
                        <div class="admin-order-detail-items">
                            ${order.items.map((item) => {
                                const thumb = safeThumbSrc(item.itemThumbnailSrc);
                                const slotParts = [
                                    item.bookingDate ? formatBookingDate(item.bookingDate) : '',
                                    item.bookingTime,
                                    item.hubId ? resolveHubName(item.hubId) : '',
                                ].filter(Boolean);
                                return `
                                    <div class="admin-order-detail-item">
                                        ${thumb ? `<img src="${escapeHtml(thumb)}" alt="" class="admin-order-detail-thumb" loading="lazy">` : ''}
                                        <div class="admin-order-detail-item-body">
                                            <div class="admin-order-detail-item-title">
                                                <strong>${escapeHtml(item.itemName)}</strong>
                                                <span>&times; ${item.itemQuantity}</span>
                                                <span class="admin-order-detail-price">${escapeHtml(formatCurrency(item.itemPrice))}</span>
                                            </div>
                                            ${slotParts.length > 0 ? `<div class="admin-order-detail-sub"><i class="fas fa-calendar-alt"></i> ${escapeHtml(slotParts.join(' · '))}</div>` : ''}
                                            ${item.addons.length > 0 ? `
                                                <div class="admin-order-detail-addons">
                                                    Add-ons: ${item.addons.map((a) => `${escapeHtml(a.name || 'Add-on')}${a.price ? ` (${escapeHtml(formatCurrency(a.price))})` : ''}`).join(', ')}
                                                </div>
                                            ` : ''}
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    <div class="admin-order-detail-panel">
                        <h4>Booking &amp; Customer Info</h4>
                        <dl class="admin-order-meta-list">
                            <div>
                                <dt>Order ID</dt>
                                <dd>#${escapeHtml(order.orderId)}</dd>
                            </div>
                            <div>
                                <dt>Payment</dt>
                                <dd>${escapeHtml(order.paymentMethod)}${order.razorpayPaymentId ? ` · ID: ${escapeHtml(order.razorpayPaymentId)}` : ''}</dd>
                            </div>
                            <div>
                                <dt>Vehicle</dt>
                                <dd>${vehicleDetails.length > 0 ? escapeHtml(vehicleDetails.join(' · ')) : 'Not specified'}</dd>
                            </div>
                            <div>
                                <dt>Address</dt>
                                <dd>${escapeHtml(order.shippingAddress || 'Not provided')}</dd>
                            </div>
                        </dl>
                        ${order.hasRealOrderId ? `
                            <div class="admin-order-detail-status-box">
                                <span class="admin-order-detail-status-label">Update Order Status Manually</span>
                                <div class="admin-order-status-actions">
                                    ${ORDER_STATUSES.map((st) => {
                                        const isActive = order.status === st;
                                        const isCancel = st === 'Cancelled';
                                        return `<button type="button" class="admin-order-status-btn ${isActive ? 'active' : ''} ${isCancel ? 'danger' : ''}" data-order-id="${escapeHtml(order.orderId)}" data-status="${escapeHtml(st)}" ${isActive || isUpdating ? 'disabled' : ''}>${escapeHtml(st)}</button>`;
                                    }).join('')}
                                </div>
                                ${isPendingCancel ? `
                                    <div class="admin-order-cancel-confirm">
                                        <span>Cancel order #${escapeHtml(order.orderId)}?</span>
                                        <button type="button" class="admin-btn-sm danger confirm-cancel-order-btn" data-order-id="${escapeHtml(order.orderId)}">Confirm Cancel</button>
                                        <button type="button" class="admin-btn-sm dismiss-cancel-order-btn" data-order-id="${escapeHtml(order.orderId)}">Keep</button>
                                    </div>
                                ` : ''}
                            </div>
                        ` : '<p class="admin-order-sub" style="margin-top:10px">Status cannot be edited because this record has no Order ID.</p>'}
                    </div>
                </div>
            </td>
        </tr>
    `;
};

const renderOrdersContent = () => {
    const groupedOrders = groupOrdersByOrderId(rawOrdersCache);
    const kpiArea = document.getElementById('admin-orders-kpi-area');
    if (kpiArea) kpiArea.innerHTML = renderKpiStrip(groupedOrders);

    const countEl = document.getElementById('admin-orders-count');

    if (isLoading && rawOrdersCache.length === 0) {
        if (countEl) countEl.textContent = 'Loading...';
        return '<p class="admin-empty">Loading booked orders...</p>';
    }
    if (loadError) {
        if (countEl) countEl.textContent = 'Sync error';
        return `<p class="admin-empty" style="color:#ef4444">${escapeHtml(loadError)}</p>`;
    }

    const filtered = getFilteredOrders(groupedOrders);
    if (countEl) {
        countEl.textContent = filtered.length === groupedOrders.length
            ? `${groupedOrders.length} order${groupedOrders.length === 1 ? '' : 's'}`
            : `${filtered.length} of ${groupedOrders.length} orders`;
    }

    if (groupedOrders.length === 0) {
        if (ordersStorageMode === 'preview-cache' || ordersStorageMode === 'unconfigured') {
            return '<p class="admin-empty">No orders in local preview storage. Connect Neon <code>DATABASE_URL</code> to view live booked orders from customers.</p>';
        }
        return '<p class="admin-empty">No website orders booked yet. Completed and Cash-on-Delivery bookings from checkout will appear here.</p>';
    }
    if (filtered.length === 0) {
        return '<p class="admin-empty">No orders match the active filters.</p>';
    }

    const selectableFiltered = filtered.filter((o) => o.hasRealOrderId);
    const allFilteredSelected =
        selectableFiltered.length > 0 && selectableFiltered.every((o) => selectedOrderIds.has(o.orderId));
    const selectedCount = selectedOrderIds.size;

    const bulkBarHtml = selectedCount > 0 ? `
        <div class="admin-orders-bulk-bar">
            <span class="admin-orders-bulk-count"><strong>${selectedCount}</strong> order${selectedCount === 1 ? '' : 's'} selected</span>
            <div class="admin-orders-bulk-controls">
                <label for="bulk-order-status-select">Change status to:</label>
                <select id="bulk-order-status-select" class="admin-order-status-select" ${isBulkUpdating ? 'disabled' : ''}>
                    ${ORDER_STATUSES.map((st) => `<option value="${escapeHtml(st)}" ${bulkStatusValue === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}
                </select>
                <button type="button" class="admin-btn-sm primary" id="apply-bulk-order-status-btn" ${isBulkUpdating ? 'disabled' : ''}>
                    ${isBulkUpdating ? 'Updating...' : 'Apply Status'}
                </button>
                <button type="button" class="admin-btn-sm" id="clear-order-selection-btn" ${isBulkUpdating ? 'disabled' : ''}>Clear</button>
            </div>
        </div>
    ` : '';

    return `
        ${bulkBarHtml}
        <div class="admin-table-wrap">
            <table class="admin-table admin-orders-table">
                <thead>
                    <tr>
                        <th class="admin-order-check-col">
                            <input type="checkbox" id="orders-select-all" class="admin-order-checkbox" aria-label="Select all visible orders" ${allFilteredSelected ? 'checked' : ''} ${selectableFiltered.length === 0 ? 'disabled' : ''}>
                        </th>
                        <th>Order</th>
                        <th>Customer</th>
                        <th>Items &amp; Slot</th>
                        <th>Vehicle &amp; Address</th>
                        <th>Total</th>
                        <th>Status</th>
                        <th>Manage</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.map((order) => {
                        const isExpanded = expandedOrderIds.has(order.orderId);
                        const isSelected = selectedOrderIds.has(order.orderId);
                        const isUpdating = updatingOrderIds.has(order.orderId);
                        const isPendingCancel = pendingCancelOrderId === order.orderId;
                        const mobileDigits = order.userId;
                        const statusClass = statusToClass(order.status);
                        const hasLegacyStatus = !isKnownOrderStatus(order.status);
                        const itemSummaryHtml = order.items.map((item) => {
                            const addonText = item.addons.length > 0 ? ` <span class="admin-order-addon-note">+${item.addons.length} add-on</span>` : '';
                            return `<div class="admin-order-item-line">${escapeHtml(item.itemName)} <span>&times; ${item.itemQuantity}</span>${addonText}</div>`;
                        }).join('');

                        const slotText = order.hasScheduledSlot
                            ? [formatBookingDate(order.bookingDate), order.bookingTime, order.hubId ? resolveHubName(order.hubId) : ''].filter(Boolean).join(' · ')
                            : 'Direct Delivery / No slot';

                        return `
                        <tr class="${String(order.status).toLowerCase() === 'cancelled' ? 'row-inactive' : ''} ${isSelected ? 'row-selected' : ''}">
                            <td class="admin-order-check-col">
                                <input type="checkbox" class="admin-order-checkbox order-row-checkbox" data-order-id="${escapeHtml(order.orderId)}" aria-label="Select order ${escapeHtml(order.orderId)}" ${isSelected ? 'checked' : ''} ${!order.hasRealOrderId || isBulkUpdating ? 'disabled' : ''}>
                            </td>
                            <td>
                                <div class="admin-order-id">#${escapeHtml(order.orderId)}</div>
                                <div class="admin-lead-date">${escapeHtml(formatOrderDateTime(order.orderDate))}</div>
                                <div class="admin-order-sub">${escapeHtml(order.paymentMethod)}</div>
                            </td>
                            <td>
                                <div><strong>${escapeHtml(order.userName || 'Customer')}</strong></div>
                                <div class="admin-lead-mobile-cell">
                                    <span class="admin-lead-mobile-num">${mobileDigits ? `+91 ${escapeHtml(mobileDigits)}` : '—'}</span>
                                    ${mobileDigits.length === 10 ? `
                                        <span class="admin-lead-actions">
                                            <a href="tel:+91${escapeHtml(mobileDigits)}" class="admin-lead-action-link" title="Call customer" aria-label="Call ${escapeHtml(order.userName || mobileDigits)}">
                                                <i class="fas fa-phone"></i>
                                            </a>
                                            <a href="https://wa.me/91${escapeHtml(mobileDigits)}" target="_blank" rel="noopener noreferrer" class="admin-lead-action-link whatsapp" title="Message on WhatsApp" aria-label="WhatsApp ${escapeHtml(order.userName || mobileDigits)}">
                                                <i class="fab fa-whatsapp"></i>
                                            </a>
                                        </span>
                                    ` : ''}
                                </div>
                            </td>
                            <td>
                                ${itemSummaryHtml}
                                <div class="admin-order-slot-meta">
                                    <i class="fas ${order.hasScheduledSlot ? 'fa-clock' : 'fa-box'}"></i>
                                    ${escapeHtml(slotText)}
                                </div>
                            </td>
                            <td>
                                <div class="admin-order-vehicle">
                                    ${order.vehicleTitle ? `<strong>${escapeHtml(order.vehicleTitle)}</strong>` : '<span class="admin-order-sub">No vehicle</span>'}
                                    ${order.car_reg_no ? `<span class="admin-order-reg">(${escapeHtml(order.car_reg_no)})</span>` : ''}
                                </div>
                                <div class="admin-order-address" title="${escapeHtml(order.shippingAddress)}">${escapeHtml(order.shippingAddress || '—')}</div>
                            </td>
                            <td class="admin-order-amount">${escapeHtml(formatCurrency(order.totalAmount))}</td>
                            <td>
                                <span class="admin-order-status ${statusClass}">${escapeHtml(order.status)}</span>
                                ${isUpdating ? '<div class="admin-order-saving-note">Saving...</div>' : ''}
                            </td>
                            <td>
                                <div class="admin-order-manage-cell">
                                    <select class="admin-order-status-select ${isUpdating ? 'is-saving' : ''}" data-order-id="${escapeHtml(order.orderId)}" aria-label="Update status for order ${escapeHtml(order.orderId)}" ${!order.hasRealOrderId || isUpdating || isBulkUpdating ? 'disabled' : ''}>
                                        ${hasLegacyStatus ? `<option value="${escapeHtml(order.status)}" selected disabled>${escapeHtml(order.status)} (legacy)</option>` : ''}
                                        ${ORDER_STATUSES.map((st) => `<option value="${escapeHtml(st)}" ${order.status === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}
                                    </select>
                                    ${isPendingCancel ? `
                                        <div class="admin-order-cancel-confirm compact">
                                            <button type="button" class="admin-btn-sm danger confirm-cancel-order-btn" data-order-id="${escapeHtml(order.orderId)}">Cancel Order</button>
                                            <button type="button" class="admin-btn-sm dismiss-cancel-order-btn" data-order-id="${escapeHtml(order.orderId)}">Keep</button>
                                        </div>
                                    ` : ''}
                                    <button type="button" class="admin-btn-sm toggle-order-details-btn" data-order-id="${escapeHtml(order.orderId)}">
                                        ${isExpanded ? 'Hide' : 'Details'}
                                    </button>
                                </div>
                            </td>
                        </tr>
                        ${isExpanded ? renderOrderDetailRow(order) : ''}`;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
};

const refreshOrdersUI = () => {
    const area = document.getElementById('orders-table-area');
    if (area) area.innerHTML = renderOrdersContent();
};

export const renderOrdersSection = () => `
    <div class="admin-card">
        <div class="admin-leads-header">
            <div>
                <h3 style="margin-bottom:4px">Booked Orders &amp; Service Bookings</h3>
                <p style="color:var(--text-secondary);font-size:14px;margin:0">Track website checkouts, scheduled doorstep slots, vehicles, and update booking fulfillment status.</p>
            </div>
            <button type="button" class="admin-btn-sm" id="refresh-orders-btn">
                <i class="fas fa-rotate-right"></i> Refresh
            </button>
        </div>

        <div id="admin-orders-storage-banner">${renderOrdersStorageBanner()}</div>

        <div id="admin-orders-kpi-area">${renderKpiStrip(groupOrdersByOrderId(rawOrdersCache))}</div>

        <div class="admin-orders-toolbar">
            <div class="admin-leads-search">
                <i class="fas fa-search" aria-hidden="true"></i>
                <input type="search" id="orders-search-input" class="form-group-input" placeholder="Search order ID, customer, phone, service, car, or address..." value="${escapeHtml(searchQuery)}">
            </div>
            <div class="admin-orders-filters">
                <select id="orders-status-filter" class="form-group-input admin-orders-filter-select" aria-label="Filter by order status">
                    <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
                    ${ORDER_STATUSES.map((st) => `<option value="${escapeHtml(st)}" ${statusFilter === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}
                </select>
                <select id="orders-type-filter" class="form-group-input admin-orders-filter-select" aria-label="Filter by booking type">
                    <option value="all" ${typeFilter === 'all' ? 'selected' : ''}>All Types</option>
                    <option value="scheduled" ${typeFilter === 'scheduled' ? 'selected' : ''}>Scheduled Slots</option>
                    <option value="instant" ${typeFilter === 'instant' ? 'selected' : ''}>Products / Instant</option>
                </select>
                <span id="admin-orders-count" class="admin-leads-count">0 orders</span>
            </div>
        </div>

        <div id="orders-table-area">${renderOrdersContent()}</div>
    </div>
`;

export const loadOrdersData = async (hubs = []) => {
    if (Array.isArray(hubs) && hubs.length > 0) {
        hubsLookup = new Map(hubs.map((h) => [String(h.hubId), h.name || h.hubId]));
    }
    const refreshBtn = document.getElementById('refresh-orders-btn');
    isLoading = true;
    loadError = '';
    if (refreshBtn) setButtonLoadingState(refreshBtn, true);

    try {
        const [ordersRes, fetchedHubs] = await Promise.all([
            api.fetchAdminOrders({ withMeta: true }),
            hubsLookup.size > 0 ? Promise.resolve(null) : api.fetchHubs().catch(() => []),
        ]);
        rawOrdersCache = Array.isArray(ordersRes?.orders) ? ordersRes.orders : [];
        if (ordersRes?.storage) ordersStorageMode = ordersRes.storage;
        lastSyncedAt = new Date();
        if (Array.isArray(fetchedHubs) && fetchedHubs.length > 0) {
            hubsLookup = new Map(fetchedHubs.map((h) => [String(h.hubId), h.name || h.hubId]));
        }
    } catch (error) {
        console.error('Failed to load admin orders:', error);
        if (error?.code === 'NEON_DATABASE_NOT_CONFIGURED') ordersStorageMode = 'unconfigured';
        loadError = formatOrdersLoadError(error);
    } finally {
        isLoading = false;
        if (refreshBtn) setButtonLoadingState(refreshBtn, false);
        const bannerEl = document.getElementById('admin-orders-storage-banner');
        if (bannerEl) bannerEl.innerHTML = renderOrdersStorageBanner();
        refreshOrdersUI();
    }
};

const updateBannerUI = () => {
    const bannerEl = document.getElementById('admin-orders-storage-banner');
    if (bannerEl) bannerEl.innerHTML = renderOrdersStorageBanner();
};

const applyOrderStatusChange = async (orderId, rawNextStatus) => {
    const nextStatus = normalizeOrderStatus(rawNextStatus);
    if (!orderId || !isKnownOrderStatus(nextStatus)) return;
    const currentRow = rawOrdersCache.find((o) => String(o.orderId || '').trim() === orderId);
    if (!currentRow) return;
    const prevStatus = normalizeOrderStatus(currentRow.status);
    if (prevStatus === nextStatus) return;

    pendingCancelOrderId = null;
    updatingOrderIds.add(orderId);
    refreshOrdersUI();

    const result = await api.updateOrderStatus(orderId, nextStatus, {
        returnDetails: true,
        silent: true,
        suppressErrorToast: true,
    });

    updatingOrderIds.delete(orderId);

    if (result.success) {
        const confirmedStatus = normalizeOrderStatus(result.orderStatus || nextStatus);
        rawOrdersCache = rawOrdersCache.map((row) =>
            String(row.orderId || '').trim() === orderId ? { ...row, status: confirmedStatus } : row
        );
        if (result.storage) ordersStorageMode = result.storage;
        lastSyncedAt = new Date();
        updateBannerUI();
        showNotification(`Order #${orderId} updated to ${confirmedStatus}.`, 'success');
    } else {
        showNotification(result.message || `Could not update status for order #${orderId}.`, 'error');
    }

    refreshOrdersUI();
};

const applyBulkOrderStatusUpdate = async () => {
    const targets = Array.from(selectedOrderIds);
    const nextStatus = normalizeOrderStatus(bulkStatusValue);
    if (targets.length === 0 || !isKnownOrderStatus(nextStatus) || isBulkUpdating) return;

    isBulkUpdating = true;
    pendingCancelOrderId = null;
    targets.forEach((id) => updatingOrderIds.add(id));
    refreshOrdersUI();

    let updatedCount = 0;
    let failedCount = 0;
    let lastErrorMessage = '';

    for (const orderId of targets) {
        const res = await api.updateOrderStatus(orderId, nextStatus, {
            returnDetails: true,
            silent: true,
            suppressErrorToast: true,
        });
        updatingOrderIds.delete(orderId);
        if (res.success) {
            const confirmedStatus = normalizeOrderStatus(res.orderStatus || nextStatus);
            rawOrdersCache = rawOrdersCache.map((row) =>
                String(row.orderId || '').trim() === orderId ? { ...row, status: confirmedStatus } : row
            );
            selectedOrderIds.delete(orderId);
            if (res.storage) ordersStorageMode = res.storage;
            updatedCount += 1;
        } else {
            failedCount += 1;
            if (res.message) lastErrorMessage = res.message;
        }
    }

    isBulkUpdating = false;
    if (updatedCount > 0) {
        lastSyncedAt = new Date();
        updateBannerUI();
    }

    if (failedCount === 0) {
        showNotification(`Updated ${updatedCount} order${updatedCount === 1 ? '' : 's'} to ${nextStatus}.`, 'success');
    } else if (updatedCount > 0) {
        showNotification(`Updated ${updatedCount} order(s), but ${failedCount} failed: ${lastErrorMessage || 'Try again.'}`, 'error');
    } else {
        showNotification(lastErrorMessage || 'Failed to update selected orders.', 'error');
    }

    refreshOrdersUI();
};

export const bindOrdersListeners = (container) => {
    container.addEventListener('click', async (e) => {
        if (e.target.closest('#refresh-orders-btn')) {
            pendingCancelOrderId = null;
            await loadOrdersData();
            return;
        }
        const detailsBtn = e.target.closest('.toggle-order-details-btn');
        if (detailsBtn) {
            const orderId = detailsBtn.dataset.orderId;
            if (!orderId) return;
            if (expandedOrderIds.has(orderId)) expandedOrderIds.delete(orderId);
            else expandedOrderIds.add(orderId);
            refreshOrdersUI();
            return;
        }
        const statusBtn = e.target.closest('.admin-order-status-btn');
        if (statusBtn) {
            const orderId = statusBtn.dataset.orderId;
            const nextStatus = statusBtn.dataset.status;
            if (!orderId || !nextStatus) return;
            if (nextStatus === 'Cancelled') {
                pendingCancelOrderId = orderId;
                refreshOrdersUI();
                return;
            }
            await applyOrderStatusChange(orderId, nextStatus);
            return;
        }
        const confirmCancelBtn = e.target.closest('.confirm-cancel-order-btn');
        if (confirmCancelBtn) {
            const orderId = confirmCancelBtn.dataset.orderId;
            await applyOrderStatusChange(orderId, 'Cancelled');
            return;
        }
        if (e.target.closest('.dismiss-cancel-order-btn')) {
            pendingCancelOrderId = null;
            refreshOrdersUI();
            return;
        }
        if (e.target.closest('#clear-order-selection-btn')) {
            selectedOrderIds.clear();
            refreshOrdersUI();
            return;
        }
        if (e.target.closest('#apply-bulk-order-status-btn')) {
            await applyBulkOrderStatusUpdate();
        }
    });

    container.addEventListener('input', (e) => {
        if (e.target.id === 'orders-search-input') {
            searchQuery = e.target.value || '';
            refreshOrdersUI();
        }
    });

    container.addEventListener('change', async (e) => {
        if (e.target.id === 'orders-status-filter') {
            statusFilter = e.target.value || 'all';
            refreshOrdersUI();
            return;
        }
        if (e.target.id === 'orders-type-filter') {
            typeFilter = e.target.value || 'all';
            refreshOrdersUI();
            return;
        }
        if (e.target.id === 'bulk-order-status-select') {
            bulkStatusValue = e.target.value || 'Confirmed';
            return;
        }
        if (e.target.id === 'orders-select-all') {
            const checked = e.target.checked;
            const visibleSelectable = getFilteredOrders(groupOrdersByOrderId(rawOrdersCache)).filter((o) => o.hasRealOrderId);
            if (checked) {
                visibleSelectable.forEach((o) => selectedOrderIds.add(o.orderId));
            } else {
                visibleSelectable.forEach((o) => selectedOrderIds.delete(o.orderId));
            }
            refreshOrdersUI();
            return;
        }
        if (e.target.classList.contains('order-row-checkbox')) {
            const orderId = e.target.dataset.orderId;
            if (!orderId) return;
            if (e.target.checked) selectedOrderIds.add(orderId);
            else selectedOrderIds.delete(orderId);
            refreshOrdersUI();
            return;
        }
        if (e.target.classList.contains('admin-order-status-select') && e.target.id !== 'bulk-order-status-select') {
            const selectEl = e.target;
            const orderId = selectEl.dataset.orderId;
            const nextStatus = selectEl.value;
            if (!orderId || !nextStatus) return;

            const currentRow = rawOrdersCache.find((o) => String(o.orderId || '').trim() === orderId);
            const prevStatus = normalizeOrderStatus(currentRow?.status);
            if (prevStatus === nextStatus) return;

            if (nextStatus === 'Cancelled') {
                pendingCancelOrderId = orderId;
                refreshOrdersUI();
                return;
            }

            await applyOrderStatusChange(orderId, nextStatus);
        }
    });
};
