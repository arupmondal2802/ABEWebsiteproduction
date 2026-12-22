import * as state from '../state.js';
import * as api from '../api.js';
import { navigate } from '../router.js';
import { setButtonLoadingState } from '../dom-helpers.js';
import { showNotification, updateCartCountBadge, updatePageMetadata, calculateCartTotals } from '../lib/utils.js';
import { validateCoupon } from '../lib/coupons.js';
import { getResolvedHubIdSync } from '../lib/hubs.js';
import { getUnaccompaniedAddons, describeUnaccompaniedAddons, loadServicesForCartLines } from '../lib/addonProducts.js';
import { validateServicingMinOrder } from '../lib/cartRules.js';
import * as analytics from '../analytics.js';
import { getUserCars } from './myCars.js';

const getBuildRazorpayKeyId = () => {
    if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_RAZORPAY_KEY_ID) {
        return String(import.meta.env.VITE_RAZORPAY_KEY_ID).trim();
    }
    return '';
};

const loadRazorpayScript = () => new Promise((resolve, reject) => {
    if (window.Razorpay) { resolve(); return; }
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('Failed to load Razorpay SDK'));
    document.head.appendChild(s);
});

const getFinalTotal = () => {
    const { total } = calculateCartTotals();
    if (!state.appliedCoupon) return total;
    const result = validateCoupon(state.appliedCoupon.code, total, getResolvedHubIdSync());
    return result.valid ? Math.max(0, total - result.discount) : total;
};

// Add-ons can't be ordered without a main service (lib/addonProducts.js). The cart disables
// checkout for such a cart, but these pages can also be reached by URL, history or the post-login
// redirect, so each step re-checks and sends the customer back to the cart, which says what to add.
const redirectIfOnlyAddons = async () => {
    await loadServicesForCartLines();
    const addons = getUnaccompaniedAddons();
    if (addons.length === 0) return false;
    showNotification(describeUnaccompaniedAddons(addons), 'error', 5000);
    navigate('/my-order');
    return true;
};

const redirectIfBelowServicingMinimum = async () => {
    await loadServicesForCartLines();
    const check = validateServicingMinOrder(state.cart, getFinalTotal(), state.services);
    if (check.valid) return false;
    showNotification(check.message, 'error', 5000);
    navigate('/my-order');
    return true;
};

const renderCheckoutProgressBar = (currentStep) => {
    const steps = ['Details', 'Payment', 'Confirm'];
    const activeIndex = steps.indexOf(currentStep);

    return `
        <div class="checkout-progress-bar">
            ${steps.map((step, index) => {
                const classes = ['progress-node'];
                if (index < activeIndex) {
                    classes.push('completed');
                }
                if (index === activeIndex) {
                    classes.push('active');
                }
                
                return `
                    <div class="${classes.join(' ')}">
                        <div class="progress-icon">${index < activeIndex ? '' : index + 1}</div>
                        <span class="progress-label">${step}</span>
                    </div>
                `;
            }).join('')}
        </div>
    `;
};

