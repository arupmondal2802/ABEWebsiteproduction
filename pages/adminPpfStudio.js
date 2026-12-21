import { setButtonLoadingState } from '../dom-helpers.js';
import { escapeHtml, showNotification } from '../lib/utils.js';
import { DEFAULT_PPF_STUDIO_CONFIG, normalizePpfStudioConfig } from '../lib/ppfStudioConfig.js';
import { PPF_MEDIA_SLOTS } from '../lib/ppfMediaConfig.js';
import * as api from '../api.js';

let activeStudioSubTab = 'builder'; // 'builder' | 'media' | 'contents'
let draftConfig = normalizePpfStudioConfig(null);
let isCustomSaved = false;
let lastUpdatedAt = null;
let statusMessage = '';
let statusError = '';

const cloneDraft = (cfg) => normalizePpfStudioConfig(JSON.parse(JSON.stringify(cfg || DEFAULT_PPF_STUDIO_CONFIG)));

const slugifyKey = (val, fallback = 'item') => {
    const cleaned = String(val || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return cleaned || `${fallback}-${Date.now()}`;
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

const renderBuilderTabHtml = () => {
    const wb = draftConfig.whatsappBuilder;
    return `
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
                    <h3>Custom Builder Protection Packages (${wb.packages.length})</h3>
                    <p class="admin-ppf-sub">Customize package names, warranties, turnarounds, and exact Hatchback / Sedan / SUV pricing used in live quote &amp; WhatsApp messages.</p>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-pkg-btn"><i class="fas fa-plus"></i> Add Package</button>
            </div>
            <div class="admin-ppf-stack">
                ${wb.packages.map((pkg, idx) => `
                    <div class="admin-ppf-item-box" data-pkg-idx="${idx}">
                        <div class="admin-ppf-item-top">
                            <strong>#${idx + 1} · ${escapeHtml(pkg.label)}</strong>
                            ${wb.packages.length > 1 ? `<button type="button" class="admin-btn-sm danger admin-ppf-remove-item" data-remove-array="packages" data-idx="${idx}">Remove</button>` : ''}
                        </div>
                        <div class="admin-form-grid">
                            <div class="form-group">
                                <label>Package Name *</label>
                                <input type="text" class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="label" value="${escapeHtml(pkg.label)}">
                            </div>
                            <div class="form-group">
                                <label>Key / Slug</label>
                                <input type="text" class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="key" value="${escapeHtml(pkg.key)}">
                            </div>
                            <div class="form-group">
                                <label>Warranty Label</label>
                                <input type="text" class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="warranty" value="${escapeHtml(pkg.warranty)}">
                            </div>
                            <div class="form-group">
                                <label>Turnaround Time</label>
                                <input type="text" class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="turnaround" value="${escapeHtml(pkg.turnaround)}">
                            </div>
                            <div class="form-group">
                                <label>Pricing Mode</label>
                                <select class="form-group-input" data-ppf-array="packages" data-idx="${idx}" data-prop="usesTpuFinish">
                                    <option value="true" ${pkg.usesTpuFinish ? 'selected' : ''}>TPU PPF (uses 190 µm / 215 µm &amp; Stealth options)</option>
                                    <option value="false" ${!pkg.usesTpuFinish ? 'selected' : ''}>Flat Coating (Ceramic / Graphene per size)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Full-Body Wrap Rule</label>
                                <label class="day-checkbox" style="margin-top:6px">
                                    <input type="checkbox" data-ppf-array="packages" data-idx="${idx}" data-prop="isFullPpf" ${pkg.isFullPpf ? 'checked' : ''}>
                                    Applies full-body Stealth surcharge &amp; free Full-PPF add-ons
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
            <h3>TPU Finish Grades &amp; Satin Stealth Surcharges</h3>
            <div class="admin-ppf-stack">
                ${wb.finishes.map((fin, idx) => `
                    <div class="admin-ppf-item-box">
                        <div class="admin-form-grid">
                            <div class="form-group">
                                <label>Finish Label</label>
                                <input type="text" class="form-group-input" data-ppf-array="finishes" data-idx="${idx}" data-prop="label" value="${escapeHtml(fin.label)}">
                            </div>
                            <div class="form-group">
                                <label>Base Gauge Pricing Bucket</label>
                                <select class="form-group-input" data-ppf-array="finishes" data-idx="${idx}" data-prop="specKey">
                                    <option value="tpu-190" ${fin.specKey === 'tpu-190' ? 'selected' : ''}>190 µm Base Rate</option>
                                    <option value="tpu-215" ${fin.specKey === 'tpu-215' ? 'selected' : ''}>215 µm Base Rate</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Stealth Extra (Front/Hybrid) (₹)</label>
                                <input type="number" min="0" step="100" class="form-group-input" data-ppf-array="finishes" data-idx="${idx}" data-prop="stealthSurcharge.front" value="${Number(fin.stealthSurcharge?.front || 0)}">
                            </div>
                            <div class="form-group">
                                <label>Stealth Extra (Full-Body PPF) (₹)</label>
                                <input type="number" min="0" step="100" class="form-group-input" data-ppf-array="finishes" data-idx="${idx}" data-prop="stealthSurcharge.full" value="${Number(fin.stealthSurcharge?.full || 0)}">
                            </div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>Optional Add-On Upgrades (${wb.addons.length})</h3>
                    <p class="admin-ppf-sub">Configure add-ons customers can toggle inside the WhatsApp quote builder.</p>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-addon-btn"><i class="fas fa-plus"></i> Add Upgrade</button>
            </div>
            <div class="admin-ppf-stack">
                ${wb.addons.map((addon, idx) => `
                    <div class="admin-ppf-item-box">
                        <div class="admin-form-grid">
                            <div class="form-group">
                                <label>Add-On Label *</label>
                                <input type="text" class="form-group-input" data-ppf-array="addons" data-idx="${idx}" data-prop="label" value="${escapeHtml(addon.label)}">
                            </div>
                            <div class="form-group">
                                <label>Price (₹, 0 = FREE)</label>
                                <input type="number" min="0" step="100" class="form-group-input" data-ppf-array="addons" data-idx="${idx}" data-prop="price" value="${Number(addon.price || 0)}">
                            </div>
                            <div class="form-group">
                                <label>Options</label>
                                <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">
                                    <label class="day-checkbox"><input type="checkbox" data-ppf-array="addons" data-idx="${idx}" data-prop="defaultSelected" ${addon.defaultSelected ? 'checked' : ''}> Checked by default</label>
                                    <label class="day-checkbox"><input type="checkbox" data-ppf-array="addons" data-idx="${idx}" data-prop="freeOnFullPpf" ${addon.freeOnFullPpf ? 'checked' : ''}> Included free with Full-Body PPF</label>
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

        <div class="admin-card">
            <h3>Vehicle Body-Size Labels &amp; Instant Estimator Cards</h3>
            <div class="admin-form-grid" style="margin-bottom:18px">
                ${['hatchback', 'sedan', 'suv'].map((sizeKey) => `
                    <div class="form-group">
                        <label>${sizeKey.toUpperCase()} Display Label &amp; Examples</label>
                        <input type="text" class="form-group-input" style="margin-bottom:6px" data-ppf-field="vehicleSizes.${sizeKey}.label" value="${escapeHtml(draftConfig.vehicleSizes[sizeKey].label)}" placeholder="Label">
                        <input type="text" class="form-group-input" data-ppf-field="vehicleSizes.${sizeKey}.examples" value="${escapeHtml(draftConfig.vehicleSizes[sizeKey].examples)}" placeholder="Example models">
                    </div>
                `).join('')}
            </div>

            <div class="admin-ppf-stack">
                ${draftConfig.quoteTiers.map((tier, idx) => `
                    <div class="admin-ppf-item-box">
                        <div class="admin-ppf-item-top">
                            <strong>Estimator Card #${idx + 1}: ${escapeHtml(tier.title)}</strong>
                        </div>
                        <div class="admin-form-grid">
                            <div class="form-group">
                                <label>Card Title</label>
                                <input type="text" class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="title" value="${escapeHtml(tier.title)}">
                            </div>
                            <div class="form-group">
                                <label>Coverage Description</label>
                                <input type="text" class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="coverage" value="${escapeHtml(tier.coverage)}">
                            </div>
                            <div class="form-group">
                                <label>Warranty</label>
                                <input type="text" class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="warranty" value="${escapeHtml(tier.warranty)}">
                            </div>
                            <div class="form-group">
                                <label>Studio Turnaround</label>
                                <input type="text" class="form-group-input" data-ppf-array="quoteTiers" data-idx="${idx}" data-prop="turnaround" value="${escapeHtml(tier.turnaround)}">
                            </div>
                        </div>
                        ${renderPriceInputsForRow('quoteTiers', idx, tier.prices, tier.tech === 'ppf')}
                    </div>
                `).join('')}
            </div>
        </div>
    `;
};

const renderMediaAndHeroTabHtml = () => {
    const hero = draftConfig.hero;
    const cta = draftConfig.ctaBanner;
    const slotKeys = Object.keys(PPF_MEDIA_SLOTS);

    return `
        <div class="admin-card">
            <h3>Hero Section Copy &amp; Specifications</h3>
            <div class="admin-form-grid">
                <div class="form-group">
                    <label>Top Kicker / Location Tag</label>
                    <input type="text" class="form-group-input" data-ppf-field="hero.kicker" value="${escapeHtml(hero.kicker)}">
                </div>
                <div class="form-group">
                    <label>Main H1 Headline *</label>
                    <input type="text" class="form-group-input" data-ppf-field="hero.headline" value="${escapeHtml(hero.headline)}">
                </div>
                <div class="form-group">
                    <label>Primary Button Label</label>
                    <input type="text" class="form-group-input" data-ppf-field="hero.primaryCtaLabel" value="${escapeHtml(hero.primaryCtaLabel)}">
                </div>
                <div class="form-group">
                    <label>Secondary Button Label</label>
                    <input type="text" class="form-group-input" data-ppf-field="hero.secondaryCtaLabel" value="${escapeHtml(hero.secondaryCtaLabel)}">
                </div>
            </div>
            <div class="form-group" style="margin-top:12px">
                <label>Hero Lead Description</label>
                <textarea class="form-group-input" rows="3" data-ppf-field="hero.lead">${escapeHtml(hero.lead)}</textarea>
            </div>
            <div class="admin-form-grid" style="margin-top:12px">
                ${hero.specs.map((spec, idx) => `
                    <div class="form-group">
                        <label>Spec #${idx + 1} (Metric + Label)</label>
                        <input type="text" class="form-group-input" style="margin-bottom:6px" data-ppf-array="heroSpecs" data-idx="${idx}" data-prop="highlight" value="${escapeHtml(spec.highlight)}" placeholder="190–215 µm">
                        <input type="text" class="form-group-input" data-ppf-array="heroSpecs" data-idx="${idx}" data-prop="label" value="${escapeHtml(spec.label)}" placeholder="Aliphatic TPU">
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="admin-card">
            <h3>Studio Images &amp; Cloudflare R2 Media URLs</h3>
            <p class="admin-ppf-sub">Paste your public Cloudflare R2 URL (e.g. <code>https://pub-xxx.r2.dev/...jpg</code>) or keep the built-in studio photography paths. Leave URL empty to display the SVG technical schematic fallback.</p>
            <div class="admin-ppf-stack">
                ${slotKeys.map((slotKey) => {
                    const slot = draftConfig.mediaSlots[slotKey] || {};
                    const defaultUrl = DEFAULT_PPF_STUDIO_CONFIG.mediaSlots[slotKey]?.url || '';
                    return `
                        <div class="admin-ppf-media-row">
                            <div class="admin-ppf-media-thumb">
                                ${slot.url ? `<img src="${escapeHtml(slot.url)}" alt="${escapeHtml(slot.alt || slotKey)}" referrerpolicy="no-referrer" onerror="this.style.display='none'">` : '<span>SVG Schematic</span>'}
                            </div>
                            <div class="admin-ppf-media-fields">
                                <div class="admin-ppf-item-top">
                                    <strong>${escapeHtml(slotKey)}</strong>
                                    <button type="button" class="admin-btn-sm admin-ppf-restore-media" data-slot-key="${escapeHtml(slotKey)}" data-default-url="${escapeHtml(defaultUrl)}">Restore Default Image</button>
                                </div>
                                <div class="admin-form-grid">
                                    <div class="form-group">
                                        <label>Image URL (Cloudflare R2 or /images/...)</label>
                                        <input type="text" class="form-group-input" data-ppf-field="mediaSlots.${slotKey}.url" value="${escapeHtml(slot.url || '')}">
                                    </div>
                                    <div class="form-group">
                                        <label>Alt Text (SEO &amp; Accessibility)</label>
                                        <input type="text" class="form-group-input" data-ppf-field="mediaSlots.${slotKey}.alt" value="${escapeHtml(slot.alt || '')}">
                                    </div>
                                    <div class="form-group">
                                        <label>Fallback Caption Title</label>
                                        <input type="text" class="form-group-input" data-ppf-field="mediaSlots.${slotKey}.slotTitle" value="${escapeHtml(slot.slotTitle || '')}">
                                    </div>
                                    <div class="form-group">
                                        <label>Fallback Caption Hint</label>
                                        <input type="text" class="form-group-input" data-ppf-field="mediaSlots.${slotKey}.slotHint" value="${escapeHtml(slot.slotHint || '')}">
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>

        <div class="admin-card">
            <h3>Bottom Conversion Banner CTA</h3>
            <div class="admin-form-grid">
                <div class="form-group">
                    <label>Banner Kicker</label>
                    <input type="text" class="form-group-input" data-ppf-field="ctaBanner.kicker" value="${escapeHtml(cta.kicker)}">
                </div>
                <div class="form-group">
                    <label>Banner Title</label>
                    <input type="text" class="form-group-input" data-ppf-field="ctaBanner.title" value="${escapeHtml(cta.title)}">
                </div>
                <div class="form-group">
                    <label>Primary CTA Button</label>
                    <input type="text" class="form-group-input" data-ppf-field="ctaBanner.primaryBtnLabel" value="${escapeHtml(cta.primaryBtnLabel)}">
                </div>
                <div class="form-group">
                    <label>Secondary Outline Link Label</label>
                    <input type="text" class="form-group-input" data-ppf-field="ctaBanner.secondaryBtnLabel" value="${escapeHtml(cta.secondaryBtnLabel)}">
                </div>
            </div>
            <div class="form-group" style="margin-top:12px">
                <label>Banner Subtitle</label>
                <textarea class="form-group-input" rows="2" data-ppf-field="ctaBanner.subtitle">${escapeHtml(cta.subtitle)}</textarea>
            </div>
        </div>
    `;
};

const renderContentsTabHtml = () => {
    const cmp = draftConfig.comparisonSection;
    const cov = draftConfig.coverageSection;
    const wf = draftConfig.workflowSection;
    return `
        <div class="admin-card">
            <h3>Technology Showcase Trio Cards</h3>
            <div class="admin-ppf-stack">
                ${['ppf', 'graphene', 'ceramic'].map((techKey) => {
                    const card = draftConfig.showcaseCards[techKey];
                    return `
                        <div class="admin-ppf-item-box">
                            <strong>${techKey.toUpperCase()} Card</strong>
                            <div class="admin-form-grid" style="margin-top:8px">
                                <div class="form-group">
                                    <label>Meta Tagline</label>
                                    <input type="text" class="form-group-input" data-ppf-field="showcaseCards.${techKey}.meta" value="${escapeHtml(card.meta)}">
                                </div>
                                <div class="form-group">
                                    <label>Card Title</label>
                                    <input type="text" class="form-group-input" data-ppf-field="showcaseCards.${techKey}.title" value="${escapeHtml(card.title)}">
                                </div>
                            </div>
                            <div class="form-group" style="margin-top:8px">
                                <label>Card Description</label>
                                <textarea class="form-group-input" rows="2" data-ppf-field="showcaseCards.${techKey}.desc">${escapeHtml(card.desc)}</textarea>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>

        <div class="admin-card">
            <div class="admin-ppf-card-head">
                <div>
                    <h3>PPF vs. Graphene vs. Ceramic Comparison Matrix (${cmp.rows.length} rows)</h3>
                    <p class="admin-ppf-sub">Edit section copy or add/remove comparison criteria rows.</p>
                </div>
                <button type="button" class="admin-btn-sm" id="admin-ppf-add-cmp-btn"><i class="fas fa-plus"></i> Add Row</button>
            </div>
            <div class="admin-form-grid" style="margin-bottom:16px">
                <div class="form-group"><label>Section Kicker</label><input type="text" class="form-group-input" data-ppf-field="comparisonSection.kicker" value="${escapeHtml(cmp.kicker)}"></div>
                <div class="form-group"><label>Section Title</label><input type="text" class="form-group-input" data-ppf-field="comparisonSection.title" value="${escapeHtml(cmp.title)}"></div>
            </div>
            <div class="form-group" style="margin-bottom:16px"><label>Section Subtitle</label><input type="text" class="form-group-input" data-ppf-field="comparisonSection.subtitle" value="${escapeHtml(cmp.subtitle)}"></div>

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
            <h3>Coverage Area &amp; Film Gauge Guide</h3>
            <div class="admin-form-grid" style="margin-bottom:14px">
                <div class="form-group"><label>Section Kicker</label><input type="text" class="form-group-input" data-ppf-field="coverageSection.kicker" value="${escapeHtml(cov.kicker)}"></div>
                <div class="form-group"><label>Section Title</label><input type="text" class="form-group-input" data-ppf-field="coverageSection.title" value="${escapeHtml(cov.title)}"></div>
            </div>
            <div class="form-group" style="margin-bottom:16px"><label>Section Subtitle</label><textarea class="form-group-input" rows="2" data-ppf-field="coverageSection.subtitle">${escapeHtml(cov.subtitle)}</textarea></div>

            <div class="admin-ppf-stack" style="margin-bottom:16px">
                ${Object.entries(draftConfig.coveragePlans).map(([planKey, plan]) => `
                    <div class="admin-ppf-item-box">
                        <strong>Coverage Zone: ${escapeHtml(planKey)}</strong>
                        <div class="admin-form-grid" style="margin-top:8px">
                            <div class="form-group"><label>Tab Label</label><input type="text" class="form-group-input" data-ppf-field="coveragePlans.${planKey}.label" value="${escapeHtml(plan.label)}"></div>
                            <div class="form-group"><label>Subtitle</label><input type="text" class="form-group-input" data-ppf-field="coveragePlans.${planKey}.subtitle" value="${escapeHtml(plan.subtitle)}"></div>
                            <div class="form-group"><label>Recommended Material</label><input type="text" class="form-group-input" data-ppf-field="coveragePlans.${planKey}.recommendedMaterial" value="${escapeHtml(plan.recommendedMaterial)}"></div>
                        </div>
                        <div class="form-group" style="margin-top:8px"><label>Summary</label><textarea class="form-group-input" rows="2" data-ppf-field="coveragePlans.${planKey}.summary">${escapeHtml(plan.summary)}</textarea></div>
                    </div>
                `).join('')}
            </div>

            <div class="admin-ppf-stack">
                ${Object.entries(draftConfig.materialSpecs).map(([specKey, spec]) => `
                    <div class="admin-ppf-item-box">
                        <strong>Grade Spec: ${escapeHtml(specKey)}</strong>
                        <div class="admin-form-grid" style="margin-top:8px">
                            <div class="form-group"><label>Tab Label</label><input type="text" class="form-group-input" data-ppf-field="materialSpecs.${specKey}.tabLabel" value="${escapeHtml(spec.tabLabel)}"></div>
                            <div class="form-group"><label>Gauge / Thickness</label><input type="text" class="form-group-input" data-ppf-field="materialSpecs.${specKey}.gauge" value="${escapeHtml(spec.gauge)}"></div>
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

        <div class="admin-card">
            <h3>Application Process &amp; Warranty Commitments</h3>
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
                        <div class="admin-form-grid">
                            <div class="form-group" style="max-width:110px"><label>Badge</label><input type="text" class="form-group-input" data-ppf-array="workflowSteps" data-idx="${idx}" data-prop="step" value="${escapeHtml(step.step)}"></div>
                            <div class="form-group"><label>Stage Title</label><input type="text" class="form-group-input" data-ppf-array="workflowSteps" data-idx="${idx}" data-prop="title" value="${escapeHtml(step.title)}"></div>
                        </div>
                        <div class="form-group" style="margin-top:8px"><label>Stage Description</label><textarea class="form-group-input" rows="2" data-ppf-array="workflowSteps" data-idx="${idx}" data-prop="desc">${escapeHtml(step.desc)}</textarea></div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
};

const renderStudioWorkspaceHtml = () => {
    const updatedLabel = isCustomSaved
        ? `Live custom configuration${lastUpdatedAt ? ` · Saved ${new Date(lastUpdatedAt).toLocaleString('en-IN')}` : ''}`
        : 'Currently using built-in studio defaults';

    let tabBody = '';
    if (activeStudioSubTab === 'media') tabBody = renderMediaAndHeroTabHtml();
    else if (activeStudioSubTab === 'contents') tabBody = renderContentsTabHtml();
    else tabBody = renderBuilderTabHtml();

    return `
        <div class="admin-card admin-ppf-toolbar-card">
            <div class="admin-ppf-toolbar-top">
                <div>
                    <h3 style="margin-bottom:4px">PPF, Ceramic &amp; Graphene Studio Customizer</h3>
                    <p class="admin-ppf-sub" style="margin:0">${escapeHtml(updatedLabel)}</p>
                </div>
                <div class="admin-ppf-toolbar-actions">
                    <a href="/services/ppf-ceramic-graphene" target="_blank" rel="noopener noreferrer" class="admin-btn-sm">
                        <i class="fas fa-external-link-alt"></i> Preview Live Page
                    </a>
                    <button type="button" class="admin-btn-sm danger" id="admin-ppf-reset-btn">
                        <i class="fas fa-rotate-left"></i> Reset to Defaults
                    </button>
                    <button type="button" class="auth-btn" id="admin-ppf-save-btn" style="width:auto;min-width:170px">
                        <i class="fas fa-save"></i> Save All Changes
                    </button>
                </div>
            </div>

            <div class="admin-ppf-subtabs" role="tablist" aria-label="Studio customizer areas">
                <button type="button" class="admin-ppf-subtab ${activeStudioSubTab === 'builder' ? 'is-active' : ''}" data-studio-subtab="builder">
                    <i class="fab fa-whatsapp"></i> WhatsApp &amp; Quote Builder
                </button>
                <button type="button" class="admin-ppf-subtab ${activeStudioSubTab === 'media' ? 'is-active' : ''}" data-studio-subtab="media">
                    <i class="fas fa-images"></i> Hero, CTA &amp; R2 Media URLs
                </button>
                <button type="button" class="admin-ppf-subtab ${activeStudioSubTab === 'contents' ? 'is-active' : ''}" data-studio-subtab="contents">
                    <i class="fas fa-table-list"></i> Comparison, Coverage &amp; Workflow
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

    if (target.id === 'admin-ppf-warranty-bullets') {
        draftConfig.workflowSection.warrantyBullets = String(target.value || '')
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean);
        return;
    }

    const fieldPath = target.dataset.ppfField;
    if (fieldPath) {
        const val = target.type === 'checkbox' ? Boolean(target.checked) : target.value;
        setNestedField(draftConfig, fieldPath, val);
        return;
    }

    const arrKind = target.dataset.ppfArray;
    if (!arrKind) return;
    const idx = Number(target.dataset.idx);
    if (!Number.isInteger(idx) || idx < 0) return;

    // Handle pricing grid cells inside packages or quoteTiers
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

export const renderPpfStudioSection = () => `
    <div id="admin-ppf-studio-area">${renderStudioWorkspaceHtml()}</div>
`;

export const loadPpfStudioData = async () => {
    const res = await api.fetchPpfStudioConfig();
    draftConfig = cloneDraft(res?.config || DEFAULT_PPF_STUDIO_CONFIG);
    isCustomSaved = Boolean(res?.isCustom);
    lastUpdatedAt = res?.updatedAt || null;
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
            activeStudioSubTab = subtabBtn.dataset.studioSubtab || 'builder';
            refreshWorkspaceDom();
            return;
        }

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

        const removeBtn = e.target.closest('.admin-ppf-remove-item');
        if (removeBtn) {
            const arrKind = removeBtn.dataset.removeArray;
            const idx = Number(removeBtn.dataset.idx);
            if (!Number.isInteger(idx)) return;
            if (arrKind === 'packages' && draftConfig.whatsappBuilder.packages.length > 1) {
                draftConfig.whatsappBuilder.packages.splice(idx, 1);
            } else if (arrKind === 'addons') {
                draftConfig.whatsappBuilder.addons.splice(idx, 1);
            } else if (arrKind === 'comparisonRows' && draftConfig.comparisonSection.rows.length > 1) {
                draftConfig.comparisonSection.rows.splice(idx, 1);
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
                lastUpdatedAt = res.data.updatedAt || new Date().toISOString();
                statusMessage = 'All PPF Studio & WhatsApp Quote Builder changes saved live!';
                showNotification('PPF Studio settings saved live.', 'success');
            } else {
                statusError = 'Could not save PPF Studio settings. Check your admin login or database connection.';
            }
            refreshWorkspaceDom();
            return;
        }

        const resetBtn = e.target.closest('#admin-ppf-reset-btn');
        if (resetBtn) {
            if (!confirm('Reset all PPF Studio page contents, media URLs, and WhatsApp Builder pricing back to factory defaults?')) {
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
                lastUpdatedAt = null;
                statusMessage = 'Reset to built-in PPF Studio defaults.';
                showNotification('PPF Studio reset to defaults.', 'success');
            } else {
                statusError = 'Failed to reset configuration.';
            }
            refreshWorkspaceDom();
        }
    });
};
