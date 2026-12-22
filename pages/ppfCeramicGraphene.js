import { createSkeletonCardHTML, sortByPriceAscending } from './servicePages.js';
import { createServiceGridCardToString, createServiceGridCard } from '../components/serviceCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { updatePageMetadata, escapeHtml } from '../lib/utils.js';
import * as analytics from '../analytics.js';
import { renderMediaSlotHtml } from '../lib/ppfMediaConfig.js';
import { normalizePpfStudioConfig } from '../lib/ppfStudioConfig.js';
import {
    SITE_URL,
    CATEGORY_FAQS,
    getRouteSeoConfig,
    renderBreadcrumbsHtml,
    renderFaqSectionHtml,
} from '../lib/seo.js';

const PPF_BREADCRUMBS = [
    { name: 'Home', path: '/' },
    { name: 'Services', path: '/services' },
    { name: 'PPF, Ceramic & Graphene', path: '/services/ppf-ceramic-graphene' },
];

const PROTECTION_SEGMENT_ALIASES = new Set([
    'ppf ceramic graphene',
    'ppf / ceramic / graphene',
    'ppf / graphene / ceramic',
    'ppf, ceramic & graphene',
    'paint protection film',
]);

const PROTECTION_KEYWORD_RE = /\b(ppf|paint\s*protection\s*film|tpu|ceramic|graphene|9h|10h|shield|nano\s*coat)\b/i;

export const isProtectionService = (service) => {
    if (!service) return false;
    const seg = String(service.segment || '').trim().toLowerCase();
    if (PROTECTION_SEGMENT_ALIASES.has(seg)) return true;
    if (seg === 'car care' || seg === 'detailing & paint correction' || seg === 'ceramic & polishing') {
        const haystack = `${service.title || ''} ${service.tagline || ''} ${service.description || ''}`;
        return PROTECTION_KEYWORD_RE.test(haystack);
    }
    return false;
};

const classifyProtectionTech = (service) => {
    const text = `${service?.title || ''} ${service?.tagline || ''} ${service?.description || ''}`.toLowerCase();
    if (/\b(ppf|paint protection film|tpu|thermoplastic|stealth)\b/.test(text)) return 'ppf';
    if (/\b(graphene|10h)\b/.test(text)) return 'graphene';
    if (/\b(ceramic|9h|sio2|nano)\b/.test(text)) return 'ceramic';
    return 'other';
};

const normalizeVehicleSizeKey = (rawTag = '') => {
    const val = String(rawTag || '').trim().toLowerCase();
    if (val.includes('suv') || val.includes('mpv') || val.includes('muv') || val.includes('xuv') || val.includes('crossover')) return 'suv';
    if (val.includes('sedan') || val.includes('coupe') || val.includes('luxury')) return 'sedan';
    return 'hatchback';
};

const getActiveCarMeta = () => {
    const selectedVariant = state.getActiveCarInfo?.()?.selectedVariant || null;
    if (!selectedVariant) {
        return { selectedVariant: null, carLabel: '', sizeKey: 'hatchback' };
    }
    const carLabel = `${selectedVariant.brand || ''} ${selectedVariant.model || ''}`.trim();
    const sizeKey = normalizeVehicleSizeKey(selectedVariant.tag || '');
    return { selectedVariant, carLabel, sizeKey };
};

const renderSizeContextHtml = (sizeMeta, uiState = null) => {
    if (uiState?.syncedFromCar && uiState?.syncedCarLabel) {
        return `Calculated for <strong>${escapeHtml(sizeMeta.label)}</strong> · Synced with ${escapeHtml(uiState.syncedCarLabel)}`;
    }
    return `Calculated for <strong>${escapeHtml(sizeMeta.label)}</strong> (${escapeHtml(sizeMeta.examples)})`;
};

const formatInr = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

const resolveTierPrice = (tier, sizeKey, materialKey, catalogServices = []) => {
    const matchedCatalog = (catalogServices || []).find((svc) => {
        if (classifyProtectionTech(svc) !== tier.tech) return false;
        const text = `${svc.title || ''} ${svc.tagline || ''}`.toLowerCase();
        return (tier.catalogKeywords || []).some((kw) => text.includes(kw));
    });

    if (matchedCatalog && matchedCatalog.sizePricing && typeof matchedCatalog.sizePricing === 'object') {
        const keyCandidates = sizeKey === 'suv'
            ? ['suv', 'SUV', 'mpv', 'MPV']
            : sizeKey === 'sedan'
                ? ['sedan', 'Sedan']
                : ['hatchback', 'Hatchback'];
        for (const candidate of keyCandidates) {
            const rawVal = Number(matchedCatalog.sizePricing[candidate]);
            if (Number.isFinite(rawVal) && rawVal > 0) {
                return { price: rawVal, fromLiveCatalog: true };
            }
        }
    }

    const sizeEntry = tier.prices[sizeKey] ?? tier.prices.hatchback;
    if (typeof sizeEntry === 'object') {
        const specKey = materialKey === 'tpu-215' ? 'tpu-215' : 'tpu-190';
        return { price: sizeEntry[specKey] ?? sizeEntry['tpu-190'], fromLiveCatalog: false };
    }
    return { price: sizeEntry, fromLiveCatalog: false };
};

const renderVehicleBlueprintSvg = (activeZones = [], hoveredZone = '', vulnerablePanels = {}) => {
    const activeSet = new Set(activeZones);
    const zoneClass = (zone) => {
        const classes = ['ppf-svg-zone'];
        if (activeSet.has(zone)) classes.push('is-active');
        if (hoveredZone && hoveredZone === zone) classes.push('is-hovered');
        return classes.join(' ');
    };
    const zoneAttrs = (zone) => {
        const info = vulnerablePanels[zone];
        return `class="${zoneClass(zone)}" data-panel-zone="${zone}" tabindex="0" role="button" aria-label="${escapeHtml(info ? `${info.label} — ${info.risk}` : zone)}"`;
    };

    return `
        <svg class="ppf-blueprint-svg" viewBox="0 0 560 290" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Interactive car protection coverage diagram">
            <rect width="560" height="290" rx="14" fill="#0B101D"/>
            <g stroke="rgba(148,163,184,0.12)" stroke-width="1">
                <line x1="28" y1="55" x2="532" y2="55"/>
                <line x1="28" y1="145" x2="532" y2="145" stroke-dasharray="4 4"/>
                <line x1="28" y1="235" x2="532" y2="235"/>
                <line x1="140" y1="24" x2="140" y2="266"/>
                <line x1="280" y1="24" x2="280" y2="266"/>
                <line x1="420" y1="24" x2="420" y2="266"/>
            </g>

            <!-- Outer Body Chassis -->
            <path d="M58 100 C58 76 80 64 114 62 L446 62 C484 64 504 82 506 112 L506 178 C504 208 484 226 446 228 L114 228 C80 226 58 214 58 190 Z" fill="#131C2E" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>

            <!-- Front Bumper -->
            <path ${zoneAttrs('bumper')} d="M58 96 C58 78 72 68 92 65 L92 225 C72 222 58 212 58 194 Z"/>
            <!-- Front Fenders (L & R) -->
            <g ${zoneAttrs('fenders')}>
                <path d="M96 64 L182 64 L182 86 L96 86 Z"/>
                <path d="M96 204 L182 204 L182 226 L96 226 Z"/>
            </g>
            <!-- Bonnet / Hood -->
            <path ${zoneAttrs('hood')} d="M96 88 L192 88 L192 202 L96 202 Z"/>
            <!-- Windshield -->
            <path d="M196 84 L244 74 L244 216 L196 206 Z" fill="#090D16" stroke="rgba(255,255,255,0.2)" stroke-width="1.2"/>
            <!-- ORVM Mirrors (L & R) -->
            <g ${zoneAttrs('mirrors')}>
                <rect x="198" y="50" width="22" height="12" rx="4"/>
                <rect x="198" y="228" width="22" height="12" rx="4"/>
            </g>
            <!-- Doors & Rocker Panels (L & R) -->
            <g ${zoneAttrs('doors')}>
                <path d="M188 64 L394 64 L394 82 L188 82 Z"/>
                <path d="M188 208 L394 208 L394 226 L188 226 Z"/>
            </g>
            <!-- Roof -->
            <rect ${zoneAttrs('roof')} x="250" y="84" width="136" height="122" rx="8"/>
            <!-- Rear Glass & Tailgate / Bumper -->
            <path d="M392 82 L434 90 L434 200 L392 208 Z" fill="#090D16" stroke="rgba(255,255,255,0.2)" stroke-width="1.2"/>
            <path ${zoneAttrs('rear')} d="M440 65 L476 66 C495 72 505 88 506 112 L506 178 C505 202 495 218 476 224 L440 225 Z"/>

            <text class="ppf-svg-label" x="76" y="145" text-anchor="middle" fill="#E2E8F0" font-size="8.5" font-weight="600" font-family="Poppins, sans-serif" transform="rotate(-90 76 145)">BUMPER</text>
            <text class="ppf-svg-label" x="144" y="149" text-anchor="middle" fill="#E2E8F0" font-size="11" font-weight="600" font-family="Poppins, sans-serif">BONNET</text>
            <text class="ppf-svg-label" x="292" y="76" text-anchor="middle" fill="#CBD5E1" font-size="8.5" font-weight="600" font-family="Poppins, sans-serif">DOORS</text>
            <text class="ppf-svg-label" x="292" y="220" text-anchor="middle" fill="#CBD5E1" font-size="8.5" font-weight="600" font-family="Poppins, sans-serif">DOORS</text>
            <text class="ppf-svg-label" x="318" y="149" text-anchor="middle" fill="#E2E8F0" font-size="11" font-weight="600" font-family="Poppins, sans-serif">ROOF</text>
            <text class="ppf-svg-label" x="473" y="149" text-anchor="middle" fill="#E2E8F0" font-size="10.5" font-weight="600" font-family="Poppins, sans-serif">REAR</text>
        </svg>
    `;
};

