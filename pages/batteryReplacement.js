import { renderPaginatedServiceList, createSkeletonCardHTML } from './servicePages.js';
import { createBatteryProductCardToString, createBatteryProductCard } from '../components/serviceCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { updatePageMetadata } from '../lib/utils.js';
import * as analytics from '../analytics.js';


// --- START: Server-Side String Rendering ---
export const renderBatteryReplacementPageToString = (data) => {
    const { services } = data;
    const servicesHtml = services.length > 0
        ? services.map(service => createBatteryProductCardToString(service)).join('')
        : ''; // Render empty on server to allow client-side skeletons

    return `
        <h1>Battery Replacement</h1>
        <div class="service-packages-grid">
            ${servicesHtml}
        </div>
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---
export const initializeBatteryReplacementPage = async () => {
    updatePageMetadata(
        'Doorstep Battery Replacement | A Big Engine',
        'Get professional, reliable car battery replacement services delivered right to your doorstep in Krishnanagar. Fast, convenient, and hassle-free.'
    );

    const pageContainer = document.getElementById('battery-replacement-content');
    if (!pageContainer) return;

    // Always show skeletons on initialization before fetching data
    pageContainer.innerHTML = `
        <h1>Battery Replacement</h1>
        <div class="service-packages-grid">
            ${Array(6).fill(createSkeletonCardHTML()).join('')}
        </div>
    `;

    const listContainer = pageContainer.querySelector('.service-packages-grid');
    const category = 'Battery Replacement';
    let batteryServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());
    
    if (batteryServices.length === 0) {
        try {
            const newServices = await api.fetchServicesByCategory(category);
            state.setServices(newServices);
            // Retrieve processed services (with slugs) from state to ensure correct links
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