import * as state from '../state.js';
import { openOrderDetailModal } from '../components/modals/orderDetailModal.js';
import { openReviewModal } from '../components/modals/reviewModal.js';
import { navigate } from '../router.js';
import { slugify } from '../dom-helpers.js';
import { updatePageMetadata, normalizeMobile } from '../lib/utils.js';

// This function creates a single row for an item within an order card.
const createOrderItemRow = (item, orderStatus) => {
    const isFinished = ['delivered', 'completed'].includes(orderStatus?.toLowerCase());
    const service = state.services.find(s => s.title === item.itemName);
    
    const hasBeenReviewed = service && state.reviews.some(r => 
        r.serviceId === service.id && 
        normalizeMobile(r.userId) === normalizeMobile(state.userDetails?.mobile)
    );

    let reviewButtonHtml = '';
    if (isFinished && service) {
        reviewButtonHtml = `<button class="btn review-order-item-btn" data-service-id="${service.id}" ${hasBeenReviewed ? 'disabled' : ''}>${hasBeenReviewed ? 'Reviewed' : 'Write a Review'}</button>`;
    }
    
    let addons = [];
    try {
        if (item.itemAddons && typeof item.itemAddons === 'string' && item.itemAddons.trim() !== '[]' && item.itemAddons.trim() !== '') {
            const parsed = JSON.parse(item.itemAddons);
            if (Array.isArray(parsed)) {
                addons = parsed;
            }
        }
    } catch (e) {
        console.error('Failed to parse addons for order item:', item, e);
    }

    const addonsHtml = addons.length > 0 ? `
        <div class="cart-item-addons" style="padding-left: 0; font-size: 13px; margin-top: 5px;">
            ${addons.map(a => `<span>+ ${a.name} (₹${a.price})</span>`).join('<br>')}
        </div>
    ` : '';

    const bookingInfoHtml = item.bookingDate ? `
        <div class="order-item-booking-info">
            <i class="fas fa-calendar-check"></i>
            <span>${new Date(item.bookingDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${item.bookingTime}</span>
        </div>
    ` : '';

    return `
        <div class="order-item-row">
            <div class="order-item-thumbnail">
                ${item.itemThumbnailSrc && item.itemThumbnailSrc.includes('.mp4') 
                    ? `<video src="${item.itemThumbnailSrc}" muted playsinline loop class="hover-play-video"></video>` 
                    : `<img src="${item.itemThumbnailSrc || 'https://via.placeholder.com/80'}" alt="${item.itemName}" loading="lazy">`
                }
            </div>
            <div class="order-item-info-actions">
                <div class="order-item-info">
                    <button class="order-item-product-link" data-service-slug="${service?.slug}" data-segment-slug="${service ? slugify(service.segment) : ''}">${item.itemName}</button>
                    <p>Quantity: ${item.itemQuantity}</p>
                    ${addonsHtml}
                    ${bookingInfoHtml}
                </div>
                ${reviewButtonHtml}
            </div>
        </div>
    `;
};

