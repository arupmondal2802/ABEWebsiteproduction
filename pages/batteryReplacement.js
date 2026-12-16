import { renderPaginatedServiceList, createSkeletonCardHTML } from './servicePages.js';
import { createBatteryProductCardToString, createBatteryProductCard } from '../components/serviceCard.js';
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

const BATTERY_BREADCRUMBS = [
    { name: 'Home', path: '/' },
    { name: 'Services', path: '/services' },
    { name: 'Battery Replacement', path: '/services/battery-replacement' },
];

// --- START: Server-Side String Rendering ---
export const renderBatteryReplacementPageToString = (data) => {
    const { services } = data;
    const servicesHtml = services.length > 0
        ? services.map(service => createBatteryProductCardToString(service)).join('')
        : '';

    return `
        ${renderBreadcrumbsHtml(BATTERY_BREADCRUMBS)}
        <h1>Doorstep Car Battery Replacement &amp; Jumpstart in Krishnanagar &amp; Nadia</h1>
        <div class="service-category-notice" role="note">
            <i class="fas fa-car-battery" aria-hidden="true"></i>
            <div>
                <strong>Minimum Cart Order Above ₹1,499</strong>
                <p>Orders for battery services require a cart total above ₹1,499 to check out (only Washing &amp; Detailing and Detailing &amp; Paint Correction have no minimum order limit).</p>
            </div>
        </div>
        <div class="service-packages-grid">
            ${servicesHtml}
        </div>
        ${renderFaqSectionHtml('Car Battery Replacement FAQs', CATEGORY_FAQS['battery-replacement'])}
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---
export const initializeBatteryReplacementPage = async () => {
    const seo = getRouteSeoConfig('/services/battery-replacement', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    const pageContainer = document.getElementById('battery-replacement-content');
    if (!pageContainer) return;

    pageContainer.innerHTML = `
        ${renderBreadcrumbsHtml(BATTERY_BREADCRUMBS)}
        <h1>Doorstep Car Battery Replacement &amp; Jumpstart in Krishnanagar &amp; Nadia</h1>
        <div class="service-category-notice" role="note">
            <i class="fas fa-car-battery" aria-hidden="true"></i>
            <div>
                <strong>Minimum Cart Order Above ₹1,499</strong>
                <p>Orders for battery services require a cart total above ₹1,499 to check out (only Washing &amp; Detailing and Detailing &amp; Paint Correction have no minimum order limit).</p>
            </div>
        </div>
        <div class="service-packages-grid">
            ${Array(6).fill(createSkeletonCardHTML()).join('')}
        </div>
        ${renderFaqSectionHtml('Car Battery Replacement FAQs', CATEGORY_FAQS['battery-replacement'])}
    `;

    const listContainer = pageContainer.querySelector('.service-packages-grid');
    const category = 'Battery Replacement';
    let batteryServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());
    
    if (batteryServices.length === 0) {
        try {
            const newServices = await api.fetchServicesByCategory(category);
            state.setServices(newServices);
            batteryServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());
        } catch (err) {
            console.error(`Failed to fetch ${category} services:`, err);
            if(listContainer) listContainer.innerHTML = `<p class="no-data-message">Could not load services. Please try again later.</p>`;
            return;
        }
    }
    
    analytics.trackViewItemList(batteryServices, 'Battery Replacement');
    
    renderPaginatedServiceList(
        'battery-replacement-content',
        '.service-packages-grid',
        batteryServices,
        createBatteryProductCard,
        'battery-replacement',
        'No battery replacement services are available at the moment.'
    );
};