import { createSkeletonCardHTML } from './servicePages.js';
import { createServiceGridCardToString, createServiceGridCard } from '../components/serviceCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { updatePageMetadata, calculateServicePrice } from '../lib/utils.js';
import * as analytics from '../analytics.js';
import { slugify } from '../dom-helpers.js';
import { isProtectionService } from './ppfCeramicGraphene.js';
import {
    CATEGORY_FAQS,
    getRouteSeoConfig,
    renderBreadcrumbsHtml,
    renderServiceableAreasSectionHtml,
    renderFaqSectionHtml,
} from '../lib/seo.js';

const CATEGORIES = [
    { id: 'all', label: 'All Services', icon: 'fas fa-th-large' },
    { id: 'car wash', label: 'Washing & Detailing', icon: 'fas fa-soap' },
    { id: 'servicing', label: 'Car Servicing & Repair', icon: 'fas fa-tools' },
    { id: 'car care', label: 'Detailing & Paint Correction', icon: 'fas fa-sparkles' },
    { id: 'ppf-ceramic-graphene', label: 'PPF, Ceramic & Graphene', icon: 'fas fa-shield-alt' },
    { id: 'denting & painting', label: 'Denting & Painting', icon: 'fas fa-spray-can' },
    { id: 'tyre replacement', label: 'Tyre & Wheel Care', icon: 'fas fa-dharmachakra' },
    { id: 'battery replacement', label: 'Battery & Jumpstart', icon: 'fas fa-car-battery' }
];

let currentCategory = 'all';
let searchQuery = '';
let currentSort = 'popular';

const getSortedServices = (list, sortType) => {
    const sorted = [...list];
    switch (sortType) {
        case 'price-asc':
            return sorted.sort((a, b) => {
                const pa = parseFloat(calculateServicePrice(a).price) || 0;
                const pb = parseFloat(calculateServicePrice(b).price) || 0;
                return pa - pb;
            });
        case 'price-desc':
            return sorted.sort((a, b) => {
                const pa = parseFloat(calculateServicePrice(a).price) || 0;
                const pb = parseFloat(calculateServicePrice(b).price) || 0;
                return pb - pa;
            });
        case 'title':
            return sorted.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
        default:
            return sorted;
    }
};

// --- START: Server-Side String Rendering ---
export const renderAllServicesPageToString = (data) => {
    const services = data?.services || [];
    const cardsHtml = services.length > 0
        ? services.map(s => createServiceGridCardToString(s)).join('')
        : '<p class="no-data-message" style="grid-column: 1 / -1; text-align: center; padding: 40px;">No services available right now.</p>';

    const pillsHtml = CATEGORIES.map((cat, idx) => `
        <button type="button" class="category-pill ${idx === 0 ? 'active' : ''}" data-category="${cat.id}">
            <i class="${cat.icon}"></i> <span>${cat.label}</span>
        </button>
    `).join('');

    return `
        ${renderBreadcrumbsHtml([
            { name: 'Home', path: '/' },
            { name: 'All Services', path: '/services' },
        ])}
        <div class="all-services-header">
            <h1>All Doorstep Car Services in Krishnanagar &amp; Nadia</h1>
            <p class="all-services-subtitle">Certified automotive care delivered to your home or office across Krishnanagar, Ranaghat, Santipur, Kalyani &amp; Nadia.</p>
        </div>
        <div class="all-services-controls">
            <div class="all-services-pills" id="all-services-category-pills">
                ${pillsHtml}
            </div>
            <div class="all-services-search-wrapper">
                <i class="fas fa-search search-icon"></i>
                <input type="text" id="all-services-search-input" placeholder="Search doorstep services..." autocomplete="off">
            </div>
        </div>
        <div class="all-services-meta-bar">
            <span id="all-services-count" class="all-services-count">Showing ${services.length} services</span>
            <div class="all-services-sort">
                <label for="all-services-sort-select">Sort by:</label>
                <select id="all-services-sort-select">
                    <option value="popular">Most Popular</option>
                    ${state.isLoggedIn ? '<option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option>' : ''}
                    <option value="title">Name (A-Z)</option>
                </select>
            </div>
        </div>
        <div class="service-packages-grid" id="all-services-grid">
            ${cardsHtml}
        </div>
        ${renderServiceableAreasSectionHtml()}
        ${renderFaqSectionHtml('Frequently Asked Questions', CATEGORY_FAQS.home)}
    `;
};
// --- END: Server-Side String Rendering ---

