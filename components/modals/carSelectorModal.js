import * as state from '../../state.js';
import * as api from '../../api.js';
import { setAsyncImage, setButtonLoadingState } from '../../dom-helpers.js';
import { showNotification } from '../../lib/utils.js';
import { navigate } from '../../router.js';

const renderCarGrid = items => {
    if (!items || items.length === 0) return '<p class="no-data-message">No items found.</p>';
    return `<div class="modal-step-grid">
        ${items.map(item => `
            <div class="grid-item" data-id="${item.name}" role="button" tabindex="0">
                <div class="main-image-container">
                    <img class="car" src="" data-src="${item.image || item.logo}" alt="${item.name}" loading="lazy">
                </div>
                <p>${item.name}</p>
            </div>
        `).join('')}
    </div>`;
};

const renderVariantList = variants => {
    return `<div class="variant-list">
        ${variants.map(v => `<div class="list-item" data-id="${v.name}" role="button" tabindex="0">${v.name}</div>`).join('')}
    </div>`;
};

const renderConfirmationView = (variant, modelImage) => {
    const fuelType = variant.fuel_type || 'N/A';
    const tag = variant.tag || 'N/A';
    return `
        <div class="confirmation-view">
            <div class="main-image-container">
                <img src="${modelImage}" alt="${variant.model}">
            </div>
            <h4>${variant.brand} ${variant.model}</h4>
            <p>${variant.name}</p>
            <div class="confirmation-details">
                <div class="detail-row"><strong>Type:</strong> <span>${tag}</span></div>
                <div class="detail-row"><strong>Fuel Type:</strong> <span>${fuelType}</span></div>
            </div>
            <div class="confirmation-buttons">
                <button class="change-btn" data-action="change-car-selection">Change</button>
                <button class="done-btn" data-action="confirm-car-selection">Done</button>
            </div>
        </div>
    `;
};

export const updateCarView = () => {
    const modal = document.getElementById('car-selection-modal');
    if (!modal || !state.carDatabase) return;
    const { step, brand, model } = state.selectionState;
    const title = modal.querySelector('#modal-title');
    const content = modal.querySelector('#modal-step-content');
    const backBtn = modal.querySelector('#modal-back-btn');
    const searchContainer = modal.querySelector('#modal-search-container');
    const searchInput = modal.querySelector('#modal-search-input');
    modal.querySelectorAll('.progress-step').forEach(el => {
        el.classList.remove('active', 'completed');
        if (el.dataset.step === step) el.classList.add('active');
        if (step === 'model' && el.dataset.step === 'brand') el.classList.add('completed');
        if (step === 'variant' && ['brand', 'model'].includes(el.dataset.step)) el.classList.add('completed');
        if (step === 'confirmation') el.classList.add('completed');
    });
    backBtn.classList.toggle('hidden', step === 'brand');
    searchContainer.classList.toggle('hidden', !['brand', 'model'].includes(step));
    if (searchInput) searchInput.value = '';
    const findIgnoreCase = (collection, key, value) => {
        if (!value || !Array.isArray(collection)) return undefined;
        return collection.find(item => item && item[key] && item[key].toUpperCase() === value.toUpperCase());
    };
    if (step === 'brand') {
        title.textContent = 'SELECT BRAND';
        if (searchInput) searchInput.placeholder = 'Search for brand...';
        content.innerHTML = renderCarGrid(state.carDatabase);
    } else if (step === 'model') {
        title.textContent = 'SELECT MODEL';
        if (searchInput) searchInput.placeholder = 'Search for model...';
        const brandData = findIgnoreCase(state.carDatabase, 'name', brand);
        if (brandData && brandData.models) {
            const modelsArray = Object.entries(brandData.models).map(([name, modelDetails]) => ({ name, ...modelDetails }));
            content.innerHTML = renderCarGrid(modelsArray);
        } else {
            content.innerHTML = '<p class="no-data-message">No models found for this brand.</p>';
        }
    } else if (step === 'variant') {
        title.textContent = 'SELECT VARIANT';
        const brandData = findIgnoreCase(state.carDatabase, 'name', brand);
        let modelData = null;
        if (brandData && brandData.models && model) {
            const modelKey = Object.keys(brandData.models).find(key => key.toUpperCase() === model.toUpperCase());
            if (modelKey) modelData = brandData.models[modelKey];
        }
        const variants = modelData?.variants;
        let variantsArray = [];
        if (variants) {
            if (Array.isArray(variants)) {
                variantsArray = variants;
            } else if (typeof variants === 'object') {
                variantsArray = Object.entries(variants).map(([name, details]) => ({ name, ...details }));
            }
        }
        content.innerHTML = variantsArray.length > 0 ? renderVariantList(variantsArray) : '<p class="no-data-message">No variants found.</p>';
    } else if (step === 'confirmation') {
        title.textContent = 'CONFIRM SELECTION';
        const brandData = findIgnoreCase(state.carDatabase, 'name', brand);
        let modelData = null;
        if (brandData && brandData.models && model) {
            const modelKey = Object.keys(brandData.models).find(key => key.toUpperCase() === model.toUpperCase());
            if (modelKey) modelData = brandData.models[modelKey];
        }
        let variantData = null;
        if (modelData?.variants) {
            const variants = modelData.variants;
            let variantsArray = [];
            if (Array.isArray(variants)) {
                variantsArray = variants;
            } else if (typeof variants === 'object') {
                variantsArray = Object.entries(variants).map(([name, details]) => ({ name, ...details }));
            }
            variantData = findIgnoreCase(variantsArray, 'name', state.selectionState.variant);
        }
        let finalVariantData = null;
        if (variantData) {
            finalVariantData = { ...variantData, brand: brand, model: model };
        }
        content.innerHTML = finalVariantData ? renderConfirmationView(finalVariantData, modelData.image) : '<p class="no-data-message">Selection could not be confirmed.</p>';
    }
    content.querySelectorAll('img[data-src]').forEach(img => setAsyncImage(img, img.dataset.src, '110px'));
};
// The modal's search box had no listener anywhere - a dead control, which left a phone user
// scrolling the entire brand grid two columns at a time. Filters the rendered step in place rather
// than re-rendering, so the lazy-loaded brand logos aren't re-fetched on every keystroke.
export const filterCarView = (query) => {
    const content = document.querySelector('#car-selection-modal #modal-step-content');
    if (!content) return;
    const q = query.trim().toLowerCase();
    const items = content.querySelectorAll('.grid-item, .list-item');
    if (items.length === 0) return;
    let matches = 0;
    items.forEach(item => {
        const isMatch = !q || (item.dataset.id || '').toLowerCase().includes(q);
        item.classList.toggle('hidden', !isMatch);
        if (isMatch) matches++;
    });
    let empty = content.querySelector('.car-search-empty');
    if (matches === 0) {
        if (!empty) {
            empty = document.createElement('p');
            empty.className = 'no-data-message car-search-empty';
            content.appendChild(empty);
        }
        empty.textContent = `No matches for "${query.trim()}".`;
    } else if (empty) {
        empty.remove();
    }
};