const renderCheckoutSummary = (actionButtonHtml = '') => {
    const { subtotal, bulkTyreDiscount, total } = calculateCartTotals();
    let couponDiscount = 0;
    if (state.appliedCoupon) {
        const r = validateCoupon(state.appliedCoupon.code, total, getResolvedHubIdSync());
        if (r.valid) couponDiscount = r.discount;
    }
    const finalTotal = Math.max(0, total - couponDiscount);

    const itemsHtml = state.cart.map(item => {
        const addonsHtml = item.addons && item.addons.length > 0 ? `
            <div class="item-meta">
                <ul class="cart-item-addons">
                    ${item.addons.map(a => `<li>+ ${a.name}</li>`).join('')}
                </ul>
            </div>
        ` : '';

        return `
            <div class="summary-item">
                <div class="summary-item-thumb">
                    <img src="${item.thumbnailSrc}" alt="${item.name}">
                    <span class="summary-item-qty">${item.quantity}</span>
                </div>
                <div class="summary-item-info">
                    <span class="summary-item-name">${item.name}</span>
                    ${addonsHtml}
                </div>
                <span class="summary-item-price">₹${(item.totalPrice * item.quantity).toLocaleString()}</span>
            </div>
        `;
    }).join('');

    const discountHtml = bulkTyreDiscount > 0 ? `
        <div class="summary-row" style="color: var(--success-color);">
            <span>Bulk Tyre Discount</span>
            <span>- ₹${bulkTyreDiscount.toFixed(2)}</span>
        </div>
    ` : '';

    return `
        <div class="checkout-summary">
            <h4>Order Summary</h4>
            <div class="summary-item-list">
                ${itemsHtml}
            </div>
            <div class="summary-totals">
                <div class="summary-row">
                    <span>Subtotal</span>
                    <span>₹${subtotal.toFixed(2)}</span>
                </div>
                ${discountHtml}
                ${couponDiscount > 0 ? `
                <div class="summary-row" style="color:var(--success-color)">
                    <span><i class="fas fa-tag"></i> Coupon (${state.appliedCoupon.code})</span>
                    <span>- ₹${couponDiscount.toFixed(2)}</span>
                </div>` : ''}
                <div class="summary-row total">
                    <span>Total</span>
                    <span>₹${finalTotal.toFixed(2)}</span>
                </div>
            </div>
            ${actionButtonHtml}
        </div>
    `;
};

export const renderOrderDetailsPage = async () => {
    updatePageMetadata('Checkout - Details | A Big Engine', 'Review your shipping and vehicle details to continue.');
    const container = document.getElementById('order-details-view-container');
    const progressContainer = document.getElementById('checkout-progress-bar-container');
    if (!container || !progressContainer) return;

    if (state.cart.length === 0) {
        navigate('/my-order'); // Redirect if cart is empty
        return;
    }

    const user = state.userDetails;
    if (!user) {
        navigate('/my-order');
        return;
    }

    if (await redirectIfOnlyAddons()) return;
    if (await redirectIfBelowServicingMinimum()) return;

    // Track begin_checkout event
    analytics.trackBeginCheckout(state.cart);
    
    progressContainer.innerHTML = renderCheckoutProgressBar('Details');
    const summaryButtonHtml = `<button id="proceed-to-payment-btn" class="checkout-btn">Continue to Payment</button>`;
    
    const primaryAddress = user.addresses && user.addresses.length > 0 ? user.addresses[0] : null;
    const shippingAddress = primaryAddress ? `${primaryAddress.street}, ${primaryAddress.city} - ${primaryAddress.pincode}` : 'No address saved.';
    const activeCarVariant = state.getActiveCarInfo()?.selectedVariant || user.selectedVariant;
    const carDetails = activeCarVariant ? `${activeCarVariant.brand} ${activeCarVariant.model}` : 'No car selected.';

    container.innerHTML = `
        <div class="checkout-layout">
            <div class="checkout-main">
                <div class="details-card">
                    <h4>Shipping Details</h4>
                    <div class="user-info-item">
                        <i class="fas fa-user"></i>
                        <span>${user.firstName} ${user.lastName}</span>
                    </div>
                    <div class="user-info-item">
                        <i class="fas fa-phone"></i>
                        <span>+91 ${user.mobile.replace('91','')}</span>
                    </div>
                    <div class="user-info-item">
                        <i class="fas fa-map-marker-alt"></i>
                        <span>${shippingAddress}</span>
                    </div>
                    <button class="text-btn" id="edit-address-btn"><i class="fas fa-edit"></i> Edit Address</button>
                </div>
                <div class="details-card">
                    <h4>Vehicle Details</h4>
                    <div class="user-info-item">
                        <i class="fas fa-car"></i>
                        <span>${carDetails}</span>
                    </div>
                     <button class="text-btn" id="edit-vehicle-btn"><i class="fas fa-edit"></i> Change Vehicle</button>
                </div>
            </div>
            ${renderCheckoutSummary(summaryButtonHtml)}
        </div>
    `;

    document.getElementById('proceed-to-payment-btn')?.addEventListener('click', () => {
        if (!primaryAddress) {
            showNotification('Please add a shipping address to continue.', 'error');
            return;
        }
        navigate('/payment-method');
    });

    document.getElementById('edit-address-btn')?.addEventListener('click', () => navigate('/profile#addresses'));
    document.getElementById('edit-vehicle-btn')?.addEventListener('click', () => {
        if (state.isLoggedIn) {
            sessionStorage.setItem('carSelectReturnTo', window.location.pathname);
            navigate('/my-cars');
        } else {
            navigate('/profile#vehicle');
        }
    });
};

