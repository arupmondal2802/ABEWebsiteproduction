import * as state from '../../state.js';
import * as api from '../../api.js';
import { initializeOtpService } from './authModal.js';
import { updateProfileUI } from './profileModal.js';
import { updateCarSelectorDisplay } from './carSelectorModal.js';
import { promptAddCarToGarage } from './garagePromptModal.js';
import { isVariantInUserGarage, addCarToGarageAndSave } from '../../pages/myCars.js';
import { setButtonLoadingState } from '../../dom-helpers.js';
import { showNotification, escapeHtml, calculateServicePrice } from '../../lib/utils.js';
import { handleNavigation } from '../../router.js';
import * as analytics from '../../analytics.js';

const getSelectedServicePriceDisplay = (service, selectedVariant) => {
    if (!service || !selectedVariant) return '';
    const { price } = calculateServicePrice(service, { selectedVariant });
    const rounded = Math.round(Number(price) || 0);
    return rounded > 0 ? `₹${rounded}` : '';
};

let targetService = null;
let pendingLead = null;
let listenersBound = false;
let resendCooldownInterval = null;

const findIgnoreCase = (collection, key, value) => {
    if (!value || !Array.isArray(collection)) return undefined;
    return collection.find(item => item && item[key] && item[key].toUpperCase() === value.toUpperCase());
};

const getModelsForBrand = (brandName) => {
    const brandData = findIgnoreCase(state.carDatabase, 'name', brandName);
    if (!brandData?.models) return [];
    return Object.entries(brandData.models)
        .map(([name, details]) => ({ name, ...details }))
        .sort((a, b) => a.name.localeCompare(b.name));
};

const getVariantsForModel = (brandName, modelName) => {
    const brandData = findIgnoreCase(state.carDatabase, 'name', brandName);
    if (!brandData?.models || !modelName) return [];
    const modelKey = Object.keys(brandData.models).find(k => k.toUpperCase() === modelName.toUpperCase());
    const variants = modelKey ? brandData.models[modelKey]?.variants : null;
    if (!variants) return [];
    if (Array.isArray(variants)) return variants;
    if (typeof variants === 'object') {
        return Object.entries(variants).map(([name, details]) => ({ name, ...details }));
    }
    return [];
};

const getModelImage = (brandName, modelName) => {
    const brandData = findIgnoreCase(state.carDatabase, 'name', brandName);
    if (!brandData?.models || !modelName) return '';
    const modelKey = Object.keys(brandData.models).find(k => k.toUpperCase() === modelName.toUpperCase());
    return modelKey ? (brandData.models[modelKey]?.image || '') : '';
};

const resolveSelectedVariantObject = (brandName, modelName, variantName) => {
    const variants = getVariantsForModel(brandName, modelName);
    const variantData = findIgnoreCase(variants, 'name', variantName);
    if (variantData) {
        return { ...variantData, brand: brandName, model: modelName };
    }
    return { brand: brandName, model: modelName, name: variantName };
};