export const goBackCar = () => {
    const { step } = state.selectionState;
    const newSelection = { ...state.selectionState };
    if (step === 'model') newSelection.step = 'brand';
    else if (step === 'variant') newSelection.step = 'model';
    else if (step === 'confirmation') newSelection.step = 'variant';
    state.setSelectionState(newSelection);
    updateCarView();
};
// The single entry point for opening the picker. state.carDatabase is fetched lazily (~500ms after
// the load event, so it doesn't compete with the hero image), and updateCarView() silently no-ops
// when it isn't there yet with nothing to re-render it afterward. Every caller that opened the
// modal itself has independently shipped that blank-grid bug, so they all route through here now.
export const openCarSelectorModal = async ({ addMode = false } = {}) => {
    const modal = document.getElementById('car-selection-modal');
    if (!modal) return;
    state.setAddCarMode(addMode);
    state.resetSelectionState();
    modal.classList.remove('hidden');
    modal.focus();
    if (!state.carDatabase) {
        const content = modal.querySelector('#modal-step-content');
        if (content) content.innerHTML = '<div class="content-loader"><div class="loading-spinner"></div></div>';
        try {
            await api.fetchCarDatabase(); // sets state.carDatabase itself, and caches
        } catch (err) {
            console.error('Failed to load car database:', err);
            if (content) content.innerHTML = '<p class="no-data-message">Could not load car brands. Please try again.</p>';
            return;
        }
    }
    updateCarView();
};

