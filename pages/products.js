import { createProductCard, createProductTileToString, createProductTileSkeletonHTML } from '../components/productCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { slugify } from '../dom-helpers.js';
import { updatePageMetadata, calculateServicePrice, showNotification } from '../lib/utils.js';
import { getEligibleCoupons } from '../lib/coupons.js';
import * as analytics from '../analytics.js';
import { getRouteSeoConfig } from '../lib/seo.js';

const SEGMENT = 'Our Products';
const STORE_PATH = '/services/our-products';
const PAGE_SIZE = 12;
const SHELF_SIZE = 12;
const HERO_INTERVAL_MS = 5000;
const DATA_TTL_MS = 60 * 1000; // re-fetch the catalog if the page is revisited after this long

// The Flipkart-style storefront: hero banner carousel, category icon strip, offers (coupons),
// "Top Deals" + per-category shelves with promo banners between them. Everything is admin-driven —
// categories from Admin → Product Categories, banners from Admin → Banners (placements
// "products-hero" / "products-promo"), offers from Admin → Coupons (Products Only / All Orders),
// discounts from each product's MRP vs price. The URL is the source of truth for what's shown:
//   /services/our-products                 shelves (home)
//   /services/our-products?category=<slug> one category as a grid
//   /services/our-products?view=deals      every discounted product, best discount first
//   /services/our-products?view=all        every product
// Category/view links are handled in-page (see bindStoreEvents) so switching doesn't replay the
// site's full page transition; browser Back/Forward goes through router.js and re-reads the URL.

// Catalog was briefly a "Coming Soon" placeholder (matching Spare Parts) while merchandising
// finished. Kept so it can be switched back: point router.js's 'our-products' case at this instead
// of initializeProductsPage.
export const renderProductsComingSoonPage = () => {
    const container = document.getElementById('our-products-content');
    if (!container) return;

    const seo = getRouteSeoConfig(STORE_PATH, window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    container.innerHTML = `
        <div class="empty-state-view" style="padding-top: 50px;">
            <i class="fas fa-bag-shopping"></i>
            <h3>Our Products are Coming Soon!</h3>
            <p>We're carefully selecting a range of high-quality accessories and essentials to enhance your driving experience.<br>Check back soon!</p>
            <a href="/services" data-nav-link class="btn">Explore Other Services</a>
        </div>
    `;
};

// Page-local (not shared state.js) — this storefront's view/sort/reveal state doesn't need to
// survive navigating away, and keeping it local avoids adding another entry to the site-wide
// pagination system (whose Prev/Next buttons have no working click handler anywhere).
let allProducts = [];
let categories = []; // active categories that have at least one product, in admin order
let loadedAt = 0;
let currentSort = 'featured';
let visibleCount = PAGE_SIZE;
let heroTimer = null;

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const isProduct = (service) => service.segment?.trim().toLowerCase() === SEGMENT.toLowerCase();
const priceOf = (product) => calculateServicePrice(product).price;
const discountOf = (product) => {
    const { price, mrp } = calculateServicePrice(product);
    return price > 0 && mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
};

const sortProducts = (products, sort) => {
    if (sort === 'featured') return products;
    const withPrice = products.map(p => ({ p, price: priceOf(p) }));
    switch (sort) {
        case 'price-asc': withPrice.sort((a, b) => a.price - b.price); break;
        case 'price-desc': withPrice.sort((a, b) => b.price - a.price); break;
        case 'name-asc': withPrice.sort((a, b) => a.p.title.localeCompare(b.p.title)); break;
        default: break;
    }
    return withPrice.map(x => x.p);
};

const dealsList = () => allProducts
    .map(p => ({ p, discount: discountOf(p) }))
    .filter(x => x.discount > 0)
    .sort((a, b) => b.discount - a.discount)
    .map(x => x.p);

const productsIn = (category) => allProducts.filter(p => p.productCategoryId === category.id);

const categorySlug = (category) => slugify(category.name) || String(category.id);
const categoryHref = (category) => `${STORE_PATH}?category=${encodeURIComponent(categorySlug(category))}`;

const readView = () => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    if (view === 'deals') return { kind: 'deals' };
    if (view === 'all') return { kind: 'all' };
    const slug = params.get('category');
    if (slug) {
        const category = categories.find(c => categorySlug(c) === slug);
        if (category) return { kind: 'category', category };
    }
    return { kind: 'home' };
};

const viewTitle = (view) => view.kind === 'deals' ? 'Top Deals' : view.kind === 'category' ? view.category.name : 'All Products';

const listFor = (view) => {
    if (view.kind === 'deals') return dealsList();
    if (view.kind === 'category') return productsIn(view.category);
    return allProducts;
};

