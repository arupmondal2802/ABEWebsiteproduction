// Product cards for the "Our Products" storefront (pages/products.js): the full card below for the
// category/"View all" grids, plus a compact tile for the Flipkart-style horizontal shelves.
// Dedicated card for the "Our Products" e-commerce catalog — visually distinct from the
// service-package cards in serviceCard.js (no process-steps checklist; adds a discount ribbon,
// a wishlist toggle, and a proper shop-style price row) while reusing the same proven pricing
// (createPriceDisplay), rating (createStarRatingDisplay) and cart wiring (.add-to-cart-btn /
// .buy-now-btn are handled globally by index.js, same as every other segment) so checkout
// behaves identically to the rest of the site.
import * as state from '../state.js';
import { setAsyncImage, slugify } from '../dom-helpers.js';
import { createStarRatingDisplay, createPriceDisplay } from './serviceCard.js';

const WISHLIST_KEY = 'wishlist';

const getWishlist = () => {
    try {
        const raw = localStorage.getItem(WISHLIST_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
};

const toggleWishlist = (id) => {
    const current = getWishlist();
    const index = current.indexOf(id);
    if (index === -1) current.push(id); else current.splice(index, 1);
    try { localStorage.setItem(WISHLIST_KEY, JSON.stringify(current)); } catch (e) { /* private-mode/quota — wishlist just won't persist */ }
    return index === -1; // true = now wishlisted
};

// Gallery first, then the plain image list. Both are always arrays once state.setServices has
// sanitised them, so an empty galleryUrls ([] is truthy) must not shadow imageUrls — that left a
// product with only "Image URLs" filled in admin with a blank card.
const primaryImageUrl = (service) => {
    const gallery = Array.isArray(service.galleryUrls) ? service.galleryUrls : [];
    const images = Array.isArray(service.imageUrls) ? service.imageUrls : [service.imageUrls];
    return [...gallery, ...images].filter(Boolean)[0] || '';
};

export const createProductSkeletonHTML = () => `
    <article class="product-card product-card-skeleton">
        <div class="skeleton-media"></div>
        <div class="product-card-body">
            <div class="skeleton-line" style="width: 85%; height: 1.2em;"></div>
            <div class="skeleton-line" style="width: 50%;"></div>
            <div class="skeleton-line" style="width: 40%; height: 1.6em; margin-top: 8px;"></div>
            <div class="product-actions">
                <div class="skeleton-line" style="height: 42px; border-radius: 8px;"></div>
                <div class="skeleton-line" style="height: 42px; border-radius: 8px;"></div>
            </div>
        </div>
    </article>
`;

// --- START: Server-Side String Rendering ---
export const createProductCardToString = (service) => {
    const reviews = state.reviews.filter(r => r.serviceId === service.id);
    const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
    const priceInfo = createPriceDisplay(service);
    const url = `/services/${slugify(service.segment)}/${service.slug}`;
    const imageUrl = primaryImageUrl(service);
    const isVideo = imageUrl.toLowerCase().includes('.mp4');

    return `
    <article class="product-card" data-id="${service.id}">
        <div class="product-card-media">
            ${priceInfo.discount > 0 ? `<span class="product-badge product-badge--discount">${priceInfo.discount}% OFF</span>` : ''}
            <button type="button" class="product-wishlist-btn" data-id="${service.id}" aria-label="Add to wishlist" aria-pressed="false"><i class="far fa-heart"></i></button>
            <a href="${url}" data-nav-link>
                ${isVideo
                    ? `<video class="media-img" src="${imageUrl}" loop muted playsinline></video>`
                    : `<img class="media-img" src="${imageUrl}" alt="${service.title}" loading="lazy">`}
            </a>
        </div>
        <div class="product-card-body">
            <h3 class="product-card-title"><a href="${url}" data-nav-link>${service.title}</a></h3>
            ${createStarRatingDisplay(avgRating, reviews.length)}
            <div class="product-price-row">${priceInfo.html}</div>
            <div class="product-actions">
                <button class="add-to-cart-btn" data-id="${service.id}">Add to Cart</button>
                <button class="buy-now-btn" data-id="${service.id}">Buy Now</button>
            </div>
        </div>
    </article>
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Compact shelf tile (Flipkart-style: image, name, price — tap through to the detail page) ---
// No cart buttons here on purpose: shelves are for browsing, the full card grid (category/"View
// all" views) and the detail page handle Add to Cart / Buy Now. Rendered as a string because a
// shelf is dozens of tiles set in one innerHTML pass.
export const createProductTileToString = (service) => {
    const priceInfo = createPriceDisplay(service);
    const url = `/services/${slugify(service.segment)}/${service.slug}`;
    const imageUrl = primaryImageUrl(service);
    const isVideo = imageUrl.toLowerCase().includes('.mp4');

    return `
    <a class="product-tile" href="${url}" data-nav-link data-id="${service.id}">
        <div class="product-tile-media">
            ${isVideo
                ? `<video src="${imageUrl}" loop muted playsinline preload="metadata"></video>`
                : (imageUrl ? `<img src="${imageUrl}" alt="${service.title}" loading="lazy" decoding="async">` : '<i class="fas fa-box-open"></i>')}
        </div>
        <div class="product-tile-title">${service.title}</div>
        <div class="product-tile-price">${priceInfo.html}</div>
    </a>`;
};

export const createProductTileSkeletonHTML = () => `
    <div class="product-tile product-tile-skeleton" aria-hidden="true">
        <div class="product-tile-media skeleton-block"></div>
        <div class="skeleton-line" style="width: 85%;"></div>
        <div class="skeleton-line" style="width: 55%;"></div>
    </div>
`;
// --- END: Compact shelf tile ---


// --- START: Client-Side DOM Card ---
export const createProductCard = (service) => {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.dataset.id = service.id;

    const reviews = state.reviews.filter(r => r.serviceId === service.id);
    const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
    const priceInfo = createPriceDisplay(service);
    const url = `/services/${slugify(service.segment)}/${service.slug}`;
    const imageUrl = primaryImageUrl(service);
    const isVideo = imageUrl.toLowerCase().includes('.mp4');
    const isWishlisted = getWishlist().includes(service.id);

    card.innerHTML = `
        <div class="product-card-media">
            ${priceInfo.discount > 0 ? `<span class="product-badge product-badge--discount">${priceInfo.discount}% OFF</span>` : ''}
            <button type="button" class="product-wishlist-btn ${isWishlisted ? 'active' : ''}" data-id="${service.id}" aria-label="${isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}" aria-pressed="${isWishlisted}">
                <i class="${isWishlisted ? 'fas' : 'far'} fa-heart"></i>
            </button>
            <a href="${url}" data-nav-link>
                ${isVideo
                    ? `<video class="media-img" src="${imageUrl}" loop muted playsinline></video>`
                    : `<img class="media-img" src="" alt="${service.title}" loading="lazy" data-src="${imageUrl}">`}
            </a>
        </div>
        <div class="product-card-body">
            <h3 class="product-card-title"><a href="${url}" data-nav-link>${service.title}</a></h3>
            ${createStarRatingDisplay(avgRating, reviews.length)}
            <div class="product-price-row">${priceInfo.html}</div>
            <div class="product-actions">
                <button class="add-to-cart-btn" data-id="${service.id}">Add to Cart</button>
                <button class="buy-now-btn" data-id="${service.id}">Buy Now</button>
            </div>
        </div>
    `;

    const img = card.querySelector('img[data-src]');
    if (img) setAsyncImage(img, img.dataset.src, '(max-width: 576px) 45vw, (max-width: 992px) 30vw, 260px');

    const wishlistBtn = card.querySelector('.product-wishlist-btn');
    wishlistBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const nowWishlisted = toggleWishlist(service.id);
        wishlistBtn.classList.toggle('active', nowWishlisted);
        wishlistBtn.setAttribute('aria-pressed', String(nowWishlisted));
        wishlistBtn.setAttribute('aria-label', nowWishlisted ? 'Remove from wishlist' : 'Add to wishlist');
        const icon = wishlistBtn.querySelector('i');
        if (icon) icon.className = nowWishlisted ? 'fas fa-heart' : 'far fa-heart';
        wishlistBtn.classList.add('pulse');
        setTimeout(() => wishlistBtn.classList.remove('pulse'), 300);
    });

    return card;
};
// --- END: Client-Side DOM Card ---
