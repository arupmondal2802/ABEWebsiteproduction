import * as state from '../../state.js';
import * as api from '../../api.js';
import { openAuthModal } from './authModal.js';
import { showNotification, reverseGeocode } from '../../lib/utils.js';
import { updateCarSelectorDisplay } from './carSelectorModal.js';
import { setButtonLoadingState } from '../../dom-helpers.js';
import { loadLeaflet } from '../../lib/leaflet.js';


// Map state variables
let map = null;
let marker = null;

const DEV_MANAGER_MOBILE = '9635590551';
let devManagerEligibleServer = false;

const isDevManagerClient = () =>
    Boolean(state.isLoggedIn && String(state.userDetails?.mobile || '').replace(/\D/g, '').slice(-10) === DEV_MANAGER_MOBILE);

const generateStrongAdminPassword = () => {
    const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => charset[b % charset.length]).join('');
};

const ensureDevManagerResetViewEl = () => {
    let view = document.getElementById('profile-dev-manager-reset-view');
    if (!view) {
        const body = document.querySelector('#profile-page-modal .profile-modal-body');
        if (body) {
            view = document.createElement('div');
            view.id = 'profile-dev-manager-reset-view';
            view.className = 'hidden';
            body.appendChild(view);
        }
    }
    return view;
};

const renderDevManagerResetView = () => {
    const view = ensureDevManagerResetViewEl();
    if (!view) return;
    if (!isDevManagerClient() || !devManagerEligibleServer) {
        view.innerHTML = `<div class="no-data-message" style="padding:32px 20px"><p>Restricted exclusively to Development Manager Arup Mondal (9635590551).</p></div>`;
        return;
    }
    view.innerHTML = `
        <div class="dev-manager-profile-reset">
            <div class="dev-manager-header">
                <span class="dev-manager-badge"><i class="fas fa-user-shield"></i> Development Manager &middot; Arup Mondal</span>
            </div>
            <p class="dev-manager-desc">Reset the Admin Panel password hash on the server directly using your verified 9635590551 session.</p>
            <form id="pm-dev-manager-reset-form" novalidate>
                <div class="form-group">
                    <label for="pm-dm-new-pw">New Admin Password *</label>
                    <div class="dev-manager-pw-row">
                        <input type="password" id="pm-dm-new-pw" class="form-group-input" autocomplete="new-password" placeholder="Minimum 8 characters" required>
                        <button type="button" class="admin-btn-sm" id="pm-dm-toggle-vis-btn" aria-label="Show or hide password"><i class="fas fa-eye"></i></button>
                        <button type="button" class="admin-btn-sm" id="pm-dm-generate-btn"><i class="fas fa-wand-magic-sparkles"></i> Generate</button>
                    </div>
                </div>
                <div class="form-group">
                    <label for="pm-dm-confirm-pw">Confirm New Password *</label>
                    <input type="password" id="pm-dm-confirm-pw" class="form-group-input" autocomplete="new-password" placeholder="Re-enter password" required>
                </div>
                <button type="submit" class="auth-btn" id="pm-dm-submit-btn">
                    <i class="fas fa-key"></i> Reset Admin Hash Password
                </button>
            </form>
            <div id="pm-dm-msg" class="dev-manager-msg"></div>
            <div id="pm-dm-admin-link-wrap" class="hidden" style="margin-top:12px;">
                <a href="/admin" data-nav-link class="dev-manager-reset-toggle-btn" id="pm-dm-open-admin-btn">
                    <i class="fas fa-shield-alt"></i> Open Admin Panel
                </a>
            </div>
        </div>
    `;

    const toggleBtn = document.getElementById('pm-dm-toggle-vis-btn');
    const genBtn = document.getElementById('pm-dm-generate-btn');
    const form = document.getElementById('pm-dm-reset-form');
    const pwInput = document.getElementById('pm-dm-new-pw');
    const confirmInput = document.getElementById('pm-dm-confirm-pw');
    const msgEl = document.getElementById('pm-dm-msg');
    const submitBtn = document.getElementById('pm-dm-submit-btn');
    const adminLinkWrap = document.getElementById('pm-dm-admin-link-wrap');

    toggleBtn?.addEventListener('click', () => {
        if (!pwInput) return;
        const nextType = pwInput.type === 'password' ? 'text' : 'password';
        pwInput.type = nextType;
        if (confirmInput) confirmInput.type = nextType;
        const icon = toggleBtn.querySelector('i');
        if (icon) icon.className = nextType === 'text' ? 'fas fa-eye-slash' : 'fas fa-eye';
    });

    genBtn?.addEventListener('click', () => {
        const generated = generateStrongAdminPassword();
        if (pwInput) { pwInput.type = 'text'; pwInput.value = generated; }
        if (confirmInput) { confirmInput.type = 'text'; confirmInput.value = generated; }
        const icon = toggleBtn?.querySelector('i');
        if (icon) icon.className = 'fas fa-eye-slash';
        showNotification('Strong password generated. Save it before resetting.', 'info');
    });

    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const newPassword = pwInput?.value || '';
        const confirmPassword = confirmInput?.value || '';
        if (msgEl) { msgEl.textContent = ''; msgEl.style.color = ''; }

        if (newPassword.length < 8 || newPassword.length > 128) {
            if (msgEl) { msgEl.textContent = 'Password must be between 8 and 128 characters.'; msgEl.style.color = 'var(--error-color, #d32f2f)'; }
            return;
        }
        if (newPassword !== confirmPassword) {
            if (msgEl) { msgEl.textContent = 'Passwords do not match.'; msgEl.style.color = 'var(--error-color, #d32f2f)'; }
            return;
        }

        setButtonLoadingState(submitBtn, true);
        const result = await api.resetAdminPasswordHash(newPassword);
        setButtonLoadingState(submitBtn, false);

        if (result.success) {
            if (pwInput) pwInput.value = '';
            if (confirmInput) confirmInput.value = '';
            if (msgEl) {
                msgEl.textContent = result.message || 'Admin password hash reset successfully.';
                msgEl.style.color = 'var(--success-color, #2e7d32)';
            }
            adminLinkWrap?.classList.remove('hidden');
            showNotification('Admin password hash reset successfully.', 'success');
        } else if (msgEl) {
            msgEl.textContent = result.message || 'Failed to reset admin password hash.';
            msgEl.style.color = 'var(--error-color, #d32f2f)';
        }
    });
};