const buildOrderItems = (orderId, paymentMethod, razorpayPaymentId = '') => {
    const user = state.userDetails;
    const primaryAddress = user.addresses[0];
    const finalTotal = getFinalTotal();
    const activeCar = state.getActiveCarInfo() || user;
    const sv = activeCar.selectedVariant || user.selectedVariant;
    const bmParts = (activeCar.carBrandModel || user.carBrandModel || '').trim().split(' ');
    const carBrand = (sv?.brand) || (bmParts.length > 1 ? bmParts[0] : '');
    const carModel = (sv?.model) || (bmParts.length > 1 ? bmParts.slice(1).join(' ') : '');
    const carVersion = sv?.name || '';
    const carTag = sv?.tag || '';
    const carFuelType = sv?.fuel_type || '';

    // Look up extra details (reg no, colour) from the user's saved cars list
    const userCarsLocal = getUserCars();
    const matchedCar = userCarsLocal.find(c =>
        c.selectedVariant?.name === carVersion && c.selectedVariant?.model?.toLowerCase() === carModel.toLowerCase()
    ) || userCarsLocal.find(c =>
        (c.carBrandModel || '').toLowerCase() === (user.carBrandModel || '').toLowerCase()
    );

    return state.cart.map(item => {
        const matchedService = state.services.find(s => s.id === item.id);
        return {
            orderId,
            userId: user.mobile,
            userName: `${user.firstName} ${user.lastName}`,
            orderDate: new Date().toISOString(),
            totalAmount: finalTotal,
            paymentMethod,
            razorpayPaymentId,
            status: paymentMethod === 'Pay Online' ? 'Paid' : 'Placed',
            shippingAddress: `${primaryAddress.street}, ${primaryAddress.city} - ${primaryAddress.pincode}`,
            serviceTypes: state.cart.map(i => i.name).join(', '),
            itemId: item.id,
            segment: matchedService?.segment || item.segment || '',
            itemName: item.name,
            itemThumbnailSrc: item.thumbnailSrc,
            itemQuantity: item.quantity,
            bookingDate: item.bookingDate || '',
            bookingTime: item.bookingTime || '',
            hubId: item.hubId || '',
            itemPrice: item.totalPrice,
            itemAddons: JSON.stringify(item.addons || []),
            car_brand: carBrand,
            car_model: carModel,
            car_version: carVersion || matchedCar?.variant || '',
            car_tag: carTag,
            car_fuel_type: carFuelType || matchedCar?.fuelType || '',
            car_reg_no: matchedCar?.registrationNumber || '',
            car_colour: matchedCar?.colour || '',
        };
    });
};

const confirmAndNavigate = async (button, orderItems) => {
    const orderId = orderItems[0].orderId;
    const success = await api.saveNewOrder(orderItems);
    if (success) {
        analytics.trackPurchase(orderItems, orderId, orderItems[0].totalAmount, 0);
        state.setUserOrders([...state.userOrders, ...orderItems]);
        state.setCart([]);
        state.setAppliedCoupon(null);
        updateCartCountBadge();
        navigate(`/order-confirmation?id=${orderId}`);
    } else {
        showNotification('Failed to place order. Please try again.', 'error');
        setButtonLoadingState(button, false);
    }
};

