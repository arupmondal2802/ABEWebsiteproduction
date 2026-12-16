


import * as state from '../state.js';
import { showNotification, updateCartCountBadge, calculateServicePrice, updatePageMetadata, calculateCartTotals } from '../lib/utils.js';
import { validateCoupon, getEligibleCoupons } from '../lib/coupons.js';
import { getResolvedHubIdSync } from '../lib/hubs.js';
import { getUnaccompaniedAddons, describeUnaccompaniedAddons, loadServicesForCartLines, ADDON_PRODUCTS, getAddonProductsForHub } from '../lib/addonProducts.js';
import { validateServicingMinOrder, SERVICING_MIN_ORDER_THRESHOLD } from '../lib/cartRules.js';
import { createProductCard } from '../components/productCard.js';
import { navigate } from '../router.js';
import * as api from '../api.js';
import * as analytics from '../analytics.js';

const PRODUCTS_SEGMENT = 'our products';
const RELATED_PRODUCTS_LIMIT = 4;

// A cart item may carry a segment snapshot (on newly added lines); prefer live state.services
// and fall back to the snapshot so classification works even before services load.
const getCartItemSegment = (item) => {
    if (item.isAddon) return null;
    return state.services.find(s => s.id === item.id)?.segment?.trim().toLowerCase()
        || item.segment?.trim().toLowerCase()
        || null;
};

// 'services' | 'products' | 'mixed' | null (nothing resolvable — e.g. cart has only stray addons).
// Drives both which cross-sell section shows below the cart items, and which coupons are
// eligible/valid (see lib/coupons.js's scopeMatches()).
const getCartScope = () => {
    const segments = state.cart.map(getCartItemSegment).filter(Boolean);
    const hasProduct = segments.some(seg => seg === PRODUCTS_SEGMENT);
    const hasService = segments.some(seg => seg !== PRODUCTS_SEGMENT);
    if (hasProduct && hasService) return 'mixed';
    if (hasProduct) return 'products';
    if (hasService) return 'services';
    return null;
};

// "Boost Your Service" add-ons (Chrome Polish, Headlight Restoration, etc.) are Car Wash / Car
// Care upsells specifically — irrelevant to Battery/Tyre/Servicing items and to "Our Products"
// items. Also show it if the cart already holds a boost add-on, so it stays reachable for
// removal even if its parent service was since removed.
const hasCarWashOrCareBoostContext = () => {
    if (state.cart.some(item => item.isAddon)) return true;
    return state.cart.some(item => {
        const segment = getCartItemSegment(item);
        return segment === 'car wash' || segment === 'car care';
    });
};