// -------------------
// Map Helper Functions
// -------------------

const initMap = async () => {
    try {
        await loadLeaflet();
    } catch (error) {
        showNotification(error.message, 'error');
        return;
    }
    
    const mapContainer = document.getElementById('address-map');
    if (map) {
        map.invalidateSize();
        return;
    }
    if (!mapContainer || mapContainer._leaflet_id) {
        return;
    }
    
    const form = document.getElementById('address-details-form');
    const initialLat = form.elements['lat'].value || 23.4063;
    const initialLon = form.elements['lon'].value || 88.5022;
    const initialZoom = form.elements['lat'].value ? 16 : 13;

    map = L.map('address-map').setView([initialLat, initialLon], initialZoom);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    marker = L.marker([initialLat, initialLon], { draggable: true }).addTo(map);
    
    marker.on('dragend', async (event) => {
        const latlng = event.target.getLatLng();
        document.getElementById('address-lat').value = latlng.lat;
        document.getElementById('address-lon').value = latlng.lng;
        applyReverseGeocodeToForm(await reverseGeocode(latlng.lat, latlng.lng));
    });
};

const updateMapAndMarker = (lat, lon) => {
    if (map && marker) {
        const newLatLng = L.latLng(lat, lon);
        map.setView(newLatLng, 16);
        marker.setLatLng(newLatLng);
        map.invalidateSize();
    }
};

const applyReverseGeocodeToForm = (data) => {
    if (!data) {
        showNotification('Could not fetch address details for this location.', 'error');
        return;
    }
    if (data.address) {
        document.getElementById('address-form-street').value = data.address.road || data.address.suburb || data.display_name.split(',')[0] || '';
        document.getElementById('address-form-city').value = data.address.city || data.address.town || data.address.village || 'Krishnanagar';
        document.getElementById('address-form-pincode').value = data.address.postcode || '';
    }
};

const handleUseCurrentLocation = async (e) => {
    e.preventDefault();
    const button = e.target.closest('button');
    setButtonLoadingState(button, true);

    if (!navigator.geolocation) {
        showNotification('Geolocation is not supported by your browser.', 'error');
        setButtonLoadingState(button, false);
        return;
    }

    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const { latitude, longitude } = position.coords;
            document.getElementById('address-lat').value = latitude;
            document.getElementById('address-lon').value = longitude;
            updateMapAndMarker(latitude, longitude);
            applyReverseGeocodeToForm(await reverseGeocode(latitude, longitude));
            setButtonLoadingState(button, false);
        },
        (error) => {
            console.error('Geolocation error:', error);
            let message = 'Could not get your location.';
            if(error.code === 1) message = 'Please allow location access in your browser settings.';
            showNotification(message, 'error');
            setButtonLoadingState(button, false);
        }
    );
};


