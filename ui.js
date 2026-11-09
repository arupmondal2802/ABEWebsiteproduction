

import * as state from './state.js';
import * as api from './api.js';
import { setAsyncImage, parseTyreTitle, slugify, setButtonLoadingState } from './dom-helpers.js';

// --- Banner Carousel State ---
const bannerIntervals = new Map();
const BANNER_INTERVAL_DURATION = 3000; // 3 seconds

// --- Notification System ---
/**
 * Displays a non-blocking notification message.
 * @param message The text to display.
 * @param type The type of notification ('success', 'error', 'info').
 * @param duration The time in milliseconds to show the notification.
 */
export const showNotification = (message, type = 'info', duration = 3000) => {
    const container = document.getElementById('notification-container');
    if (!container) return;

    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    
    let iconClass = 'fa-info-circle';
    if (type === 'success') iconClass = 'fa-check-circle';
    if (type === 'error') iconClass = 'fa-exclamation-circle';

    notification.innerHTML = `<i class="fas ${iconClass}"></i><span>${message}</span>`;
    
    container.appendChild(notification);

    setTimeout(() => {
        notification.remove();
    }, duration);
};

export const addToCart = (serviceId, bookingDetails = null) => {
    const service = state.services.find(s => s.id === serviceId);
    if (!service) {
        showNotification('Could not find service details.', 'error');
        return false;
    }

    const price = parseFloat(String(service.price).replace(/[^\d.]/g, ''));
    if (isNaN(price)) {
        showNotification('Service price is invalid.', 'error');
        return false;
    }

    const newCart = [...state.cart];
    let itemIndex = -1;

    if (bookingDetails) {
        itemIndex = newCart.findIndex(item => 
            item.id === serviceId && 
            item.bookingDate === bookingDetails.date && 
            item.bookingTime === bookingDetails.time
        );
    } else {
        itemIndex = newCart.findIndex(item => item.id === serviceId && !item.bookingDate);
    }

    if (itemIndex > -1) {
        if (bookingDetails) {
            showNotification('This service and slot is already in your cart.', 'info');
            return false;
        } else {
            newCart[itemIndex].quantity += 1;
        }
    } else {
        const primaryMediaUrl = (service.galleryUrls?.[0]) || (Array.isArray(service.imageUrls) ? service.imageUrls[0] : service.imageUrls) || service.videoSrc;
        const newItem = {
            id: service.id,
            name: service.title,
            price: price,
            thumbnailSrc: primaryMediaUrl || '',
            itemType: (primaryMediaUrl && primaryMediaUrl.toLowerCase().includes('.mp4')) ? 'video' : 'image',
            quantity: 1,
            bookingDate: bookingDetails ? bookingDetails.date : undefined,
            bookingTime: bookingDetails ? bookingDetails.time : undefined,
        };
        newCart.push(newItem);
    }

    state.setCart(newCart);
    updateCartCountBadge();
    updateProfileUI();
    showNotification(`${service.title} added to cart!`, 'success');

    const cartIcon = document.getElementById('cart-icon-container');
    cartIcon?.classList.add('shake');
    setTimeout(() => cartIcon?.classList.remove('shake'), 600);

    return true;
};

// --- Page View Management ---
const hideAllPages = () => {
    const allContentIds = ['home-content', 'about-us-content', 'car-wash-content', 'battery-replacement-content', 'tyre-replacement-content', 'car-care-content', 'service-detail-page-content', 'my-order-content', 'my-orders-list-content', 'order-details-content', 'payment-method-content', 'order-confirmation-content'];
    allContentIds.forEach(id => document.getElementById(id)?.classList.add('hidden'));
    document.getElementById('nav-back-btn')?.classList.add('hidden');
}

/**
 * Stops all banner carousel intervals.
 */
const clearAllBannerIntervals = () => {
    for (const intervalId of bannerIntervals.values()) {
        clearInterval(intervalId);
    }
    bannerIntervals.clear();
};