// --- START: Client-Side Interactive Initialization ---
export const initializeAllServicesPage = async () => {
    const seo = getRouteSeoConfig('/services', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    const pageContainer = document.getElementById('all-services-content');
    if (!pageContainer) return;

    window.scrollTo(0, 0);

    // Initial render of page structure if empty
    if (!pageContainer.querySelector('#all-services-grid')) {
        pageContainer.innerHTML = `
            ${renderBreadcrumbsHtml([
                { name: 'Home', path: '/' },
                { name: 'All Services', path: '/services' },
            ])}
            <div class="all-services-header">
                <h1>All Doorstep Car Services in Krishnanagar &amp; Nadia</h1>
                <p class="all-services-subtitle">Certified automotive care delivered to your home or office across Krishnanagar, Ranaghat, Santipur, Kalyani &amp; Nadia.</p>
            </div>
            <div class="all-services-controls">
                <div class="all-services-pills" id="all-services-category-pills"></div>
                <div class="all-services-search-wrapper">
                    <i class="fas fa-search search-icon"></i>
                    <input type="text" id="all-services-search-input" placeholder="Search doorstep services (e.g. Foam Wash, Servicing, Ceramic)..." autocomplete="off">
                </div>
            </div>
            <div class="all-services-meta-bar">
                <span id="all-services-count" class="all-services-count">Loading services...</span>
                <div class="all-services-sort">
                    <label for="all-services-sort-select">Sort by:</label>
                    <select id="all-services-sort-select">
                        <option value="popular">Most Popular</option>
                        ${state.isLoggedIn ? '<option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option>' : ''}
                        <option value="title">Name (A-Z)</option>
                    </select>
                </div>
            </div>
            <div class="service-packages-grid" id="all-services-grid"></div>
            ${renderServiceableAreasSectionHtml()}
            ${renderFaqSectionHtml('Frequently Asked Questions', CATEGORY_FAQS.home)}
        `;
    }

    const grid = pageContainer.querySelector('#all-services-grid');
    const pillsContainer = pageContainer.querySelector('#all-services-category-pills');
    const searchInput = pageContainer.querySelector('#all-services-search-input');
    const sortSelect = pageContainer.querySelector('#all-services-sort-select');
    const countDisplay = pageContainer.querySelector('#all-services-count');

    // Show skeletons while loading if empty
    if (grid && state.services.length === 0 && grid.children.length === 0) {
        grid.innerHTML = Array(6).fill(createSkeletonCardHTML()).join('');
    }

    // Render category filter pills
    if (pillsContainer) {
        pillsContainer.innerHTML = CATEGORIES.map(cat => `
            <button type="button" class="category-pill ${cat.id === currentCategory ? 'active' : ''}" data-category="${cat.id}">
                <i class="${cat.icon}"></i> <span>${cat.label}</span>
            </button>
        `).join('');

        pillsContainer.querySelectorAll('.category-pill').forEach(btn => {
            btn.addEventListener('click', () => {
                pillsContainer.querySelectorAll('.category-pill').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentCategory = btn.dataset.category;
                renderServices();
            });
        });
    }

    // Search input handler
    if (searchInput) {
        searchInput.value = searchQuery;
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value.trim().toLowerCase();
            renderServices();
        });
    }

    // Sort select handler
    if (!state.isLoggedIn && (currentSort === 'price-asc' || currentSort === 'price-desc')) {
        currentSort = 'popular';
    }
    if (sortSelect) {
        sortSelect.innerHTML = `
            <option value="popular">Most Popular</option>
            ${state.isLoggedIn ? '<option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option>' : ''}
            <option value="title">Name (A-Z)</option>
        `;
        sortSelect.value = currentSort;
        sortSelect.addEventListener('change', (e) => {
            currentSort = e.target.value;
            renderServices();
        });
    }

    // Fetch services if not already loaded in state
    try {
        if (state.services.length === 0) {
            const all = await api.fetchAllServices();
            state.setServices(all);
        }
    } catch (err) {
        console.error('Failed to load all services:', err);
        if (grid) {
            grid.innerHTML = '<p class="no-data-message" style="grid-column: 1 / -1; text-align: center; padding: 40px;">Could not load services. Please check your connection and try again.</p>';
        }
        return;
    }

    const renderServices = () => {
        if (!grid) return;

        let filtered = state.services.filter(s => {
            if (!s || !s.title) return false;
            // Category filter
            if (currentCategory !== 'all') {
                const seg = (s.segment || '').toLowerCase().trim();
                if (currentCategory === 'ppf-ceramic-graphene') {
                    if (!isProtectionService(s)) return false;
                } else if (currentCategory === 'denting & painting') {
                    if (!['denting & painting', 'denting painting', 'denting and painting'].includes(seg)) return false;
                } else if (seg !== currentCategory) {
                    return false;
                }
            }
            // Search filter
            if (searchQuery) {
                const matchTitle = s.title.toLowerCase().includes(searchQuery);
                const matchSeg = (s.segment || '').toLowerCase().includes(searchQuery);
                const matchDesc = (s.description || s.tagline || '').toLowerCase().includes(searchQuery);
                if (!matchTitle && !matchSeg && !matchDesc) return false;
            }
            return true;
        });

        const sorted = getSortedServices(filtered, currentSort);

        if (countDisplay) {
            countDisplay.textContent = `Showing ${sorted.length} service${sorted.length === 1 ? '' : 's'}`;
        }

        grid.innerHTML = '';
        if (sorted.length === 0) {
            grid.innerHTML = `
                <div class="no-services-found" style="grid-column: 1 / -1; text-align: center; padding: 60px 20px;">
                    <i class="fas fa-search" style="font-size: 36px; color: var(--text-muted); margin-bottom: 15px; display: block;"></i>
                    <h3 style="font-size: 18px; margin-bottom: 8px;">No matching services found</h3>
                    <p style="color: var(--text-secondary); font-size: 14px;">Try modifying your search or picking another category.</p>
                </div>
            `;
            return;
        }

        const fragment = document.createDocumentFragment();
        sorted.forEach(service => {
            const card = createServiceGridCard(service);
            fragment.appendChild(card);
        });
        grid.appendChild(fragment);
        analytics.trackViewItemList(sorted, currentCategory === 'all' ? 'All Services' : currentCategory);
    };

    renderServices();
};
