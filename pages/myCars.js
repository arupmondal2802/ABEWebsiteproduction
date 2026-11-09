import * as state from '../state.js';
import * as api from '../api.js';
import { navigate } from '../router.js';
import { updatePageMetadata, showNotification } from '../lib/utils.js';
export const getUserCars = () => { if (!state.userDetails?.mobile) return []; try { const data = localStorage.getItem('userCars_' + state.userDetails.mobile); return data ? JSON.parse(data) : []; } catch { return []; } };
export const saveUserCars = (cars) => { if (!state.userDetails?.mobile) return; localStorage.setItem('userCars_' + state.userDetails.mobile, JSON.stringify(cars)); };
export const addCarToList = (carData) => { const cars = getUserCars(); const newCar = { id: Date.now().toString(), brand: carData.selectedVariant?.brand || '', model: carData.selectedVariant?.model || '', variant: carData.selectedVariant?.name || '', carBrandModel: carData.carBrandModel || '', selectedVariant: carData.selectedVariant, registrationNumber: '', colour: '', fuelType: '' }; cars.push(newCar); saveUserCars(cars); return newCar; };
const norm = (v) => String(v || '').trim().toLowerCase();
// A saved car and the profile's current vehicle are two different records of the same thing, so
// they're matched on the variant identity rather than on an id (saved cars carry a local id the
// profile has never seen).
export const isSameVariant = (a, b) => !!a && !!b && norm(a.brand) === norm(b.brand) && norm(a.model) === norm(b.model) && norm(a.name) === norm(b.name);

// The current vehicle and the saved-cars list are two separate stores - the server profile vs
// per-device localStorage - and nothing ever wrote the former into the latter. So a car picked
// through the selector, or a profile opened on a second device, showed in the header while My Cars
// sat empty. Reconcile on read so the list always contains at least the current vehicle.
export const syncCurrentCarIntoList = () => {
    const current = state.userDetails?.selectedVariant;
    const cars = getUserCars();
    if (!current || cars.some(c => isSameVariant(c.selectedVariant, current))) return cars;
    addCarToList({ carBrandModel: state.userDetails.carBrandModel || [current.brand, current.model].filter(Boolean).join(' '), selectedVariant: current });
    return getUserCars();
};

// Promotes a saved car to the profile's current vehicle - the one the header shows and the one
// service pages price against.
export const setCarAsCurrent = async (car) => {
    if (!car?.selectedVariant) return false;
    state.setUserDetails({ ...state.userDetails, carBrandModel: car.carBrandModel, selectedVariant: car.selectedVariant });
    await api.saveCurrentUserProfile();
    const { updateCarSelectorDisplay } = await import('../components/modals/carSelectorModal.js');
    updateCarSelectorDisplay();
    return true;
};

export const renderMyCarsPage = () => {
    updatePageMetadata('My Cars | A Big Engine', 'Manage your saved vehicles');
    const container = document.getElementById('my-cars-content');
    if (!container) return;
    if (!state.isLoggedIn) { container.innerHTML = '<div class="my-cars-page"><div class="empty-state-view"><i class="fas fa-lock"></i><h3>Please log in</h3></div></div>'; return; }
    const cars = syncCurrentCarIntoList();
    const currentVariant = state.userDetails?.selectedVariant;
    const meta = (car) => (car.registrationNumber ? '<span class="car-reg-badge"><i class="fas fa-id-card"></i> ' + car.registrationNumber + '</span>' : '') + (car.colour ? '<span class="car-meta-chip">' + car.colour + '</span>' : '') + (car.fuelType ? '<span class="car-meta-chip">' + car.fuelType + '</span>' : '');
    const carCard = (car) => {
        const isCurrent = isSameVariant(car.selectedVariant, currentVariant);
        // The card body still opens the detail page for editing; switching vehicle is its own
        // explicit control, so arriving here from the header (which sets no return path) is no
        // longer a dead end.
        const action = isCurrent
            ? '<span class="car-current-badge"><i class="fas fa-check-circle"></i> Current</span>'
            : '<button class="use-this-car-btn" data-use-car-id="' + car.id + '">Use this car</button>';
        return '<div class="my-car-card' + (isCurrent ? ' is-current' : '') + '" data-car-id="' + car.id + '" role="button" tabindex="0"><div class="my-car-icon"><i class="fas fa-car"></i></div><div class="my-car-info"><h3>' + (car.carBrandModel || car.brand + ' ' + car.model) + '</h3><p class="car-variant-text">' + (car.variant || '') + '</p><div class="car-meta-row">' + meta(car) + '</div></div><div class="my-car-actions">' + action + '<i class="fas fa-chevron-right car-card-arrow"></i></div></div>';
    };
    const carsHtml = cars.length > 0 ? cars.map(carCard).join('') : '<div class="my-cars-empty"><i class="fas fa-car-side"></i><p>No cars added yet</p><p class="empty-sub">Add your first car for personalised recommendations</p></div>';
    const returnTo = sessionStorage.getItem('carSelectReturnTo');
    const selectBanner = returnTo ? '<div class="car-select-banner"><i class="fas fa-hand-pointer"></i> Tap a car to use it for your service</div>' : '';
    container.innerHTML = '<div class="my-cars-page">' + selectBanner + '<div class="my-cars-header"><h1>My Cars</h1><p>Manage your saved vehicles</p></div><div class="my-cars-list">' + carsHtml + '</div><div class="my-cars-actions"><button class="add-new-car-btn" id="add-new-car-btn"><i class="fas fa-plus-circle"></i> Add New Car</button></div></div>';
    document.getElementById('add-new-car-btn')?.addEventListener('click', async () => {
        const { openCarSelectorModal } = await import('../components/modals/carSelectorModal.js');
        await openCarSelectorModal({ addMode: true });
    });
    container.querySelectorAll('.use-this-car-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation(); // the card behind it navigates to the detail page
            const car = getUserCars().find(c => c.id === btn.dataset.useCarId);
            if (await setCarAsCurrent(car)) {
                showNotification(car.carBrandModel + ' is now your current car!', 'success');
                renderMyCarsPage(); // repaint so the Current badge moves
            }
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