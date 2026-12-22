// lib/ppfMediaConfig.js
// Centralized Cloudflare CDN / R2 media slot configuration for the PPF, Ceramic & Graphene page.
// Safe in Node SSR, Vite dev middleware, Cloudflare Workers, and the browser.
//
// HOW TO PLUG IN YOUR CLOUDFLARE R2 PUBLIC IMAGES:
// Paste your public https://pub-...r2.dev/... URL into the `url` field of any slot below.
// While `url` is empty (or if an image fails to load), the page renders an architectural
// SVG/CSS technical schematic fallback so zero broken-image frames ever appear.

export const PPF_MEDIA_SLOTS = {
    heroStudio: {
        url: '/images/ppf-studio/hero-studio.jpg',
        alt: 'Dark metallic sedan inside an enclosed PPF and ceramic coating studio bay under warm amber inspection lights',
        aspectRatio: '16 / 10',
        slotTag: 'heroStudio',
        slotTitle: 'Obsidian Protection Studio Hero',
        slotHint: 'Enclosed dark-bay studio installation bay · A Big Engine Studio',
        variant: 'hero-bay',
    },
    ppfLayerShowcase: {
        url: '/images/ppf-studio/ppf-layer-apply.jpg',
        alt: 'Technician squeegeeing crystal-clear self-healing TPU paint protection film over a glossy dark bonnet',
        aspectRatio: '4 / 3',
        slotTag: 'ppfLayerShowcase',
        slotTitle: 'Self-Healing TPU Film',
        slotHint: '190–215 µm optical aliphatic polyurethane application',
        variant: 'tpu-layers',
    },
    grapheneShieldShowcase: {
        url: '/images/ppf-studio/graphene-bead-shield.jpg',
        alt: 'Tight spherical water droplets beading on a dark car hood coated with 10H Graphene protection',
        aspectRatio: '4 / 3',
        slotTag: 'grapheneShieldShowcase',
        slotTitle: '10H Graphene Thermal Matrix',
        slotHint: 'High-contact-angle hydrophobic beading & UV thermal shield',
        variant: 'graphene-lattice',
    },
    ceramicGlossShowcase: {
        url: '/images/ppf-studio/ceramic-liquid-gloss.jpg',
        alt: 'Mirror-sharp liquid glass 9H SiO2 ceramic reflection along a sculpted deep metallic SUV side profile',
        aspectRatio: '4 / 3',
        slotTag: 'ceramicGlossShowcase',
        slotTitle: '9H SiO₂ Liquid-Glass Ceramic',
        slotHint: 'Deep metallic clarity after multi-stage paint correction',
        variant: 'ceramic-gloss',
    },
    studioProcessBay: {
        url: '/images/ppf-studio/studio-curing-bay.jpg',
        alt: 'Enclosed detailing studio bay with shortwave infrared curing lamps next to a dark SUV',
        aspectRatio: '16 / 9',
        slotTag: 'studioProcessBay',
        slotTitle: 'Controlled Clean-Bay Curing',
        slotHint: 'Short-wave infrared curing & final LED paint audit',
        variant: 'curing-bay',
    },
};

const escapeAttr = (val) =>
    String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

