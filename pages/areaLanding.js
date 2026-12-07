// pages/areaLanding.js
import { updatePageMetadata } from '../lib/utils.js';
import {
    SERVICE_AREAS,
    getRouteSeoConfig,
    renderAreaOverviewPageHtml,
    renderAreaCityPageHtml,
} from '../lib/seo.js';

export const renderAreaLandingPageToString = (citySlug = '') => {
    const cleanSlug = String(citySlug || '').trim().toLowerCase();
    const area = SERVICE_AREAS.find((a) => a.slug === cleanSlug);
    return area ? renderAreaCityPageHtml(area) : renderAreaOverviewPageHtml();
};

export const initializeAreaLandingPage = (citySlug = '') => {
    const container = document.getElementById('areas-content');
    if (!container) return;

    const cleanSlug = String(citySlug || '').trim().toLowerCase();
    const area = SERVICE_AREAS.find((a) => a.slug === cleanSlug);
    const routePath = area ? `/areas/${area.slug}` : '/areas';
    const seo = getRouteSeoConfig(routePath, window.location.origin);

    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    container.innerHTML = renderAreaLandingPageToString(cleanSlug);

    if (!container.dataset.areaBound) {
        container.dataset.areaBound = '1';
        container.addEventListener('click', async (e) => {
            const btn = e.target.closest('.area-enquire-btn');
            if (!btn) return;
            const { openEnquiryBot } = await import('../components/enquiryBot.js');
            openEnquiryBot(`Doorstep Car Service (${btn.dataset.area || 'Nadia'})`);
        });
    }
};
