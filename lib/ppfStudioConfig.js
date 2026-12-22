// lib/ppfStudioConfig.js
// Single-source-of-truth defaults & normalization for the PPF, Ceramic & Graphene page
// and Custom Package / WhatsApp Quote Builder.
// Universal ESM: safe in Browser, Node SSR, Vite dev middleware, and Cloudflare Workers.

export const PPF_STUDIO_CONFIG_KEY = 'ppf_studio_config';

export const COVERAGE_PANEL_KEYS = ['bumper', 'hood', 'fenders', 'mirrors', 'doors', 'roof', 'rear'];

export const sanitizeSafeUrl = (raw, fallback = '') => {
    const val = String(raw ?? '').trim();
    if (!val) return '';
    if (val.startsWith('/') && !val.startsWith('//')) return val;
    try {
        const parsed = new URL(val);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return val;
    } catch {
        // invalid URL
    }
    return fallback;
};

export const DEFAULT_PPF_STUDIO_CONFIG = {
    hero: {
        kicker: 'Precision Paint Armour · Krishnanagar & Nadia',
        headline: 'Paint Protection Film, 10H Graphene & 9H Ceramic Studio',
        lead: 'Built for West Bengal highways, monsoon hard water, and high-UV summer parking. Choose impact-absorbing self-healing TPU film, thermal-resistant 10H graphene, or mirror-gloss 9H ceramic installed with inspected clear-coat prep.',
        specs: [
            { highlight: '190–215 µm', label: 'Aliphatic TPU' },
            { highlight: '9H / 10H', label: 'Chemical Shield' },
            { highlight: '2–7+ Yr', label: 'Verifiable Warranty' },
        ],
        primaryCtaLabel: 'Explore Live Packages',
        secondaryCtaLabel: 'Build WhatsApp Quote',
    },
    mediaSlots: {
        heroStudio: {
            url: '/images/ppf-studio/hero-studio.jpg',
            alt: 'Dark metallic sedan inside an enclosed PPF and ceramic coating studio bay under warm amber inspection lights',
            slotTitle: 'Obsidian Protection Studio Hero',
            slotHint: 'Enclosed dark-bay studio installation bay · A Big Engine Studio',
        },
        ppfLayerShowcase: {
            url: '/images/ppf-studio/ppf-layer-apply.jpg',
            alt: 'Technician squeegeeing crystal-clear self-healing TPU paint protection film over a glossy dark bonnet',
            slotTitle: 'Self-Healing TPU Film',
            slotHint: '190–215 µm optical aliphatic polyurethane application',
        },
        grapheneShieldShowcase: {
            url: '/images/ppf-studio/graphene-bead-shield.jpg',
            alt: 'Tight spherical water droplets beading on a dark car hood coated with 10H Graphene protection',
            slotTitle: '10H Graphene Thermal Matrix',
            slotHint: 'High-contact-angle hydrophobic beading & UV thermal shield',
        },
        ceramicGlossShowcase: {
            url: '/images/ppf-studio/ceramic-liquid-gloss.jpg',
            alt: 'Mirror-sharp liquid glass 9H SiO2 ceramic reflection along a sculpted deep metallic SUV side profile',
            slotTitle: '9H SiO₂ Liquid-Glass Ceramic',
            slotHint: 'Deep metallic clarity after multi-stage paint correction',
        },
        studioProcessBay: {
            url: '/images/ppf-studio/studio-curing-bay.jpg',
            alt: 'Enclosed detailing studio bay with shortwave infrared curing lamps next to a dark SUV',
            slotTitle: 'Controlled Clean-Bay Curing',
            slotHint: 'Short-wave infrared curing & final LED paint audit',
        },
    },
    comparisonSection: {
        kicker: 'Protection Chemistry & Mechanics',
        title: 'PPF vs. 10H Graphene vs. 9H Ceramic',
        subtitle: 'Compare physical stone-chip defense against chemical hydrophobic coatings before choosing your tier.',
        rows: [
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
        ],
    },
    showcaseCards: {
        ppf: {
            meta: 'Impact Armour · 190–215 µm',
            title: 'Self-Healing TPU Film',
            desc: 'Elastic polyurethane core absorbs gravel strikes and automatically levels light wash swirls in sunlight.',
        },
        graphene: {
            meta: 'Thermal & Monsoon Guard · 10H',
            title: '10H Graphene Matrix',
            desc: 'Carbon-infused topcoat lowers panel surface heat to prevent stubborn hard-water etching on dark paints.',
        },
        ceramic: {
            meta: 'Hydrophobic Clarity · 9H SiO₂',
            title: '9H Ceramic Liquid Gloss',
            desc: 'Crystalline clear-coat bond deepens factory metallic flake while repelling mud, UV rays, and road grime.',
        },
    },
    coverageSection: {
        kicker: 'Tailored Vehicle Protection',
        title: 'Coverage Area & Film Gauge Guide',
        subtitle: 'Hover or focus vulnerable body panels—bonnet, bumpers, doors, or roof—to preview stone-chip impact exposure and compare film gauges.',
    },
    coveragePlans: {
        'front-impact': {
            label: 'High-Impact Front Pack',
            subtitle: 'Essential NH-12 highway stone-chip shield',
            panelZones: ['bumper', 'hood', 'fenders', 'mirrors'],
            summary: 'Targets the 70% of road debris impacts that strike forward-facing painted surfaces during highway overtaking and monsoon gravel splash.',
            recommendedMaterial: '190 µm or 215 µm Gloss / Stealth TPU PPF',
            activeZones: ['bumper', 'hood', 'fenders', 'mirrors'],
        },
        'highway-pack': {
            label: 'Track & Doorstep Guard Pack',
            subtitle: 'Front impact + city scrape-prone zones',
            panelZones: ['bumper', 'hood', 'fenders', 'mirrors', 'doors'],
            summary: 'Ideal for daily commuters navigating tight residential lanes, motorcycle side-brushes, and apartment parking bays.',
            recommendedMaterial: '215 µm Pro TPU + 9H Ceramic on Roof & Rear',
            activeZones: ['bumper', 'hood', 'fenders', 'mirrors', 'doors'],
        },
        'full-body': {
            label: 'Full-Body Wrap & Hybrid Shield',
            subtitle: '100% painted surface armour or Matte Stealth',
            panelZones: ['bumper', 'hood', 'fenders', 'mirrors', 'doors', 'roof', 'rear'],
            summary: 'Total resale and clear-coat preservation from bumper to bumper—available in factory invisible gloss or satin stealth conversion.',
            recommendedMaterial: '215 µm Pro TPU Full Wrap + Topcoat Sealant',
            activeZones: ['bumper', 'hood', 'fenders', 'mirrors', 'doors', 'roof', 'rear'],
        },
    },
    vulnerablePanels: {
        bumper: {
            label: 'Front Bumper',
            risk: 'Critical Impact Zone',
            recommended: '215 µm Pro TPU Film',
            detail: 'First barrier against NH-12 stone chips, bug acids, speed-breaker scrapes, and bumper-to-bumper traffic taps.',
        },
        hood: {
            label: 'Bonnet / Hood',
            risk: 'High Debris & UV Zone',
            recommended: '190–215 µm Self-Heal TPU',
            detail: 'Large forward-sloping metal sheet exposed to highway pebbles, hot engine heat, and acidic bird droppings.',
        },
        fenders: {
            label: 'Front Fenders (L & R)',
            risk: 'Wheel-Sling Gravel Zone',
            recommended: '190 µm Clear / Stealth TPU',
            detail: 'Guards flared wheel arches against high-speed wet grit thrown outward by front tyres.',
        },
        mirrors: {
            label: 'ORVM Mirror Caps',
            risk: 'Traffic Filter Clip Zone',
            recommended: '215 µm Pro TPU Film',
            detail: 'Outermost side profile vulnerable to two-wheeler handlebar brushes and narrow lane squeezing.',
        },
        doors: {
            label: 'Doors & Rocker Panels',
            risk: 'Urban Scrape & Door-Ding Zone',
            recommended: '190 µm TPU + Edge Wrap',
            detail: 'Protects door skins, handle cups, and lower running boards from adjacent parking bay door dings and road tar.',
        },
        roof: {
            label: 'Roof & A-Pillars',
            risk: 'Solar Oxidation & Etch Zone',
            recommended: '10H Graphene or Full TPU',
            detail: 'Resists summer UV clear-coat fade, tree sap, and hard-water mineral rings after monsoon downpours.',
        },
        rear: {
            label: 'Rear Bumper & Tailgate',
            risk: 'Boot Load & Traffic Zone',
            recommended: '190 µm TPU + 9H Ceramic',
            detail: 'Shields luggage sill scuffs, pressure-wash spray back, and rear bumper corners in tight reversing bays.',
        },
    },
    materialSpecs: {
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
    },
    workflowSection: {
        kicker: 'Controlled Inspection & Curing',
        title: '5-Stage Application Process & Warranty',
        subtitle: 'Every protection job begins with paint depth verification and ends with infrared curing and documented warranty coverage.',
        warrantyCardTitle: 'Warranty & Care Commitments',
        warrantyBullets: [
            'Coverage against yellowing, film bubbling, cracking, or premature edge lifting.',
            'Safe pH-neutral maintenance wash guidance so coatings retain full water beading.',
            'Hybrid protection advice—pair front-impact TPU PPF with 9H/10H coating on remaining panels.',
        ],
    },
    workflowSteps: [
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
    ],
    packagesSection: {
        kicker: 'Transparent Vehicle Pricing',
        title: 'Live Bookable Protection Packages',
        subtitle: 'Toggle Hatchback, Sedan, or SUV below to recalculate studio installation quotes instantly, or select your exact model.',
        estimatorTitle: 'Instant Quote by Body Style',
    },
    vehicleSizes: {
        hatchback: {
            key: 'hatchback',
            label: 'Hatchback',
            examples: 'Swift, i20, Baleno, Tiago',
            surfaceFactor: 1,
        },
        sedan: {
            key: 'sedan',
            label: 'Sedan',
            examples: 'City, Verna, Slavia, Dzire',
            surfaceFactor: 1.18,
        },
        suv: {
            key: 'suv',
            label: 'SUV / MPV',
            examples: 'Creta, Nexon, Scorpio-N, Innova',
            surfaceFactor: 1.38,
        },
    },
    quoteTiers: [
        {
            id: 'front-ppf',
            tech: 'ppf',
            title: 'High-Impact Front TPU PPF',
            coverage: 'Front Bumper, Bonnet, Fenders & ORVMs',
            turnaround: '1 Day Studio Bay',
            warranty: '5–7 Yr Anti-Yellowing',
            prices: {
                hatchback: { 'tpu-190': 18500, 'tpu-215': 22500 },
                sedan: { 'tpu-190': 21500, 'tpu-215': 26000 },
                suv: { 'tpu-190': 25000, 'tpu-215': 30500 },
            },
            catalogKeywords: ['front', 'impact', 'bumper'],
        },
        {
            id: 'full-ppf',
            tech: 'ppf',
            title: 'Full-Body Self-Healing TPU PPF',
            coverage: 'All Painted Panels · Clear Gloss or Satin Stealth',
            turnaround: '2–3 Days Plotter Bay',
            warranty: '5–7+ Yr Full Warranty',
            prices: {
                hatchback: { 'tpu-190': 48000, 'tpu-215': 62000 },
                sedan: { 'tpu-190': 56000, 'tpu-215': 72000 },
                suv: { 'tpu-190': 66000, 'tpu-215': 84000 },
            },
            catalogKeywords: ['full body', 'full car', 'ppf', 'stealth', 'paint protection'],
        },
        {
            id: 'graphene-10h',
            tech: 'graphene',
            title: '10H Graphene Matrix Shield',
            coverage: 'Multi-Stage Correction + Dual 10H Graphene + Trim & Glass',
            turnaround: '1.5 Days IR Cured',
            warranty: 'Up to 5 Yr Warranty',
            prices: {
                hatchback: 14999,
                sedan: 17499,
                suv: 20999,
            },
            catalogKeywords: ['graphene', '10h'],
        },
        {
            id: 'ceramic-9h',
            tech: 'ceramic',
            title: '9H SiO₂ Ceramic Glass Coat',
            coverage: 'Single/2-Stage Polish + 9H Nano Ceramic Clear-Coat Lock',
            turnaround: '1 Day IR Cured',
            warranty: '2–3 Yr Warranty',
            prices: {
                hatchback: 9999,
                sedan: 11999,
                suv: 14499,
            },
            catalogKeywords: ['ceramic', '9h', 'nano'],
        },
    ],
    whatsappBuilder: {
        enabled: true,
        whatsappNumber: '919403893552',
        kicker: 'Zero-Wait Instant Estimate',
        title: 'Custom Package & WhatsApp Quote Builder',
        subtitle: 'Combine front TPU armour with ceramic coatings, choose Stealth matte finish or alloy add-ons, and send your configured estimate straight to our studio on WhatsApp.',
        carPlaceholder: 'e.g. Hyundai Creta, Maruti Swift, Honda City',
        defaultPackageKey: 'hybrid-shield',
        defaultFinishKey: '215-gloss',
        packages: [
            {
                key: 'hybrid-shield',
                label: 'Hybrid Front PPF + 9H Ceramic Rest',
                subtitle: 'TPU armour on bonnet/bumper/fenders + 9H ceramic on roof, doors & rear',
                usesTpuFinish: true,
                isFullPpf: false,
                warranty: '5–7 Yr Hybrid',
                turnaround: '2 Days Studio Bay',
                prices: {
                    hatchback: { 'tpu-190': 24900, 'tpu-215': 28900 },
                    sedan: { 'tpu-190': 28900, 'tpu-215': 33900 },
                    suv: { 'tpu-190': 33900, 'tpu-215': 39500 },
                },
            },
            {
                key: 'front-ppf',
                label: 'High-Impact Front TPU PPF',
                subtitle: 'Front bumper, full bonnet, front fenders & ORVM mirror caps',
                usesTpuFinish: true,
                isFullPpf: false,
                warranty: '5–7 Yr TPU',
                turnaround: '1 Day Studio Bay',
                prices: {
                    hatchback: { 'tpu-190': 18500, 'tpu-215': 22500 },
                    sedan: { 'tpu-190': 21500, 'tpu-215': 26000 },
                    suv: { 'tpu-190': 25000, 'tpu-215': 30500 },
                },
            },
            {
                key: 'full-ppf',
                label: 'Full-Body Self-Healing TPU PPF',
                subtitle: '100% painted panel wrap from bumper to bumper',
                usesTpuFinish: true,
                isFullPpf: true,
                warranty: '5–7+ Yr Full Wrap',
                turnaround: '2–3 Days Plotter Bay',
                prices: {
                    hatchback: { 'tpu-190': 48000, 'tpu-215': 62000 },
                    sedan: { 'tpu-190': 56000, 'tpu-215': 72000 },
                    suv: { 'tpu-190': 66000, 'tpu-215': 84000 },
                },
            },
            {
                key: 'graphene-10h',
                label: '10H Graphene Matrix Shield',
                subtitle: 'Multi-stage paint correction + dual 10H thermal hydrophobic barrier',
                usesTpuFinish: false,
                isFullPpf: false,
                warranty: 'Up to 5 Yr',
                turnaround: '1.5 Days IR Cured',
                prices: {
                    hatchback: 14999,
                    sedan: 17499,
                    suv: 20999,
                },
            },
            {
                key: 'ceramic-9h',
                label: '9H SiO₂ Ceramic Glass Coat',
                subtitle: 'Stage-2 swirl removal polish + mirror-clarity nano ceramic protection',
                usesTpuFinish: false,
                isFullPpf: false,
                warranty: '2–3 Yr',
                turnaround: '1 Day IR Cured',
                prices: {
                    hatchback: 9999,
                    sedan: 11999,
                    suv: 14499,
                },
            },
        ],
        finishes: [
            {
                key: '190-gloss',
                label: '190 µm Gloss TPU',
                specKey: 'tpu-190',
                stealthSurcharge: { front: 0, full: 0 },
            },
            {
                key: '215-gloss',
                label: '215 µm Pro Gloss TPU',
                specKey: 'tpu-215',
                stealthSurcharge: { front: 0, full: 0 },
            },
            {
                key: '215-stealth',
                label: '215 µm Satin Stealth',
                specKey: 'tpu-215',
                stealthSurcharge: { front: 2500, full: 6000 },
            },
        ],
        addons: [
            { id: 'glass-coat', label: 'Sunroof & Rain-Repel Glass', price: 1800, defaultSelected: false, freeOnFullPpf: false },
            { id: 'alloy-coat', label: '4 Alloy Wheels Ceramic Coat', price: 2200, defaultSelected: false, freeOnFullPpf: false },
            { id: 'edge-kit', label: 'Door Edges, Cups & Boot Sill', price: 1200, defaultSelected: false, freeOnFullPpf: true },
            { id: 'interior-shield', label: 'Interior Leather & Trim Shield', price: 2500, defaultSelected: false, freeOnFullPpf: false },
            { id: 'doorstep-pickup', label: 'Free Pickup & Drop (Krishnanagar)', price: 0, defaultSelected: true, freeOnFullPpf: false },
        ],
    },
    ctaBanner: {
        kicker: 'Free Paint Inspection · Krishnanagar & Nadia',
        title: 'Unsure whether to choose TPU PPF, 10H Graphene, or a Front-Impact Hybrid?',
        subtitle: 'Share your car model and daily driving conditions—our specialists will recommend the ideal thickness and send a clear panel-by-panel estimate.',
        primaryBtnLabel: 'Request Custom Studio Quote',
        secondaryBtnLabel: 'View Paint Correction & Spa',
    },
};

