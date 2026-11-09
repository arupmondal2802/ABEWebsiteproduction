import * as state from '../../state.js';

export const openOrderDetailModal = (orderId) => {
    const orderItems = state.userOrders.filter(o => String(o.orderId) === String(orderId));
    if (orderItems.length === 0) {
        console.error(`Order with ID ${orderId} not found.`);
        return;
    }
    
    const order = orderItems[0];

    const modal = document.getElementById('order-details-summary-modal');
    const body = document.getElementById('order-summary-modal-body');
    if (!modal || !body) return;

    const totalAmount = parseFloat(order.totalAmount);
    const deliveryCharge = 19;
    const subtotal = totalAmount - deliveryCharge;
    
    const itemsHtml = orderItems.map(item => {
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

        const bookingInfoHtml = item.bookingDate ? `
            <div class="order-item-booking-info">
                <i class="fas fa-calendar-check"></i>
                <span>${new Date(item.bookingDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${item.bookingTime}</span>
            </div>
        ` : '';

        return `
            <div class="order-summary-item">
                <div class="item-details">
                    <p class="item-name">${item.itemName} (x${item.itemQuantity})</p>
                    <div class="item-meta">
                        ${bookingInfoHtml}
                        ${addons && addons.length > 0 ? `<ul class="cart-item-addons">${addons.map(a => `<li>+ ${a.name} (₹${a.price || 'N/A'})</li>`).join('')}</ul>` : ''}
                    </div>
                </div>
                <span class="item-price">₹${(item.itemPrice * item.itemQuantity).toLocaleString()}</span>
            </div>
        `;
    }).join('');

    body.innerHTML = `
        <div class="order-summary-modal-content">
            <div class="summary-section">
                <h4>Order Information</h4>
                <div class="info-line"><span>Order ID:</span> <span>#${order.orderId}</span></div>
                <div class="info-line"><span>Order Date:</span> <span>${new Date(order.orderDate).toLocaleString()}</span></div>
                <div class="info-line"><span>Status:</span> <span>${order.status}</span></div>
            </div>
            <div class="summary-section">
                <h4>Items</h4>
                <div class="order-items-summary-list">
                    ${itemsHtml}
                </div>
            </div>
            <div class="summary-section">
                <h4>Price Summary</h4>
                <div class="info-line"><span>Subtotal:</span> <span>₹${subtotal.toFixed(2)}</span></div>
                <div class="info-line"><span>Delivery Charge:</span> <span>₹${deliveryCharge.toFixed(2)}</span></div>
                <div class="info-line total"><strong>Total:</strong> <strong>₹${totalAmount.toFixed(2)}</strong></div>
            </div>
            <div class="summary-section">
                <h4>Shipping Address</h4>
                <p>${order.shippingAddress}</p>
            </div>
        </div>
    `;
    
    modal.classList.remove('hidden');
    modal.focus();
};