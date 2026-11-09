import * as state from '../state.js';
import { calculateServicePrice } from '../lib/utils.js';

// The services API orders by title (the services table has no sort_order column), so tiered
// packages arrived alphabetically: "A Big Engine 360° Car Care" first, "Daily Spark" third - the
// top tier before the entry one. Cheapest-first is how these packages are meant to be read, and it
// follows the selected vehicle for free because the price is per car size. With no car selected,
// calculateServicePrice falls back to each package's lowest tier, so the order still holds.
export const sortByPriceAscending = (services) => {
    const priceOf = (service) => {
        const n = parseFloat(calculateServicePrice(service).price);
        return Number.isFinite(n) && n > 0 ? n : Infinity; // unpriced entries sink to the bottom
    };
    return services.slice().sort((a, b) => priceOf(a) - priceOf(b) || String(a.title || '').localeCompare(String(b.title || '')));
};

export const createSkeletonCardHTML = () => {
    return `
    <article class="service-grid-card service-card-skeleton">
        <div class="service-card-top">
            <div class="service-card-left" style="width: 100%;">
                <div class="skeleton-line" style="width: 75%; height: 20px; margin-bottom: 12px;"></div>
                <div class="skeleton-line" style="width: 90%; height: 14px; margin-bottom: 8px;"></div>
                <div class="skeleton-line" style="width: 85%; height: 14px; margin-bottom: 8px;"></div>
                <div class="skeleton-line" style="width: 70%; height: 14px; margin-bottom: 12px;"></div>
                <div class="skeleton-line" style="width: 65px; height: 22px; border-radius: 6px;"></div>
            </div>
            <div class="service-card-thumb skeleton-media"></div>
        </div>
        <div class="service-card-price-row">
            <div class="skeleton-line" style="width: 130px; height: 26px; border-radius: 4px;"></div>
        </div>
        <div class="service-card-actions">
            <div class="skeleton-line" style="flex: 1; height: 44px; border-radius: 10px;"></div>
            <div class="skeleton-line" style="flex: 1; height: 44px; border-radius: 10px;"></div>
        </div>
    </article>
    `;
};


const createPaginationControls = (category, totalItems, currentPage) => {
    const totalPages = Math.ceil(totalItems / state.PRODUCTS_PER_PAGE);
    if (totalPages <= 1) return '';

    const prevDisabled = currentPage === 1 ? 'disabled' : '';
    const nextDisabled = currentPage === totalPages ? 'disabled' : '';

    return `
        <div class="pagination-controls">
            <button class="pagination-btn prev" data-category="${category}" data-page="${currentPage - 1}" ${prevDisabled}>
                <i class="fas fa-arrow-left"></i> Previous
            </button>
            <span class="pagination-info">Page ${currentPage} of ${totalPages}</span>
            <button class="pagination-btn next" data-category="${category}" data-page="${currentPage + 1}" ${nextDisabled}>
                Next <i class="fas fa-arrow-right"></i>
            </button>
        </div>
    `;
};

export const renderPaginatedServiceList = (pageId, listSelector, services, cardCreator, category, emptyMessage) => {
    const pageContainer = document.getElementById(pageId);
    if (!pageContainer) return;

    const listContainer = pageContainer.querySelector(listSelector);
    if (!listContainer) return;
    
    const currentPage = state.pagination[category] || 1;
    const startIndex = (currentPage - 1) * state.PRODUCTS_PER_PAGE;
    const endIndex = startIndex + state.PRODUCTS_PER_PAGE;
    const paginatedServices = services.slice(startIndex, endIndex);

    if (services.length === 0) {
        listContainer.innerHTML = `<p class="no-data-message">${emptyMessage}</p>`;
    } else {
        const fragment = document.createDocumentFragment();
        paginatedServices.forEach(service => fragment.appendChild(cardCreator(service)));
        listContainer.innerHTML = ''; // Clear skeletons
        listContainer.appendChild(fragment);
    }

    const oldPagination = pageContainer.querySelector('.pagination-controls');
    oldPagination?.remove();

    const paginationHtml = createPaginationControls(category, services.length, currentPage);
    const mainElement = pageContainer.querySelector('main') || pageContainer;
    mainElement.insertAdjacentHTML('beforeend', paginationHtml);
};



 