const renderCoveragePanelButtonsHtml = (panelZones = [], hoveredZone = '', vulnerablePanels = {}) =>
    panelZones
        .map((zoneKey) => {
            const info = vulnerablePanels[zoneKey];
            if (!info) return '';
            const isHovered = hoveredZone === zoneKey;
            return `
                <button type="button" class="ppf-panel-btn ${isHovered ? 'is-hovered' : ''}" data-panel-zone="${zoneKey}" aria-pressed="${isHovered ? 'true' : 'false'}">
                    ${escapeHtml(info.label)}
                </button>
            `;
        })
        .join('');

const renderPanelInspectorHtml = (zoneKey = '', vulnerablePanels = {}) => {
    const info = vulnerablePanels[zoneKey];
    if (!info) {
        return `
            <p class="ppf-inspector-empty">
                Hover or tap any panel (<strong>Bonnet</strong>, <strong>Front Bumper</strong>, <strong>Doors</strong>, <strong>Roof</strong>) on the diagram to inspect stone-chip vulnerability and recommended TPU thickness.
            </p>
        `;
    }
    return `
        <div class="ppf-inspector-active">
            <div class="ppf-inspector-top">
                <strong>${escapeHtml(info.label)}</strong>
                <span class="ppf-inspector-risk">${escapeHtml(info.risk)}</span>
                <span class="ppf-inspector-rec ppf-tabular">${escapeHtml(info.recommended)}</span>
            </div>
            <p>${escapeHtml(info.detail)}</p>
        </div>
    `;
};

const calculateCustomBuilderQuote = (studioConfig, {
    sizeKey = 'hatchback',
    packageKey = '',
    finishKey = '',
    selectedAddons = [],
    carName = '',
} = {}) => {
    const wb = studioConfig.whatsappBuilder;
    const sizeMeta = studioConfig.vehicleSizes[sizeKey] || studioConfig.vehicleSizes.hatchback;
    const packages = wb.packages || [];
    const finishes = wb.finishes || [];
    const addonsList = wb.addons || [];

    const pkg = packages.find((p) => p.key === packageKey)
        || packages.find((p) => p.key === wb.defaultPackageKey)
        || packages[0];
    const finish = finishes.find((f) => f.key === finishKey)
        || finishes.find((f) => f.key === wb.defaultFinishKey)
        || finishes[0];

    let basePrice = 0;
    if (pkg.usesTpuFinish) {
        const sizePrices = pkg.prices?.[sizeKey] || pkg.prices?.hatchback || {};
        basePrice = sizePrices[finish?.specKey] ?? sizePrices['tpu-190'] ?? 0;
        const surchargeBucket = (pkg.isFullPpf || pkg.key === 'full-ppf') ? 'full' : 'front';
        basePrice += finish?.stealthSurcharge?.[surchargeBucket] || 0;
    } else {
        const raw = pkg.prices?.[sizeKey] ?? pkg.prices?.hatchback ?? 0;
        basePrice = typeof raw === 'object' ? (raw['tpu-190'] ?? 0) : raw;
    }

    const addonSet = new Set(selectedAddons);
    const activeAddons = addonsList.filter((a) => addonSet.has(a.id)).map((addon) => ({
        ...addon,
        effectivePrice: (addon.freeOnFullPpf && (pkg.isFullPpf || pkg.key === 'full-ppf')) ? 0 : addon.price,
    }));

    const addonsTotal = activeAddons.reduce((sum, item) => sum + Number(item.effectivePrice || 0), 0);
    const totalQuote = basePrice + addonsTotal;
    const effectiveFinishLabel = pkg.usesTpuFinish ? (finish?.label || 'TPU Finish') : 'IR-Cured High Gloss Clear-Coat';
    const firstExample = String(sizeMeta.examples || '').split(',')[0].trim();
    const vehicleText = carName && carName.trim()
        ? `${carName.trim()} (${sizeMeta.label})`
        : (firstExample ? `${sizeMeta.label} (${firstExample} class)` : sizeMeta.label);

    const addonsSummary = activeAddons.length > 0
        ? activeAddons.map((a) => (a.effectivePrice === 0 ? `${a.label} (Included)` : `${a.label} (+${formatInr(a.effectivePrice)})`)).join(', ')
        : 'None';

    const waMessage = [
        'Hi A Big Engine Studio, please confirm my custom protection quote:',
        `• Vehicle: ${vehicleText}`,
        `• Package: ${pkg.label}`,
        `• Finish / Grade: ${effectiveFinishLabel}`,
        `• Add-Ons: ${addonsSummary}`,
        `• Estimated Studio Total: ${formatInr(totalQuote)} (${pkg.warranty} Warranty · ${pkg.turnaround})`,
        'Please share available bay/inspection slots.',
    ].join('\n');

    return {
        sizeMeta,
        pkg,
        finishLabel: effectiveFinishLabel,
        basePrice,
        addonsTotal,
        totalQuote,
        activeAddons,
        addonsSummary,
        vehicleText,
        whatsappUrl: `https://wa.me/${wb.whatsappNumber}?text=${encodeURIComponent(waMessage)}`,
    };
};

const renderCustomBuilderSummaryHtml = (studioConfig, builderState) => {
    const quote = calculateCustomBuilderQuote(studioConfig, builderState);
    return `
        <div class="ppf-builder-summary-head">
            <span class="ppf-quote-tech">Live Custom Estimate</span>
            <span class="ppf-quote-size-tag">${escapeHtml(quote.pkg.warranty)} · ${escapeHtml(quote.pkg.turnaround)}</span>
        </div>
        <h4>${escapeHtml(quote.pkg.label)}</h4>
        <p class="ppf-builder-spec-line">${escapeHtml(quote.vehicleText)} · ${escapeHtml(quote.finishLabel)}</p>
        <div class="ppf-builder-breakdown">
            <div>
                <span>Base Treatment Package</span>
                <strong class="ppf-tabular">${escapeHtml(formatInr(quote.basePrice))}</strong>
            </div>
            <div>
                <span>Selected Add-On Protection (${quote.activeAddons.length})</span>
                <strong class="ppf-tabular">${quote.addonsTotal > 0 ? `+${escapeHtml(formatInr(quote.addonsTotal))}` : 'Included / ₹0'}</strong>
            </div>
            <div class="ppf-builder-total-row">
                <span>Estimated Total Quote</span>
                <strong class="ppf-builder-total ppf-tabular">${escapeHtml(formatInr(quote.totalQuote))}</strong>
            </div>
        </div>
        <div class="ppf-builder-actions">
            <a href="${escapeHtml(quote.whatsappUrl)}" id="ppf-whatsapp-quote-btn" class="ppf-whatsapp-btn" target="_blank" rel="noopener noreferrer">
                <i class="fab fa-whatsapp" aria-hidden="true"></i> Send Quote on WhatsApp
            </a>
            <button type="button" class="ppf-builder-callback-btn" id="ppf-builder-callback-btn">
                Book Inspection Callback
            </button>
        </div>
    `;
};