// This function creates the entire card for a single grouped order.
const createOrderCard = (groupedOrder) => {
    const card = document.createElement('div');
    card.className = 'order-card';

    const orderDate = new Date(groupedOrder.orderDate);
    const formattedDate = orderDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const statusClass = groupedOrder.status ? groupedOrder.status.toLowerCase().replace(/\s+/g, '') : 'placed';

    const itemsHtml = groupedOrder.items.map(item => createOrderItemRow(item, groupedOrder.status)).join('');

    const statusMap = { 'placed': 'confirmed', 'completed': 'delivered' };
    let currentStatus = (groupedOrder.status || 'placed').toLowerCase();
    currentStatus = statusMap[currentStatus] || currentStatus;
    
    const statuses = ['confirmed', 'assigned', 'in progress', 'delivered'];
    const currentStatusIndex = statuses.indexOf(currentStatus);

    let progressPercentage = 0;
    if (currentStatusIndex >= 0) {
        progressPercentage = (currentStatusIndex / (statuses.length - 1)) * 100;
    }

    card.innerHTML = `
        <div class="order-card-header">
            <div class="order-card-header-info">
                <i class="fas fa-calendar-alt"></i>
                <span>${formattedDate}</span>
            </div>
            <div class="order-card-header-info">
                <i class="fas fa-receipt"></i>
                <span>#${groupedOrder.orderId}</span>
            </div>
            <div class="order-card-header-info">
                <i class="fas fa-rupee-sign"></i>
                <span>${groupedOrder.totalAmount}</span>
            </div>
            <div class="order-status ${statusClass}">${groupedOrder.status}</div>
        </div>
        <div class="order-card-body">
            <div class="order-card-items-list">
                ${itemsHtml}
            </div>
        </div>
        <div class="order-tracking-section">
            <h5>Order Status</h5>
            <div class="order-timeline">
                <div class="timeline-connector">
                    <div class="timeline-connector-progress" style="width: ${progressPercentage}%"></div>
                </div>
                ${statuses.map((status, index) => `
                    <div class="timeline-step ${index < currentStatusIndex ? 'completed' : ''} ${index === currentStatusIndex ? 'active' : ''}">
                        <div class="timeline-icon">
                            ${index < currentStatusIndex ? '<i class="fas fa-check"></i>' : (status === 'delivered' ? '<i class="fas fa-box-open"></i>' : (status === 'in progress' ? '<i class="fas fa-truck"></i>' : (status === 'assigned' ? '<i class="fas fa-user-check"></i>' : '<i class="fas fa-clipboard-check"></i>')))}
                        </div>
                        <span class="timeline-label">${status.charAt(0).toUpperCase() + status.slice(1)}</span>
                    </div>
                `).join('')}
            </div>
        </div>
        <div class="order-card-footer">
            <button class="text-btn view-order-details-btn" data-order-id="${groupedOrder.orderId}">
                View Order Details <i class="fas fa-arrow-right"></i>
            </button>
        </div>
    `;

    // Add hover logic for videos
    card.querySelectorAll('.hover-play-video').forEach(video => {
        video.addEventListener('mouseenter', () => video.play().catch(() => {}));
        video.addEventListener('mouseleave', () => {
            video.pause();
            video.currentTime = 0;
        });
    });

    card.addEventListener('click', async e => {
        if (e.target.closest('.view-order-details-btn')) {
            openOrderDetailModal(groupedOrder.orderId);
        }
        if (e.target.closest('.review-order-item-btn')) {
            openReviewModal(e.target.closest('.review-order-item-btn').dataset.serviceId);
        }
        const productLink = e.target.closest('.order-item-product-link');
        if (productLink) {
             const serviceSlug = productLink.dataset.serviceSlug;
             const segmentSlug = productLink.dataset.segmentSlug;
             if (serviceSlug && segmentSlug) {
                await navigate(`/services/${segmentSlug}/${serviceSlug}`);
             }
        }
    });

    return card;
};

// Main function to render the My Orders page
export const renderMyOrdersListPage = () => {
    updatePageMetadata(
        'My Orders | A Big Engine',
        'Track your current orders and view your past service history with A Big Engine.'
    );

    const container = document.getElementById('orders-list-view-container');
    if (!container) return;

    if (!state.userOrders || state.userOrders.length === 0) {
        container.innerHTML = `
            <div class="empty-state-view">
                <i class="fas fa-box-open"></i>
                <h3>You have no orders yet</h3>
                <p>All your past and current orders will appear here.</p>
                <a href="/services" data-nav-link class="btn">Explore Services</a>
            </div>
        `;
        return;
    }

    const ordersMap = state.userOrders.reduce((acc, orderItem) => {
        if (!acc.has(orderItem.orderId)) {
            acc.set(orderItem.orderId, {
                orderId: orderItem.orderId,
                orderDate: orderItem.orderDate,
                totalAmount: orderItem.totalAmount,
                status: orderItem.status,
                shippingAddress: orderItem.shippingAddress,
                paymentMethod: orderItem.paymentMethod,
                items: [],
            });
        }
        acc.get(orderItem.orderId).items.push(orderItem);
        return acc;
    }, new Map());
    
    const groupedOrders = Array.from(ordersMap.values());

    const sortedOrders = groupedOrders.sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate));
    
    container.innerHTML = `<div class="orders-list-container"></div>`;
    const listContainer = container.querySelector('.orders-list-container');
    
    sortedOrders.forEach(order => {
        listContainer.appendChild(createOrderCard(order));
    });
};