export const addToCart = (serviceId, bookingDetails = null, addons = []) => {
    const service = state.services.find(s => s.id === serviceId);
    if (!service) {
        showNotification('Could not find service details.', 'error');
        return false;
    }

    const { price: basePrice } = calculateServicePrice(service);

    const serviceSegment = service.segment?.toLowerCase();
    const isDynamicPriceService = serviceSegment === 'car wash' || serviceSegment === 'car care';
    const selectedCarInfo = state.getActiveCarInfo();
    
    if (isDynamicPriceService && !selectedCarInfo?.selectedVariant) {
        showNotification('Please select your car to get an accurate price and add this service.', 'error');
        return false;
    }
    
    if(basePrice === 0 && isDynamicPriceService && selectedCarInfo?.selectedVariant) {
        showNotification(`Price for your vehicle is not available for this service. Please contact support.`, 'error');
        return false;
    }

    const addonsPrice = addons.reduce((sum, addon) => sum + (parseFloat(addon.price) || 0), 0);
    const finalPrice = basePrice + addonsPrice;

    if (isNaN(finalPrice)) {
        showNotification('Service price is invalid.', 'error');
        return false;
    }

    const newCart = [...state.cart];
    const isBookable = !!bookingDetails;

    let itemIndex = -1;

    if (isBookable) {
        // This is fine, a booking slot is unique
        itemIndex = newCart.findIndex(item => 
            item.id === serviceId && 
            item.bookingDate === bookingDetails.date && 
            item.bookingTime === bookingDetails.time
        );
    } else {
        // For non-bookable, we need to check addons match
        const sortedAddons = addons.slice().sort((a,b) => a.name.localeCompare(b.name));
        itemIndex = newCart.findIndex(item => {
            const sortedItemAddons = (item.addons || []).slice().sort((a,b) => a.name.localeCompare(b.name));
            return item.id === serviceId && 
            !item.bookingDate &&
            JSON.stringify(sortedItemAddons) === JSON.stringify(sortedAddons)
        });
    }


    if (itemIndex > -1) {
        if(isBookable) {
            showNotification('This service and slot is already in your cart.', 'info');
            return false;
        }
        newCart[itemIndex].quantity += 1;
    } else {
        const primaryMediaUrl = (service.galleryUrls?.[0]) || (Array.isArray(service.imageUrls) ? service.imageUrls[0] : service.imageUrls) || service.videoSrc;
        const newItem = {
            id: service.id,
            name: service.title,
            price: basePrice, 
            totalPrice: finalPrice,
            thumbnailSrc: primaryMediaUrl || '',
            itemType: (primaryMediaUrl && primaryMediaUrl.toLowerCase().includes('.mp4')) ? 'video' : 'image',
            quantity: 1,
            bookingDate: bookingDetails?.date,
            bookingTime: bookingDetails?.time,
            hubId: bookingDetails?.hubId,
            addons: addons,
            // Lets the add-on rule (lib/addonProducts.js) classify this line even when the cart is
            // opened directly and state.services is still empty.
            segment: service.segment,
            isAddonService: !!service.isAddon,
        };
        newCart.push(newItem);
    }

    state.setCart(newCart);
    updateCartCountBadge();
    showNotification(`${service.title} added to cart!`, 'success');

    const cartIcon = document.getElementById('cart-icon-container');
    cartIcon?.classList.add('shake');
    setTimeout(() => cartIcon?.classList.remove('shake'), 600);

    // Trigger the intelligent "Add to Cart" guide
    import('../components/onboarding.js').then(({ triggerAddToCartGuide }) => {
        triggerAddToCartGuide();
    }).catch(err => console.warn('Onboarding trigger failed', err));

    return true;
};

