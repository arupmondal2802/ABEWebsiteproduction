
import * as state from '../../state.js';
import { addToCart } from '../../pages/cart.js';
import { navigate } from '../../router.js';
import { showNotification, calculateServicePrice, toLocalDateString } from '../../lib/utils.js';
import { findNearestHub, getCustomerCoords, isSlotBlocked, isWithinBookingWindow, ensureHubsLoaded } from '../../lib/hubs.js';
import { getBookingCounts } from '../../api.js';
import * as analytics from '../../analytics.js';

let currentDisplayDate = new Date();
let modalAddons = [];
let currentService = null;
let resolvedHub = null;

const renderCalendar = (container) => {
    container.innerHTML = '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const year = currentDisplayDate.getFullYear();
    const month = currentDisplayDate.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);
    const monthName = firstDayOfMonth.toLocaleString('default', { month: 'long' });

    const header = document.createElement('div');
    header.className = 'calendar-header';
    const prevBtn = document.createElement('button');
    prevBtn.className = 'calendar-nav-btn';
    prevBtn.id = 'prev-month-btn';
    prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
    prevBtn.ariaLabel = "Previous Month";
    prevBtn.disabled = (firstDayOfMonth <= today);
    const title = document.createElement('h5');
    title.textContent = `${monthName} ${year}`;
    const nextBtn = document.createElement('button');
    nextBtn.className = 'calendar-nav-btn';
    nextBtn.id = 'next-month-btn';
    nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
    nextBtn.ariaLabel = "Next Month";
    header.appendChild(prevBtn);
    header.appendChild(title);
    header.appendChild(nextBtn);

    const grid = document.createElement('div');
    grid.className = 'calendar-grid';
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(day => {
        const dayNameEl = document.createElement('div');
        dayNameEl.className = 'calendar-day day-name';
        dayNameEl.textContent = day;
        grid.appendChild(dayNameEl);
    });

    for (let i = 0; i < firstDayOfMonth.getDay(); i++) {
        grid.appendChild(document.createElement('div'));
    }

    for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
        const dayEl = document.createElement('div');
        const currentDate = new Date(year, month, i);
        dayEl.textContent = i;
        dayEl.className = 'calendar-day';
        dayEl.dataset.date = toLocalDateString(currentDate);
        dayEl.setAttribute('role', 'button');
        dayEl.tabIndex = 0;
        dayEl.setAttribute('aria-label', currentDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));

        if (currentDate < today) {
            dayEl.classList.add('disabled');
            dayEl.setAttribute('aria-disabled', 'true');
            dayEl.removeAttribute('tabindex');
        }

        if (currentDate.getTime() === today.getTime()) {
            dayEl.classList.add('today');
        }

        if (state.currentBookingSelection.date === dayEl.dataset.date) {
            dayEl.classList.add('selected');
            dayEl.setAttribute('aria-selected', 'true');
        }

        // Handle keyboard navigation for day selection
        dayEl.addEventListener('keydown', (e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !dayEl.classList.contains('disabled')) {
                e.preventDefault();
                dayEl.click();
            }
        });

        grid.appendChild(dayEl);
    }

    container.appendChild(header);
    container.appendChild(grid);
};

const to24Hour = (timeStr) => {
    const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(timeStr || '').trim());
    if (!match) return null;
    let hours = parseInt(match[1], 10);
    const period = match[3].toUpperCase();
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours;
};

const groupSlotsByPeriod = (timeSlots) => {
    const groups = { Morning: [], Afternoon: [], Evening: [] };
    timeSlots.forEach(slot => {
        const hour = to24Hour(slot);
        if (hour === null || hour < 12) groups.Morning.push(slot);
        else if (hour < 16) groups.Afternoon.push(slot);
        else groups.Evening.push(slot);
    });
    return groups;
};

