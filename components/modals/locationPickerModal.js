import * as state from '../../state.js';
import * as api from '../../api.js';
import { showNotification, reverseGeocode, updateDeliveryCharge } from '../../lib/utils.js';
import { setButtonLoadingState, debounce } from '../../dom-helpers.js';
import { GOOGLE_MAPS_API_KEY } from '../../config.js';

const LAST_LOCATION_KEY = 'lastSelectedLocation';
const DEFAULT_COORDS = { lat: 23.4063, lon: 88.5022 }; // Krishnanagar

let map = null;
let currentAddress = null;
let isMoving = false;
let onConfirmCallback = null;
let googleMapsPromise = null;
let quotaListenerAdded = false;

/**
 * Two-Tier client-side quota defense for Google Maps Platform.
 * Listens for auth/quota exhaustion events and displays an in-app notice.
 */
const setupQuotaDefense = () => {
    if (quotaListenerAdded) return;
    quotaListenerAdded = true;

    window.gm_authFailure = () => {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    };

    const origError = console.error;
    console.error = (...args) => {
        origError.apply(console, args);
        const msg = args.map((a) => String(a)).join(' ');
        if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
    };

    window.addEventListener('gmp-quota-exceeded', () => {
        let banner = document.getElementById('gmp-quota-banner');
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'gmp-quota-banner';
            banner.innerHTML = `
                <div style="background-color: #fffbeb; border-bottom: 1px solid #fde68a; color: #78350f; padding: 8px 16px; font-size: 13px; text-align: center; position: sticky; top: 0; z-index: 99999; box-shadow: 0 1px 2px rgba(0,0,0,0.05);">
                    <span>
                        Google Maps Platform quota reached. If you are the app owner, visit
                        <a href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors" target="_blank" rel="noopener noreferrer" style="text-decoration: underline; font-weight: 600; color: #451a03;">
                            maps developer site
                        </a>
                        for instructions to update your account.
                    </span>
                </div>
            `;
            document.body.prepend(banner);
        }
    });
};

/**
 * Loads the Google Maps JavaScript API with the provisioned API key.
 */