const renderCartItem = (item) => {
    const itemEl = document.createElement('div');
    itemEl.className = 'cart-item';
    itemEl.dataset.itemId = item.id;
    if (item.bookingDate) {
        itemEl.dataset.bookingDate = item.bookingDate;
        itemEl.dataset.bookingTime = item.bookingTime;
    }
    // Add a dataset for addons to uniquely identify the item
    if (item.addons && item.addons.length > 0) {
        itemEl.dataset.addons = JSON.stringify(item.addons.slice().sort((a,b) => a.name.localeCompare(b.name)));
    }


    const bookingInfoHtml = item.bookingDate ? `
        <div class="cart-item-booking-info">
            <i class="fas fa-calendar-check"></i> <span>${new Date(item.bookingDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short'})}, ${item.bookingTime}</span>
        </div>
    ` : '';
    
    const addonsHtml = item.addons && item.addons.length > 0 ? `
        <ul class="cart-item-addons">
            ${item.addons.map(addon => `<li>+ ${addon.name} (₹${addon.price})</li>`).join('')}
        </ul>
    ` : '';

    const isBookable = !!item.bookingDate;

    const quantitySelectorHtml = isBookable ? `
        <div class="quantity-selector-static">
            <span>Qty: ${item.quantity}</span>
        </div>
    ` : `
        <div class="quantity-selector">
            <button class="quantity-btn minus" aria-label="Decrease quantity"><i class="fas fa-minus" style="font-size: 12px;"></i></button>
            <input type="number" class="quantity-input" value="${item.quantity}" min="1" aria-label="Quantity">
            <button class="quantity-btn plus" aria-label="Increase quantity"><i class="fas fa-plus" style="font-size: 12px;"></i></button>
        </div>
    `;

    const thumbnailHtml = item.thumbnailSrc
        ? (item.itemType === 'video'
            ? `<video src="${item.thumbnailSrc}" muted playsinline loop class="hover-play-video"></video>`
            : `<img src="${item.thumbnailSrc}" alt="${item.name}" loading="lazy">`)
        : `<div class="addon-thumbnail-placeholder"><i class="fas ${item.addonIcon || 'fa-plus-circle'}"></i></div>`;

    // Replaced autoplay with 'hover-play-video' class for better performance
    itemEl.innerHTML = `
        <div class="cart-item-thumbnail">
            ${thumbnailHtml}
        </div>
        <div class="cart-item-details">
            <div>
                <h4>${item.name}</h4>
                <p class="price">₹${item.totalPrice.toLocaleString()}</p>
                ${addonsHtml}
            </div>
            ${bookingInfoHtml}
        </div>
        <div class="cart-item-actions">
            ${quantitySelectorHtml}
            <button class="remove-item-btn"><i class="fas fa-trash-alt"></i> Remove</button>
        </div>
    `;
    
    // Add hover event listener for video items directly
    if (item.itemType === 'video') {
        const video = itemEl.querySelector('video');
        if (video) {
            itemEl.addEventListener('mouseenter', () => video.play().catch(() => {}));
            itemEl.addEventListener('mouseleave', () => {
                video.pause();
                video.currentTime = 0;
            });
        }
    }
    
    return itemEl;
};