const renderTimeSlots = async (container) => {
    if (!resolvedHub) {
        container.innerHTML = '';
        return;
    }

    const { date } = state.currentBookingSelection;
    container.innerHTML = '<p class="time-slots-loading">Checking available slots...</p>';

    let counts = {};
    try {
        counts = await getBookingCounts(resolvedHub.hubId, date);
    } catch (e) {
        counts = {};
    }

    // The customer may have picked a different date while this request was in flight.
    if (state.currentBookingSelection.date !== date) return;

    const timeSlots = Array.isArray(resolvedHub.timeSlots) ? resolvedHub.timeSlots : [];
    container.innerHTML = '';

    if (timeSlots.length === 0) {
        container.innerHTML = '<p class="time-slots-empty">No time slots are configured for this hub yet.</p>';
        return;
    }

    const capacity = parseInt(resolvedHub.capacityPerSlot, 10) || 0;
    const groups = groupSlotsByPeriod(timeSlots);

    for (const groupName in groups) {
        if (groups[groupName].length === 0) continue;
        const groupEl = document.createElement('div');
        groupEl.className = 'time-slot-group';
        const title = document.createElement('h5');
        title.textContent = groupName;
        groupEl.appendChild(title);

        const grid = document.createElement('div');
        grid.className = 'time-slot-grid';
        groups[groupName].forEach(slot => {
            const btn = document.createElement('button');
            btn.className = 'time-slot-btn';
            btn.textContent = slot;

            const isBlocked = isSlotBlocked(resolvedHub.hubId, date, slot, state.slotBlocks);
            const isFull = !isBlocked && capacity > 0 && (counts[slot] || 0) >= capacity;
            const isPastWindow = !isBlocked && !isFull && !isWithinBookingWindow(resolvedHub, date, slot);

            if (isBlocked || isFull || isPastWindow) {
                btn.classList.add('disabled');
                btn.disabled = true;
                if (isBlocked) {
                    btn.classList.add('blocked');
                    btn.title = 'Not available at this hub right now';
                } else if (isFull) {
                    btn.classList.add('full');
                    btn.title = 'Fully booked';
                } else {
                    btn.classList.add('past-window');
                    btn.title = 'Too close to booking time';
                }
            }

            if (state.currentBookingSelection.time === slot) {
                btn.classList.add('active');
            }
            grid.appendChild(btn);
        });
        groupEl.appendChild(grid);
        container.appendChild(groupEl);
    }
};

const renderNotServiceable = (body) => {
    body.innerHTML = `
        <div class="booking-not-serviceable">
            <i class="fas fa-map-marker-alt"></i>
            <h4>Not Serviceable Yet</h4>
            <p>We don't currently serve your area for this service, but we're expanding soon. Please check back later!</p>
        </div>
    `;
};

const updateBookingSummary = () => {
    const summaryFooter = document.getElementById('booking-summary-footer');
    if (!summaryFooter || !currentService) return;

    const { date, time } = state.currentBookingSelection;
    const { price: basePrice, convenienceFee } = calculateServicePrice(currentService);
    const addonsPrice = modalAddons.reduce((sum, addon) => sum + (parseFloat(addon.price) || 0), 0);
    const totalPrice = basePrice + addonsPrice;

    const addonsHtml = modalAddons.length > 0 ? `<p><strong>Add-ons:</strong> ${modalAddons.map(a => a.name).join(', ')}</p>` : '';
    const hubHtml = resolvedHub ? `<p><strong>Hub:</strong> ${resolvedHub.name}</p>` : '';
    const feeHtml = convenienceFee > 0 ? `<p><strong>Convenience Fee:</strong> ₹${convenienceFee.toLocaleString()}</p>` : '';
    const isValidSelection = !!(date && time && resolvedHub);

    summaryFooter.innerHTML = `
        <div class="booking-summary-details">
            <p><strong>Service:</strong> ${currentService.title}</p>
            ${hubHtml}
            ${feeHtml}
            ${addonsHtml}
            <p><strong>Date & Time:</strong> <span id="summary-datetime">${isValidSelection ? `${new Date(date).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}, ${time}` : 'Please select a slot'}</span></p>
            <p class="booking-summary-total"><strong>Total:</strong> ₹${totalPrice.toLocaleString()}</p>
        </div>
        <button id="confirm-booking-btn" class="auth-btn" ${!isValidSelection ? 'disabled' : ''}>
            ${isValidSelection ? `Confirm Slot` : 'Select a Slot'}
        </button>
    `;
};

