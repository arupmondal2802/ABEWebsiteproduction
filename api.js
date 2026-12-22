import * as state from './state.js';
import { showLoadingOverlay } from './dom-helpers.js';
import { showNotification } from './lib/utils.js';

// --- Main Content backend (services/homepage/car database) — Cloudflare Worker + Postgres, same-origin ---
// Keep the exact throw-on-failure contract these four functions always had (do not route through
// the fallback-swallowing apiGet helper below) — callers already have their own error handling
// built around "throws".

export const fetchHomepageData = async () => {
  const response = await fetch('/api/content/homepage', { method: 'GET', credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Server responded with ${response.status}`);
  const data = await response.json();
  if (data.status !== 'success') throw new Error(data.message);
  // Banners are admin-managed (pages/adminHomepageContent.js) — previously 4 hardcoded promo
  // banners were force-prepended here on every load, so an admin's real edits to those same
  // "home-body" slots never appeared on the site (the admin table already excluded these from
  // its list, since they have no id — see loadHomepageContentData's filter). Trust the DB.
  return { reels: data.reels || [], testimonials: data.testimonials || [], banners: data.banners || [] };
};

export const fetchServicesByCategory = async (category) => {
  const url = new URL('/api/content/services', location.origin);
  url.searchParams.set('category', category);
  const response = await fetch(url.pathname + url.search, { method: 'GET', credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Server responded with ${response.status}`);
  const data = await response.json();
  if (data.status !== 'success') throw new Error(data.message);
  return data.services || [];
};

export const fetchAllServices = async () => {
  const response = await fetch('/api/content/services', { method: 'GET', credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Server responded with ${response.status}`);
  const data = await response.json();
  if (data.status !== 'success') throw new Error(data.message);
  return data.services || [];
};

export const fetchCarDatabase = async () => {
  try {
    const response = await fetch('/api/content/car-data', { method: 'GET', credentials: 'same-origin' });
    if (!response.ok) { const errorText = await response.text(); throw new Error(`Server responded with ${response.status}: ${errorText}`); }
    const result = await response.json();
    if (result.status !== 'success') { throw new Error(result.message || 'An unknown error occurred on the backend.'); }
    state.setCarDatabase(result.carData || null);
    return result.carData || null;
  } catch (error) {
    console.error(`Error fetching car database:`, error);
    throw error;
  }
};

// --- User Data backend — Cloudflare Worker + Postgres, same-origin ---

const handleSessionExpired = () => {
  if (state.isLoggedIn) {
    state.setLoggedIn(false, null);
    showNotification('Your session has expired. Please log in again.', 'error');
  }
};

const handleAdminSessionExpired = () => {
  adminBearerToken = '';
};

// Silent GET — mirrors the old pattern of background-loading public data: log and fall back
// rather than surfacing an error notification for read-only, non-critical fetches.
const apiGet = async (path, fallback) => {
  try {
    const response = await fetch(path, { method: 'GET', credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Server responded with ${response.status}`);
    const data = await response.json();
    if (data.status !== 'success') throw new Error(data.message);
    return data;
  } catch (e) {
    console.error(`Failed to GET ${path}:`, e);
    return fallback;
  }
};

const apiAdminGet = async (path, fallback) => {
  try {
    const response = await fetch(path, { method: 'GET', headers: authHeaders(), credentials: 'same-origin', cache: 'no-store' });
    if (response.status === 401) handleAdminSessionExpired();
    if (!response.ok) throw new Error(`Server responded with ${response.status}`);
    const data = await response.json();
    if (data.status !== 'success') throw new Error(data.message);
    return data;
  } catch (e) {
    console.error(`Failed to GET ${path}:`, e);
    return fallback;
  }
};

// In-memory admin token for cross-origin preview iframes where partitioned/SameSite cookies may not stick.
// Deliberately kept in memory only (never localStorage/sessionStorage).
let adminBearerToken = '';

const authHeaders = (extra = {}) => {
  const headers = { ...extra };
  if (adminBearerToken) {
    headers.Authorization = `Bearer ${adminBearerToken}`;
  }
  return headers;
};

// Write (POST/PUT/DELETE/PATCH) — shows a notification and returns {success:false} on failure,
// same contract the old postToBackend() gave every save/delete call site in this codebase.
const apiWrite = async (method, path, payload, loadingMessage, { suppressErrorToast = false } = {}) => {
  if (loadingMessage) showLoadingOverlay(true, loadingMessage);
  try {
    const response = await fetch(path, {
      method,
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'same-origin',
      body: JSON.stringify(payload ?? {}),
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      const isAdminPath =
        path.startsWith('/api/admin/') ||
        path.startsWith('/api/content/') ||
        path.startsWith('/api/user-data/hubs') ||
        path.startsWith('/api/user-data/slot-blocks') ||
        path.startsWith('/api/user-data/coupons') ||
        path.startsWith('/api/user-data/addon-availability') ||
        (method === 'PATCH' && path.startsWith('/api/user-data/orders/'));
      if (isAdminPath) handleAdminSessionExpired();
      else handleSessionExpired();
    }
    if (!response.ok || (result.status !== 'success' && result.status !== 'notFound')) {
      const errMsg = result.message || `Server responded with ${response.status}`;
      if (!suppressErrorToast) {
        showNotification(`Failed to save data: ${errMsg}`, 'error');
      }
      return {
        success: false,
        data: null,
        errorCode: result.code || null,
        message: errMsg,
        status: response.status,
      };
    }
    return { success: true, data: result };
  } catch (error) {
    console.error(`Error on ${method} ${path}:`, error);
    const errMsg = error instanceof Error ? error.message : String(error);
    if (!suppressErrorToast) {
      showNotification(`Failed to save data: ${errMsg}`, 'error');
    }
    return { success: false, data: null, errorCode: null, message: errMsg };
  } finally {
    if (loadingMessage) showLoadingOverlay(false);
  }
};

export const fetchReviews = async () => {
  const data = await apiGet('/api/user-data/reviews', { reviews: [] });
  return data.reviews || [];
};

export const fetchAllData = async (showOverlay = true) => {
  if (showOverlay) showLoadingOverlay(true, 'Refreshing all data...');
  try {
    const [homepageData, allServices, carData, reviewsData, hubsData, slotBlocksData] = await Promise.all([fetchHomepageData(), fetchAllServices(), fetchCarDatabase(), fetchReviews(), fetchHubs(), fetchSlotBlocks()]);
    state.setReels(homepageData.reels);
    state.setTestimonials(homepageData.testimonials);
    state.setBanners(homepageData.banners);
    state.setServices(allServices);
    state.setCarDatabase(carData);
    state.setReviews(reviewsData);
    state.setHubs(hubsData);
    state.setSlotBlocks(slotBlocksData);
  } catch (error) {
    console.error('Failed to refresh all data:', error);
    throw error;
  } finally {
    if (showOverlay) showLoadingOverlay(false);
  }
};

// Identity now comes from the server-verified session cookie, not a client-supplied mobile —
// see components/modals/authModal.js's post-OTP server verification step.
export const fetchUserData = async () => {
  showLoadingOverlay(true, 'Fetching your data...');
  try {
    const response = await fetch('/api/user-data/profile', { method: 'GET', credentials: 'same-origin' });
    if (response.status === 401) return null;
    if (!response.ok) throw new Error(`Server responded with ${response.status}`);
    const result = await response.json();
    if (result.status === 'notFound') return null;
    if (result.status !== 'success') throw new Error(result.message || 'Failed to get user data.');
    return { profile: result.profile, orders: result.orders || [] };
  } catch (error) {
    console.error('Error fetching user data:', error);
    throw error;
  } finally {
    showLoadingOverlay(false);
  }
};

export const saveNewOrder = async (orders) => {
  const result = await apiWrite('POST', '/api/user-data/orders', orders, 'Saving your order...');
  return result.success ? orders : null;
};

const buildFetchError = (response, data, fallbackMessage) => {
  const err = new Error(data?.message || fallbackMessage || `Server responded with ${response.status}`);
  err.status = response.status;
  err.code = data?.code || '';
  return err;
};

export const fetchAdminOrders = async ({ withMeta = false } = {}) => {
  const response = await fetch('/api/user-data/orders', { method: 'GET', headers: authHeaders(), credentials: 'same-origin', cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) handleAdminSessionExpired();
  if (!response.ok || data.status !== 'success') {
    throw buildFetchError(response, data, `Server responded with ${response.status}`);
  }
  const orders = data.orders || [];
  return withMeta ? { orders, storage: data.storage || '' } : orders;
};

export const updateOrderStatus = async (orderId, status, { returnDetails = false, silent = false, suppressErrorToast = false } = {}) => {
  const result = await apiWrite(
    'PATCH',
    `/api/user-data/orders/${encodeURIComponent(orderId)}/status`,
    { status },
    silent ? null : 'Updating order status...',
    { suppressErrorToast }
  );
  if (returnDetails) {
    return {
      success: result.success,
      orderStatus: result.data?.orderStatus || status,
      storage: result.data?.storage || '',
      message: result.message || result.data?.message || '',
      status: result.status || 0,
    };
  }
  return result.success;
};

export const saveReview = async (review) => {
  if (!state.userDetails) { showNotification('You must be logged in to leave a review.', 'error'); return false; }
  const payload = { ...review, userName: `${state.userDetails.firstName} ${state.userDetails.lastName}`.trim() };
  const result = await apiWrite('POST', '/api/user-data/reviews', payload, 'Submitting your review...');
  return result.success;
};

// The Worker's saveProfile route reads firstName/lastName/carNumber/selectedVariant/addresses
// directly off the body (selectedVariant nested, same shape state.userDetails already has) and
// derives the mobile from the session — no flattening into car_* fields needed client-side
// anymore, that mapping now happens server-side.
export const saveCurrentUserProfile = async () => {
  if (!state.userDetails) return false;
  const result = await apiWrite('PUT', '/api/user-data/profile', state.userDetails, 'Saving profile...');
  return result.success;
};

export const saveEnquiry = async (enquiryData, { silent = false, returnDetails = false, suppressErrorToast = false } = {}) => {
  const result = await apiWrite('POST', '/api/user-data/enquiries', enquiryData, silent ? null : 'Submitting your enquiry...', { suppressErrorToast });
  return returnDetails ? result : result.success;
};

export const fetchEnquiries = async ({ withMeta = false } = {}) => {
  const response = await fetch('/api/user-data/enquiries', { method: 'GET', headers: authHeaders(), credentials: 'same-origin', cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) handleAdminSessionExpired();
  if (!response.ok || data.status !== 'success') {
    throw buildFetchError(response, data, `Server responded with ${response.status}`);
  }
  const enquiries = data.enquiries || [];
  return withMeta ? { enquiries, storage: data.storage || '' } : enquiries;
};

export const fetchAdminCustomers = async ({ withMeta = false } = {}) => {
  const response = await fetch('/api/user-data/customers', { method: 'GET', headers: authHeaders(), credentials: 'same-origin', cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) handleAdminSessionExpired();
  if (!response.ok || data.status !== 'success') {
    throw buildFetchError(response, data, `Server responded with ${response.status}`);
  }
  const customers = data.customers || [];
  return withMeta ? { customers, storage: data.storage || '' } : customers;
};

export const trackPageVisit = (payload) => {
  if (typeof window === 'undefined' || !payload) return;
  try {
    fetch('/api/user-data/traffic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true,
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {}
};

export const fetchAdminTraffic = async ({ days = '30', channel = 'all' } = {}) => {
  const params = new URLSearchParams({ days: String(days || '30'), channel: String(channel || 'all') });
  const response = await fetch(`/api/user-data/traffic?${params}`, {
    method: 'GET',
    headers: authHeaders(),
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) handleAdminSessionExpired();
  if (!response.ok || data.status !== 'success') {
    throw new Error(data.message || `Server responded with ${response.status}`);
  }
  return data;
};

export const fetchHubs = async () => {
  const data = await apiGet('/api/user-data/hubs', { hubs: [] });
  return data.hubs || [];
};

export const fetchSlotBlocks = async () => {
  const data = await apiGet('/api/user-data/slot-blocks', { slotBlocks: [] });
  return data.slotBlocks || [];
};

export const getBookingCounts = async (hubId, date) => {
  const params = new URLSearchParams({ hubId, date });
  const data = await apiGet(`/api/user-data/booking-counts?${params}`, { counts: {} });
  return data.counts || {};
};

export const saveHub = async (hubData) => {
  const result = await apiWrite('PUT', `/api/user-data/hubs/${encodeURIComponent(hubData.hubId)}`, hubData, 'Saving hub...');
  return result.success;
};

export const deleteHub = async (hubId) => {
  const result = await apiWrite('DELETE', `/api/user-data/hubs/${encodeURIComponent(hubId)}`, undefined, 'Deleting hub...');
  return result.success;
};

export const saveSlotBlock = async (blockData) => {
  const result = await apiWrite('POST', '/api/user-data/slot-blocks', blockData, 'Saving block...');
  return result.success;
};

export const deleteSlotBlock = async (blockId) => {
  const result = await apiWrite('DELETE', `/api/user-data/slot-blocks/${encodeURIComponent(blockId)}`, undefined, 'Deleting block...');
  return result.success;
};

export const fetchCoupons = async () => {
  const data = await apiGet('/api/user-data/coupons', { coupons: [] });
  return data.coupons || [];
};

export const saveCoupon = async (couponData) => {
  const result = await apiWrite('PUT', `/api/user-data/coupons/${encodeURIComponent(couponData.code)}`, couponData, 'Saving coupon...');
  return result.success;
};

export const deleteCoupon = async (code) => {
  const result = await apiWrite('DELETE', `/api/user-data/coupons/${encodeURIComponent(code)}`, undefined, 'Deleting coupon...');
  return result.success;
};

export const fetchAddonAvailability = async () => {
  const data = await apiGet('/api/user-data/addon-availability', { addonAvailability: [] });
  return data.addonAvailability || [];
};

export const saveAddonAvailability = async (addonAvailabilityData) => {
  const result = await apiWrite('PUT', `/api/user-data/addon-availability/${encodeURIComponent(addonAvailabilityData.id)}`, addonAvailabilityData, 'Saving availability...');
  return result.success;
};

// --- Auth ---

// Verifies the MSG91 widget's access-token server-side and establishes the httpOnly customer
// session cookie. Returns the mobile number the server confirmed, or null on failure.
export const verifyOtpWithServer = async (accessToken, mobile = '') => {
  const response = await fetch('/api/auth/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ accessToken, mobile }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.status !== 'success') {
    throw new Error(result.message || 'Could not verify your OTP with the server. Please try again.');
  }
  return result.mobile;
};

export const customerLogout = async () => {
  try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); }
  catch (error) { console.error('Error logging out:', error); }
};

export const adminLogin = async (password) => {
  try {
    const response = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ password }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.status === 'success') {
      if (result.token) adminBearerToken = result.token;
      return { success: true, message: result.message, storage: result.storage || null };
    }
    return { success: false, message: result.message || 'Incorrect password.', storage: result.storage || null };
  } catch (error) {
    console.error('Error logging in as admin:', error);
    return { success: false, message: 'Could not reach the server.', storage: null };
  }
};

export const setupAdminPassword = async (password) => {
  try {
    const response = await fetch('/api/admin/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ password }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.status === 'success') {
      if (result.token) adminBearerToken = result.token;
      return { success: true, message: result.message, storage: result.storage || null };
    }
    return { success: false, message: result.message || 'Failed to configure password.', storage: result.storage || null };
  } catch (error) {
    console.error('Error setting up admin password:', error);
    return { success: false, message: 'Could not reach the server.', storage: null };
  }
};

export const adminLogout = async () => {
  adminBearerToken = '';
  try { await fetch('/api/admin/logout', { method: 'POST', headers: authHeaders(), credentials: 'same-origin' }); }
  catch (error) { console.error('Error logging out:', error); }
};

export const adminCheckSessionStatus = async () => {
  try {
    const response = await fetch('/api/admin/me', {
      method: 'GET',
      headers: authHeaders(),
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.status === 'success') {
      return {
        authenticated: Boolean(result.authenticated),
        storage: result.storage || 'unknown',
        needsSetup: false,
        devManagerEligible: Boolean(result.devManagerEligible),
      };
    }
    return {
      authenticated: false,
      storage: result.storage || null,
      needsSetup: Boolean(result.needsSetup),
      devManagerEligible: Boolean(result.devManagerEligible),
    };
  } catch (error) {
    console.error('Error checking admin session:', error);
    return { authenticated: false, storage: null, needsSetup: false, devManagerEligible: false };
  }
};

// Kept for backward compatibility
export const adminCheckSession = async () => {
  const status = await adminCheckSessionStatus();
  return status.authenticated;
};

export const changeAdminPassword = async (currentPassword, newPassword) => {
  try {
    const response = await fetch('/api/admin/change-password', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'same-origin',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const result = await response.json().catch(() => ({}));
    return { success: response.ok && result.status === 'success', message: result.message };
  } catch (error) {
    console.error('Error changing admin password:', error);
    return { success: false, message: 'Could not reach the server.' };
  }
};

export const resetAdminPasswordHash = async (newPassword) => {
  try {
    const response = await fetch('/api/admin/reset-password-hash', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'same-origin',
      body: JSON.stringify({ newPassword }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.status === 'success') {
      if (result.token) adminBearerToken = result.token;
      return {
        success: true,
        message: result.message || 'Admin password hash reset successfully.',
        storage: result.storage || null,
      };
    }
    return {
      success: false,
      message: result.message || 'Could not reset admin password hash.',
      storage: result.storage || null,
    };
  } catch (error) {
    console.error('Error resetting admin password hash:', error);
    return { success: false, message: 'Could not reach the server.', storage: null };
  }
};

// --- Main Content admin CRUD (services / homepage content / car database) ---

export const saveService = async (serviceData) => {
  const result = await apiWrite('PUT', `/api/content/services/${encodeURIComponent(serviceData.id)}`, serviceData, 'Saving service...');
  return result.success;
};

export const bulkSaveServices = async (services, onProgress) => {
  const list = Array.isArray(services) ? services : [];
  if (list.length === 0) {
    return { success: false, savedCount: 0, failedCount: 0, storage: null, warning: '', errors: ['No services provided.'] };
  }

  const CHUNK_SIZE = 50;
  const totalChunks = Math.ceil(list.length / CHUNK_SIZE);
  let savedCount = 0;
  let failedCount = 0;
  let storage = null;
  let warning = '';
  const errors = [];

  for (let i = 0; i < totalChunks; i++) {
    const chunk = list.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    try {
      const response = await fetch('/api/content/services/bulk', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'same-origin',
        body: JSON.stringify({ services: chunk }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) {
        handleAdminSessionExpired();
      }
      if (!response.ok || result.status !== 'success') {
        failedCount += chunk.length;
        const chunkErrors = Array.isArray(result.errors) && result.errors.length > 0
          ? result.errors
          : [result.message || `Batch ${i + 1} failed with status ${response.status}`];
        errors.push(...chunkErrors);
      } else {
        savedCount += result.savedCount ?? chunk.length;
        if (result.storage) storage = result.storage;
        if (result.warning) warning = result.warning;
      }
    } catch (error) {
      failedCount += chunk.length;
      errors.push(`Batch ${i + 1} network error: ${error instanceof Error ? error.message : String(error)}`);
    }

    if (typeof onProgress === 'function') {
      onProgress({
        processed: Math.min((i + 1) * CHUNK_SIZE, list.length),
        total: list.length,
        chunkIndex: i + 1,
        totalChunks,
      });
    }
  }

  return {
    success: failedCount === 0 && savedCount > 0,
    savedCount,
    failedCount,
    storage,
    warning,
    errors,
  };
};

export const deleteService = async (id) => {
  const result = await apiWrite('DELETE', `/api/content/services/${encodeURIComponent(id)}`, undefined, 'Deleting service...');
  return result.success;
};

export const savePpfPackage = async (serviceData) => {
  return apiWrite(
    'PUT',
    `/api/content/services/${encodeURIComponent(serviceData.id)}?requireNeon=1`,
    serviceData,
    'Saving protection package to Neon...'
  );
};

export const deletePpfPackage = async (id) => {
  return apiWrite(
    'DELETE',
    `/api/content/services/${encodeURIComponent(id)}?requireNeon=1`,
    undefined,
    'Deleting protection package from Neon...'
  );
};

export const saveReel = async (reelData) => {
  const path = reelData.id ? `/api/content/reels/${reelData.id}` : '/api/content/reels';
  const result = await apiWrite(reelData.id ? 'PUT' : 'POST', path, reelData, 'Saving reel...');
  return result.success;
};
export const deleteReel = async (id) => (await apiWrite('DELETE', `/api/content/reels/${id}`, undefined, 'Deleting reel...')).success;

export const saveTestimonial = async (testimonialData) => {
  const path = testimonialData.id ? `/api/content/testimonials/${testimonialData.id}` : '/api/content/testimonials';
  const result = await apiWrite(testimonialData.id ? 'PUT' : 'POST', path, testimonialData, 'Saving testimonial...');
  return result.success;
};
export const deleteTestimonial = async (id) => (await apiWrite('DELETE', `/api/content/testimonials/${id}`, undefined, 'Deleting testimonial...')).success;

export const saveBanner = async (bannerData) => {
  const path = bannerData.id ? `/api/content/banners/${bannerData.id}` : '/api/content/banners';
  const result = await apiWrite(bannerData.id ? 'PUT' : 'POST', path, bannerData, 'Saving banner...');
  return result.success;
};
export const deleteBanner = async (id) => (await apiWrite('DELETE', `/api/content/banners/${id}`, undefined, 'Deleting banner...')).success;

// Public read (the storefront needs it too), so it uses the silent-fallback apiGet: if categories
// fail to load the Products page still renders, just without the category strip/shelves.
export const fetchProductCategories = async () => {
  const data = await apiGet('/api/content/product-categories', { productCategories: [] });
  return data.productCategories || [];
};
export const saveProductCategory = async (categoryData) => {
  const path = categoryData.id ? `/api/content/product-categories/${categoryData.id}` : '/api/content/product-categories';
  const result = await apiWrite(categoryData.id ? 'PUT' : 'POST', path, categoryData, 'Saving category...');
  return result.success;
};
export const deleteProductCategory = async (id) => (await apiWrite('DELETE', `/api/content/product-categories/${id}`, undefined, 'Deleting category...')).success;

export const fetchCarBrandsAdmin = async ({ withMeta = false } = {}) => {
  const data = await apiAdminGet('/api/content/car-brands', { carBrands: [], storage: '' });
  if (withMeta) return { carBrands: data.carBrands || [], storage: data.storage || '' };
  return data.carBrands || [];
};
export const saveCarBrand = async (brandData) => {
  const path = brandData.id ? `/api/content/car-brands/${brandData.id}` : '/api/content/car-brands';
  const result = await apiWrite(brandData.id ? 'PUT' : 'POST', path, brandData, 'Saving brand...');
  return result.success;
};
export const deleteCarBrand = async (id) => (await apiWrite('DELETE', `/api/content/car-brands/${id}`, undefined, 'Deleting brand...')).success;

export const fetchCarModelsAdmin = async () => {
  const data = await apiAdminGet('/api/content/car-models', { carModels: [] });
  return data.carModels || [];
};
export const saveCarModel = async (modelData) => {
  const path = modelData.id ? `/api/content/car-models/${modelData.id}` : '/api/content/car-models';
  const result = await apiWrite(modelData.id ? 'PUT' : 'POST', path, modelData, 'Saving model...');
  return result.success;
};
export const deleteCarModel = async (id) => (await apiWrite('DELETE', `/api/content/car-models/${id}`, undefined, 'Deleting model...')).success;

export const fetchCarVariantsAdmin = async () => {
  const data = await apiAdminGet('/api/content/car-variants', { carVariants: [] });
  return data.carVariants || [];
};
export const saveCarVariant = async (variantData) => {
  const path = variantData.id ? `/api/content/car-variants/${variantData.id}` : '/api/content/car-variants';
  const result = await apiWrite(variantData.id ? 'PUT' : 'POST', path, variantData, 'Saving variant...');
  return result.success;
};
export const deleteCarVariant = async (id) => (await apiWrite('DELETE', `/api/content/car-variants/${id}`, undefined, 'Deleting variant...')).success;

export const bulkSaveCarDatabase = async (rows, onProgress = null) => {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) {
    return { success: false, savedCount: 0, failedCount: 0, errors: ['No valid car rows to upload.'] };
  }

  const CHUNK_SIZE = 100;
  const totalChunks = Math.ceil(list.length / CHUNK_SIZE);
  let savedCount = 0;
  let failedCount = 0;
  let storage = '';
  let warning = '';
  let errorCode = '';
  const errors = [];
  const totals = {
    brandsCreated: 0,
    brandsUpdated: 0,
    modelsCreated: 0,
    modelsUpdated: 0,
    variantsCreated: 0,
    variantsUpdated: 0,
  };

  for (let i = 0; i < totalChunks; i++) {
    const chunk = list.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    try {
      const response = await fetch('/api/content/car-database/bulk', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'same-origin',
        body: JSON.stringify({ rows: chunk }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) handleAdminSessionExpired();
      if (!response.ok || result.status !== 'success') {
        failedCount += chunk.length;
        if (result.storage) storage = result.storage;
        if (result.code) errorCode = result.code;
        const batchMsg = result.message || `Batch ${i + 1} failed (${response.status})`;
        errors.push(`Batch ${i + 1}: ${batchMsg}`);
        if (result.code === 'NEON_DATABASE_NOT_CONFIGURED') {
          failedCount += list.length - ((i + 1) * CHUNK_SIZE);
          break;
        }
      } else {
        savedCount += Number(result.savedCount) || chunk.length;
        if (result.storage) storage = result.storage;
        if (result.warning) warning = result.warning;
        if (result.stats) {
          totals.brandsCreated += Number(result.stats.brandsCreated) || 0;
          totals.brandsUpdated += Number(result.stats.brandsUpdated) || 0;
          totals.modelsCreated += Number(result.stats.modelsCreated) || 0;
          totals.modelsUpdated += Number(result.stats.modelsUpdated) || 0;
          totals.variantsCreated += Number(result.stats.variantsCreated) || 0;
          totals.variantsUpdated += Number(result.stats.variantsUpdated) || 0;
        }
      }
    } catch (error) {
      failedCount += chunk.length;
      errors.push(`Batch ${i + 1} network error: ${error instanceof Error ? error.message : String(error)}`);
    }

    if (typeof onProgress === 'function') {
      onProgress({
        processed: Math.min((i + 1) * CHUNK_SIZE, list.length),
        total: list.length,
        chunkIndex: i + 1,
        totalChunks,
      });
    }
  }

  return {
    success: failedCount === 0 && savedCount > 0,
    savedCount,
    failedCount,
    stats: totals,
    storage,
    errorCode,
    warning,
    errors,
  };
};

export const fetchPpfStudioConfig = async () => {
  try {
    const response = await fetch('/api/content/ppf-studio-config', { method: 'GET', credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Server responded with ${response.status}`);
    const data = await response.json();
    if (data.status !== 'success') throw new Error(data.message || 'Failed to load PPF Studio configuration.');
    if (data.config) state.setPpfStudioConfig(data.config);
    return {
      config: data.config || null,
      isCustom: Boolean(data.isCustom),
      updatedAt: data.updatedAt || null,
      storage: data.storage || null,
    };
  } catch (error) {
    console.warn('Could not load PPF Studio config from server, using defaults:', error?.message || error);
    return { config: null, isCustom: false, updatedAt: null, storage: null };
  }
};

export const savePpfStudioConfig = async (config) => {
  const result = await apiWrite('PUT', '/api/content/ppf-studio-config', { config }, 'Saving PPF Studio config...');
  if (result.success && result.data?.config) {
    state.setPpfStudioConfig(result.data.config);
  }
  return result;
};

export const resetPpfStudioConfig = async () => {
  const result = await apiWrite('DELETE', '/api/content/ppf-studio-config', undefined, 'Resetting PPF Studio config...');
  if (result.success && result.data?.config) {
    state.setPpfStudioConfig(result.data.config);
  }
  return result;
};

