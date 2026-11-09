import { renderPaginatedServiceList, createSkeletonCardHTML } from './servicePages.js';
import { createServiceGridCardToString, createServiceGridCard } from '../components/serviceCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { updatePageMetadata } from '../lib/utils.js';
import * as analytics from '../analytics.js';

// --- START: Server-Side String Rendering ---
export const renderServicingPageToString = (data) => {
    const { services } = data;
    const servicesHtml = services.length > 0
        ? services.map(service => createServiceGridCardToString(service)).join('')
        : ''; // Render empty on server to allow client-side skeletons

    return `
        <h1>Servicing</h1>
        <div class="service-packages-grid">
            ${servicesHtml}
        </div>
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---
export const initializeServicingPage = async () => {
    updatePageMetadata(
        'Doorstep Car Servicing | A Big Engine',
        'Get professional, reliable car servicing delivered right to your doorstep in Krishnanagar. Fast, convenient, and hassle-free.'
    );

    const pageContainer = document.getElementById('servicing-content');
    if (!pageContainer) return;

    // Always show skeletons on initialization before fetching data
    pageContainer.innerHTML = `
        <h1>Servicing</h1>
        <div class="service-packages-grid">
            ${Array(6).fill(createSkeletonCardHTML()).join('')}
        </div>
    `;

    const listContainer = pageContainer.querySelector('.service-packages-grid');
    const category = 'Servicing';
    let servicingServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());

    if (servicingServices.length === 0) {
        try {
            const newServices = await api.fetchServicesByCategory(category);
            state.setServices(newServices);
            // Retrieve processed services (with slugs) from state to ensure correct links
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
        servicingServices,
        createServiceGridCard,
        'servicing',
        'No servicing packages are available at the moment.'
    );
};
