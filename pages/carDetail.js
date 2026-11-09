import * as state from '../state.js';
import { navigate } from '../router.js';
import { getUserCars, saveUserCars } from './myCars.js';
import { showNotification } from '../ui.js';
import { updatePageMetadata } from '../lib/utils.js';
const COLOURS = ['White','Silver','Black','Grey','Red','Blue','Brown','Green','Gold','Orange','Yellow'];
const FUEL_TYPES = ['Petrol','Diesel','CNG','Electric','Hybrid'];
const opt = (val, sel) => '<option value="' + val + '"' + (sel === val ? ' selected' : '') + '>' + val + '</option>';
export const renderCarDetailPage = () => {
    const container = document.getElementById('car-detail-content');
    if (!container) return;
    const cars = getUserCars();
    const car = cars.find(c => c.id === state.currentCarDetailId);
    if (!car) { container.innerHTML = '<div class="car-detail-page"><div class="empty-state-view"><i class="fas fa-car"></i><h3>Car not found</h3><button class="btn" id="back-btn">Back to My Cars</button></div></div>'; document.getElementById('back-btn')?.addEventListener('click', () => navigate('/my-cars')); return; }
    updatePageMetadata(car.carBrandModel + ' | A Big Engine', 'View and edit your car details');
    const totalOrders = state.userOrders?.length || 0;
    const colourOpts = COLOURS.map(c => opt(c, car.colour)).join('');
    const fuelOpts = FUEL_TYPES.map(f => opt(f, car.fuelType)).join('');
    container.innerHTML = '<div class="car-detail-page"><div class="car-detail-header"><div class="car-detail-icon"><i class="fas fa-car"></i></div><div class="car-detail-header-info"><h1>' + (car.model || 'My Car').toUpperCase() + '</h1><p class="car-detail-brand">' + (car.carBrandModel || '') + '</p>' + (car.variant ? '<span class="car-variant-badge">' + car.variant + '</span>' : '') + '</div></div><div class="car-detail-form"><div class="form-group"><label>Car Registration Number</label><input type="text" id="car-reg-input" class="form-group-input" placeholder="e.g., WB 01 AB 1234" value="' + (car.registrationNumber || '') + '" maxlength="15" style="text-transform:uppercase"></div><div class="form-group"><label>Car Colour</label><select id="car-colour-select" class="form-group-input"><option value="">Select colour</option>' + colourOpts + '</select></div><div class="form-group"><label>Fuel Type</label><select id="car-fuel-select" class="form-group-input"><option value="">Select fuel type</option>' + fuelOpts + '</select></div><button class="auth-btn" id="save-car-btn">Save Details</button></div><div class="car-orders-summary" id="view-orders-btn" role="button" tabindex="0"><div class="car-orders-summary-inner"><div><span class="orders-count">' + totalOrders + '</span><span class="orders-label">Total Orders</span></div><i class="fas fa-chevron-right"></i></div></div><button class="delete-car-btn" id="delete-car-btn"><i class="fas fa-trash-alt"></i> Remove This Car</button></div>';
    document.getElementById('car-reg-input')?.addEventListener('input', e => { e.target.value = e.target.value.toUpperCase(); });
    document.getElementById('save-car-btn')?.addEventListener('click', () => { const reg = (document.getElementById('car-reg-input')?.value || '').trim().toUpperCase(); const colour = document.getElementById('car-colour-select')?.value || ''; const fuelType = document.getElementById('car-fuel-select')?.value || ''; saveUserCars(cars.map(c => c.id === car.id ? { ...c, registrationNumber: reg, colour, fuelType } : c)); showNotification('Car details saved!', 'success'); });
    document.getElementById('view-orders-btn')?.addEventListener('click', () => navigate('/my-orders-list'));
    document.getElementById('delete-car-btn')?.addEventListener('click', async () => { saveUserCars(cars.filter(c => c.id !== car.id)); showNotification('Car removed.', 'info'); await navigate('/my-cars'); });
};