const placeOrder = async (e) => {
    const button = e.target;
    setButtonLoadingState(button, true);

    const paymentMethod = state.currentOrder.paymentMethod;
    if (!paymentMethod) {
        showNotification('Please select a payment method.', 'error');
        setButtonLoadingState(button, false);
        return;
    }

    const { tyreQuantity } = calculateCartTotals();
    if (tyreQuantity > 0 && tyreQuantity < 2) {
        showNotification('A minimum of 2 tyres is required for delivery.', 'error');
        setButtonLoadingState(button, false);
        return;
    }

    if (await redirectIfOnlyAddons()) {
        setButtonLoadingState(button, false);
        return;
    }

    if (await redirectIfBelowServicingMinimum()) {
        setButtonLoadingState(button, false);
        return;
    }

    const user = state.userDetails;
    const primaryAddress = user?.addresses?.[0];
    if (!user || !primaryAddress) {
        showNotification('Please add a delivery address first.', 'error');
        setButtonLoadingState(button, false);
        return;
    }

    // ── Razorpay online payment ───────────────────────────────────────────────
    if (paymentMethod === 'Pay Online') {
        try {
            const finalTotal = getFinalTotal();
            const orderId = `ABE-${Date.now()}`;

            // 1. Create Razorpay order on backend (also returns the active public keyId matching server secrets)
            const res = await fetch('/api/razorpay/create-order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount: finalTotal, receipt: orderId }),
            });
            const orderPayload = await res.json().catch(() => ({}));
            if (!res.ok || !orderPayload?.success || !orderPayload?.order?.id) {
                throw new Error(orderPayload?.error || 'Could not create payment order.');
            }
            const { order } = orderPayload;

            const activeKeyId = String(orderPayload.keyId || getBuildRazorpayKeyId()).trim();
            if (!activeKeyId) {
                throw new Error('Payment gateway key is not configured on the server. Please redeploy the backend or contact support.');
            }
            if (activeKeyId.startsWith('rzp_test_') && orderPayload.mode === 'live') {
                throw new Error('Payment key mismatch: server is in Live mode while frontend received a Test key.');
            }

            // 2. Load Razorpay checkout script
            await loadRazorpayScript();

            // 3. Open Razorpay checkout
            const rzp = new window.Razorpay({
                key: activeKeyId,
                amount: order.amount,
                currency: order.currency || 'INR',
                name: 'A Big Engine',
                description: 'Doorstep Car Service',
                image: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/logo/bigengine%203.png',
                order_id: order.id,
                prefill: {
                    name: `${user.firstName} ${user.lastName}`,
                    contact: user.mobile.startsWith('91') ? `+${user.mobile}` : `+91${user.mobile}`,
                },
                notes: { orderId },
                theme: { color: '#010350' },
                handler: async (response) => {
                    try {
                        // 4. Verify signature on backend
                        const verifyRes = await fetch('/api/razorpay/verify-payment', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(response),
                        });
                        const verifyData = await verifyRes.json().catch(() => ({}));
                        if (verifyRes.ok && verifyData?.verified) {
                            const items = buildOrderItems(orderId, 'Pay Online', response.razorpay_payment_id);
                            await confirmAndNavigate(button, items);
                        } else {
                            showNotification(verifyData?.error || 'Payment verification failed. Contact support.', 'error');
                            setButtonLoadingState(button, false);
                        }
                    } catch {
                        showNotification('Could not verify payment. Please contact support with your payment ID.', 'error');
                        setButtonLoadingState(button, false);
                    }
                },
                modal: {
                    ondismiss: () => {
                        showNotification('Payment was cancelled.', 'info');
                        setButtonLoadingState(button, false);
                    }
                }
            });
            rzp.on('payment.failed', (failure) => {
                const desc = failure?.error?.description || 'Payment failed. Please try again.';
                showNotification(desc, 'error', 5000);
                setButtonLoadingState(button, false);
            });
            rzp.open();
        } catch (err) {
            showNotification(err.message || 'Payment failed. Please try again.', 'error');
            setButtonLoadingState(button, false);
        }
        return;
    }
    // ─────────────────────────────────────────────────────────────────────────

    // Cash on Delivery flow
    const orderId = `ABE-${Date.now()}`;
    const orderItemsForSheet = buildOrderItems(orderId, paymentMethod);
    await confirmAndNavigate(button, orderItemsForSheet);
};