const handleModalInteraction = (e) => {
    const target = e.target;
    const calendarContainer = document.getElementById('calendar-container');
    const timeSlotsContainer = document.getElementById('booking-time-slots');

    if (target.closest('#prev-month-btn')) {
        currentDisplayDate.setMonth(currentDisplayDate.getMonth() - 1);
        renderCalendar(calendarContainer);
    } else if (target.closest('#next-month-btn')) {
        currentDisplayDate.setMonth(currentDisplayDate.getMonth() + 1);
        renderCalendar(calendarContainer);
    }

    const day = target.closest('.calendar-day:not(.disabled):not(.day-name)');
    if (day) {
        state.setCurrentBookingSelection({ date: day.dataset.date, time: null });
        renderCalendar(calendarContainer);
        renderTimeSlots(timeSlotsContainer);
        updateBookingSummary();
        // Time slots sit below the calendar and are easy to miss on a short modal viewport
        // (especially on mobile) — bring "Select Time Slot" into view the moment a date is picked.
        timeSlotsContainer?.closest('.form-group')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    const slotBtn = target.closest('.time-slot-btn:not(.disabled)');
    if (slotBtn) {
        state.setCurrentBookingSelection({ ...state.currentBookingSelection, time: slotBtn.textContent });
        if(timeSlotsContainer) {
            timeSlotsContainer.querySelectorAll('.time-slot-btn').forEach(b => b.classList.remove('active'));
        }
        slotBtn.classList.add('active');
        updateBookingSummary();
    }

    if (target.closest('#confirm-booking-btn:not(:disabled)')) {
        const { date, time } = state.currentBookingSelection;
        const added = addToCart(state.currentBookingServiceId, { date, time, hubId: resolvedHub?.hubId }, modalAddons);
        if (added) {
            analytics.trackAddToCart(currentService, 1, modalAddons);
            if (state.currentBookingIsBuyNow) {
                navigate('/my-order');
            }
        }
        document.getElementById('booking-modal')?.classList.add('hidden');
    }
};

export const openBookingModal = async (serviceId, isBuyNow = false, addons = []) => {
    state.setCurrentBookingServiceId(serviceId);
    state.setCurrentBookingIsBuyNow(isBuyNow);
    currentService = state.services.find(s => s.id === serviceId);

    if (!currentService) {
        showNotification("Service not found.", "error");
        return;
    }

    const today = new Date();
    today.setHours(0,0,0,0);
    state.setCurrentBookingSelection({ date: toLocalDateString(today), time: null });
    currentDisplayDate = new Date();
    modalAddons = addons;
    resolvedHub = null;

    const modal = document.getElementById('booking-modal');
    const body = document.getElementById('booking-modal-body');
    if (!modal || !body) return;

    modal.querySelector('.booking-modal-close-btn')?.addEventListener('click', () => modal.classList.add('hidden'));

    body.innerHTML = `<div class="booking-modal-loading"><i class="fas fa-spinner fa-spin"></i> Finding your nearest hub...</div>`;
    modal.classList.remove('hidden');
    modal.focus();

    await ensureHubsLoaded();
    const coords = await getCustomerCoords();
    const nearestResult = coords ? findNearestHub(coords, currentService.segment) : null;

    // The customer may have already closed the modal while we were resolving location/hub.
    if (modal.classList.contains('hidden')) return;

    if (!nearestResult) {
        renderNotServiceable(body);
        return;
    }

    resolvedHub = nearestResult.hub;

    body.innerHTML = `
        <div class="booking-modal-main-content">
            <div class="form-group">
                <h4>Select Date</h4>
                <div id="calendar-container" class="calendar-container"></div>
            </div>
            <div class="form-group">
                <h4>Select Time Slot</h4>
                <div id="booking-time-slots" class="time-slot-container"></div>
            </div>
        </div>
        <div id="booking-summary-footer" class="booking-summary-footer"></div>
    `;

    body.removeEventListener('click', handleModalInteraction); // Clean up previous listeners
    body.addEventListener('click', handleModalInteraction);

    renderCalendar(body.querySelector('#calendar-container'));
    renderTimeSlots(body.querySelector('#booking-time-slots'));
    updateBookingSummary();
};