export const showPage = (pageName) => {
    hideAllPages();
    
    // Clear temporary guest user details when navigating away from the checkout flow
    const checkoutPages = ['my-order', 'order-details', 'payment-method', 'order-confirmation'];
    if (!state.isLoggedIn && !checkoutPages.includes(pageName)) {
        state.setUserDetails(null);
    }

    // Stop all banner carousels when changing pages
    clearAllBannerIntervals();
    
    // Update nav links active state
    const servicePages = ['car-wash', 'battery-replacement', 'tyre-replacement', 'car-care'];
    const isHomePage = pageName === 'home';
    const isAboutPage = pageName === 'about-us';
    const isServicePage = servicePages.includes(pageName);

    document.querySelectorAll('#nav-home, #footer-nav-home').forEach(el => el.classList.toggle('active', isHomePage));
    document.querySelectorAll('#nav-about, #footer-nav-about').forEach(el => el.classList.toggle('active', isAboutPage));
    document.querySelectorAll('#nav-services, #footer-nav-services').forEach(el => el.classList.toggle('active', isServicePage));

    const backBtn = document.getElementById('nav-back-btn');
    if (backBtn) {
        backBtn.classList.toggle('hidden', isHomePage);
    }

    let activeContent = null;
    switch (pageName) {
        case 'home':
            activeContent = document.getElementById('home-content');
            renderReelsSection();
            renderTestimonialsSection();
            renderBannersSection();
            break;
        case 'about-us':
            activeContent = document.getElementById('about-us-content');
            renderAboutUsPage();
            break;
        case 'car-wash':
            activeContent = document.getElementById('car-wash-content');
            renderCarWashPage();
            break;
        case 'battery-replacement':
            activeContent = document.getElementById('battery-replacement-content');
            renderBatteryReplacementPage();
            break;
        case 'tyre-replacement':
            activeContent = document.getElementById('tyre-replacement-content');
            renderTyreReplacementPage();
            break;
        case 'car-care':
            activeContent = document.getElementById('car-care-content');
            renderCarCarePage();
            break;
        case 'my-order':
            activeContent = document.getElementById('my-order-content');
            renderOrderPage();
            break;
        case 'my-orders-list':
             if (!state.isLoggedIn) {
                showNotification("Please log in to view your orders.", "error");
                openAuthModal();
                return;
            }
            activeContent = document.getElementById('my-orders-list-content');
            renderMyOrdersListPage();
            break;
        case 'order-details':
            activeContent = document.getElementById('order-details-content');
            renderOrderDetailsPage();
            break;
        case 'payment-method':
            activeContent = document.getElementById('payment-method-content');
            renderPaymentMethodPage();
            break;
        case 'order-confirmation':
            activeContent = document.getElementById('order-confirmation-content');
            renderOrderConfirmationPage();
            break;
    }

    if (activeContent) {
        activeContent.classList.remove('hidden');
        window.scrollTo(0, 0);
    }
    
    // Update mobile nav links active state
    document.querySelectorAll('#mobile-bottom-nav .nav-item').forEach(el => el.classList.remove('active'));

    const isOrderPage = pageName === 'my-orders-list' || pageName === 'my-order';
    
    document.getElementById('mobile-nav-home')?.classList.toggle('active', isHomePage);
    document.getElementById('mobile-nav-services')?.classList.toggle('active', isServicePage);
    document.getElementById('mobile-nav-orders')?.classList.toggle('active', isOrderPage);
};

