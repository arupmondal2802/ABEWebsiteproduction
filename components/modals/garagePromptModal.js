import * as state from '../../state.js';
import { escapeHtml } from '../../lib/utils.js';

let activeResolve = null;
let previousFocusedEl = null;

const findModelImage = (variant) => {
    if (!variant?.brand || !variant?.model || !Array.isArray(state.carDatabase)) return '';
    const brandData = state.carDatabase.find(
        (b) => b?.name && b.name.toLowerCase() === String(variant.brand).trim().toLowerCase()
    );
    if (!brandData?.models) return '';
    const modelKey = Object.keys(brandData.models).find(
        (k) => k.toLowerCase() === String(variant.model).trim().toLowerCase()
    );
    return modelKey ? (brandData.models[modelKey]?.image || '') : '';
};

const ensureModalElement = () => {
    let modal = document.getElementById('garage-prompt-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'garage-prompt-modal';
    modal.className = 'modal-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'garage-prompt-title');
    modal.tabIndex = -1;
    modal.innerHTML = `
        <div class="modal-content garage-prompt-modal-content">
            <div class="modal-header">
                <span class="modal-nav-btn" aria-hidden="true"></span>
                <h3 id="garage-prompt-title">Add Car to Garage?</h3>
                <button type="button" class="modal-nav-btn" id="garage-prompt-close-btn" aria-label="Close prompt">&times;</button>
            </div>
            <div class="modal-body garage-prompt-body">
                <div id="garage-prompt-car-preview" class="garage-prompt-car-preview"></div>
                <p id="garage-prompt-copy" class="garage-prompt-copy"></p>
                <div class="garage-prompt-actions">
                    <button type="button" class="auth-btn garage-prompt-yes-btn" id="garage-prompt-yes-btn">
                        <i class="fas fa-warehouse" aria-hidden="true"></i> Yes, Add to Garage
                    </button>
                    <button type="button" class="garage-prompt-no-btn" id="garage-prompt-no-btn">
                        No, Just Check Prices
                    </button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    const resolveChoice = (choice) => {
        if (!activeResolve) {
            modal.classList.add('hidden');
            return;
        }
        const resolver = activeResolve;
        activeResolve = null;
        modal.classList.add('hidden');
        document.body.style.overflow = '';
        if (previousFocusedEl && typeof previousFocusedEl.focus === 'function') {
            previousFocusedEl.focus();
            previousFocusedEl = null;
        }
        resolver(choice);
    };

    modal.querySelector('#garage-prompt-yes-btn')?.addEventListener('click', () => resolveChoice(true));
    modal.querySelector('#garage-prompt-no-btn')?.addEventListener('click', () => resolveChoice(false));
    modal.querySelector('#garage-prompt-close-btn')?.addEventListener('click', () => resolveChoice(false));
    modal.addEventListener('click', (e) => {
        if (e.target === modal) resolveChoice(false);
    });

    return modal;
};

/**
 * Prompts a newly logged-in user asking if they want to save the selected car
 * to their Garage & Profile (and Customer DB).
 * Returns Promise<boolean>.
 */
export const promptAddCarToGarage = ({ carData, source = 'price-check' } = {}) => {
    const variant = carData?.selectedVariant;
    if (!variant) return Promise.resolve(false);

    if (activeResolve) {
        activeResolve(false);
        activeResolve = null;
    }

    const modal = ensureModalElement();
    const previewEl = modal.querySelector('#garage-prompt-car-preview');
    const copyEl = modal.querySelector('#garage-prompt-copy');
    const noBtn = modal.querySelector('#garage-prompt-no-btn');

    const titleText = [variant.brand, variant.model].filter(Boolean).join(' ') || carData.carBrandModel || 'Selected Car';
    const metaParts = [variant.name, variant.tag, variant.fuel_type].filter(Boolean);
    const modelImg = findModelImage(variant);

    if (previewEl) {
        previewEl.innerHTML = `
            ${modelImg
                ? `<img src="${escapeHtml(modelImg)}" alt="${escapeHtml(titleText)}" class="garage-prompt-car-img" referrerpolicy="no-referrer">`
                : `<div class="garage-prompt-car-fallback"><i class="fas fa-car" aria-hidden="true"></i></div>`}
            <div class="garage-prompt-car-details">
                <strong>${escapeHtml(titleText)}</strong>
                ${metaParts.length > 0 ? `<span>${escapeHtml(metaParts.join(' · '))}</span>` : ''}
            </div>
        `;
    }

    if (copyEl) {
        copyEl.textContent = source === 'login'
            ? 'Would you like to save this selected car to your Garage and Profile for future bookings?'
            : 'Would you like to save this car to your Garage and Profile so you get instant car-specific prices next time?';
    }

    if (noBtn) {
        noBtn.textContent = source === 'login' ? 'No, Skip for Now' : 'No, Just Check Prices';
    }

    previousFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    modal.classList.remove('hidden');

    return new Promise((resolve) => {
        activeResolve = resolve;
        setTimeout(() => {
            modal.querySelector('#garage-prompt-yes-btn')?.focus();
        }, 50);
    });
};
