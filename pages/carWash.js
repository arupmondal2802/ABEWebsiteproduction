import { renderPaginatedServiceList, createSkeletonCardHTML, sortByPriceAscending } from './servicePages.js';
import { createServiceGridCardToString, createServiceGridCard } from '../components/serviceCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { updatePageMetadata } from '../lib/utils.js';
import * as analytics from '../analytics.js';
import { renderCarWashShowcaseHTML, getCarWashBanner } from '../components/carWashShowcase.js';
import { CATEGORY_FAQS, getRouteSeoConfig, renderFaqSectionHtml } from '../lib/seo.js';

// --- Comparison Table HTML Generator ---
const getComparisonTableHTML = () => {
    return `
    <section id="comparison-section" class="comparison-section">
        <h2>Compare Car Wash Packages</h2>
        <div class="comparison-table-wrapper">
            <table class="comparison-table">
                <thead>
                    <tr>
                        <th>Included Services</th>
                        <th>Daily Spark</th>
                        <th>Prime Polish</th>
                        <th>CoreCare Wash</th>
                        <th>Deluxe Spa</th>
                        <th>360° Big Engine Care</th>
                    </tr>
                </thead>
                <tbody>
                    <tr><td>Exterior Foam Wash & Rinse</td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Deep</span></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Deep</span></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Deep</span></td></tr>
                    <tr><td>Interior Vacuum</td><td>Basic</td><td>Deep</td><td>Deep + Boot</td><td>Deep + Boot</td><td>Complete Interior Revive</td></tr>
                    <tr><td>Tyre & Underbody Care</td><td>Basic</td><td>Basic</td><td>Deep Clean</td><td>Deep Clean</td><td>Deep Clean + Dressing</td></tr>
                    <tr><td>Dashboard Cleaning</td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Basic</span></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Polish</span></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">UV Protect</span></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">UV Protect</span></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">UV + Restoration</span></td></tr>
                    <tr><td>Glass Cleaning</td><td>Basic</td><td>Basic</td><td>Premium</td><td>Rain-Repellent</td><td>Rain-Repellent</td></tr>
                    <tr><td>Door Frame Cleaning</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td></tr>
                    <tr><td>Tyre Dressing</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td></tr>
                    <tr><td>Interior Perfume</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td></tr>
                    <tr><td>Water Spot Removal</td><td><i class="fas fa-times cross-icon"></i></td><td>Basic</td><td>Advanced</td><td>Advanced</td><td>Premium</td></tr>
                    <tr><td>Instant Exterior Polish</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Spray</span></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Spray</span></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Wax Coat</span></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Machine Polish</span></td></tr>
                    <tr><td>Wax / Sealant</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td>Hand Wax</td><td>Premium Wax</td><td>Sealant / Polish Protection</td></tr>
                    <tr><td>Engine Bay Cleaning</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Detailed</span></td></tr>
                    <tr><td>Alloy & Wheel Detailing</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td>Semi-Clean</td><td>Full Detail</td><td>Full Restoration</td></tr>
                    <tr><td>Underbody Deep Cleaning</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td></tr>
                    <tr><td>Tar & Bug Removal</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td></tr>
                    <tr><td>Carpet Cleaning</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td>Basic</td><td>Deep</td><td>Deep</td></tr>
                    <tr><td>Interior Shampoo</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td>Spot Shampoo</td><td>Full Shampoo</td></tr>
                    <tr><td>Hard Water Stain Removal</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td>Basic</td><td>Advanced</td><td>Advanced</td></tr>
                    <tr><td>Rain Repellent Glass Coat</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i></td><td><i class="fas fa-check check-icon"></i></td></tr>
                    <tr><td>360° Decontamination</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i><span class="feature-note">Clay Bar + Iron Removal</span></td></tr>
                    <tr><td>Machine Polish</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-check check-icon"></i></td></tr>
                    <tr><td>Interior Polish & Treatment</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td>Partial</td><td>Complete Treatment</td></tr>
                    <tr><td>Leather Care / Fabric Protection</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td>Optional</td><td>Included</td></tr>
                    <tr><td>Headlight Restoration</td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td><i class="fas fa-times cross-icon"></i></td><td>Optional</td><td>Included</td></tr>
                </tbody>
            </table>
        </div>
    </section>
    `;
};