export const renderPaymentMethodPage = async () => {
    updatePageMetadata('Checkout - Payment | A Big Engine', 'Select your preferred payment method to complete your order.');
    const container = document.getElementById('payment-method-view-container');
    const progressContainer = document.getElementById('checkout-progress-bar-container-payment');

    if (!container || !progressContainer || state.cart.length === 0) {
        navigate('/my-order');
        return;
    }

    if (await redirectIfOnlyAddons()) return;
    if (await redirectIfBelowServicingMinimum()) return;

    progressContainer.innerHTML = renderCheckoutProgressBar('Payment');
    const summaryButtonHtml = `<button id="place-order-btn" class="checkout-btn">Place Order</button>`;

    container.innerHTML = `
         <div class="checkout-layout">
            <div class="checkout-main">
                <div class="payment-options">
                    <h4>Select Payment Method</h4>
                    <div class="payment-option">
                        <input type="radio" id="pay-cod" name="payment-method" value="Cash on Delivery">
                        <label for="pay-cod">
                            <i class="fas fa-money-bill-wave"></i>
                            <span>Cash on Delivery</span>
                        </label>
                    </div>
                    <div class="payment-option">
                        <input type="radio" id="pay-online" name="payment-method" value="Pay Online">
                        <label for="pay-online">
                            <i class="fas fa-credit-card"></i>
                            <span>Pay Online (Card, UPI, Netbanking)</span>
                        </label>
                    </div>
                     <div class="payment-option disabled">
                        <input type="radio" id="pay-emi" name="payment-method" value="EMI" disabled>
                        <label for="pay-emi">
                            <i class="fas fa-calendar-alt"></i>
                            <span>EMI (Coming Soon)</span>
                        </label>
                    </div>
                </div>
            </div>
            ${renderCheckoutSummary(summaryButtonHtml)}
        </div>
    `;

    const paymentOptions = container.querySelectorAll('input[name="payment-method"]');
    paymentOptions.forEach(radio => {
        radio.addEventListener('change', () => {
            state.setCurrentOrderPaymentMethod(radio.value);
        });
    });

    document.getElementById('place-order-btn')?.addEventListener('click', placeOrder);
};

export const renderOrderConfirmationPage = () => {
    updatePageMetadata('Order Confirmed | A Big Engine', 'Thank you for your order! We will be in touch with you shortly.');
    const container = document.getElementById('order-confirmation-view-container');
    const progressContainer = document.getElementById('checkout-progress-bar-container-confirmation');
    if (!container || !progressContainer) return;
    
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('id');

    if (!orderId) {
        navigate('/my-orders-list');
        return;
    }

    const order = state.userOrders.find(o => o.orderId === orderId);
    if (!order) {
        navigate('/my-orders-list');
        return;
    }
    
    progressContainer.innerHTML = renderCheckoutProgressBar('Confirm');

    container.innerHTML = `
        <div class="order-confirmation-view">
            <i class="fas fa-check-circle success-icon"></i>
            <h2>Thank You For Your Order!</h2>
            <p>Your order has been placed successfully. We will contact you shortly to confirm the details. You can track the status of your order in the "My Orders" section.</p>
            <div class="confirmation-summary">
                 <div class="info-line">
                    <span>Order ID:</span>
                    <strong>#${orderId}</strong>
                </div>
                <div class="info-line">
                    <span>Total Amount:</span>
                    <strong>₹${parseFloat(order.totalAmount).toLocaleString()}</strong>
                </div>
                 <div class="info-line">
                    <span>Payment Method:</span>
                    <strong>${order.paymentMethod}</strong>
                </div>
            </div>
            <div class="product-actions" style="justify-content: center;">
                <button id="view-orders-btn" class="add-to-cart-btn">View My Orders</button>
                <button id="continue-shopping-btn" class="buy-now-btn">Continue Shopping</button>
            </div>
        </div>
    `;

    document.getElementById('view-orders-btn')?.addEventListener('click', () => navigate('/my-orders-list'));
    document.getElementById('continue-shopping-btn')?.addEventListener('click', () => navigate('/services'));
};
