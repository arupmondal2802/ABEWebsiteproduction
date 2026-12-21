import * as state from '../state.js';
import * as api from '../api.js';
import { navigate } from '../router.js';
import { getUserCars, saveUserCars, isSameVariant } from './myCars.js';
import { showNotification } from '../ui.js';
import { updatePageMetadata, escapeHtml } from '../lib/utils.js';
import { getCarGarageRecords, formatShortDate, inferWarrantyType } from '../lib/garageHistory.js';

const COLOURS = ['White', 'Silver', 'Black', 'Grey', 'Red', 'Blue', 'Brown', 'Green', 'Gold', 'Orange', 'Yellow'];
const FUEL_TYPES = ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid'];
const opt = (val, sel) => '<option value="' + escapeHtml(val) + '"' + (sel === val ? ' selected' : '') + '>' + escapeHtml(val) + '</option>';

const WARRANTY_DURATION_OPTIONS = [
    { value: 'auto', label: 'Auto-Detect from Service Type' },
    { value: '0', label: 'No Warranty (Routine Wash / Checkup)' },
    { value: '3', label: '3 Months (Periodic Servicing)' },
    { value: '12', label: '1 Year (Paintwork / Denting)' },
    { value: '24', label: '2 Years (Tyre Replacement)' },
    { value: '36', label: '3 Years (9H Ceramic / Battery)' },
    { value: '60', label: '5 Years (TPU PPF / 10H Graphene)' },
    { value: '84', label: '7 Years (215 µm Pro TPU PPF)' },
];

const persistCarUpdate = async (carId, updater) => {
    const cars = getUserCars();
    const updatedCars = cars.map((c) => (c.id === carId ? updater(c) : c));
    saveUserCars(updatedCars);
    if (state.isLoggedIn && state.userDetails) {
        state.setUserDetails({ ...state.userDetails, garageCars: updatedCars });
        await api.saveCurrentUserProfile();
    }
    return updatedCars;
};