// ── Data ─────────────────────────────────────────────────────────────────────

const loadStoreData = async () => {
    const [servicesResult, categoriesResult, bannersResult, couponsResult] = await Promise.allSettled([
        api.fetchServicesByCategory(SEGMENT),
        api.fetchProductCategories(),
        // Homepage data / coupons normally arrive in the background after first load; if this page
        // was opened directly they may not be here yet, so fetch just what's missing.
        state.banners.length === 0 && !state.homepageDataLoaded ? api.fetchHomepageData() : null,
        state.coupons.length === 0 ? api.fetchCoupons() : null,
    ]);

    // Products are essential; banners, coupons and categories are enhancements that degrade quietly.
    if (servicesResult.status === 'rejected') throw servicesResult.reason;

    // state.setServices only ever appends ids it hasn't seen, so an admin edit (or delete) made
    // earlier in this same browser session would otherwise never show up here. Drop this segment's
    // cached copies first so the fresh fetch wins.
    state.services.splice(0, state.services.length, ...state.services.filter(s => !isProduct(s)));
    state.setServices(servicesResult.value);
    allProducts = state.services.filter(isProduct);

    if (bannersResult.status === 'fulfilled' && bannersResult.value) state.setBanners(bannersResult.value.banners);
    if (couponsResult.status === 'fulfilled' && couponsResult.value) state.setCoupons(couponsResult.value);

    const allCategories = categoriesResult.status === 'fulfilled' ? categoriesResult.value : [];
    const categoryIdsInUse = new Set(allProducts.map(p => p.productCategoryId));
    categories = allCategories.filter(c => c.status === 'active' && categoryIdsInUse.has(c.id));

    loadedAt = Date.now();
};

// ── Rendering: pieces ────────────────────────────────────────────────────────

const activeBanners = (placement) => (state.banners || []).filter(b => b && b.status === 'active' && b.placement === placement && b.imageUrl);

const bannerFit = (banner) => banner.scaling === 'contain' || banner.scaling === 'fit' ? 'contain' : (banner.scaling === 'fill' ? 'fill' : 'cover');

