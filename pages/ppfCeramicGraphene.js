import { createSkeletonCardHTML, sortByPriceAscending } from './servicePages.js';
import { createServiceGridCardToString, createServiceGridCard } from '../components/serviceCard.js';
import * as state from '../state.js';
import * as api from '../api.js';
import { updatePageMetadata, escapeHtml } from '../lib/utils.js';
import * as analytics from '../analytics.js';
import { renderMediaSlotHtml } from '../lib/ppfMediaConfig.js';
import {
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

const COMPARISON_ROWS = [
    {
        metric: 'Primary Protection Mechanism',
        ppf: 'Physical aliphatic TPU film barrier (190–215+ µm)',
        graphene: 'Graphene-oxide reinforced SiO₂ thermal bond (10H)',
        ceramic: 'Silicon dioxide crystal clear-coat crosslink (9H)',
    },
    {
        metric: 'Stone-Chip & Gravel Impact',
        ppf: 'High — absorbs highway rock & debris impact',
        graphene: 'Light — guards against wash marring & micro-swirls',
        ceramic: 'Light — shields clear coat against fine swirl marks',
    },
    {
        metric: 'Heat-Activated Self-Healing',
        ppf: 'Yes — elastomeric topcoat heals light scratches in sunlight',
        graphene: 'Chemical resistance only (non-elastomeric)',
        ceramic: 'Chemical resistance only (non-elastomeric)',
    },
    {
        metric: 'Water Spot & Monsoon Acid Defense',
        ppf: 'Topcoat hydrophobic barrier + stain block',
        graphene: 'Extreme — lower heat retention cuts water spotting',
        ceramic: 'Strong — tight contact angle sheets mud & rainwater',
    },
    {
        metric: 'Finish & Aesthetics',
        ppf: 'Crystal Gloss or Satin Matte Stealth conversion',
        graphene: 'Deep wet-look metallic reflection & dark gloss',
        ceramic: 'Mirror-sharp liquid glass clarity across all colours',
    },
    {
        metric: 'Typical Warranty & Durability',
        ppf: '5 to 7+ Years (anti-yellowing & edge lift)',
        graphene: '4 to 5 Years (dual-layer infrared cured)',
        ceramic: '2 to 4 Years (9H / 10H clear-coat lock)',
    },
    {
        metric: 'Best Suited For',
        ppf: 'New SUVs/sedans, NH-12 commuters & high-impact fronts',
        graphene: 'Dark-coloured cars & heat-exposed outdoor parking',
        ceramic: 'Daily city drives seeking easy washes & gloss retention',
    },
];

const COVERAGE_PLANS = {
    'front-impact': {
        label: 'High-Impact Front Pack',
        subtitle: 'Essential NH-12 highway stone-chip shield',
        panels: ['Front Bumper', 'Full Hood / Bonnet', 'Front Fenders (L & R)', 'ORVM Mirror Caps', 'Headlamp Lenses'],
        summary: 'Targets the 70% of road debris impacts that strike forward-facing painted surfaces during highway overtaking and monsoon gravel splash.',
        recommendedMaterial: '190 µm or 215 µm Gloss / Stealth TPU PPF',
        activeZones: ['bumper', 'hood', 'fenders', 'mirrors'],
    },
    'highway-pack': {
        label: 'Track & Doorstep Guard Pack',
        subtitle: 'Front impact + city scrape-prone zones',
        panels: ['Full Front Impact Pack', 'Door Edges & Handle Cups', 'A-Pillars & Luggage Sill', 'Rocker Panels & Lower Skirt'],
        summary: 'Ideal for daily commuters navigating tight residential lanes, motorcycle side-brushes, and apartment parking bays.',
        recommendedMaterial: '215 µm Pro TPU + 9H Ceramic on Roof & Rear',
        activeZones: ['bumper', 'hood', 'fenders', 'mirrors', 'doors'],
    },
    'full-body': {
        label: 'Full-Body Wrap & Hybrid Shield',
        subtitle: '100% painted surface armour or Matte Stealth',
        panels: ['Every Painted Body Panel', 'Roof, Doors & Quarter Panels', 'Tailgate & Rear Bumper', 'Wrapped Edges where feasible'],
        summary: 'Total resale and clear-coat preservation from bumper to bumper—available in factory invisible gloss or satin stealth conversion.',
        recommendedMaterial: '215 µm Pro TPU Full Wrap + Topcoat Sealant',
        activeZones: ['bumper', 'hood', 'fenders', 'mirrors', 'doors', 'roof', 'rear'],
    },
};

const MATERIAL_SPECS = {
    'tpu-190': {
        tabLabel: '190 µm Clear TPU',
        title: '190 Micron Aliphatic TPU Film',
        gauge: '190 µm',
        hardness: 'Elastomeric Self-Heal',
        uvBlock: '98% UV Rejection',
        warranty: '5 Years',
        highlight: 'Optical clarity polyurethane film that resists yellowing, absorbs daily road grit, and heals light brush swirls under engine heat or warm sunlight.',
        finish: 'High-Transparency Gloss',
    },
    'tpu-215': {
        tabLabel: '215 µm Pro / Stealth',
        title: '215 Micron Heavy-Gauge Pro & Stealth TPU',
        gauge: '215 µm',
        hardness: 'Instant Thermal Heal',
        uvBlock: '99% UV + Stain Block',
        warranty: '7 Years',
        highlight: 'Thicker multi-coat construction built for high-speed SUV fronts, deep metallic shades, or full-car factory satin matte transformations with hydrophobic topcoat.',
        finish: 'Ultra-Deep Gloss or Satin Stealth',
    },
    'graphene-10h': {
        tabLabel: '10H Graphene Shield',
        title: '10H Graphene-Oxide Matrix Coating',
        gauge: '2.5–3.0 µm Dual Coat',
        hardness: '10H Pencil Scale',
        uvBlock: '115°+ Water Contact',
        warranty: 'Up to 5 Years',
        highlight: 'Carbon honeycomb lattice lowers surface temperature under harsh West Bengal summer sun, sharply reducing hard-water mineral etching after rain.',
        finish: 'Deep Dark-Tone Wet Mirror Gloss',
    },
    'ceramic-9h': {
        tabLabel: '9H SiO₂ Ceramic',
        title: '9H Multi-Layer SiO₂ Ceramic Protection',
        gauge: '1.5–2.0 µm Coat',
        hardness: '9H Pencil Scale',
        uvBlock: '110°+ Water Contact',
        warranty: '2–3 Years',
        highlight: 'Chemically crosslinks into corrected clear coat so mud, road tar, and bird droppings rinse off effortlessly during pH-neutral washes.',
        finish: 'Liquid-Glass Showroom Clarity',
    },
};

const STUDIO_WORKFLOW = [
    {
        step: '01',
        title: '01. Chemical & Clay Decontamination',
        desc: 'pH-neutral snow foam, iron fallout dissolution, tar extraction, and fine-grade claying strip embedded industrial dust without marring paint.',
    },
    {
        step: '02',
        title: '02. Digital Paint Thickness Audit',
        desc: 'Ultrasonic clear-coat micron readings across every panel ensure safe compounding margins before any polisher touches factory paint.',
    },
    {
        step: '03',
        title: '03. Multi-Stage Paint Correction',
        desc: 'Rotary and dual-action machine polishing eliminates dealership swirl marks, oxidation, and micro-holograms so protection locks in pure clarity.',
    },
    {
        step: '04',
        title: '04. Plotter TPU Fit or Clean-Bay Coating',
        desc: 'Vehicle-matched patterns minimize blade contact near paint for PPF; ceramic and graphene layers go on in dust-controlled crosshatch passes.',
    },
    {
        step: '05',
        title: '05. Infrared Cure & Verifiable Warranty',
        desc: 'Short-wave IR curing stabilizes chemical bonds and TPU edges, completed with final inspection lighting and your warranty maintenance record.',
    },
];

const renderVehicleBlueprintSvg = (activeZones = []) => {
    const activeSet = new Set(activeZones);
    const zoneClass = (zone) => (activeSet.has(zone) ? 'ppf-svg-zone is-active' : 'ppf-svg-zone');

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
            <path class="${zoneClass('bumper')}" d="M58 96 C58 78 72 68 92 65 L92 225 C72 222 58 212 58 194 Z"/>
            <!-- Front Fenders -->
            <path class="${zoneClass('fenders')}" d="M96 64 L182 64 L182 86 L96 86 Z"/>
            <path class="${zoneClass('fenders')}" d="M96 204 L182 204 L182 226 L96 226 Z"/>
            <!-- Bonnet / Hood -->
            <path class="${zoneClass('hood')}" d="M96 88 L192 88 L192 202 L96 202 Z"/>
            <!-- Windshield -->
            <path d="M196 84 L244 74 L244 216 L196 206 Z" fill="#090D16" stroke="rgba(255,255,255,0.2)" stroke-width="1.2"/>
            <!-- ORVM Mirrors -->
            <rect class="${zoneClass('mirrors')}" x="198" y="50" width="22" height="12" rx="4"/>
            <rect class="${zoneClass('mirrors')}" x="198" y="228" width="22" height="12" rx="4"/>
            <!-- Doors / Side Panels -->
            <path class="${zoneClass('doors')}" d="M188 64 L394 64 L394 82 L188 82 Z"/>
            <path class="${zoneClass('doors')}" d="M188 208 L394 208 L394 226 L188 226 Z"/>
            <!-- Roof -->
            <rect class="${zoneClass('roof')}" x="250" y="84" width="136" height="122" rx="8"/>
            <!-- Rear Glass & Tailgate / Bumper -->
            <path d="M392 82 L434 90 L434 200 L392 208 Z" fill="#090D16" stroke="rgba(255,255,255,0.2)" stroke-width="1.2"/>
            <path class="${zoneClass('rear')}" d="M440 65 L476 66 C495 72 505 88 506 112 L506 178 C505 202 495 218 476 224 L440 225 Z"/>

            <text x="142" y="149" text-anchor="middle" fill="#E2E8F0" font-size="11" font-weight="600" font-family="Poppins, sans-serif">HOOD</text>
            <text x="318" y="149" text-anchor="middle" fill="#E2E8F0" font-size="11" font-weight="600" font-family="Poppins, sans-serif">ROOF</text>
            <text x="472" y="149" text-anchor="middle" fill="#E2E8F0" font-size="11" font-weight="600" font-family="Poppins, sans-serif">REAR</text>
        </svg>
    `;
};

const renderVehicleHeaderBarHtml = () => {
    const selectedCarInfo = state.getActiveCarInfo?.();
    const selectedVariant = selectedCarInfo?.selectedVariant;

    if (!selectedVariant) {
        return `
            <div class="select-car-prompt ppf-vehicle-bar">
                <i class="fas fa-car-side" aria-hidden="true"></i>
                <h3>Unlock vehicle-exact PPF &amp; ceramic pricing</h3>
                <p>Select your hatchback, sedan, or SUV model to calculate panel surface pricing and schedule studio or doorstep care.</p>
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
        const brandData = state.carDatabase.find((b) => b.name === selectedVariant.brand);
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

const buildPageStructureHtml = ({ packagesHtml = '', isSsr = false } = {}) => {
    const initialPlan = COVERAGE_PLANS['front-impact'];
    const initialSpec = MATERIAL_SPECS['tpu-190'];

    return `
        <article class="ppf-studio-page">
            <!-- DARK STUDIO SHOWCASE -->
            <section class="ppf-dark-band" aria-label="PPF, Ceramic and Graphene Studio Overview">
                <div class="ppf-shell">
                    ${renderBreadcrumbsHtml(PPF_BREADCRUMBS)}

                    <header class="ppf-hero-grid">
                        <div class="ppf-hero-copy">
                            <p class="ppf-kicker">Precision Paint Armour · Krishnanagar &amp; Nadia</p>
                            <h1>Paint Protection Film, 10H Graphene &amp; 9H Ceramic Studio</h1>
                            <p class="ppf-hero-lead">
                                Built for West Bengal highways, monsoon hard water, and high-UV summer parking. Choose impact-absorbing self-healing TPU film, thermal-resistant 10H graphene, or mirror-gloss 9H ceramic installed with inspected clear-coat prep.
                            </p>
                            <div class="ppf-hero-specs" aria-label="Key protection specifications">
                                <span><strong>190–215 µm</strong> Aliphatic TPU</span>
                                <span aria-hidden="true">·</span>
                                <span><strong>9H / 10H</strong> Chemical Shield</span>
                                <span aria-hidden="true">·</span>
                                <span><strong>2–7+ Yr</strong> Verifiable Warranty</span>
                            </div>
                            <div class="ppf-hero-actions">
                                <a href="#ppf-live-packages" class="ppf-btn-primary" id="ppf-scroll-packages-btn">
                                    Explore Live Packages
                                </a>
                                <button type="button" class="ppf-btn-ghost ppf-open-quote-btn" data-quote-context="PPF / Ceramic / Graphene Studio Quote">
                                    Request Custom Quote
                                </button>
                            </div>
                        </div>

                        <div class="ppf-hero-visual">
                            ${renderMediaSlotHtml('heroStudio', { className: 'ppf-hero-media-frame', eager: true })}
                        </div>
                    </header>

                    <!-- PPF vs Graphene vs Ceramic Matrix -->
                    <section class="ppf-comparison-section" aria-label="Compare PPF, Graphene and Ceramic protection">
                        <div class="ppf-section-heading ppf-heading-dark ppf-heading-split">
                            <div>
                                <p class="ppf-kicker">Protection Chemistry &amp; Mechanics</p>
                                <h2>PPF vs. 10H Graphene vs. 9H Ceramic</h2>
                                <p>Compare physical stone-chip defense against chemical hydrophobic coatings before choosing your tier.</p>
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
                                    ${COMPARISON_ROWS.map((row) => `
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
                                ${renderMediaSlotHtml('ppfLayerShowcase')}
                                <div class="ppf-showcase-body">
                                    <p class="ppf-meta-line">Impact Armour · 190–215 µm</p>
                                    <h3>Self-Healing TPU Film</h3>
                                    <p>Elastic polyurethane core absorbs gravel strikes and automatically levels light wash swirls in sunlight.</p>
                                </div>
                            </article>
                            <article class="ppf-showcase-card" data-tech-card="graphene">
                                ${renderMediaSlotHtml('grapheneShieldShowcase')}
                                <div class="ppf-showcase-body">
                                    <p class="ppf-meta-line">Thermal &amp; Monsoon Guard · 10H</p>
                                    <h3>10H Graphene Matrix</h3>
                                    <p>Carbon-infused topcoat lowers panel surface heat to prevent stubborn hard-water etching on dark paints.</p>
                                </div>
                            </article>
                            <article class="ppf-showcase-card" data-tech-card="ceramic">
                                ${renderMediaSlotHtml('ceramicGlossShowcase')}
                                <div class="ppf-showcase-body">
                                    <p class="ppf-meta-line">Hydrophobic Clarity · 9H SiO₂</p>
                                    <h3>9H Ceramic Liquid Gloss</h3>
                                    <p>Crystalline clear-coat bond deepens factory metallic flake while repelling mud, UV rays, and road grime.</p>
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
                            <p class="ppf-kicker ppf-kicker-light">Tailored Vehicle Protection</p>
                            <h2>Coverage Area &amp; Film Gauge Guide</h2>
                            <p>Preview high-impact zones and compare TPU film gauges alongside 9H &amp; 10H coatings.</p>
                        </div>

                        <div class="ppf-guide-grid">
                            <div class="ppf-blueprint-panel">
                                <div class="ppf-blueprint-header">
                                    <span id="ppf-blueprint-label">${escapeHtml(initialPlan.label)}</span>
                                    <span class="ppf-blueprint-legend">Highlighted zones show protected panels</span>
                                </div>
                                <div id="ppf-blueprint-canvas">
                                    ${renderVehicleBlueprintSvg(initialPlan.activeZones)}
                                </div>
                                <div class="ppf-panel-list" id="ppf-coverage-panels">
                                    ${initialPlan.panels.map((p) => `<span>${escapeHtml(p)}</span>`).join('<span aria-hidden="true">·</span>')}
                                </div>
                            </div>

                            <div class="ppf-guide-controls">
                                <div class="ppf-control-block">
                                    <h3>1. Choose Vehicle Coverage Zone</h3>
                                    <div class="ppf-tab-row" role="group" aria-label="Coverage zone options">
                                        ${Object.entries(COVERAGE_PLANS).map(([key, plan], idx) => `
                                            <button type="button" class="ppf-light-tab ${idx === 0 ? 'is-active' : ''}" data-coverage-plan="${key}" aria-pressed="${idx === 0 ? 'true' : 'false'}">
                                                ${escapeHtml(plan.label)}
                                            </button>
                                        `).join('')}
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
                                        ${Object.entries(MATERIAL_SPECS).map(([key, spec], idx) => `
                                            <button type="button" class="ppf-light-tab ${idx === 0 ? 'is-active' : ''}" data-material-spec="${key}" aria-pressed="${idx === 0 ? 'true' : 'false'}">
                                                ${escapeHtml(spec.tabLabel)}
                                            </button>
                                        `).join('')}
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
                            <p class="ppf-kicker ppf-kicker-light">Controlled Inspection &amp; Curing</p>
                            <h2>5-Stage Application Process &amp; Warranty</h2>
                            <p>Every protection job begins with paint depth verification and ends with infrared curing and documented warranty coverage.</p>
                        </div>

                        <div class="ppf-workflow-layout">
                            <div class="ppf-workflow-visual">
                                ${renderMediaSlotHtml('studioProcessBay')}
                                <div class="ppf-warranty-card">
                                    <h3>Warranty &amp; Care Commitments</h3>
                                    <ul>
                                        <li>Coverage against yellowing, film bubbling, cracking, or premature edge lifting.</li>
                                        <li>Safe pH-neutral maintenance wash guidance so coatings retain full water beading.</li>
                                        <li>Hybrid protection advice—pair front-impact TPU PPF with 9H/10H coating on remaining panels.</li>
                                    </ul>
                                </div>
                            </div>
                            <ol class="ppf-step-list">
                                ${STUDIO_WORKFLOW.map((item) => `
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
                                <p class="ppf-kicker ppf-kicker-light">Transparent Vehicle Pricing</p>
                                <h2>Live Bookable Protection Packages</h2>
                                <p>No minimum ₹1,499 cap on protection &amp; detailing services. Select your vehicle to unlock model-exact pricing.</p>
                            </div>
                            <div class="ppf-segmented-bar ppf-segmented-light" id="ppf-package-filter-bar" role="group" aria-label="Filter protection packages">
                                <button type="button" class="ppf-seg-light-btn is-active" data-pkg-filter="all" aria-pressed="true">All Protection</button>
                                <button type="button" class="ppf-seg-light-btn" data-pkg-filter="ppf" aria-pressed="false">PPF (TPU)</button>
                                <button type="button" class="ppf-seg-light-btn" data-pkg-filter="graphene" aria-pressed="false">10H Graphene</button>
                                <button type="button" class="ppf-seg-light-btn" data-pkg-filter="ceramic" aria-pressed="false">9H Ceramic</button>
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
                    </section>

                    <!-- Quote Conversion Callout -->
                    <section class="ppf-cta-banner" aria-label="Custom Studio Quote">
                        <div>
                            <p class="ppf-kicker ppf-kicker-light">Free Paint Inspection · Krishnanagar &amp; Nadia</p>
                            <h2>Unsure whether to choose TPU PPF, 10H Graphene, or a Front-Impact Hybrid?</h2>
                            <p>Share your car model and daily driving conditions—our specialists will recommend the ideal thickness and send a clear panel-by-panel estimate.</p>
                        </div>
                        <div class="ppf-cta-actions">
                            <button type="button" class="ppf-btn-primary ppf-open-quote-btn" data-quote-context="PPF / Ceramic / Graphene Studio Estimate">
                                Request Custom Studio Quote
                            </button>
                            <a href="/services/car-care" data-nav-link class="ppf-btn-outline">
                                View Paint Correction &amp; Spa
                            </a>
                        </div>
                    </section>

                    ${renderFaqSectionHtml('PPF, Ceramic & Graphene FAQs', CATEGORY_FAQS['ppf-ceramic-graphene'])}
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

    return buildPageStructureHtml({ packagesHtml, isSsr: true });
};
// --- END: Server-Side String Rendering ---

const bindInteractiveControls = (pageContainer, getCatalogFn) => {
    // 1. Scroll smoothly to live packages
    pageContainer.querySelector('#ppf-scroll-packages-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        const target = pageContainer.querySelector('#ppf-live-packages');
        if (target) {
            const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 88);
            window.scrollTo({ top, behavior: 'smooth' });
        }
    });

    // 2. Quote enquiry modal buttons
    pageContainer.querySelectorAll('.ppf-open-quote-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const { openEnquiryBot } = await import('../components/enquiryBot.js');
            openEnquiryBot('PPF / Ceramic / Graphene');
        });
    });

    // 3. Comparison matrix spotlight toggles
    const table = pageContainer.querySelector('.ppf-compare-table');
    pageContainer.querySelectorAll('[data-tech-spot]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const selected = btn.dataset.techSpot || 'all';
            pageContainer.querySelectorAll('[data-tech-spot]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            if (table) {
                table.setAttribute('data-spotlight', selected);
            }
            pageContainer.querySelectorAll('[data-tech-card]').forEach((card) => {
                card.classList.toggle('is-dimmed', selected !== 'all' && card.dataset.techCard !== selected);
            });
        });
    });

    // 4. Coverage zone selector -> updates SVG schematic & panels
    pageContainer.querySelectorAll('[data-coverage-plan]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.coveragePlan;
            const plan = COVERAGE_PLANS[key];
            if (!plan) return;

            pageContainer.querySelectorAll('[data-coverage-plan]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });

            const canvas = pageContainer.querySelector('#ppf-blueprint-canvas');
            const labelEl = pageContainer.querySelector('#ppf-blueprint-label');
            const panelsEl = pageContainer.querySelector('#ppf-coverage-panels');
            const detailEl = pageContainer.querySelector('#ppf-coverage-detail');

            if (canvas) canvas.innerHTML = renderVehicleBlueprintSvg(plan.activeZones);
            if (labelEl) labelEl.textContent = plan.label;
            if (panelsEl) {
                panelsEl.innerHTML = plan.panels
                    .map((p) => `<span>${escapeHtml(p)}</span>`)
                    .join('<span aria-hidden="true">·</span>');
            }
            if (detailEl) {
                detailEl.innerHTML = `
                    <p class="ppf-spec-subtitle">${escapeHtml(plan.subtitle)}</p>
                    <p>${escapeHtml(plan.summary)}</p>
                    <p class="ppf-spec-rec">Recommended pairing: <strong>${escapeHtml(plan.recommendedMaterial)}</strong></p>
                `;
            }
        });
    });

    // 5. Film gauge & coating grade selector
    pageContainer.querySelectorAll('[data-material-spec]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.materialSpec;
            const spec = MATERIAL_SPECS[key];
            if (!spec) return;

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
        });
    });

    // 6. Live packages filter bar
    pageContainer.querySelectorAll('[data-pkg-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const filterKey = btn.dataset.pkgFilter || 'all';
            pageContainer.querySelectorAll('[data-pkg-filter]').forEach((b) => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            renderFilteredPackages(pageContainer, getCatalogFn(), filterKey);
        });
    });
};

const renderFilteredPackages = (pageContainer, protectionServices, activeFilter = 'all') => {
    const grid = pageContainer.querySelector('#ppf-services-grid');
    const countEl = pageContainer.querySelector('#ppf-packages-count');
    if (!grid) return;

    const filtered = activeFilter === 'all'
        ? protectionServices
        : protectionServices.filter((svc) => classifyProtectionTech(svc) === activeFilter);

    const sorted = sortByPriceAscending(filtered);

    if (countEl) {
        countEl.textContent = `Showing ${sorted.length} live package${sorted.length === 1 ? '' : 's'}`;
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
                <p>No fixed catalog card matches this filter yet—request a tailored quote based on your car model, preferred panel coverage, and finish.</p>
                <button type="button" class="ppf-btn-primary ppf-empty-quote-trigger">Request ${escapeHtml(label)} Quote</button>
            </div>
        `;
        grid.querySelector('.ppf-empty-quote-trigger')?.addEventListener('click', async () => {
            const { openEnquiryBot } = await import('../components/enquiryBot.js');
            openEnquiryBot('PPF / Ceramic / Graphene');
        });
        return;
    }

    const fragment = document.createDocumentFragment();
    sorted.forEach((service) => {
        fragment.appendChild(createServiceGridCard(service));
    });
    grid.appendChild(fragment);
    analytics.trackViewItemList(sorted, 'PPF, Ceramic & Graphene');
};

// --- START: Client-Side Initialization & Interactivity ---
export const initializePpfCeramicGraphenePage = async () => {
    const seo = getRouteSeoConfig('/services/ppf-ceramic-graphene', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    const pageContainer = document.getElementById('ppf-ceramic-graphene-content');
    if (!pageContainer) return;

    const skeletonHtml = Array(3).fill(createSkeletonCardHTML()).join('');
    pageContainer.innerHTML = buildPageStructureHtml({ packagesHtml: skeletonHtml, isSsr: false });

    let catalogCache = state.services.filter(isProtectionService);
    bindInteractiveControls(pageContainer, () => catalogCache);

    if (catalogCache.length === 0) {
        try {
            const [dedicatedServices, carCareServices] = await Promise.all([
                api.fetchServicesByCategory('PPF Ceramic Graphene').catch(() => []),
                api.fetchServicesByCategory('Car Care').catch(() => []),
            ]);
            const combined = [...(dedicatedServices || []), ...(carCareServices || [])];
            if (combined.length > 0) {
                state.setServices(combined);
            }
            catalogCache = state.services.filter(isProtectionService);
        } catch (err) {
            console.error('Failed to load PPF/Ceramic/Graphene services:', err);
            const grid = pageContainer.querySelector('#ppf-services-grid');
            if (grid) {
                grid.innerHTML = `<p class="no-data-message">Could not load live packages right now. You can still request a custom studio quote below.</p>`;
            }
            const countEl = pageContainer.querySelector('#ppf-packages-count');
            if (countEl) countEl.textContent = 'Live catalog temporarily unavailable';
            return;
        }
    }

    renderFilteredPackages(pageContainer, catalogCache, 'all');
};