const updateOrderSummary = () => {
    const summaryContainer = document.getElementById('order-summary-container');
    if (!summaryContainer) return;

    const { subtotal, bulkTyreDiscount, total, tyreQuantity } = calculateCartTotals();
    const resolvedHubId = getResolvedHubIdSync();
    const cartScope = getCartScope();

    let bulkDiscountHtml = '';
    if (bulkTyreDiscount > 0) {
        bulkDiscountHtml = `
            <div class="summary-row" style="color: var(--success-color);">
                <span>Bulk Tyre Discount</span>
                <span>- ₹${bulkTyreDiscount.toFixed(2)}</span>
            </div>`;
    }

    let couponDiscountHtml = '';
    let couponDiscount = 0;
    let couponInputHtml = '';

    if (state.appliedCoupon) {
        const result = validateCoupon(state.appliedCoupon.code, total, resolvedHubId, cartScope);
        if (result.valid) {
            couponDiscount = result.discount;
            couponDiscountHtml = `
                <div class="summary-row coupon-discount-row">
                    <span><i class="fas fa-tag"></i> ${state.appliedCoupon.code}
                        <button class="remove-coupon-btn" id="remove-coupon-btn" title="Remove coupon"><i class="fas fa-times"></i></button>
                    </span>
                    <span class="coupon-saving">- ₹${couponDiscount.toFixed(2)}</span>
                </div>`;
        } else {
            state.setAppliedCoupon(null);
        }
        couponInputHtml = '';
    } else {
        const eligibleCoupons = getEligibleCoupons(resolvedHubId, cartScope);
        const offersHtml = eligibleCoupons.length > 0 ? `
            <div class="available-offers">
                <span class="available-offers-label">Available Offers</span>
                <div class="offer-chip-list">
                    ${eligibleCoupons.map(c => `
                        <button type="button" class="offer-chip" data-code="${c.code}">
                            <span class="offer-code"><i class="fas fa-tag"></i> ${c.code}</span>
                            <span class="offer-desc">${c.type === 'percentage' ? `${c.value}% off` : `₹${c.value} off`}${c.minOrder ? ` on orders above ₹${c.minOrder}` : ''}</span>
                        </button>
                    `).join('')}
                </div>
            </div>` : '';
        couponInputHtml = `
            ${offersHtml}
            <div class="coupon-input-row">
                <input type="text" id="coupon-code-input" class="coupon-input" placeholder="Enter coupon code" autocomplete="off">
                <button id="apply-coupon-btn" class="apply-coupon-btn">Apply</button>
            </div>
            <div id="coupon-message" class="coupon-message"></div>`;
    }

    const finalTotal = Math.max(0, total - couponDiscount);

    let tyreMessage = '';
    if (tyreQuantity > 0 && tyreQuantity < 3) {
        tyreMessage = `<p style="font-size:13px;color:var(--text-secondary);text-align:center;margin-top:15px;">Add ${3 - tyreQuantity} more tyre(s) to get a bulk discount!</p>`;
    }

    // Add-ons alone can't be checked out — explain why the button is disabled and where to go next.
    const unaccompaniedAddons = getUnaccompaniedAddons();
    const addonNoticeHtml = unaccompaniedAddons.length > 0 ? `
        <div class="cart-addon-notice" id="cart-addon-notice">
            <strong><i class="fas fa-exclamation-circle"></i> Add a main service to check out</strong>
            <p>${describeUnaccompaniedAddons(unaccompaniedAddons)}</p>
            <div class="cart-addon-notice-links">
                <a href="/services/car-wash" data-nav-link>Browse Car Wash</a>
                <a href="/services/car-care" data-nav-link>Browse Car Care</a>
            </div>
        </div>` : '';

    // Services other than Washing & Detailing and Detailing & Paint Correction require a cart total strictly above ₹1,499.
    const servicingOrderCheck = validateServicingMinOrder(state.cart, finalTotal, state.services);
    const servicingNoticeHtml = !servicingOrderCheck.valid ? `
        <div class="cart-addon-notice" id="cart-servicing-notice">
            <strong><i class="fas fa-exclamation-circle"></i> Minimum order above ₹${SERVICING_MIN_ORDER_THRESHOLD.toLocaleString('en-IN')} required</strong>
            <p>${servicingOrderCheck.message}</p>
            <div class="cart-addon-notice-links">
                <a href="/services" data-nav-link>Browse Services</a>
                <a href="/services/servicing" data-nav-link>Servicing &amp; Repair</a>
            </div>
        </div>` : '';

    const checkoutBlocked = state.cart.length === 0 || unaccompaniedAddons.length > 0 || !servicingOrderCheck.valid;
    const noticeDescribedBy = [addonNoticeHtml ? 'cart-addon-notice' : '', servicingNoticeHtml ? 'cart-servicing-notice' : '']
        .filter(Boolean)
        .join(' ');

    summaryContainer.innerHTML = `
        <h3>Order Summary</h3>
        <div class="summary-row">
            <span>Subtotal</span>
            <span>₹${subtotal.toFixed(2)}</span>
        </div>
        ${bulkDiscountHtml}
        <div class="summary-divider"></div>
        ${couponInputHtml}
        ${couponDiscountHtml}
        <div class="summary-row total">
            <span>Total</span>
            <span>₹${finalTotal.toFixed(2)}</span>
        </div>
        ${addonNoticeHtml}
        ${servicingNoticeHtml}
        <button id="checkout-btn" class="checkout-btn" ${checkoutBlocked ? 'disabled' : ''} ${noticeDescribedBy ? `aria-describedby="${noticeDescribedBy}"` : ''}>Proceed to Checkout</button>
        ${tyreMessage}
    `;

    const applyCouponCode = (code) => {
        const msgEl = document.getElementById('coupon-message');
        if (!code) { if (msgEl) msgEl.textContent = 'Please enter a coupon code.'; return; }
        const result = validateCoupon(code, total, resolvedHubId, cartScope);
        if (result.valid) {
            state.setAppliedCoupon({ code: code.toUpperCase() });
            updateOrderSummary();
            showNotification(`Coupon applied! You saved ₹${result.discount.toFixed(2)}`, 'success');
        } else {
            if (msgEl) { msgEl.textContent = result.message; msgEl.style.color = 'var(--error-color, #ef4444)'; }
        }
    };

    document.getElementById('apply-coupon-btn')?.addEventListener('click', () => {
        applyCouponCode(document.getElementById('coupon-code-input')?.value.trim());
    });

    document.getElementById('coupon-code-input')?.addEventListener('keydown', e => {
        if (e.key === 'Enter') document.getElementById('apply-coupon-btn')?.click();
    });

    document.querySelectorAll('.offer-chip').forEach(chip => {
        chip.addEventListener('click', () => applyCouponCode(chip.dataset.code));
    });

    document.getElementById('remove-coupon-btn')?.addEventListener('click', () => {
        state.setAppliedCoupon(null);
        updateOrderSummary();
        showNotification('Coupon removed.', 'info');
    });
};

