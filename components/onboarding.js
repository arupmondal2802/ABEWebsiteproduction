import * as state from '../state.js';

let currentTourId = null;
let currentStepIndex = -1;
let tourElements = null;
let activeBeacon = null;

const TOURS = {
    'welcome': [
        {
            selector: '#car-selector-trigger',
            title: 'Select Your Vehicle',
            text: 'Start here! Select your car model to unlock accurate pricing and compatible services.',
            position: 'bottom'
        }
    ],
    'car-selection-nudge': [
        {
            selector: '#car-selector-trigger',
            title: 'Pricing Depends on Car',
            text: 'Please select your car first to see the correct service costs.',
            position: 'bottom'
        }
    ],
    'add-to-cart-guide': [
        {
            selector: '#cart-icon-container',
            title: 'Added to Cart',
            text: 'Your service has been added. Click the cart icon when you are ready to checkout.',
            position: 'bottom-left'
        }
    ],
    'checkout': [
        {
            selector: '#order-summary-container',
            title: 'Review Order',
            text: 'Check your items here. You can adjust quantities or remove items before proceeding.',
            position: 'top'
        }
    ]
};

// Use v2 keys to reset tour for users who saw previous versions
const isTourCompleted = (tourId) => {
    // 'add-to-cart-guide' is repeatable to confirm action
    if (tourId === 'add-to-cart-guide') return false;
    return localStorage.getItem(`onboarding_v2_${tourId}_completed`) === 'true';
};

const markTourCompleted = (tourId) => {
    localStorage.setItem(`onboarding_v2_${tourId}_completed`, 'true');
};

const createTourElements = () => {
    if (tourElements) return tourElements;

    const highlightBox = document.createElement('div');
    highlightBox.className = 'onboarding-highlight-box';

    const tooltip = document.createElement('div');
    tooltip.className = 'onboarding-tooltip';
    tooltip.innerHTML = `
        <div id="onboarding-tooltip-content">
            <h3></h3>
            <p></p>
        </div>
        <div class="onboarding-nav">
            <button id="onboarding-skip-btn" class="onboarding-btn text-only">Skip</button>
            <div class="onboarding-step-dots" id="onboarding-dots"></div>
            <button id="onboarding-next-btn" class="onboarding-btn primary">Next</button>
        </div>
    `;

    document.body.appendChild(highlightBox);
    document.body.appendChild(tooltip);

    // Event Listeners
    tooltip.querySelector('#onboarding-next-btn').addEventListener('click', nextStep);
    tooltip.querySelector('#onboarding-skip-btn').addEventListener('click', endTour);

    tourElements = { highlightBox, tooltip };
    return tourElements;
};

const removeBeacon = () => {
    if (activeBeacon) {
        activeBeacon.remove();
        activeBeacon = null;
    }
};

const createBeacon = (selector, tourId) => {
    const target = document.querySelector(selector);
    // Ensure target exists and is visible
    if (!target || target.offsetParent === null) return;

    removeBeacon(); // Remove existing

    const beacon = document.createElement('div');
    beacon.className = 'onboarding-beacon';
    
    // Robust Positioning: Append to the target itself so it moves with it (e.g. fixed navbars)
    // We ensure the target has relative positioning so absolute works.
    const targetStyle = window.getComputedStyle(target);
    if (targetStyle.position === 'static') {
        target.style.position = 'relative';
    }

    // Position at top-right corner
    beacon.style.top = '-5px';
    beacon.style.right = '-5px';
    beacon.style.left = 'auto';

    beacon.addEventListener('click', (e) => {
        e.stopPropagation();
        removeBeacon();
        startTour(tourId);
    });

    target.appendChild(beacon);
    activeBeacon = beacon;
};

const calculatePosition = (targetRect, tooltipRect, preferredPosition) => {
    const padding = 15;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    let top, left, positionClass;

    const spaceBelow = viewportHeight - targetRect.bottom;
    const spaceAbove = targetRect.top;
    
    if ((preferredPosition === 'bottom' && spaceBelow > tooltipRect.height + padding) || spaceBelow > spaceAbove) {
        top = targetRect.bottom + padding;
        positionClass = 'bottom';
    } else {
        top = targetRect.top - tooltipRect.height - padding;
        positionClass = 'top';
    }

    // Center horizontally
    left = targetRect.left + (targetRect.width / 2) - (tooltipRect.width / 2);

    // Boundary checks
    if (left < 10) left = 10;
    if (left + tooltipRect.width > viewportWidth) left = viewportWidth - tooltipRect.width - 10;

    return { top, left, positionClass };
};

