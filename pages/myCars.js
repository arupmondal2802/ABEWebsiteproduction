import * as state from '../state.js';
import * as api from '../api.js';
import { navigate } from '../router.js';
import { updatePageMetadata, showNotification, escapeHtml } from '../lib/utils.js';
import { getCarGarageRecords, formatShortDate } from '../lib/garageHistory.js';

export const getUserCars = () => {
    if (!state.userDetails?.mobile) return [];
    try {
        const data = localStorage.getItem('userCars_' + state.userDetails.mobile);
        return data ? JSON.parse(data) : [];
    } catch {
        return [];
    }
};

export const saveUserCars = (cars) => {
    if (!state.userDetails?.mobile) return;
    localStorage.setItem('userCars_' + state.userDetails.mobile, JSON.stringify(cars));
};

export const addCarToList = (carData) => {
    const cars = getUserCars();
    const newCar = {
        id: carData.id || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        brand: carData.brand || carData.selectedVariant?.brand || '',
        model: carData.model || carData.selectedVariant?.model || '',
        variant: carData.variant || carData.selectedVariant?.name || '',
        carBrandModel: carData.carBrandModel || [carData.selectedVariant?.brand, carData.selectedVariant?.model].filter(Boolean).join(' '),
        selectedVariant: carData.selectedVariant,
        registrationNumber: carData.registrationNumber || '',
        colour: carData.colour || '',
        fuelType: carData.fuelType || carData.selectedVariant?.fuel_type || '',
        serviceHistory: Array.isArray(carData.serviceHistory) ? carData.serviceHistory : [],
    };
    cars.push(newCar);
    saveUserCars(cars);
    return newCar;
};

const norm = (v) => String(v || '').trim().toLowerCase();

// A saved car and the profile's current vehicle are matched on variant identity rather than id.
export const isSameVariant = (a, b) =>
    !!a && !!b && norm(a.brand) === norm(b.brand) && norm(a.model) === norm(b.model) && norm(a.name) === norm(b.name);

export const isVariantInUserGarage = (variant) => {
    if (!variant) return false;
    if (isSameVariant(state.userDetails?.selectedVariant, variant)) return true;
    const dbCars = Array.isArray(state.userDetails?.garageCars) ? state.userDetails.garageCars : [];
    if (dbCars.some(c => isSameVariant(c?.selectedVariant, variant))) return true;
    const localCars = getUserCars();
    return localCars.some(c => isSameVariant(c?.selectedVariant, variant));
};

// Reconcile server garageCars + active selectedVariant + localStorage userCars_<mobile> so cars
// saved on any device always show in My Cars and stay synced with DB.
export const syncCurrentCarIntoList = () => {
    if (!state.userDetails?.mobile) return [];
    let cars = getUserCars();
    let changed = false;

    const dbCars = Array.isArray(state.userDetails?.garageCars) ? state.userDetails.garageCars : [];
    for (const dbCar of dbCars) {
        if (!dbCar?.selectedVariant) continue;
        if (!cars.some(c => isSameVariant(c.selectedVariant, dbCar.selectedVariant))) {
            cars = [...cars, {
                id: dbCar.id || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                brand: dbCar.brand || dbCar.selectedVariant?.brand || '',
                model: dbCar.model || dbCar.selectedVariant?.model || '',
                variant: dbCar.variant || dbCar.selectedVariant?.name || '',
                carBrandModel: dbCar.carBrandModel || [dbCar.selectedVariant?.brand, dbCar.selectedVariant?.model].filter(Boolean).join(' '),
                selectedVariant: dbCar.selectedVariant,
                registrationNumber: dbCar.registrationNumber || '',
                colour: dbCar.colour || '',
                fuelType: dbCar.fuelType || dbCar.selectedVariant?.fuel_type || '',
                serviceHistory: Array.isArray(dbCar.serviceHistory) ? dbCar.serviceHistory : [],
            }];
            changed = true;
        }
    }

    const current = state.userDetails?.selectedVariant;
    if (current && !cars.some(c => isSameVariant(c.selectedVariant, current))) {
        cars = [...cars, {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            brand: current.brand || '',
            model: current.model || '',
            variant: current.name || '',
            carBrandModel: state.userDetails.carBrandModel || [current.brand, current.model].filter(Boolean).join(' '),
            selectedVariant: current,
            registrationNumber: '',
            colour: '',
            fuelType: current.fuel_type || '',
            serviceHistory: [],
        }];
        changed = true;
    }

    if (changed) {
        saveUserCars(cars);
        state.setUserDetails({ ...state.userDetails, garageCars: cars });
    }
    return cars;
};