export const updateCarSelectorDisplay = () => {
    const trigger = document.getElementById('car-selector-trigger');
    if (!trigger) return;
    const carIsSelected = state.isLoggedIn ? state.userDetails?.selectedVariant : state.guestSelectedCar?.selectedVariant;
    const selectedCar = state.isLoggedIn ? state.userDetails : state.guestSelectedCar;
    if (carIsSelected) {
        let modelImageUrl = '';
        if (Array.isArray(state.carDatabase)) {
            const brandData = state.carDatabase.find(b => b.name === selectedCar.selectedVariant.brand);
            if (brandData) {
                const modelKey = Object.keys(brandData.models).find(k => k.toLowerCase() === selectedCar.selectedVariant.model.toLowerCase());
                if (modelKey) {
                    modelImageUrl = brandData.models[modelKey]?.image || '';
                }
            }
        }
        trigger.innerHTML = `
            <div class="car-info">
                ${modelImageUrl ? `<img src="${modelImageUrl}" class="car-thumb" alt="${selectedCar.selectedVariant.model}">` : '<i class="fas fa-car-alt"></i>'}
                <span>${selectedCar.selectedVariant.model}</span>
            </div>
            <i class="fas fa-chevron-right"></i>
        `;
    } else {
        trigger.innerHTML = `
             <div class="car-info">
                <i class="fas fa-car-alt"></i>
                <span>Select Your Car</span>
            </div>
            <i class="fas fa-chevron-right"></i>
        `;
    }
};
export const handleCarSelectionConfirm = async button => {
    setButtonLoadingState(button, true);
    const { brand, model, variant } = state.selectionState;
    // Add car mode: save to user cars list instead of setting as primary car
    const { brand: b, model: m, variant: v } = state.selectionState;
    if (state.addCarMode) {
        const findIC = (col, key, val) => val && Array.isArray(col) ? col.find(i => i && i[key] && i[key].toUpperCase() === val.toUpperCase()) : undefined;
        const bData = findIC(state.carDatabase, 'name', b);
        let mData = null;
        if (bData?.models && m) { const mKey = Object.keys(bData.models).find(k => k.toUpperCase() === m.toUpperCase()); if (mKey) mData = bData.models[mKey]; }
        let vData = null;
        if (mData?.variants) { let vArr = Array.isArray(mData.variants) ? mData.variants : Object.entries(mData.variants).map(([name,details])=>({name,...details})); vData = findIC(vArr,'name',v); }
        const finalVariant = vData ? { ...vData, brand: b, model: m } : { brand: b, model: m, name: v };
        const carData = { carBrandModel: b + ' ' + m, selectedVariant: finalVariant };
        const { addCarToList, setCarAsCurrent } = await import('../../pages/myCars.js');
        const newCar = addCarToList(carData);
        state.setAddCarMode(false);
        // A user with no current vehicle who adds their first car previously stayed on
        // "Select Your Car" in the header, with no way to promote it. The first car added is
        // always the current one; later additions leave the existing choice alone.
        const isFirstCar = !state.userDetails?.selectedVariant;
        if (isFirstCar) await setCarAsCurrent(newCar);
        showNotification(carData.carBrandModel + (isFirstCar ? ' is now your current car!' : ' added to My Cars!'), 'success');
        document.getElementById('car-selection-modal')?.classList.add('hidden');
        setButtonLoadingState(button, false);
        const { navigate } = await import('../../router.js');
        await navigate('/my-cars');
        return;
    }
    const findIgnoreCase = (collection, key, value) => {
        if (!value || !Array.isArray(collection)) return undefined;
        return collection.find(item => item && item[key] && item[key].toUpperCase() === value.toUpperCase());
    };
    const brandData = findIgnoreCase(state.carDatabase, 'name', brand);
    let modelData = null;
    if (brandData?.models && model) {
        const modelKey = Object.keys(brandData.models).find(key => key.toUpperCase() === model.toUpperCase());
        if (modelKey) modelData = brandData.models[modelKey];
    }
    let variantData = null;
    if (modelData?.variants) {
        let variantsArray = Array.isArray(modelData.variants) ? modelData.variants : Object.entries(modelData.variants).map(([name, details]) => ({ name, ...details }));
        variantData = findIgnoreCase(variantsArray, 'name', variant);
    }
    if (variantData) {
        const finalVariantData = { ...variantData, brand: brand, model: model };
        const carDataForState = { carBrandModel: `${brand} ${model}`, selectedVariant: finalVariantData };
        if (state.isLoggedIn && state.userDetails) {
            const updatedDetails = { ...state.userDetails, ...carDataForState };
            state.setUserDetails(updatedDetails);
            await api.saveCurrentUserProfile();
        } else {
            state.setGuestSelectedCar(carDataForState);
        }
        showNotification(`${carDataForState.carBrandModel} selected!`, 'success');
        
        const currentPath = window.location.pathname;
        // Check if the current page is a service page where prices depend on the selected car.
        const isDynamicPricePage = [
            '/services/car-wash',
            '/services/car-care',
            '/services/tyre-replacement',
        ].some(basePath => currentPath.startsWith(basePath));

        if (isDynamicPricePage) {
            // Re-run the router for the current page to refresh its content
            // with the new vehicle selection. This provides an interactive update
            // without a full page reload.
            await navigate(currentPath);
        }
    } else {
        showNotification('Could not confirm car selection.', 'error');
    }
    document.getElementById('car-selection-modal')?.classList.add('hidden');
    updateCarSelectorDisplay();
    setButtonLoadingState(button, false);
};
export const handleCarSelectionChange = () => {
    state.setSelectionState({ ...state.selectionState, step: 'variant' });
    updateCarView();
};