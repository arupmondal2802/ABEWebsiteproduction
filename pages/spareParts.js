import { updatePageMetadata } from '../lib/utils.js';

export const renderSparePartsPage = () => {
    const container = document.getElementById('spare-parts-content');
    if (!container) return;

    updatePageMetadata(
        'Car Spare Parts (Coming Soon) | A Big Engine',
        'Genuine and high-quality car spare parts will soon be available for order and doorstep installation. Stay tuned!'
    );

    container.innerHTML = `
        <div class="empty-state-view" style="padding-top: 50px;">
            <i class="fas fa-cogs"></i>
            <h3>Car Spare Parts are Coming Soon!</h3>
            <p>We're building our inventory to provide you with reliable, genuine spare parts for all your car needs.<br>This service will be available shortly.</p>
            <a href="/services" data-nav-link class="btn">Explore Other Services</a>
        </div>
    `;
};