const showStep = (index) => {
    if (!currentTourId || !TOURS[currentTourId]) return;
    
    const steps = TOURS[currentTourId];
    if (index < 0 || index >= steps.length) {
        endTour();
        return;
    }

    currentStepIndex = index;
    const step = steps[currentStepIndex];
    const targetElement = document.querySelector(step.selector);

    if (!targetElement || targetElement.offsetParent === null) {
        if (index < steps.length - 1) {
            showStep(index + 1);
        } else {
            endTour();
        }
        return;
    }

    const { highlightBox, tooltip } = createTourElements();

    targetElement.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });

    setTimeout(() => {
        const rect = targetElement.getBoundingClientRect();
        
        const boxPadding = 8;
        highlightBox.style.top = `${rect.top - boxPadding}px`;
        highlightBox.style.left = `${rect.left - boxPadding}px`;
        highlightBox.style.width = `${rect.width + (boxPadding * 2)}px`;
        highlightBox.style.height = `${rect.height + (boxPadding * 2)}px`;
        highlightBox.style.opacity = '1';

        const content = tooltip.querySelector('#onboarding-tooltip-content');
        content.querySelector('h3').textContent = step.title;
        content.querySelector('p').textContent = step.text;

        const nextBtn = tooltip.querySelector('#onboarding-next-btn');
        const dotsContainer = tooltip.querySelector('#onboarding-dots');
        
        if (steps.length > 1) {
            dotsContainer.innerHTML = steps.map((_, i) => 
                `<div class="step-dot ${i === currentStepIndex ? 'active' : ''}"></div>`
            ).join('');
            nextBtn.textContent = currentStepIndex === steps.length - 1 ? 'Done' : 'Next';
        } else {
            dotsContainer.innerHTML = '';
            nextBtn.textContent = 'Got it';
        }

        tooltip.style.visibility = 'hidden';
        tooltip.style.display = 'block';
        const tooltipRect = tooltip.getBoundingClientRect();
        
        const { top, left, positionClass } = calculatePosition(rect, tooltipRect, step.position);
        
        tooltip.style.top = `${top}px`;
        tooltip.style.left = `${left}px`;
        tooltip.className = `onboarding-tooltip ${positionClass}`;
        tooltip.style.visibility = 'visible';
        tooltip.style.opacity = '1';

    }, 400);
};

const nextStep = () => showStep(currentStepIndex + 1);

const endTour = () => {
    if (tourElements) {
        tourElements.highlightBox.style.opacity = '0';
        tourElements.tooltip.style.opacity = '0';
        setTimeout(() => {
            tourElements.highlightBox.remove();
            tourElements.tooltip.remove();
            tourElements = null;
        }, 400);
    }
    if (currentTourId) {
        markTourCompleted(currentTourId);
        currentTourId = null;
    }
};

export const startTour = (tourId) => {
    if (!TOURS[tourId]) return;
    if (currentTourId) endTour();
    
    currentTourId = tourId;
    showStep(0);
};

export const checkAndRunOnboarding = async (pageName) => {
    // Wait for DOM to be fully rendered and transitions to finish
    await new Promise(resolve => setTimeout(resolve, 1000));

    const carSelected = state.isLoggedIn ? state.userDetails?.selectedVariant : state.guestSelectedCar;

    if (pageName === 'home') {
        if (!carSelected && !isTourCompleted('welcome')) {
            createBeacon('#car-selector-trigger', 'welcome');
        }
    } else if (['car-wash', 'tyre-replacement', 'battery-replacement', 'car-care', 'servicing'].includes(pageName)) {
        if (!carSelected && !isTourCompleted('car-selection-nudge')) {
            createBeacon('#car-selector-trigger', 'car-selection-nudge');
        }
    } else if (pageName === 'my-order') {
        if (state.cart.length > 0 && !isTourCompleted('checkout')) {
            startTour('checkout');
        }
    }
};

export const triggerAddToCartGuide = () => {
    startTour('add-to-cart-guide');
    setTimeout(() => {
        if (currentTourId === 'add-to-cart-guide') endTour();
    }, 4000);
};