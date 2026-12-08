import { renderPaginatedServiceList, createSkeletonCardHTML, sortByPriceAscending } from './servicePages.js';
import { createServiceGridCardToString, createServiceGridCard } from '../components/serviceCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { updatePageMetadata, escapeHtml } from '../lib/utils.js';
import * as analytics from '../analytics.js';
import { renderCarWashShowcaseHTML, getCarWashBanner } from '../components/carWashShowcase.js';
import { CATEGORY_FAQS, getRouteSeoConfig, renderFaqSectionHtml } from '../lib/seo.js';
import { CAR_WASH_COMPARISON_SECTIONS } from '../components/modals/comparePackagesModal.js';

const CAR_WASH_TABLE_COLUMNS = [
    { key: 'daily-spark', label: 'Daily Spark' },
    { key: 'prime-polish', label: 'Prime Polish' },
    { key: 'corecare-wash', label: 'CoreCare Wash' },
    { key: 'deluxe-spa', label: 'Deluxe Spa' },
    { key: 'big-engine-360', label: '360° Big Engine Care' }
];

const formatComparisonTableCell = (cell) => {
    const text = escapeHtml(cell?.text || 'Not included');
    if (cell?.type === 'included') {
        return `<span class="table-status-cell table-status-included"><i class="fas fa-check-circle check-icon" aria-hidden="true"></i><span>${text}</span></span>`;
    }
    if (cell?.type === 'excluded') {
        return `<span class="table-status-cell table-status-excluded"><i class="fas fa-minus-circle cross-icon" aria-hidden="true"></i><span>${text}</span></span>`;
    }
    if (cell?.type === 'optional') {
        return `<span class="table-status-cell table-status-optional"><i class="fas fa-plus-circle optional-icon" aria-hidden="true"></i><span>${text}</span></span>`;
    }
    return `<span class="table-status-cell table-status-spec">${text}</span>`;
};

// --- Comparison Table HTML Generator ---
const getComparisonTableHTML = () => {
    const rowsHtml = CAR_WASH_COMPARISON_SECTIONS.map(sec => `
        <tr class="comparison-group-row">
            <th scope="colgroup" colspan="${CAR_WASH_TABLE_COLUMNS.length + 1}">${escapeHtml(sec.section)}</th>
        </tr>
        ${sec.rows.map(row => `
            <tr>
                <th scope="row">${escapeHtml(row.feature)}</th>
                ${CAR_WASH_TABLE_COLUMNS.map(col => `<td>${formatComparisonTableCell(row.values[col.key])}</td>`).join('')}
            </tr>
        `).join('')}
    `).join('');

    return `
    <section id="comparison-section" class="comparison-section">
        <div class="comparison-section-header">
            <div>
                <h2>Compare Car Wash Packages</h2>
                <p class="comparison-section-subtitle">View all packages or launch interactive side-by-side comparison to highlight differences.</p>
            </div>
            <button type="button" class="compare-btn compare-packages-btn" data-category="Car Wash">
                <i class="fas fa-columns" aria-hidden="true"></i> Interactive Compare
            </button>
        </div>
        <div class="comparison-table-wrapper">
            <table class="comparison-table">
                <thead>
                    <tr>
                        <th scope="col">Included Services</th>
                        ${CAR_WASH_TABLE_COLUMNS.map(col => `<th scope="col">${escapeHtml(col.label)}</th>`).join('')}
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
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
            <i class="fas fa-car-side" aria-hidden="true"></i>
            <h3>Please select your car first</h3>
            <p>This will help us show you the exact vehicle-specific prices for your car.</p>
            <div class="select-car-prompt-actions">
                <button type="button" class="btn" id="select-car-prompt-btn">Select Your Car</button>
                <button type="button" class="compare-btn compare-packages-btn" data-category="Car Wash">
                    <i class="fas fa-columns" aria-hidden="true"></i> Compare Packages
                </button>
            </div>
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
    
    const selectedCarInfo = state.getActiveCarInfo();
    const selectedVariant = selectedCarInfo?.selectedVariant;
    const comparisonTable = getComparisonTableHTML();
    const faqHtml = renderFaqSectionHtml('Doorstep Car Wash FAQs', CATEGORY_FAQS['car-wash']);

    if (!pageContainer.dataset.cwHeroBound) {
        pageContainer.dataset.cwHeroBound = '1';
        pageContainer.addEventListener('click', async (e) => {
            if (e.target.closest('#cw-top-banner')) {
                const currentCar = state.getActiveCarInfo()?.selectedVariant;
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
            <i class="fas fa-car-side" aria-hidden="true"></i>
            <h3>Please select your car first</h3>
            <p>This will help us show you the exact vehicle-specific prices for your car.</p>
            <div class="select-car-prompt-actions">
                <button type="button" class="btn" id="select-car-prompt-btn">Select Your Car</button>
                <button type="button" class="compare-btn compare-packages-btn" data-category="Car Wash">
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
                    <button type="button" class="compare-btn compare-packages-btn" data-category="Car Wash">
                        <i class="fas fa-columns" aria-hidden="true"></i> Compare Packages
                    </button>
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