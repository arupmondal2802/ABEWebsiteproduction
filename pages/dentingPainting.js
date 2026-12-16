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

const DENTING_BREADCRUMBS = [
    { name: 'Home', path: '/' },
    { name: 'Services', path: '/services' },
    { name: 'Denting & Painting', path: '/services/denting-painting' },
];

const CATEGORY_ALIASES = ['denting & painting', 'denting painting', 'denting and painting'];

const matchesCategory = (segment) => {
    const normalized = (segment || '').trim().toLowerCase();
    return CATEGORY_ALIASES.includes(normalized);
};

// --- START: Server-Side String Rendering ---
export const renderDentingPaintingPageToString = (data) => {
    const { services = [] } = data || {};
    const servicesHtml = services.length > 0
        ? sortByPriceAscending(services).map(service => createServiceGridCardToString(service)).join('')
        : '';

    return `
        ${renderBreadcrumbsHtml(DENTING_BREADCRUMBS)}
        <h1>Car Denting &amp; Colour-Matched Painting in Krishnanagar &amp; Nadia</h1>
        <div class="service-category-notice" role="note">
            <i class="fas fa-truck-pickup" aria-hidden="true"></i>
            <div>
                <strong>Doorstep Pickup &amp; Drop Service (On-Site Doorstep Launching Soon)</strong>
                <p>Denting &amp; Painting is currently provided via convenient <strong>doorstep pickup &amp; drop</strong> to our dedicated paint booth &amp; bodyshop for dust-free, OEM colour-matched finishing — not as an on-site doorstep service yet. Full on-site doorstep denting &amp; painting will be launched in the near future. Orders also require a cart total above <strong>₹1,499</strong> to check out.</p>
            </div>
        </div>
        <div class="service-packages-grid">
            ${servicesHtml}
        </div>
        ${renderFaqSectionHtml('Denting & Painting FAQs', CATEGORY_FAQS['denting-painting'])}
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---
export const initializeDentingPaintingPage = async () => {
    const seo = getRouteSeoConfig('/services/denting-painting', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    const pageContainer = document.getElementById('denting-painting-content');
    if (!pageContainer) return;

    pageContainer.innerHTML = `
        ${renderBreadcrumbsHtml(DENTING_BREADCRUMBS)}
        <h1>Car Denting &amp; Colour-Matched Painting in Krishnanagar &amp; Nadia</h1>
        <div class="service-category-notice" role="note">
            <i class="fas fa-truck-pickup" aria-hidden="true"></i>
            <div>
                <strong>Doorstep Pickup &amp; Drop Service (On-Site Doorstep Launching Soon)</strong>
                <p>Denting &amp; Painting is currently provided via convenient <strong>doorstep pickup &amp; drop</strong> to our dedicated paint booth &amp; bodyshop for dust-free, OEM colour-matched finishing — not as an on-site doorstep service yet. Full on-site doorstep denting &amp; painting will be launched in the near future. Orders also require a cart total above <strong>₹1,499</strong> to check out.</p>
            </div>
        </div>
        <div class="service-packages-grid">
            ${Array(3).fill(createSkeletonCardHTML()).join('')}
        </div>
        ${renderFaqSectionHtml('Denting & Painting FAQs', CATEGORY_FAQS['denting-painting'])}
    `;

    const listContainer = pageContainer.querySelector('.service-packages-grid');
    const category = 'Denting & Painting';
    let dentingPaintingServices = state.services.filter(s => matchesCategory(s.segment));

    if (dentingPaintingServices.length === 0) {
        try {
            const newServices = await api.fetchServicesByCategory(category);
            if (Array.isArray(newServices) && newServices.length > 0) {
                state.setServices(newServices);
                dentingPaintingServices = state.services.filter(s => matchesCategory(s.segment));
            }
        } catch (err) {
            console.error(`Failed to fetch ${category} services:`, err);
            if (listContainer) {
                listContainer.innerHTML = `<p class="no-data-message">Could not load services. Please try again later.</p>`;
            }
            return;
        }
    }

    if (dentingPaintingServices.length === 0) {
        if (listContainer) {
            listContainer.innerHTML = `
                <div class="empty-state-view" style="grid-column: 1 / -1; padding: 48px 20px; text-align: center;">
                    <i class="fas fa-spray-can" style="font-size: 40px; color: var(--brand-primary); margin-bottom: 16px;"></i>
                    <h3>Dent Inspection &amp; Body Painting via Doorstep Pickup &amp; Drop</h3>
                    <p style="max-width: 560px; margin: 10px auto 24px; color: var(--text-secondary);">
                        Get a free dent &amp; scratch assessment, colour-matched panel painting, and bumper restoration quote. Currently carried out via doorstep pickup &amp; drop at our paint booth — on-site doorstep denting &amp; painting will launch in the near future.
                    </p>
                    <div style="display: flex; gap: 12px; justify-content: center; flex-wrap: wrap;">
                        <button type="button" class="btn" id="denting-painting-quote-btn" style="opacity: 1; animation: none;">
                            Request Free Estimate
                        </button>
                        <a href="/services" data-nav-link class="btn" style="opacity: 1; animation: none; background: transparent; color: var(--brand-primary);">
                            Explore All Services
                        </a>
                    </div>
                </div>
            `;
            const quoteBtn = document.getElementById('denting-painting-quote-btn');
            quoteBtn?.addEventListener('click', async () => {
                const { openEnquiryBot } = await import('../components/enquiryBot.js');
                openEnquiryBot('Denting & Painting');
            });
        }
        return;
    }

    analytics.trackViewItemList(dentingPaintingServices, category);

    renderPaginatedServiceList(
        'denting-painting-content',
        '.service-packages-grid',
        sortByPriceAscending(dentingPaintingServices),
        createServiceGridCard,
        'denting-painting',
        'No denting & painting packages are available at the moment.'
    );
};