const renderSvgVisual = (variant) => {
    switch (variant) {
        case 'hero-bay':
            return `
                <svg class="ppf-slot-svg" viewBox="0 0 640 400" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <defs>
                        <linearGradient id="ppfBayGlow" x1="120" y1="20" x2="520" y2="340" gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stop-color="#F8BF2A" stop-opacity="0.28"/>
                            <stop offset="50%" stop-color="#38BDF8" stop-opacity="0.10"/>
                            <stop offset="100%" stop-color="#0B101D" stop-opacity="0"/>
                        </linearGradient>
                        <linearGradient id="ppfCarBody" x1="110" y1="180" x2="530" y2="275" gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stop-color="#1E293B"/>
                            <stop offset="55%" stop-color="#0F172A"/>
                            <stop offset="100%" stop-color="#1E293B"/>
                        </linearGradient>
                    </defs>
                    <rect width="640" height="400" fill="#0B101D"/>
                    <ellipse cx="320" cy="180" rx="260" ry="130" fill="url(#ppfBayGlow)"/>
                    <g stroke="rgba(248,191,42,0.22)" stroke-width="1">
                        <line x1="80" y1="48" x2="560" y2="48"/>
                        <line x1="120" y1="74" x2="520" y2="74"/>
                        <line x1="160" y1="100" x2="480" y2="100"/>
                    </g>
                    <path d="M96 254 C112 222 162 204 226 196 L282 154 C318 144 388 144 434 162 L494 198 C536 206 562 222 570 248 L572 268 L94 268 Z" fill="url(#ppfCarBody)" stroke="rgba(255,255,255,0.24)" stroke-width="1.5"/>
                    <path d="M236 195 L288 160 C324 152 380 152 422 166 L474 198 Z" fill="#090D16" stroke="rgba(248,191,42,0.45)" stroke-width="1.2"/>
                    <path d="M126 218 C210 200 420 202 528 220" stroke="#F8BF2A" stroke-width="1.5" stroke-opacity="0.7" stroke-dasharray="6 4"/>
                    <circle cx="178" cy="268" r="36" fill="#060911" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
                    <circle cx="178" cy="268" r="18" fill="none" stroke="rgba(248,191,42,0.55)" stroke-width="1.5"/>
                    <circle cx="486" cy="268" r="36" fill="#060911" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
                    <circle cx="486" cy="268" r="18" fill="none" stroke="rgba(248,191,42,0.55)" stroke-width="1.5"/>
                    <line x1="56" y1="305" x2="584" y2="305" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
                </svg>
            `;
        case 'tpu-layers':
            return `
                <svg class="ppf-slot-svg" viewBox="0 0 400 280" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <rect width="400" height="280" fill="#0F172A"/>
                    <g transform="translate(52, 46)">
                        <path d="M18 142 L148 96 L278 142 L148 188 Z" fill="#1E293B" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
                        <path d="M18 112 L148 66 L278 112 L148 158 Z" fill="rgba(56,189,248,0.16)" stroke="#38BDF8" stroke-width="1.4"/>
                        <path d="M18 82 L148 36 L278 82 L148 128 Z" fill="rgba(248,191,42,0.18)" stroke="#F8BF2A" stroke-width="1.6"/>
                        <text x="148" y="30" text-anchor="middle" fill="#F8BF2A" font-size="11" font-weight="600" font-family="Poppins, sans-serif">Self-Healing Topcoat</text>
                        <text x="148" y="212" text-anchor="middle" fill="#CBD5E1" font-size="11" font-family="Poppins, sans-serif">190–215 µm Aliphatic TPU Core + OEM Clearcoat</text>
                    </g>
                </svg>
            `;
        case 'graphene-lattice':
            return `
                <svg class="ppf-slot-svg" viewBox="0 0 400 280" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <rect width="400" height="280" fill="#0F172A"/>
                    <g stroke="rgba(248,191,42,0.34)" stroke-width="1.4" transform="translate(58, 34)">
                        <polygon points="70,22 104,42 104,82 70,102 36,82 36,42" fill="rgba(248,191,42,0.06)"/>
                        <polygon points="138,22 172,42 172,82 138,102 104,82 104,42" fill="rgba(248,191,42,0.10)"/>
                        <polygon points="206,22 240,42 240,82 206,102 172,82 172,42" fill="rgba(248,191,42,0.06)"/>
                        <polygon points="104,82 138,102 138,142 104,162 70,142 70,102" fill="rgba(56,189,248,0.10)"/>
                        <polygon points="172,82 206,102 206,142 172,162 138,142 138,102" fill="rgba(248,191,42,0.14)"/>
                    </g>
                    <path d="M200 184 C200 184 224 214 224 228 C224 241 213 252 200 252 C187 252 176 241 176 228 C176 214 200 184 200 184 Z" fill="rgba(56,189,248,0.28)" stroke="#38BDF8" stroke-width="1.5"/>
                </svg>
            `;
        case 'ceramic-gloss':
            return `
                <svg class="ppf-slot-svg" viewBox="0 0 400 280" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <rect width="400" height="280" fill="#0F172A"/>
                    <path d="M40 198 Q185 110 360 176 L360 245 L40 245 Z" fill="#1E293B" stroke="rgba(255,255,255,0.2)" stroke-width="1.5"/>
                    <path d="M46 184 Q188 94 354 162" stroke="#F8BF2A" stroke-width="2" stroke-opacity="0.85"/>
                    <path d="M54 170 Q190 80 348 148" stroke="#38BDF8" stroke-width="1.5" stroke-opacity="0.7" stroke-dasharray="5 4"/>
                    <circle cx="152" cy="142" r="10" fill="rgba(248,191,42,0.25)" stroke="#F8BF2A" stroke-width="1.4"/>
                    <circle cx="226" cy="130" r="7" fill="rgba(56,189,248,0.25)" stroke="#38BDF8" stroke-width="1.4"/>
                </svg>
            `;
        case 'curing-bay':
        default:
            return `
                <svg class="ppf-slot-svg" viewBox="0 0 640 320" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <rect width="640" height="320" fill="#0B101D"/>
                    <g stroke="rgba(255,255,255,0.12)" stroke-width="1">
                        <rect x="64" y="34" width="512" height="252" rx="10"/>
                        <line x1="120" y1="68" x2="520" y2="68" stroke="rgba(248,191,42,0.45)" stroke-width="2"/>
                        <line x1="160" y1="88" x2="480" y2="88" stroke="rgba(56,189,248,0.35)" stroke-width="1.5"/>
                    </g>
                    <path d="M150 214 C170 184 220 164 290 156 L354 156 C410 162 454 182 486 212 L494 228 L146 228 Z" fill="#172033" stroke="rgba(248,191,42,0.55)" stroke-width="1.5"/>
                    <line x1="120" y1="248" x2="520" y2="248" stroke="rgba(255,255,255,0.2)" stroke-width="1.2"/>
                </svg>
            `;
    }
};

