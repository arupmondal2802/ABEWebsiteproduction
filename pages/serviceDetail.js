import * as state from '../state.js';
import { setAsyncImage, slugify, slugToTitle } from '../dom-helpers.js';
import { createStarRatingDisplay, renderReviewsList, processStepsMap } from '../components/serviceCard.js';
import * as api from '../api.js';
import { addToCart } from './cart.js';
import { calculateServicePrice, showNotification, updatePageMetadata, isServicePriceHidden, escapeHtml, isOurProductsService } from '../lib/utils.js';
import { isDentingPaintingSegment, requiresMinServiceOrder } from '../lib/cartRules.js';
import * as analytics from '../analytics.js';
import { buildServiceDetailSeo, renderBreadcrumbsHtml } from '../lib/seo.js';

const WISHLIST_KEY = 'wishlist';
let shareFeedbackTimer = null;

let currentService = null;
let selectedAddons = [];

export const getSelectedAddons = () => selectedAddons;

// --- START: Server-Side String Rendering ---
const createPriceDisplayString = (service) => {
    if (isServicePriceHidden(service)) {
        return { html: '<div class="price-container service-price-locked"><span class="locked-price-label"><i class="fas fa-lock" aria-hidden="true"></i> Verify mobile to view price</span></div>' };
    }
    const { price, isStartingPrice } = calculateServicePrice(service);
    const mrp = service.mrp;

    if (price === 0 && (service.segment?.toLowerCase() === 'car wash' || service.segment?.toLowerCase() === 'car care')) {
        return { html: '<div class="price-container"><span class="offer-price">Select Car for Price</span></div>' };
    }
    if (price === 0) {
        return { html: '<div class="price-container"><span class="offer-price">Price on request</span></div>' };
    }

    const numericPrice = price;
    const numericMrp = mrp ? parseFloat(String(mrp).replace(/[^\d.]/g, '')) : 0;
    
    let priceHtml = '';
    const priceLabel = isStartingPrice ? 'From ' : '';

    if (numericMrp > numericPrice) {
        const discount = Math.round(((numericMrp - numericPrice) / numericMrp) * 100);
        priceHtml = `<div class="price-line">
                    <span class="offer-price">${priceLabel}₹${numericPrice.toLocaleString()}</span>
                    <del class="mrp-price">₹${numericMrp.toLocaleString()}</del>
                    ${discount > 0 ? `<span class="discount">${discount}% OFF</span>` : ''}
                </div>`;
    } else {
        priceHtml = `<div class="price-line"><span class="offer-price">${priceLabel}₹${numericPrice.toLocaleString()}</span></div>`;
    }
    
    return { html: priceHtml };
};


