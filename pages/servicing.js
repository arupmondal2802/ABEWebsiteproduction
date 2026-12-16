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

const SERVICING_BREADCRUMBS = [
    { name: 'Home', path: '/' },
    { name: 'Services', path: '/services' },
    { name: 'Car Servicing & Repair', path: '/services/servicing' },
];

// --- START: Server-Side String Rendering ---
export const renderServicingPageToString = (data) => {
    const { services } = data;
    const servicesHtml = services.length > 0
        ? sortByPriceAscending(services).map(service => createServiceGridCardToString(service)).join('')
        : '';

    return `
        ${renderBreadcrumbsHtml(SERVICING_BREADCRUMBS)}
        <h1>Doorstep Car Servicing &amp; Repair in Krishnanagar &amp; Nadia</h1>
        <div class="service-category-notice" role="note">
            <i class="fas fa-tools" aria-hidden="true"></i>
            <div>
                <strong>Minimum Cart Order Above ₹1,499</strong>
                <p>Orders for these services require a cart total above ₹1,499 to check out (only Washing &amp; Detailing and Detailing &amp; Paint Correction have no minimum order limit). Combine repairs or add services to exceed ₹1,499.</p>
            </div>
        </div>
        <div class="service-packages-grid">
            ${servicesHtml}
        </div>
        ${renderFaqSectionHtml(
            'Doorstep Car Servicing, Intervals & Support FAQs',
            CATEGORY_FAQS.servicing,
            'Common questions about periodic car service intervals, genuine oils & OEM filters, and doorstep mechanic support across Krishnanagar & Nadia.'
        )}
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---
export const initializeServicingPage = async () => {
    const seo = getRouteSeoConfig('/services/servicing', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    const pageContainer = document.getElementById('servicing-content');
    if (!pageContainer) return;

    pageContainer.innerHTML = `
        ${renderBreadcrumbsHtml(SERVICING_BREADCRUMBS)}
        <h1>Doorstep Car Servicing &amp; Repair in Krishnanagar &amp; Nadia</h1>
        <div class="service-category-notice" role="note">
            <i class="fas fa-tools" aria-hidden="true"></i>
            <div>
                <strong>Minimum Cart Order Above ₹1,499</strong>
                <p>Orders for these services require a cart total above ₹1,499 to check out (only Washing &amp; Detailing and Detailing &amp; Paint Correction have no minimum order limit). Combine repairs or add services to exceed ₹1,499.</p>
            </div>
        </div>
        <div class="service-packages-grid">
            ${Array(3).fill(createSkeletonCardHTML()).join('')}
        </div>
        ${renderFaqSectionHtml(
            'Doorstep Car Servicing, Intervals & Support FAQs',
            CATEGORY_FAQS.servicing,
            'Common questions about periodic car service intervals, genuine oils & OEM filters, and doorstep mechanic support across Krishnanagar & Nadia.'
        )}
    `;

    const listContainer = pageContainer.querySelector('.service-packages-grid');
    const category = 'Servicing';
    let servicingServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());

    if (servicingServices.length === 0) {
        try {
            const newServices = await api.fetchServicesByCategory(category);
            state.setServices(newServices);
            servicingServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());
        } catch (err) {
            console.error(`Failed to fetch ${category} services:`, err);
            if (listContainer) listContainer.innerHTML = `<p class="no-data-message">Could not load services. Please try again later.</p>`;
            return;
        }
    }

    analytics.trackViewItemList(servicingServices, category);

    renderPaginatedServiceList(
        'servicing-content',
        '.service-packages-grid',
        sortByPriceAscending(servicingServices),
        createServiceGridCard,
        'servicing',
        'No car servicing & repair packages are available at the moment.'
    );
};