export const renderMediaSlotHtml = (slotKey, { className = '', eager = false, mediaOverrides = null } = {}) => {
    const baseSlot = PPF_MEDIA_SLOTS[slotKey];
    if (!baseSlot) return '';

    const override = mediaOverrides && typeof mediaOverrides === 'object' ? mediaOverrides[slotKey] : null;
    const slot = override ? { ...baseSlot, ...override } : baseSlot;

    const rawUrl = String(slot.url || '').trim();
    const isSafeUrl = Boolean(
        rawUrl
        && ((rawUrl.startsWith('/') && !rawUrl.startsWith('//')) || /^https?:\/\//i.test(rawUrl))
    );
    const hasUrl = isSafeUrl;
    const safeUrl = isSafeUrl ? escapeAttr(rawUrl) : '';
    const safeAlt = escapeAttr(slot.alt);
    const safeTitle = escapeAttr(slot.slotTitle);
    const safeHint = escapeAttr(slot.slotHint);
    const loadingAttr = eager ? 'eager' : 'lazy';

    return `
        <figure class="ppf-media-slot ${escapeAttr(className)}" data-media-slot="${escapeAttr(slot.slotTag)}" style="aspect-ratio: ${escapeAttr(slot.aspectRatio)};">
            ${hasUrl ? `
                <img
                    src="${safeUrl}"
                    alt="${safeAlt}"
                    loading="${loadingAttr}"
                    referrerpolicy="no-referrer"
                    class="ppf-media-img"
                    onerror="this.style.display='none'; if (this.nextElementSibling) this.nextElementSibling.classList.remove('is-hidden');"
                >
            ` : ''}
            <div class="ppf-media-fallback ${hasUrl ? 'is-hidden' : ''}">
                ${renderSvgVisual(slot.variant)}
                <figcaption class="ppf-media-caption">
                    <span class="ppf-media-kicker">${escapeAttr(slot.slotTag)} · Cloudflare CDN Slot</span>
                    <strong>${safeTitle}</strong>
                    <span>${safeHint}</span>
                </figcaption>
            </div>
        </figure>
    `;
};