// --------------------------
// Address Management Logic
// --------------------------

const renderAddressList = () => {
    const container = document.getElementById('profile-addresses-view');
    if (!container || !state.userDetails) return;

    const addresses = state.userDetails.addresses || [];

    if (addresses.length === 0) {
        container.innerHTML = `
            <div class="no-data-message" style="padding: 40px 20px;">
                <p>You haven't saved any addresses yet.</p>
            </div>
            <button class="auth-btn add-address-btn" style="width: auto; margin: 0 auto; display: block;">
                <i class="fas fa-plus"></i> Add New Address
            </button>
        `;
        return;
    }

    container.innerHTML = `
        <div class="address-list">
            ${addresses.map(addr => `
                <div class="address-card">
                    <i class="fas fa-map-marker-alt address-card-icon"></i>
                    <div class="address-card-details">
                        <h4>${addr.name}</h4>
                        <p>${addr.street}, ${addr.city} - ${addr.pincode}</p>
                    </div>
                    <div class="address-card-actions">
                        <button class="address-action-btn edit-address-btn" data-id="${addr.id}" aria-label="Edit Address"><i class="fas fa-pencil-alt"></i></button>
                        <button class="address-action-btn delete-address-btn" data-id="${addr.id}" aria-label="Delete Address"><i class="fas fa-trash-alt"></i></button>
                    </div>
                </div>
            `).join('')}
        </div>
        <button class="auth-btn add-address-btn">
            <i class="fas fa-plus"></i> Add New Address
        </button>
    `;
};

export const handleAddAddress = () => {
    showProfileView('address-edit');
    const form = document.getElementById('address-details-form');
    form.reset();
    form.elements['id'].value = `addr_${Date.now()}`; // New ID
    initMap();
};

export const handleEditAddress = (addressId) => {
    const address = state.userDetails?.addresses?.find(a => a.id === addressId);
    if (!address) return;
    showProfileView('address-edit');
    const form = document.getElementById('address-details-form');
    form.elements['id'].value = address.id;
    form.elements['name'].value = address.name;
    form.elements['street'].value = address.street;
    form.elements['city'].value = address.city;
    form.elements['pincode'].value = address.pincode;
    form.elements['lat'].value = address.lat || '';
    form.elements['lon'].value = address.lon || '';
    
    initMap().then(() => {
        if (address.lat && address.lon) {
            updateMapAndMarker(address.lat, address.lon);
        }
    });
};

export const handleDeleteAddress = async (addressId) => {
    if (!confirm('Are you sure you want to delete this address?')) return;
    const user = state.userDetails;
    if (!user) return;
    const updatedAddresses = user.addresses.filter(a => a.id !== addressId);
    state.setUserDetails({ ...user, addresses: updatedAddresses });
    const success = await api.saveCurrentUserProfile();
    if (success) {
        showNotification('Address deleted.', 'success');
        renderAddressList(); // Re-render the list in place
    } else {
        // Revert on failure
        state.setUserDetails(user); 
    }
};

const handleAddressFormSubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const button = form.querySelector('button[type="submit"]');
    setButtonLoadingState(button, true);

    const formData = new FormData(form);
    const newAddress = Object.fromEntries(formData.entries());

    if (!newAddress.name || !newAddress.street || !newAddress.city || !/^\d{6}$/.test(newAddress.pincode)) {
        showNotification('Please fill all fields correctly.', 'error');
        setButtonLoadingState(button, false);
        return;
    }
    
    const user = state.userDetails;
    const existingAddresses = user.addresses || [];
    const addressIndex = existingAddresses.findIndex(a => a.id === newAddress.id);
    
    let updatedAddresses;
    if (addressIndex > -1) {
        updatedAddresses = [...existingAddresses];
        updatedAddresses[addressIndex] = newAddress;
    } else {
        updatedAddresses = [...existingAddresses, newAddress];
    }
    
    state.setUserDetails({ ...user, addresses: updatedAddresses });
    
    const success = await api.saveCurrentUserProfile();
    if (success) {
        showNotification('Address saved successfully!', 'success');
        showProfileView('addresses');
    } else {
        state.setUserDetails(user); 
    }
    
    setButtonLoadingState(button, false);
};