const renderQuoteEstimatorCardsHtml = (studioConfig, {
    sizeKey = 'hatchback',
    activeFilter = 'all',
    materialKey = 'tpu-190',
    catalogServices = [],
} = {}) => {
    const sizeMeta = studioConfig.vehicleSizes[sizeKey] || studioConfig.vehicleSizes.hatchback;
    const filteredTiers = activeFilter === 'all'
        ? studioConfig.quoteTiers
        : studioConfig.quoteTiers.filter((tier) => tier.tech === activeFilter);

    const activeSpecLabel = materialKey === 'tpu-215' ? '215 µm Pro / Stealth' : '190 µm Clear TPU';

    return filteredTiers
        .map((tier) => {
            const { price, fromLiveCatalog } = resolveTierPrice(tier, sizeKey, materialKey, catalogServices);
            const techLabel = tier.tech === 'ppf'
                ? `TPU PPF · ${activeSpecLabel}`
                : tier.tech === 'graphene'
                    ? '10H Graphene'
                    : '9H SiO₂ Ceramic';

            return `
                <article class="ppf-quote-card" data-quote-tier="${escapeHtml(tier.id)}">
                    <div class="ppf-quote-card-head">
                        <span class="ppf-quote-tech">${escapeHtml(techLabel)}</span>
                        <span class="ppf-quote-size-tag">${escapeHtml(sizeMeta.label)}</span>
                    </div>
                    <h3>${escapeHtml(tier.title)}</h3>
                    <p class="ppf-quote-coverage">${escapeHtml(tier.coverage)}</p>
                    <div class="ppf-quote-price-row">
                        <div>
                            <span class="ppf-quote-price-label">${fromLiveCatalog ? 'Live Studio Rate' : 'Studio Estimate'}</span>
                            <strong class="ppf-quote-price ppf-tabular">${escapeHtml(formatInr(price))}</strong>
                        </div>
                        <div class="ppf-quote-meta-right">
                            <span>${escapeHtml(tier.warranty)}</span>
                            <span>${escapeHtml(tier.turnaround)}</span>
                        </div>
                    </div>
                    <button type="button" class="ppf-quote-book-btn" data-book-tier-title="${escapeHtml(tier.title)}" data-book-size="${escapeHtml(sizeMeta.label)}">
                        Book ${escapeHtml(sizeMeta.label)} Quote
                    </button>
                </article>
            `;
        })
        .join('');
};

const renderVehicleHeaderBarHtml = () => {
    const selectedCarInfo = state.getActiveCarInfo?.();
    const selectedVariant = selectedCarInfo?.selectedVariant;

    if (!selectedVariant) {
        return `
            <div class="select-car-prompt ppf-vehicle-bar">
                <i class="fas fa-car-side" aria-hidden="true"></i>
                <h3>Unlock vehicle-exact PPF &amp; ceramic pricing</h3>
                <p>Select your hatchback, sedan, or SUV model to calculate exact catalog rates or use the size estimator above.</p>
                <div class="select-car-prompt-actions">
                    <button type="button" class="btn" id="select-car-prompt-btn">Select Your Car</button>
                    <button type="button" class="compare-btn compare-packages-btn" data-category="Car Care">
                        <i class="fas fa-columns" aria-hidden="true"></i> Compare Packages
                    </button>
                </div>
            </div>
        `;
    }

    const carLabel = `${selectedVariant.brand || ''} ${selectedVariant.model || 'your vehicle'}`.trim();
    let modelImageUrl = '';
    if (Array.isArray(state.carDatabase)) {
        const targetBrand = String(selectedVariant.brand || '').toLowerCase();
        const brandData = state.carDatabase.find((b) => String(b?.name || '').toLowerCase() === targetBrand);
        if (brandData && brandData.models) {
            const modelKey = Object.keys(brandData.models).find(
                (k) => k.toLowerCase() === String(selectedVariant.model || '').toLowerCase()
            );
            if (modelKey) modelImageUrl = brandData.models[modelKey]?.image || '';
        }
    }

    return `
        <div class="current-vehicle-bar ppf-vehicle-bar">
            <div class="current-vehicle-info">
                ${modelImageUrl ? `<img src="${escapeHtml(modelImageUrl)}" alt="${escapeHtml(carLabel)}" class="vehicle-image" referrerpolicy="no-referrer">` : '<i class="fas fa-check-circle" aria-hidden="true"></i>'}
                <span>Showing protection packages for: <strong>${escapeHtml(carLabel)}</strong></span>
            </div>
            <div class="vehicle-bar-actions">
                <button type="button" class="text-btn" id="change-vehicle-btn">Change Vehicle</button>
                <button type="button" class="compare-btn compare-packages-btn" data-category="Car Care">
                    <i class="fas fa-columns" aria-hidden="true"></i> Compare Packages
                </button>
            </div>
        </div>
    `;
};

