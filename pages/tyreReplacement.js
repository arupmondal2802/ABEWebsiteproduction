import * as state from '../state.js';
import { createTyreCardToString, createTyreCard } from '../components/serviceCard.js';
import { renderPaginatedServiceList, createSkeletonCardHTML } from './servicePages.js';
import { setAsyncImage } from '../dom-helpers.js';
import { updatePageMetadata } from '../lib/utils.js';
import * as api from '../api.js';
import * as analytics from '../analytics.js';
import {
    CATEGORY_FAQS,
    getRouteSeoConfig,
    renderBreadcrumbsHtml,
    renderFaqSectionHtml,
} from '../lib/seo.js';

const TYRE_BREADCRUMBS = [
    { name: 'Home', path: '/' },
    { name: 'Services', path: '/services' },
    { name: 'Tyre Replacement', path: '/services/tyre-replacement' },
];

// --- Banner Carousel State ---
const bannerIntervals = new Map();
const BANNER_INTERVAL_DURATION = 3000; // 3 seconds

// --- START: Server-Side String Rendering ---
export const renderTyreReplacementPageToString = (data) => {
    const { services } = data;
    const servicesHtml = services.length > 0
        ? services.map(service => createTyreCardToString(service)).join('')
        : ''; // Start empty for client-side skeletons

    return `
        ${renderBreadcrumbsHtml(TYRE_BREADCRUMBS)}
        <h1>Doorstep Car Tyre Replacement &amp; Fitting in Krishnanagar &amp; Nadia</h1>
        <div class="select-car-prompt">
            <i class="fas fa-car-side"></i>
            <h3>Please select your car first</h3>
            <p>This will help us show you the correct tyre sizes for your vehicle.</p>
            <button class="btn" id="select-car-prompt-btn">Select Your Car</button>
        </div>
        <div id="tyre-filter-bar" class="tyre-filter-bar hidden"></div>
        <div class="service-packages-grid" id="tyre-services-grid">
            ${servicesHtml}
        </div>
        ${renderFaqSectionHtml(
            'Tyre Replacement, Pressure (PSI) & Doorstep Support FAQs',
            CATEGORY_FAQS['tyre-replacement'],
            'Common questions about recommended car tyre pressure (PSI), OEM size matching, tread life, and doorstep tyre fitting across Krishnanagar & Nadia.'
        )}
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---

const createBannerItem = (banner) => {
    const hasLink = banner.linkUrl && banner.linkUrl.trim() !== '';
    const wrapper = document.createElement(hasLink ? 'a' : 'div');
    wrapper.className = 'banner-item';
    if (hasLink) {
        const isInternal = banner.linkUrl.startsWith('/');
        wrapper.setAttribute('href', banner.linkUrl);
        if (isInternal) {
            wrapper.dataset.navLink = '';
        } else {
            wrapper.setAttribute('target', '_blank');
            wrapper.setAttribute('rel', 'noopener noreferrer');
        }
    }
    wrapper.style.width = '100%';

    const img = document.createElement('img');
    img.alt = banner.title;
    img.loading = 'lazy';
    img.style.objectFit = banner.scaling === 'fit' ? 'contain' : (banner.scaling === 'fill' ? 'cover' : 'fill');
    wrapper.appendChild(img);

    setAsyncImage(img, banner.imageUrl);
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

const renderTyreFilterBar = (allTyreServices) => {
    const filterBar = document.getElementById('tyre-filter-bar');
    if (!filterBar) return;

    const availableBrands = [...new Set(allTyreServices.map(s => s.tyreBrand))].filter(Boolean).sort();
    const availableWidths = [...new Set(allTyreServices.map(s => s.tyreWidth))].filter(Boolean).sort((a, b) => Number(a) - Number(b));
    const availableProfiles = [...new Set(allTyreServices.map(s => s.tyreProfile))].filter(Boolean).sort((a, b) => Number(a) - Number(b));
    const availableRadii = [...new Set(allTyreServices.map(s => s.tyreRadius))].filter(Boolean).sort((a, b) => Number(a) - Number(b));

    const createOptions = (options, selectedValue) => options.map(opt => `<option value="${opt}" ${String(opt) === String(selectedValue) ? 'selected' : ''}>${opt}</option>`).join('');

    filterBar.innerHTML = `
        <div class="filter-group">
            <label for="filter-brand">Brand</label>
            <select id="filter-brand" data-filter="brand"><option value="">All Brands</option>${createOptions(availableBrands, state.tyreFilters.brand)}</select>
        </div>
        <div class="filter-group">
            <label for="filter-width">Width</label>
            <select id="filter-width" data-filter="width"><option value="">All Widths</option>${createOptions(availableWidths, state.tyreFilters.width)}</select>
        </div>
        <div class="filter-group">
            <label for="filter-profile">Profile</label>
            <select id="filter-profile" data-filter="profile"><option value="">All Profiles</option>${createOptions(availableProfiles, state.tyreFilters.profile)}</select>
        </div>
        <div class="filter-group">
            <label for="filter-radius">Radius</label>
            <select id="filter-radius" data-filter="radius"><option value="">All Radii</option>${createOptions(availableRadii, state.tyreFilters.radius)}</select>
        </div>
        <button id="tyre-filter-reset-btn">Reset Filters</button>
    `;
    filterBar.classList.remove('hidden');
};

export const initializeTyreReplacementPage = async () => {
    const seo = getRouteSeoConfig('/services/tyre-replacement', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);
    const pageContainer = document.getElementById('tyre-replacement-content');
    if (!pageContainer) return;

    const carIsSelected = !!(state.userDetails?.selectedVariant || state.guestSelectedCar?.selectedVariant);
    const faqHtml = renderFaqSectionHtml(
        'Tyre Replacement, Pressure (PSI) & Doorstep Support FAQs',
        CATEGORY_FAQS['tyre-replacement'],
        'Common questions about recommended car tyre pressure (PSI), OEM size matching, tread life, and doorstep tyre fitting across Krishnanagar & Nadia.'
    );

    const bannerHtml = `<section class="page-banner-section hidden" id="tyre-replacement-banner-section">
        <div class="container">
            <div class="banner-container" id="tyre-replacement-banner-container"></div>
            <div class="banner-progress-bar-container hidden">
                <div id="tyre-replacement-banner-progress-bar" class="banner-progress-bar"></div>
            </div>
        </div>
    </section>`;

    if (!carIsSelected) {
        pageContainer.innerHTML = `
                ${renderBreadcrumbsHtml(TYRE_BREADCRUMBS)}
                ${bannerHtml}
                <h1>Doorstep Car Tyre Replacement &amp; Fitting in Krishnanagar &amp; Nadia</h1>
                <div class="select-car-prompt">
                    <i class="fas fa-car-side"></i>
                    <h3>Please select your car first</h3>
                    <p>This will help us show you the correct tyre sizes for your vehicle.</p>
                    <button class="btn" id="select-car-prompt-btn">Select Your Car</button>
                </div>
                ${faqHtml}
            `;
    } else {
        const selectedCar = state.userDetails?.selectedVariant ? state.userDetails : state.guestSelectedCar;
        const carName = selectedCar.selectedVariant.model;
        let modelImageUrl = '';
        if (selectedCar?.selectedVariant && Array.isArray(state.carDatabase)) {
            const brandData = state.carDatabase.find(b => b.name === selectedCar.selectedVariant.brand);
            if (brandData) {
                const modelKey = Object.keys(brandData.models).find(k => k.toLowerCase() === selectedCar.selectedVariant.model.toLowerCase());
                if(modelKey) modelImageUrl = brandData.models[modelKey]?.image || '';
            }
        }
        
        pageContainer.innerHTML = `
            ${renderBreadcrumbsHtml(TYRE_BREADCRUMBS)}
            ${bannerHtml}
            <h1>Doorstep Car Tyre Replacement &amp; Fitting in Krishnanagar &amp; Nadia</h1>
            <div class="current-vehicle-bar">
                <div class="current-vehicle-info">
                    ${modelImageUrl ? `<img src="${modelImageUrl}" alt="${carName}" class="vehicle-image">` : '<i class="fas fa-check-circle"></i>'}
                    <span>For: <strong>${carName}</strong></span>
                </div>
                <button class="text-btn" id="change-vehicle-btn">Change Vehicle</button>
            </div>
            <div id="tyre-filter-bar" class="tyre-filter-bar hidden"></div>
            <div class="service-packages-grid" id="tyre-services-grid">
                ${Array(6).fill(createSkeletonCardHTML()).join('')}
            </div>
            ${faqHtml}
        `;

        const container = pageContainer.querySelector('#tyre-services-grid');
        const category = 'Tyre Replacement';
        let allTyreServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());

        if (allTyreServices.length === 0) {
            try {
                const newServices = await api.fetchServicesByCategory(category);
                state.setServices(newServices);
                // Retrieve processed services (with slugs) from state to ensure correct links
                allTyreServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());
            } catch (err) {
                console.error(`Failed to fetch ${category} services:`, err);
                if(container) container.innerHTML = `<p class="no-data-message">Could not load tyres. Please try again later.</p>`;
                return;
            }
        }

        renderTyreFilterBar(allTyreServices);

        const { brand, width, profile, radius } = state.tyreFilters;
        const filteredServices = allTyreServices.filter(service =>
            (!brand || service.tyreBrand?.toLowerCase() === brand.toLowerCase()) &&
            (!width || service.tyreWidth == width) &&
            (!profile || service.tyreProfile == profile) &&
            (!radius || service.tyreRadius == radius)
        );
        
        analytics.trackViewItemList(filteredServices, category);
        renderPaginatedServiceList('tyre-replacement-content', '#tyre-services-grid', filteredServices, createTyreCard, 'tyre-replacement', 'No tyres match the current filter. Try adjusting the filters or selecting a different vehicle.');
    }
    startTyrePageIntervals();
};

export const startTyrePageIntervals = () => {
    renderBannerCarousel('tyre-replacement', '#tyre-replacement-banner-section', '#tyre-replacement-banner-container', '#tyre-replacement-banner-progress-bar');
};

export const clearTyrePageIntervals = () => {
    if (bannerIntervals.has('#tyre-replacement-banner-container')) {
        clearInterval(bannerIntervals.get('#tyre-replacement-banner-container'));
        bannerIntervals.delete('#tyre-replacement-banner-container');
    }
};