export const handleProfileFormSubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const button = form.querySelector('button[type="submit"]');
    setButtonLoadingState(button, true);

    const updatedDetails = {
        ...state.userDetails,
        firstName: form.elements['firstName'].value.trim(),
        lastName: form.elements['lastName'].value.trim(),
    };
    state.setUserDetails(updatedDetails);
    
    const success = await api.saveCurrentUserProfile();
    if (success) {
        showNotification('Profile updated successfully!', 'success');
        updateProfileUI(); 
        showProfileView('dashboard');
    }

    setButtonLoadingState(button, false);
};

export const showProfileView = (viewName) => {
    const modal = document.getElementById('profile-page-modal');
    if (!modal) return;

    ['dashboard', 'edit', 'addresses', 'address-edit', 'dev-manager-reset'].forEach(view => {
        const el = document.getElementById(`profile-${view}-view`);
        el?.classList.add('hidden');
    });

    const viewToShow = viewName === 'dev-manager-reset'
        ? ensureDevManagerResetViewEl()
        : document.getElementById(`profile-${viewName}-view`);
    viewToShow?.classList.remove('hidden');

    const backBtn = document.getElementById('profile-modal-back-btn');
    const title = document.getElementById('profile-modal-title');

    backBtn.classList.toggle('hidden', viewName === 'dashboard');
    
    switch(viewName) {
        case 'dashboard':
            title.textContent = 'My Profile';
            break;
        case 'edit':
            title.textContent = 'Edit Profile';
            break;

        case 'addresses':
            title.textContent = 'My Addresses';
            renderAddressList();
            break;
        case 'address-edit':
            const form = document.getElementById('address-details-form');
            const isEditing = form.elements['street'].value; 
            title.textContent = isEditing ? 'Edit Address' : 'Add Address';
            initMap();
            break;
        case 'dev-manager-reset':
            title.textContent = 'Admin Hash Password Reset';
            renderDevManagerResetView();
            break;
    }
};

export const openProfileModal = () => {
    if (!state.isLoggedIn) {
        openAuthModal();
        return;
    }
    const modal = document.getElementById('profile-page-modal');
    if (!modal) return;
    
    updateProfileUI();
    showProfileView('dashboard');

    if (isDevManagerClient()) {
        api.adminCheckSessionStatus().then((status) => {
            const next = Boolean(status.devManagerEligible);
            if (next !== devManagerEligibleServer) {
                devManagerEligibleServer = next;
                updateProfileUI();
            }
        });
    } else if (devManagerEligibleServer) {
        devManagerEligibleServer = false;
        updateProfileUI();
    }

    modal.classList.remove('hidden');
    modal.focus();

    const profileForm = document.getElementById('user-details-form');
    if (profileForm && !profileForm.dataset.listener) {
        profileForm.addEventListener('submit', handleProfileFormSubmit);
        profileForm.dataset.listener = 'true';
    }
    
    const addressForm = document.getElementById('address-details-form');
    if (addressForm && !addressForm.dataset.listener) {
        addressForm.addEventListener('submit', handleAddressFormSubmit);
        addressForm.dataset.listener = 'true';
    }

    const getLocationBtn = document.getElementById('get-location-btn');
    if (getLocationBtn && !getLocationBtn.dataset.listener) {
        getLocationBtn.addEventListener('click', handleUseCurrentLocation);
        getLocationBtn.dataset.listener = 'true';
    }
};

export const closeProfileModal = () => {
    document.getElementById('profile-page-modal')?.classList.add('hidden');
    if (map) {
        map.remove();
        map = null;
        marker = null;
    }
};

