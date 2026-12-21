import * as state from '../state.js';
import *as api from '../api.js';
import { showNotification } from '../lib/utils.js';
import { setButtonLoadingState } from '../dom-helpers.js';
import * as analytics from '../analytics.js';

const modal = document.getElementById('enquiry-modal');
const form = document.getElementById('enquiry-form');

const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form) return;
    const button = form.querySelector('button[type="submit"]');
    
    const formData = new FormData(form);
    const enquiryData = Object.fromEntries(formData.entries());

    // Enhanced client-side validation
    if (!enquiryData.name.trim()) {
        showNotification('Full Name is required.', 'error');
        form.elements['name'].focus();
        return;
    }
    if (!enquiryData.mobile.trim()) {
        showNotification('Mobile Number is required.', 'error');
        form.elements['mobile'].focus();
        return;
    }
    if (!/^\d{10}$/.test(enquiryData.mobile)) {
        showNotification('Please enter a valid 10-digit mobile number.', 'error');
        form.elements['mobile'].focus();
        return;
    }
    if (!enquiryData.car.trim()) {
        showNotification('Car Name is required.', 'error');
        form.elements['car'].focus();
        return;
    }
    if (!enquiryData.service) {
        showNotification('Please select a type of enquiry.', 'error');
        form.elements['service'].focus();
        return;
    }

    // Confirmation dialog before submission
    if (!window.confirm("Are you sure you want to submit this enquiry?")) {
        return; // Stop if user cancels
    }

    setButtonLoadingState(button, true);

    // Call the new API function
    const success = await api.saveEnquiry({ ...enquiryData, source: 'Website' });

    if (success) {
        analytics.trackLead({
            service: enquiryData.service || 'Quick Enquiry',
            car: enquiryData.car || '',
            source: 'Website',
            status: 'Verified',
            method: 'quick_enquiry',
        });
        showNotification('Enquiry submitted successfully! We will get back to you shortly.', 'success');
        
        // Explicitly clear form fields instead of using reset() which might restore pre-filled values.
        if (form) {
            form.elements['name'].value = '';
            form.elements['mobile'].value = '';
            form.elements['car'].value = '';
            form.elements['address'].value = '';
            form.elements['service'].selectedIndex = 0; // Reset select to the placeholder
        }

        modal?.classList.add('hidden');
    }
    // Error notification is shown by postToBackend in api.js

    setButtonLoadingState(button, false);
};

const updateEnquiryWhatsappHref = () => {
    const waLink = document.getElementById('enquiry-whatsapp-btn');
    if (!waLink || !form) return;
    const name = (form.elements['name']?.value || '').trim();
    const car = (form.elements['car']?.value || '').trim();
    const service = (form.elements['service']?.value || '').trim();
    const area = (form.elements['address']?.value || '').trim();

    const parts = [
        'Hi A Big Engine, I want an instant service quote:',
        service ? `• Service: ${service}` : '• Service: General Enquiry',
        car ? `• Car / Details: ${car}` : null,
        area ? `• Location: ${area}` : null,
        name ? `• Name: ${name}` : null,
    ].filter(Boolean);

    const waNumber = String(state.ppfStudioConfig?.whatsappBuilder?.whatsappNumber || '919403893552').replace(/\D/g, '') || '919403893552';
    waLink.href = `https://wa.me/${waNumber}?text=${encodeURIComponent(parts.join('\n'))}`;
};

export const openEnquiryBot = (defaultService = '', options = {}) => {
    if (!modal || !form) {
        console.error("Enquiry modal or form not found in the DOM.");
        return;
    }
    const { defaultCar = '' } = options || {};
    
    // Pre-fill form if user is logged in
    if (state.isLoggedIn && state.userDetails) {
        const user = state.userDetails;
        form.elements['name'].value = `${user.firstName || ''} ${user.lastName || ''}`.trim();
        form.elements['mobile'].value = user.mobile ? user.mobile.replace(/^91/, '') : '';
        
        if (user.selectedVariant) {
            form.elements['car'].value = `${user.selectedVariant.brand || ''} ${user.selectedVariant.model || ''}`.trim();
        } else {
            form.elements['car'].value = defaultCar || '';
        }

        const primaryAddress = user.addresses && user.addresses[0];
        if (primaryAddress) {
             form.elements['address'].value = `${primaryAddress.street || ''}`;
        } else {
             form.elements['address'].value = '';
        }
       
    } else {
        form.reset(); // Clear form for guests
        const guestVariant = state.getActiveCarInfo?.()?.selectedVariant;
        if (guestVariant) {
            form.elements['car'].value = `${guestVariant.brand || ''} ${guestVariant.model || ''}`.trim();
        } else if (defaultCar) {
            form.elements['car'].value = defaultCar;
        }
    }

    if (defaultService && form.elements['service']) {
        form.elements['service'].value = defaultService;
    }

    updateEnquiryWhatsappHref();

    // Attach submit & WhatsApp listeners if not already attached
    if (!form.dataset.listenerAttached) {
        form.addEventListener('submit', handleSubmit);
        form.addEventListener('input', updateEnquiryWhatsappHref);
        form.addEventListener('change', updateEnquiryWhatsappHref);
        document.getElementById('enquiry-whatsapp-btn')?.addEventListener('click', () => {
            updateEnquiryWhatsappHref();
            analytics.trackLead({
                service: form.elements['service']?.value || 'Quick Enquiry',
                car: form.elements['car']?.value || '',
                source: 'Website Enquiry Modal',
                status: 'Initiated',
                method: 'whatsapp_enquiry_modal',
            });
        });
        form.dataset.listenerAttached = 'true';
    }

    modal.classList.remove('hidden');
    modal.focus();
};