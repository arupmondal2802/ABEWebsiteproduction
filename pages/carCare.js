import { renderPaginatedServiceList, createSkeletonCardHTML, sortByPriceAscending } from './servicePages.js';
import { createServiceGridCardToString, createServiceGridCard } from '../components/serviceCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { updatePageMetadata } from '../lib/utils.js';
import * as analytics from '../analytics.js';

// --- START: Server-Side String Rendering ---
export const renderCarCarePageToString = (data) => {
    const { services } = data;
    // Cheapest-first, matching the client render so hydration doesn't reshuffle the grid.
    const servicesHtml = services.length > 0
        ? sortByPriceAscending(services).map(service => createServiceGridCardToString(service)).join('')
        : '';

    return `
        <h1>Car Care</h1>
        <div class="select-car-prompt">
            <i class="fas fa-car-side"></i>
            <h3>Please select your car first</h3>
            <p>This will help us show you the correct prices and services for your vehicle.</p>
            <button class="btn" id="select-car-prompt-btn">Select Your Car</button>
        </div>
        <div class="service-packages-grid">${servicesHtml}</div>
    `;
};
// --- END: Server-Side String Rendering ---


// --- START: Client-Side Initialization & Interactivity ---
export const initializeCarCarePage = async () => {
    updatePageMetadata(
        'Car Care & Detailing Services | A Big Engine',
        'Explore our premium car care and detailing services, including ceramic coating, polishing, and interior deep cleaning, all at your doorstep.'
    );

    const pageContainer = document.getElementById('car-care-content');
    if (!pageContainer) return;

    const selectedCarInfo = state.isLoggedIn ? state.userDetails : state.guestSelectedCar;
    const selectedVariant = selectedCarInfo?.selectedVariant;

    if (!selectedVariant) {
        pageContainer.innerHTML = `
            <h1>Car Care</h1>
            <div class="select-car-prompt">
                <i class="fas fa-car-side"></i>
                <h3>Please select your car first</h3>
                <p>This will help us show you the correct prices and services for your vehicle.</p>
                <button class="btn" id="select-car-prompt-btn">Select Your Car</button>
            </div>
        `;
    } else {
        const carName = selectedCarInfo.selectedVariant.model || 'your vehicle';
        let modelImageUrl = '';
        if (selectedVariant && Array.isArray(state.carDatabase)) {
            const brandData = state.carDatabase.find(b => b.name === selectedVariant.brand);
            if (brandData) {
                const modelKey = Object.keys(brandData.models).find(k => k.toLowerCase() === selectedVariant.model.toLowerCase());
                if (modelKey) modelImageUrl = brandData.models[modelKey]?.image || '';
            }
        }

        pageContainer.innerHTML = `
            <h1>Car Care</h1>
            <div class="current-vehicle-bar">
                <div class="current-vehicle-info">
                    ${modelImageUrl ? `<img src="${modelImageUrl}" alt="${carName}" class="vehicle-image">` : '<i class="fas fa-check-circle"></i>'}
                    <span>Showing services for: <strong>${carName}</strong></span>
                </div>
                <button class="text-btn" id="change-vehicle-btn">Change Vehicle</button>
            </div>
            <div class="service-packages-grid">
                 ${Array(6).fill(createSkeletonCardHTML()).join('')}
            </div>
        `;
        
        const category = 'Car Care';
        let allCarCareServices = state.services.filter(s => s.segment?.trim().toLowerCase() === category.toLowerCase());

        if (allCarCareServices.length === 0) {
            try {
                const newServices = await api.fetchServicesByCategory(category);
                state.setServices(newServices);
                // Retrieve processed services (with slugs) from state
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
            sortByPriceAscending(allCarCareServices), // basic package first, top tier last
            createServiceGridCard,
            'car-care',
            'No car care services available at the moment.'
        );
    }
};