export const updateProfileUI = () => {
    const loggedOutView = document.getElementById('logged-out-view');
    const loggedInView = document.getElementById('logged-in-view');
    const userDisplay = document.getElementById('user-display');
    const mobileProfileBtn = document.getElementById('mobile-profile-btn');

    if (state.isLoggedIn && state.userDetails) {
        loggedOutView?.classList.add('hidden');
        loggedInView?.classList.remove('hidden');
        mobileProfileBtn?.classList.remove('active');
        if (userDisplay) userDisplay.textContent = state.userDetails.firstName || 'My Profile';

        // Update Dashboard View
        const dashboardView = document.getElementById('profile-dashboard-view');
        if (dashboardView) {
            dashboardView.innerHTML = `
                 <div class="profile-header-card">
                    <div class="profile-avatar"><i class="fas fa-user"></i></div>
                    <div class="profile-info">
                        <h3 id="profile-dashboard-name">${`${state.userDetails.firstName || ''} ${state.userDetails.lastName || ''}`.trim() || 'User'}</h3>
                        <p id="profile-dashboard-mobile">+91 ${state.userDetails.mobile.replace('91','')}</p>
                    </div>
                    <button id="profile-edit-btn" class="edit-profile-link" aria-label="Edit Profile"><i class="fas fa-pencil-alt"></i></button>
                </div>
                <div class="profile-menu-list">
                    <div class="profile-menu-item" data-action="orders" role="button" tabindex="0">
                        <i class="fas fa-box-open menu-icon"></i><span>My Orders</span><i class="fas fa-chevron-right menu-chevron"></i>
                    </div>
                    <div class="profile-menu-item" data-action="vehicle" role="button" tabindex="0">
                        <i class="fas fa-car menu-icon"></i><span>My Vehicle</span><i class="fas fa-chevron-right menu-chevron"></i>
                    </div>
                    <div class="profile-menu-item" data-action="addresses" role="button" tabindex="0">
                        <i class="fas fa-map-marked-alt menu-icon"></i><span>My Addresses</span><i class="fas fa-chevron-right menu-chevron"></i>
                    </div>
                </div>
                <div class="profile-menu-list">
                     <div class="profile-menu-item" data-action="help" role="button" tabindex="0">
                        <i class="fas fa-question-circle menu-icon"></i><span>Help Center</span><i class="fas fa-chevron-right menu-chevron"></i>
                    </div>
                    <div class="profile-menu-item" data-action="about" role="button" tabindex="0">
                        <i class="fas fa-info-circle menu-icon"></i><span>About Us</span><i class="fas fa-chevron-right menu-chevron"></i>
                    </div>
                </div>
                ${isDevManagerClient() && devManagerEligibleServer ? `
                    <div class="profile-menu-list dev-manager-menu-list">
                        <div class="profile-menu-item dev-manager-reset-trigger" data-action="dev-manager-reset" role="button" tabindex="0">
                            <i class="fas fa-user-shield menu-icon"></i>
                            <span>Reset Admin Hash Password <small class="dev-manager-pill">Dev Manager</small></span>
                            <i class="fas fa-chevron-right menu-chevron"></i>
                        </div>
                    </div>
                ` : ''}
                <div class="profile-logout-container">
                    <button id="profile-dashboard-logout-btn" class="logout-button"><i class="fas fa-sign-out-alt"></i><span>Logout</span></button>
                </div>
            `;
        }

        // Update Edit View Form
        const editView = document.getElementById('profile-edit-view');
        if (editView) {
             editView.innerHTML = `
                <div class="profile-avatar-edit-container">
                    <div class="profile-avatar-edit"><i class="fas fa-user"></i></div>
                    <button class="avatar-edit-button" aria-label="Change profile picture"><i class="fas fa-camera"></i></button>
                </div>
                <form id="user-details-form" novalidate>
                    <div class="form-group-row">
                        <div class="form-group">
                            <label for="first-name">First Name</label>
                            <input type="text" id="first-name" name="firstName" class="form-group-input" placeholder="Enter first name" required value="${state.userDetails.firstName || ''}">
                        </div>
                        <div class="form-group">
                            <label for="last-name">Last Name</label>
                            <input type="text" id="last-name" name="lastName" class="form-group-input" placeholder="Enter last name" required value="${state.userDetails.lastName || ''}">
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="mobile-number">Mobile Number</label>
                        <input type="text" id="mobile-number" name="mobile" class="form-group-input" readonly value="+91 ${state.userDetails.mobile.replace('91','')}">
                    </div>
                    <button type="submit" class="auth-btn">Save Details</button>
                </form>
             `;
             const profileForm = document.getElementById('user-details-form');
             if (profileForm && !profileForm.dataset.listener) {
                 profileForm.addEventListener('submit', handleProfileFormSubmit);
                 profileForm.dataset.listener = 'true';
             }
        }

    } else {
        devManagerEligibleServer = false;
        loggedOutView?.classList.remove('hidden');
        loggedInView?.classList.add('hidden');
        if (userDisplay) userDisplay.textContent = 'My Profile';
    }
    updateCarSelectorDisplay();
};