const addAddonProductToCart = (addonId) => {
    const addon = ADDON_PRODUCTS.find(a => a.id === addonId);
    if (!addon) return;

    if (state.cart.find(item => item.id === addonId)) {
        showNotification(`${addon.name} is already in your cart.`, 'info');
        return;
    }

    const newCart = [...state.cart, {
        id: addon.id,
        name: addon.name,
        price: addon.price,
        totalPrice: addon.price,
        thumbnailSrc: addon.image || '',
        itemType: 'image',
        addonIcon: addon.icon,
        quantity: 1,
        bookingDate: undefined,
        bookingTime: undefined,
        addons: [],
        isAddon: true,
    }];

    state.setCart(newCart);
    updateCartCountBadge();
    showNotification(`${addon.name} added to cart!`, 'success');
    renderOrderPage();
};

const removeAddonProductFromCart = (addonId) => {
    const addon = ADDON_PRODUCTS.find(a => a.id === addonId);
    const newCart = state.cart.filter(item => item.id !== addonId);
    state.setCart(newCart);
    updateCartCountBadge();
    if (addon) showNotification(`${addon.name} removed from cart.`, 'info');
    renderOrderPage();
};

const renderAddonSection = () => {
    const container = document.getElementById('cart-addons-section');
    if (!container) return;

    // "Boost Your Service" is a Car Wash / Car Care upsell — not relevant to a cart that's just
    // physical products (or other non-wash/care services), so it stays hidden there instead of
    // showing accessories that don't apply. See renderRelatedProductsSection for the product-cart
    // equivalent.
    if (!hasCarWashOrCareBoostContext()) {
        container.innerHTML = '';
        return;
    }

    // Only show addons the admin has enabled for the customer's resolved hub
    // (or unrestricted ones) - see lib/addonProducts.js.
    const visibleAddons = getAddonProductsForHub(getResolvedHubIdSync());
    if (visibleAddons.length === 0) {
        container.innerHTML = '';
        return;
    }

    const cartAddonIds = new Set(state.cart.filter(i => i.isAddon).map(i => i.id));

    container.innerHTML = `
        <div class="cart-addons-inner">
            <h3 class="addons-section-title"><i class="fas fa-bolt"></i> Boost Your Service</h3>
            <div class="addons-grid">
                ${visibleAddons.map(addon => {
                    const inCart = cartAddonIds.has(addon.id);
                    const iconHtml = addon.image
                        ? `<img src="${addon.image}" alt="${addon.name}" loading="lazy" class="addon-card-img">`
                        : `<i class="fas ${addon.icon}"></i>`;
                    return `
                        <div class="addon-card${inCart ? ' in-cart' : ''}">
                            <div class="addon-card-icon${addon.image ? ' has-image' : ''}">${iconHtml}</div>
                            <div class="addon-card-info">
                                <span class="addon-name">${addon.name}</span>
                                <span class="addon-price">₹${addon.price}</span>
                            </div>
                            <button class="addon-toggle-btn${inCart ? ' added' : ''}" data-addon-id="${addon.id}" aria-label="${inCart ? 'Remove' : 'Add'} ${addon.name}">
                                ${inCart
                                    ? '<i class="fas fa-check"></i> Added'
                                    : '<i class="fas fa-plus"></i> Add'}
                            </button>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
};