export const addCarToGarageAndSave = async (carData, { makeCurrent = true } = {}) => {
    if (!carData?.selectedVariant) return null;
    syncCurrentCarIntoList();
    let cars = getUserCars();
    let targetCar = cars.find(c => isSameVariant(c.selectedVariant, carData.selectedVariant));
    if (!targetCar) {
        targetCar = addCarToList(carData);
        cars = getUserCars();
    }

    state.setSessionPriceCar(null);
    const carBrandModel = carData.carBrandModel || [carData.selectedVariant.brand, carData.selectedVariant.model].filter(Boolean).join(' ');
    const updatedDetails = {
        ...state.userDetails,
        garageCars: cars,
        ...(makeCurrent ? { carBrandModel, selectedVariant: carData.selectedVariant } : {}),
    };
    state.setUserDetails(updatedDetails);
    await api.saveCurrentUserProfile();

    const { updateCarSelectorDisplay } = await import('../components/modals/carSelectorModal.js');
    updateCarSelectorDisplay();
    return targetCar;
};

// Promotes a saved car to the profile's current vehicle - the one the header shows and the one
// service pages price against.
export const setCarAsCurrent = async (car) => {
    if (!car?.selectedVariant) return false;
    state.setSessionPriceCar(null);
    const cars = syncCurrentCarIntoList();
    state.setUserDetails({
        ...state.userDetails,
        carBrandModel: car.carBrandModel,
        selectedVariant: car.selectedVariant,
        garageCars: cars,
    });
    await api.saveCurrentUserProfile();
    const { updateCarSelectorDisplay } = await import('../components/modals/carSelectorModal.js');
    updateCarSelectorDisplay();
    return true;
};

