// Server-side CRM lead forwarding helper (Edge/Cloudflare Worker + Node.js compatible).
// Hardcoded allowlisted destination prevents SSRF from untrusted request input.

export const CRM_LEADS_CAPTURE_URL = 'https://admin.abigengine.in/api/crm/leads/capture';
const CRM_WEBHOOK_TIMEOUT_MS = 6500;

export const formatCrmPhone = (mobile) => {
    const raw = String(mobile || '').trim();
    const digits = raw.replace(/\D/g, '').slice(-10);
    if (digits.length === 10) {
        return `+91${digits}`;
    }
    return raw;
};

export const formatLeadPrice = (price) => {
    if (price === null || price === undefined) return '';
    if (typeof price === 'number') {
        return Number.isFinite(price) && price > 0 ? `₹${Math.round(price)}` : '';
    }
    const raw = String(price).trim();
    if (!raw) return '';
    const numeric = parseFloat(raw.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(numeric) || numeric <= 0) return '';
    return `₹${Math.round(numeric)}`;
};

export const mapLeadToCrmPayload = ({
    name = '',
    mobile = '',
    car = '',
    address = '',
    service = '',
    price = '',
    source = 'Website',
} = {}) => {
    const cleanName = String(name || '').trim().slice(0, 200) || 'Website Visitor';
    const customerPhone = formatCrmPhone(mobile);
    const cleanService = String(service || '').trim().slice(0, 200) || 'Service Enquiry';
    const cleanCar = String(car || '').trim().slice(0, 200);
    const cleanPrice = formatLeadPrice(price);

    let requestedService = cleanService;
    if (cleanCar && !requestedService.toLowerCase().includes(cleanCar.toLowerCase())) {
        requestedService = `${requestedService} (${cleanCar})`;
    }
    if (cleanPrice && !requestedService.includes(cleanPrice)) {
        requestedService = `${requestedService} - ${cleanPrice}`;
    }
    requestedService = requestedService.slice(0, 300);

    const cleanSource = String(source || '').trim().slice(0, 100) || 'Website';
    const streetAddress = String(address || '').trim().slice(0, 400);

    return {
        customerName: cleanName,
        customerPhone,
        requestedService,
        source: cleanSource,
        streetAddress,
    };
};

export const cleanOptionalWebhookSecret = (val) => {
    const cleaned = String(val || '')
        .trim()
        .replace(/^["']|["']$/g, '')
        .trim();
    const lower = cleaned.toLowerCase();
    if (
        !cleaned ||
        lower === 'placeholder' ||
        lower.includes('placeholder') ||
        lower.includes('changeme') ||
        lower === 'null' ||
        lower === 'undefined'
    ) {
        return '';
    }
    return cleaned;
};

export async function forwardLeadToCrm(lead, { apiKey = '', timeoutMs = CRM_WEBHOOK_TIMEOUT_MS } = {}) {
    const payload = mapLeadToCrmPayload(lead);
    if (!payload.customerName || !payload.customerPhone) {
        return { sent: false, status: 0, error: 'Missing required customerName or customerPhone.' };
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
        const headers = { 'Content-Type': 'application/json' };
        const token = cleanOptionalWebhookSecret(apiKey);
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        const response = await fetch(CRM_LEADS_CAPTURE_URL, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
            ...(controller ? { signal: controller.signal } : {}),
        });

        const text = await response.text().catch(() => '');
        if (!response.ok) {
            console.warn(`[CRM Webhook] Upstream responded ${response.status}: ${text.slice(0, 240)}`);
            return { sent: false, status: response.status, error: `CRM responded with ${response.status}` };
        }

        return { sent: true, status: response.status };
    } catch (err) {
        const msg = err?.name === 'AbortError' ? 'CRM webhook timed out' : (err?.message || 'Network error');
        console.warn(`[CRM Webhook] Lead forwarding error: ${msg}`);
        return { sent: false, status: 0, error: msg };
    } finally {
        if (timer) clearTimeout(timer);
    }
}