// Cross-sell shown instead of "Boost Your Service" whenever the cart holds an "Our Products"
// item — other products from the same catalog, excluding whatever's already in the cart.
const renderRelatedProductsSection = async () => {
    const container = document.getElementById('cart-related-products-section');
    if (!container) return;

    if (getCartScope() !== 'products' && getCartScope() !== 'mixed') {
        container.innerHTML = '';
        return;
    }

    const cartIds = new Set(state.cart.map(item => item.id));
    let candidates = state.services.filter(s => s.segment?.trim().toLowerCase() === PRODUCTS_SEGMENT && !cartIds.has(s.id));

    if (candidates.length === 0) {
        try {
            const fetched = await api.fetchServicesByCategory('Our Products');
            state.setServices(fetched);
            candidates = state.services.filter(s => s.segment?.trim().toLowerCase() === PRODUCTS_SEGMENT && !cartIds.has(s.id));
        } catch (err) {
            console.error('Failed to load related products:', err);
        }
    }

    // The cart may have been re-rendered (or navigated away from) while the fetch above was in
    // flight — re-check before touching the DOM.
    if (!document.getElementById('cart-related-products-section')) return;

    if (candidates.length === 0) {
        container.innerHTML = '';
        return;
    }

    const picks = candidates.length <= RELATED_PRODUCTS_LIMIT
        ? candidates
        : candidates.slice().sort(() => 0.5 - Math.random()).slice(0, RELATED_PRODUCTS_LIMIT);

    container.innerHTML = `
        <div class="cart-addons-inner">
            <h3 class="addons-section-title"><i class="fas fa-bag-shopping"></i> You Might Also Like</h3>
            <div class="related-products-grid"></div>
        </div>
    `;
    const grid = container.querySelector('.related-products-grid');
    picks.forEach(product => grid.appendChild(createProductCard(product)));
};

export const renderOrderPage = () => {
    updatePageMetadata(
        'My Cart | A Big Engine',
        'Review your selected services, adjust quantities, and proceed to checkout for your doorstep car care.'
    );

    const container = document.getElementById('order-view-container');
    if (!container) return;

    if (state.cart.length === 0) {
        container.innerHTML = `
            <div class="empty-state-view">
                <i class="fas fa-shopping-cart"></i>
                <h3>Your cart is empty</h3>
                <p>Looks like you haven't added any services yet.</p>
                <a href="/services" data-nav-link class="btn">Explore Services</a>
            </div>
        `;
        return;
    }

    // Track view_cart event
    analytics.trackViewCart(state.cart);

    container.innerHTML = `
        <div class="order-layout">
            <div class="cart-left-column">
                <div id="cart-items-list" class="cart-items-list"></div>
                <div id="cart-addons-section"></div>
                <div id="cart-related-products-section"></div>
            </div>
            <div id="order-summary-container" class="order-summary"></div>
        </div>
    `;

    const listContainer = document.getElementById('cart-items-list');
    state.cart.forEach(item => listContainer.appendChild(renderCartItem(item)));
    renderAddonSection();
    renderRelatedProductsSection(); // async fetch-if-needed — intentionally not awaited, matches the rest of the cart rendering synchronously
    updateOrderSummary();
    attachCartListeners();
    // Older lines can't be classified as add-on / main service until services load — re-check then.
    loadServicesForCartLines().then(loaded => { if (loaded) updateOrderSummary(); });
};