// Internal links go through the SPA router (data-nav-link); external ones open a new tab.
// Anything else (e.g. a stray "javascript:" value) is rendered as a plain, non-clickable banner.
const bannerWrapper = (banner) => {
    const link = (banner.linkUrl || '').trim();
    if (link.startsWith('/') && !link.startsWith('//')) return { tag: 'a', attrs: `href="${esc(link)}" data-nav-link` };
    if (/^https?:\/\//i.test(link)) return { tag: 'a', attrs: `href="${esc(link)}" target="_blank" rel="noopener noreferrer"` };
    return { tag: 'div', attrs: '' };
};

const heroHtml = () => {
    const banners = activeBanners('products-hero');
    if (banners.length === 0) {
        return `
            <section class="products-intro">
                <h1>Car Care Products &amp; Accessories in Krishnanagar &amp; Nadia</h1>
                <p>Genuine pH-neutral shampoos, waxes, microfiber towels &amp; automotive essentials delivered to your doorstep across Nadia.</p>
            </section>`;
    }
    const slides = banners.map((banner, i) => {
        const { tag, attrs } = bannerWrapper(banner);
        return `<${tag} class="products-hero-slide" ${attrs}>
            <img src="${esc(banner.imageUrl)}" alt="${esc(banner.title || 'Offer')}" style="object-fit: ${bannerFit(banner)};" decoding="async" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>
        </${tag}>`;
    }).join('');
    const controls = banners.length > 1 ? `
        <button type="button" class="products-hero-arrow prev" aria-label="Previous banner"><i class="fas fa-chevron-left"></i></button>
        <button type="button" class="products-hero-arrow next" aria-label="Next banner"><i class="fas fa-chevron-right"></i></button>
        <div class="products-hero-dots">
            ${banners.map((_, i) => `<button type="button" class="products-hero-dot ${i === 0 ? 'active' : ''}" data-index="${i}" aria-label="Show banner ${i + 1}"></button>`).join('')}
        </div>` : '';
    return `
        <h1 class="sr-only">Car Care Products &amp; Accessories in Krishnanagar &amp; Nadia</h1>
        <section class="products-hero-carousel" aria-label="Featured offers">
            <div class="products-hero-track">${slides}</div>
            ${controls}
        </section>`;
};

const categoryStripHtml = (view) => {
    if (categories.length === 0) return '';
    const item = (href, label, iconHtml, active) => `
        <a class="products-category-item ${active ? 'active' : ''}" href="${href}" data-store-link ${active ? 'aria-current="page"' : ''}>
            <span class="products-category-icon">${iconHtml}</span>
            <span class="products-category-label">${esc(label)}</span>
        </a>`;
    const chips = [item(STORE_PATH, 'All', '<i class="fas fa-store"></i>', view.kind === 'home' || view.kind === 'all')];
    if (dealsList().length > 0) chips.push(item(`${STORE_PATH}?view=deals`, 'Top Deals', '<i class="fas fa-tags"></i>', view.kind === 'deals'));
    categories.forEach(c => {
        const icon = c.imageUrl ? `<img src="${esc(c.imageUrl)}" alt="" loading="lazy">` : '<i class="fas fa-box"></i>';
        chips.push(item(categoryHref(c), c.name, icon, view.kind === 'category' && view.category.id === c.id));
    });
    // Not a <nav>: index.css styles every bare `nav` element as the fixed glass site header.
    return `<div class="products-category-strip" role="navigation" aria-label="Product categories">${chips.join('')}</div>`;
};

const couponSummary = (coupon) => {
    const value = Number(coupon.value);
    const off = coupon.type === 'percentage' ? `${value}% off` : `₹${value} off`;
    const cap = coupon.type === 'percentage' && Number(coupon.maxDiscount) > 0 ? ` up to ₹${Number(coupon.maxDiscount)}` : '';
    const min = Number(coupon.minOrder) > 0 ? ` on orders above ₹${Number(coupon.minOrder)}` : '';
    return `${off}${cap}${min}`;
};

const offersHtml = () => {
    // Coupons a product order can actually redeem: "Products Only" and "All Orders" ones.
    const coupons = getEligibleCoupons(null, 'products');
    if (coupons.length === 0) return '';
    return `
        <section class="products-offers" aria-label="Offers">
            <div class="products-offers-title"><i class="fas fa-percent"></i> Offers for you</div>
            <div class="products-offers-track">
                ${coupons.map(c => `
                    <button type="button" class="products-offer-chip" data-copy-code="${esc(c.code)}">
                        <span class="products-offer-code">${esc(c.code)}</span>
                        <span class="products-offer-text">${esc(couponSummary(c))}</span>
                        <span class="products-offer-cta">Tap to copy code</span>
                    </button>`).join('')}
            </div>
        </section>`;
};

const shelfSubtitle = (products) => {
    const best = Math.max(0, ...products.map(discountOf));
    if (best > 0) return `Up to ${best}% off`;
    const prices = products.map(priceOf).filter(p => p > 0);
    return prices.length > 0 ? `From ₹${Math.min(...prices).toLocaleString()}` : '';
};

const shelfHtml = (title, href, products) => {
    const subtitle = shelfSubtitle(products);
    return `
        <section class="product-shelf">
            <div class="product-shelf-header">
                <div>
                    <h2>${esc(title)}</h2>
                    ${subtitle ? `<p>${subtitle}</p>` : ''}
                </div>
                <a class="product-shelf-viewall" href="${href}" data-store-link>View all <i class="fas fa-arrow-right"></i></a>
            </div>
            <div class="product-shelf-body">
                <button type="button" class="product-shelf-arrow prev" aria-label="Scroll left"><i class="fas fa-chevron-left"></i></button>
                <div class="product-shelf-track">${products.slice(0, SHELF_SIZE).map(createProductTileToString).join('')}</div>
                <button type="button" class="product-shelf-arrow next" aria-label="Scroll right"><i class="fas fa-chevron-right"></i></button>
            </div>
        </section>`;
};

const promoHtml = () => {
    const banners = activeBanners('products-promo');
    if (banners.length === 0) return '';
    return `
        <section class="products-promo-grid" aria-label="Promotions">
            ${banners.map(banner => {
                const { tag, attrs } = bannerWrapper(banner);
                return `<${tag} class="products-promo-item" ${attrs}>
                    <img src="${esc(banner.imageUrl)}" alt="${esc(banner.title || 'Promotion')}" style="object-fit: ${bannerFit(banner)};" loading="lazy" decoding="async">
                </${tag}>`;
            }).join('')}
        </section>`;
};

const shelvesHtml = () => {
    const shelves = [];
    const deals = dealsList();
    if (deals.length > 0) shelves.push(shelfHtml('Top Deals', `${STORE_PATH}?view=deals`, deals));
    categories.forEach(c => shelves.push(shelfHtml(c.name, categoryHref(c), productsIn(c))));

    // Products whose category was removed/hidden — or every product, if no categories exist yet —
    // still need a home on the page.
    const shownCategoryIds = new Set(categories.map(c => c.id));
    const uncategorized = allProducts.filter(p => !shownCategoryIds.has(p.productCategoryId));
    if (uncategorized.length > 0) shelves.push(shelfHtml(categories.length > 0 ? 'More Products' : 'All Products', `${STORE_PATH}?view=all`, uncategorized));

    // Promo banners sit after the first shelf, like a mid-page ad slot.
    const promo = promoHtml();
    if (promo) shelves.splice(Math.min(1, shelves.length), 0, promo);
    return shelves.join('');
};

const listingShellHtml = (view) => `
    <div class="products-listing-head">
        <a class="products-back-link" href="${STORE_PATH}" data-store-link><i class="fas fa-arrow-left"></i> Back to store</a>
        <h1 class="products-listing-title">${esc(viewTitle(view))}</h1>
    </div>
    <div class="products-toolbar">
        <span id="products-result-count" class="products-result-count"></span>
        <div class="products-sort">
            <label for="products-sort-select">Sort by</label>
            <select id="products-sort-select" class="form-group-input">
                <option value="featured">${view.kind === 'deals' ? 'Biggest discount' : 'Featured'}</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="name-asc">Name: A-Z</option>
            </select>
        </div>
    </div>
    <div class="products-grid"></div>
    <div class="products-load-more-wrap">
        <button type="button" id="products-load-more-btn" class="btn products-load-more-btn hidden">Load More Products</button>
    </div>
`;

const storeSkeletonHtml = () => `
    <div class="container products-store">
        <div class="products-hero-carousel skeleton-block"></div>
        <div class="products-category-strip">
            ${Array(7).fill('<div class="products-category-item"><span class="products-category-icon skeleton-block"></span><span class="skeleton-line" style="width: 48px;"></span></div>').join('')}
        </div>
        <section class="product-shelf">
            <div class="product-shelf-header"><div class="skeleton-line" style="width: 160px; height: 1.4em;"></div></div>
            <div class="product-shelf-track">${Array(6).fill(createProductTileSkeletonHTML()).join('')}</div>
        </section>
    </div>
`;

// ── Rendering: page ──────────────────────────────────────────────────────────

const stopHeroCarousel = () => {
    if (heroTimer) clearInterval(heroTimer);
    heroTimer = null;
};

// Native scroll-snap does the swiping (so touch works for free); this only adds auto-advance,
// arrows and dot sync on top.
const startHeroCarousel = (root) => {
    const track = root?.querySelector('.products-hero-track');
    const dots = [...(root?.querySelectorAll('.products-hero-dot') || [])];
    const count = dots.length;
    if (!track || count < 2) return;

    let index = 0;
    const goTo = (target) => {
        index = (target + count) % count;
        track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' });
    };
    const start = () => {
        stopHeroCarousel();
        heroTimer = setInterval(() => goTo(index + 1), HERO_INTERVAL_MS);
    };

    track.addEventListener('scroll', () => {
        const current = Math.round(track.scrollLeft / (track.clientWidth || 1));
        index = current;
        dots.forEach((dot, i) => dot.classList.toggle('active', i === current));
    }, { passive: true });

    root.querySelector('.prev')?.addEventListener('click', () => { goTo(index - 1); start(); });
    root.querySelector('.next')?.addEventListener('click', () => { goTo(index + 1); start(); });
    dots.forEach(dot => dot.addEventListener('click', () => { goTo(Number(dot.dataset.index)); start(); }));
    root.addEventListener('mouseenter', stopHeroCarousel);
    root.addEventListener('mouseleave', start);
    root.addEventListener('touchstart', stopHeroCarousel, { passive: true });
    root.addEventListener('touchend', start, { passive: true });
    start();
};

const renderGrid = (pageContainer, view) => {
    const grid = pageContainer.querySelector('.products-grid');
    const loadMoreBtn = pageContainer.querySelector('#products-load-more-btn');
    const resultCount = pageContainer.querySelector('#products-result-count');
    if (!grid) return;

    const list = listFor(view);
    const sorted = sortProducts(list, currentSort);
    const toShow = sorted.slice(0, visibleCount);

    if (resultCount) resultCount.textContent = `${list.length} product${list.length === 1 ? '' : 's'}`;

    grid.innerHTML = '';
    const fragment = document.createDocumentFragment();
    toShow.forEach(product => fragment.appendChild(createProductCard(product)));
    grid.appendChild(fragment);

    if (loadMoreBtn) loadMoreBtn.classList.toggle('hidden', visibleCount >= sorted.length);
};

const renderStore = () => {
    const pageContainer = document.getElementById('our-products-content');
    // Hidden = the visitor navigated elsewhere while data was still loading; rendering now would
    // start a carousel timer that nothing is left to clear.
    if (!pageContainer || pageContainer.classList.contains('hidden')) return;
    stopHeroCarousel();

    if (allProducts.length === 0) {
        pageContainer.innerHTML = `<div class="container"><div class="empty-state-view"><i class="fas fa-box-open"></i><h3>No products available yet</h3><p>We're stocking up! Check back soon for premium accessories and essentials.</p><a href="/services" data-nav-link class="btn">Explore Other Services</a></div></div>`;
        return;
    }

    const view = readView();
    const isHome = view.kind === 'home';
    // The category strip leads every view (like Flipkart's header row) so it never jumps when
    // switching between the shelves and a category grid.
    pageContainer.innerHTML = `
        <div class="container products-store">
            ${categoryStripHtml(view)}
            ${isHome ? heroHtml() + offersHtml() + shelvesHtml() : listingShellHtml(view)}
        </div>`;

    const seo = getRouteSeoConfig(
        isHome ? STORE_PATH : `${STORE_PATH}${window.location.search}`,
        window.location.origin
    );
    updatePageMetadata(
        seo.title,
        seo.description,
        seo.imageUrl,
        seo.structuredData,
        STORE_PATH
    );

    if (isHome) {
        startHeroCarousel(pageContainer.querySelector('.products-hero-carousel'));
        analytics.trackViewItemList(allProducts, SEGMENT);
    } else {
        renderGrid(pageContainer, view);
        analytics.trackViewItemList(listFor(view), `${SEGMENT} - ${viewTitle(view)}`);
    }
};

const copyOfferCode = async (code) => {
    try {
        await navigator.clipboard.writeText(code);
        showNotification(`Coupon ${code} copied — apply it in your cart.`, 'success');
    } catch (err) {
        showNotification(`Use coupon code ${code} in your cart.`, 'info');
    }
};

// Delegated on the page container, which is never replaced (only its innerHTML is), so this is
// bound exactly once no matter how many times the page is (re)initialised.
const bindStoreEvents = (pageContainer) => {
    if (pageContainer.dataset.productsBound) return;
    pageContainer.dataset.productsBound = '1';

    pageContainer.addEventListener('click', (e) => {
        const storeLink = e.target.closest('a[data-store-link]');
        if (storeLink) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // let the browser open a new tab/window
            e.preventDefault();
            window.history.pushState({}, '', storeLink.getAttribute('href'));
            currentSort = 'featured';
            visibleCount = PAGE_SIZE;
            renderStore();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }

        const arrow = e.target.closest('.product-shelf-arrow');
        if (arrow) {
            const track = arrow.parentElement.querySelector('.product-shelf-track');
            track?.scrollBy({ left: (arrow.classList.contains('next') ? 1 : -1) * track.clientWidth * 0.85, behavior: 'smooth' });
            return;
        }

        const offer = e.target.closest('[data-copy-code]');
        if (offer) {
            copyOfferCode(offer.dataset.copyCode);
            return;
        }

        if (e.target.closest('#products-load-more-btn')) {
            visibleCount += PAGE_SIZE;
            renderGrid(pageContainer, readView());
        }
    });

    pageContainer.addEventListener('change', (e) => {
        if (e.target.id !== 'products-sort-select') return;
        currentSort = e.target.value;
        visibleCount = PAGE_SIZE;
        renderGrid(pageContainer, readView());
        pageContainer.querySelector('.products-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
};

export const initializeProductsPage = async () => {
    const baseSeo = getRouteSeoConfig(STORE_PATH, window.location.origin);
    updatePageMetadata(baseSeo.title, baseSeo.description, baseSeo.imageUrl, baseSeo.structuredData, STORE_PATH);

    const pageContainer = document.getElementById('our-products-content');
    if (!pageContainer) return;

    stopHeroCarousel();
    currentSort = 'featured';
    visibleCount = PAGE_SIZE;
    bindStoreEvents(pageContainer);

    // Skip the skeleton + refetch when coming back to the page moments later (e.g. Back from a
    // product), so returning to the storefront is instant.
    if (Date.now() - loadedAt > DATA_TTL_MS) {
        pageContainer.innerHTML = storeSkeletonHtml();
        try {
            await loadStoreData();
        } catch (err) {
            console.error(`Failed to fetch ${SEGMENT}:`, err);
            pageContainer.innerHTML = `<div class="container"><div class="empty-state-view"><i class="fas fa-triangle-exclamation"></i><h3>Could not load products</h3><p>Please try again later.</p></div></div>`;
            return;
        }
    }

    renderStore();
};

export const clearProductsPageIntervals = stopHeroCarousel;