const deepClone = (obj) => JSON.parse(JSON.stringify(obj));

const cleanStr = (val, fallback = '') => {
    if (typeof val !== 'string') return fallback;
    return val;
};

const cleanNonEmptyStr = (val, fallback = '') => {
    if (typeof val !== 'string') return fallback;
    const t = val.trim();
    return t ? t : fallback;
};

const cleanNonNegNum = (val, fallback = 0) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
};

const cleanWhatsappDigits = (val, fallback = DEFAULT_PPF_STUDIO_CONFIG.whatsappBuilder.whatsappNumber) => {
    const digits = String(val || '').replace(/\D/g, '');
    return digits.length >= 10 && digits.length <= 15 ? digits : fallback;
};

const slugKey = (val, fallbackPrefix = 'item') => {
    const cleaned = String(val || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return cleaned || `${fallbackPrefix}-${Date.now()}`;
};

const normalizeSizePrices = (rawPrices, usesTpuFinish, fallbackPrices) => {
    const base = fallbackPrices || { hatchback: 15000, sedan: 17500, suv: 21000 };
    const out = {};
    for (const sizeKey of ['hatchback', 'sedan', 'suv']) {
        const rawEntry = rawPrices?.[sizeKey];
        const fallbackEntry = base[sizeKey];
        if (usesTpuFinish) {
            const fb190 = typeof fallbackEntry === 'object' ? fallbackEntry['tpu-190'] : Number(fallbackEntry || 18500);
            const fb215 = typeof fallbackEntry === 'object' ? fallbackEntry['tpu-215'] : Number(fallbackEntry || 22500);
            if (typeof rawEntry === 'object' && rawEntry !== null) {
                out[sizeKey] = {
                    'tpu-190': cleanNonNegNum(rawEntry['tpu-190'], fb190),
                    'tpu-215': cleanNonNegNum(rawEntry['tpu-215'], fb215),
                };
            } else {
                const flat = cleanNonNegNum(rawEntry, fb190);
                out[sizeKey] = { 'tpu-190': flat, 'tpu-215': Math.max(flat, fb215) };
            }
        } else {
            const fbVal = typeof fallbackEntry === 'object' ? fallbackEntry['tpu-190'] : Number(fallbackEntry || 12000);
            const val = typeof rawEntry === 'object' && rawEntry !== null
                ? (rawEntry['tpu-190'] ?? rawEntry['tpu-215'] ?? fbVal)
                : rawEntry;
            out[sizeKey] = cleanNonNegNum(val, fbVal);
        }
    }
    return out;
};

export const normalizePpfStudioConfig = (rawInput = null) => {
    const defaults = deepClone(DEFAULT_PPF_STUDIO_CONFIG);
    if (!rawInput || typeof rawInput !== 'object') return defaults;

    // 1. Hero
    if (rawInput.hero && typeof rawInput.hero === 'object') {
        defaults.hero.kicker = cleanNonEmptyStr(rawInput.hero.kicker, defaults.hero.kicker);
        defaults.hero.headline = cleanNonEmptyStr(rawInput.hero.headline, defaults.hero.headline);
        defaults.hero.lead = cleanNonEmptyStr(rawInput.hero.lead, defaults.hero.lead);
        defaults.hero.primaryCtaLabel = cleanNonEmptyStr(rawInput.hero.primaryCtaLabel, defaults.hero.primaryCtaLabel);
        defaults.hero.secondaryCtaLabel = cleanNonEmptyStr(rawInput.hero.secondaryCtaLabel, defaults.hero.secondaryCtaLabel);
        if (Array.isArray(rawInput.hero.specs) && rawInput.hero.specs.length > 0) {
            const specs = rawInput.hero.specs
                .map((s) => ({
                    highlight: cleanNonEmptyStr(s?.highlight, ''),
                    label: cleanNonEmptyStr(s?.label, ''),
                }))
                .filter((s) => s.highlight || s.label);
            if (specs.length > 0) defaults.hero.specs = specs;
        }
    }

    // 2. Media Slots (allow empty URL to fall back to SVG technical blueprint or custom R2 URL)
    if (rawInput.mediaSlots && typeof rawInput.mediaSlots === 'object') {
        for (const slotKey of Object.keys(defaults.mediaSlots)) {
            const incomingSlot = rawInput.mediaSlots[slotKey];
            if (incomingSlot && typeof incomingSlot === 'object') {
                const rawUrl = incomingSlot.url !== undefined
                    ? cleanStr(incomingSlot.url, defaults.mediaSlots[slotKey].url).trim()
                    : defaults.mediaSlots[slotKey].url;
                defaults.mediaSlots[slotKey] = {
                    url: sanitizeSafeUrl(rawUrl, ''),
                    alt: cleanNonEmptyStr(incomingSlot.alt, defaults.mediaSlots[slotKey].alt),
                    slotTitle: cleanNonEmptyStr(incomingSlot.slotTitle, defaults.mediaSlots[slotKey].slotTitle),
                    slotHint: cleanNonEmptyStr(incomingSlot.slotHint, defaults.mediaSlots[slotKey].slotHint),
                };
            }
        }
    }

    // 3. Comparison Section
    if (rawInput.comparisonSection && typeof rawInput.comparisonSection === 'object') {
        defaults.comparisonSection.kicker = cleanNonEmptyStr(rawInput.comparisonSection.kicker, defaults.comparisonSection.kicker);
        defaults.comparisonSection.title = cleanNonEmptyStr(rawInput.comparisonSection.title, defaults.comparisonSection.title);
        defaults.comparisonSection.subtitle = cleanNonEmptyStr(rawInput.comparisonSection.subtitle, defaults.comparisonSection.subtitle);
        if (Array.isArray(rawInput.comparisonSection.rows) && rawInput.comparisonSection.rows.length > 0) {
            const rows = rawInput.comparisonSection.rows
                .map((r) => ({
                    metric: cleanNonEmptyStr(r?.metric, ''),
                    ppf: cleanNonEmptyStr(r?.ppf, ''),
                    graphene: cleanNonEmptyStr(r?.graphene, ''),
                    ceramic: cleanNonEmptyStr(r?.ceramic, ''),
                }))
                .filter((r) => r.metric);
            if (rows.length > 0) defaults.comparisonSection.rows = rows;
        }
    }

    // 4. Showcase Cards
    if (rawInput.showcaseCards && typeof rawInput.showcaseCards === 'object') {
        for (const key of ['ppf', 'graphene', 'ceramic']) {
            const card = rawInput.showcaseCards[key];
            if (card && typeof card === 'object') {
                defaults.showcaseCards[key] = {
                    meta: cleanNonEmptyStr(card.meta, defaults.showcaseCards[key].meta),
                    title: cleanNonEmptyStr(card.title, defaults.showcaseCards[key].title),
                    desc: cleanNonEmptyStr(card.desc, defaults.showcaseCards[key].desc),
                };
            }
        }
    }

    // 5. Coverage Section & Plans & Panels
    if (rawInput.coverageSection && typeof rawInput.coverageSection === 'object') {
        defaults.coverageSection.kicker = cleanNonEmptyStr(rawInput.coverageSection.kicker, defaults.coverageSection.kicker);
        defaults.coverageSection.title = cleanNonEmptyStr(rawInput.coverageSection.title, defaults.coverageSection.title);
        defaults.coverageSection.subtitle = cleanNonEmptyStr(rawInput.coverageSection.subtitle, defaults.coverageSection.subtitle);
    }
    if (rawInput.coveragePlans && typeof rawInput.coveragePlans === 'object') {
        const validPanelSet = new Set(COVERAGE_PANEL_KEYS);
        const nextPlans = {};
        const entries = Object.entries(rawInput.coveragePlans);
        for (const [rawKey, plan] of entries) {
            if (!plan || typeof plan !== 'object') continue;
            const key = slugKey(rawKey, 'plan');
            const fallbackPlan = defaults.coveragePlans[key] || defaults.coveragePlans['front-impact'];
            const incomingZones = Array.isArray(plan.panelZones)
                ? plan.panelZones
                : (Array.isArray(plan.activeZones) ? plan.activeZones : fallbackPlan.panelZones);
            const normalizedZones = [...new Set(
                incomingZones.map((z) => String(z || '').trim().toLowerCase()).filter((z) => validPanelSet.has(z))
            )];
            const finalZones = normalizedZones.length > 0 ? normalizedZones : [...fallbackPlan.panelZones];
            nextPlans[key] = {
                label: cleanNonEmptyStr(plan.label, fallbackPlan.label),
                subtitle: cleanNonEmptyStr(plan.subtitle, fallbackPlan.subtitle),
                summary: cleanNonEmptyStr(plan.summary, fallbackPlan.summary),
                recommendedMaterial: cleanNonEmptyStr(plan.recommendedMaterial, fallbackPlan.recommendedMaterial),
                panelZones: finalZones,
                activeZones: [...finalZones],
            };
        }
        if (Object.keys(nextPlans).length > 0) {
            defaults.coveragePlans = nextPlans;
        }
    }
    if (rawInput.vulnerablePanels && typeof rawInput.vulnerablePanels === 'object') {
        for (const key of Object.keys(defaults.vulnerablePanels)) {
            const panel = rawInput.vulnerablePanels[key];
            if (panel && typeof panel === 'object') {
                defaults.vulnerablePanels[key] = {
                    label: cleanNonEmptyStr(panel.label, defaults.vulnerablePanels[key].label),
                    risk: cleanNonEmptyStr(panel.risk, defaults.vulnerablePanels[key].risk),
                    recommended: cleanNonEmptyStr(panel.recommended, defaults.vulnerablePanels[key].recommended),
                    detail: cleanNonEmptyStr(panel.detail, defaults.vulnerablePanels[key].detail),
                };
            }
        }
    }

    // 6. Material Specs
    if (rawInput.materialSpecs && typeof rawInput.materialSpecs === 'object') {
        for (const key of Object.keys(defaults.materialSpecs)) {
            const spec = rawInput.materialSpecs[key];
            if (spec && typeof spec === 'object') {
                defaults.materialSpecs[key] = {
                    tabLabel: cleanNonEmptyStr(spec.tabLabel, defaults.materialSpecs[key].tabLabel),
                    title: cleanNonEmptyStr(spec.title, defaults.materialSpecs[key].title),
                    gauge: cleanNonEmptyStr(spec.gauge, defaults.materialSpecs[key].gauge),
                    hardness: cleanNonEmptyStr(spec.hardness, defaults.materialSpecs[key].hardness),
                    uvBlock: cleanNonEmptyStr(spec.uvBlock, defaults.materialSpecs[key].uvBlock),
                    warranty: cleanNonEmptyStr(spec.warranty, defaults.materialSpecs[key].warranty),
                    highlight: cleanNonEmptyStr(spec.highlight, defaults.materialSpecs[key].highlight),
                    finish: cleanNonEmptyStr(spec.finish, defaults.materialSpecs[key].finish),
                };
            }
        }
    }

    // 7. Workflow Section & Steps
    if (rawInput.workflowSection && typeof rawInput.workflowSection === 'object') {
        defaults.workflowSection.kicker = cleanNonEmptyStr(rawInput.workflowSection.kicker, defaults.workflowSection.kicker);
        defaults.workflowSection.title = cleanNonEmptyStr(rawInput.workflowSection.title, defaults.workflowSection.title);
        defaults.workflowSection.subtitle = cleanNonEmptyStr(rawInput.workflowSection.subtitle, defaults.workflowSection.subtitle);
        defaults.workflowSection.warrantyCardTitle = cleanNonEmptyStr(rawInput.workflowSection.warrantyCardTitle, defaults.workflowSection.warrantyCardTitle);
        if (Array.isArray(rawInput.workflowSection.warrantyBullets) && rawInput.workflowSection.warrantyBullets.length > 0) {
            const bullets = rawInput.workflowSection.warrantyBullets.map((b) => String(b || '').trim()).filter(Boolean);
            if (bullets.length > 0) defaults.workflowSection.warrantyBullets = bullets;
        }
    }
    if (Array.isArray(rawInput.workflowSteps) && rawInput.workflowSteps.length > 0) {
        const steps = rawInput.workflowSteps
            .map((st, idx) => ({
                step: cleanNonEmptyStr(st?.step, String(idx + 1).padStart(2, '0')),
                title: cleanNonEmptyStr(st?.title, ''),
                desc: cleanNonEmptyStr(st?.desc, ''),
            }))
            .filter((st) => st.title);
        if (steps.length > 0) defaults.workflowSteps = steps;
    }

    // 8. Packages Section, Vehicle Sizes, Quote Tiers
    if (rawInput.packagesSection && typeof rawInput.packagesSection === 'object') {
        defaults.packagesSection.kicker = cleanNonEmptyStr(rawInput.packagesSection.kicker, defaults.packagesSection.kicker);
        defaults.packagesSection.title = cleanNonEmptyStr(rawInput.packagesSection.title, defaults.packagesSection.title);
        defaults.packagesSection.subtitle = cleanNonEmptyStr(rawInput.packagesSection.subtitle, defaults.packagesSection.subtitle);
        defaults.packagesSection.estimatorTitle = cleanNonEmptyStr(rawInput.packagesSection.estimatorTitle, defaults.packagesSection.estimatorTitle);
    }
    if (rawInput.vehicleSizes && typeof rawInput.vehicleSizes === 'object') {
        for (const key of ['hatchback', 'sedan', 'suv']) {
            const sz = rawInput.vehicleSizes[key];
            if (sz && typeof sz === 'object') {
                const factorRaw = Number(sz.surfaceFactor);
                const surfaceFactor = Number.isFinite(factorRaw) && factorRaw > 0 && factorRaw <= 5
                    ? Math.round(factorRaw * 100) / 100
                    : defaults.vehicleSizes[key].surfaceFactor;
                defaults.vehicleSizes[key] = {
                    ...defaults.vehicleSizes[key],
                    label: cleanNonEmptyStr(sz.label, defaults.vehicleSizes[key].label),
                    examples: cleanNonEmptyStr(sz.examples, defaults.vehicleSizes[key].examples),
                    surfaceFactor,
                };
            }
        }
    }
    if (Array.isArray(rawInput.quoteTiers) && rawInput.quoteTiers.length > 0) {
        const tiers = rawInput.quoteTiers
            .map((tier, idx) => {
                const fb = DEFAULT_PPF_STUDIO_CONFIG.quoteTiers[idx] || DEFAULT_PPF_STUDIO_CONFIG.quoteTiers[0];
                const tech = ['ppf', 'graphene', 'ceramic'].includes(tier?.tech) ? tier.tech : fb.tech;
                return {
                    id: slugKey(tier?.id || tier?.title, `tier-${idx + 1}`),
                    tech,
                    title: cleanNonEmptyStr(tier?.title, fb.title),
                    coverage: cleanNonEmptyStr(tier?.coverage, fb.coverage),
                    turnaround: cleanNonEmptyStr(tier?.turnaround, fb.turnaround),
                    warranty: cleanNonEmptyStr(tier?.warranty, fb.warranty),
                    prices: normalizeSizePrices(tier?.prices, tech === 'ppf', fb.prices),
                    catalogKeywords: Array.isArray(tier?.catalogKeywords) && tier.catalogKeywords.length > 0
                        ? tier.catalogKeywords.map((k) => String(k || '').trim()).filter(Boolean)
                        : fb.catalogKeywords,
                };
            })
            .filter((t) => t.title);
        if (tiers.length > 0) defaults.quoteTiers = tiers;
    }

    // 9. WhatsApp & Custom Package Builder
    if (rawInput.whatsappBuilder && typeof rawInput.whatsappBuilder === 'object') {
        const wb = rawInput.whatsappBuilder;
        if (typeof wb.enabled === 'boolean') defaults.whatsappBuilder.enabled = wb.enabled;
        defaults.whatsappBuilder.whatsappNumber = cleanWhatsappDigits(wb.whatsappNumber, defaults.whatsappBuilder.whatsappNumber);
        defaults.whatsappBuilder.kicker = cleanNonEmptyStr(wb.kicker, defaults.whatsappBuilder.kicker);
        defaults.whatsappBuilder.title = cleanNonEmptyStr(wb.title, defaults.whatsappBuilder.title);
        defaults.whatsappBuilder.subtitle = cleanNonEmptyStr(wb.subtitle, defaults.whatsappBuilder.subtitle);
        defaults.whatsappBuilder.carPlaceholder = cleanNonEmptyStr(wb.carPlaceholder, defaults.whatsappBuilder.carPlaceholder);

        if (Array.isArray(wb.packages) && wb.packages.length > 0) {
            const seenPkgKeys = new Set();
            const pkgs = wb.packages
                .map((pkg, idx) => {
                    const label = cleanNonEmptyStr(pkg?.label, '');
                    if (!label) return null;
                    let key = slugKey(pkg?.key || label, `pkg-${idx + 1}`);
                    while (seenPkgKeys.has(key)) key = `${key}-${idx + 1}`;
                    seenPkgKeys.add(key);
                    const usesTpuFinish = pkg?.usesTpuFinish !== false && pkg?.usesTpuFinish !== 'false';
                    const fbPkg = DEFAULT_PPF_STUDIO_CONFIG.whatsappBuilder.packages.find((p) => p.key === key)
                        || DEFAULT_PPF_STUDIO_CONFIG.whatsappBuilder.packages[0];
                    return {
                        key,
                        label,
                        subtitle: cleanNonEmptyStr(pkg?.subtitle, 'Custom protection package'),
                        usesTpuFinish,
                        isFullPpf: Boolean(pkg?.isFullPpf || key === 'full-ppf'),
                        warranty: cleanNonEmptyStr(pkg?.warranty, '5 Yr Warranty'),
                        turnaround: cleanNonEmptyStr(pkg?.turnaround, '1–2 Days Studio Bay'),
                        prices: normalizeSizePrices(pkg?.prices, usesTpuFinish, fbPkg.prices),
                    };
                })
                .filter(Boolean);
            if (pkgs.length > 0) defaults.whatsappBuilder.packages = pkgs;
        }

        if (Array.isArray(wb.finishes) && wb.finishes.length > 0) {
            const seenFinKeys = new Set();
            const finishes = wb.finishes
                .map((fin, idx) => {
                    const label = cleanNonEmptyStr(fin?.label, '');
                    if (!label) return null;
                    let key = slugKey(fin?.key || label, `finish-${idx + 1}`);
                    while (seenFinKeys.has(key)) key = `${key}-${idx + 1}`;
                    seenFinKeys.add(key);
                    const specKey = fin?.specKey === 'tpu-190' ? 'tpu-190' : 'tpu-215';
                    return {
                        key,
                        label,
                        specKey,
                        stealthSurcharge: {
                            front: cleanNonNegNum(fin?.stealthSurcharge?.front, 0),
                            full: cleanNonNegNum(fin?.stealthSurcharge?.full, 0),
                        },
                    };
                })
                .filter(Boolean);
            if (finishes.length > 0) defaults.whatsappBuilder.finishes = finishes;
        }

        if (Array.isArray(wb.addons)) {
            const seenAddonIds = new Set();
            defaults.whatsappBuilder.addons = wb.addons
                .map((addon, idx) => {
                    const label = cleanNonEmptyStr(addon?.label, '');
                    if (!label) return null;
                    let id = slugKey(addon?.id || label, `addon-${idx + 1}`);
                    while (seenAddonIds.has(id)) id = `${id}-${idx + 1}`;
                    seenAddonIds.add(id);
                    return {
                        id,
                        label,
                        price: cleanNonNegNum(addon?.price, 0),
                        defaultSelected: Boolean(addon?.defaultSelected),
                        freeOnFullPpf: Boolean(addon?.freeOnFullPpf),
                    };
                })
                .filter(Boolean);
        }

        const pkgKeys = new Set(defaults.whatsappBuilder.packages.map((p) => p.key));
        const reqDefaultPkg = cleanNonEmptyStr(wb.defaultPackageKey, defaults.whatsappBuilder.defaultPackageKey);
        defaults.whatsappBuilder.defaultPackageKey = pkgKeys.has(reqDefaultPkg)
            ? reqDefaultPkg
            : defaults.whatsappBuilder.packages[0]?.key || 'hybrid-shield';

        const finKeys = new Set(defaults.whatsappBuilder.finishes.map((f) => f.key));
        const reqDefaultFin = cleanNonEmptyStr(wb.defaultFinishKey, defaults.whatsappBuilder.defaultFinishKey);
        defaults.whatsappBuilder.defaultFinishKey = finKeys.has(reqDefaultFin)
            ? reqDefaultFin
            : defaults.whatsappBuilder.finishes[0]?.key || '215-gloss';
    }

    // 10. CTA Banner
    if (rawInput.ctaBanner && typeof rawInput.ctaBanner === 'object') {
        defaults.ctaBanner.kicker = cleanNonEmptyStr(rawInput.ctaBanner.kicker, defaults.ctaBanner.kicker);
        defaults.ctaBanner.title = cleanNonEmptyStr(rawInput.ctaBanner.title, defaults.ctaBanner.title);
        defaults.ctaBanner.subtitle = cleanNonEmptyStr(rawInput.ctaBanner.subtitle, defaults.ctaBanner.subtitle);
        defaults.ctaBanner.primaryBtnLabel = cleanNonEmptyStr(rawInput.ctaBanner.primaryBtnLabel, defaults.ctaBanner.primaryBtnLabel);
        defaults.ctaBanner.secondaryBtnLabel = cleanNonEmptyStr(rawInput.ctaBanner.secondaryBtnLabel, defaults.ctaBanner.secondaryBtnLabel);
    }

    return defaults;
};
