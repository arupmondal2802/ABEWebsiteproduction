
import * as state from '../state.js';
import { setAsyncImage } from '../dom-helpers.js';
import { updatePageMetadata } from '../lib/utils.js';
import { normalizeBannersList } from '../lib/bannerHelpers.js';
import {
    CATEGORY_FAQS,
    getRouteSeoConfig,
    renderServiceableAreasSectionHtml,
    renderFaqSectionHtml,
} from '../lib/seo.js';

const bannerIntervals = new Map();
const BANNER_INTERVAL_DURATION = 4000; // 4 seconds

// Videos don't get a `src` until their card nears the viewport, so off-screen
// reels/testimonials never trigger a network request (root cause of the mobile
// LCP regression — non-faststart MP4s pull most of their bytes even with preload="metadata").
let lazyVideoObserver = null;
const getLazyVideoObserver = () => {
    if (lazyVideoObserver) return lazyVideoObserver;
    lazyVideoObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            const video = entry.target;
            if (video.dataset.src) {
                // preload must go back to "metadata" before assigning src, otherwise
                // browsers honor the earlier preload="none" and never decode a frame
                // for the thumbnail canvas (video stays black until playback is forced).
                video.preload = 'metadata';
                video.src = video.dataset.src;
                video.removeAttribute('data-src');
                video.load();
            }
            observer.unobserve(video);
        });
    }, { root: null, rootMargin: '300px 0px', threshold: 0.01 });
    return lazyVideoObserver;
};

// --- START: Server-Side String Rendering ---

const createReelCardString = (reel) => {
    if (!reel) return '';
    const title = reel.title || 'Service Reel';
    const videoUrl = reel.videoUrl || reel.mediaUrl || '';
    
    return `
    <article class="reel-card reveal-element">
        <div class="video-wrapper">
            <video src="${videoUrl}" loop muted playsinline preload="metadata"></video>
            <canvas class="video-thumbnail"></canvas>
            <div class="video-overlay"><button class="play-button-center" aria-label="Play Video"><i class="fas fa-play"></i></button></div>
            <div class="video-controls">
                <button class="play-pause-btn" aria-label="Play"><i class="fas fa-play"></i></button>
                <button class="mute-unmute-btn" aria-label="Unmute"><i class="fas fa-volume-mute"></i></button>
            </div>
        </div>
        <div class="reel-card-overlay"><h3 class="reel-card-title">${title}</h3></div>
    </article>
`;
};

const createTestimonialCardString = (testimonial) => {
    if (!testimonial) return '';
    // FIX: Map valid database columns (title, videoUrl) to component fields
    const text = testimonial.text || testimonial.title || '';
    const name = testimonial.customerName || 'Valued Customer';
    const mediaUrl = testimonial.mediaUrl || testimonial.videoUrl || '';

    const isVideo = mediaUrl.toLowerCase().includes('.mp4');
    const mediaTag = isVideo
        ? `<div class="video-wrapper">
             <video src="${mediaUrl}" loop muted playsinline preload="metadata"></video>
             <canvas class="video-thumbnail"></canvas>
             <div class="video-overlay"><button class="play-button-center" aria-label="Play Video"><i class="fas fa-play"></i></button></div>
           </div>`
        : `<div class="main-image-container"><img src="${mediaUrl}" alt="Testimonial from ${name}" loading="lazy"></div>`;
    
    return `
        <article class="reel-card testimonial-card reveal-element">
            ${mediaTag}
            <div class="reel-card-overlay">
                <p class="testimonial-text">"${text}"</p>
                <h3 class="reel-card-title testimonial-author">- ${name}</h3>
            </div>
        </article>
    `;
};

const createBannerItemString = (banner) => {
    if (!banner || banner.status !== 'active') return '';
    
    const title = banner.title || 'Banner';
    const imageUrl = banner.imageUrl || '';
    const hasLink = banner.linkUrl && banner.linkUrl.trim() !== '';
    const Tag = hasLink ? 'a' : 'div';
    const linkAttrs = hasLink ? `href="${banner.linkUrl}" data-nav-link` : '';
    const imgStyle = `object-fit: ${banner.scaling === 'fit' ? 'contain' : (banner.scaling === 'cover' ? 'cover' : 'fill')};`;

    return `
        <${Tag} class="banner-item" ${linkAttrs}>
            <img src="${imageUrl}" alt="${title}" loading="lazy" style="${imgStyle}" onerror="this.style.display='none'">
        </${Tag}>
    `;
};