export const renderCarDetailPage = () => {
    const container = document.getElementById('car-detail-content');
    if (!container) return;
    const cars = getUserCars();
    const car = cars.find(c => c.id === state.currentCarDetailId);
    if (!car) {
        container.innerHTML = '<div class="car-detail-page"><div class="empty-state-view"><i class="fas fa-car"></i><h3>Car not found</h3><button class="btn" id="back-btn">Back to My Garage</button></div></div>';
        document.getElementById('back-btn')?.addEventListener('click', () => navigate('/my-cars'));
        return;
    }

    const carTitle = car.carBrandModel || `${car.brand || ''} ${car.model || 'My Car'}`.trim();
    updatePageMetadata(`${carTitle} Logbook & Warranties | A Big Engine`, 'View vehicle specs, digital warranty certificates, and service history');

    const { historyEntries, warrantyCards, activeWarrantyCount } = getCarGarageRecords(
        car,
        state.userOrders || [],
        cars,
        state.userDetails?.selectedVariant
    );

    const colourOpts = COLOURS.map(c => opt(c, car.colour)).join('');
    const fuelOpts = FUEL_TYPES.map(f => opt(f, car.fuelType || car.selectedVariant?.fuel_type)).join('');
    const todayIso = new Date().toISOString().split('T')[0];

    const warrantiesHtml = warrantyCards.length > 0
        ? warrantyCards.map((card) => `
            <article class="digital-warranty-card ${card.isActive ? '' : 'is-expired'}">
                <div class="dw-card-top">
                    <span class="dw-tier-badge">${escapeHtml(card.badge)}</span>
                    <span class="dw-cert-code">${escapeHtml(card.certificateCode)}</span>
                </div>
                <h3>${escapeHtml(card.title)}</h3>
                <p class="dw-vehicle-line">${escapeHtml(carTitle)}${car.registrationNumber ? ` · ${escapeHtml(car.registrationNumber)}` : ''}</p>
                <div class="dw-dates-row">
                    <div>
                        <span>Issued</span>
                        <strong>${escapeHtml(formatShortDate(card.issuedDate))}</strong>
                    </div>
                    <div>
                        <span>Valid Until</span>
                        <strong>${escapeHtml(formatShortDate(card.validUntil))}</strong>
                    </div>
                    <div>
                        <span>Status</span>
                        <strong class="${card.isActive ? 'dw-status-active' : 'dw-status-expired'}">
                            ${card.isActive ? (card.expiringSoon ? `Renew Soon (${card.daysRemaining}d)` : 'Active') : 'Expired'}
                        </strong>
                    </div>
                </div>
                <p class="dw-coverage-copy">${escapeHtml(card.coverage)}</p>
                <p class="dw-care-tip">Care tip: ${escapeHtml(card.careTip)}</p>
                <div class="dw-card-actions">
                    <a href="${escapeHtml(card.whatsappUrl)}" target="_blank" rel="noopener noreferrer" class="dw-checkup-link">
                        <i class="fab fa-whatsapp" aria-hidden="true"></i> Book Maintenance Checkup
                    </a>
                </div>
            </article>
        `).join('')
        : `
            <div class="dw-empty-box">
                <p>No digital warranty certificates yet for this vehicle. Book TPU PPF, 10H Graphene, 9H Ceramic, battery, or servicing—or log an existing warranty below.</p>
                <a href="/services/ppf-ceramic-graphene" data-nav-link class="dw-explore-link">Explore Protection Packages &rarr;</a>
            </div>
        `;

    const historyHtml = historyEntries.length > 0
        ? historyEntries.map((entry) => `
            <li class="garage-history-item" data-history-id="${escapeHtml(entry.id)}">
                <div class="gh-date-col">
                    <strong>${escapeHtml(formatShortDate(entry.date))}</strong>
                    <span>${entry.source === 'order' && entry.orderId ? `#${escapeHtml(entry.orderId)}` : 'Logbook'}</span>
                </div>
                <div class="gh-body-col">
                    <div class="gh-title-row">
                        <h4>${escapeHtml(entry.title)}</h4>
                        ${entry.amount > 0 ? `<strong class="gh-amount">₹${Number(entry.amount).toLocaleString('en-IN')}</strong>` : ''}
                    </div>
                    <p class="gh-meta-line">
                        <span>${escapeHtml(entry.status)}</span>
                        ${entry.odometer ? `<span> · ${escapeHtml(String(entry.odometer))} km</span>` : ''}
                        ${entry.notes ? `<span> · ${escapeHtml(entry.notes)}</span>` : ''}
                    </p>
                </div>
                ${entry.source === 'manual' ? `
                    <button type="button" class="gh-delete-btn" data-delete-log-id="${escapeHtml(entry.id)}" aria-label="Remove log entry">
                        <i class="fas fa-times" aria-hidden="true"></i>
                    </button>
                ` : ''}
            </li>
        `).join('')
        : '<li class="gh-empty-item">No service history recorded yet for this car. Click "Log Service / Warranty" above to add past servicing or coating records.</li>';

    container.innerHTML = `
        <div class="car-detail-page">
            <div class="car-detail-topbar">
                <button type="button" class="text-btn" id="back-to-garage-btn">&larr; Back to My Garage</button>
            </div>

            <div class="car-detail-header">
                <div class="car-detail-icon"><i class="fas fa-car"></i></div>
                <div class="car-detail-header-info">
                    <h1>${escapeHtml((car.model || 'My Car').toUpperCase())}</h1>
                    <p class="car-detail-brand">${escapeHtml(carTitle)}</p>
                    ${car.variant ? `<span class="car-variant-badge">${escapeHtml(car.variant)}</span>` : ''}
                </div>
            </div>

            <!-- Digital Warranty Cards -->
            <section class="car-warranty-section" id="car-warranty-section" aria-label="Digital Warranty Certificates">
                <div class="car-section-head">
                    <h2>Digital Warranty Cards</h2>
                    <span>${activeWarrantyCount} Active</span>
                </div>
                <div class="dw-card-list">
                    ${warrantiesHtml}
                </div>
            </section>

            <!-- Chronological Service History Log + Add Entry -->
            <section class="car-history-section" id="car-history-section" aria-label="Vehicle Service History Log">
                <div class="car-section-head">
                    <h2>Service History Logbook</h2>
                    <button type="button" class="car-add-log-toggle" id="toggle-add-log-btn">
                        <i class="fas fa-plus" aria-hidden="true"></i> Log Service / Warranty
                    </button>
                </div>

                <form id="car-log-entry-form" class="car-log-entry-form hidden">
                    <div class="form-group">
                        <label for="log-service-title">Service / Protection Name</label>
                        <input type="text" id="log-service-title" class="form-group-input" placeholder="e.g. 215 µm Front TPU PPF, Periodic Servicing, Amaron Battery" required maxlength="80">
                    </div>
                    <div class="car-log-form-row">
                        <div class="form-group">
                            <label for="log-service-date">Date Performed</label>
                            <input type="date" id="log-service-date" class="form-group-input" value="${todayIso}" required>
                        </div>
                        <div class="form-group">
                            <label for="log-service-odo">Odometer (km)</label>
                            <input type="number" id="log-service-odo" class="form-group-input" placeholder="e.g. 24500" min="0" max="999999">
                        </div>
                    </div>
                    <div class="car-log-form-row">
                        <div class="form-group">
                            <label for="log-warranty-months">Digital Warranty Period</label>
                            <select id="log-warranty-months" class="form-group-input">
                                ${WARRANTY_DURATION_OPTIONS.map((o) => `<option value="${o.value}">${escapeHtml(o.label)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="log-service-amount">Cost Paid (₹, optional)</label>
                            <input type="number" id="log-service-amount" class="form-group-input" placeholder="e.g. 18500" min="0">
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="log-service-notes">Studio / Workshop Notes (optional)</label>
                        <input type="text" id="log-service-notes" class="form-group-input" placeholder="e.g. Front bumper + bonnet wrapped at Krishnanagar studio" maxlength="120">
                    </div>
                    <div class="car-log-form-actions">
                        <button type="submit" class="auth-btn">Save to Vehicle Logbook</button>
                        <button type="button" class="text-btn" id="cancel-log-entry-btn">Cancel</button>
                    </div>
                </form>

                <ul class="garage-history-list">
                    ${historyHtml}
                </ul>
            </section>

            <!-- Vehicle Profile Form -->
            <div class="car-detail-form">
                <h2 class="car-form-heading">Vehicle Specifications</h2>
                <div class="form-group">
                    <label>Car Registration Number</label>
                    <input type="text" id="car-reg-input" class="form-group-input" placeholder="e.g., WB 01 AB 1234" value="${escapeHtml(car.registrationNumber || '')}" maxlength="15" style="text-transform:uppercase">
                </div>
                <div class="form-group">
                    <label>Car Colour</label>
                    <select id="car-colour-select" class="form-group-input"><option value="">Select colour</option>${colourOpts}</select>
                </div>
                <div class="form-group">
                    <label>Fuel Type</label>
                    <select id="car-fuel-select" class="form-group-input"><option value="">Select fuel type</option>${fuelOpts}</select>
                </div>
                <button class="auth-btn" id="save-car-btn">Save Details</button>
            </div>

            <div class="car-orders-summary" id="view-orders-btn" role="button" tabindex="0">
                <div class="car-orders-summary-inner">
                    <div>
                        <span class="orders-count">${(state.userOrders || []).length}</span>
                        <span class="orders-label">All Account Orders</span>
                    </div>
                    <i class="fas fa-chevron-right"></i>
                </div>
            </div>

            <button class="delete-car-btn" id="delete-car-btn"><i class="fas fa-trash-alt"></i> Remove This Car</button>
        </div>
    `;

    document.getElementById('back-to-garage-btn')?.addEventListener('click', () => navigate('/my-cars'));
    document.getElementById('car-reg-input')?.addEventListener('input', e => { e.target.value = e.target.value.toUpperCase(); });

    // Toggle logbook entry form
    const logForm = document.getElementById('car-log-entry-form');
    document.getElementById('toggle-add-log-btn')?.addEventListener('click', () => {
        logForm?.classList.toggle('hidden');
        if (logForm && !logForm.classList.contains('hidden')) {
            document.getElementById('log-service-title')?.focus();
        }
    });
    document.getElementById('cancel-log-entry-btn')?.addEventListener('click', () => {
        logForm?.classList.add('hidden');
    });

    logForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = (document.getElementById('log-service-title')?.value || '').trim();
        const date = document.getElementById('log-service-date')?.value || todayIso;
        const odo = (document.getElementById('log-service-odo')?.value || '').trim();
        const warrantyChoice = document.getElementById('log-warranty-months')?.value || 'auto';
        const amount = Number(document.getElementById('log-service-amount')?.value || 0);
        const notes = (document.getElementById('log-service-notes')?.value || '').trim();

        if (!title) {
            showNotification('Please enter a service or protection name.', 'error');
            return;
        }

        const detectedType = inferWarrantyType(title);
        const warrantyMonths = warrantyChoice === 'auto' ? null : Number(warrantyChoice);
        const newEntry = {
            id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title,
            date,
            odometer: odo,
            amount: Number.isFinite(amount) ? amount : 0,
            notes,
            warrantyType: detectedType,
            ...(warrantyMonths !== null ? { warrantyMonths } : {}),
        };

        await persistCarUpdate(car.id, (c) => ({
            ...c,
            serviceHistory: [newEntry, ...(Array.isArray(c.serviceHistory) ? c.serviceHistory : [])],
        }));

        showNotification('Service & warranty entry saved to logbook!', 'success');
        renderCarDetailPage();
    });

    container.querySelectorAll('.gh-delete-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const logId = btn.dataset.deleteLogId;
            await persistCarUpdate(car.id, (c) => ({
                ...c,
                serviceHistory: (Array.isArray(c.serviceHistory) ? c.serviceHistory : []).filter((item) => item.id !== logId),
            }));
            showNotification('Logbook entry removed.', 'info');
            renderCarDetailPage();
        });
    });

    document.getElementById('save-car-btn')?.addEventListener('click', async () => {
        const reg = (document.getElementById('car-reg-input')?.value || '').trim().toUpperCase();
        const colour = document.getElementById('car-colour-select')?.value || '';
        const fuelType = document.getElementById('car-fuel-select')?.value || '';
        await persistCarUpdate(car.id, (c) => ({ ...c, registrationNumber: reg, colour, fuelType }));
        showNotification('Car details saved!', 'success');
    });

    document.getElementById('view-orders-btn')?.addEventListener('click', () => navigate('/my-orders-list'));
    document.getElementById('delete-car-btn')?.addEventListener('click', async () => {
        const updatedCars = cars.filter(c => c.id !== car.id);
        saveUserCars(updatedCars);
        if (state.isLoggedIn && state.userDetails) {
            const wasActive = isSameVariant(car.selectedVariant, state.userDetails.selectedVariant);
            const fallback = wasActive ? (updatedCars[0] || null) : null;
            const nextDetails = {
                ...state.userDetails,
                garageCars: updatedCars,
                ...(wasActive
                    ? {
                        selectedVariant: fallback?.selectedVariant || null,
                        carBrandModel: fallback?.carBrandModel || '',
                    }
                    : {}),
            };
            state.setUserDetails(nextDetails);
            await api.saveCurrentUserProfile();
            const { updateCarSelectorDisplay } = await import('../components/modals/carSelectorModal.js');
            updateCarSelectorDisplay();
        }
        showNotification('Car removed.', 'info');
        await navigate('/my-cars');
    });
};