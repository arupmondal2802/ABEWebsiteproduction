// lib/garageHistory.js
// Builds Digital Warranty Certificates and chronological Service History logs per vehicle
// from both verified bookings (state.userOrders) and vehicle-saved manual/studio log entries.

export const STUDIO_WHATSAPP = '919403893552';

export const WARRANTY_TEMPLATES = {
    ppf: {
        key: 'ppf',
        label: 'Self-Healing TPU PPF',
        badge: 'TPU Film Warranty',
        defaultMonths: 60,
        coverage: 'Anti-yellowing, zero bubbling, cracking, and edge-lift protection on film-wrapped panels.',
        careTip: 'Rinse bird droppings promptly and wash with pH-neutral shampoo only.',
    },
    graphene: {
        key: 'graphene',
        label: '10H Graphene Shield',
        badge: '10H Graphene',
        defaultMonths: 60,
        coverage: 'Thermal UV fade protection, hard-water mineral defense & hydrophobic bead retention.',
        careTip: 'Book a semi-annual SiO₂ topper & clay decontamination check every 6 months.',
    },
    ceramic: {
        key: 'ceramic',
        label: '9H SiO₂ Ceramic Coat',
        badge: '9H Ceramic',
        defaultMonths: 36,
        coverage: 'Clear-coat chemical bond protection, showroom gloss retention & easy mud wash-off.',
        careTip: 'Avoid automatic brush washes; use two-bucket microfiber wash mitts.',
    },
    battery: {
        key: 'battery',
        label: 'Battery Replacement',
        badge: 'Battery Cover',
        defaultMonths: 36,
        coverage: 'Manufacturer replacement & pro-rata guarantee plus complimentary alternator load test.',
        careTip: 'Get terminal corrosion cleaned every 6 months during monsoon & winter.',
    },
    tyre: {
        key: 'tyre',
        label: 'Tyre Replacement',
        badge: 'Tyre Shield',
        defaultMonths: 24,
        coverage: 'Structural tread manufacturing guarantee & complimentary valve stem check.',
        careTip: 'Check wheel alignment & tyre rotation every 5,000–7,000 km.',
    },
    servicing: {
        key: 'servicing',
        label: 'Periodic Car Servicing',
        badge: 'Service Warranty',
        defaultMonths: 3,
        coverage: '3-month / 3,000 km workmanship guarantee on replaced oil, filters & inspected fasteners.',
        careTip: 'Next scheduled oil & multi-point inspection due in 10,000 km or 12 months.',
    },
    denting: {
        key: 'denting',
        label: 'Denting & Paintwork',
        badge: 'Paint Match',
        defaultMonths: 12,
        coverage: '1-year shade-match & clear-coat gloss integrity guarantee on repaired panels.',
        careTip: 'Wait 14 days before applying wax or ceramic over freshly cured paint.',
    },
};

export const inferWarrantyType = (serviceName = '') => {
    const text = String(serviceName || '').toLowerCase();
    if (!text) return null;
    if (/\b(ppf|paint\s*protection\s*film|tpu|stealth)\b/.test(text)) return 'ppf';
    if (/\b(graphene|10h)\b/.test(text)) return 'graphene';
    if (/\b(ceramic|9h|nano\s*coat|coating)\b/.test(text)) return 'ceramic';
    if (/\b(battery|amaron|exide|sf\s*sonic|livguard)\b/.test(text)) return 'battery';
    if (/\b(tyre|tire|mrf|apollo|ceat|bridgestone|yokohama|michelin|jk\s*tyre)\b/.test(text)) return 'tyre';
    if (/\b(dent|paint|bumper\s*repair|rubbing)\b/.test(text)) return 'denting';
    if (/\b(servic|oil|periodic|tune|filter|brake|ac\s*service)\b/.test(text)) return 'servicing';
    return null;
};

const addMonths = (dateInput, months) => {
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return null;
    const copy = new Date(d.getTime());
    copy.setMonth(copy.getMonth() + Number(months || 0));
    return copy;
};