const findCartItemIndex = (itemEl) => {
    const newCart = [...state.cart];
    
    const itemId = itemEl.dataset.itemId;
    const bookingDate = itemEl.dataset.bookingDate;
    const bookingTime = itemEl.dataset.bookingTime;
    const addonsString = itemEl.dataset.addons;

    return newCart.findIndex(item => {
        const sortedItemAddonsString = item.addons && item.addons.length > 0 
            ? JSON.stringify(item.addons.slice().sort((a,b) => a.name.localeCompare(b.name))) 
            : undefined;

        return item.id === itemId && 
               item.bookingDate == bookingDate &&
               item.bookingTime == bookingTime &&
               sortedItemAddonsString == addonsString;
    });
};

const updateCartItemQuantity = (itemEl, newQuantity) => {
    const newCart = [...state.cart];
    const itemIndex = findCartItemIndex(itemEl);

    if (itemIndex > -1) {
        if (newQuantity > 0) {
            newCart[itemIndex].quantity = newQuantity;
        } else {
            // Track removal before deleting
            analytics.trackRemoveFromCart(newCart[itemIndex]);
            newCart.splice(itemIndex, 1);
        }
        state.setCart(newCart);
        renderOrderPage(); // Re-render the whole cart for simplicity
    }
};

const removeCartItem = (itemEl) => {
    const newCart = [...state.cart];
    const itemIndex = findCartItemIndex(itemEl);

    if (itemIndex > -1) {
        // Track removal before deleting
        analytics.trackRemoveFromCart(newCart[itemIndex]);
        newCart.splice(itemIndex, 1);
        state.setCart(newCart);
        renderOrderPage();
    }
};


function attachCartListeners() {
    document.getElementById('cart-items-list')?.addEventListener('click', e => {
        const itemEl = e.target.closest('.cart-item');
        if (!itemEl) return;

        if (e.target.closest('.remove-item-btn')) {
            removeCartItem(itemEl);
        }

        if (e.target.closest('.quantity-btn')) {
            const input = itemEl.querySelector('.quantity-input');
            let quantity = parseInt(input.value, 10);
            if (e.target.closest('.plus')) {
                quantity++;
            } else if (e.target.closest('.minus')) {
                quantity = Math.max(0, quantity - 1);
            }
            updateCartItemQuantity(itemEl, quantity);
        }
    });
    
    document.getElementById('cart-items-list')?.addEventListener('change', e => {
        const itemEl = e.target.closest('.cart-item');
        if (e.target.matches('.quantity-input')) {
            let quantity = parseInt(e.target.value, 10);
            if (isNaN(quantity) || quantity < 0) {
                quantity = 0;
            }
            updateCartItemQuantity(itemEl, quantity);
        }
    });

    document.getElementById('cart-addons-section')?.addEventListener('click', e => {
        const btn = e.target.closest('.addon-toggle-btn');
        if (!btn) return;
        const addonId = btn.dataset.addonId;
        if (btn.classList.contains('added')) {
            removeAddonProductFromCart(addonId);
        } else {
            addAddonProductToCart(addonId);
        }
    });

    document.getElementById('order-summary-container')?.addEventListener('click', async e => {
        if (e.target.closest('#checkout-btn')) {
            const { total, tyreQuantity } = calculateCartTotals();
            if (tyreQuantity > 0 && tyreQuantity < 2) {
                showNotification('A minimum of 2 tyres is required for delivery.', 'error');
                return;
            }

            let couponDiscount = 0;
            if (state.appliedCoupon) {
                const res = validateCoupon(state.appliedCoupon.code, total, getResolvedHubIdSync(), getCartScope());
                if (res.valid) couponDiscount = res.discount;
            }
            const payableTotal = Math.max(0, total - couponDiscount);
            const servicingCheck = validateServicingMinOrder(state.cart, payableTotal, state.services);
            if (!servicingCheck.valid) {
                showNotification(servicingCheck.message, 'error', 5000);
                return;
            }

            if (state.isLoggedIn) {
                navigate('/order-details');
            } else {
                showNotification("Please log in to continue.", "info");
                const { openAuthModal } = await import('../components/modals/authModal.js');
                openAuthModal(true); // true indicates redirect to checkout after login
            }
        }
    });
}