export const renderHomePageToString = (data) => {
    const { reels = [], testimonials = [], banners = [] } = data;
    
    const reelsHtml = reels.length > 0 
        ? reels.map(createReelCardString).join('') 
        : '<div class="content-loader"><p>No reels to show right now.</p></div>';
        
    const testimonialsHtml = testimonials.length > 0 
        ? testimonials.map(createTestimonialCardString).join('') 
        : '<div class="content-loader"><p>No testimonials yet.</p></div>';

    const cleanBanners = normalizeBannersList(banners);
    const activeBanners = cleanBanners.filter(b => b && b.status === 'active' && b.placement === 'home-body' && b.imageUrl);
    const bannersHtml = activeBanners.length > 0 ? `
        <div class="banner-wrapper">
            ${activeBanners.map(createBannerItemString).join('')}
        </div>
        ${activeBanners.length > 1 ? `
            <button class="banner-nav-btn prev" aria-label="Previous banner"><i class="fas fa-chevron-left"></i></button>
            <button class="banner-nav-btn next" aria-label="Next banner"><i class="fas fa-chevron-right"></i></button>
            <div class="banner-dots">
                ${activeBanners.map((_, index) => `<button class="banner-dot ${index === 0 ? 'active' : ''}" data-index="${index}" aria-label="View banner ${index + 1}"></button>`).join('')}
            </div>
        ` : ''}
    ` : '<div class="content-loader"><p>No offers right now.</p></div>';

    return `
        <div id="home-content">
            <section class="services-section" id="services-section">
                <div class="services-header-row">
                    <div class="services-header-text">
                        <h1>Doorstep Car Service &amp; Wash in Krishnanagar &amp; Nadia</h1>
                        <p class="services-subtitle">Mobile workshop at your doorstep — onboard water &amp; power across Nadia</p>
                    </div>
                    <a href="/services" data-nav-link class="services-view-all">View All</a>
                </div>
                <div class="services-grid">
                    <a href="/services/car-wash" class="service-box" data-service="Car Wash" data-nav-link>
                        <div class="service-box-text">
                            <div class="service-box-title">Washing & Detailing</div>
                            <p class="service-box-desc">Foam wash, vacuum &amp; interior deep clean</p>
                        </div>
                        <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Elements/Service%20Icons/Icons_CarWashing.webp" alt="Washing & Detailing" loading="lazy">
                    </a>
                    <a href="/services/servicing" class="service-box" data-service="Servicing" data-nav-link>
                        <div class="service-box-text">
                            <div class="service-box-title">Car Servicing & Repair</div>
                            <p class="service-box-desc">Engine oil, filters &amp; periodic checkups</p>
                        </div>
                        <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Elements/Service%20Icons/Icons_Servicing.webp" alt="Car Servicing & Repair" loading="lazy">
                    </a>
                    <a href="/services/our-products" class="service-box" data-service="Our Products" data-nav-link>
                        <div class="service-box-text">
                            <div class="service-box-title">Product & Services</div>
                            <p class="service-box-desc">Car shampoos, waxes &amp; care essentials</p>
                        </div>
                        <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Elements/Service%20Icons/Icons_Accessories.webp" alt="Product & Services" loading="lazy">
                    </a>
                    <a href="/services/tyre-replacement" class="service-box" data-service="Tyre Replacement" data-nav-link>
                        <div class="service-box-text">
                            <div class="service-box-title">Tyre & Wheel Care</div>
                            <p class="service-box-desc">New tyres, fitting &amp; puncture repair</p>
                        </div>
                        <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Elements/Service%20Icons/Icons_Tyrereplacement.webp" alt="Tyre & Wheel Care" loading="lazy">
                    </a>
                    <a href="/services/battery-replacement" class="service-box" data-service="Battery Replacement" data-nav-link>
                        <div class="service-box-text">
                            <div class="service-box-title">Battery & Jumpstart</div>
                            <p class="service-box-desc">Battery health test, jumpstart &amp; swap</p>
                        </div>
                        <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Elements/Service%20Icons/Icons_battery%20replacement.webp" alt="Battery & Jumpstart" loading="lazy">
                    </a>
                    <a href="/services/car-care" class="service-box" data-service="Car Care" data-nav-link>
                        <div class="service-box-text">
                            <div class="service-box-title">Ceramic & Polishing</div>
                            <p class="service-box-desc">9H ceramic coating &amp; swirl removal</p>
                        </div>
                        <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Elements/Service%20Icons/Icons_CarCare.webp" alt="Ceramic & Polishing" loading="lazy">
                    </a>
                    <a href="/services/denting-painting" class="service-box" data-service="Denting & Painting" data-nav-link>
                        <div class="service-box-text">
                            <div class="service-box-title">Denting &amp; Painting</div>
                            <p class="service-box-desc">Dent repair &amp; colour-matched painting</p>
                        </div>
                        <img src="/images/denting-painting-icon.jpg" alt="Denting & Painting" loading="lazy">
                    </a>
                    <a href="/services" class="service-box" data-service="All Services" data-nav-link>
                        <div class="service-box-text">
                            <div class="service-box-title">All Doorstep Services</div>
                            <p class="service-box-desc">Explore every car service we offer</p>
                        </div>
                        <div class="service-box-icon-wrap">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <rect x="3" y="3" width="7" height="7" rx="1.5" fill="#1e3a8a"/>
                                <rect x="14" y="3" width="7" height="7" rx="1.5" fill="#1e3a8a"/>
                                <rect x="3" y="14" width="7" height="7" rx="1.5" fill="#1e3a8a"/>
                                <rect x="14" y="14" width="7" height="7" rx="1.5" fill="#1e3a8a"/>
                            </svg>
                        </div>
                    </a>
                </div>
            </section>
            <section class="reels-section reveal-element" id="banner-section">
                <div class="container"><div class="banner-container" id="banner-container">${bannersHtml}</div></div>
            </section>
            <section class="reels-section reveal-element" id="reels-section">
                <div class="container">
                    <h2 class="reels-title">Showcasing Our Services</h2>
                    <p class="reels-subtitle">Watch our experts in action.</p>
                    <div class="reels-container" id="reels-container">${reelsHtml}</div>
                </div>
            </section>
            <section class="reels-section reveal-element" id="testimonials-section">
                <div class="container">
                    <h2 class="reels-title">What Our Customers Say</h2>
                    <p class="reels-subtitle">Real feedback from our happy clients.</p>
                    <div class="reels-container" id="testimonials-container">${testimonialsHtml}</div>
                </div>
            </section>
            <header class="hero-showcase reveal-element">
                <picture class="hero-image-picture">
                    <source media="(max-width: 600px)" srcset="/images/hero-800.webp" type="image/webp">
                    <source srcset="/images/hero-1280.webp" type="image/webp">
                    <img
                        src="/images/hero-1280.webp"
                        class="hero-image"
                        alt="Car being serviced at doorstep"
                        loading="lazy"
                        onload="this.parentElement.classList.add('loaded')"
                    >
                </picture>
                <div class="container header-container">
                    <div class="header-left">
                        <h2>Next-Gen Car Care</h2>
                        <h3>With quality, convenience, and trust!</h3>
                        <p>Your vehicle deserves the best, and we deliver it right to your doorstep.</p>
                        <a href="/services" class="btn" id="explore-btn" data-nav-link>Explore Services</a>
                    </div>
                </div>
            </header>

            <section class="why-choose-us reveal-element" id="why-choose-us">
                <div class="container">
                    <h2>Why Choose A Big Engine</h2>
                    <div class="why-grid">
                        <div class="why-card reveal-element">
                            <div class="icon-wrapper"><i class="fas fa-home"></i></div>
                            <h3>Doorstep Convenience</h3>
                            <p>We bring the complete workshop to your doorstep. Enjoy professional car service at your home or office without moving an inch.</p>
                        </div>
                        <div class="why-card reveal-element">
                            <div class="icon-wrapper"><i class="fas fa-users-cog"></i></div>
                            <h3>Expert Technicians</h3>
                            <p>Our team comprises highly trained, background-verified mechanics equipped with state-of-the-art tools to handle your car with care.</p>
                        </div>
                        <div class="why-card reveal-element">
                            <div class="icon-wrapper"><i class="fas fa-shield-alt"></i></div>
                            <h3>Quality Assurance</h3>
                            <p>We adhere to strict quality standards using only genuine spares and premium products, ensuring transparency and reliability in every service.</p>
                        </div>
                    </div>
                </div>
            </section>

            <section class="how-it-works reveal-element" id="how-it-works">
                <h2>How It Works</h2>
                <div class="how-grid">
                    <div class="how-box reveal-element"><i class="fas fa-cogs"></i><h3>Select a Service</h3><p>Choose your preferred car service with ease.</p></div>
                    <div class="how-box reveal-element"><i class="fas fa-calendar-check"></i><h3>Book a Slot</h3><p>Pick a convenient time to get your service.</p></div>
                    <div class="how-box reveal-element"><i class="fas fa-truck"></i><h3>Door-step Care</h3><p>We reach your location for pickup and delivery.</p></div>
                </div>
            </section>
            ${renderServiceableAreasSectionHtml()}
            <div class="container">
                ${renderFaqSectionHtml('Frequently Asked Questions', CATEGORY_FAQS.home)}
            </div>
        </div>
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---

/**
 * Preloads likely next-navigation modules in the background.
 * This is a fire-and-forget action that uses browser idle time.
 */
const prefetchServicePageModules = () => {
    import('./carWash.js');
    import('./carCare.js');
    import('./tyreReplacement.js');
    import('./batteryReplacement.js');
    import('./servicing.js');
    import('./dentingPainting.js');
    import('./products.js');
    import('./spareParts.js');
    import('./about.js');
};


/**
 * Creates a video player component with thumbnail and controls.
 * @param {string} mediaUrl - The URL of the video.
 * @param {string} titleContent - The HTML content for the title overlay.
 * @returns {HTMLElement} - The complete card element.
 */
const createVideoPlayerCard = (mediaUrl, titleContent) => {
    const card = document.createElement('article');
    
    card.innerHTML = `
        <div class="video-wrapper">
            <video data-src="${mediaUrl}" loop muted playsinline preload="none"></video>
            <canvas class="video-thumbnail"></canvas>
            <div class="video-overlay">
                <button class="play-button-center" aria-label="Play Video"><i class="fas fa-play"></i></button>
            </div>
            <div class="video-controls">
                <button class="play-pause-btn" aria-label="Play"><i class="fas fa-play"></i></button>
                <button class="mute-unmute-btn" aria-label="Unmute"><i class="fas fa-volume-mute"></i></button>
            </div>
        </div>
        ${titleContent}
    `;

    const videoWrapper = card.querySelector('.video-wrapper');
    const video = card.querySelector('video');
    const thumbnailCanvas = card.querySelector('.video-thumbnail');
    getLazyVideoObserver().observe(video);
    const centerPlayBtn = card.querySelector('.play-button-center');
    const playPauseBtn = card.querySelector('.play-pause-btn');
    const muteUnmuteBtn = card.querySelector('.mute-unmute-btn');
    const playPauseIcon = playPauseBtn.querySelector('i');
    const muteUnmuteIcon = muteUnmuteBtn.querySelector('i');

    const togglePlay = () => {
        if (video.paused) {
            video.play()?.catch(() => {});
        } else {
            video.pause();
        }
    };

    video.addEventListener('error', () => {
        thumbnailCanvas.style.display = 'block';
    });

    video.addEventListener('loadeddata', () => {
        thumbnailCanvas.width = video.videoWidth;
        thumbnailCanvas.height = video.videoHeight;
        const ctx = thumbnailCanvas.getContext('2d');
        if (ctx) {
            ctx.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
        }
        thumbnailCanvas.style.display = 'block';
    }, { once: true });

    video.addEventListener('play', () => {
        playPauseIcon.className = 'fas fa-pause';
        playPauseBtn.setAttribute('aria-label', 'Pause');
        videoWrapper.classList.add('is-playing');
    });

    video.addEventListener('pause', () => {
        playPauseIcon.className = 'fas fa-play';
        playPauseBtn.setAttribute('aria-label', 'Play');
        videoWrapper.classList.remove('is-playing');
    });

    video.addEventListener('volumechange', () => {
        muteUnmuteIcon.className = video.muted ? 'fas fa-volume-mute' : 'fas fa-volume-up';
        muteUnmuteBtn.setAttribute('aria-label', video.muted ? 'Unmute' : 'Mute');
    });

    centerPlayBtn.addEventListener('click', togglePlay);
    videoWrapper.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        togglePlay();
    });
    playPauseBtn.addEventListener('click', togglePlay);
    muteUnmuteBtn.addEventListener('click', () => {
        video.muted = !video.muted;
    });

    return card;
};

const createReelCard = (reel) => {
    if (!reel) return document.createDocumentFragment();
    
    const title = reel.title || 'Reel';
    const videoUrl = reel.videoUrl || reel.mediaUrl || '';
    
    const titleContent = `
        <div class="reel-card-overlay">
            <h3 class="reel-card-title">${title}</h3>
        </div>`;
    const card = createVideoPlayerCard(videoUrl, titleContent);
    card.className = 'reel-card reveal-element';
    return card;
};

const createTestimonialCard = (testimonial) => {
    if (!testimonial) return document.createDocumentFragment();

    // FIX: Map valid database columns (title, videoUrl) to component fields
    const text = testimonial.text || testimonial.title || '';
    const name = testimonial.customerName || 'Valued Customer';
    const mediaUrl = testimonial.mediaUrl || testimonial.videoUrl || '';

    const isVideo = mediaUrl.toLowerCase().includes('.mp4');

    if (isVideo) {
        const titleContent = `
            <div class="reel-card-overlay">
                <p class="testimonial-text">"${text}"</p>
                <h3 class="reel-card-title testimonial-author">- ${name}</h3>
            </div>`;
        const card = createVideoPlayerCard(mediaUrl, titleContent);
        card.className = 'reel-card testimonial-card reveal-element';
        return card;
    } else {
        const card = document.createElement('article');
        card.className = 'reel-card testimonial-card reveal-element';
        card.innerHTML = `
            <div class="main-image-container"><img src="" alt="Testimonial from ${name}" loading="lazy"></div>
            <div class="reel-card-overlay">
                <p class="testimonial-text">"${text}"</p>
                <h3 class="reel-card-title testimonial-author">- ${name}</h3>
            </div>
        `;
        const img = card.querySelector('img');
        if (img && mediaUrl) setAsyncImage(img, mediaUrl, '220px');
        return card;
    }
};

const createBannerItem = (banner) => {
    if (!banner || banner.status !== 'active') {
        return document.createDocumentFragment();
    }

    const title = banner.title || 'Banner';
    const imageUrl = banner.imageUrl || '';
    const hasLink = banner.linkUrl && banner.linkUrl.trim() !== '';
    const wrapper = document.createElement(hasLink ? 'a' : 'div');
    wrapper.className = 'banner-item';

    if (hasLink) {
        const isInternal = banner.linkUrl.startsWith('/');
        wrapper.setAttribute('href', banner.linkUrl);
        if (isInternal) {
            wrapper.dataset.navLink = ''; // For the in-app router
        } else {
            wrapper.setAttribute('target', '_blank');
            wrapper.setAttribute('rel', 'noopener noreferrer');
        }
    }
    
    const img = document.createElement('img');
    img.alt = title;
    img.loading = 'lazy';
    
    img.style.objectFit = banner.scaling === 'fit' ? 'contain' : (banner.scaling === 'cover' ? 'cover' : 'fill');
    
    wrapper.appendChild(img);
    if (imageUrl) {
        setAsyncImage(img, imageUrl);
        img.addEventListener('error', () => { img.style.display = 'none'; }, { once: true });
    }
    return wrapper;
};

function startBannerCarousel(container, wrapper, count, containerSelector) {
    let currentIndex = 0;
    let intervalId = null;

    const showBanner = (index) => {
        const itemWidth = container.offsetWidth;
        if (itemWidth === 0) return;

        currentIndex = (index + count) % count; // Loop around
        wrapper.style.transform = `translateX(-${currentIndex * itemWidth}px)`;

        container.querySelectorAll('.banner-dot').forEach((dot, i) => {
            dot.classList.toggle('active', i === currentIndex);
        });
    };

    const startInterval = () => {
        if (bannerIntervals.has(containerSelector)) {
            clearInterval(bannerIntervals.get(containerSelector));
        }
        intervalId = setInterval(() => showBanner(currentIndex + 1), BANNER_INTERVAL_DURATION);
        bannerIntervals.set(containerSelector, intervalId);
    };

    const resetInterval = () => {
        clearInterval(intervalId);
        startInterval();
    };

    container.querySelector('.prev')?.addEventListener('click', () => {
        showBanner(currentIndex - 1);
        resetInterval();
    });
    container.querySelector('.next')?.addEventListener('click', () => {
        showBanner(currentIndex + 1);
        resetInterval();
    });
    container.querySelectorAll('.banner-dot').forEach(dot => {
        dot.addEventListener('click', (e) => {
            showBanner(parseInt(e.target.dataset.index, 10));
            resetInterval();
        });
    });
    
    container.addEventListener('mouseenter', () => clearInterval(bannerIntervals.get(containerSelector)));
    container.addEventListener('mouseleave', startInterval);

    startInterval();
}

const renderBannerCarousel = (placement, sectionSelector, containerSelector) => {
    const section = document.querySelector(sectionSelector);
    const container = document.querySelector(containerSelector);

    if (bannerIntervals.has(containerSelector)) {
        clearInterval(bannerIntervals.get(containerSelector));
        bannerIntervals.delete(containerSelector);
    }

    if (!container || !section) return;
    
    const activeBanners = state.banners.filter(b => b && b.status === 'active' && b.placement === placement && b.imageUrl);
    const hasBanners = activeBanners.length > 0;
    const hasMultipleBanners = activeBanners.length > 1;

    if (!hasBanners) {
        if (state.homepageDataLoaded && container.children.length === 1 && container.firstElementChild.classList.contains('content-loader')) {
            container.innerHTML = '<p class="no-data-message">No offers right now.</p>';
        }
        return;
    }
    
    if (hasBanners && !container.querySelector('.banner-wrapper')) {
        container.innerHTML = `
            <div class="banner-wrapper"></div>
            ${hasMultipleBanners ? `
                <button class="banner-nav-btn prev" aria-label="Previous banner"><i class="fas fa-chevron-left"></i></button>
                <button class="banner-nav-btn next" aria-label="Next banner"><i class="fas fa-chevron-right"></i></button>
                <div class="banner-dots"></div>
            ` : ''}
        `;
        const wrapper = container.querySelector('.banner-wrapper');
        const dotsContainer = container.querySelector('.banner-dots');
        
        activeBanners.forEach((banner, index) => {
            wrapper.appendChild(createBannerItem(banner));
            if (dotsContainer) {
                const dot = document.createElement('button');
                dot.className = `banner-dot ${index === 0 ? 'active' : ''}`;
                dot.dataset.index = index;
                dot.ariaLabel = `View banner ${index + 1}`;
                dotsContainer.appendChild(dot);
            }
        });
    }

    if (hasMultipleBanners) {
        startBannerCarousel(container, container.querySelector('.banner-wrapper'), activeBanners.length, containerSelector);
    }
};

const renderDynamicSection = (containerId, sectionId, data, cardCreator) => {
    const container = document.getElementById(containerId);
    const section = document.getElementById(sectionId);
    if (!container || !section) return;

    if (data.length === 0) {
        if (state.homepageDataLoaded && container.children.length === 1 && container.firstElementChild.classList.contains('content-loader')) {
            container.innerHTML = `<p class="no-data-message">No content available.</p>`;
        }
        return;
    }

    if (!container.querySelector('.reel-card')) {
        container.innerHTML = '';
        data.forEach(item => container.appendChild(cardCreator(item)));
        section.classList.remove('hidden');
    }
};


export const initializeHomePage = () => {
    const seo = getRouteSeoConfig('/', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);
    // On the client, these functions will now "hydrate" the SSR'd content if it exists, or render if it doesn't.
    renderDynamicSection('reels-container', 'reels-section', state.reels, createReelCard);
    renderDynamicSection('testimonials-container', 'testimonials-section', state.testimonials, createTestimonialCard);
    renderBannerCarousel('home-body', '#banner-section', '#banner-container');

    // Prefetch modules for faster subsequent navigation
    prefetchServicePageModules();
};

export const startHomePageIntervals = () => {
    renderBannerCarousel('home-body', '#banner-section', '#banner-container');
};

export const clearHomePageIntervals = () => {
    if (bannerIntervals.has('#banner-container')) {
        clearInterval(bannerIntervals.get('#banner-container'));
        bannerIntervals.delete('#banner-container');
    }
};