const renderCustomBuilderSectionHtml = (studioConfig, initialSizeKey, uiState = null) => {
    const wb = studioConfig.whatsappBuilder;
    if (wb.enabled === false) return '';

    const pkgKey = uiState?.builderPackageKey || wb.defaultPackageKey || wb.packages[0]?.key || '';
    const finKey = uiState?.builderFinishKey || wb.defaultFinishKey || wb.finishes[0]?.key || '';
    const selectedAddons = Array.isArray(uiState?.builderAddons)
        ? uiState.builderAddons
        : wb.addons.filter((a) => a.defaultSelected).map((a) => a.id);
    const activeAddonSet = new Set(selectedAddons);
    const carName = uiState?.builderCarName || '';

    return `
        <div class="ppf-custom-builder" id="ppf-custom-builder" aria-label="Custom Package Quote and WhatsApp Builder">
            <div class="ppf-builder-header">
                <div>
                    <p class="ppf-kicker ppf-kicker-light">${escapeHtml(wb.kicker)}</p>
                    <h3>${escapeHtml(wb.title)}</h3>
                    <p>${escapeHtml(wb.subtitle)}</p>
                </div>
            </div>

            <div class="ppf-builder-layout">
                <div class="ppf-builder-controls">
                    <div class="ppf-builder-group">
                        <label for="ppf-builder-car-input" class="ppf-builder-label">1. Car Model (Optional — auto-synced with size)</label>
                        <input type="text" id="ppf-builder-car-input" class="ppf-builder-input" placeholder="${escapeHtml(wb.carPlaceholder)}" maxlength="60" value="${escapeHtml(carName)}">
                    </div>

                    <div class="ppf-builder-group">
                        <span class="ppf-builder-label">2. Select Protection Stack</span>
                        <div class="ppf-builder-chip-grid" id="ppf-builder-packages" role="group" aria-label="Protection stack selection">
                            ${wb.packages.map((pkg) => {
                                const isActive = pkg.key === pkgKey;
                                return `
                                    <button type="button" class="ppf-builder-option ${isActive ? 'is-active' : ''}" data-builder-pkg="${escapeHtml(pkg.key)}" aria-pressed="${isActive ? 'true' : 'false'}">
                                        <strong>${escapeHtml(pkg.label)}</strong>
                                        <span>${escapeHtml(pkg.subtitle)}</span>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    <div class="ppf-builder-group" id="ppf-builder-finish-group">
                        <span class="ppf-builder-label">3. TPU Film Gauge / Finish</span>
                        <div class="ppf-tab-row" id="ppf-builder-finishes" role="group" aria-label="Film gauge or finish">
                            ${wb.finishes.map((fin) => {
                                const isActive = fin.key === finKey;
                                return `
                                    <button type="button" class="ppf-light-tab ${isActive ? 'is-active' : ''}" data-builder-finish="${escapeHtml(fin.key)}" aria-pressed="${isActive ? 'true' : 'false'}">
                                        ${escapeHtml(fin.label)}
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    ${wb.addons.length > 0 ? `
                        <div class="ppf-builder-group">
                            <span class="ppf-builder-label">4. Add Protection Upgrades</span>
                            <div class="ppf-builder-addons" id="ppf-builder-addons" role="group" aria-label="Optional add-on protection upgrades">
                                ${wb.addons.map((addon) => {
                                    const isActive = activeAddonSet.has(addon.id);
                                    return `
                                        <button type="button" class="ppf-addon-toggle ${isActive ? 'is-active' : ''}" data-builder-addon="${escapeHtml(addon.id)}" aria-pressed="${isActive ? 'true' : 'false'}">
                                            <span>${escapeHtml(addon.label)}</span>
                                            <strong class="ppf-tabular">${addon.price > 0 ? `+${escapeHtml(formatInr(addon.price))}` : 'FREE'}</strong>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    ` : ''}
                </div>

                <aside class="ppf-builder-summary" id="ppf-builder-summary" aria-live="polite">
                    ${renderCustomBuilderSummaryHtml(studioConfig, {
                        sizeKey: initialSizeKey,
                        packageKey: pkgKey,
                        finishKey: finKey,
                        selectedAddons,
                        carName,
                    })}
                </aside>
            </div>
        </div>
    `;
};

const buildPageStructureHtml = ({
    studioConfig: rawConfig = null,
    packagesHtml = '',
    initialSizeKey = 'hatchback',
    isSsr = false,
    uiState = null,
} = {}) => {
    const studioConfig = normalizePpfStudioConfig(rawConfig);
    const {
        hero,
        mediaSlots,
        comparisonSection,
        showcaseCards,
        coverageSection,
        coveragePlans,
        vulnerablePanels,
        materialSpecs,
        workflowSection,
        workflowSteps,
        packagesSection,
        vehicleSizes,
        ctaBanner,
    } = studioConfig;

    const planEntries = Object.keys(coveragePlans);
    const fallbackPlanKey = planEntries[0] || 'front-impact';
    const activePlanKey = (uiState?.activeCoveragePlan && coveragePlans[uiState.activeCoveragePlan])
        ? uiState.activeCoveragePlan
        : fallbackPlanKey;
    const initialPlan = coveragePlans[activePlanKey] || coveragePlans[fallbackPlanKey];
    const matEntries = Object.keys(materialSpecs);
    const fallbackMatKey = matEntries[0] || 'tpu-190';
    const activeMatKey = (uiState?.activeMaterialSpec && materialSpecs[uiState.activeMaterialSpec])
        ? uiState.activeMaterialSpec
        : fallbackMatKey;
    const initialSpec = materialSpecs[activeMatKey] || materialSpecs[fallbackMatKey];
    const initialFilter = uiState?.activePkgFilter || 'all';
    const initialQuotesHtml = renderQuoteEstimatorCardsHtml(studioConfig, {
        sizeKey: initialSizeKey,
        activeFilter: initialFilter,
        materialKey: activeMatKey,
    });

    const activeSizeMeta = vehicleSizes[initialSizeKey] || vehicleSizes.hatchback;

    return `
        <article class="ppf-studio-page">
            <!-- DARK STUDIO SHOWCASE -->
            <section class="ppf-dark-band" aria-label="PPF, Ceramic and Graphene Studio Overview">
                <div class="ppf-shell">
                    ${renderBreadcrumbsHtml(PPF_BREADCRUMBS)}

                    <header class="ppf-hero-grid">
                        <div class="ppf-hero-copy">
                            <p class="ppf-kicker">${escapeHtml(hero.kicker)}</p>
                            <h1>${escapeHtml(hero.headline)}</h1>
                            <p class="ppf-hero-lead">${escapeHtml(hero.lead)}</p>
                            <div class="ppf-hero-specs" aria-label="Key protection specifications">
                                ${hero.specs.map((sp, idx) => `
                                    ${idx > 0 ? '<span aria-hidden="true">·</span>' : ''}
                                    <span><strong>${escapeHtml(sp.highlight)}</strong> ${escapeHtml(sp.label)}</span>
                                `).join('')}
                            </div>
                            <div class="ppf-hero-actions">
                                <a href="#ppf-live-packages" class="ppf-btn-primary" id="ppf-scroll-packages-btn">
                                    ${escapeHtml(hero.primaryCtaLabel)}
                                </a>
                                <a href="#ppf-custom-builder" class="ppf-btn-ghost" id="ppf-scroll-builder-btn">
                                    <i class="fab fa-whatsapp" aria-hidden="true"></i> ${escapeHtml(hero.secondaryCtaLabel)}
                                </a>
                            </div>
                        </div>

                        <div class="ppf-hero-visual">
                            ${renderMediaSlotHtml('heroStudio', { className: 'ppf-hero-media-frame', eager: true, mediaOverrides: mediaSlots })}
                        </div>
                    </header>

                    <!-- PPF vs Graphene vs Ceramic Matrix -->
                    <section class="ppf-comparison-section" aria-label="Compare PPF, Graphene and Ceramic protection">
                        <div class="ppf-section-heading ppf-heading-dark ppf-heading-split">
                            <div>
                                <p class="ppf-kicker">${escapeHtml(comparisonSection.kicker)}</p>
                                <h2>${escapeHtml(comparisonSection.title)}</h2>
                                <p>${escapeHtml(comparisonSection.subtitle)}</p>
                            </div>
                            <div class="ppf-segmented-bar" role="group" aria-label="Spotlight technology">
                                <button type="button" class="ppf-seg-btn is-active" data-tech-spot="all" aria-pressed="true">All Three</button>
                                <button type="button" class="ppf-seg-btn" data-tech-spot="ppf" aria-pressed="false">TPU PPF</button>
                                <button type="button" class="ppf-seg-btn" data-tech-spot="graphene" aria-pressed="false">10H Graphene</button>
                                <button type="button" class="ppf-seg-btn" data-tech-spot="ceramic" aria-pressed="false">9H Ceramic</button>
                            </div>
                        </div>

                        <div class="ppf-table-wrap">
                            <table class="ppf-compare-table" data-spotlight="all">
                                <thead>
                                    <tr>
                                        <th scope="col">Protection Criterion</th>
                                        <th scope="col" data-col="ppf">TPU Paint Protection Film</th>
                                        <th scope="col" data-col="graphene">10H Graphene Matrix</th>
                                        <th scope="col" data-col="ceramic">9H SiO₂ Ceramic Coat</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${comparisonSection.rows.map((row) => `
                                        <tr>
                                            <th scope="row">${escapeHtml(row.metric)}</th>
                                            <td data-col="ppf">${escapeHtml(row.ppf)}</td>
                                            <td data-col="graphene">${escapeHtml(row.graphene)}</td>
                                            <td data-col="ceramic">${escapeHtml(row.ceramic)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>

                        <div class="ppf-showcase-trio" aria-label="Protection layers visual gallery">
                            <article class="ppf-showcase-card" data-tech-card="ppf">
                                ${renderMediaSlotHtml('ppfLayerShowcase', { mediaOverrides: mediaSlots })}
                                <div class="ppf-showcase-body">
                                    <p class="ppf-meta-line">${escapeHtml(showcaseCards.ppf.meta)}</p>
                                    <h3>${escapeHtml(showcaseCards.ppf.title)}</h3>
                                    <p>${escapeHtml(showcaseCards.ppf.desc)}</p>
                                </div>
                            </article>
                            <article class="ppf-showcase-card" data-tech-card="graphene">
                                ${renderMediaSlotHtml('grapheneShieldShowcase', { mediaOverrides: mediaSlots })}
                                <div class="ppf-showcase-body">
                                    <p class="ppf-meta-line">${escapeHtml(showcaseCards.graphene.meta)}</p>
                                    <h3>${escapeHtml(showcaseCards.graphene.title)}</h3>
                                    <p>${escapeHtml(showcaseCards.graphene.desc)}</p>
                                </div>
                            </article>
                            <article class="ppf-showcase-card" data-tech-card="ceramic">
                                ${renderMediaSlotHtml('ceramicGlossShowcase', { mediaOverrides: mediaSlots })}
                                <div class="ppf-showcase-body">
                                    <p class="ppf-meta-line">${escapeHtml(showcaseCards.ceramic.meta)}</p>
                                    <h3>${escapeHtml(showcaseCards.ceramic.title)}</h3>
                                    <p>${escapeHtml(showcaseCards.ceramic.desc)}</p>
                                </div>
                            </article>
                        </div>
                    </section>
                </div>
            </section>

            <!-- LIGHT STUDIO GUIDE, WORKFLOW & LIVE PACKAGES -->
            <section class="ppf-light-band" aria-label="Coverage Guide, Process and Bookable Packages">
                <div class="ppf-shell">
                    <!-- Coverage Area & TPU Thickness Guide -->
                    <section class="ppf-guide-section" aria-label="Coverage Area and Thickness Guide">
                        <div class="ppf-section-heading">
                            <p class="ppf-kicker ppf-kicker-light">${escapeHtml(coverageSection.kicker)}</p>
                            <h2>${escapeHtml(coverageSection.title)}</h2>
                            <p>${escapeHtml(coverageSection.subtitle)}</p>
                        </div>

                        <div class="ppf-guide-grid">
                            <div class="ppf-blueprint-panel">
                                <div class="ppf-blueprint-header">
                                    <span id="ppf-blueprint-label">${escapeHtml(initialPlan.label)}</span>
                                    <span class="ppf-blueprint-legend">Hover any panel to inspect vulnerability</span>
                                </div>
                                <div id="ppf-blueprint-canvas">
                                    ${renderVehicleBlueprintSvg(initialPlan.activeZones, '', vulnerablePanels)}
                                </div>
                                <div class="ppf-panel-list" id="ppf-coverage-panels" role="group" aria-label="Covered vehicle panels">
                                    ${renderCoveragePanelButtonsHtml(initialPlan.panelZones, '', vulnerablePanels)}
                                </div>
                                <div class="ppf-panel-inspector" id="ppf-panel-inspector" aria-live="polite">
                                    ${renderPanelInspectorHtml('', vulnerablePanels)}
                                </div>
                            </div>

                            <div class="ppf-guide-controls">
                                <div class="ppf-control-block">
                                    <h3>1. Choose Vehicle Coverage Zone</h3>
                                    <div class="ppf-tab-row" role="group" aria-label="Coverage zone options">
                                        ${Object.entries(coveragePlans).map(([key, plan]) => {
                                            const isActive = key === activePlanKey;
                                            return `
                                                <button type="button" class="ppf-light-tab ${isActive ? 'is-active' : ''}" data-coverage-plan="${escapeHtml(key)}" aria-pressed="${isActive ? 'true' : 'false'}">
                                                    ${escapeHtml(plan.label)}
                                                </button>
                                            `;
                                        }).join('')}
                                    </div>
                                    <div class="ppf-spec-detail" id="ppf-coverage-detail">
                                        <p class="ppf-spec-subtitle">${escapeHtml(initialPlan.subtitle)}</p>
                                        <p>${escapeHtml(initialPlan.summary)}</p>
                                        <p class="ppf-spec-rec">Recommended pairing: <strong>${escapeHtml(initialPlan.recommendedMaterial)}</strong></p>
                                    </div>
                                </div>

                                <div class="ppf-control-block">
                                    <h3>2. Compare Film Gauge &amp; Coating Grade</h3>
                                    <div class="ppf-tab-row" role="group" aria-label="Film thickness and coating grade">
                                        ${Object.entries(materialSpecs).map(([key, spec]) => {
                                            const isActive = key === activeMatKey;
                                            return `
                                                <button type="button" class="ppf-light-tab ${isActive ? 'is-active' : ''}" data-material-spec="${escapeHtml(key)}" aria-pressed="${isActive ? 'true' : 'false'}">
                                                    ${escapeHtml(spec.tabLabel)}
                                                </button>
                                            `;
                                        }).join('')}
                                    </div>
                                    <div class="ppf-spec-detail" id="ppf-material-detail">
                                        <div class="ppf-spec-metrics">
                                            <div><span>Thickness / Coat</span><strong class="ppf-tabular">${escapeHtml(initialSpec.gauge)}</strong></div>
                                            <div><span>Surface Rating</span><strong class="ppf-tabular">${escapeHtml(initialSpec.hardness)}</strong></div>
                                            <div><span>Defense Metric</span><strong class="ppf-tabular">${escapeHtml(initialSpec.uvBlock)}</strong></div>
                                            <div><span>Warranty Term</span><strong class="ppf-tabular">${escapeHtml(initialSpec.warranty)}</strong></div>
                                        </div>
                                        <p class="ppf-material-copy">${escapeHtml(initialSpec.highlight)}</p>
                                        <p class="ppf-spec-rec">Finish profile: <strong>${escapeHtml(initialSpec.finish)}</strong></p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    <!-- Studio Workflow & Warranty Timeline -->
                    <section class="ppf-workflow-section" aria-label="Studio Application Process and Warranty">
                        <div class="ppf-section-heading">
                            <p class="ppf-kicker ppf-kicker-light">${escapeHtml(workflowSection.kicker)}</p>
                            <h2>${escapeHtml(workflowSection.title)}</h2>
                            <p>${escapeHtml(workflowSection.subtitle)}</p>
                        </div>

                        <div class="ppf-workflow-layout">
                            <div class="ppf-workflow-visual">
                                ${renderMediaSlotHtml('studioProcessBay', { mediaOverrides: mediaSlots })}
                                <div class="ppf-warranty-card">
                                    <h3>${escapeHtml(workflowSection.warrantyCardTitle)}</h3>
                                    <ul>
                                        ${(workflowSection.warrantyBullets || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
                                    </ul>
                                </div>
                            </div>
                            <ol class="ppf-step-list">
                                ${workflowSteps.map((item) => `
                                    <li class="ppf-step-item">
                                        <span class="ppf-step-num ppf-tabular" aria-hidden="true">${escapeHtml(item.step)}</span>
                                        <div>
                                            <h3>${escapeHtml(item.title)}</h3>
                                            <p>${escapeHtml(item.desc)}</p>
                                        </div>
                                    </li>
                                `).join('')}
                            </ol>
                        </div>
                    </section>

                    <!-- Live Bookable Packages -->
                    <section class="ppf-packages-section" id="ppf-live-packages" aria-label="Live PPF, Ceramic and Graphene Packages">
                        <div class="ppf-section-heading ppf-heading-split">
                            <div>
                                <p class="ppf-kicker ppf-kicker-light">${escapeHtml(packagesSection.kicker)}</p>
                                <h2>${escapeHtml(packagesSection.title)}</h2>
                                <p>${escapeHtml(packagesSection.subtitle)}</p>
                            </div>
                            <div class="ppf-segmented-bar ppf-segmented-light" id="ppf-package-filter-bar" role="group" aria-label="Filter protection packages">
                                <button type="button" class="ppf-seg-light-btn ${initialFilter === 'all' ? 'is-active' : ''}" data-pkg-filter="all" aria-pressed="${initialFilter === 'all' ? 'true' : 'false'}">All Protection</button>
                                <button type="button" class="ppf-seg-light-btn ${initialFilter === 'ppf' ? 'is-active' : ''}" data-pkg-filter="ppf" aria-pressed="${initialFilter === 'ppf' ? 'true' : 'false'}">PPF (TPU)</button>
                                <button type="button" class="ppf-seg-light-btn ${initialFilter === 'graphene' ? 'is-active' : ''}" data-pkg-filter="graphene" aria-pressed="${initialFilter === 'graphene' ? 'true' : 'false'}">10H Graphene</button>
                                <button type="button" class="ppf-seg-light-btn ${initialFilter === 'ceramic' ? 'is-active' : ''}" data-pkg-filter="ceramic" aria-pressed="${initialFilter === 'ceramic' ? 'true' : 'false'}">9H Ceramic</button>
                            </div>
                        </div>

                        <!-- Interactive Vehicle Size Quote Recalculator -->
                        <div class="ppf-size-estimator-box">
                            <div class="ppf-size-estimator-head">
                                <div>
                                    <h3>${escapeHtml(packagesSection.estimatorTitle)}</h3>
                                    <p id="ppf-size-context-copy">
                                        ${renderSizeContextHtml(activeSizeMeta, uiState)}
                                    </p>
                                </div>
                                <div class="ppf-segmented-bar ppf-segmented-light ppf-size-selector-bar" id="ppf-vehicle-size-bar" role="group" aria-label="Select vehicle body size">
                                    ${Object.values(vehicleSizes).map((sizeMeta) => {
                                        const isActive = sizeMeta.key === initialSizeKey;
                                        return `
                                            <button type="button" class="ppf-seg-light-btn ppf-size-btn ${isActive ? 'is-active' : ''}" data-vehicle-size="${escapeHtml(sizeMeta.key)}" aria-pressed="${isActive ? 'true' : 'false'}">
                                                ${escapeHtml(sizeMeta.label)}
                                            </button>
                                        `;
                                    }).join('')}
                                </div>
                            </div>

                            <div class="ppf-quote-estimator-grid" id="ppf-quote-estimator-grid" aria-live="polite">
                                ${initialQuotesHtml}
                            </div>
                        </div>

                        <div id="ppf-vehicle-header-slot">
                            ${isSsr ? '' : renderVehicleHeaderBarHtml()}
                        </div>

                        <div class="ppf-packages-meta">
                            <span id="ppf-packages-count">Loading protection packages...</span>
                            <button type="button" class="ppf-text-link ppf-open-quote-btn" data-quote-context="PPF / Ceramic / Graphene Custom Quote">
                                Need full-body Stealth PPF or panel combo? Request custom quote &rarr;
                            </button>
                        </div>

                        <div class="service-packages-grid" id="ppf-services-grid">
                            ${packagesHtml}
                        </div>

                        <!-- Instant Custom Package & WhatsApp Quote Builder -->
                        ${renderCustomBuilderSectionHtml(studioConfig, initialSizeKey, uiState)}
                    </section>

                    <!-- Quote Conversion Callout -->
                    <section class="ppf-cta-banner" aria-label="Custom Studio Quote">
                        <div>
                            <p class="ppf-kicker ppf-kicker-light">${escapeHtml(ctaBanner.kicker)}</p>
                            <h2>${escapeHtml(ctaBanner.title)}</h2>
                            <p>${escapeHtml(ctaBanner.subtitle)}</p>
                        </div>
                        <div class="ppf-cta-actions">
                            <button type="button" class="ppf-btn-primary ppf-open-quote-btn" data-quote-context="PPF / Ceramic / Graphene Studio Estimate">
                                ${escapeHtml(ctaBanner.primaryBtnLabel)}
                            </button>
                            <a href="/services/car-care" data-nav-link class="ppf-btn-outline">
                                ${escapeHtml(ctaBanner.secondaryBtnLabel)}
                            </a>
                        </div>
                    </section>

                    ${renderFaqSectionHtml(
                        'PPF, Ceramic & Graphene FAQs',
                        CATEGORY_FAQS['ppf-ceramic-graphene'],
                        'Clear answers on TPU film thickness, graphene vs ceramic longevity, pricing by vehicle size, turnaround time, and warranty care.',
                        { id: 'ppf-faq' }
                    )}
                </div>
            </section>
        </article>
    `;
};

// --- START: Server-Side String Rendering ---
export const renderPpfCeramicGraphenePageToString = (data) => {
    const rawServices = Array.isArray(data?.services) ? data.services : [];
    const matching = rawServices.filter(isProtectionService);
    const packagesHtml = matching.length > 0
        ? sortByPriceAscending(matching).map((service) => createServiceGridCardToString(service)).join('')
        : '<div class="ppf-empty-packages"><p>Protection packages are customized per vehicle panel area. Request a studio quote or select your vehicle after loading.</p></div>';

    const studioConfig = normalizePpfStudioConfig(data?.ppfStudioConfig || null);
    return buildPageStructureHtml({ studioConfig, packagesHtml, initialSizeKey: 'hatchback', isSsr: true });
};
// --- END: Server-Side String Rendering ---

const bindPanelHoverInteractions = (pageContainer, stateRef, getStudioConfigFn) => {
    const syncHighlight = (zoneKey) => {
        stateRef.hoveredZone = zoneKey || '';
        pageContainer.querySelectorAll('#ppf-blueprint-canvas [data-panel-zone]').forEach((el) => {
            el.classList.toggle('is-hovered', Boolean(zoneKey && el.dataset.panelZone === zoneKey));
        });
        pageContainer.querySelectorAll('#ppf-coverage-panels .ppf-panel-btn').forEach((btn) => {
            const match = Boolean(zoneKey && btn.dataset.panelZone === zoneKey);
            btn.classList.toggle('is-hovered', match);
            btn.setAttribute('aria-pressed', match ? 'true' : 'false');
        });
        const inspectorEl = pageContainer.querySelector('#ppf-panel-inspector');
        if (inspectorEl) {
            inspectorEl.innerHTML = renderPanelInspectorHtml(zoneKey, getStudioConfigFn().vulnerablePanels);
            inspectorEl.classList.toggle('has-selection', Boolean(zoneKey));
        }
    };

    const bindTargets = (selector) => {
        pageContainer.querySelectorAll(selector).forEach((el) => {
            const zoneKey = el.dataset.panelZone;
            if (!zoneKey) return;

            el.addEventListener('mouseenter', () => {
                syncHighlight(zoneKey);
            });
            el.addEventListener('mouseleave', () => {
                syncHighlight(stateRef.pinnedZone || '');
            });
            el.addEventListener('focus', () => {
                syncHighlight(zoneKey);
            });
            el.addEventListener('blur', () => {
                syncHighlight(stateRef.pinnedZone || '');
            });
            el.addEventListener('click', () => {
                stateRef.pinnedZone = stateRef.pinnedZone === zoneKey ? '' : zoneKey;
                syncHighlight(stateRef.pinnedZone);
            });
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    stateRef.pinnedZone = stateRef.pinnedZone === zoneKey ? '' : zoneKey;
                    syncHighlight(stateRef.pinnedZone);
                }
            });
        });
    };

    bindTargets('#ppf-blueprint-canvas [data-panel-zone]');
    bindTargets('#ppf-coverage-panels .ppf-panel-btn');
};

const refreshQuoteEstimator = (pageContainer, catalogServices, uiState, studioConfig) => {
    const estimatorGrid = pageContainer.querySelector('#ppf-quote-estimator-grid');
    const contextCopyEl = pageContainer.querySelector('#ppf-size-context-copy');
    const sizeMeta = studioConfig.vehicleSizes[uiState.activeVehicleSize] || studioConfig.vehicleSizes.hatchback;

    if (contextCopyEl) {
        contextCopyEl.innerHTML = renderSizeContextHtml(sizeMeta, uiState);
    }

    if (estimatorGrid) {
        estimatorGrid.innerHTML = renderQuoteEstimatorCardsHtml(studioConfig, {
            sizeKey: uiState.activeVehicleSize,
            activeFilter: uiState.activePkgFilter,
            materialKey: uiState.activeMaterialSpec,
            catalogServices,
        });

        estimatorGrid.classList.remove('is-recalculating');
        void estimatorGrid.offsetWidth;
        estimatorGrid.classList.add('is-recalculating');

        estimatorGrid.querySelectorAll('.ppf-quote-book-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const { openEnquiryBot } = await import('../components/enquiryBot.js');
                const tierTitle = btn.dataset.bookTierTitle || 'PPF / Ceramic / Graphene';
                const sizeLabel = btn.dataset.bookSize || sizeMeta.label;
                const savedCar = state.getActiveCarInfo?.()?.selectedVariant;
                const firstExample = String(sizeMeta.examples || '').split(',')[0].trim();
                const defaultCarText = savedCar
                    ? `${savedCar.brand || ''} ${savedCar.model || ''}`.trim()
                    : (firstExample ? `${sizeLabel} (${firstExample} class)` : sizeLabel);
                openEnquiryBot(`${tierTitle} (${sizeLabel})`, { defaultCar: defaultCarText });
            });
        });
    }
};

const refreshCustomBuilder = (pageContainer, uiState, studioConfig) => {
    const wb = studioConfig.whatsappBuilder;
    if (wb.enabled === false) return;

    const summaryEl = pageContainer.querySelector('#ppf-builder-summary');
    const finishGroup = pageContainer.querySelector('#ppf-builder-finish-group');
    const pkg = (wb.packages || []).find((p) => p.key === uiState.builderPackageKey) || wb.packages?.[0];

    if (finishGroup && pkg) {
        finishGroup.style.display = pkg.usesTpuFinish ? '' : 'none';
    }

    if (summaryEl) {
        summaryEl.innerHTML = renderCustomBuilderSummaryHtml(studioConfig, {
            sizeKey: uiState.activeVehicleSize,
            packageKey: uiState.builderPackageKey,
            finishKey: uiState.builderFinishKey,
            selectedAddons: uiState.builderAddons,
            carName: uiState.builderCarName,
        });

        summaryEl.querySelector('#ppf-whatsapp-quote-btn')?.addEventListener('click', () => {
            const quote = calculateCustomBuilderQuote(studioConfig, {
                sizeKey: uiState.activeVehicleSize,
                packageKey: uiState.builderPackageKey,
                finishKey: uiState.builderFinishKey,
                selectedAddons: uiState.builderAddons,
                carName: uiState.builderCarName,
            });
            analytics.trackLead({
                service: `${quote.pkg.label} (${quote.finishLabel})`,
                car: quote.vehicleText,
                source: 'PPF Custom WhatsApp Builder',
                status: 'Initiated',
                method: 'whatsapp_builder',
            });
        });

        summaryEl.querySelector('#ppf-builder-callback-btn')?.addEventListener('click', async () => {
            const { openEnquiryBot } = await import('../components/enquiryBot.js');
            const quote = calculateCustomBuilderQuote(studioConfig, {
                sizeKey: uiState.activeVehicleSize,
                packageKey: uiState.builderPackageKey,
                finishKey: uiState.builderFinishKey,
                selectedAddons: uiState.builderAddons,
                carName: uiState.builderCarName,
            });
            openEnquiryBot('PPF / Ceramic / Graphene', {
                defaultCar: `${quote.vehicleText} — ${quote.pkg.label} (${formatInr(quote.totalQuote)})`,
            });
        });
    }
};

const renderFilteredPackages = (pageContainer, protectionServices, uiStateOrFilter = 'all', studioConfig = normalizePpfStudioConfig(null)) => {
    const activeFilter = typeof uiStateOrFilter === 'string'
        ? uiStateOrFilter
        : (uiStateOrFilter?.activePkgFilter || 'all');
    const activeVehicleSize = typeof uiStateOrFilter === 'object'
        ? (uiStateOrFilter?.activeVehicleSize || '')
        : '';

    const grid = pageContainer.querySelector('#ppf-services-grid');
    const countEl = pageContainer.querySelector('#ppf-packages-count');
    if (!grid) return;

    const filtered = activeFilter === 'all'
        ? protectionServices
        : protectionServices.filter((svc) => classifyProtectionTech(svc) === activeFilter);

    const sorted = sortByPriceAscending(filtered);
    const sizeLabel = studioConfig.vehicleSizes[activeVehicleSize]?.label || '';

    if (countEl) {
        countEl.textContent = sizeLabel
            ? `Showing ${sorted.length} live package${sorted.length === 1 ? '' : 's'} · ${sizeLabel} pricing mode`
            : `Showing ${sorted.length} live package${sorted.length === 1 ? '' : 's'}`;
    }

    grid.innerHTML = '';
    if (sorted.length === 0) {
        const labelMap = {
            ppf: 'TPU Paint Protection Film',
            graphene: '10H Graphene Coating',
            ceramic: '9H Ceramic Coating',
            all: 'PPF, Ceramic & Graphene',
        };
        const label = labelMap[activeFilter] || 'PPF, Ceramic & Graphene';
        grid.innerHTML = `
            <div class="ppf-empty-packages">
                <h3>Custom Quote Available for ${escapeHtml(label)}</h3>
                <p>No fixed catalog card matches this filter yet—use the body-style quote calculator above or request a tailored estimate for your exact model.</p>
                <button type="button" class="ppf-btn-primary ppf-empty-quote-trigger">Request ${escapeHtml(label)} Quote</button>
            </div>
        `;
        grid.querySelector('.ppf-empty-quote-trigger')?.addEventListener('click', async () => {
            const { openEnquiryBot } = await import('../components/enquiryBot.js');
            openEnquiryBot('PPF / Ceramic / Graphene', { defaultCar: sizeLabel || '' });
        });
        return;
    }

    const savedCarInfo = state.getActiveCarInfo?.();
    const isSyncedExactTag = Boolean(
        typeof uiStateOrFilter === 'object'
        && uiStateOrFilter?.syncedFromCar
        && savedCarInfo?.selectedVariant?.tag
    );
    const overrideCarInfo = isSyncedExactTag
        ? savedCarInfo
        : activeVehicleSize
            ? {
                ...(savedCarInfo || {}),
                selectedVariant: {
                    ...(savedCarInfo?.selectedVariant || {}),
                    tag: activeVehicleSize,
                },
            }
            : null;

    const fragment = document.createDocumentFragment();
    sorted.forEach((service) => {
        fragment.appendChild(createServiceGridCard(service, overrideCarInfo ? { overrideCarInfo } : {}));
    });
    grid.appendChild(fragment);
    analytics.trackViewItemList(sorted, 'PPF, Ceramic & Graphene');
};

const bindInteractiveControls = (pageContainer, getCatalogFn, getStudioConfigFn, uiState) => {
    const studioConfig = getStudioConfigFn();

    pageContainer.querySelector('#ppf-scroll-packages-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        const target = pageContainer.querySelector('#ppf-live-packages');
        if (target) {
            const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 88);
            window.scrollTo({ top, behavior: 'smooth' });
        }
    });

    pageContainer.querySelector('#ppf-scroll-builder-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        const target = pageContainer.querySelector('#ppf-custom-builder') || pageContainer.querySelector('#ppf-live-packages');
        if (target) {
            const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 88);
            window.scrollTo({ top, behavior: 'smooth' });
            pageContainer.querySelector('#ppf-builder-car-input')?.focus({ preventScroll: true });
        }
    });

    pageContainer.querySelectorAll('.ppf-open-quote-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const { openEnquiryBot } = await import('../components/enquiryBot.js');
            const activeCfg = getStudioConfigFn();
            const sizeMeta = activeCfg.vehicleSizes[uiState.activeVehicleSize] || activeCfg.vehicleSizes.hatchback;
            openEnquiryBot('PPF / Ceramic / Graphene', {
                defaultCar: state.getActiveCarInfo?.()?.selectedVariant ? '' : `${sizeMeta.label}`,
            });
        });
    });

    const table = pageContainer.querySelector('.ppf-compare-table');
    pageContainer.querySelectorAll('[data-tech-spot]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const selected = btn.dataset.techSpot || 'all';
            pageContainer.querySelectorAll('[data-tech-spot]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            if (table) table.setAttribute('data-spotlight', selected);
            pageContainer.querySelectorAll('[data-tech-card]').forEach((card) => {
                card.classList.toggle('is-dimmed', selected !== 'all' && card.dataset.techCard !== selected);
            });
        });
    });

    bindPanelHoverInteractions(pageContainer, uiState, getStudioConfigFn);

    pageContainer.querySelectorAll('[data-coverage-plan]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const activeCfg = getStudioConfigFn();
            const key = btn.dataset.coveragePlan;
            const plan = activeCfg.coveragePlans[key];
            if (!plan) return;

            uiState.activeCoveragePlan = key;
            uiState.pinnedZone = '';
            uiState.hoveredZone = '';

            pageContainer.querySelectorAll('[data-coverage-plan]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });

            const canvas = pageContainer.querySelector('#ppf-blueprint-canvas');
            const labelEl = pageContainer.querySelector('#ppf-blueprint-label');
            const panelsEl = pageContainer.querySelector('#ppf-coverage-panels');
            const detailEl = pageContainer.querySelector('#ppf-coverage-detail');
            const inspectorEl = pageContainer.querySelector('#ppf-panel-inspector');

            if (canvas) canvas.innerHTML = renderVehicleBlueprintSvg(plan.activeZones, '', activeCfg.vulnerablePanels);
            if (labelEl) labelEl.textContent = plan.label;
            if (panelsEl) panelsEl.innerHTML = renderCoveragePanelButtonsHtml(plan.panelZones, '', activeCfg.vulnerablePanels);
            if (inspectorEl) {
                inspectorEl.innerHTML = renderPanelInspectorHtml('', activeCfg.vulnerablePanels);
                inspectorEl.classList.remove('has-selection');
            }
            if (detailEl) {
                detailEl.innerHTML = `
                    <p class="ppf-spec-subtitle">${escapeHtml(plan.subtitle)}</p>
                    <p>${escapeHtml(plan.summary)}</p>
                    <p class="ppf-spec-rec">Recommended pairing: <strong>${escapeHtml(plan.recommendedMaterial)}</strong></p>
                `;
            }

            bindPanelHoverInteractions(pageContainer, uiState, getStudioConfigFn);
        });
    });

    pageContainer.querySelectorAll('[data-material-spec]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const activeCfg = getStudioConfigFn();
            const key = btn.dataset.materialSpec;
            const spec = activeCfg.materialSpecs[key];
            if (!spec) return;

            uiState.activeMaterialSpec = key;

            pageContainer.querySelectorAll('[data-material-spec]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });

            const detailEl = pageContainer.querySelector('#ppf-material-detail');
            if (detailEl) {
                detailEl.innerHTML = `
                    <div class="ppf-spec-metrics">
                        <div><span>Thickness / Coat</span><strong class="ppf-tabular">${escapeHtml(spec.gauge)}</strong></div>
                        <div><span>Surface Rating</span><strong class="ppf-tabular">${escapeHtml(spec.hardness)}</strong></div>
                        <div><span>Defense Metric</span><strong class="ppf-tabular">${escapeHtml(spec.uvBlock)}</strong></div>
                        <div><span>Warranty Term</span><strong class="ppf-tabular">${escapeHtml(spec.warranty)}</strong></div>
                    </div>
                    <p class="ppf-material-copy">${escapeHtml(spec.highlight)}</p>
                    <p class="ppf-spec-rec">Finish profile: <strong>${escapeHtml(spec.finish)}</strong></p>
                `;
            }

            if (key === 'tpu-190' || key === 'tpu-215') {
                refreshQuoteEstimator(pageContainer, getCatalogFn(), uiState, activeCfg);
            }
        });
    });

    pageContainer.querySelectorAll('[data-pkg-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const activeCfg = getStudioConfigFn();
            const filterKey = btn.dataset.pkgFilter || 'all';
            uiState.activePkgFilter = filterKey;

            pageContainer.querySelectorAll('[data-pkg-filter]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });

            refreshQuoteEstimator(pageContainer, getCatalogFn(), uiState, activeCfg);
            renderFilteredPackages(pageContainer, getCatalogFn(), uiState, activeCfg);
        });
    });

    pageContainer.querySelectorAll('[data-vehicle-size]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const activeCfg = getStudioConfigFn();
            const sizeKey = btn.dataset.vehicleSize || 'hatchback';
            if (!activeCfg.vehicleSizes[sizeKey]) return;

            uiState.activeVehicleSize = sizeKey;
            uiState.syncedFromCar = false;
            pageContainer.querySelectorAll('[data-vehicle-size]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });

            refreshQuoteEstimator(pageContainer, getCatalogFn(), uiState, activeCfg);
            refreshCustomBuilder(pageContainer, uiState, activeCfg);
            renderFilteredPackages(pageContainer, getCatalogFn(), uiState, activeCfg);
        });
    });

    const carInput = pageContainer.querySelector('#ppf-builder-car-input');
    if (carInput) {
        if (uiState.builderCarName) carInput.value = uiState.builderCarName;
        carInput.addEventListener('input', () => {
            uiState.builderCarName = carInput.value;
            uiState.builderCarManuallyEdited = true;
            refreshCustomBuilder(pageContainer, uiState, getStudioConfigFn());
        });
    }

    pageContainer.querySelectorAll('[data-builder-pkg]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const activeCfg = getStudioConfigFn();
            const key = btn.dataset.builderPkg;
            if (!(activeCfg.whatsappBuilder.packages || []).some((p) => p.key === key)) return;
            uiState.builderPackageKey = key;
            pageContainer.querySelectorAll('[data-builder-pkg]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            refreshCustomBuilder(pageContainer, uiState, activeCfg);
        });
    });

    pageContainer.querySelectorAll('[data-builder-finish]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const activeCfg = getStudioConfigFn();
            const key = btn.dataset.builderFinish;
            if (!(activeCfg.whatsappBuilder.finishes || []).some((f) => f.key === key)) return;
            uiState.builderFinishKey = key;
            pageContainer.querySelectorAll('[data-builder-finish]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            refreshCustomBuilder(pageContainer, uiState, activeCfg);
        });
    });

    pageContainer.querySelectorAll('[data-builder-addon]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.builderAddon;
            if (!id) return;
            const current = new Set(uiState.builderAddons);
            if (current.has(id)) current.delete(id);
            else current.add(id);
            uiState.builderAddons = Array.from(current);
            const active = current.has(id);
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            refreshCustomBuilder(pageContainer, uiState, getStudioConfigFn());
        });
    });

    refreshCustomBuilder(pageContainer, uiState, studioConfig);
};

