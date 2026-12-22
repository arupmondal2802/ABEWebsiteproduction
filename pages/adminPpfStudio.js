import { setButtonLoadingState } from '../dom-helpers.js';
import { escapeHtml, showNotification } from '../lib/utils.js';
import {
    COVERAGE_PANEL_KEYS,
    DEFAULT_PPF_STUDIO_CONFIG,
    normalizePpfStudioConfig,
    sanitizeSafeUrl,
} from '../lib/ppfStudioConfig.js';
import { PPF_MEDIA_SLOTS } from '../lib/ppfMediaConfig.js';
import * as api from '../api.js';

const PPF_SEGMENT = 'PPF Ceramic Graphene';
const PPF_SEGMENT_ALIASES = new Set([
    'ppf ceramic graphene',
    'ppf / ceramic / graphene',
    'ppf / graphene / ceramic',
    'ppf, ceramic & graphene',
    'paint protection film',
]);
const CAR_SIZE_TAGS = ['micro', 'hatchback', 'sedan', 'crossover', 'suv', 'luxury'];

const PANEL_LABELS = {
    bumper: 'Front Bumper',
    hood: 'Bonnet / Hood',
    fenders: 'Front Fenders (L & R)',
    mirrors: 'ORVM Mirrors',
    doors: 'Doors & Rockers',
    roof: 'Roof & A-Pillars',
    rear: 'Rear Bumper & Tailgate',
};

let ppfStorageMode = 'unknown'; // 'neon' | 'unconfigured' | 'unknown'
let activeStudioSubTab = 'packages'; // 'packages' | 'tiers' | 'coverage' | 'contents'
let draftConfig = normalizePpfStudioConfig(null);
let isCustomSaved = false;
let lastUpdatedAt = null;
let statusMessage = '';
let statusError = '';

// Live bookable Neon `services` packages for PPF / Ceramic / Graphene
let livePackages = [];
let packageFilterTech = 'all'; // 'all' | 'ppf' | 'graphene' | 'ceramic'
let editingPkgId = null; // null = creating new or closed
let showPkgForm = false;
let pkgFormError = '';
let pkgFormSuccess = '';
let pkgDraft = null;

const cloneDraft = (cfg) => normalizePpfStudioConfig(JSON.parse(JSON.stringify(cfg || DEFAULT_PPF_STUDIO_CONFIG)));

const slugifyKey = (val, fallback = 'item') => {
    const cleaned = String(val || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return cleaned || `${fallback}-${Date.now()}`;
};

const isPpfServiceRecord = (svc) => {
    if (!svc) return false;
    const seg = String(svc.segment || '').trim().toLowerCase();
    return PPF_SEGMENT_ALIASES.has(seg);
};

const inferTech = (svc) => {
    const explicit = String(svc?.specifications?.['Protection Type'] || svc?.specifications?.['Technology'] || '').toLowerCase();
    const hay = `${explicit} ${svc?.title || ''} ${svc?.tagline || ''} ${svc?.description || ''}`.toLowerCase();
    if (/\b(ppf|paint protection film|tpu|stealth|thermoplastic)\b/.test(hay)) return 'ppf';
    if (/\b(graphene|10h)\b/.test(hay)) return 'graphene';
    if (/\b(ceramic|9h|sio2|nano)\b/.test(hay)) return 'ceramic';
    return 'ppf';
};

const formatInr = (amount) => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return '—';
    return `₹${Math.round(n).toLocaleString('en-IN')}`;
};

const buildEmptyPkgDraft = () => ({
    id: `ppf-pkg-${Date.now()}`,
    segment: PPF_SEGMENT,
    title: '',
    tech: 'ppf',
    tagline: '',
    description: '',
    estimatedTime: '1–2 Days Studio Bay',
    promoText: '',
    warranty: '5 Yr Warranty',
    thickness: '190 µm Aliphatic TPU',
    finish: 'High-Gloss Optical Clear',
    primaryImageUrl: '',
    galleryText: '',
    featuresText: '',
    sizePricing: { micro: '', hatchback: '', sedan: '', crossover: '', suv: '', luxury: '' },
    mrp: { micro: '', hatchback: '', sedan: '', crossover: '', suv: '', luxury: '' },
});

const pkgDraftFromService = (svc) => {
    const sp = svc?.sizePricing && typeof svc.sizePricing === 'object' ? svc.sizePricing : {};
    const mrpObj = svc?.mrp && typeof svc.mrp === 'object' ? svc.mrp : {};
    const specs = svc?.specifications && typeof svc.specifications === 'object' ? svc.specifications : {};
    const imageUrls = Array.isArray(svc?.imageUrls) ? svc.imageUrls : [];
    const galleryUrls = Array.isArray(svc?.galleryUrls) ? svc.galleryUrls : [];
    const includedList = Array.isArray(svc?.includedFeatures) && svc.includedFeatures.length > 0
        ? svc.includedFeatures.map((item) => (typeof item === 'string' ? item : (item?.name || ''))).filter(Boolean)
        : (Array.isArray(svc?.features) ? svc.features.filter(Boolean) : []);

    const sizePricing = {};
    const mrp = {};
    for (const tag of CAR_SIZE_TAGS) {
        const pVal = sp[tag] ?? sp[tag.toUpperCase()] ?? '';
        const mVal = mrpObj[tag] ?? mrpObj[tag.toUpperCase()] ?? '';
        sizePricing[tag] = pVal !== '' && pVal !== null ? String(pVal) : '';
        mrp[tag] = mVal !== '' && mVal !== null ? String(mVal) : '';
    }

    return {
        id: svc.id || `ppf-pkg-${Date.now()}`,
        segment: PPF_SEGMENT,
        title: svc.title || '',
        tech: inferTech(svc),
        tagline: svc.tagline || '',
        description: svc.description || '',
        estimatedTime: svc.estimatedTime || '',
        promoText: svc.promoText || '',
        warranty: specs['Warranty'] || specs['Warranty Term'] || '',
        thickness: specs['Thickness / Gauge'] || specs['Film Gauge'] || '',
        finish: specs['Finish'] || specs['Finish Profile'] || '',
        primaryImageUrl: imageUrls[0] || '',
        galleryText: galleryUrls.join('\n'),
        featuresText: includedList.join('\n'),
        sizePricing,
        mrp,
    };
};

const renderNeonStorageBanner = () => {
    if (ppfStorageMode === 'neon') {
        return `<div class="admin-bulk-storage-badge neon"><i class="fas fa-database"></i> Connected to Neon PostgreSQL — All PPF, Ceramic &amp; Graphene packages, pricing tiers, coverage plans, and panel specs are stored permanently in Neon.</div>`;
    }
    if (ppfStorageMode === 'unconfigured' || ppfStorageMode === 'preview-cache') {
        return `<div class="admin-bulk-storage-badge preview"><i class="fas fa-exclamation-triangle"></i> Neon PostgreSQL Not Connected on this server (<code>DATABASE_URL</code> missing here — Cloudflare Worker secrets are separate from AI Studio preview secrets). Add <code>DATABASE_URL</code> in this environment's Secrets, or redeploy your updated app to Cloudflare to save permanently on <code>abigengine.in</code>.</div>`;
    }
    return '';
};

const renderMiniBlueprintSvg = (activeZones = []) => {
    const activeSet = new Set(activeZones);
    const fillFor = (zone) => (activeSet.has(zone) ? 'rgba(248, 191, 42, 0.72)' : 'rgba(148, 163, 184, 0.16)');
    const strokeFor = (zone) => (activeSet.has(zone) ? '#F8BF2A' : 'rgba(255, 255, 255, 0.25)');
    return `
        <svg class="admin-ppf-mini-svg" viewBox="0 0 280 140" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Coverage zone preview">
            <rect width="280" height="140" rx="10" fill="#0B101D"/>
            <path d="M26 48 C26 36 37 30 56 29 L224 29 C243 30 254 39 255 54 L255 86 C254 101 243 110 224 111 L56 111 C37 110 26 104 26 92 Z" fill="#131C2E" stroke="rgba(255,255,255,0.2)"/>
            <path d="M26 46 C26 37 34 32 45 31 L45 109 C34 108 26 103 26 94 Z" fill="${fillFor('bumper')}" stroke="${strokeFor('bumper')}" stroke-width="1.2"/>
            <path d="M47 30 L90 30 L90 42 L47 42 Z" fill="${fillFor('fenders')}" stroke="${strokeFor('fenders')}" stroke-width="1.2"/>
            <path d="M47 98 L90 98 L90 110 L47 110 Z" fill="${fillFor('fenders')}" stroke="${strokeFor('fenders')}" stroke-width="1.2"/>
            <path d="M47 43 L95 43 L95 97 L47 97 Z" fill="${fillFor('hood')}" stroke="${strokeFor('hood')}" stroke-width="1.2"/>
            <path d="M97 41 L122 36 L122 104 L97 99 Z" fill="#090D16" stroke="rgba(255,255,255,0.18)"/>
            <rect x="98" y="23" width="12" height="6" rx="2.5" fill="${fillFor('mirrors')}" stroke="${strokeFor('mirrors')}" stroke-width="1.1"/>
            <rect x="98" y="111" width="12" height="6" rx="2.5" fill="${fillFor('mirrors')}" stroke="${strokeFor('mirrors')}" stroke-width="1.1"/>
            <path d="M94 30 L197 30 L197 39 L94 39 Z" fill="${fillFor('doors')}" stroke="${strokeFor('doors')}" stroke-width="1.2"/>
            <path d="M94 101 L197 101 L197 110 L94 110 Z" fill="${fillFor('doors')}" stroke="${strokeFor('doors')}" stroke-width="1.2"/>
            <rect x="125" y="41" width="68" height="58" rx="4" fill="${fillFor('roof')}" stroke="${strokeFor('roof')}" stroke-width="1.2"/>
            <path d="M196 40 L217 44 L217 96 L196 100 Z" fill="#090D16" stroke="rgba(255,255,255,0.18)"/>
            <path d="M220 31 L240 32 C249 35 254 43 255 54 L255 86 C254 97 249 105 240 108 L220 109 Z" fill="${fillFor('rear')}" stroke="${strokeFor('rear')}" stroke-width="1.2"/>
        </svg>
    `;
};