const loadGoogleMaps = async () => {
    if (googleMapsPromise) return googleMapsPromise;

    googleMapsPromise = (async () => {
        setupQuotaDefense();

        let apiKey = '';
        try {
            const res = await fetch('/api/geo/config', { credentials: 'same-origin' });
            if (res.ok) {
                const data = await res.json();
                apiKey = data?.apiKey || '';
            }
        } catch (e) {
            console.warn('[Google Maps] Could not fetch config key:', e);
        }
        if (!apiKey || apiKey === 'placeholder' || apiKey.includes('placeholder')) {
            apiKey = GOOGLE_MAPS_API_KEY || 'AIzaSyCKvKnwuiCfVbgmFgAp_EP17GV9PuGvy5M';
        }

        if (window.google?.maps?.Map) {
            return { Map: window.google.maps.Map };
        }

        await new Promise((resolve, reject) => {
            const existing = document.querySelector('script[src*="maps.googleapis.com/maps/api/js"]');
            if (existing) {
                if (window.google?.maps?.Map) return resolve();
                existing.addEventListener('load', () => resolve());
                existing.addEventListener('error', (err) => reject(err));
                return;
            }
            const script = document.createElement('script');
            script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&libraries=maps,marker`;
            script.async = true;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = (err) => {
                console.warn('[Google Maps] Script loader encountered an error:', err);
                reject(err);
            };
            document.head.appendChild(script);
        });

        if (window.google?.maps?.importLibrary) {
            try {
                const { Map } = await window.google.maps.importLibrary('maps');
                return { Map };
            } catch (e) {
                // fallback to Map constructor on namespace
            }
        }

        return { Map: window.google.maps.Map };
    })();

    return googleMapsPromise;
};

const updateAddressPreview = (addressData, isLoading = false) => {
    const title = document.getElementById('location-preview-title');
    const subtitle = document.getElementById('location-preview-subtitle');
    const container = title?.parentElement;

    if (!title || !subtitle || !container) return;

    container.classList.toggle('loading', isLoading);
    title.classList.toggle('shimmer', isLoading);
    subtitle.classList.toggle('shimmer', isLoading);

    if (isLoading) {
        title.textContent = "Loading...";
        subtitle.textContent = "Fetching details...";
        return;
    }

    if (addressData) {
        const addr = addressData.address || {};
        const main = addr.road || addr.suburb || addr.neighbourhood || addr.amenity || (addressData.display_name ? addressData.display_name.split(',')[0] : 'Selected Location');
        const full = addressData.display_name || '';

        title.textContent = main;
        subtitle.textContent = full.replace(main + ',', '').trim() || full;
        currentAddress = addressData;
    } else {
        title.textContent = "Adjust Pin to your Doorstep";
        subtitle.textContent = "Move the map to set your exact service location.";
        currentAddress = null;
    }
};

const escapeHtml = (str) => String(str ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const handlePlaceSearch = async (query) => {
    const resultsContainer = document.getElementById('location-search-results');
    if (!resultsContainer) return;
    if (!query || query.length < 2) {
        resultsContainer.classList.add('hidden');
        return;
    }

    try {
        const response = await fetch(`/api/geo/search?q=${encodeURIComponent(query)}`, { method: 'GET', credentials: 'same-origin' });
        const data = await response.json();

        let resultsHtml = `
            <div class="search-result-item" id="search-use-current-location">
                <i class="fas fa-crosshairs"></i>
                <div class="result-text">Use Current Location</div>
            </div>
        `;

        if (Array.isArray(data) && data.length > 0) {
            resultsHtml += data.map(item => {
                let icon = 'fa-map-marker-alt';
                if (item.type === 'restaurant' || item.type === 'cafe') icon = 'fa-utensils';
                if (item.type === 'hospital') icon = 'fa-hospital';
                return `
                    <div class="search-result-item" data-lat="${item.lat}" data-lon="${item.lon}">
                        <i class="fas ${icon}"></i>
                        <div class="result-text">${escapeHtml(item.display_name)}</div>
                    </div>
                `;
            }).join('');
        } else {
            resultsHtml += `
                <div class="search-result-item" style="color: var(--text-muted); cursor: default;">
                    <div class="result-text">No places found</div>
                </div>
            `;
        }
        resultsContainer.innerHTML = resultsHtml;
        resultsContainer.classList.remove('hidden');
    } catch (err) {
        console.error("Place search failed:", err);
    }
};

export const updateLocationPillDisplay = () => {
    const valueEl = document.getElementById('location-pill-value');
    if (!valueEl) return;
    try {
        const stored = JSON.parse(localStorage.getItem(LAST_LOCATION_KEY) || 'null');
        valueEl.textContent = stored?.city || stored?.name || 'Set Location';
    } catch (e) {
        valueEl.textContent = 'Set Location';
    }
};

const restoreLastLocationIntoState = () => {
    if (state.userLocation) return;
    try {
        const stored = JSON.parse(localStorage.getItem(LAST_LOCATION_KEY) || 'null');
        const lat = parseFloat(stored?.lat);
        const lon = parseFloat(stored?.lon);
        if (!isNaN(lat) && !isNaN(lon)) {
            state.setUserLocation({ lat, lon });
        }
    } catch (e) { /* ignore */ }
};

export const openLocationPicker = async (callback = null) => {
    const modal = document.getElementById('location-picker-modal');
    if (!modal) return;

    onConfirmCallback = callback;
    modal.classList.remove('hidden');

    const searchInput = document.getElementById('location-search-input');
    const searchResults = document.getElementById('location-search-results');
    const clearBtn = modal.querySelector('.clear-search-btn');

    searchInput.value = '';
    searchResults.classList.add('hidden');
    clearBtn.classList.add('hidden');

    const tagsContainer = document.querySelector('.save-as-tags');
    tagsContainer.classList.toggle('hidden', !state.isLoggedIn);

    const initialCoords = state.userLocation
        ? { lat: state.userLocation.lat, lng: state.userLocation.lon }
        : { lat: DEFAULT_COORDS.lat, lng: DEFAULT_COORDS.lon };

    try {
        const { Map } = await loadGoogleMaps();
        const mapContainer = document.getElementById('location-picker-map');

        if (!map) {
            map = new Map(mapContainer, {
                center: initialCoords,
                zoom: 17,
                mapId: 'DEMO_MAP_ID',
                internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
                disableDefaultUI: true,
                zoomControl: true,
                gestureHandling: 'greedy',
            });

            map.addListener('dragstart', () => {
                isMoving = true;
                document.querySelector('.location-center-pin')?.classList.add('floating');
                updateAddressPreview(null, true);
            });

            map.addListener('idle', debounce(async () => {
                document.querySelector('.location-center-pin')?.classList.remove('floating');
                const center = map.getCenter();
                if (center) {
                    const lat = center.lat();
                    const lon = center.lng();
                    const data = await reverseGeocode(lat, lon);
                    updateAddressPreview(data, false);
                }
                isMoving = false;
            }, 300));
        } else {
            map.setCenter(initialCoords);
            map.setZoom(17);
            if (window.google?.maps?.event) {
                window.google.maps.event.trigger(map, 'resize');
            }
        }

        // Initial geocode preview
        updateAddressPreview(null, true);
        reverseGeocode(initialCoords.lat, initialCoords.lng).then(data => updateAddressPreview(data, false));
    } catch (err) {
        console.error('Failed to initialize Google Maps in location picker:', err);
    }
};

// Event listeners attached once on DOM load
document.addEventListener('DOMContentLoaded', () => {
    restoreLastLocationIntoState();
    updateLocationPillDisplay();

    document.getElementById('location-pill-trigger')?.addEventListener('click', () => openLocationPicker());

    const modal = document.getElementById('location-picker-modal');
    if (!modal) return;

    const searchInput = document.getElementById('location-search-input');
    const searchResults = document.getElementById('location-search-results');
    const clearBtn = modal.querySelector('.clear-search-btn');
    const tagsContainer = modal.querySelector('.save-as-tags');

    // GPS FAB
    document.getElementById('location-picker-gps-btn')?.addEventListener('click', () => {
        if (!navigator.geolocation) {
            showNotification("Geolocation is not supported by your browser.", "info");
            return;
        }
        const btn = document.getElementById('location-picker-gps-btn');
        btn.classList.add('locating');

        navigator.geolocation.getCurrentPosition((pos) => {
            if (map) {
                map.setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                map.setZoom(18);
            }
            btn.classList.remove('locating');
        }, () => {
            showNotification("GPS error. Please select manually.", "info");
            btn.classList.remove('locating');
        }, { enableHighAccuracy: true });
    });

    // Close button
    document.getElementById('location-picker-close-btn')?.addEventListener('click', () => modal.classList.add('hidden'));

    // Debounced search
    const debouncedSearch = debounce((query) => handlePlaceSearch(query), 350);
    searchInput.addEventListener('input', () => {
        const query = searchInput.value.trim();
        debouncedSearch(query);
        clearBtn.classList.toggle('hidden', !query);
    });

    clearBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchResults.classList.add('hidden');
        clearBtn.classList.add('hidden');
        searchInput.focus();
    });

    // Search results interaction
    searchResults.addEventListener('click', (e) => {
        const item = e.target.closest('.search-result-item');
        if (!item) return;
        if (item.id === 'search-use-current-location') {
            document.getElementById('location-picker-gps-btn')?.click();
        } else if (item.dataset.lat && item.dataset.lon) {
            const lat = parseFloat(item.dataset.lat);
            const lon = parseFloat(item.dataset.lon);
            if (map) {
                map.setCenter({ lat, lng: lon });
                map.setZoom(18);
            }
        }
        searchResults.classList.add('hidden');
    });

    // Save-as tags
    tagsContainer.addEventListener('click', e => {
        const btn = e.target.closest('.tag-btn');
        if (btn) {
            tagsContainer.querySelectorAll('.tag-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        }
    });

    // Confirmation logic
    document.getElementById('location-confirm-btn')?.addEventListener('click', async (e) => {
        const confirmBtn = e.target;
        if (isMoving || !currentAddress || !map) return;

        setButtonLoadingState(confirmBtn, true);
        const center = map.getCenter();
        const coords = {
            lat: typeof center.lat === 'function' ? center.lat() : center.lat,
            lon: typeof center.lng === 'function' ? center.lng() : (center.lng ?? center.lon)
        };
        state.setUserLocation(coords);

        const addr = currentAddress.address || {};
        const selectedTag = tagsContainer.querySelector('.tag-btn.active')?.dataset.tagName || 'Home';

        const newAddress = {
            id: 'addr_' + Date.now(),
            name: selectedTag,
            street: addr.road || addr.suburb || addr.neighbourhood || addr.amenity || (currentAddress.display_name ? currentAddress.display_name.split(',')[0] : 'My Location'),
            city: addr.city || addr.town || addr.village || 'Krishnanagar',
            pincode: addr.postcode || '',
            lat: coords.lat,
            lon: coords.lon
        };

        if (state.isLoggedIn && state.userDetails) {
            const user = state.userDetails;
            const existingAddresses = user.addresses || [];
            const existingIndex = existingAddresses.findIndex(a => a.name === selectedTag);
            const updatedAddresses = [...existingAddresses];
            if (existingIndex > -1) {
                const [existing] = updatedAddresses.splice(existingIndex, 1);
                updatedAddresses.unshift({ ...newAddress, id: existing.id });
            } else {
                updatedAddresses.unshift(newAddress);
            }
            state.setUserDetails({ ...user, addresses: updatedAddresses });
            await api.saveCurrentUserProfile();
        } else {
            state.setGuestPincode(newAddress.pincode);
        }

        await updateDeliveryCharge();
        showNotification("Location set successfully!", "success");

        localStorage.setItem(LAST_LOCATION_KEY, JSON.stringify(newAddress));
        updateLocationPillDisplay();
        window.dispatchEvent(new CustomEvent('locationUpdated', { detail: newAddress }));

        modal.classList.add('hidden');

        if (onConfirmCallback) onConfirmCallback(newAddress);
        setButtonLoadingState(confirmBtn, false);
    });

    window.addEventListener('locationUpdated', updateLocationPillDisplay);
});