const updateCarPreview = () => {
    const preview = document.getElementById('gp-car-preview');
    const brandVal = document.getElementById('gp-car-brand')?.value || '';
    const modelVal = document.getElementById('gp-car-model')?.value || '';
    const variantVal = document.getElementById('gp-car-variant')?.value || '';

    if (!preview) return;
    if (!brandVal || !modelVal) {
        preview.classList.add('hidden');
        preview.innerHTML = '';
        return;
    }

    const image = getModelImage(brandVal, modelVal);
    const variantObj = variantVal ? resolveSelectedVariantObject(brandVal, modelVal, variantVal) : null;
    const metaParts = [variantObj?.tag, variantObj?.fuel_type].filter(Boolean);

    preview.innerHTML = `
        ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(modelVal)}" class="gp-car-preview-img" referrerpolicy="no-referrer">` : '<div class="gp-car-preview-fallback"><i class="fas fa-car"></i></div>'}
        <div class="gp-car-preview-info">
            <strong>${escapeHtml(brandVal)} ${escapeHtml(modelVal)}</strong>
            <span>${escapeHtml(variantVal || 'Select variant')}${metaParts.length ? ` · ${escapeHtml(metaParts.join(' · '))}` : ''}</span>
        </div>
    `;
    preview.classList.remove('hidden');
};

const populateBrands = (preselectBrand = '') => {
    const brandSelect = document.getElementById('gp-car-brand');
    const modelSelect = document.getElementById('gp-car-model');
    const variantSelect = document.getElementById('gp-car-variant');
    if (!brandSelect || !modelSelect || !variantSelect) return;

    const brands = Array.isArray(state.carDatabase) ? state.carDatabase : [];
    brandSelect.innerHTML = '<option value="">Select Brand</option>' +
        brands.map(b => `<option value="${escapeHtml(b.name)}">${escapeHtml(b.name)}</option>`).join('');
    brandSelect.disabled = brands.length === 0;

    if (preselectBrand) {
        const match = brands.find(b => b.name.toUpperCase() === preselectBrand.toUpperCase());
        if (match) brandSelect.value = match.name;
    }

    populateModels(brandSelect.value, state.guestSelectedCar?.selectedVariant?.model || '');
};

const populateModels = (brandName, preselectModel = '') => {
    const modelSelect = document.getElementById('gp-car-model');
    const variantSelect = document.getElementById('gp-car-variant');
    if (!modelSelect || !variantSelect) return;

    if (!brandName) {
        modelSelect.innerHTML = '<option value="">Select Model</option>';
        modelSelect.disabled = true;
        populateVariants('', '');
        return;
    }

    const models = getModelsForBrand(brandName);
    modelSelect.innerHTML = '<option value="">Select Model</option>' +
        models.map(m => `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)}</option>`).join('');
    modelSelect.disabled = models.length === 0;

    if (preselectModel) {
        const match = models.find(m => m.name.toUpperCase() === preselectModel.toUpperCase());
        if (match) modelSelect.value = match.name;
    }

    populateVariants(brandName, modelSelect.value, state.guestSelectedCar?.selectedVariant?.name || '');
};

const populateVariants = (brandName, modelName, preselectVariant = '') => {
    const variantSelect = document.getElementById('gp-car-variant');
    if (!variantSelect) return;

    if (!brandName || !modelName) {
        variantSelect.innerHTML = '<option value="">Select Variant</option>';
        variantSelect.disabled = true;
        updateCarPreview();
        return;
    }

    const variants = getVariantsForModel(brandName, modelName);
    variantSelect.innerHTML = '<option value="">Select Variant</option>' +
        variants.map(v => {
            const label = v.fuel_type ? `${v.name} (${v.fuel_type})` : v.name;
            return `<option value="${escapeHtml(v.name)}">${escapeHtml(label)}</option>`;
        }).join('');
    variantSelect.disabled = variants.length === 0;

    if (preselectVariant) {
        const match = variants.find(v => v.name.toUpperCase() === preselectVariant.toUpperCase());
        if (match) variantSelect.value = match.name;
    }

    updateCarPreview();
};

const showStep = (step) => {
    const detailsStep = document.getElementById('gp-step-details');
    const otpStep = document.getElementById('gp-step-otp');
    const detailsError = document.getElementById('gp-details-error');
    const otpError = document.getElementById('gp-otp-error');

    if (detailsError) detailsError.classList.add('hidden');
    if (otpError) otpError.classList.add('hidden');

    if (step === 'otp') {
        detailsStep?.classList.add('hidden');
        otpStep?.classList.remove('hidden');
        const otpInputs = Array.from(document.querySelectorAll('#gp-step-otp .otp-input'));
        otpInputs.forEach(input => { input.value = ''; });
        otpInputs[0]?.focus();
    } else {
        otpStep?.classList.add('hidden');
        detailsStep?.classList.remove('hidden');
    }
};

const clearResendTimer = () => {
    if (resendCooldownInterval) {
        clearInterval(resendCooldownInterval);
        resendCooldownInterval = null;
    }
    const resendBtn = document.getElementById('gp-resend-otp-btn');
    if (resendBtn) {
        resendBtn.disabled = false;
        resendBtn.textContent = 'Resend OTP';
    }
};

const handleDetailsSubmit = async (e) => {
    e.preventDefault();
    const sendBtn = document.getElementById('gp-send-otp-btn');
    const errorEl = document.getElementById('gp-details-error');
    const showErr = (msg) => {
        if (errorEl) {
            errorEl.textContent = msg;
            errorEl.classList.remove('hidden');
        }
    };

    const name = (document.getElementById('gp-name')?.value || '').trim();
    const address = (document.getElementById('gp-address')?.value || '').trim();
    const brand = (document.getElementById('gp-car-brand')?.value || '').trim();
    const model = (document.getElementById('gp-car-model')?.value || '').trim();
    const variant = (document.getElementById('gp-car-variant')?.value || '').trim();
    const mobile = (document.getElementById('gp-mobile')?.value || '').trim();

    if (!name) { showErr('Please enter your full name.'); document.getElementById('gp-name')?.focus(); return; }
    if (!address) { showErr('Please enter your address or area.'); document.getElementById('gp-address')?.focus(); return; }
    if (!brand) { showErr('Please select your car brand.'); document.getElementById('gp-car-brand')?.focus(); return; }
    if (!model) { showErr('Please select your car model.'); document.getElementById('gp-car-model')?.focus(); return; }
    if (!variant) { showErr('Please select your car variant.'); document.getElementById('gp-car-variant')?.focus(); return; }
    if (!/^\d{10}$/.test(mobile)) { showErr('Please enter a valid 10-digit mobile number.'); document.getElementById('gp-mobile')?.focus(); return; }

    if (errorEl) errorEl.classList.add('hidden');
    setButtonLoadingState(sendBtn, true);

    const selectedVariant = resolveSelectedVariantObject(brand, model, variant);
    const serviceTitle = targetService?.title || targetService?.segment || 'Service Price Enquiry';
    const carDisplay = `${brand} ${model} (${variant})`;
    const priceDisplay = getSelectedServicePriceDisplay(targetService, selectedVariant);
    const fingerprint = `${mobile}|${name}|${address}|${carDisplay}|${serviceTitle}|${priceDisplay}`;

    const prevStep1 = pendingLead;
    let step1Promise = prevStep1?.step1Promise || null;
    if (!prevStep1 || prevStep1.fingerprint !== fingerprint) {
        analytics.trackLead({
            service: serviceTitle,
            car: carDisplay,
            price: priceDisplay,
            source: 'Website',
            status: 'Unverified',
            method: 'get_prices',
        });
        const reuseEnquiryId = prevStep1?.mobile === mobile ? (prevStep1.enquiryId || null) : null;
        step1Promise = api.saveEnquiry({
            enquiryId: reuseEnquiryId,
            name,
            mobile,
            car: carDisplay,
            address,
            service: serviceTitle,
            price: priceDisplay,
            status: 'Unverified',
            source: 'Website',
        }, { silent: true, returnDetails: true, suppressErrorToast: true })
            .then((res) => {
                if (pendingLead && pendingLead.fingerprint === fingerprint && res?.data?.enquiry?.id) {
                    pendingLead.enquiryId = res.data.enquiry.id;
                    pendingLead.crmSynced = Boolean(res.data.crmSynced);
                }
                return res;
            })
            .catch(() => ({ success: false, data: null }));
    }

    pendingLead = {
        name,
        address,
        brand,
        model,
        variant,
        mobile,
        carDisplay,
        selectedVariant,
        serviceTitle,
        priceDisplay,
        fingerprint,
        step1Promise,
        enquiryId: prevStep1?.mobile === mobile ? (prevStep1.enquiryId || null) : null,
        crmSynced: prevStep1?.fingerprint === fingerprint ? Boolean(prevStep1.crmSynced) : false,
    };

    try {
        await initializeOtpService();
        if (typeof window.sendOtp !== 'function') {
            throw new Error('OTP service is currently unavailable. Please try again.');
        }

        await new Promise((resolve, reject) => {
            window.sendOtp(`91${mobile}`, (data) => resolve(data), (err) => reject(err));
        });

        const promptNum = document.getElementById('gp-otp-prompt-number');
        if (promptNum) promptNum.textContent = `+91 ${mobile}`;
        clearResendTimer();
        showStep('otp');
    } catch (error) {
        console.error('Get Prices sendOtp error:', error);
        const msg = (typeof error === 'object' && error?.message) ? error.message : (typeof error === 'string' ? error : 'Failed to send OTP. Please try again.');
        showErr(msg);
    } finally {
        setButtonLoadingState(sendBtn, false);
    }
};

const handleVerifyOtpClick = async () => {
    const verifyBtn = document.getElementById('gp-verify-otp-btn');
    const otpError = document.getElementById('gp-otp-error');
    const otpInputs = Array.from(document.querySelectorAll('#gp-step-otp .otp-input'));
    const otp = otpInputs.map(i => i.value).join('');

    if (otp.length !== 6) {
        if (otpError) {
            otpError.textContent = 'Please enter the complete 6-digit OTP.';
            otpError.classList.remove('hidden');
        }
        return;
    }

    if (!pendingLead) {
        showStep('details');
        return;
    }

    if (otpError) otpError.classList.add('hidden');
    setButtonLoadingState(verifyBtn, true);

    try {
        const verifyResult = await new Promise((resolve, reject) => {
            if (typeof window.verifyOtp !== 'function') {
                return reject(new Error('OTP service is not available. Please try again.'));
            }
            window.verifyOtp(otp, (data) => resolve(data), (err) => reject(err));
        });

        const accessToken =
            typeof verifyResult === 'string'
                ? verifyResult
                : (verifyResult?.['access-token'] ||
                    verifyResult?.accessToken ||
                    verifyResult?.data?.['access-token'] ||
                    verifyResult?.data?.accessToken ||
                    verifyResult?.message ||
                    '');
        if (!accessToken) {
            throw new Error('OTP verification did not return a valid token.');
        }

        const verifiedMobile = await api.verifyOtpWithServer(accessToken, pendingLead.mobile);
        if (!verifiedMobile) {
            throw new Error('Could not verify your OTP with the server. Please try again.');
        }

        const nameParts = pendingLead.name.split(/\s+/).filter(Boolean);
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ');

        let userData = await api.fetchUserData();
        if (!userData || !userData.profile) {
            userData = {
                profile: {
                    mobile: verifiedMobile,
                    firstName,
                    lastName,
                    garageCars: [],
                    addresses: pendingLead.address ? [{
                        id: `addr_${Date.now()}`,
                        name: 'Home',
                        street: pendingLead.address,
                        city: '',
                        pincode: state.guestPincode || '',
                    }] : [],
                },
                orders: [],
            };
        } else {
            const existing = userData.profile;
            const existingAddresses = Array.isArray(existing.addresses) ? [...existing.addresses] : [];
            const hasMatchingAddress = existingAddresses.some(a =>
                (a.street || '').trim().toLowerCase() === pendingLead.address.toLowerCase()
            );
            if (pendingLead.address && !hasMatchingAddress) {
                existingAddresses.unshift({
                    id: `addr_${Date.now()}`,
                    name: 'Home',
                    street: pendingLead.address,
                    city: '',
                    pincode: state.guestPincode || '',
                });
            }
            userData = {
                profile: {
                    ...existing,
                    mobile: existing.mobile || verifiedMobile,
                    firstName: existing.firstName || firstName,
                    lastName: existing.lastName || lastName,
                    garageCars: Array.isArray(existing.garageCars) ? existing.garageCars : [],
                    addresses: existingAddresses,
                },
                orders: userData.orders || [],
            };
        }

        const carCandidate = {
            carBrandModel: `${pendingLead.brand} ${pendingLead.model}`.trim(),
            selectedVariant: pendingLead.selectedVariant,
        };

        state.setLoggedIn(true, userData);

        // Persist baseline customer record to DB users table & upgrade Admin Lead to Verified
        await api.saveCurrentUserProfile();
        let step1Result = null;
        if (pendingLead.step1Promise) {
            step1Result = await pendingLead.step1Promise.catch(() => null);
        }
        const sameMobileAsStep1 = pendingLead.mobile === verifiedMobile;
        const step1EnquiryId = sameMobileAsStep1
            ? (step1Result?.data?.enquiry?.id || pendingLead.enquiryId || null)
            : null;
        const step1CrmSynced = sameMobileAsStep1 && Boolean(step1Result?.data?.crmSynced || pendingLead.crmSynced);

        const carDisplay = pendingLead.carDisplay || `${pendingLead.brand} ${pendingLead.model} (${pendingLead.variant})`;
        const priceSuffix = pendingLead.priceDisplay ? ` (${pendingLead.serviceTitle}: ${pendingLead.priceDisplay})` : '';

        await api.saveEnquiry({
            enquiryId: step1EnquiryId,
            skipCrmForward: step1CrmSynced,
            name: pendingLead.name,
            mobile: verifiedMobile,
            car: carDisplay,
            address: pendingLead.address,
            service: pendingLead.serviceTitle,
            price: pendingLead.priceDisplay || '',
            status: 'Verified',
            source: 'Website',
        }, { silent: true });

        analytics.trackLeadVerified({
            service: pendingLead.serviceTitle,
            car: carDisplay,
            price: pendingLead.priceDisplay || '',
            method: 'otp',
        });

        updateProfileUI();
        const unlockedModel = pendingLead.model;
        closeGetPricesModal();

        const alreadySaved = isVariantInUserGarage(carCandidate.selectedVariant);
        if (alreadySaved) {
            await addCarToGarageAndSave(carCandidate, { makeCurrent: true });
            showNotification(`Prices unlocked for your ${unlockedModel}!${priceSuffix}`, 'success', 4500);
        } else {
            const shouldSaveToGarage = await promptAddCarToGarage({
                carData: carCandidate,
                source: 'price-check',
            });
            if (shouldSaveToGarage) {
                await addCarToGarageAndSave(carCandidate, { makeCurrent: true });
                showNotification(`${carCandidate.carBrandModel} added to your garage!${priceSuffix}`, 'success', 4500);
            } else {
                state.setSessionPriceCar(carCandidate);
                showNotification(`Showing prices for ${unlockedModel}${priceSuffix} (not added to garage).`, 'info', 4500);
            }
        }

        updateCarSelectorDisplay();

        // Re-render current route in-place so all hidden prices and Book Now buttons unlock immediately
        await handleNavigation();
    } catch (error) {
        console.error('Get Prices verifyOtp error:', error);
        const msg = (typeof error === 'object' && error?.message) ? error.message : (typeof error === 'string' ? error : 'Invalid OTP. Please try again.');
        if (otpError) {
            otpError.textContent = msg;
            otpError.classList.remove('hidden');
        }
    } finally {
        setButtonLoadingState(verifyBtn, false);
    }
};

const handleResendOtpClick = async () => {
    const resendBtn = document.getElementById('gp-resend-otp-btn');
    const otpError = document.getElementById('gp-otp-error');
    if (!resendBtn || resendBtn.disabled) return;

    resendBtn.disabled = true;
    resendBtn.textContent = 'Sending...';
    if (otpError) otpError.classList.add('hidden');

    try {
        await new Promise((resolve, reject) => {
            if (typeof window.retryOtp !== 'function') {
                return reject(new Error('OTP service is not available.'));
            }
            window.retryOtp(null, (data) => resolve(data), (err) => reject(err));
        });
        showNotification('A new OTP has been sent.', 'success');
        let cooldown = 30;
        resendBtn.textContent = `Resend in ${cooldown}s`;
        clearResendTimer();
        resendBtn.disabled = true;
        resendCooldownInterval = setInterval(() => {
            cooldown--;
            if (cooldown > 0) {
                resendBtn.textContent = `Resend in ${cooldown}s`;
            } else {
                clearResendTimer();
            }
        }, 1000);
    } catch (error) {
        const msg = (typeof error === 'object' && error?.message) ? error.message : (typeof error === 'string' ? error : 'Failed to resend OTP.');
        if (otpError) {
            otpError.textContent = msg;
            otpError.classList.remove('hidden');
        }
        resendBtn.disabled = false;
        resendBtn.textContent = 'Resend OTP';
    }
};

const bindModalListeners = () => {
    if (listenersBound) return;
    listenersBound = true;

    const modal = document.getElementById('get-prices-modal');
    if (!modal) return;

    const brandSelect = document.getElementById('gp-car-brand');
    const modelSelect = document.getElementById('gp-car-model');
    const variantSelect = document.getElementById('gp-car-variant');
    const mobileInput = document.getElementById('gp-mobile');
    const detailsForm = document.getElementById('gp-details-form');

    brandSelect?.addEventListener('change', () => populateModels(brandSelect.value));
    modelSelect?.addEventListener('change', () => populateVariants(brandSelect?.value || '', modelSelect.value));
    variantSelect?.addEventListener('change', updateCarPreview);

    mobileInput?.addEventListener('input', () => {
        mobileInput.value = mobileInput.value.replace(/\D/g, '').slice(0, 10);
    });

    detailsForm?.addEventListener('submit', handleDetailsSubmit);

    document.getElementById('gp-edit-details-btn')?.addEventListener('click', () => {
        clearResendTimer();
        showStep('details');
    });
    document.getElementById('gp-verify-otp-btn')?.addEventListener('click', handleVerifyOtpClick);
    document.getElementById('gp-resend-otp-btn')?.addEventListener('click', handleResendOtpClick);
    document.getElementById('get-prices-modal-close-btn')?.addEventListener('click', closeGetPricesModal);

    // Backdrop click closes modal
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeGetPricesModal();
    });

    const otpInputs = Array.from(document.querySelectorAll('#gp-step-otp .otp-input'));
    otpInputs.forEach((input, index) => {
        input.addEventListener('input', () => {
            input.value = input.value.replace(/\D/g, '').slice(0, 1);
            if (input.value && index < otpInputs.length - 1) {
                otpInputs[index + 1].focus();
            }
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' && !input.value && index > 0) {
                otpInputs[index - 1].focus();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                handleVerifyOtpClick();
            }
        });
    });
};

export const closeGetPricesModal = () => {
    clearResendTimer();
    document.getElementById('get-prices-modal')?.classList.add('hidden');
};

export const openGetPricesModal = async (service = null) => {
    const modal = document.getElementById('get-prices-modal');
    if (!modal) return;

    bindModalListeners();
    targetService = service;
    pendingLead = null;

    const contextEl = document.getElementById('gp-service-context');
    if (contextEl) {
        contextEl.textContent = service?.title
            ? `Service: ${service.title} · Instant price unlock after verification`
            : 'Verify your mobile number to view car-specific prices';
    }

    const nameInput = document.getElementById('gp-name');
    const mobileInput = document.getElementById('gp-mobile');
    const addressInput = document.getElementById('gp-address');
    if (state.isLoggedIn && state.userDetails) {
        const fullName = `${state.userDetails.firstName || ''} ${state.userDetails.lastName || ''}`.trim();
        if (nameInput && !nameInput.value.trim() && fullName) nameInput.value = fullName;
        const digits = String(state.userDetails.mobile || '').replace(/\D/g, '').slice(-10);
        if (mobileInput && !mobileInput.value.trim() && digits.length === 10) mobileInput.value = digits;
        const primaryAddr = state.userDetails.addresses?.[0]?.street || '';
        if (addressInput && !addressInput.value.trim() && primaryAddr) addressInput.value = primaryAddr;
    }
    if (addressInput && !addressInput.value.trim() && state.guestPincode) {
        addressInput.value = `Pincode ${state.guestPincode}`;
    }

    showStep('details');
    modal.classList.remove('hidden');
    modal.focus();

    // Pre-warm MSG91 script while user fills the form
    initializeOtpService().catch(() => {});

    const guestVariant = state.guestSelectedCar?.selectedVariant;
    if (!state.carDatabase) {
        const brandSelect = document.getElementById('gp-car-brand');
        if (brandSelect) {
            brandSelect.innerHTML = '<option value="">Loading car brands...</option>';
            brandSelect.disabled = true;
        }
        try {
            await api.fetchCarDatabase();
        } catch (err) {
            console.error('Failed to load car database for Get Prices modal:', err);
            if (brandSelect) {
                brandSelect.innerHTML = '<option value="">Could not load brands</option>';
            }
            return;
        }
    }

    populateBrands(guestVariant?.brand || '');
    setTimeout(() => document.getElementById('gp-name')?.focus(), 100);
};