export const renderServiceDetailPageToString = (service, reviewsOverride = null) => {
    // Used for SSR content generation
    currentService = service;
    
    const validGalleryUrls = (service.galleryUrls || []).filter(url => url && typeof url === 'string' && url.trim());
    let potentialUrls = [];
    if (validGalleryUrls.length > 0) {
        potentialUrls = validGalleryUrls;
    } else {
        potentialUrls = Array.isArray(service.imageUrls) ? service.imageUrls : (service.imageUrls ? [service.imageUrls] : []);
    }
    const mediaUrls = (potentialUrls || []).filter(url => url && typeof url === 'string' && url.trim());
    
    const description = service.description || service.tagline || 'Premium car service from A Big Engine.';
    const reviews = Array.isArray(reviewsOverride) ? reviewsOverride : state.reviews.filter(r => r.serviceId === service.id);
    const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
    
    const segSlug = slugify(service.segment || 'services');
    const categoryName = segSlug === 'denting-painting' ? 'Denting & Painting' : slugToTitle(segSlug);
    const breadcrumbsHtml = renderBreadcrumbsHtml([
        { name: 'Home', path: '/' },
        { name: 'Services', path: '/services' },
        { name: categoryName, path: `/services/${segSlug}` },
        { name: service.title, path: `/services/${segSlug}/${service.slug || slugify(service.title)}` },
    ]);
    
    const serviceSegment = service.segment?.toLowerCase();
    const specs = service.specifications ? Object.entries(service.specifications) : [];
    const isFirstMediaVideo = mediaUrls[0] && mediaUrls[0].toLowerCase().includes('.mp4');
    const processSteps = processStepsMap[service.title];

    const availabilityCheckerHtml = `
        <div class="availability-checker" data-id="${service.id}">
            <h4>Check Service Availability</h4>
            <div class="availability-input-group">
                <input type="tel" class="availability-pincode" placeholder="Enter Pincode" maxlength="6" value="">
                <button class="btn availability-check-btn">Check</button>
            </div>
            <div class="availability-result"></div>
        </div>
    `;

    const isBookable = serviceSegment === 'car wash' || serviceSegment === 'car care';
    const priceHidden = isServicePriceHidden(service);
    const actionsHtml = priceHidden ? `
        <div class="product-actions">
            <button type="button" class="buy-now-btn get-prices-btn" data-id="${service.id}">Get Prices</button>
        </div>
    ` : (isBookable ? `
        <div class="product-actions">
            <button class="add-to-cart-btn" data-id="${service.id}">Book Slot</button>
            <button class="buy-now-btn" data-id="${service.id}">Book Now</button>
        </div>
    ` : `
        <div class="product-actions">
            <button class="add-to-cart-btn" data-id="${service.id}">Add to Cart</button>
            <button class="buy-now-btn" data-id="${service.id}">Buy Now</button>
        </div>
    `);

    const segmentNoticeHtml = isDentingPaintingSegment(service.segment)
        ? `<div class="service-detail-notice" role="note">
            <i class="fas fa-truck-pickup" aria-hidden="true"></i>
            <div><strong>Doorstep Pickup &amp; Drop Service:</strong> Denting &amp; Painting is currently carried out at our paint booth via doorstep pickup &amp; drop (not on-site at your doorstep yet — full doorstep service will be launched in the near future). Minimum cart total above ₹1,499 is required to place an order.</div>
        </div>`
        : (requiresMinServiceOrder(service.segment)
            ? `<div class="service-detail-notice" role="note">
                <i class="fas fa-tools" aria-hidden="true"></i>
                <div><strong>Minimum Order Note:</strong> Orders for this service require a cart total above ₹1,499 to check out (only Washing &amp; Detailing and Detailing &amp; Paint Correction have no minimum limit).</div>
            </div>`
            : '');

    const priceBoxHtml = `
        ${availabilityCheckerHtml}
        ${createPriceDisplayString(service).html}
        <p id="car-price-info" class="car-price-info hidden"></p>
        ${service.promoText ? `<p class="promo-text">${service.promoText}</p>` : ''}
        ${actionsHtml}
        ${segmentNoticeHtml}
    `;

    return `
        <div class="service-detail-breadcrumbs-wrap">
            ${breadcrumbsHtml}
        </div>
        <div class="service-detail-page-layout">
            <div class="service-detail-gallery">
                <div class="service-detail-main-image">
                    ${isFirstMediaVideo 
                        ? `<video src="${mediaUrls[0]}" controls autoplay loop muted playsinline></video>`
                        : `<img src="${mediaUrls[0]}" alt="${service.title}">`
                    }
                </div>
                <div class="service-detail-thumbnails">
                    ${mediaUrls.map((url, index) => {
                        const isVideoThumb = url.toLowerCase().includes('.mp4');
                        return `
                            <div class="service-detail-thumb ${index === 0 ? 'active' : ''}" data-url="${url}" data-type="${isVideoThumb ? 'video' : 'image'}" role="button" tabindex="0" aria-label="View image ${index + 1}">
                                ${isVideoThumb 
                                    ? `<video src="${url}" muted playsinline></video>`
                                    : `<img src="${url}" alt="Thumbnail ${index + 1}">`
                                }
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
            <div class="service-detail-info">
                 <div class="service-detail-header">
                    <h1>${service.title}</h1>
                    <div class="actions">
                        <button type="button" class="action-btn-icon wishlist-detail-btn" data-id="${escapeHtml(service.id)}" aria-label="Add to wishlist" aria-pressed="false" title="Add to wishlist"><i class="far fa-heart" aria-hidden="true"></i></button>
                        <button type="button" id="share-service-btn" class="share-service-btn" data-share-service data-share-title="${escapeHtml(service.title)}" data-share-kind="${isOurProductsService(service) ? 'product' : 'service'}" aria-label="Share this ${isOurProductsService(service) ? 'product' : 'service'} with friends"><i class="fas fa-share-alt" aria-hidden="true"></i><span>Share</span></button>
                    </div>
                </div>
                ${createStarRatingDisplay(avgRating, reviews.length, 'full')}
                <p class="short-description">${description}</p>
                <div class="service-detail-price-box">${priceBoxHtml}</div>
                <div class="addons-section"></div>
                <div class="tyre-card-tabs service-detail-tabs">
                    ${!processSteps ? `<button class="tab-button active" data-tab="features">What's Included</button>` : ''}
                    ${specs.length > 0 ? `<button class="tab-button ${processSteps ? 'active' : ''}" data-tab="specifications">Specifications</button>` : ''}
                    <button class="tab-button" data-tab="reviews">Reviews (${reviews.length})</button>
                </div>
                <div class="service-detail-tab-content">
                     ${!processSteps ? `
                     <div class="tab-pane active" data-tab-content="features">
                        <h4>What this service includes:</h4>
                        <ul class="features">
                            ${(service.includedFeatures || []).map(f => `<li>${f.name}</li>`).join('')}
                        </ul>
                    </div>` : ''}
                    ${specs.length > 0 ? `
                    <div class="tab-pane ${processSteps ? 'active' : 'hidden'}" data-tab-content="specifications">
                        ${specs.map(([key, value]) => `
                            <div class="spec-row">
                                <span class="spec-key">${key}</span>
                                <span class="spec-value">${value}</span>
                            </div>
                        `).join('')}
                    </div>` : ''}
                    <div class="tab-pane hidden" data-tab-content="reviews">
                        ${renderReviewsList(reviews)}
                    </div>
                </div>
            </div>
        </div>
        ${processSteps ? `
        <div class="step-by-step-process">
            <h2>Our ${service.title} Process</h2>
            <div class="timeline-container">
            ${processSteps.map((step, index) => `
                <div class="timeline-item">
                    <div class="timeline-marker">${index + 1}</div>
                    <div class="timeline-content">
                        ${step.imageUrl ? `<img src="${step.imageUrl}" alt="${step.title}" class="timeline-image">` : ''}
                        <div class="timeline-text">
                            <h3>${step.title}</h3>
                            <p>${step.description}</p>
                        </div>
                    </div>
                </div>
            `).join('')}
            </div>
        </div>
        ` : ''}
    `;
};
// --- END: Server-Side String Rendering ---

const renderServiceDetailSkeleton = () => {
    return `
        <div class="service-detail-page-layout service-detail-skeleton">
            <div class="service-detail-gallery">
                <div class="skeleton-media" style="aspect-ratio: 1/1; border-radius: 12px;"></div>
                <div class="service-detail-thumbnails" style="margin-top: 15px;">
                     ${Array(4).fill('<div class="skeleton-media" style="aspect-ratio: 1/1; border-radius: 8px;"></div>').join('')}
                </div>
            </div>
            <div class="service-detail-info">
                <div class="skeleton-line" style="height: 40px; width: 80%; margin-bottom: 20px;"></div>
                <div class="skeleton-line" style="height: 20px; width: 40%; margin-bottom: 20px;"></div>
                <div class="skeleton-line" style="height: 100px; width: 100%; margin-bottom: 20px;"></div>
                <div class="skeleton-line" style="height: 200px; width: 100%;"></div>
            </div>
        </div>
    `;
};

// --- START: Client-Side Initialization & Interactivity ---

const calculateDisplayPrice = () => {
    if (!currentService) return { total: 0, isStarting: false, base: 0 };
    const { price: basePrice, isStartingPrice } = calculateServicePrice(currentService);
    const addonsPrice = selectedAddons.reduce((sum, addon) => sum + (parseFloat(addon.price) || 0), 0);
    return { total: basePrice + addonsPrice, isStarting: isStartingPrice, base: basePrice };
};

const updatePriceDisplay = () => {
    const priceBox = document.querySelector('.service-detail-price-box');
    if (!priceBox || !currentService) return;

    if (isServicePriceHidden(currentService)) {
        const carPriceInfo = document.getElementById('car-price-info');
        if (carPriceInfo) carPriceInfo.classList.add('hidden');
        return;
    }

    const { total, isStarting, base } = calculateDisplayPrice();
    const mrp = currentService.mrp ? parseFloat(String(currentService.mrp).replace(/[^\d.]/g, '')) : 0;
    
    let priceHtml = '';
    const priceLabel = isStarting ? 'From ' : '';
    
    if (mrp > base) {
        const discount = Math.round(((mrp - base) / mrp) * 100);
        priceHtml = `<div class="price-line">
            <span class="offer-price">${priceLabel}₹${total.toLocaleString()}</span>
            <del class="mrp-price">₹${(mrp + (total - base)).toLocaleString()}</del>
            ${discount > 0 ? `<span class="discount">${discount}% OFF</span>` : ''}
        </div>`;
    } else {
        priceHtml = `<div class="price-line"><span class="offer-price">${priceLabel}₹${total.toLocaleString()}</span></div>`;
    }

    const priceLineEl = priceBox.querySelector('.price-line');
    if (priceLineEl) priceLineEl.outerHTML = priceHtml;

    const carPriceInfo = document.getElementById('car-price-info');
    if (carPriceInfo) {
        const selectedCarInfo = state.getActiveCarInfo();
        const selectedVariant = selectedCarInfo?.selectedVariant;
        const serviceSegment = currentService.segment?.toLowerCase();
        if ((serviceSegment === 'car wash' || serviceSegment === 'car care') && selectedVariant) {
            carPriceInfo.textContent = `Price based on your ${selectedVariant.tag || ''} vehicle.`;
            carPriceInfo.classList.remove('hidden');
        } else {
            carPriceInfo.classList.add('hidden');
        }
    }
};

const renderAddons = () => {
    const addonsContainer = document.querySelector('.addons-section');
    if (!addonsContainer) return;

    const service = currentService;
    if (isServicePriceHidden(service)) {
        addonsContainer.innerHTML = '';
        return;
    }
    const serviceSegment = service.segment?.toLowerCase();
    const isDynamicPriceService = serviceSegment === 'car wash' || serviceSegment === 'car care';
    const selectedCarInfo = state.getActiveCarInfo();
    const carIsSelected = !!selectedCarInfo?.selectedVariant;
    const carSize = carIsSelected ? selectedCarInfo.selectedVariant.tag?.toLowerCase().trim() : null;

    if ((service.addons || []).length > 0 && (carIsSelected || !isDynamicPriceService)) {
        addonsContainer.innerHTML = `
            <h4>Optional Add-ons</h4>
            ${(service.addons).map(serviceAddon => {
                const fullAddon = state.addons.find(a => a.title === serviceAddon.name);
                if (!fullAddon) return '';

                let addonPrice = parseFloat(serviceAddon.price) || 0;
                let priceText = `+ ₹${addonPrice}`;

                if (fullAddon.sizePricing && Object.keys(fullAddon.sizePricing).length > 0) {
                    if (carSize) {
                        const sizeKey = Object.keys(fullAddon.sizePricing).find(k => k.trim().toLowerCase() === carSize);
                        if (sizeKey) addonPrice = fullAddon.sizePricing[sizeKey];
                        priceText = `+ ₹${addonPrice}`;
                    } else {
                        const prices = Object.values(fullAddon.sizePricing).map(p => parseFloat(p)).filter(p => !isNaN(p) && p > 0);
                        if(prices.length > 0) {
                            addonPrice = Math.min(...prices);
                            priceText = `From + ₹${addonPrice}`;
                        }
                    }
                }
                
                return `
                    <label class="addon-item" for="addon-${slugify(fullAddon.title)}">
                        <img src="${fullAddon.imageUrl || ''}" alt="${fullAddon.title}" class="addon-item-thumb">
                        <div class="addon-item-details">
                            <h5>${fullAddon.title}</h5>
                            <p>${fullAddon.description || ''}</p>
                        </div>
                        <div class="addon-item-action">
                            <span class="addon-item-price">${priceText}</span>
                            <input type="checkbox" id="addon-${slugify(fullAddon.title)}" data-addon-name="${fullAddon.title}" data-addon-price="${addonPrice}">
                        </div>
                    </label>
                `;
            }).join('')}
        `;
    } else {
        addonsContainer.innerHTML = '';
    }
};

const setShareButtonFeedback = (buttonEl, labelText) => {
    if (!buttonEl) return;
    if (shareFeedbackTimer) {
        clearTimeout(shareFeedbackTimer);
        shareFeedbackTimer = null;
    }

    const icon = buttonEl.querySelector('i');
    const textSpan = buttonEl.querySelector('span');
    if (icon) icon.className = 'fas fa-check';
    if (textSpan) textSpan.textContent = labelText;
    buttonEl.classList.add('is-copied');

    shareFeedbackTimer = setTimeout(() => {
        if (icon) icon.className = 'fas fa-share-alt';
        if (textSpan) textSpan.textContent = 'Share';
        buttonEl.classList.remove('is-copied');
        shareFeedbackTimer = null;
    }, 2200);
};

const copyShareLink = async (url) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(url);
            return true;
        } catch {
            // Fall through to execCommand fallback for restricted iframe / HTTP contexts
        }
    }

    if (typeof document === 'undefined' || !document.body) return false;

    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    try {
        textarea.focus({ preventScroll: true });
        textarea.select();
        textarea.setSelectionRange(0, url.length);
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        textarea.remove();
    }
};

const handleShare = async (buttonEl = document.getElementById('share-service-btn')) => {
    const title = currentService?.title
        || buttonEl?.dataset?.shareTitle
        || document.querySelector('.service-detail-header h1')?.textContent?.trim()
        || document.title;
    const isProduct = currentService
        ? isOurProductsService(currentService)
        : buttonEl?.dataset?.shareKind === 'product';
    const shareUrl = `${window.location.origin}${window.location.pathname}`;
    const tagline = currentService?.tagline ? ` — ${currentService.tagline}` : '';
    const shareText = isProduct
        ? `Check out ${title} on A Big Engine!${tagline}`
        : `Check out ${title} doorstep service from A Big Engine!${tagline}`;

    const shareData = {
        title: `${title} | A Big Engine`,
        text: shareText,
        url: shareUrl
    };

    const canUseWebShare = typeof navigator !== 'undefined'
        && typeof navigator.share === 'function'
        && (typeof navigator.canShare !== 'function' || navigator.canShare(shareData));

    if (canUseWebShare) {
        try {
            await navigator.share(shareData);
            analytics.trackShare(currentService, 'web_share');
            setShareButtonFeedback(buttonEl, 'Shared!');
            return;
        } catch (err) {
            if (err && err.name === 'AbortError') {
                return;
            }
            // Non-abort failures (e.g., iframe Permissions-Policy NotAllowedError): fall back cleanly to clipboard copy
        }
    }

    const copied = await copyShareLink(shareUrl);
    if (copied) {
        analytics.trackShare(currentService, 'clipboard');
        setShareButtonFeedback(buttonEl, 'Copied!');
        showNotification('Link copied to clipboard! Share it with friends.', 'success');
    } else {
        showNotification('Could not copy automatically. Please copy the URL from your browser.', 'error');
    }
};

const getWishlistIds = () => {
    try {
        const raw = localStorage.getItem(WISHLIST_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const syncDetailWishlistButton = (btn, serviceId) => {
    if (!btn || !serviceId) return;
    const isWishlisted = getWishlistIds().includes(serviceId);
    btn.classList.toggle('is-wishlisted', isWishlisted);
    btn.setAttribute('aria-pressed', String(isWishlisted));
    btn.setAttribute('aria-label', isWishlisted ? 'Remove from wishlist' : 'Add to wishlist');
    btn.setAttribute('title', isWishlisted ? 'Remove from wishlist' : 'Add to wishlist');
    const icon = btn.querySelector('i');
    if (icon) icon.className = isWishlisted ? 'fas fa-heart' : 'far fa-heart';
};

const toggleDetailWishlist = (btn, serviceId) => {
    if (!serviceId) return;
    const list = getWishlistIds();
    const idx = list.indexOf(serviceId);
    if (idx === -1) list.push(serviceId);
    else list.splice(idx, 1);
    try {
        localStorage.setItem(WISHLIST_KEY, JSON.stringify(list));
    } catch {
        // Ignore storage errors in private browsing
    }
    syncDetailWishlistButton(btn, serviceId);
    showNotification(idx === -1 ? 'Added to your wishlist.' : 'Removed from your wishlist.', 'info');
};

const attachServiceDetailListeners = () => {
    const container = document.getElementById('service-detail-page-content');
    if (!container) return;
    
    const mainMediaContainer = container.querySelector('.service-detail-main-image');
    const thumbnails = container.querySelectorAll('.service-detail-thumb');
    
    thumbnails.forEach(thumb => {
        const thumbClickHandler = () => {
            if (thumb.classList.contains('active')) return;
            
            thumbnails.forEach(t => t.classList.remove('active'));
            thumb.classList.add('active');
            
            const url = thumb.dataset.url;
            const type = thumb.dataset.type;
            
            if (type === 'video') {
                mainMediaContainer.innerHTML = `<video src="${url}" controls autoplay loop muted playsinline></video>`;
            } else {
                mainMediaContainer.innerHTML = `<img src="" alt="${currentService.title}">`;
                setAsyncImage(mainMediaContainer.querySelector('img'), url, '(max-width: 840px) 90vw, 45vw');
            }
        };

        thumb.addEventListener('click', thumbClickHandler);
        thumb.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                thumbClickHandler();
            }
        });
    });

    const tabs = container.querySelectorAll('.service-detail-tabs .tab-button');
    const panes = container.querySelectorAll('.service-detail-tab-content .tab-pane');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            if (tab.classList.contains('active')) return;
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            panes.forEach(pane => {
                pane.classList.toggle('hidden', pane.dataset.tabContent !== tab.dataset.tab);
                pane.classList.toggle('active', pane.dataset.tabContent === tab.dataset.tab);
            });
        });
    });

    const addonsContainer = container.querySelector('.addons-section');
    addonsContainer?.addEventListener('change', (e) => {
        if (e.target.matches('input[type="checkbox"]')) {
            const checkbox = e.target;
            const addonName = checkbox.dataset.addonName;
            const addonPrice = parseFloat(checkbox.dataset.addonPrice);
            if (checkbox.checked) {
                selectedAddons.push({ name: addonName, price: addonPrice });
                checkbox.closest('.addon-item').classList.add('selected');
            } else {
                selectedAddons = selectedAddons.filter(addon => addon.name !== addonName);
                checkbox.closest('.addon-item').classList.remove('selected');
            }
            updatePriceDisplay();
        }
    });

    const shareBtn = document.getElementById('share-service-btn');
    shareBtn?.addEventListener('click', () => handleShare(shareBtn));

    const wishlistBtn = container.querySelector('.wishlist-detail-btn');
    if (wishlistBtn) {
        const targetId = currentService?.id || wishlistBtn.dataset.id;
        syncDetailWishlistButton(wishlistBtn, targetId);
        wishlistBtn.addEventListener('click', () => toggleDetailWishlist(wishlistBtn, targetId));
    }

    // After all listeners are attached, trigger image loading for visible components
    container.querySelectorAll('.service-detail-thumb img').forEach(img => {
        setAsyncImage(img, img.closest('.service-detail-thumb').dataset.url, '80px');
    });
    
    const mainImg = mainMediaContainer.querySelector('img');
    if (mainImg) {
        const activeThumb = container.querySelector('.service-detail-thumb.active');
        if (activeThumb) setAsyncImage(mainImg, activeThumb.dataset.url, '(max-width: 840px) 90vw, 45vw');
    }
};

export const initializeServiceDetailPage = async (segmentSlug, serviceSlug) => {
    const container = document.getElementById('service-detail-page-content');
    if (!container) return;

    // Enhanced Finder Strategy:
    // 1. Try strict match: Segment slug (from URL) AND service slug (from URL) match.
    // 2. Fallback match: Only service slug matches (handles cases where category URL might slightly mismatch DB category).
    const findService = () => {
        let found = state.services.find(s => slugify(s.segment) === segmentSlug && s.slug === serviceSlug);
        if (!found) {
            found = state.services.find(s => s.slug === serviceSlug);
        }
        return found;
    };

    let service = findService();

    if (!service) {
        // Always render Skeleton first if service isn't immediately available
        if (!container.querySelector('.service-detail-page-layout')) {
             container.innerHTML = renderServiceDetailSkeleton();
        }

        // Progressive Retry Logic:
        // We retry more aggressively and for longer to handle cold starts or slow networks.
        // Total wait time can be around 10-12 seconds if needed, but breaks early on success.
        const maxRetries = 10;
        
        for (let i = 0; i < maxRetries; i++) {
            try {
                // Strategy: 
                // 1. If state is empty, fetch EVERYTHING.
                // 2. If state has items but ours is missing, try fetching specifically for this category.
                // 3. If both failed, wait and retry.
                
                if (state.services.length === 0) {
                    const allServices = await api.fetchAllServices();
                    state.setServices(allServices);
                } else {
                    // If we have some services but not this one, maybe we only loaded a different category?
                    // Try fetching specifically for this category slug.
                    const categoryName = slugToTitle(segmentSlug);
                    if (categoryName) {
                         const catServices = await api.fetchServicesByCategory(categoryName);
                         state.setServices(catServices);
                    }
                }

                service = findService();
                if (service) break; // Found it!
                
            } catch (e) {
                console.warn(`Service load retry ${i + 1}/${maxRetries} failed:`, e);
            }
            
            // Wait before next retry. 
            // We use a static delay here rather than exponential to keep polling steady.
            if (i < maxRetries - 1) await new Promise(r => setTimeout(r, 1000));
        }
    }
    
    if (service) {
        // Success: Render the page
        container.innerHTML = renderServiceDetailPageToString(service);
        
        currentService = service;
        selectedAddons = [];

        renderAddons();
        updatePriceDisplay();
        attachServiceDetailListeners();
        const serviceReviews = state.reviews.filter(r => r.serviceId === service.id);
        const seo = buildServiceDetailSeo(service, serviceReviews, window.location.origin);
        updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);
        analytics.trackViewItem(service);
        
    } else {
        // Failure: Show enhanced error state with retry button
        container.innerHTML = `
            <main class="service-page-container">
                <div class="empty-state-view">
                    <i class="fas fa-search" style="font-size: 48px; color: var(--text-muted); margin-bottom: 20px;"></i>
                    <h3>Service Not Found</h3>
                    <p>We couldn't locate this service. It may have been moved, or the link is incorrect.</p>
                    <button onclick="window.location.reload()" class="btn" style="margin-bottom: 10px;">Retry Loading</button>
                    <br>
                    <a href="/services" data-nav-link class="text-btn">Browse All Services</a>
                </div>
            </main>
        `;
    }
};