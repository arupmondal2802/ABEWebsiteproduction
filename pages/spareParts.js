import { updatePageMetadata } from '../lib/utils.js';
import { getRouteSeoConfig, renderBreadcrumbsHtml } from '../lib/seo.js';

export const renderSparePartsPageToString = () => `
    <div class="container">
        ${renderBreadcrumbsHtml([
            { name: 'Home', path: '/' },
            { name: 'Services', path: '/services' },
            { name: 'Spare Parts', path: '/services/spare-parts' },
        ])}
        <div class="empty-state-view" style="padding-top: 32px;">
            <i class="fas fa-cogs" aria-hidden="true"></i>
            <h1>Car Spare Parts in Krishnanagar &amp; Nadia (Coming Soon)</h1>
            <p>We're building our inventory of genuine OEM &amp; OES spare parts for all Indian car brands.<br>Explore our available doorstep services or submit an enquiry for specific part requests.</p>
            <a href="/services" data-nav-link class="btn">Explore Other Services</a>
        </div>
    </div>
`;

export const renderSparePartsPage = () => {
    const container = document.getElementById('spare-parts-content');
    if (!container) return;

    const seo = getRouteSeoConfig('/services/spare-parts', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    container.innerHTML = renderSparePartsPageToString();
};