const renderServiceDetailPage = (service) => {
    const container = document.getElementById('service-detail-page-content');
    if (!container) return;

    const mediaUrls = service.galleryUrls || (Array.isArray(service.imageUrls) ? service.imageUrls : [service.imageUrls]).filter(Boolean);
    const reviews = state.reviews.filter(r => r.serviceId === service.id);
    const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
    const priceInfo = createPriceDisplay(service.price, service.mrp);
    
    const features = service.includedFeatures || (Array.isArray(service.features) ? service.features.map(f => ({ name: f })) : []);
    const specs = service.specifications ? Object.entries(service.specifications) : [];

    const isFirstMediaVideo = mediaUrls[0] && mediaUrls[0].toLowerCase().includes('.mp4');

    container.innerHTML = `
        <div class="service-detail-page-layout">
            <div class="service-detail-gallery">
                <div class="service-detail-main-image">
                    ${isFirstMediaVideo 
                        ? `<video src="${mediaUrls[0]}" controls autoplay loop muted playsinline></video>`
                        : `<img src="" alt="${service.title}">`
                    }
                </div>
                <div class="service-detail-thumbnails">
                    ${mediaUrls.map((url, index) => {
                        const isVideoThumb = url.toLowerCase().includes('.mp4');
                        return `
                            <div class="service-detail-thumb ${index === 0 ? 'active' : ''}" data-url="${url}" data-type="${isVideoThumb ? 'video' : 'image'}">
                                ${isVideoThumb 
                                    ? `<video src="${url}" muted playsinline></video>`
                                    : `<img src="" alt="Thumbnail ${index + 1}">`
                                }
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
            <div class="service-detail-info">
                <h1>${service.title}</h1>
                ${createStarRatingDisplay(avgRating, reviews.length, 'full')}
                <p class="short-description">${service.description || 'No description available.'}</p>
                
                <div class="service-detail-price-box">
                    ${priceInfo.html}
                    ${service.promoText ? `<p class="promo-text">${service.promoText}</p>` : ''}
                    <div class="product-actions">
                        <button class="add-to-cart-btn" data-id="${service.id}">Add to Cart</button>
                        <button class="buy-now-btn" data-id="${service.id}">Buy Now</button>
                    </div>
                </div>
                
                <div class="tyre-card-tabs service-detail-tabs">
                    <button class="tab-button active" data-tab="features">What's Included</button>
                    ${specs.length > 0 ? `<button class="tab-button" data-tab="specifications">Specifications</button>` : ''}
                    <button class="tab-button" data-tab="reviews">Reviews (${reviews.length})</button>
                </div>
                <div class="service-detail-tab-content">
                    <div class="tab-pane active" data-tab-content="features">
                        <h4>What this service includes:</h4>
                        <ul class="features">
                            ${features.map(f => `<li>${f.name}</li>`).join('')}
                        </ul>
                    </div>
                    ${specs.length > 0 ? `
                    <div class="tab-pane hidden" data-tab-content="specifications">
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
    `;

    // --- Post-render logic and event listeners ---
    
    // Set main image if it's not a video
    if (!isFirstMediaVideo) {
        const mainImageEl = container.querySelector('.service-detail-main-image img');
        if (mainImageEl && mediaUrls[0]) setAsyncImage(mainImageEl, mediaUrls[0]);
    }
    
    // Set thumbnail images
    container.querySelectorAll('.service-detail-thumb img').forEach(thumbImg => {
        const thumbDiv = thumbImg.closest('.service-detail-thumb');
        if (thumbDiv) setAsyncImage(thumbImg, thumbDiv.dataset.url);
    });

    // Gallery logic
    const mainMediaContainer = container.querySelector('.service-detail-main-image');
    const thumbnails = container.querySelectorAll('.service-detail-thumb');
    
    thumbnails.forEach(thumb => {
        thumb.addEventListener('click', () => {
            if (thumb.classList.contains('active')) return;
            
            thumbnails.forEach(t => t.classList.remove('active'));
            thumb.classList.add('active');
            
            const url = thumb.dataset.url;
            const type = thumb.dataset.type;
            
            if (type === 'video') {
                mainMediaContainer.innerHTML = `<video src="${url}" controls autoplay loop muted playsinline></video>`;
            } else {
                mainMediaContainer.innerHTML = `<img src="" alt="${service.title}">`;
                setAsyncImage(mainMediaContainer.querySelector('img'), url);
            }
        });
    });

    // Tab logic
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
};


export const showServiceDetailPage = (segmentSlug, serviceSlug) => {
    hideAllPages();
    const service = state.services.find(s => slugify(s.segment) === segmentSlug && s.slug === serviceSlug);
    const container = document.getElementById('service-detail-page-content');
    if (container) {
        if (service) {
            renderServiceDetailPage(service);
            container.classList.remove('hidden');
        } else {
            container.innerHTML = `<main class="service-page-container"><p class="no-data-message">Service not found. It may have been removed or the link is incorrect.</p></main>`;
            container.classList.remove('hidden');
        }

        const backBtn = document.getElementById('nav-back-btn');
        if (backBtn) {
            backBtn.classList.remove('hidden');
        }
        
        window.scrollTo(0, 0);
    }
};

export const renderAllPages = () => {
    renderReelsSection();
    renderTestimonialsSection();
    renderBannersSection();
    renderAboutUsPage();
    renderCarWashPage();
    renderTyreReplacementPage();
    renderBatteryReplacementPage();
    renderCarCarePage();
    updateProfileUI();
    updateCartCountBadge();
    // showPage('home'); // The router will now handle showing the initial page
};

// --- Review & Rating Helpers ---
function createStarRatingDisplay(rating, reviewCount, type = 'summary') {
    if (reviewCount === 0 && type === 'summary') {
        return `<div class="star-rating" aria-label="No reviews yet."><i class="far fa-star"></i><span class="review-count">New</span></div>`;
    }
    if (reviewCount === 0 && type === 'full') {
        return `<div class="star-rating" aria-label="No reviews yet."><i class="far fa-star"></i><i class="far fa-star"></i><i class="far fa-star"></i><i class="far fa-star"></i><i class="far fa-star"></i><span class="review-count">No reviews yet</span></div>`;
    }

    let starsHtml = '';
    const roundedRating = Math.round(rating * 2) / 2;
    for (let i = 1; i <= 5; i++) {
        if (roundedRating >= i) starsHtml += '<i class="fas fa-star"></i>';
        else if (roundedRating >= i - 0.5) starsHtml += '<i class="fas fa-star-half-alt"></i>';
        else starsHtml += '<i class="far fa-star"></i>';
    }

    const ratingText = type === 'summary' ? `${rating.toFixed(1)} <i class="fas fa-star"></i>` : `${rating.toFixed(1)}`;
    const countText = type === 'summary' ? `(${reviewCount})` : `(${reviewCount} ratings)`;

    return `
        <div class="star-rating" aria-label="Rated ${rating.toFixed(1)} out of 5 stars from ${reviewCount} reviews.">
            ${type === 'full' ? starsHtml : ''}
            <span class="rating-value">${ratingText}</span>
            <span class="review-count">${countText}</span>
        </div>
    `;
}

function renderReviewsList(reviews) {
    if (!reviews || reviews.length === 0) {
        return '<p class="no-data-message">No reviews for this service yet.</p>';
    }
    return `
        <div class="reviews-list">
            ${reviews.map(review => `
                <div class="review-item">
                    <div class="review-header">
                        <strong>${review.userName}</strong>
                        ${createStarRatingDisplay(review.rating, 1, 'full').replace('class="star-rating"', 'class="star-rating" style="margin-bottom:0;"').replace(/<span.*span>/g, '')}
                    </div>
                    <p class="review-comment">${review.comment}</p>
                </div>
            `).join('')}
        </div>
    `;
}

// --- Component Creation Functions ---
const createReelCard = (reel) => {
    const card = document.createElement('div');
    card.className = 'reel-card';
    card.innerHTML = `
        <video src="${reel.videoUrl}" autoplay loop muted playsinline></video>
        <div class="reel-card-overlay">
            <h3 class="reel-card-title">${reel.title}</h3>
        </div>
    `;
    return card;
};

const createTestimonialCard = (testimonial) => {
    const card = document.createElement('div');
    card.className = 'reel-card testimonial-card'; // Reuse reel-card styles
    
    const isVideo = typeof testimonial.mediaUrl === 'string' && testimonial.mediaUrl.toLowerCase().includes('.mp4');

    const mediaTag = isVideo
        ? `<video src="${testimonial.mediaUrl}" autoplay loop muted playsinline></video>`
        : `<div class="main-image-container"><img src="" alt="Testimonial from ${testimonial.customerName}" loading="lazy"></div>`;

    card.innerHTML = `
        ${mediaTag}
        <div class="reel-card-overlay">
            <p class="testimonial-text">"${testimonial.text}"</p>
            <h3 class="reel-card-title testimonial-author">- ${testimonial.customerName}</h3>
        </div>
    `;

    if (!isVideo) {
        const img = card.querySelector('img');
        if (img && testimonial.mediaUrl) setAsyncImage(img, testimonial.mediaUrl);
    }
    return card;
};

const createBannerItem = (banner) => {
    if (banner.status !== 'active') {
        return document.createDocumentFragment();
    }

    const hasLink = banner.linkUrl && banner.linkUrl.trim() !== '';
    const wrapper = document.createElement(hasLink ? 'a' : 'div');
    wrapper.className = 'banner-item';
    if(hasLink) {
        wrapper.setAttribute('href', banner.linkUrl);
        wrapper.setAttribute('target', '_blank');
        wrapper.setAttribute('rel', 'noopener noreferrer');
    }
    
    wrapper.style.width = '100%';
    
    const img = document.createElement('img');
    img.alt = banner.title;
    img.loading = 'lazy';
    
    if (banner.scaling === 'fit') {
        img.style.objectFit = 'contain';
    } else if (banner.scaling === 'fill') {
        img.style.objectFit = 'cover';
    } else {
        img.style.objectFit = 'fill';
    }
    
    setAsyncImage(img, banner.imageUrl);
    wrapper.appendChild(img);
    return wrapper;
};

function startBannerCarousel(wrapper, count, progressBar, containerSelector) {
    let currentIndex = 0;
    const container = wrapper.parentElement;
    if (!container) return;

    const showNextBanner = () => {
        const itemHeight = container.offsetHeight;
        if (itemHeight === 0) return; // Don't run if container is not visible

        currentIndex = (currentIndex + 1) % count;
        wrapper.style.transform = `translateY(-${currentIndex * itemHeight}px)`;

        if (progressBar) {
            progressBar.classList.remove('animate');
            void progressBar.offsetWidth;
            progressBar.classList.add('animate');
        }
    };

    if (progressBar) {
        progressBar.classList.add('animate');
    }
    
    const intervalId = setInterval(showNextBanner, BANNER_INTERVAL_DURATION);
    bannerIntervals.set(containerSelector, intervalId);
}

const renderBannerCarousel = (placement, sectionSelector, containerSelector, progressBarSelector) => {
    const section = document.querySelector(sectionSelector);
    const container = document.querySelector(containerSelector);
    const progressBarContainer = section?.querySelector('.banner-progress-bar-container');
    const progressBar = document.querySelector(progressBarSelector);

    // Clear previous interval for this specific carousel
    if (bannerIntervals.has(containerSelector)) {
        clearInterval(bannerIntervals.get(containerSelector));
        bannerIntervals.delete(containerSelector);
    }

    if (!container || !section || !progressBarContainer || !progressBar) return;

    const activeBanners = state.banners.filter(b => b.status === 'active' && b.placement === placement);

    if (activeBanners.length > 0) {
        container.innerHTML = `<div class="banner-wrapper"></div>`;
        const wrapper = container.querySelector('.banner-wrapper');
        
        activeBanners.forEach(banner => {
            wrapper.appendChild(createBannerItem(banner));
        });

        section.classList.remove('hidden');

        if (activeBanners.length > 1) {
            progressBarContainer.classList.remove('hidden');
            startBannerCarousel(wrapper, activeBanners.length, progressBar, containerSelector);
        } else {
            progressBarContainer.classList.add('hidden');
        }
    } else {
        section.classList.add('hidden');
    }
};

const createServiceListCard = (service) => {
    const card = document.createElement('div');
    card.className = 'service-list-card';
    card.dataset.id = service.id;

    const reviews = state.reviews.filter(r => r.serviceId === service.id);
    const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
    const priceInfo = createPriceDisplay(service.price, service.mrp);
    
    const featuresPreview = (service.includedFeatures && service.includedFeatures.length > 0)
        ? service.includedFeatures
        : (Array.isArray(service.features) ? service.features.map(f => ({ name: f })) : []);

    let primaryMediaUrl;
    if (service.segment && service.segment.trim().toLowerCase() === 'car wash') {
        primaryMediaUrl = service.galleryUrls?.[0];
    } else {
        primaryMediaUrl = (Array.isArray(service.imageUrls) ? service.imageUrls[0] : service.imageUrls) || service.videoSrc;
    }
        
    const isVideo = typeof primaryMediaUrl === 'string' && primaryMediaUrl.toLowerCase().includes('.mp4');
    const serviceUrl = `/services/${slugify(service.segment)}/${service.slug}`;

    card.innerHTML = `
        <div class="media">
            ${isVideo 
                ? `<video class="media-img" src="${primaryMediaUrl}" autoplay loop muted playsinline></video>`
                : `<img class="media-img" src="" alt="${service.title}" loading="lazy">`
            }
        </div>
        <div class="info">
            <div class="card-content">
                <h3><a href="${serviceUrl}">${service.title}</a></h3>
                ${createStarRatingDisplay(avgRating, reviews.length)}
                <ul class="features-preview">
                    ${featuresPreview.slice(0, 3).map(f => `<li>${f.name}</li>`).join('')}
                </ul>
                <a href="${serviceUrl}" class="details-link">${featuresPreview.length > 3 ? `+${featuresPreview.length - 3} more ` : ''}View Details</a>
            </div>
            <div class="card-footer">
                <div class="price-container">
                    ${priceInfo.html}
                    ${service.promoText ? `<p class="promo-text">${service.promoText}</p>` : ''}
                </div>
                <div class="product-actions">
                    <button class="add-to-cart-btn" data-id="${service.id}">Add to Cart</button>
                    <button class="buy-now-btn" data-id="${service.id}">Buy Now</button>
                </div>
            </div>
        </div>
    `;

    if (!isVideo) {
        const img = card.querySelector('.media-img');
        if (img && primaryMediaUrl) {
            setAsyncImage(img, primaryMediaUrl);
        } else if (img) {
            img.parentElement?.classList.add('no-image');
        }
    }

    return card;
};

const createTyreCard = (service) => {
    const card = document.createElement('div');
    card.className = 'tyre-card';
    card.dataset.id = service.id;

    const features = Array.isArray(service.features) ? service.features : [];
    const specs = service.specifications ? Object.entries(service.specifications) : [];
    const images = Array.isArray(service.imageUrls) ? service.imageUrls : (typeof service.imageUrls === 'string' ? [service.imageUrls] : []);
    const reviews = state.reviews.filter(r => r.serviceId === service.id);
    const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
    
    const cleanTitle = service.title;
    const serviceUrl = `/services/${slugify(service.segment)}/${service.slug}`;

    card.innerHTML = `
        <div class="tyre-card-gallery" data-current-index="0">
            <div class="main-image-container">
                <img class="main-gallery-image" src="" alt="${service.title}" loading="lazy">
                ${images.length > 1 ? `
                    <button class="carousel-btn prev" aria-label="Previous image"><i class="fas fa-chevron-left"></i></button>
                    <button class="carousel-btn next" aria-label="Next image"><i class="fas fa-chevron-right"></i></button>
                ` : ''}
            </div>
        </div>
        <div class="tyre-card-details">
            <div class="card-content">
                <h3><a href="${serviceUrl}">${cleanTitle}</a></h3>
                ${createStarRatingDisplay(avgRating, reviews.length, 'full')}
                <div class="tyre-card-tabs">
                    <button class="tab-button active" data-tab="features">Features</button>
                    <button class="tab-button" data-tab="specifications">Specifications</button>
                    <button class="tab-button" data-tab="reviews">Reviews (${reviews.length})</button>
                </div>
                <div class="tyre-card-tab-content">
                    <div class="tab-pane active" data-tab-content="features">
                        <ul class="features">
                            ${(features).map(f => `<li>${f}</li>`).join('')}
                        </ul>
                    </div>
                    <div class="tab-pane hidden" data-tab-content="specifications">
                        ${specs.map(([key, value]) => `
                            <div class="spec-row">
                                <span class="spec-key">${key}</span>
                                <span class="spec-value">${value}</span>
                            </div>
                        `).join('')}
                    </div>
                    <div class="tab-pane hidden" data-tab-content="reviews">
                        ${renderReviewsList(reviews)}
                    </div>
                </div>
            </div>
            <div class="card-footer">
                <div class="price-container">
                     ${createPriceDisplay(service.price, service.mrp).html}
                </div>
                <div class="product-actions">
                    <button class="add-to-cart-btn" data-id="${service.id}">Add to Cart</button>
                    <button class="buy-now-btn" data-id="${service.id}">Buy Now</button>
                </div>
            </div>
        </div>
    `;

    // Image Gallery Logic
    const mainImage = card.querySelector('.main-gallery-image');
    if (images.length > 0 && mainImage) {
        setAsyncImage(mainImage, images[0]);
    } else if (mainImage) {
        mainImage.parentElement.classList.add('no-image');
    }

    if (images.length > 1) {
        const gallery = card.querySelector('.tyre-card-gallery');
        const prevBtn = gallery.querySelector('.prev');
        const nextBtn = gallery.querySelector('.next');

        const updateImage = () => {
            const currentIndex = parseInt(gallery.dataset.currentIndex, 10);
            setAsyncImage(mainImage, images[currentIndex]);
        };

        prevBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            let currentIndex = parseInt(gallery.dataset.currentIndex, 10);
            currentIndex = (currentIndex - 1 + images.length) % images.length;
            gallery.dataset.currentIndex = currentIndex;
            updateImage();
        });

        nextBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            let currentIndex = parseInt(gallery.dataset.currentIndex, 10);
            currentIndex = (currentIndex + 1) % images.length;
            gallery.dataset.currentIndex = currentIndex;
            updateImage();
        });
    }

    // Tab Logic
    const tabs = card.querySelectorAll('.tab-button');
    const panes = card.querySelectorAll('.tab-pane');
    tabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            e.stopPropagation();
            const tabName = e.target.dataset.tab;
            tabs.forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');
            panes.forEach(pane => {
                pane.classList.toggle('active', pane.dataset.tabContent === tabName);
                pane.classList.toggle('hidden', pane.dataset.tabContent !== tabName);
            });
        });
    });

    return card;
};