let activeCarChangeHandler = null;
let activeCarDbLoadedHandler = null;

const refreshVehicleHeaderBar = (pageContainer) => {
    const slot = pageContainer.querySelector('#ppf-vehicle-header-slot');
    if (slot) {
        slot.innerHTML = renderVehicleHeaderBarHtml();
    }
};

// --- START: Client-Side Initialization & Interactivity ---
export const initializePpfCeramicGraphenePage = async () => {
    const seo = getRouteSeoConfig('/services/ppf-ceramic-graphene', SITE_URL);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    const pageContainer = document.getElementById('ppf-ceramic-graphene-content');
    if (!pageContainer) return;

    if (activeCarChangeHandler) {
        window.removeEventListener('active-car-changed', activeCarChangeHandler);
        activeCarChangeHandler = null;
    }
    if (activeCarDbLoadedHandler) {
        window.removeEventListener('car-database-loaded', activeCarDbLoadedHandler);
        activeCarDbLoadedHandler = null;
    }

    let studioConfig = normalizePpfStudioConfig(
        state.ppfStudioConfig || window.__INITIAL_STATE__?.ppfStudioConfig || null
    );
    const initialCar = getActiveCarMeta();
    const initialSizeKey = initialCar.sizeKey;

    const defaultAddons = (studioConfig.whatsappBuilder.addons || [])
        .filter((a) => a.defaultSelected)
        .map((a) => a.id);

    const uiState = {
        activeVehicleSize: initialSizeKey,
        syncedFromCar: Boolean(initialCar.selectedVariant),
        syncedCarLabel: initialCar.carLabel,
        activePkgFilter: 'all',
        activeCoveragePlan: 'front-impact',
        activeMaterialSpec: 'tpu-190',
        hoveredZone: '',
        pinnedZone: '',
        builderPackageKey: studioConfig.whatsappBuilder.defaultPackageKey,
        builderFinishKey: studioConfig.whatsappBuilder.defaultFinishKey,
        builderAddons: defaultAddons,
        builderCarName: initialCar.carLabel,
        builderCarManuallyEdited: false,
    };

    const skeletonHtml = Array(3).fill(createSkeletonCardHTML()).join('');
    pageContainer.innerHTML = buildPageStructureHtml({
        studioConfig,
        packagesHtml: skeletonHtml,
        initialSizeKey,
        isSsr: false,
        uiState,
    });

    let catalogCache = state.services.filter(isProtectionService);

    const syncEstimatorWithActiveCar = () => {
        if (!pageContainer.isConnected || pageContainer.classList.contains('hidden')) return;
        const { selectedVariant, carLabel, sizeKey } = getActiveCarMeta();

        refreshVehicleHeaderBar(pageContainer);

        const carInput = pageContainer.querySelector('#ppf-builder-car-input');
        if (selectedVariant) {
            uiState.activeVehicleSize = sizeKey;
            uiState.syncedFromCar = true;
            uiState.syncedCarLabel = carLabel;
            uiState.builderCarName = carLabel;
            uiState.builderCarManuallyEdited = false;

            pageContainer.querySelectorAll('[data-vehicle-size]').forEach((b) => {
                const isActive = b.dataset.vehicleSize === sizeKey;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });

            if (carInput) carInput.value = carLabel;
        } else {
            const wasSynced = uiState.syncedFromCar;
            uiState.syncedFromCar = false;
            uiState.syncedCarLabel = '';
            if (wasSynced && !uiState.builderCarManuallyEdited) {
                uiState.builderCarName = '';
                if (carInput) carInput.value = '';
            }
        }

        refreshQuoteEstimator(pageContainer, catalogCache, uiState, studioConfig);
        refreshCustomBuilder(pageContainer, uiState, studioConfig);
        renderFilteredPackages(pageContainer, catalogCache, uiState, studioConfig);
    };

    activeCarChangeHandler = syncEstimatorWithActiveCar;
    activeCarDbLoadedHandler = () => {
        if (!pageContainer.isConnected || pageContainer.classList.contains('hidden')) return;
        refreshVehicleHeaderBar(pageContainer);
    };
    window.addEventListener('active-car-changed', activeCarChangeHandler);
    window.addEventListener('car-database-loaded', activeCarDbLoadedHandler);

    bindInteractiveControls(pageContainer, () => catalogCache, () => studioConfig, uiState);
    refreshQuoteEstimator(pageContainer, catalogCache, uiState, studioConfig);

    // Load live Admin studio config & live service catalog in parallel
    const needsCatalogFetch = catalogCache.length === 0;
    const prevSnapshot = JSON.stringify(studioConfig);

    const [cfgResult, dedicatedServices, carCareServices] = await Promise.all([
        api.fetchPpfStudioConfig().catch(() => null),
        needsCatalogFetch ? api.fetchServicesByCategory('PPF Ceramic Graphene').catch(() => null) : Promise.resolve(null),
        needsCatalogFetch ? api.fetchServicesByCategory('Car Care').catch(() => null) : Promise.resolve(null),
    ]);

    if (needsCatalogFetch) {
        const combined = [...(dedicatedServices || []), ...(carCareServices || [])];
        if (combined.length > 0) {
            state.setServices(combined);
        }
        catalogCache = state.services.filter(isProtectionService);
    }

    if (cfgResult?.config) {
        const nextConfig = normalizePpfStudioConfig(cfgResult.config);
        if (JSON.stringify(nextConfig) !== prevSnapshot) {
            studioConfig = nextConfig;
            // Ensure selected builder defaults remain valid under updated Admin catalog
            const pkgKeys = new Set((studioConfig.whatsappBuilder.packages || []).map((p) => p.key));
            if (!pkgKeys.has(uiState.builderPackageKey)) {
                uiState.builderPackageKey = studioConfig.whatsappBuilder.defaultPackageKey;
            }
            const finKeys = new Set((studioConfig.whatsappBuilder.finishes || []).map((f) => f.key));
            if (!finKeys.has(uiState.builderFinishKey)) {
                uiState.builderFinishKey = studioConfig.whatsappBuilder.defaultFinishKey;
            }
            uiState.builderAddons = (studioConfig.whatsappBuilder.addons || [])
                .filter((a) => a.defaultSelected || uiState.builderAddons.includes(a.id))
                .map((a) => a.id);

            pageContainer.innerHTML = buildPageStructureHtml({
                studioConfig,
                packagesHtml: '',
                initialSizeKey: uiState.activeVehicleSize,
                isSsr: false,
                uiState,
            });
            bindInteractiveControls(pageContainer, () => catalogCache, () => studioConfig, uiState);
        }
    }

    refreshQuoteEstimator(pageContainer, catalogCache, uiState, studioConfig);
    renderFilteredPackages(pageContainer, catalogCache, uiState, studioConfig);
};
