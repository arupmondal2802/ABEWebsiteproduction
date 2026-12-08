import { renderPaginatedServiceList, createSkeletonCardHTML, sortByPriceAscending } from './servicePages.js';
import { createServiceGridCardToString, createServiceGridCard } from '../components/serviceCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { updatePageMetadata } from '../lib/utils.js';
import * as analytics from '../analytics.js';
import {
    CATEGORY_FAQS,
    getRouteSeoConfig,
    renderBreadcrumbsHtml,
    renderFaqSectionHtml,
} from '../lib/seo.js';

const CAR_CARE_BREADCRUMBS = [
    { name: 'Home', path: '/' },
    { name: 'Services', path: '/services' },
    { name: 'Car Care & Detailing', path: '/services/car-care' },
];

// --- START: Server-Side String Rendering ---
export const renderCarCarePageToString = (data) => {
    const { services } = data;
    const servicesHtml = services.length > 0
        ? sortByPriceAscending(services).map(service => createServiceGridCardToString(service)).join('')
        : '';

    return `
        ${renderBreadcrumbsHtml(CAR_CARE_BREADCRUMBS)}
        <h1>Ceramic Coating &amp; Car Detailing in Krishnanagar &amp; Nadia</h1>
        <div class="select-car-prompt">
            <i class="fas fa-car-side" aria-hidden="true"></i>
            <h3>Please select your car first</h3>
            <p>This will help us show you exact ceramic coating &amp; detailing prices for your vehicle.</p>
            <div class="select-car-prompt-actions">
                <button type="button" class="btn" id="select-car-prompt-btn">Select Your Car</button>
                <button type="button" class="compare-btn compare-packages-btn" data-category="Car Care">
                    <i class="fas fa-columns" aria-hidden="true"></i> Compare Packages
                </button>
            </div>
        </div>
        <div class="service-packages-grid">${servicesHtml}</div>
        <section class="compare-callout-section" aria-label="Compare Car Care Packages">
            <div class="compare-callout-copy">
                <h2>Not sure which Car Care package fits best?</h2>
                <p>Compare coating durability, paint correction stages, and included steps side-by-side.</p>
            </div>
            <button type="button" class="compare-btn compare-packages-btn" data-category="Car Care">
                <i class="fas fa-columns" aria-hidden="true"></i> Compare Car Care Packages
            </button>
        </section>
        ${renderFaqSectionHtml('Ceramic Coating & Detailing FAQs', CATEGORY_FAQS['car-care'])}
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---
export const initializeCarCarePage = async () => {
    const seo = getRouteSeoConfig('/services/car-care', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    const pageContainer = document.getElementById('car-care-content');
    if (!pageContainer) return;

    const selectedCarInfo = state.getActiveCarInfo();
    const selectedVariant = selectedCarInfo?.selectedVariant;

    let vehicleHeaderHtml = `
        <div class="select-car-prompt">
            <i class="fas fa-car-side" aria-hidden="true"></i>
            <h3>Please select your car first</h3>
            <p>This will help us show you exact ceramic coating &amp; detailing prices for your vehicle.</p>
            <div class="select-car-prompt-actions">
                <button type="button" class="btn" id="select-car-prompt-btn">Select Your Car</button>
                <button type="button" class="compare-btn compare-packages-btn" data-category="Car Care">
                    <i class="fas fa-columns" aria-hidden="true"></i> Compare Packages
                </button>
            </div>
        </div>
    `;

    if (selectedVariant) {
        const carName = selectedCarInfo.selectedVariant.model || 'your vehicle';
        let modelImageUrl = '';
        if (Array.isArray(state.carDatabase)) {
            const brandData = state.carDatabase.find(b => b.name === selectedVariant.brand);
            if (brandData) {
                const modelKey = Object.keys(brandData.models).find(k => k.toLowerCase() === selectedVariant.model.toLowerCase());
                if (modelKey) modelImageUrl = brandData.models[modelKey]?.image || '';
            }
        }
        vehicleHeaderHtml = `
            <div class="current-vehicle-bar">
                <div class="current-vehicle-info">
                    ${modelImageUrl ? `<img src="${modelImageUrl}" alt="${carName}" class="vehicle-image">` : '<i class="fas fa-check-circle" aria-hidden="true"></i>'}
                    <span>Showing services for: <strong>${carName}</strong></span>
                </div>
                <div class="vehicle-bar-actions">
                    <button type="button" class="text-btn" id="change-vehicle-btn">Change Vehicle</button>
                    <button type="button" class="compare-btn compare-packages-btn" data-category="Car Care">
                        <i class="fas fa-columns" aria-hidden="true"></i> Compare Packages
                    </button>
                </div>
            </div>
        `;
    }

    pageContainer.innerHTML = `
        ${renderBreadcrumbsHtml(CAR_CARE_BREADCRUMBS)}
        <h1>Ceramic Coating &amp; Car Detailing in Krishnanagar &amp; Nadia</h1>
        ${vehicleHeaderHtml}
        <div class="service-packages-grid">
             ${Array(6).fill(createSkeletonCardHTML()).join('')}
        </div>
        <section class="compare-callout-section" aria-label="Compare Car Care Packages">
            <div class="compare-callout-copy">
                <h2>Not sure which Car Care package fits best?</h2>
                <p>Compare coating durability, paint correction stages, and included steps side-by-side.</p>
            </div>
            <button type="button" class="compare-btn compare-packages-btn" data-category="Car Care">
                <i class="fas fa-columns" aria-hidden="true"></i> Compare Car Care Packages
            </button>
        </section>
        ${renderFaqSectionHtml('Ceramic Coating & Detailing FAQs', CATEGORY_FAQS['car-care'])}
    `;
    
    const category = 'Car Care';
    let allCarCareServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());

    if (allCarCareServices.length === 0) {
        try {
            const newServices = await api.fetchServicesByCategory(category);
            state.setServices(newServices);
            allCarCareServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());
        } catch (err) {
            console.error(`Failed to fetch ${category} services:`, err);
            const listContainer = pageContainer.querySelector('.service-packages-grid');
            if (listContainer) listContainer.innerHTML = `<p class="no-data-message">Could not load services. Please try again later.</p>`;
            return;
        }
    }

    analytics.trackViewItemList(allCarCareServices, category);

    renderPaginatedServiceList(
        'car-care-content',
        '.service-packages-grid',
        sortByPriceAscending(allCarCareServices),
        createServiceGridCard,
        'car-care',
        'No car care services available at the moment.'
    );
};