export const renderMyCarsPage = () => {
    updatePageMetadata('My Garage & Warranties | A Big Engine', 'Manage your saved vehicles, digital warranty cards, and service history');
    const container = document.getElementById('my-cars-content');
    if (!container) return;
    if (!state.isLoggedIn) {
        container.innerHTML = '<div class="my-cars-page"><div class="empty-state-view"><i class="fas fa-lock"></i><h3>Please log in</h3></div></div>';
        return;
    }
    const cars = syncCurrentCarIntoList();
    const currentVariant = state.userDetails?.selectedVariant;
    const allOrders = Array.isArray(state.userOrders) ? state.userOrders : [];

    const allVaultWarranties = [];
    const carRecordsMap = new Map();
    cars.forEach((car) => {
        const rec = getCarGarageRecords(car, allOrders, cars, currentVariant);
        carRecordsMap.set(car.id, rec);
        rec.warrantyCards
            .filter((w) => w.isActive)
            .forEach((w) => allVaultWarranties.push({ ...w, carId: car.id, carTitle: car.carBrandModel || `${car.brand} ${car.model}`.trim() }));
    });

    const meta = (car, rec) =>
        (car.registrationNumber ? '<span class="car-reg-badge"><i class="fas fa-id-card"></i> ' + escapeHtml(car.registrationNumber) + '</span>' : '') +
        (car.colour ? '<span class="car-meta-chip">' + escapeHtml(car.colour) + '</span>' : '') +
        (car.fuelType ? '<span class="car-meta-chip">' + escapeHtml(car.fuelType) + '</span>' : '') +
        `<span class="car-meta-chip">${rec.activeWarrantyCount} Warrant${rec.activeWarrantyCount === 1 ? 'y' : 'ies'} · ${rec.historyEntries.length} Log${rec.historyEntries.length === 1 ? '' : 's'}</span>`;

    const carCard = (car) => {
        const isCurrent = isSameVariant(car.selectedVariant, currentVariant);
        const rec = carRecordsMap.get(car.id) || { activeWarrantyCount: 0, historyEntries: [] };
        const action = isCurrent
            ? '<span class="car-current-badge"><i class="fas fa-check-circle"></i> Current</span>'
            : '<button class="use-this-car-btn" data-use-car-id="' + escapeHtml(car.id) + '">Use this car</button>';
        const title = escapeHtml(car.carBrandModel || (car.brand + ' ' + car.model));
        return '<div class="my-car-card' + (isCurrent ? ' is-current' : '') + '" data-car-id="' + escapeHtml(car.id) + '" role="button" tabindex="0"><div class="my-car-icon"><i class="fas fa-car"></i></div><div class="my-car-info"><h3>' + title + '</h3><p class="car-variant-text">' + escapeHtml(car.variant || '') + '</p><div class="car-meta-row">' + meta(car, rec) + '</div></div><div class="my-car-actions">' + action + '<i class="fas fa-chevron-right car-card-arrow"></i></div></div>';
    };

    const carsHtml = cars.length > 0
        ? cars.map(carCard).join('')
        : '<div class="my-cars-empty"><i class="fas fa-car-side"></i><p>No cars added yet</p><p class="empty-sub">Add your first car for personalised recommendations &amp; digital warranties</p></div>';

    const warrantyVaultHtml = allVaultWarranties.length > 0
        ? `
            <section class="garage-vault-section" aria-label="Active Digital Warranty Cards">
                <div class="garage-vault-head">
                    <h2>Active Digital Warranty Cards</h2>
                    <span>${allVaultWarranties.length} Active</span>
                </div>
                <div class="garage-vault-list">
                    ${allVaultWarranties.slice(0, 4).map((w) => `
                        <article class="garage-mini-warranty">
                            <div class="garage-mini-top">
                                <span class="garage-mini-badge">${escapeHtml(w.badge)}</span>
                                <span class="garage-mini-code">${escapeHtml(w.certificateCode)}</span>
                            </div>
                            <h3>${escapeHtml(w.title)}</h3>
                            <p class="garage-mini-car">${escapeHtml(w.carTitle)} · Valid till <strong>${escapeHtml(formatShortDate(w.validUntil))}</strong></p>
                            <div class="garage-mini-actions">
                                <button type="button" class="text-btn garage-open-car-btn" data-car-id="${escapeHtml(w.carId)}">Open Logbook</button>
                                <a href="${escapeHtml(w.whatsappUrl)}" target="_blank" rel="noopener noreferrer" class="garage-wa-link">
                                    <i class="fab fa-whatsapp" aria-hidden="true"></i> Book Checkup
                                </a>
                            </div>
                        </article>
                    `).join('')}
                </div>
            </section>
        `
        : `
            <section class="garage-vault-section garage-vault-empty" aria-label="Digital Warranty Vault">
                <div class="garage-vault-head">
                    <h2>Digital Warranty Cards &amp; Logbook</h2>
                </div>
                <p>Tap any vehicle above to view past bookings or record offline PPF, 10H Graphene, 9H Ceramic, battery, or servicing dates for digital warranty tracking.</p>
            </section>
        `;

    const returnTo = sessionStorage.getItem('carSelectReturnTo');
    const selectBanner = returnTo ? '<div class="car-select-banner"><i class="fas fa-hand-pointer"></i> Tap a car to use it for your service</div>' : '';

    container.innerHTML =
        '<div class="my-cars-page">' +
        selectBanner +
        '<div class="my-cars-header"><h1>My Garage</h1><p>Manage saved vehicles, service history logs, and digital warranty cards</p></div>' +
        '<div class="my-cars-list">' + carsHtml + '</div>' +
        '<div class="my-cars-actions"><button class="add-new-car-btn" id="add-new-car-btn"><i class="fas fa-plus-circle"></i> Add New Car</button></div>' +
        warrantyVaultHtml +
        '</div>';

    document.getElementById('add-new-car-btn')?.addEventListener('click', async () => {
        const { openCarSelectorModal } = await import('../components/modals/carSelectorModal.js');
        await openCarSelectorModal({ addMode: true });
    });

    container.querySelectorAll('.use-this-car-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const car = getUserCars().find(c => c.id === btn.dataset.useCarId);
            if (await setCarAsCurrent(car)) {
                showNotification(car.carBrandModel + ' is now your current car!', 'success');
                renderMyCarsPage();
            }
        });
    });

    container.querySelectorAll('.garage-open-car-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            state.setCurrentCarDetailId(btn.dataset.carId);
            await navigate('/car-detail');
        });
    });

    container.querySelectorAll('.my-car-card').forEach(card => {
        card.addEventListener('click', async () => {
            const returnPath = sessionStorage.getItem('carSelectReturnTo');
            if (returnPath) {
                const car = getUserCars().find(c => c.id === card.dataset.carId);
                if (await setCarAsCurrent(car)) {
                    sessionStorage.removeItem('carSelectReturnTo');
                    showNotification(car.carBrandModel + ' selected!', 'success');
                    await navigate(returnPath);
                }
            } else {
                state.setCurrentCarDetailId(card.dataset.carId);
                await navigate('/car-detail');
            }
        });
    });
};