const renderPriceInputsForRow = (kind, idx, prices, usesTpu) => {
    const sizes = [
        { key: 'hatchback', label: 'Hatchback (₹)' },
        { key: 'sedan', label: 'Sedan (₹)' },
        { key: 'suv', label: 'SUV / MPV (₹)' },
    ];
    if (usesTpu) {
        return `
            <div class="admin-ppf-price-grid">
                ${sizes.map((sz) => {
                    const entry = typeof prices?.[sz.key] === 'object'
                        ? prices[sz.key]
                        : { 'tpu-190': Number(prices?.[sz.key] || 0), 'tpu-215': Number(prices?.[sz.key] || 0) };
                    return `
                        <div class="admin-ppf-size-price-box">
                            <span>${sz.label}</span>
                            <div class="admin-ppf-dual-num">
                                <label>190 µm
                                    <input type="number" min="0" step="100" class="form-group-input" data-ppf-array="${kind}" data-idx="${idx}" data-price-size="${sz.key}" data-price-spec="tpu-190" value="${Number(entry['tpu-190'] || 0)}">
                                </label>
                                <label>215 µm
                                    <input type="number" min="0" step="100" class="form-group-input" data-ppf-array="${kind}" data-idx="${idx}" data-price-size="${sz.key}" data-price-spec="tpu-215" value="${Number(entry['tpu-215'] || 0)}">
                                </label>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    return `
        <div class="admin-ppf-price-grid">
            ${sizes.map((sz) => {
                const raw = prices?.[sz.key];
                const flatVal = typeof raw === 'object' ? Number(raw['tpu-190'] || 0) : Number(raw || 0);
                return `
                    <div class="admin-ppf-size-price-box">
                        <label>${sz.label}
                            <input type="number" min="0" step="100" class="form-group-input" data-ppf-array="${kind}" data-idx="${idx}" data-price-size="${sz.key}" data-price-spec="flat" value="${flatVal}">
                        </label>
                    </div>
                `;
            }).join('')}
        </div>
    `;
};

const renderLivePackagesTabHtml = () => {
    const filtered = packageFilterTech === 'all'
        ? livePackages
        : livePackages.filter((svc) => inferTech(svc) === packageFilterTech);

    const techLabel = (t) => (t === 'ppf' ? 'TPU PPF' : t === 'graphene' ? '10H Graphene' : '9H Ceramic');

    const pkgFormHtml = showPkgForm && pkgDraft ? `
        <div class="admin-card" id="admin-ppf-pkg-form-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>${editingPkgId ? 'Edit Protection Package' : 'Add New Protection Package'}</h3>
                    <p class="admin-ppf-sub" style="margin:0">Saves directly to Neon PostgreSQL (<code>services</code> table, segment: <strong>${PPF_SEGMENT}</strong>) and updates the live storefront, cart, and booking flow.</p>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-cancel-pkg-btn">Close Form</button>
            </div>

            <div class="admin-form-grid">
                <div class="form-group">
                    <label>Package Title *</label>
                    <input type="text" class="form-group-input" data-pkg-field="title" placeholder="e.g. Full-Body 215 µm Pro TPU PPF" value="${escapeHtml(pkgDraft.title)}">
                </div>
                <div class="form-group">
                    <label>Package ID (slug)</label>
                    <input type="text" class="form-group-input" data-pkg-field="id" value="${escapeHtml(pkgDraft.id)}" ${editingPkgId ? 'disabled' : ''}>
                </div>
                <div class="form-group">
                    <label>Technology Category *</label>
                    <select class="form-group-input" data-pkg-field="tech">
                        <option value="ppf" ${pkgDraft.tech === 'ppf' ? 'selected' : ''}>TPU Paint Protection Film (PPF)</option>
                        <option value="graphene" ${pkgDraft.tech === 'graphene' ? 'selected' : ''}>10H Graphene Coating</option>
                        <option value="ceramic" ${pkgDraft.tech === 'ceramic' ? 'selected' : ''}>9H SiO₂ Ceramic Coating</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Warranty Term</label>
                    <input type="text" class="form-group-input" data-pkg-field="warranty" placeholder="e.g. 7 Years" value="${escapeHtml(pkgDraft.warranty)}">
                </div>
                <div class="form-group">
                    <label>Film Thickness / Coat Grade</label>
                    <input type="text" class="form-group-input" data-pkg-field="thickness" placeholder="e.g. 215 µm Self-Heal TPU" value="${escapeHtml(pkgDraft.thickness)}">
                </div>
                <div class="form-group">
                    <label>Finish Profile</label>
                    <input type="text" class="form-group-input" data-pkg-field="finish" placeholder="e.g. Gloss or Satin Stealth" value="${escapeHtml(pkgDraft.finish)}">
                </div>
                <div class="form-group">
                    <label>Estimated Studio Time</label>
                    <input type="text" class="form-group-input" data-pkg-field="estimatedTime" placeholder="e.g. 2–3 Days Plotter Bay" value="${escapeHtml(pkgDraft.estimatedTime)}">
                </div>
                <div class="form-group">
                    <label>Promo Badge / Highlight</label>
                    <input type="text" class="form-group-input" data-pkg-field="promoText" placeholder="e.g. Free Boot Sill Guard" value="${escapeHtml(pkgDraft.promoText)}">
                </div>
            </div>

            <div class="form-group" style="margin-top:12px">
                <label>Short Tagline</label>
                <input type="text" class="form-group-input" data-pkg-field="tagline" placeholder="One-line summary shown on package cards" value="${escapeHtml(pkgDraft.tagline)}">
            </div>

            <div class="form-group" style="margin-top:12px">
                <label>Full Description</label>
                <textarea class="form-group-input" rows="3" data-pkg-field="description" placeholder="Explain panel coverage, paint prep, and benefits...">${escapeHtml(pkgDraft.description)}</textarea>
            </div>

            <div class="admin-ppf-item-box" style="margin-top:14px">
                <strong style="display:block;margin-bottom:8px">Vehicle-Size Pricing Matrix (₹) — Permanent Neon Rates</strong>
                <div class="admin-ppf-six-price-grid">
                    ${CAR_SIZE_TAGS.map((tag) => `
                        <div class="admin-ppf-size-price-box">
                            <span style="text-transform:uppercase">${tag}</span>
                            <div class="admin-ppf-dual-num">
                                <label>Price (₹)
                                    <input type="number" min="0" step="100" class="form-group-input" data-pkg-size-price="${tag}" value="${escapeHtml(pkgDraft.sizePricing[tag])}" placeholder="0">
                                </label>
                                <label>MRP (₹)
                                    <input type="number" min="0" step="100" class="form-group-input" data-pkg-size-mrp="${tag}" value="${escapeHtml(pkgDraft.mrp[tag])}" placeholder="0">
                                </label>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>

            <div class="admin-form-grid" style="margin-top:14px">
                <div class="form-group">
                    <label>Primary Cover Image URL (Cloudflare R2 or /images/...)</label>
                    <input type="text" class="form-group-input" data-pkg-field="primaryImageUrl" placeholder="https://pub-xxx.r2.dev/..." value="${escapeHtml(pkgDraft.primaryImageUrl)}">
                </div>
                <div class="form-group">
                    <label>Gallery URLs (one URL per line)</label>
                    <textarea class="form-group-input" rows="2" data-pkg-field="galleryText" placeholder="https://...">${escapeHtml(pkgDraft.galleryText)}</textarea>
                </div>
            </div>

            <div class="form-group" style="margin-top:12px">
                <label>Included Features &amp; Coverage Points (one per line)</label>
                <textarea class="form-group-input" rows="4" data-pkg-field="featuresText" placeholder="215 µm self-healing aliphatic TPU&#10;Ultrasonic paint thickness audit&#10;Short-wave infrared curing">${escapeHtml(pkgDraft.featuresText)}</textarea>
            </div>

            ${pkgFormError ? `<p class="admin-ppf-msg error">${escapeHtml(pkgFormError)}</p>` : ''}
            ${pkgFormSuccess ? `<p class="admin-ppf-msg success">${escapeHtml(pkgFormSuccess)}</p>` : ''}

            <div class="admin-ppf-toolbar-actions" style="margin-top:16px">
                <button type="button" class="auth-btn" id="admin-ppf-save-pkg-btn" style="width:auto;min-width:210px">
                    <i class="fas fa-database"></i> ${editingPkgId ? 'Update Package in Neon' : 'Save Package to Neon'}
                </button>
                <button type="button" class="admin-btn-sm" id="admin-ppf-cancel-pkg-btn-2">Cancel</button>
            </div>
        </div>
    ` : '';

    return `
        ${pkgFormHtml}
        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>Live Bookable Packages (${livePackages.length})</h3>
                    <p class="admin-ppf-sub" style="margin:0">Manage actual PPF, Ceramic &amp; Graphene packages customers can browse and book from the catalog.</p>
                </div>
                <button type="button" class="auth-btn" id="admin-ppf-new-pkg-btn" style="width:auto;min-width:190px">
                    <i class="fas fa-plus"></i> Add Protection Package
                </button>
            </div>

            <div class="admin-ppf-filter-row" role="group" aria-label="Filter protection packages">
                ${[
                    { key: 'all', label: `All (${livePackages.length})` },
                    { key: 'ppf', label: `TPU PPF (${livePackages.filter((s) => inferTech(s) === 'ppf').length})` },
                    { key: 'graphene', label: `10H Graphene (${livePackages.filter((s) => inferTech(s) === 'graphene').length})` },
                    { key: 'ceramic', label: `9H Ceramic (${livePackages.filter((s) => inferTech(s) === 'ceramic').length})` },
                ].map((tab) => `
                    <button type="button" class="admin-btn-sm ${packageFilterTech === tab.key ? 'active' : ''}" data-pkg-filter-tech="${tab.key}">
                        ${escapeHtml(tab.label)}
                    </button>
                `).join('')}
            </div>

            ${filtered.length === 0 ? `
                <p class="admin-empty" style="padding:20px 0">
                    No live ${packageFilterTech === 'all' ? 'PPF, Ceramic &amp; Graphene' : techLabel(packageFilterTech)} packages stored yet. Click <strong>Add Protection Package</strong> to create one permanently in Neon.
                </p>
            ` : `
                <div class="admin-table-wrap">
                    <table class="admin-table">
                        <thead>
                            <tr>
                                <th>Package</th>
                                <th>Type</th>
                                <th>Hatchback</th>
                                <th>Sedan</th>
                                <th>SUV / MPV</th>
                                <th>Warranty</th>
                                <th>Duration</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map((svc) => {
                                const sp = svc.sizePricing && typeof svc.sizePricing === 'object' ? svc.sizePricing : {};
                                const tech = inferTech(svc);
                                const specs = svc.specifications && typeof svc.specifications === 'object' ? svc.specifications : {};
                                return `
                                    <tr>
                                        <td>
                                            <strong>${escapeHtml(svc.title)}</strong>
                                            ${svc.tagline ? `<div class="admin-ppf-cell-sub">${escapeHtml(svc.tagline)}</div>` : ''}
                                        </td>
                                        <td>${escapeHtml(techLabel(tech))}</td>
                                        <td class="ppf-tabular">${escapeHtml(formatInr(sp.hatchback ?? sp.Hatchback))}</td>
                                        <td class="ppf-tabular">${escapeHtml(formatInr(sp.sedan ?? sp.Sedan))}</td>
                                        <td class="ppf-tabular">${escapeHtml(formatInr(sp.suv ?? sp.SUV))}</td>
                                        <td>${escapeHtml(specs['Warranty'] || specs['Warranty Term'] || '—')}</td>
                                        <td>${escapeHtml(svc.estimatedTime || '—')}</td>
                                        <td class="action-cell">
                                            <button type="button" class="admin-btn-sm admin-ppf-edit-pkg-btn" data-pkg-id="${escapeHtml(svc.id)}">Edit</button>
                                            <button type="button" class="admin-btn-sm admin-ppf-dup-pkg-btn" data-pkg-id="${escapeHtml(svc.id)}">Duplicate</button>
                                            <button type="button" class="admin-btn-sm danger admin-ppf-del-pkg-btn" data-pkg-id="${escapeHtml(svc.id)}">Delete</button>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </div>
    `;
};

const renderTiersAndBuilderTabHtml = () => {
    const wb = draftConfig.whatsappBuilder;
    return `
        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>Instant Quote Estimator Pricing Tiers (${draftConfig.quoteTiers.length})</h3>
                    <p class="admin-ppf-sub" style="margin:0">These cards appear in the body-size quote recalculator at the top of the packages section.</p>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-tier-btn"><i class="fas fa-plus"></i> Add Pricing Tier</button>
            </div>
            <div class="admin-ppf-stack">
                ${draftConfig.quoteTiers.map((tier, idx) => `
                    <div class="admin-ppf-item-box">
                        <div class="admin-ppf-item-top">
                            <strong>Tier #${idx + 1} · ${escapeHtml(tier.title)}</strong>
                            ${draftConfig.quoteTiers.length > 1 ? `<button type="button" class="admin-btn-sm danger admin-ppf-remove-item" data-remove-array="quoteTiers" data-idx="${idx}">Remove Tier</button>` : ''}
                        </div>
                        <div class="admin-form-grid">
                            <div class="form-group">
                                <label>Tier Title *</label>
                                <input type="text" class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="title" value="${escapeHtml(tier.title)}">
                            </div>
                            <div class="form-group">
                                <label>Technology</label>
                                <select class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="tech">
                                    <option value="ppf" ${tier.tech === 'ppf' ? 'selected' : ''}>TPU PPF (dual 190/215 µm pricing)</option>
                                    <option value="graphene" ${tier.tech === 'graphene' ? 'selected' : ''}>10H Graphene (flat per size)</option>
                                    <option value="ceramic" ${tier.tech === 'ceramic' ? 'selected' : ''}>9H Ceramic (flat per size)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Warranty Label</label>
                                <input type="text" class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="warranty" value="${escapeHtml(tier.warranty)}">
                            </div>
                            <div class="form-group">
                                <label>Studio Turnaround</label>
                                <input type="text" class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="turnaround" value="${escapeHtml(tier.turnaround)}">
                            </div>
                            <div class="form-group">
                                <label>Coverage Summary</label>
                                <input type="text" class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="coverage" value="${escapeHtml(tier.coverage)}">
                            </div>
                            <div class="form-group">
                                <label>Live Catalog Keywords (comma-separated)</label>
                                <input type="text" class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="catalogKeywords" value="${escapeHtml((tier.catalogKeywords || []).join(', '))}" placeholder="e.g. front, impact, bumper">
                            </div>
                        </div>
                        ${renderPriceInputsForRow('quoteTiers', idx, tier.prices, tier.tech === 'ppf')}
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="admin-card">
            <h3>Vehicle Body-Size Classes &amp; Multipliers</h3>
            <div class="admin-form-grid">
                ${['hatchback', 'sedan', 'suv'].map((sizeKey) => `
                    <div class="admin-ppf-item-box">
                        <strong style="display:block;margin-bottom:8px;text-transform:uppercase">${sizeKey}</strong>
                        <div class="form-group" style="margin-bottom:8px">
                            <label>Display Label</label>
                            <input type="text" class="form-group-input" data-ppf-field="vehicleSizes.${sizeKey}.label" value="${escapeHtml(draftConfig.vehicleSizes[sizeKey].label)}">
                        </div>
                        <div class="form-group" style="margin-bottom:8px">
                            <label>Example Models</label>
                            <input type="text" class="form-group-input" data-ppf-field="vehicleSizes.${sizeKey}.examples" value="${escapeHtml(draftConfig.vehicleSizes[sizeKey].examples)}">
                        </div>
                        <div class="form-group">
                            <label>Surface Factor</label>
                            <input type="number" min="0.5" max="3" step="0.01" class="form-group-input" data-ppf-field="vehicleSizes.${sizeKey}.surfaceFactor" value="${Number(draftConfig.vehicleSizes[sizeKey].surfaceFactor || 1)}">
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="admin-card">
            <h3>WhatsApp &amp; Custom Quote Builder Settings</h3>
            <div class="admin-form-grid">
                <div class="form-group">
                    <label>Builder Visibility</label>
                    <label class="day-checkbox" style="margin-top:6px">
                        <input type="checkbox" data-ppf-field="whatsappBuilder.enabled" ${wb.enabled !== false ? 'checked' : ''}>
                        Show Custom Package &amp; WhatsApp Builder on live page
                    </label>
                </div>
                <div class="form-group">
                    <label>Studio WhatsApp Number (with country code) *</label>
                    <input type="text" class="form-group-input" data-ppf-field="whatsappBuilder.whatsappNumber" placeholder="919403893552" value="${escapeHtml(wb.whatsappNumber)}">
                </div>
                <div class="form-group">
                    <label>Section Kicker</label>
                    <input type="text" class="form-group-input" data-ppf-field="whatsappBuilder.kicker" value="${escapeHtml(wb.kicker)}">
                </div>
                <div class="form-group">
                    <label>Builder Heading</label>
                    <input type="text" class="form-group-input" data-ppf-field="whatsappBuilder.title" value="${escapeHtml(wb.title)}">
                </div>
                <div class="form-group">
                    <label>Vehicle Input Placeholder</label>
                    <input type="text" class="form-group-input" data-ppf-field="whatsappBuilder.carPlaceholder" value="${escapeHtml(wb.carPlaceholder)}">
                </div>
                <div class="form-group">
                    <label>Default Selected Package</label>
                    <select class="form-group-input" data-ppf-field="whatsappBuilder.defaultPackageKey">
                        ${wb.packages.map((p) => `<option value="${escapeHtml(p.key)}" ${wb.defaultPackageKey === p.key ? 'selected' : ''}>${escapeHtml(p.label)}</option>`).join('')}
                    </select>
                </div>
            </div>
            <div class="form-group" style="margin-top:12px">
                <label>Builder Subtitle</label>
                <textarea class="form-group-input" rows="2" data-ppf-field="whatsappBuilder.subtitle">${escapeHtml(wb.subtitle)}</textarea>
            </div>
        </div>

        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>Custom Builder Packages (${wb.packages.length})</h3>
                    <p class="admin-ppf-sub" style="margin:0">Stacks customers can pick inside the WhatsApp quote builder.</p>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-pkg-btn"><i class="fas fa-plus"></i> Add Builder Pack</button>
            </div>
            <div class="admin-ppf-stack">
                ${wb.packages.map((pkg, idx) => `
                    <div class="admin-ppf-item-box">
                        <div class="admin-ppf-item-top">
                            <strong>#${idx + 1} · ${escapeHtml(pkg.label)}</strong>
                            ${wb.packages.length > 1 ? `<button type="button" class="admin-btn-sm danger admin-ppf-remove-item" data-remove-array="packages" data-idx="${idx}">Remove</button>` : ''}
                        </div>
                        <div class="admin-form-grid">
                            <div class="form-group"><label>Package Name *</label><input type="text" class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="label" value="${escapeHtml(pkg.label)}"></div>
                            <div class="form-group"><label>Key / Slug</label><input type="text" class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="key" value="${escapeHtml(pkg.key)}"></div>
                            <div class="form-group"><label>Warranty Label</label><input type="text" class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="warranty" value="${escapeHtml(pkg.warranty)}"></div>
                            <div class="form-group"><label>Turnaround Time</label><input type="text" class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="turnaround" value="${escapeHtml(pkg.turnaround)}"></div>
                            <div class="form-group">
                                <label>Pricing Mode</label>
                                <select class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="usesTpuFinish">
                                    <option value="true" ${pkg.usesTpuFinish ? 'selected' : ''}>TPU PPF (190 / 215 µm &amp; Stealth)</option>
                                    <option value="false" ${!pkg.usesTpuFinish ? 'selected' : ''}>Flat Coating (per size)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Full-Body Rule</label>
                                <label class="day-checkbox" style="margin-top:6px">
                                    <input type="checkbox" data-ppf-array="packages" data-idx="${idx}" data-prop="isFullPpf" ${pkg.isFullPpf ? 'checked' : ''}>
                                    Full-body Stealth surcharge &amp; free Full-PPF add-ons
                                </label>
                            </div>
                        </div>
                        <div class="form-group" style="margin-top:10px">
                            <label>Subtitle / Scope</label>
                            <input type="text" class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="subtitle" value="${escapeHtml(pkg.subtitle)}">
                        </div>
                        ${renderPriceInputsForRow('packages', idx, pkg.prices, pkg.usesTpuFinish)}
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>TPU Finish Grades &amp; Stealth Surcharges (${wb.finishes.length})</h3>
                    <p class="admin-ppf-sub" style="margin:0">Define film gauges and Satin Matte Stealth surcharges.</p>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-finish-btn"><i class="fas fa-plus"></i> Add Finish Grade</button>
            </div>
            <div class="admin-ppf-stack">
                ${wb.finishes.map((fin, idx) => `
                    <div class="admin-ppf-item-box">
                        <div class="admin-ppf-item-top">
                            <strong>Finish #${idx + 1} · ${escapeHtml(fin.label)}</strong>
                            ${wb.finishes.length > 1 ? `<button type="button" class="admin-btn-sm danger admin-ppf-remove-item" data-remove-array="finishes" data-idx="${idx}">Remove</button>` : ''}
                        </div>
                        <div class="admin-form-grid">
                            <div class="form-group"><label>Finish Label</label><input type="text" class="form-group-input" data-ppf-array="finishes" data-idx="${idx}" data-prop="label" value="${escapeHtml(fin.label)}"></div>
                            <div class="form-group">
                                <label>Base Gauge Bucket</label>
                                <select class="form-group-input" data-ppf-array="finishes" data-idx="${idx}" data-prop="specKey">
                                    <option value="tpu-190" ${fin.specKey === 'tpu-190' ? 'selected' : ''}>190 µm Base Rate</option>
                                    <option value="tpu-215" ${fin.specKey === 'tpu-215' ? 'selected' : ''}>215 µm Base Rate</option>
                                </select>
                            </div>
                            <div class="form-group"><label>Extra (Front/Hybrid) (₹)</label><input type="number" min="0" step="100" class="form-group-input" data-ppf-array="finishes" data-idx="${idx}" data-prop="stealthSurcharge.front" value="${Number(fin.stealthSurcharge?.front || 0)}"></div>
                            <div class="form-group"><label>Extra (Full-Body PPF) (₹)</label><input type="number" min="0" step="100" class="form-group-input" data-ppf-array="finishes" data-idx="${idx}" data-prop="stealthSurcharge.full" value="${Number(fin.stealthSurcharge?.full || 0)}"></div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>Optional Add-On Upgrades (${wb.addons.length})</h3>
                    <p class="admin-ppf-sub" style="margin:0">Toggleable upgrades inside the WhatsApp quote builder.</p>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-addon-btn"><i class="fas fa-plus"></i> Add Upgrade</button>
            </div>
            <div class="admin-ppf-stack">
                ${wb.addons.map((addon, idx) => `
                    <div class="admin-ppf-item-box">
                        <div class="admin-form-grid">
                            <div class="form-group"><label>Add-On Label *</label><input type="text" class="form-group-input" data-ppf-array="addons" data-idx="${idx}" data-prop="label" value="${escapeHtml(addon.label)}"></div>
                            <div class="form-group"><label>Price (₹, 0 = FREE)</label><input type="number" min="0" step="100" class="form-group-input" data-ppf-array="addons" data-idx="${idx}" data-prop="price" value="${Number(addon.price || 0)}"></div>
                            <div class="form-group">
                                <label>Options</label>
                                <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">
                                    <label class="day-checkbox"><input type="checkbox" data-ppf-array="addons" data-idx="${idx}" data-prop="defaultSelected" ${addon.defaultSelected ? 'checked' : ''}> Checked by default</label>
                                    <label class="day-checkbox"><input type="checkbox" data-ppf-array="addons" data-idx="${idx}" data-prop="freeOnFullPpf" ${addon.freeOnFullPpf ? 'checked' : ''}> Free with Full-Body PPF</label>
                                </div>
                            </div>
                            <div class="form-group" style="display:flex;align-items:flex-end">
                                <button type="button" class="admin-btn-sm danger admin-ppf-remove-item" data-remove-array="addons" data-idx="${idx}">Remove Add-On</button>
                            </div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
};

const renderCoverageAndSpecsTabHtml = () => {
    const cov = draftConfig.coverageSection;
    const planEntries = Object.entries(draftConfig.coveragePlans);
    return `
        <div class="admin-card">
            <h3>Coverage Guide Section Heading</h3>
            <div class="admin-form-grid" style="margin-bottom:12px">
                <div class="form-group"><label>Section Kicker</label><input type="text" class="form-group-input" data-ppf-field="coverageSection.kicker" value="${escapeHtml(cov.kicker)}"></div>
                <div class="form-group"><label>Section Title</label><input type="text" class="form-group-input" data-ppf-field="coverageSection.title" value="${escapeHtml(cov.title)}"></div>
            </div>
            <div class="form-group"><label>Section Subtitle</label><textarea class="form-group-input" rows="2" data-ppf-field="coverageSection.subtitle">${escapeHtml(cov.subtitle)}</textarea></div>
        </div>

        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>Coverage Area Plans &amp; Protected Body Zones (${planEntries.length})</h3>
                    <p class="admin-ppf-sub" style="margin:0">Toggle exactly which car panels are highlighted on the interactive blueprint diagram for each plan.</p>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-plan-btn"><i class="fas fa-plus"></i> Add Coverage Plan</button>
            </div>
            <div class="admin-ppf-stack">
                ${planEntries.map(([planKey, plan]) => {
                    const zoneSet = new Set(Array.isArray(plan.panelZones) ? plan.panelZones : []);
                    return `
                        <div class="admin-ppf-item-box">
                            <div class="admin-ppf-item-top">
                                <strong>${escapeHtml(plan.label)} <span class="admin-ppf-key-hint">(${escapeHtml(planKey)})</span></strong>
                                ${planEntries.length > 1 ? `<button type="button" class="admin-btn-sm danger admin-ppf-remove-plan" data-plan-key="${escapeHtml(planKey)}">Remove Plan</button>` : ''}
                            </div>
                            <div class="admin-ppf-coverage-layout">
                                <div class="admin-ppf-coverage-preview">
                                    ${renderMiniBlueprintSvg(Array.from(zoneSet))}
                                    <span class="admin-ppf-cell-sub">${zoneSet.size} of ${COVERAGE_PANEL_KEYS.length} panels covered</span>
                                </div>
                                <div>
                                    <div class="admin-form-grid">
                                        <div class="form-group"><label>Tab Label *</label><input type="text" class="form-group-input" data-ppf-field="coveragePlans.${planKey}.label" value="${escapeHtml(plan.label)}"></div>
                                        <div class="form-group"><label>Subtitle</label><input type="text" class="form-group-input" data-ppf-field="coveragePlans.${planKey}.subtitle" value="${escapeHtml(plan.subtitle)}"></div>
                                        <div class="form-group"><label>Recommended Film / Coat</label><input type="text" class="form-group-input" data-ppf-field="coveragePlans.${planKey}.recommendedMaterial" value="${escapeHtml(plan.recommendedMaterial)}"></div>
                                    </div>
                                    <div class="form-group" style="margin-top:8px">
                                        <label>Summary Description</label>
                                        <textarea class="form-group-input" rows="2" data-ppf-field="coveragePlans.${planKey}.summary">${escapeHtml(plan.summary)}</textarea>
                                    </div>
                                    <div class="form-group" style="margin-top:10px">
                                        <label>Protected Vehicle Panels</label>
                                        <div class="admin-ppf-panel-checks">
                                            ${COVERAGE_PANEL_KEYS.map((panelKey) => `
                                                <label class="day-checkbox">
                                                    <input type="checkbox" class="admin-ppf-plan-zone-cb" data-plan-key="${escapeHtml(planKey)}" value="${panelKey}" ${zoneSet.has(panelKey) ? 'checked' : ''}>
                                                    ${escapeHtml(PANEL_LABELS[panelKey] || panelKey)}
                                                </label>
                                            `).join('')}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>

        <div class="admin-card">
            <h3>Vulnerable Car Panel Inspector Details (7 Panels)</h3>
            <p class="admin-ppf-sub">Copy shown when a customer hovers or taps each panel on the live coverage blueprint.</p>
            <div class="admin-ppf-stack">
                ${COVERAGE_PANEL_KEYS.map((panelKey) => {
                    const panel = draftConfig.vulnerablePanels[panelKey] || {};
                    return `
                        <div class="admin-ppf-item-box">
                            <strong style="display:block;margin-bottom:8px">${escapeHtml(PANEL_LABELS[panelKey] || panelKey)}</strong>
                            <div class="admin-form-grid">
                                <div class="form-group"><label>Panel Label</label><input type="text" class="form-group-input" data-ppf-field="vulnerablePanels.${panelKey}.label" value="${escapeHtml(panel.label || '')}"></div>
                                <div class="form-group"><label>Risk Level Title</label><input type="text" class="form-group-input" data-ppf-field="vulnerablePanels.${panelKey}.risk" value="${escapeHtml(panel.risk || '')}"></div>
                                <div class="form-group"><label>Recommended Protection</label><input type="text" class="form-group-input" data-ppf-field="vulnerablePanels.${panelKey}.recommended" value="${escapeHtml(panel.recommended || '')}"></div>
                            </div>
                            <div class="form-group" style="margin-top:8px">
                                <label>Vulnerability Detail</label>
                                <textarea class="form-group-input" rows="2" data-ppf-field="vulnerablePanels.${panelKey}.detail">${escapeHtml(panel.detail || '')}</textarea>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>

        <div class="admin-card">
            <h3>Film Gauge &amp; Coating Grade Technical Specs</h3>
            <div class="admin-ppf-stack">
                ${Object.entries(draftConfig.materialSpecs).map(([specKey, spec]) => `
                    <div class="admin-ppf-item-box">
                        <strong style="display:block;margin-bottom:8px">Grade Spec: ${escapeHtml(specKey)}</strong>
                        <div class="admin-form-grid">
                            <div class="form-group"><label>Tab Label</label><input type="text" class="form-group-input" data-ppf-field="materialSpecs.${specKey}.tabLabel" value="${escapeHtml(spec.tabLabel)}"></div>
                            <div class="form-group"><label>Full Spec Title</label><input type="text" class="form-group-input" data-ppf-field="materialSpecs.${specKey}.title" value="${escapeHtml(spec.title)}"></div>
                            <div class="form-group"><label>Thickness / Coat</label><input type="text" class="form-group-input" data-ppf-field="materialSpecs.${specKey}.gauge" value="${escapeHtml(spec.gauge)}"></div>
                            <div class="form-group"><label>Surface Rating</label><input type="text" class="form-group-input" data-ppf-field="materialSpecs.${specKey}.hardness" value="${escapeHtml(spec.hardness)}"></div>
                            <div class="form-group"><label>Defense Metric</label><input type="text" class="form-group-input" data-ppf-field="materialSpecs.${specKey}.uvBlock" value="${escapeHtml(spec.uvBlock)}"></div>
                            <div class="form-group"><label>Warranty Term</label><input type="text" class="form-group-input" data-ppf-field="materialSpecs.${specKey}.warranty" value="${escapeHtml(spec.warranty)}"></div>
                            <div class="form-group"><label>Finish Profile</label><input type="text" class="form-group-input" data-ppf-field="materialSpecs.${specKey}.finish" value="${escapeHtml(spec.finish)}"></div>
                        </div>
                        <div class="form-group" style="margin-top:8px"><label>Highlight Copy</label><textarea class="form-group-input" rows="2" data-ppf-field="materialSpecs.${specKey}.highlight">${escapeHtml(spec.highlight)}</textarea></div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
};

const renderContentsAndMediaTabHtml = () => {
    const hero = draftConfig.hero;
    const cta = draftConfig.ctaBanner;
    const cmp = draftConfig.comparisonSection;
    const wf = draftConfig.workflowSection;
    const slotKeys = Object.keys(PPF_MEDIA_SLOTS);

    return `
        <div class="admin-card">
            <h3>Hero Section Copy &amp; Specifications</h3>
            <div class="admin-form-grid">
                <div class="form-group"><label>Top Kicker / Location Tag</label><input type="text" class="form-group-input" data-ppf-field="hero.kicker" value="${escapeHtml(hero.kicker)}"></div>
                <div class="form-group"><label>Main H1 Headline *</label><input type="text" class="form-group-input" data-ppf-field="hero.headline" value="${escapeHtml(hero.headline)}"></div>
                <div class="form-group"><label>Primary CTA Button</label><input type="text" class="form-group-input" data-ppf-field="hero.primaryCtaLabel" value="${escapeHtml(hero.primaryCtaLabel)}"></div>
                <div class="form-group"><label>Secondary CTA Button</label><input type="text" class="form-group-input" data-ppf-field="hero.secondaryCtaLabel" value="${escapeHtml(hero.secondaryCtaLabel)}"></div>
            </div>
            <div class="form-group" style="margin-top:12px"><label>Hero Lead Description</label><textarea class="form-group-input" rows="3" data-ppf-field="hero.lead">${escapeHtml(hero.lead)}</textarea></div>
            <div class="admin-form-grid" style="margin-top:12px">
                ${hero.specs.map((spec, idx) => `
                    <div class="form-group">
                        <label>Spec #${idx + 1} (Metric + Label)</label>
                        <input type="text" class="form-group-input" style="margin-bottom:6px" data-ppf-array="heroSpecs" data-idx="${idx}" data-prop="highlight" value="${escapeHtml(spec.highlight)}">
                        <input type="text" class="form-group-input" data-ppf-array="heroSpecs" data-idx="${idx}" data-prop="label" value="${escapeHtml(spec.label)}">
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="admin-card">
            <h3>Studio Photography &amp; Cloudflare R2 URLs</h3>
            <p class="admin-ppf-sub">Paste public HTTPS URLs (e.g. Cloudflare R2) or keep local studio photo paths. Leaving a URL blank displays the built-in SVG technical schematic.</p>
            <div class="admin-ppf-stack">
                ${slotKeys.map((slotKey) => {
                    const slot = draftConfig.mediaSlots[slotKey] || {};
                    const safePreview = sanitizeSafeUrl(slot.url || '', '');
                    const defaultUrl = DEFAULT_PPF_STUDIO_CONFIG.mediaSlots[slotKey]?.url || '';
                    return `
                        <div class="admin-ppf-media-row">
                            <div class="admin-ppf-media-thumb">
                                ${safePreview ? `<img src="${escapeHtml(safePreview)}" alt="${escapeHtml(slot.alt || slotKey)}" referrerpolicy="no-referrer" onerror="this.style.display='none'">` : '<span>SVG Schematic</span>'}
                            </div>
                            <div class="admin-ppf-media-fields">
                                <div class="admin-ppf-item-top">
                                    <strong>${escapeHtml(slotKey)}</strong>
                                    <button type="button" class="admin-btn-sm admin-ppf-restore-media" data-slot-key="${escapeHtml(slotKey)}" data-default-url="${escapeHtml(defaultUrl)}">Restore Default</button>
                                </div>
                                <div class="admin-form-grid">
                                    <div class="form-group"><label>Image URL</label><input type="text" class="form-group-input" data-ppf-field="mediaSlots.${slotKey}.url" value="${escapeHtml(slot.url || '')}"></div>
                                    <div class="form-group"><label>Alt Text</label><input type="text" class="form-group-input" data-ppf-field="mediaSlots.${slotKey}.alt" value="${escapeHtml(slot.alt || '')}"></div>
                                    <div class="form-group"><label>Fallback Title</label><input type="text" class="form-group-input" data-ppf-field="mediaSlots.${slotKey}.slotTitle" value="${escapeHtml(slot.slotTitle || '')}"></div>
                                    <div class="form-group"><label>Fallback Hint</label><input type="text" class="form-group-input" data-ppf-field="mediaSlots.${slotKey}.slotHint" value="${escapeHtml(slot.slotHint || '')}"></div>
                                </div>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>

        <div class="admin-card">
            <h3>Technology Showcase Trio Cards</h3>
            <div class="admin-ppf-stack">
                ${['ppf', 'graphene', 'ceramic'].map((techKey) => {
                    const card = draftConfig.showcaseCards[techKey];
                    return `
                        <div class="admin-ppf-item-box">
                            <strong>${techKey.toUpperCase()} Card</strong>
                            <div class="admin-form-grid" style="margin-top:8px">
                                <div class="form-group"><label>Meta Tagline</label><input type="text" class="form-group-input" data-ppf-field="showcaseCards.${techKey}.meta" value="${escapeHtml(card.meta)}"></div>
                                <div class="form-group"><label>Card Title</label><input type="text" class="form-group-input" data-ppf-field="showcaseCards.${techKey}.title" value="${escapeHtml(card.title)}"></div>
                            </div>
                            <div class="form-group" style="margin-top:8px"><label>Card Description</label><textarea class="form-group-input" rows="2" data-ppf-field="showcaseCards.${techKey}.desc">${escapeHtml(card.desc)}</textarea></div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>

        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>PPF vs. Graphene vs. Ceramic Matrix (${cmp.rows.length} rows)</h3>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-cmp-btn"><i class="fas fa-plus"></i> Add Row</button>
            </div>
            <div class="admin-form-grid" style="margin-bottom:14px">
                <div class="form-group"><label>Section Kicker</label><input type="text" class="form-group-input" data-ppf-field="comparisonSection.kicker" value="${escapeHtml(cmp.kicker)}"></div>
                <div class="form-group"><label>Section Title</label><input type="text" class="form-group-input" data-ppf-field="comparisonSection.title" value="${escapeHtml(cmp.title)}"></div>
            </div>
            <div class="form-group" style="margin-bottom:14px"><label>Section Subtitle</label><input type="text" class="form-group-input" data-ppf-field="comparisonSection.subtitle" value="${escapeHtml(cmp.subtitle)}"></div>
            <div class="admin-ppf-stack">
                ${cmp.rows.map((row, idx) => `
                    <div class="admin-ppf-item-box">
                        <div class="admin-ppf-item-top">
                            <strong>Row #${idx + 1}</strong>
                            ${cmp.rows.length > 1 ? `<button type="button" class="admin-btn-sm danger admin-ppf-remove-item" data-remove-array="comparisonRows" data-idx="${idx}">Remove</button>` : ''}
                        </div>
                        <div class="admin-form-grid">
                            <div class="form-group"><label>Criterion *</label><input type="text" class="form-group-input" data-ppf-array="comparisonRows" data-idx="${idx}" data-prop="metric" value="${escapeHtml(row.metric)}"></div>
                            <div class="form-group"><label>TPU PPF</label><input type="text" class="form-group-input" data-ppf-array="comparisonRows" data-idx="${idx}" data-prop="ppf" value="${escapeHtml(row.ppf)}"></div>
                            <div class="form-group"><label>10H Graphene</label><input type="text" class="form-group-input" data-ppf-array="comparisonRows" data-idx="${idx}" data-prop="graphene" value="${escapeHtml(row.graphene)}"></div>
                            <div class="form-group"><label>9H Ceramic</label><input type="text" class="form-group-input" data-ppf-array="comparisonRows" data-idx="${idx}" data-prop="ceramic" value="${escapeHtml(row.ceramic)}"></div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>Application Workflow &amp; Warranty Commitments</h3>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-step-btn"><i class="fas fa-plus"></i> Add Stage</button>
            </div>
            <div class="admin-form-grid" style="margin-bottom:14px">
                <div class="form-group"><label>Section Kicker</label><input type="text" class="form-group-input" data-ppf-field="workflowSection.kicker" value="${escapeHtml(wf.kicker)}"></div>
                <div class="form-group"><label>Section Title</label><input type="text" class="form-group-input" data-ppf-field="workflowSection.title" value="${escapeHtml(wf.title)}"></div>
                <div class="form-group"><label>Warranty Card Heading</label><input type="text" class="form-group-input" data-ppf-field="workflowSection.warrantyCardTitle" value="${escapeHtml(wf.warrantyCardTitle)}"></div>
            </div>
            <div class="form-group" style="margin-bottom:14px"><label>Section Subtitle</label><textarea class="form-group-input" rows="2" data-ppf-field="workflowSection.subtitle">${escapeHtml(wf.subtitle)}</textarea></div>
            <div class="form-group" style="margin-bottom:16px">
                <label>Warranty Bullets (one per line)</label>
                <textarea class="form-group-input" rows="3" id="admin-ppf-warranty-bullets">${escapeHtml((wf.warrantyBullets || []).join('\n'))}</textarea>
            </div>
            <div class="admin-ppf-stack">
                ${draftConfig.workflowSteps.map((step, idx) => `
                    <div class="admin-ppf-item-box">
                        <div class="admin-ppf-item-top">
                            <strong>Stage #${idx + 1}</strong>
                            ${draftConfig.workflowSteps.length > 1 ? `<button type="button" class="admin-btn-sm danger admin-ppf-remove-item" data-remove-array="workflowSteps" data-idx="${idx}">Remove</button>` : ''}
                        </div>
                        <div class="admin-form-grid">
                            <div class="form-group" style="max-width:110px"><label>Badge</label><input type="text" class="form-group-input" data-ppf-array="workflowSteps" data-idx="${idx}" data-prop="step" value="${escapeHtml(step.step)}"></div>
                            <div class="form-group"><label>Stage Title</label><input type="text" class="form-group-input" data-ppf-array="workflowSteps" data-idx="${idx}" data-prop="title" value="${escapeHtml(step.title)}"></div>
                        </div>
                        <div class="form-group" style="margin-top:8px"><label>Stage Description</label><textarea class="form-group-input" rows="2" data-ppf-array="workflowSteps" data-idx="${idx}" data-prop="desc">${escapeHtml(step.desc)}</textarea></div>
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="admin-card">
            <h3>Bottom Conversion Banner CTA</h3>
            <div class="admin-form-grid">
                <div class="form-group"><label>Banner Kicker</label><input type="text" class="form-group-input" data-ppf-field="ctaBanner.kicker" value="${escapeHtml(cta.kicker)}"></div>
                <div class="form-group"><label>Banner Title</label><input type="text" class="form-group-input" data-ppf-field="ctaBanner.title" value="${escapeHtml(cta.title)}"></div>
                <div class="form-group"><label>Primary CTA Button</label><input type="text" class="form-group-input" data-ppf-field="ctaBanner.primaryBtnLabel" value="${escapeHtml(cta.primaryBtnLabel)}"></div>
                <div class="form-group"><label>Secondary Outline Link Label</label><input type="text" class="form-group-input" data-ppf-field="ctaBanner.secondaryBtnLabel" value="${escapeHtml(cta.secondaryBtnLabel)}"></div>
            </div>
            <div class="form-group" style="margin-top:12px"><label>Banner Subtitle</label><textarea class="form-group-input" rows="2" data-ppf-field="ctaBanner.subtitle">${escapeHtml(cta.subtitle)}</textarea></div>
        </div>
    `;
};

const renderStudioWorkspaceHtml = () => {
    const updatedLabel = isCustomSaved
        ? `Custom Neon configuration active${lastUpdatedAt ? ` · Saved ${new Date(lastUpdatedAt).toLocaleString('en-IN')}` : ''}`
        : 'Using built-in studio defaults (not yet customized in Neon)';

    let tabBody = '';
    if (activeStudioSubTab === 'packages') tabBody = renderLivePackagesTabHtml();
    else if (activeStudioSubTab === 'coverage') tabBody = renderCoverageAndSpecsTabHtml();
    else if (activeStudioSubTab === 'contents') tabBody = renderContentsAndMediaTabHtml();
    else tabBody = renderTiersAndBuilderTabHtml();

    const showConfigActions = activeStudioSubTab !== 'packages';

    return `
        <div class="admin-card admin-ppf-toolbar-card">
            <div class="admin-ppf-toolbar-top">
                <div>
                    <h3 style="margin-bottom:4px">PPF, Ceramic &amp; Graphene Manager</h3>
                    <p class="admin-ppf-sub" style="margin:0">${escapeHtml(updatedLabel)}</p>
                </div>
                <div class="admin-ppf-toolbar-actions">
                    <a href="/services/ppf-ceramic-graphene" target="_blank" rel="noopener noreferrer" class="admin-btn-sm">
                        <i class="fas fa-external-link-alt"></i> Preview Live Page
                    </a>
                    ${showConfigActions ? `
                        <button type="button" class="admin-btn-sm danger" id="admin-ppf-reset-btn">
                            <i class="fas fa-rotate-left"></i> Reset Config
                        </button>
                        <button type="button" class="auth-btn" id="admin-ppf-save-btn" style="width:auto;min-width:200px">
                            <i class="fas fa-database"></i> Save Config to Neon
                        </button>
                    ` : ''}
                </div>
            </div>

            ${renderNeonStorageBanner()}

            <div class="admin-ppf-stats-row">
                <div class="admin-ppf-stat">
                    <strong class="ppf-tabular">${livePackages.length}</strong>
                    <span>Live Packages</span>
                </div>
                <div class="admin-ppf-stat">
                    <strong class="ppf-tabular">${draftConfig.quoteTiers.length}</strong>
                    <span>Pricing Tiers</span>
                </div>
                <div class="admin-ppf-stat">
                    <strong class="ppf-tabular">${Object.keys(draftConfig.coveragePlans).length}</strong>
                    <span>Coverage Plans</span>
                </div>
                <div class="admin-ppf-stat">
                    <strong class="ppf-tabular">${draftConfig.whatsappBuilder.packages.length}</strong>
                    <span>Builder Stacks</span>
                </div>
            </div>

            <div class="admin-ppf-subtabs" role="tablist" aria-label="PPF, Ceramic and Graphene management tabs">
                <button type="button" class="admin-ppf-subtab ${activeStudioSubTab === 'packages' ? 'is-active' : ''}" data-studio-subtab="packages">
                    <i class="fas fa-box-open"></i> Live Packages
                </button>
                <button type="button" class="admin-ppf-subtab ${activeStudioSubTab === 'tiers' ? 'is-active' : ''}" data-studio-subtab="tiers">
                    <i class="fas fa-tags"></i> Pricing Tiers &amp; Quote Builder
                </button>
                <button type="button" class="admin-ppf-subtab ${activeStudioSubTab === 'coverage' ? 'is-active' : ''}" data-studio-subtab="coverage">
                    <i class="fas fa-car-side"></i> Coverage Plans &amp; Specs
                </button>
                <button type="button" class="admin-ppf-subtab ${activeStudioSubTab === 'contents' ? 'is-active' : ''}" data-studio-subtab="contents">
                    <i class="fas fa-table-list"></i> Comparison, Workflow &amp; Media
                </button>
            </div>
            ${statusMessage ? `<p class="admin-ppf-msg success">${escapeHtml(statusMessage)}</p>` : ''}
            ${statusError ? `<p class="admin-ppf-msg error">${escapeHtml(statusError)}</p>` : ''}
        </div>
        ${tabBody}
    `;
};

const refreshWorkspaceDom = () => {
    const area = document.getElementById('admin-ppf-studio-area');
    if (area) area.innerHTML = renderStudioWorkspaceHtml();
};

const setNestedField = (obj, pathStr, value) => {
    const parts = pathStr.split('.');
    let cursor = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        const key = parts[i];
        if (!cursor[key] || typeof cursor[key] !== 'object') cursor[key] = {};
        cursor = cursor[key];
    }
    cursor[parts[parts.length - 1]] = value;
};

const handleFieldChangeOrInput = (target) => {
    if (!target) return;

    // 1. Live package editor form inputs
    if (pkgDraft && target.dataset.pkgField) {
        const field = target.dataset.pkgField;
        pkgDraft[field] = target.value;
        return;
    }
    if (pkgDraft && target.dataset.pkgSizePrice) {
        pkgDraft.sizePricing[target.dataset.pkgSizePrice] = target.value;
        return;
    }
    if (pkgDraft && target.dataset.pkgSizeMrp) {
        pkgDraft.mrp[target.dataset.pkgSizeMrp] = target.value;
        return;
    }

    // 2. Coverage plan panel checkboxes
    if (target.classList.contains('admin-ppf-plan-zone-cb')) {
        const planKey = target.dataset.planKey;
        const plan = draftConfig.coveragePlans[planKey];
        if (!plan) return;
        const current = new Set(Array.isArray(plan.panelZones) ? plan.panelZones : []);
        if (target.checked) current.add(target.value);
        else if (current.size > 1) current.delete(target.value);
        else {
            target.checked = true;
            showNotification('Each coverage plan must include at least one body panel.', 'info');
            return;
        }
        const updated = COVERAGE_PANEL_KEYS.filter((k) => current.has(k));
        plan.panelZones = updated;
        plan.activeZones = [...updated];
        refreshWorkspaceDom();
        return;
    }

    // 3. Warranty bullets textarea
    if (target.id === 'admin-ppf-warranty-bullets') {
        draftConfig.workflowSection.warrantyBullets = String(target.value || '')
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean);
        return;
    }

    // 4. Nested config fields
    const fieldPath = target.dataset.ppfField;
    if (fieldPath) {
        let val = target.type === 'checkbox' ? Boolean(target.checked) : target.value;
        if (target.type === 'number') {
            const parsed = Number(target.value);
            val = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
        }
        setNestedField(draftConfig, fieldPath, val);
        return;
    }

    // 5. Array items inside config
    const arrKind = target.dataset.ppfArray;
    if (!arrKind) return;
    const idx = Number(target.dataset.idx);
    if (!Number.isInteger(idx) || idx < 0) return;

    const priceSize = target.dataset.priceSize;
    const priceSpec = target.dataset.priceSpec;
    if (priceSize && priceSpec) {
        const list = arrKind === 'packages' ? draftConfig.whatsappBuilder.packages : draftConfig.quoteTiers;
        const item = list[idx];
        if (!item) return;
        const numVal = Math.max(0, Math.round(Number(target.value) || 0));
        if (priceSpec === 'flat') {
            item.prices[priceSize] = numVal;
        } else {
            if (!item.prices[priceSize] || typeof item.prices[priceSize] !== 'object') {
                item.prices[priceSize] = { 'tpu-190': numVal, 'tpu-215': numVal };
            }
            item.prices[priceSize][priceSpec] = numVal;
        }
        return;
    }

    const prop = target.dataset.prop;
    if (!prop) return;
    let targetList = null;
    if (arrKind === 'packages') targetList = draftConfig.whatsappBuilder.packages;
    else if (arrKind === 'finishes') targetList = draftConfig.whatsappBuilder.finishes;
    else if (arrKind === 'addons') targetList = draftConfig.whatsappBuilder.addons;
    else if (arrKind === 'quoteTiers') targetList = draftConfig.quoteTiers;
    else if (arrKind === 'comparisonRows') targetList = draftConfig.comparisonSection.rows;
    else if (arrKind === 'workflowSteps') targetList = draftConfig.workflowSteps;
    else if (arrKind === 'heroSpecs') targetList = draftConfig.hero.specs;

    const item = targetList?.[idx];
    if (!item) return;

    if (arrKind === 'quoteTiers' && prop === 'tech') {
        const nextTech = ['ppf', 'graphene', 'ceramic'].includes(target.value) ? target.value : 'ppf';
        if (item.tech !== nextTech) {
            const wasPpf = item.tech === 'ppf';
            item.tech = nextTech;
            const nowPpf = nextTech === 'ppf';
            if (wasPpf !== nowPpf) {
                for (const sz of ['hatchback', 'sedan', 'suv']) {
                    const cur = item.prices[sz];
                    if (nowPpf) {
                        const flat = typeof cur === 'object' ? Number(cur['tpu-190'] || 15000) : Number(cur || 15000);
                        item.prices[sz] = { 'tpu-190': flat, 'tpu-215': Math.round(flat * 1.18) };
                    } else {
                        const val = typeof cur === 'object' ? Number(cur['tpu-190'] || 15000) : Number(cur || 15000);
                        item.prices[sz] = val;
                    }
                }
                refreshWorkspaceDom();
            }
        }
        return;
    }

    if (arrKind === 'quoteTiers' && prop === 'catalogKeywords') {
        item.catalogKeywords = String(target.value || '')
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean);
        return;
    }

    if (arrKind === 'packages' && prop === 'usesTpuFinish') {
        const nextTpu = target.value === 'true';
        if (item.usesTpuFinish !== nextTpu) {
            item.usesTpuFinish = nextTpu;
            for (const sz of ['hatchback', 'sedan', 'suv']) {
                const cur = item.prices[sz];
                if (nextTpu) {
                    const flat = typeof cur === 'object' ? Number(cur['tpu-190'] || 15000) : Number(cur || 15000);
                    item.prices[sz] = { 'tpu-190': flat, 'tpu-215': Math.round(flat * 1.18) };
                } else {
                    const val = typeof cur === 'object' ? Number(cur['tpu-190'] || 15000) : Number(cur || 15000);
                    item.prices[sz] = val;
                }
            }
            refreshWorkspaceDom();
        }
        return;
    }

    if (target.type === 'checkbox') {
        setNestedField(item, prop, Boolean(target.checked));
    } else if (target.type === 'number') {
        setNestedField(item, prop, Math.max(0, Math.round(Number(target.value) || 0)));
    } else {
        setNestedField(item, prop, target.value);
    }
};

const handleSaveLivePackage = async (saveBtn) => {
    if (!pkgDraft) return;
    pkgFormError = '';
    pkgFormSuccess = '';

    const title = String(pkgDraft.title || '').trim();
    if (!title) {
        pkgFormError = 'Package title is required.';
        refreshWorkspaceDom();
        return;
    }
    const id = editingPkgId || slugifyKey(pkgDraft.id || title, 'ppf-pkg');

    const sizePricing = {};
    const mrp = {};
    for (const tag of CAR_SIZE_TAGS) {
        const pRaw = String(pkgDraft.sizePricing[tag] ?? '').trim();
        const mRaw = String(pkgDraft.mrp[tag] ?? '').trim();
        if (pRaw !== '') {
            const pNum = Math.round(Number(pRaw));
            if (Number.isFinite(pNum) && pNum >= 0) sizePricing[tag] = pNum;
        }
        if (mRaw !== '') {
            const mNum = Math.round(Number(mRaw));
            if (Number.isFinite(mNum) && mNum >= 0) mrp[tag] = mNum;
        }
    }

    const primaryImg = sanitizeSafeUrl(pkgDraft.primaryImageUrl || '', '');
    const galleryUrls = String(pkgDraft.galleryText || '')
        .split(/[\n,]+/)
        .map((u) => sanitizeSafeUrl(u.trim(), ''))
        .filter(Boolean);
    const imageUrls = primaryImg ? [primaryImg] : (galleryUrls.length > 0 ? [galleryUrls[0]] : []);

    const featureLines = String(pkgDraft.featuresText || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

    const techDisplayMap = {
        ppf: 'TPU PPF',
        graphene: '10H Graphene',
        ceramic: '9H Ceramic',
    };
    const specifications = {
        'Protection Type': techDisplayMap[pkgDraft.tech] || 'TPU PPF',
    };
    if (String(pkgDraft.warranty || '').trim()) specifications['Warranty'] = String(pkgDraft.warranty).trim();
    if (String(pkgDraft.thickness || '').trim()) specifications['Thickness / Gauge'] = String(pkgDraft.thickness).trim();
    if (String(pkgDraft.finish || '').trim()) specifications['Finish'] = String(pkgDraft.finish).trim();

    const payload = {
        id,
        segment: PPF_SEGMENT,
        title,
        tagline: String(pkgDraft.tagline || '').trim(),
        description: String(pkgDraft.description || '').trim(),
        estimatedTime: String(pkgDraft.estimatedTime || '').trim(),
        promoText: String(pkgDraft.promoText || '').trim(),
        price: sizePricing.hatchback !== undefined ? String(sizePricing.hatchback) : null,
        sizePricing,
        mrp,
        imageUrls,
        galleryUrls,
        features: featureLines,
        includedFeatures: featureLines.map((name) => ({ name })),
        specifications,
        addons: [],
        isAddon: false,
    };

    setButtonLoadingState(saveBtn, true);
    const res = await api.savePpfPackage(payload);
    setButtonLoadingState(saveBtn, false);

    if (res.success) {
        await refreshLivePackages();
        editingPkgId = null;
        showPkgForm = false;
        pkgDraft = null;
        statusMessage = `Package "${title}" saved permanently in Neon PostgreSQL.`;
        statusError = '';
        showNotification(`Saved "${title}" to Neon.`, 'success');
    } else if (res.errorCode === 'NEON_DATABASE_NOT_CONFIGURED') {
        ppfStorageMode = 'unconfigured';
        pkgFormError = res.message || 'Neon PostgreSQL is not configured (missing DATABASE_URL). Add DATABASE_URL in Secrets or .env.local to save packages permanently.';
    } else {
        pkgFormError = res.message || 'Could not save package to Neon.';
    }
    refreshWorkspaceDom();
};

const refreshLivePackages = async () => {
    try {
        const allServices = await api.fetchAllServices();
        livePackages = (Array.isArray(allServices) ? allServices : []).filter(isPpfServiceRecord);
    } catch {
        // Keep cached list
    }
};

export const setPpfStudioStorageMode = (mode) => {
    ppfStorageMode = mode || 'unknown';
    refreshWorkspaceDom();
};

export const renderPpfStudioSection = () => `
    <div id="admin-ppf-studio-area">${renderStudioWorkspaceHtml()}</div>
`;

export const loadPpfStudioData = async () => {
    const [cfgRes, allServices] = await Promise.all([
        api.fetchPpfStudioConfig(),
        api.fetchAllServices().catch(() => []),
    ]);
    draftConfig = cloneDraft(cfgRes?.config || DEFAULT_PPF_STUDIO_CONFIG);
    isCustomSaved = Boolean(cfgRes?.isCustom);
    lastUpdatedAt = cfgRes?.updatedAt || null;
    if (cfgRes?.storage) ppfStorageMode = cfgRes.storage;
    livePackages = (Array.isArray(allServices) ? allServices : []).filter(isPpfServiceRecord);
    statusMessage = '';
    statusError = '';
    refreshWorkspaceDom();
};

export const bindPpfStudioListeners = (container) => {
    container.addEventListener('input', (e) => {
        if (!e.target.closest('#admin-ppf-studio-area')) return;
        handleFieldChangeOrInput(e.target);
    });

    container.addEventListener('change', (e) => {
        if (!e.target.closest('#admin-ppf-studio-area')) return;
        handleFieldChangeOrInput(e.target);
    });

    container.addEventListener('click', async (e) => {
        if (!e.target.closest('#admin-ppf-studio-area')) return;

        const subtabBtn = e.target.closest('[data-studio-subtab]');
        if (subtabBtn) {
            activeStudioSubTab = subtabBtn.dataset.studioSubtab || 'packages';
            statusMessage = '';
            statusError = '';
            refreshWorkspaceDom();
            return;
        }

        // ── Live Packages CRUD ─────────────────────────────────────────
        const filterBtn = e.target.closest('[data-pkg-filter-tech]');
        if (filterBtn) {
            packageFilterTech = filterBtn.dataset.pkgFilterTech || 'all';
            refreshWorkspaceDom();
            return;
        }

        if (e.target.closest('#admin-ppf-new-pkg-btn')) {
            editingPkgId = null;
            pkgDraft = buildEmptyPkgDraft();
            pkgFormError = '';
            pkgFormSuccess = '';
            showPkgForm = true;
            refreshWorkspaceDom();
            document.getElementById('admin-ppf-pkg-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }

        if (e.target.closest('#admin-ppf-cancel-pkg-btn') || e.target.closest('#admin-ppf-cancel-pkg-btn-2')) {
            editingPkgId = null;
            pkgDraft = null;
            pkgFormError = '';
            pkgFormSuccess = '';
            showPkgForm = false;
            refreshWorkspaceDom();
            return;
        }

        const editPkgBtn = e.target.closest('.admin-ppf-edit-pkg-btn');
        if (editPkgBtn) {
            const svc = livePackages.find((s) => s.id === editPkgBtn.dataset.pkgId);
            if (!svc) return;
            editingPkgId = svc.id;
            pkgDraft = pkgDraftFromService(svc);
            pkgFormError = '';
            pkgFormSuccess = '';
            showPkgForm = true;
            refreshWorkspaceDom();
            document.getElementById('admin-ppf-pkg-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }

        const dupPkgBtn = e.target.closest('.admin-ppf-dup-pkg-btn');
        if (dupPkgBtn) {
            const svc = livePackages.find((s) => s.id === dupPkgBtn.dataset.pkgId);
            if (!svc) return;
            editingPkgId = null;
            pkgDraft = pkgDraftFromService(svc);
            pkgDraft.id = `${slugifyKey(svc.id, 'ppf-pkg')}-copy`;
            pkgDraft.title = `${svc.title} (Copy)`;
            pkgFormError = '';
            pkgFormSuccess = '';
            showPkgForm = true;
            refreshWorkspaceDom();
            document.getElementById('admin-ppf-pkg-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }

        const delPkgBtn = e.target.closest('.admin-ppf-del-pkg-btn');
        if (delPkgBtn) {
            const svc = livePackages.find((s) => s.id === delPkgBtn.dataset.pkgId);
            if (!svc || !confirm(`Permanently delete "${svc.title}" from Neon PostgreSQL?`)) return;
            const res = await api.deletePpfPackage(svc.id);
            if (res.success) {
                await refreshLivePackages();
                statusMessage = `Deleted "${svc.title}" from Neon PostgreSQL.`;
                statusError = '';
                showNotification('Package deleted from Neon.', 'success');
            } else if (res.errorCode === 'NEON_DATABASE_NOT_CONFIGURED') {
                ppfStorageMode = 'unconfigured';
                statusError = res.message || 'Neon PostgreSQL is not configured (missing DATABASE_URL).';
            } else {
                statusError = res.message || 'Could not delete package from Neon.';
            }
            refreshWorkspaceDom();
            return;
        }

        const savePkgBtn = e.target.closest('#admin-ppf-save-pkg-btn');
        if (savePkgBtn) {
            await handleSaveLivePackage(savePkgBtn);
            return;
        }

        // ── Config Builders (Tiers / Coverage / Workflow / Media) ───────
        const restoreBtn = e.target.closest('.admin-ppf-restore-media');
        if (restoreBtn) {
            const slotKey = restoreBtn.dataset.slotKey;
            const defaultSlot = DEFAULT_PPF_STUDIO_CONFIG.mediaSlots[slotKey];
            if (slotKey && defaultSlot) {
                draftConfig.mediaSlots[slotKey] = { ...defaultSlot };
                refreshWorkspaceDom();
            }
            return;
        }

        if (e.target.closest('#admin-ppf-add-tier-btn')) {
            const n = draftConfig.quoteTiers.length + 1;
            draftConfig.quoteTiers.push({
                id: slugifyKey(`tier-${n}`),
                tech: 'ppf',
                title: `New Protection Tier ${n}`,
                coverage: 'Custom panel coverage',
                turnaround: '1–2 Days Studio Bay',
                warranty: '5 Yr Warranty',
                prices: {
                    hatchback: { 'tpu-190': 19000, 'tpu-215': 23000 },
                    sedan: { 'tpu-190': 22000, 'tpu-215': 27000 },
                    suv: { 'tpu-190': 26000, 'tpu-215': 31500 },
                },
                catalogKeywords: ['ppf'],
            });
            refreshWorkspaceDom();
            return;
        }

        if (e.target.closest('#admin-ppf-add-pkg-btn')) {
            const n = draftConfig.whatsappBuilder.packages.length + 1;
            draftConfig.whatsappBuilder.packages.push({
                key: slugifyKey(`custom-pack-${n}`),
                label: `Custom Protection Pack ${n}`,
                subtitle: 'Tailored panel film & coating stack',
                usesTpuFinish: true,
                isFullPpf: false,
                warranty: '5 Yr Warranty',
                turnaround: '1–2 Days Studio Bay',
                prices: {
                    hatchback: { 'tpu-190': 19500, 'tpu-215': 23500 },
                    sedan: { 'tpu-190': 22500, 'tpu-215': 27500 },
                    suv: { 'tpu-190': 26500, 'tpu-215': 32000 },
                },
            });
            refreshWorkspaceDom();
            return;
        }

        if (e.target.closest('#admin-ppf-add-finish-btn')) {
            const n = draftConfig.whatsappBuilder.finishes.length + 1;
            draftConfig.whatsappBuilder.finishes.push({
                key: slugifyKey(`finish-${n}`),
                label: `Custom TPU Finish ${n}`,
                specKey: 'tpu-215',
                stealthSurcharge: { front: 0, full: 0 },
            });
            refreshWorkspaceDom();
            return;
        }

        if (e.target.closest('#admin-ppf-add-addon-btn')) {
            const n = draftConfig.whatsappBuilder.addons.length + 1;
            draftConfig.whatsappBuilder.addons.push({
                id: slugifyKey(`custom-addon-${n}`),
                label: `Custom Add-On ${n}`,
                price: 1500,
                defaultSelected: false,
                freeOnFullPpf: false,
            });
            refreshWorkspaceDom();
            return;
        }

        if (e.target.closest('#admin-ppf-add-plan-btn')) {
            const count = Object.keys(draftConfig.coveragePlans).length + 1;
            const key = slugifyKey(`custom-zone-${count}-${Date.now().toString().slice(-3)}`);
            draftConfig.coveragePlans[key] = {
                label: `Custom Coverage Plan ${count}`,
                subtitle: 'Targeted high-exposure panel shield',
                summary: 'Explain which panels are wrapped or coated and why this tier suits specific driving routes.',
                recommendedMaterial: '215 µm Pro TPU Film',
                panelZones: ['bumper', 'hood'],
                activeZones: ['bumper', 'hood'],
            };
            refreshWorkspaceDom();
            return;
        }

        const removePlanBtn = e.target.closest('.admin-ppf-remove-plan');
        if (removePlanBtn) {
            const key = removePlanBtn.dataset.planKey;
            if (key && Object.keys(draftConfig.coveragePlans).length > 1) {
                delete draftConfig.coveragePlans[key];
                refreshWorkspaceDom();
            }
            return;
        }

        if (e.target.closest('#admin-ppf-add-cmp-btn')) {
            draftConfig.comparisonSection.rows.push({
                metric: 'New Comparison Metric',
                ppf: 'Included with TPU PPF',
                graphene: 'Included with 10H Graphene',
                ceramic: 'Included with 9H Ceramic',
            });
            refreshWorkspaceDom();
            return;
        }

        if (e.target.closest('#admin-ppf-add-step-btn')) {
            const n = draftConfig.workflowSteps.length + 1;
            const badge = String(n).padStart(2, '0');
            draftConfig.workflowSteps.push({
                step: badge,
                title: `${badge}. New Studio Stage`,
                desc: 'Describe the inspection, prep, application, or curing step.',
            });
            refreshWorkspaceDom();
            return;
        }

        const removeBtn = e.target.closest('.admin-ppf-remove-item');
        if (removeBtn) {
            const arrKind = removeBtn.dataset.removeArray;
            const idx = Number(removeBtn.dataset.idx);
            if (!Number.isInteger(idx)) return;
            if (arrKind === 'packages' && draftConfig.whatsappBuilder.packages.length > 1) {
                draftConfig.whatsappBuilder.packages.splice(idx, 1);
            } else if (arrKind === 'finishes' && draftConfig.whatsappBuilder.finishes.length > 1) {
                draftConfig.whatsappBuilder.finishes.splice(idx, 1);
            } else if (arrKind === 'quoteTiers' && draftConfig.quoteTiers.length > 1) {
                draftConfig.quoteTiers.splice(idx, 1);
            } else if (arrKind === 'addons') {
                draftConfig.whatsappBuilder.addons.splice(idx, 1);
            } else if (arrKind === 'comparisonRows' && draftConfig.comparisonSection.rows.length > 1) {
                draftConfig.comparisonSection.rows.splice(idx, 1);
            } else if (arrKind === 'workflowSteps' && draftConfig.workflowSteps.length > 1) {
                draftConfig.workflowSteps.splice(idx, 1);
            }
            refreshWorkspaceDom();
            return;
        }

        const saveBtn = e.target.closest('#admin-ppf-save-btn');
        if (saveBtn) {
            statusMessage = '';
            statusError = '';
            setButtonLoadingState(saveBtn, true);
            const normalized = normalizePpfStudioConfig(draftConfig);
            const res = await api.savePpfStudioConfig(normalized);
            setButtonLoadingState(saveBtn, false);
            if (res.success && res.data?.config) {
                draftConfig = cloneDraft(res.data.config);
                isCustomSaved = true;
                ppfStorageMode = res.data.storage || 'neon';
                lastUpdatedAt = res.data.updatedAt || new Date().toISOString();
                statusMessage = 'All pricing tiers, coverage plans, specs & studio content saved permanently in Neon PostgreSQL.';
                showNotification('Saved PPF, Ceramic & Graphene config to Neon.', 'success');
            } else if (res.errorCode === 'NEON_DATABASE_NOT_CONFIGURED') {
                ppfStorageMode = 'unconfigured';
                statusError = res.message || 'Neon PostgreSQL is not configured (missing DATABASE_URL). Add DATABASE_URL to Secrets or .env.local to save permanently.';
            } else {
                statusError = res.message || 'Could not save PPF Studio settings. Check your admin login or database connection.';
            }
            refreshWorkspaceDom();
            return;
        }

        const resetBtn = e.target.closest('#admin-ppf-reset-btn');
        if (resetBtn) {
            if (!confirm('Reset all pricing tiers, coverage plans, media URLs, and WhatsApp Builder settings in Neon back to built-in defaults?')) {
                return;
            }
            statusMessage = '';
            statusError = '';
            setButtonLoadingState(resetBtn, true);
            const res = await api.resetPpfStudioConfig();
            setButtonLoadingState(resetBtn, false);
            if (res.success) {
                draftConfig = cloneDraft(res.data?.config || DEFAULT_PPF_STUDIO_CONFIG);
                isCustomSaved = false;
                ppfStorageMode = res.data?.storage || 'neon';
                lastUpdatedAt = null;
                statusMessage = 'Reset PPF, Ceramic & Graphene configuration to defaults in Neon PostgreSQL.';
                showNotification('PPF Studio reset to defaults.', 'success');
            } else if (res.errorCode === 'NEON_DATABASE_NOT_CONFIGURED') {
                ppfStorageMode = 'unconfigured';
                statusError = res.message || 'Neon PostgreSQL is not configured (missing DATABASE_URL).';
            } else {
                statusError = res.message || 'Failed to reset configuration.';
            }
            refreshWorkspaceDom();
        }
    });
};