// --- START: Server-Side String Rendering ---
export const renderCarWashPageToString = (data) => {
    const { services } = data;
    // Same cheapest-first order as the client render, so the server's first paint doesn't get
    // visibly reshuffled once the page hydrates.
    const servicesHtml = services.length > 0
        ? sortByPriceAscending(services).map(service => createServiceGridCardToString(service)).join('')
        : '';

    const comparisonTable = getComparisonTableHTML();

    return `
        ${renderCarWashShowcaseHTML()}
        <div class="select-car-prompt">
            <i class="fas fa-car-side"></i>
            <h3>Please select your car first</h3>
            <p>This will help us show you the exact vehicle-specific prices for your car.</p>
            <button class="btn" id="select-car-prompt-btn">Select Your Car</button>
        </div>
        <div class="service-packages-grid">${servicesHtml}</div>
        ${comparisonTable}
        ${renderFaqSectionHtml('Doorstep Car Wash FAQs', CATEGORY_FAQS['car-wash'])}
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---

const renderPriceFilterBar = (minPrice, maxPrice) => {
    const filterBar = document.getElementById('car-wash-filter-bar');
    if (!filterBar) return;

    const currentFilterMax = state.carWashPriceFilter.max || maxPrice;

    filterBar.innerHTML = `
        <div class="filter-group price-filter-group">
            <label for="price-range-slider">Filter by Price (Max: <span id="price-range-value">₹${currentFilterMax}</span>)</label>
            <input type="range" id="price-range-slider" min="${minPrice}" max="${maxPrice}" value="${currentFilterMax}">
        </div>
        <button id="car-wash-filter-reset-btn">Reset</button>
    `;

    const slider = filterBar.querySelector('#price-range-slider');
    const valueDisplay = filterBar.querySelector('#price-range-value');
    
    slider.addEventListener('input', () => {
        valueDisplay.textContent = `₹${slider.value}`;
    });
    
    slider.addEventListener('change', async () => {
        state.setPageForCategory('car-wash', 1);
        state.setCarWashPriceFilter({ max: parseInt(slider.value, 10) });
        await initializeCarWashPage();
    });

    filterBar.querySelector('#car-wash-filter-reset-btn').addEventListener('click', async () => {
        state.setPageForCategory('car-wash', 1);
        state.resetCarWashPriceFilter();
        await initializeCarWashPage();
    });

    filterBar.classList.remove('hidden');
};

export const initializeCarWashPage = async () => {
    const seo = getRouteSeoConfig('/services/car-wash', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    const pageContainer = document.getElementById('car-wash-content');
    if (!pageContainer) return;
    
    const selectedCarInfo = state.isLoggedIn ? state.userDetails : state.guestSelectedCar;
    const selectedVariant = selectedCarInfo?.selectedVariant;
    const comparisonTable = getComparisonTableHTML();
    const faqHtml = renderFaqSectionHtml('Doorstep Car Wash FAQs', CATEGORY_FAQS['car-wash']);

    if (!pageContainer.dataset.cwHeroBound) {
        pageContainer.dataset.cwHeroBound = '1';
        pageContainer.addEventListener('click', async (e) => {
            if (e.target.closest('#cw-top-banner')) {
                const currentCar = (state.isLoggedIn ? state.userDetails : state.guestSelectedCar)?.selectedVariant;
                if (!currentCar) {
                    const { openCarSelectorModal } = await import('../components/modals/carSelectorModal.js');
                    await openCarSelectorModal({ addMode: false });
                } else {
                    const targetEl = pageContainer.querySelector('.current-vehicle-bar') || pageContainer.querySelector('.service-packages-grid');
                    targetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }
        });
    }

    if (!state.banners || state.banners.length === 0) {
        api.fetchHomepageData().then((data) => {
            if (data?.banners?.length) {
                state.setBanners(data.banners);
                const img = pageContainer.querySelector('.cw-top-banner-img');
                const updated = getCarWashBanner();
                if (img && updated?.imageUrl && img.src !== updated.imageUrl) {
                    img.src = updated.imageUrl;
                    img.alt = updated.title || img.alt;
                }
            }
        }).catch(() => {});
    }

    let vehicleHeaderHtml = `
        <div class="select-car-prompt">
            <i class="fas fa-car-side"></i>
            <h3>Please select your car first</h3>
            <p>This will help us show you the exact vehicle-specific prices for your car.</p>
            <button class="btn" id="select-car-prompt-btn">Select Your Car</button>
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
                    ${modelImageUrl ? `<img src="${modelImageUrl}" alt="${carName}" class="vehicle-image">` : '<i class="fas fa-check-circle"></i>'}
                    <span>Showing services for: <strong>${carName}</strong></span>
                </div>
                <div style="display:flex; gap:10px; align-items:center;">
                    <button class="text-btn" id="change-vehicle-btn">Change Vehicle</button>
                    <button class="compare-btn" onclick="document.getElementById('comparison-section').scrollIntoView({behavior: 'smooth'})">Compare Packages</button>
                </div>
            </div>
        `;
    }

    pageContainer.innerHTML = `
        ${renderCarWashShowcaseHTML()}
        ${vehicleHeaderHtml}
        <div id="car-wash-filter-bar" class="car-wash-filter-bar hidden"></div>
        <div class="service-packages-grid">
            ${Array(6).fill(createSkeletonCardHTML()).join('')}
        </div>
        ${comparisonTable}
        ${faqHtml}
    `;

    const category = 'Car Wash';
    let allCarWashServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());

    if (allCarWashServices.length === 0) {
        try {
            const newServices = await api.fetchServicesByCategory(category);
            state.setServices(newServices);
            allCarWashServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());
        } catch (err) {
            console.error(`Failed to fetch ${category} services:`, err);
            const listContainer = pageContainer.querySelector('.service-packages-grid');
            if (listContainer) listContainer.innerHTML = `<p class="no-data-message">Could not load services. Please try again later.</p>`;
            return;
        }
    }

    analytics.trackViewItemList(allCarWashServices, category);

    const carSize = selectedVariant?.tag?.toLowerCase();
    const prices = carSize
        ? allCarWashServices
            .map(s => {
                if (!s.sizePricing) return null;
                const sizeKey = Object.keys(s.sizePricing).find(k => k.toLowerCase() === carSize);
                return sizeKey ? s.sizePricing[sizeKey] : null;
            })
            .filter(p => p !== undefined && p !== null)
            .map(p => parseFloat(p))
        : [];

    const hasPrices = prices.length > 0;
    const minPrice = hasPrices ? Math.min(...prices) : 0;
    const maxPrice = hasPrices ? Math.max(...prices) : 0;
    
    if (selectedVariant && state.isLoggedIn && hasPrices && minPrice < maxPrice) {
        renderPriceFilterBar(minPrice, maxPrice);
    }

    const currentMaxFilter = selectedVariant ? state.carWashPriceFilter.max : null;
    const filteredServices = allCarWashServices.filter(service => {
        if (!currentMaxFilter) return true;
        if (!service.sizePricing || !carSize) return false;
        const sizeKey = Object.keys(service.sizePricing).find(k => k.toLowerCase() === carSize);
        if (!sizeKey) return false;
        const price = service.sizePricing[sizeKey];
        return price !== undefined && price !== null && parseFloat(price) <= currentMaxFilter;
    });

    renderPaginatedServiceList(
        'car-wash-content',
        '.service-packages-grid',
        sortByPriceAscending(filteredServices),
        createServiceGridCard,
        'car-wash',
        'No car wash services match your filter criteria.'
    );
};