export const formatShortDate = (dateInput) => {
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return 'N/A';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const buildCheckupWhatsappUrl = (carTitle, cardTitle, certCode) => {
    const msg = [
        'Hi A Big Engine Studio, I want to book a warranty inspection / maintenance checkup:',
        `• Vehicle: ${carTitle || 'My Car'}`,
        `• Warranty / Service: ${cardTitle}`,
        certCode ? `• Certificate ID: ${certCode}` : null,
        'Please share available slot timings.',
    ]
        .filter(Boolean)
        .join('\n');
    return `https://wa.me/${STUDIO_WHATSAPP}?text=${encodeURIComponent(msg)}`;
};

const orderMatchesCar = (order, car, allGarageCars = [], activeCarVariant = null) => {
    if (!car) return false;
    const orderCarStr = String(
        order?.carBrandModel || order?.carModel || order?.car || order?.vehicle || ''
    )
        .trim()
        .toLowerCase();

    const carModel = String(car.model || car.selectedVariant?.model || '').trim().toLowerCase();
    const carFull = String(car.carBrandModel || `${car.brand || ''} ${car.model || ''}`)
        .trim()
        .toLowerCase();

    if (orderCarStr) {
        if (carFull && orderCarStr.includes(carFull)) return true;
        if (carModel && orderCarStr.includes(carModel)) return true;
        return false;
    }

    // Legacy orders often omit car string: attribute cleanly to the single car in garage or active car
    if (allGarageCars.length <= 1) return true;
    const v = car.selectedVariant;
    if (activeCarVariant && v) {
        return (
            String(v.brand || '').toLowerCase() === String(activeCarVariant.brand || '').toLowerCase() &&
            String(v.model || '').toLowerCase() === String(activeCarVariant.model || '').toLowerCase()
        );
    }
    return false;
};

export const getCarGarageRecords = (car, userOrders = [], allGarageCars = [], activeCarVariant = null) => {
    const historyEntries = [];
    const warrantyCards = [];
    const now = new Date();
    const carTitle = String(car?.carBrandModel || `${car?.brand || ''} ${car?.model || ''}`.trim() || 'My Vehicle').trim();

    // 1. Auto-extract from verified userOrders
    const seenOrderKeys = new Set();
    (Array.isArray(userOrders) ? userOrders : []).forEach((order) => {
        const status = String(order?.status || 'Placed').trim();
        if (/cancel/i.test(status)) return;
        if (!orderMatchesCar(order, car, allGarageCars, activeCarVariant)) return;

        const itemName = String(order?.itemName || order?.serviceName || 'Car Service').trim();
        const orderId = String(order?.orderId || '').trim();
        const dedupKey = `${orderId}::${itemName}`;
        if (seenOrderKeys.has(dedupKey)) return;
        seenOrderKeys.add(dedupKey);

        const issuedDate = order?.bookingDate || order?.orderDate || new Date().toISOString();
        const amount = Number(order?.itemPrice || order?.totalAmount || 0);
        const typeKey = inferWarrantyType(itemName);

        historyEntries.push({
            id: `order-${orderId || Date.now()}-${historyEntries.length}`,
            source: 'order',
            orderId,
            date: issuedDate,
            title: itemName,
            status,
            amount,
            odometer: order?.odometer || '',
            notes: order?.shippingAddress ? `Service at ${order.shippingAddress}` : 'Booked via A Big Engine',
            warrantyType: typeKey,
        });

        if (typeKey && WARRANTY_TEMPLATES[typeKey]) {
            const tpl = WARRANTY_TEMPLATES[typeKey];
            const validUntil = addMonths(issuedDate, tpl.defaultMonths);
            const daysRemaining = validUntil ? Math.ceil((validUntil.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null;
            const certCode = `ABE-${typeKey.slice(0, 3).toUpperCase()}-${(orderId || '1000').slice(-6).toUpperCase()}`;

            warrantyCards.push({
                id: `wrn-order-${orderId || historyEntries.length}-${typeKey}`,
                source: 'order',
                certificateCode: certCode,
                typeKey,
                badge: tpl.badge,
                title: itemName || tpl.label,
                issuedDate,
                validUntil: validUntil ? validUntil.toISOString() : '',
                months: tpl.defaultMonths,
                daysRemaining,
                isActive: daysRemaining === null || daysRemaining >= 0,
                expiringSoon: daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 45,
                coverage: tpl.coverage,
                careTip: tpl.careTip,
                whatsappUrl: buildCheckupWhatsappUrl(carTitle, itemName || tpl.label, certCode),
            });
        }
    });

    // 2. Manual / studio-logged entries stored directly on car.serviceHistory
    const manualLogs = Array.isArray(car?.serviceHistory) ? car.serviceHistory : [];
    manualLogs.forEach((log) => {
        if (!log || !log.title) return;
        const issuedDate = log.date || new Date().toISOString();
        const typeKey = log.warrantyType || inferWarrantyType(log.title);
        const months = Number(log.warrantyMonths || (typeKey && WARRANTY_TEMPLATES[typeKey]?.defaultMonths) || 0);

        historyEntries.push({
            id: log.id || `manual-${historyEntries.length}`,
            source: 'manual',
            date: issuedDate,
            title: log.title,
            status: 'Logged',
            amount: Number(log.amount || 0),
            odometer: log.odometer ? String(log.odometer) : '',
            notes: log.notes || 'Recorded in My Garage logbook',
            warrantyType: months > 0 ? (typeKey || 'servicing') : null,
        });

        if (months > 0) {
            const tpl = WARRANTY_TEMPLATES[typeKey] || WARRANTY_TEMPLATES.servicing;
            const validUntil = addMonths(issuedDate, months);
            const daysRemaining = validUntil ? Math.ceil((validUntil.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null;
            const certCode = log.certificateCode || `ABE-LOG-${String(log.id || '001').slice(-5).toUpperCase()}`;

            warrantyCards.push({
                id: `wrn-manual-${log.id || warrantyCards.length}`,
                source: 'manual',
                certificateCode: certCode,
                typeKey: tpl.key,
                badge: tpl.badge,
                title: log.title,
                issuedDate,
                validUntil: validUntil ? validUntil.toISOString() : '',
                months,
                daysRemaining,
                isActive: daysRemaining === null || daysRemaining >= 0,
                expiringSoon: daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 45,
                coverage: tpl.coverage,
                careTip: tpl.careTip,
                whatsappUrl: buildCheckupWhatsappUrl(carTitle, log.title, certCode),
            });
        }
    });

    historyEntries.sort((a, b) => new Date(b.date) - new Date(a.date));
    warrantyCards.sort((a, b) => new Date(b.issuedDate) - new Date(a.issuedDate));

    return {
        historyEntries,
        warrantyCards,
        activeWarrantyCount: warrantyCards.filter((w) => w.isActive).length,
    };
};
