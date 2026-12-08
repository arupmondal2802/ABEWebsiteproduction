import * as state from '../../state.js';
import * as api from '../../api.js';
import { sortByPriceAscending } from '../../pages/servicePages.js';
import { processStepsMap } from '../serviceCard.js';
import { slugify } from '../../dom-helpers.js';
import { calculateServicePrice, isServicePriceHidden, escapeHtml } from '../../lib/utils.js';
import { navigate } from '../../router.js';

const CAR_WASH_PACKAGE_ORDER = [
    {
        key: 'daily-spark',
        label: 'Daily Spark',
        aliases: ['daily spark'],
        defaultDuration: '30–40 mins',
        tagline: 'Quick everyday wash'
    },
    {
        key: 'prime-polish',
        label: 'Prime Polish',
        aliases: ['prime polish'],
        defaultDuration: '45–60 mins',
        tagline: 'Wash + instant shine'
    },
    {
        key: 'corecare-wash',
        label: 'CoreCare Wash',
        aliases: ['corecare wash', 'core care wash', 'corecare'],
        defaultDuration: '60–75 mins',
        tagline: 'Deep clean + engine bay'
    },
    {
        key: 'deluxe-spa',
        label: 'Deluxe Spa',
        aliases: ['deluxe spa'],
        defaultDuration: '90–120 mins',
        tagline: 'Full detailing + rain shield'
    },
    {
        key: 'big-engine-360',
        label: '360° Big Engine Care',
        aliases: ['a big engine 360° car care', '360° big engine care', 'big engine 360', '360° car care'],
        defaultDuration: '3–4 hrs',
        tagline: 'Machine polish + restoration'
    }
];

export const CAR_WASH_COMPARISON_SECTIONS = [
    {
        section: 'Exterior & Wash Care',
        rows: [
            {
                feature: 'Exterior Foam Wash & Rinse',
                values: {
                    'daily-spark': { type: 'included', text: 'Included' },
                    'prime-polish': { type: 'included', text: 'Included' },
                    'corecare-wash': { type: 'included', text: 'Included · Deep' },
                    'deluxe-spa': { type: 'included', text: 'Included · Deep' },
                    'big-engine-360': { type: 'included', text: 'Included · Deep' }
                }
            },
            {
                feature: 'Tyre & Underbody Care',
                values: {
                    'daily-spark': { type: 'spec', text: 'Basic rinse' },
                    'prime-polish': { type: 'spec', text: 'Basic rinse' },
                    'corecare-wash': { type: 'spec', text: 'Deep clean' },
                    'deluxe-spa': { type: 'spec', text: 'Deep clean' },
                    'big-engine-360': { type: 'spec', text: 'Deep clean + dressing' }
                }
            },
            {
                feature: 'Glass Cleaning',
                values: {
                    'daily-spark': { type: 'spec', text: 'Basic wipe' },
                    'prime-polish': { type: 'spec', text: 'Detailed clean' },
                    'corecare-wash': { type: 'spec', text: 'Premium clean' },
                    'deluxe-spa': { type: 'spec', text: 'Rain-repellent' },
                    'big-engine-360': { type: 'spec', text: 'Rain-repellent' }
                }
            },
            {
                feature: 'Door Frame Cleaning',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'included', text: 'Included' },
                    'corecare-wash': { type: 'included', text: 'Included' },
                    'deluxe-spa': { type: 'included', text: 'Included' },
                    'big-engine-360': { type: 'included', text: 'Included' }
                }
            },
            {
                feature: 'Tyre Dressing',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'included', text: 'Included' },
                    'corecare-wash': { type: 'included', text: 'Included' },
                    'deluxe-spa': { type: 'included', text: 'Included' },
                    'big-engine-360': { type: 'included', text: 'Included' }
                }
            },
            {
                feature: 'Alloy & Wheel Detailing',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'spec', text: 'Basic clean' },
                    'corecare-wash': { type: 'spec', text: 'Deep clean' },
                    'deluxe-spa': { type: 'spec', text: 'Full detailing' },
                    'big-engine-360': { type: 'spec', text: 'Full restoration' }
                }
            },
            {
                feature: 'Underbody Deep Cleaning',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'included', text: 'Included' },
                    'deluxe-spa': { type: 'included', text: 'Included' },
                    'big-engine-360': { type: 'included', text: 'Included' }
                }
            },
            {
                feature: 'Rain Repellent Glass Coat',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'excluded', text: 'Not included' },
                    'deluxe-spa': { type: 'included', text: 'Included' },
                    'big-engine-360': { type: 'included', text: 'Included' }
                }
            }
        ]
    },
    {
        section: 'Interior Detailing & Hygiene',
        rows: [
            {
                feature: 'Interior Vacuum',
                values: {
                    'daily-spark': { type: 'spec', text: 'Basic seats & floor' },
                    'prime-polish': { type: 'spec', text: 'Deep seats & floor' },
                    'corecare-wash': { type: 'spec', text: 'Deep + boot' },
                    'deluxe-spa': { type: 'spec', text: 'Deep + boot & carpets' },
                    'big-engine-360': { type: 'spec', text: 'Complete revive' }
                }
            },
            {
                feature: 'Dashboard Cleaning',
                values: {
                    'daily-spark': { type: 'spec', text: 'Dusting' },
                    'prime-polish': { type: 'spec', text: 'Clean + polish' },
                    'corecare-wash': { type: 'spec', text: 'UV protection' },
                    'deluxe-spa': { type: 'spec', text: 'UV protection' },
                    'big-engine-360': { type: 'spec', text: 'UV + restoration' }
                }
            },
            {
                feature: 'Interior Perfume',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'included', text: 'Included' },
                    'corecare-wash': { type: 'included', text: 'Included' },
                    'deluxe-spa': { type: 'included', text: 'Included' },
                    'big-engine-360': { type: 'included', text: 'Included + odor care' }
                }
            },
            {
                feature: 'Carpet Cleaning',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'spec', text: 'Basic dry clean' },
                    'deluxe-spa': { type: 'spec', text: 'Deep clean' },
                    'big-engine-360': { type: 'spec', text: 'Deep + shampoo' }
                }
            },
            {
                feature: 'Interior Shampoo',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'excluded', text: 'Not included' },
                    'deluxe-spa': { type: 'spec', text: 'Spot shampoo' },
                    'big-engine-360': { type: 'spec', text: 'Full seats & roof' }
                }
            },
            {
                feature: 'Interior Polish & Treatment',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'excluded', text: 'Not included' },
                    'deluxe-spa': { type: 'spec', text: 'Partial trim care' },
                    'big-engine-360': { type: 'spec', text: 'Complete treatment' }
                }
            },
            {
                feature: 'Leather Care / Fabric Protection',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'excluded', text: 'Not included' },
                    'deluxe-spa': { type: 'optional', text: 'Optional add-on' },
                    'big-engine-360': { type: 'included', text: 'Included' }
                }
            }
        ]
    },
    {
        section: 'Gloss, Engine & Restoration',
        rows: [
            {
                feature: 'Water Spot Removal',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'spec', text: 'Basic' },
                    'corecare-wash': { type: 'spec', text: 'Advanced' },
                    'deluxe-spa': { type: 'spec', text: 'Advanced' },
                    'big-engine-360': { type: 'spec', text: 'Premium' }
                }
            },
            {
                feature: 'Instant Exterior Polish',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'spec', text: 'Spray polish' },
                    'corecare-wash': { type: 'spec', text: 'Spray polish' },
                    'deluxe-spa': { type: 'spec', text: 'Wax coat' },
                    'big-engine-360': { type: 'spec', text: 'Machine polish' }
                }
            },
            {
                feature: 'Wax / Sealant Protection',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'spec', text: 'Hand wax' },
                    'deluxe-spa': { type: 'spec', text: 'Premium wax' },
                    'big-engine-360': { type: 'spec', text: 'Ceramic sealant' }
                }
            },
            {
                feature: 'Engine Bay Cleaning',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'included', text: 'Included' },
                    'deluxe-spa': { type: 'included', text: 'Included' },
                    'big-engine-360': { type: 'included', text: 'Included · Detailed' }
                }
            },
            {
                feature: 'Tar & Bug Removal',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'excluded', text: 'Not included' },
                    'deluxe-spa': { type: 'included', text: 'Included' },
                    'big-engine-360': { type: 'included', text: 'Included' }
                }
            },
            {
                feature: 'Hard Water Stain Removal',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'spec', text: 'Basic' },
                    'deluxe-spa': { type: 'spec', text: 'Advanced' },
                    'big-engine-360': { type: 'spec', text: 'Advanced' }
                }
            },
            {
                feature: '360° Decontamination',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'excluded', text: 'Not included' },
                    'deluxe-spa': { type: 'excluded', text: 'Not included' },
                    'big-engine-360': { type: 'included', text: 'Clay bar + iron removal' }
                }
            },
            {
                feature: 'Machine Polish',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'excluded', text: 'Not included' },
                    'deluxe-spa': { type: 'excluded', text: 'Not included' },
                    'big-engine-360': { type: 'included', text: 'Stage 1 correction' }
                }
            },
            {
                feature: 'Headlight Restoration',
                values: {
                    'daily-spark': { type: 'excluded', text: 'Not included' },
                    'prime-polish': { type: 'excluded', text: 'Not included' },
                    'corecare-wash': { type: 'excluded', text: 'Not included' },
                    'deluxe-spa': { type: 'optional', text: 'Optional add-on' },
                    'big-engine-360': { type: 'included', text: 'Included' }
                }
            }
        ]
    }
];

const compareState = {
    category: 'Car Wash',
    packages: [],
    sections: [],
    selectedKeys: [],
    differencesOnly: false,
    isMobile: false,
    triggerEl: null,
    isLoading: false,
    error: ''
};

let modalListenersBound = false;
let mobileQuery = null;

const normalizeText = (value) => String(value || '').trim().toLowerCase();

const matchCarWashMeta = (service) => {
    const title = normalizeText(service?.title);
    const slug = normalizeText(service?.slug);
    return CAR_WASH_PACKAGE_ORDER.find(pkg =>
        pkg.aliases.some(alias => title === alias || title.includes(alias) || slug.includes(pkg.key))
    );
};

const extractServiceFeatures = (service) => {
    const list = [];
    if (Array.isArray(service?.includedFeatures)) {
        service.includedFeatures.forEach(item => {
            const label = typeof item === 'string' ? item : (item?.title || item?.name || '');
            if (label) list.push(label.trim());
        });
    }
    if (Array.isArray(service?.features)) {
        service.features.forEach(item => {
            const label = typeof item === 'string' ? item : (item?.title || item?.name || '');
            if (label) list.push(label.trim());
        });
    }
    if (list.length === 0 && Array.isArray(service?.highlights)) {
        service.highlights.forEach(item => {
            if (typeof item === 'string' && item.trim()) list.push(item.trim());
        });
    }
    if (list.length === 0 && service?.title && processStepsMap[service.title]) {
        processStepsMap[service.title].forEach(step => {
            if (step?.title) list.push(step.title.trim());
        });
    }
    const seen = new Set();
    return list.filter(item => {
        const key = item.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

const extractComparisonRecords = (service) => {
    const map = new Map();
    const table = service?.comparisonTable;
    if (Array.isArray(table)) {
        table.forEach(entry => {
            if (entry && typeof entry === 'object') {
                const name = entry.feature || entry.name || entry.label || entry.title;
                const val = entry.value ?? entry.status ?? entry.included;
                if (name) map.set(normalizeText(name), { label: String(name).trim(), rawValue: val });
            }
        });
    } else if (table && typeof table === 'object') {
        Object.entries(table).forEach(([k, v]) => {
            map.set(normalizeText(k), { label: k.trim(), rawValue: v });
        });
    }
    return map;
};

const normalizeRawCell = (rawValue) => {
    if (rawValue === true) return { type: 'included', text: 'Included' };
    if (rawValue === false || rawValue === null || rawValue === undefined) return { type: 'excluded', text: 'Not included' };
    const str = String(rawValue).trim();
    if (!str) return { type: 'excluded', text: 'Not included' };
    const lower = str.toLowerCase();
    if (['yes', 'true', 'included', '✓', 'check'].includes(lower)) return { type: 'included', text: 'Included' };
    if (['no', 'false', 'not included', 'none', '-', '×', 'cross'].includes(lower)) return { type: 'excluded', text: 'Not included' };
    if (lower.includes('optional')) return { type: 'optional', text: str };
    return { type: 'spec', text: str };
};

const buildCarWashComparisonData = (services) => {
    const sortedServices = sortByPriceAscending(services || []);
    const packages = [];
    const usedMetaKeys = new Set();

    // First anchor our curated Car Wash packages paired with live services when available
    CAR_WASH_PACKAGE_ORDER.forEach((meta) => {
        const matchedService = sortedServices.find(s => matchCarWashMeta(s)?.key === meta.key) || null;
        if (sortedServices.length > 0 && !matchedService) {
            // If API returned a curated subset, still include curated packages only if services wasn't intentionally filtered out?
            // Actually keeping all 5 standard tiers ensures comparison stays complete even during partial data.
        }
        usedMetaKeys.add(meta.key);
        packages.push({
            key: matchedService?.id || meta.key,
            matrixKey: meta.key,
            title: matchedService?.title || meta.label,
            tagline: meta.tagline,
            duration: matchedService?.estimatedTime || meta.defaultDuration,
            service: matchedService
        });
    });

    // Append any custom Car Wash services returned from backend that are not in the 5 standard tiers
    sortedServices.forEach((service) => {
        const matchedMeta = matchCarWashMeta(service);
        if (!matchedMeta || !usedMetaKeys.has(matchedMeta.key)) {
            const customKey = service.id || slugify(service.title);
            packages.push({
                key: customKey,
                matrixKey: customKey,
                title: service.title,
                tagline: service.estimatedTime || 'Doorstep wash package',
                duration: service.estimatedTime || 'Standard slot',
                service
            });
        }
    });

    // Reorder packages to follow cheapest-first service pricing when live services are matched
    packages.sort((a, b) => {
        const orderA = CAR_WASH_PACKAGE_ORDER.findIndex(m => m.key === a.matrixKey);
        const orderB = CAR_WASH_PACKAGE_ORDER.findIndex(m => m.key === b.matrixKey);
        if (a.service && b.service) {
            const pA = parseFloat(calculateServicePrice(a.service).price) || Infinity;
            const pB = parseFloat(calculateServicePrice(b.service).price) || Infinity;
            if (pA !== pB) return pA - pB;
        }
        return (orderA === -1 ? 99 : orderA) - (orderB === -1 ? 99 : orderB);
    });

    const sections = CAR_WASH_COMPARISON_SECTIONS.map(sec => ({
        section: sec.section,
        rows: sec.rows.map(row => {
            const values = {};
            packages.forEach(pkg => {
                if (row.values[pkg.matrixKey]) {
                    values[pkg.key] = row.values[pkg.matrixKey];
                } else if (pkg.service) {
                    const compMap = extractComparisonRecords(pkg.service);
                    const compMatch = compMap.get(normalizeText(row.feature));
                    if (compMatch) {
                        values[pkg.key] = normalizeRawCell(compMatch.rawValue);
                    } else {
                        const featureList = extractServiceFeatures(pkg.service).map(normalizeText);
                        const hasFeature = featureList.some(f =>
                            f.includes(normalizeText(row.feature)) || normalizeText(row.feature).includes(f)
                        );
                        values[pkg.key] = hasFeature
                            ? { type: 'included', text: 'Included' }
                            : { type: 'excluded', text: 'Not included' };
                    }
                } else {
                    values[pkg.key] = { type: 'excluded', text: 'Not included' };
                }
            });
            return { feature: row.feature, values };
        })
    }));

    return { packages, sections };
};

const buildDynamicComparisonData = (services) => {
    const sortedServices = sortByPriceAscending(services || []);
    const packages = sortedServices.map(service => ({
        key: service.id || slugify(service.title),
        matrixKey: service.id || slugify(service.title),
        title: service.title,
        tagline: service.estimatedTime || 'Detailing & protection',
        duration: service.estimatedTime || 'Slot scheduled',
        service
    }));

    if (packages.length === 0) {
        return { packages: [], sections: [] };
    }

    const overviewRows = [];
    if (packages.some(p => p.service?.estimatedTime)) {
        const values = {};
        packages.forEach(p => {
            values[p.key] = {
                type: 'spec',
                text: p.service?.estimatedTime || 'Flexible slot'
            };
        });
        overviewRows.push({ feature: 'Estimated Service Time', values });
    }

    // Collect specifications & comparisonTable entries
    const specKeyMap = new Map();
    packages.forEach(p => {
        const specs = p.service?.specifications && typeof p.service.specifications === 'object'
            ? Object.entries(p.service.specifications)
            : [];
        specs.forEach(([k]) => {
            const norm = normalizeText(k);
            if (norm && !specKeyMap.has(norm)) specKeyMap.set(norm, k.trim());
        });

        const compMap = extractComparisonRecords(p.service);
        compMap.forEach((entry, norm) => {
            if (norm && !specKeyMap.has(norm)) specKeyMap.set(norm, entry.label);
        });
    });

    const specRows = [];
    specKeyMap.forEach((label, normKey) => {
        const values = {};
        packages.forEach(p => {
            const compMap = extractComparisonRecords(p.service);
            const compEntry = compMap.get(normKey);
            if (compEntry) {
                values[p.key] = normalizeRawCell(compEntry.rawValue);
                return;
            }
            const specs = p.service?.specifications && typeof p.service.specifications === 'object'
                ? Object.entries(p.service.specifications)
                : [];
            const matchedSpec = specs.find(([k]) => normalizeText(k) === normKey);
            if (matchedSpec) {
                values[p.key] = normalizeRawCell(matchedSpec[1]);
            } else {
                values[p.key] = { type: 'excluded', text: 'Not specified' };
            }
        });
        specRows.push({ feature: label, values });
    });

    // Collect union of all includedFeatures / features / process steps
    const featureLabels = new Map();
    const packageFeatureSets = new Map();

    packages.forEach(p => {
        const list = extractServiceFeatures(p.service);
        const normSet = new Set();
        list.forEach(label => {
            const norm = normalizeText(label);
            if (!norm) return;
            normSet.add(norm);
            if (!featureLabels.has(norm) && !specKeyMap.has(norm)) {
                featureLabels.set(norm, label);
            }
        });
        packageFeatureSets.set(p.key, normSet);
    });

    const featureRows = [];
    featureLabels.forEach((label, normKey) => {
        const values = {};
        packages.forEach(p => {
            const set = packageFeatureSets.get(p.key);
            const included = set?.has(normKey);
            values[p.key] = included
                ? { type: 'included', text: 'Included' }
                : { type: 'excluded', text: 'Not included' };
        });
        featureRows.push({ feature: label, values });
    });

    const sections = [];
    if (overviewRows.length > 0) {
        sections.push({ section: 'Service Overview', rows: overviewRows });
    }
    if (specRows.length > 0) {
        sections.push({ section: 'Specifications & Coverage', rows: specRows });
    }
    if (featureRows.length > 0) {
        sections.push({ section: 'Included Steps & Features', rows: featureRows });
    }

    return { packages, sections };
};

const pickDefaultSelectedKeys = (packages, maxCols, initialIds = []) => {
    if (!Array.isArray(packages) || packages.length === 0) return [];
    const targetCount = Math.min(maxCols, packages.length);

    if (Array.isArray(initialIds) && initialIds.length > 0) {
        const valid = initialIds.filter(id => packages.some(p => p.key === id)).slice(0, targetCount);
        packages.forEach(p => {
            if (valid.length < targetCount && !valid.includes(p.key)) valid.push(p.key);
        });
        if (valid.length > 0) return valid;
    }

    if (packages.length <= targetCount) {
        return packages.map(p => p.key);
    }

    // Spread picks across entry, popular mid-tier, and premium when comparing 3+ tiers
    if (targetCount === 3 && packages.length >= 5) {
        return [packages[0].key, packages[2].key, packages[3].key];
    }
    if (targetCount === 2 && packages.length >= 4) {
        return [packages[0].key, packages[2].key];
    }
    return packages.slice(0, targetCount).map(p => p.key);
};

const getMaxVisibleColumns = () => (compareState.isMobile ? 2 : 3);

const rowHasDifferences = (row, visiblePackages) => {
    if (visiblePackages.length <= 1) return false;
    const signatures = visiblePackages.map(pkg => {
        const cell = row.values[pkg.key] || { type: 'excluded', text: 'Not included' };
        return `${cell.type}::${normalizeText(cell.text)}`;
    });
    return new Set(signatures).size > 1;
};

const renderCellContent = (cell) => {
    const safeCell = cell || { type: 'excluded', text: 'Not included' };
    const text = escapeHtml(safeCell.text);

    if (safeCell.type === 'included') {
        return `
            <span class="compare-cell-badge compare-cell-included">
                <i class="fas fa-check-circle" aria-hidden="true"></i>
                <span>${text}</span>
            </span>
        `;
    }
    if (safeCell.type === 'excluded') {
        return `
            <span class="compare-cell-badge compare-cell-excluded">
                <i class="fas fa-minus-circle" aria-hidden="true"></i>
                <span>${text}</span>
            </span>
        `;
    }
    if (safeCell.type === 'optional') {
        return `
            <span class="compare-cell-badge compare-cell-optional">
                <i class="fas fa-plus-circle" aria-hidden="true"></i>
                <span>${text}</span>
            </span>
        `;
    }
    return `
        <span class="compare-cell-badge compare-cell-spec">
            <i class="fas fa-check" aria-hidden="true"></i>
            <span>${text}</span>
        </span>
    `;
};

const renderPackagePriceSummary = (pkg) => {
    const service = pkg.service;
    if (!service) {
        return {
            priceHtml: '<span class="compare-col-price compare-col-price-muted">Select vehicle for price</span>',
            actionHtml: `<a href="/services/car-wash" data-compare-link="/services/car-wash" class="compare-col-cta compare-col-cta-secondary">View Packages</a>`
        };
    }

    const priceHidden = isServicePriceHidden(service);
    const serviceUrl = `/services/${slugify(service.segment)}/${service.slug}`;

    if (priceHidden) {
        return {
            priceHtml: `
                <div class="compare-col-price-wrap">
                    <span class="compare-col-price compare-col-price-locked">
                        <i class="fas fa-lock" aria-hidden="true"></i>
                        <span>Verify mobile to unlock</span>
                    </span>
                </div>
            `,
            actionHtml: `
                <button type="button" class="compare-col-cta compare-col-cta-primary" data-compare-action="get-prices" data-service-id="${escapeHtml(service.id)}">
                    Get Prices
                </button>
                <a href="${escapeHtml(serviceUrl)}" class="compare-col-details-link" data-compare-link="${escapeHtml(serviceUrl)}">View Details</a>
            `
        };
    }

    const { price, mrp, isStartingPrice } = calculateServicePrice(service);
    const selectedCarInfo = state.getActiveCarInfo();
    const selectedVariant = selectedCarInfo?.selectedVariant;

    let priceHtml = '';
    if (price === 0 && !selectedVariant) {
        priceHtml = `<span class="compare-col-price compare-col-price-muted">Select car for exact price</span>`;
    } else if (price === 0) {
        priceHtml = `<span class="compare-col-price compare-col-price-muted">Price on request</span>`;
    } else {
        const prefix = isStartingPrice ? 'From ' : '';
        const discount = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
        priceHtml = `
            <div class="compare-col-price-wrap">
                <span class="compare-col-price">${prefix}₹${price.toLocaleString('en-IN')}</span>
                ${mrp > price ? `<del class="compare-col-mrp">₹${mrp.toLocaleString('en-IN')}</del>` : ''}
                ${discount > 0 ? `<span class="compare-col-discount">${discount}% OFF</span>` : ''}
            </div>
        `;
    }

    return {
        priceHtml,
        actionHtml: `
            <button type="button" class="compare-col-cta compare-col-cta-primary" data-compare-action="book-now" data-service-id="${escapeHtml(service.id)}">
                Book Now
            </button>
            <a href="${escapeHtml(serviceUrl)}" class="compare-col-details-link" data-compare-link="${escapeHtml(serviceUrl)}">View Details</a>
        `
    };
};

const ensureModalElement = () => {
    let modal = document.getElementById('compare-packages-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'compare-packages-modal';
    modal.className = 'modal-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'compare-modal-title');

    modal.innerHTML = `
        <div class="modal-content compare-modal-content">
            <div class="modal-header compare-modal-header">
                <div class="compare-modal-title-group">
                    <h3 id="compare-modal-title" tabindex="-1">Compare Packages</h3>
                    <p id="compare-modal-subtitle" class="compare-modal-subtitle"></p>
                </div>
                <button type="button" id="compare-modal-close-btn" class="modal-nav-btn compare-modal-close-btn" aria-label="Close comparison dialog">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
            <div id="compare-modal-body" class="modal-body compare-modal-body"></div>
        </div>
    `;

    document.body.appendChild(modal);
    return modal;
};

const bindModalEvents = () => {
    if (modalListenersBound) return;
    modalListenersBound = true;

    const modal = ensureModalElement();

    if (typeof window.matchMedia === 'function') {
        mobileQuery = window.matchMedia('(max-width: 899px)');
        compareState.isMobile = mobileQuery.matches;
        const onViewportChange = (e) => {
            compareState.isMobile = e.matches;
            if (!modal.classList.contains('hidden')) {
                normalizeSelectedKeys();
                renderCompareModalBody();
            }
        };
        if (typeof mobileQuery.addEventListener === 'function') {
            mobileQuery.addEventListener('change', onViewportChange);
        } else if (typeof mobileQuery.addListener === 'function') {
            mobileQuery.addListener(onViewportChange);
        }
    }

    modal.addEventListener('click', async (e) => {
        if (e.target === modal) {
            closeComparePackagesModal();
            return;
        }

        if (e.target.closest('#compare-modal-close-btn')) {
            closeComparePackagesModal();
            return;
        }

        const catBtn = e.target.closest('[data-compare-category]');
        if (catBtn) {
            const nextCategory = catBtn.dataset.compareCategory;
            if (nextCategory && nextCategory !== compareState.category) {
                await loadAndRenderCategory(nextCategory);
            }
            return;
        }

        const diffBtn = e.target.closest('#compare-differences-toggle');
        if (diffBtn) {
            compareState.differencesOnly = !compareState.differencesOnly;
            renderCompareModalBody();
            return;
        }

        const resetDiffBtn = e.target.closest('#compare-reset-diff-btn');
        if (resetDiffBtn) {
            compareState.differencesOnly = false;
            renderCompareModalBody();
            return;
        }

        const vehicleBtn = e.target.closest('#compare-select-vehicle-btn');
        if (vehicleBtn) {
            closeComparePackagesModal();
            if (state.isLoggedIn) {
                sessionStorage.setItem('carSelectReturnTo', window.location.pathname);
                await navigate('/my-cars');
            } else {
                const { openCarSelectorModal } = await import('./carSelectorModal.js');
                await openCarSelectorModal({ addMode: false });
            }
            return;
        }

        const actionBtn = e.target.closest('[data-compare-action]');
        if (actionBtn) {
            const action = actionBtn.dataset.compareAction;
            const serviceId = actionBtn.dataset.serviceId;
            const service = state.services.find(s => s.id === serviceId) || null;
            closeComparePackagesModal();

            if (action === 'get-prices' || (service && isServicePriceHidden(service))) {
                const { openGetPricesModal } = await import('./getPricesModal.js');
                await openGetPricesModal(service);
            } else if (action === 'book-now' && service) {
                const { openBookingModal } = await import('./bookingModal.js');
                openBookingModal(service.id, true, []);
            }
            return;
        }

        const detailLink = e.target.closest('[data-compare-link]');
        if (detailLink) {
            e.preventDefault();
            const href = detailLink.dataset.compareLink;
            closeComparePackagesModal();
            if (href) await navigate(href);
        }
    });

    modal.addEventListener('change', (e) => {
        const select = e.target.closest('.compare-package-select');
        if (!select) return;

        const slotIndex = parseInt(select.dataset.slotIndex, 10);
        const newKey = select.value;
        if (Number.isNaN(slotIndex) || !newKey) return;

        const maxCols = getMaxVisibleColumns();
        const visibleSlice = compareState.selectedKeys.slice(0, maxCols);
        const existingIndex = visibleSlice.indexOf(newKey);

        if (existingIndex !== -1 && existingIndex !== slotIndex) {
            const displaced = compareState.selectedKeys[slotIndex];
            compareState.selectedKeys[existingIndex] = displaced;
        }
        compareState.selectedKeys[slotIndex] = newKey;
        renderCompareModalBody();
    });
};

const normalizeSelectedKeys = () => {
    const maxCols = getMaxVisibleColumns();
    const targetCount = Math.min(maxCols, compareState.packages.length);
    const valid = compareState.selectedKeys.filter(k => compareState.packages.some(p => p.key === k));

    const deduped = [];
    valid.forEach(k => {
        if (!deduped.includes(k)) deduped.push(k);
    });

    compareState.packages.forEach(p => {
        if (deduped.length < Math.min(3, compareState.packages.length) && !deduped.includes(p.key)) {
            deduped.push(p.key);
        }
    });

    if (deduped.length < targetCount) {
        compareState.packages.forEach(p => {
            if (deduped.length < targetCount && !deduped.includes(p.key)) {
                deduped.push(p.key);
            }
        });
    }

    compareState.selectedKeys = deduped;
};

const renderCompareModalBody = () => {
    const body = document.getElementById('compare-modal-body');
    const titleEl = document.getElementById('compare-modal-title');
    const subtitleEl = document.getElementById('compare-modal-subtitle');
    if (!body) return;

    if (titleEl) {
        titleEl.textContent = `Compare ${compareState.category} Packages`;
    }
    if (subtitleEl) {
        subtitleEl.textContent = compareState.category === 'Car Care'
            ? 'Side-by-side coating & detailing breakdown'
            : 'Side-by-side doorstep wash & detailing breakdown';
    }

    if (compareState.isLoading) {
        body.innerHTML = `
            <div class="compare-loading-state">
                <div class="loading-spinner"></div>
                <p>Loading ${escapeHtml(compareState.category)} packages...</p>
            </div>
        `;
        return;
    }

    if (compareState.error) {
        body.innerHTML = `
            <div class="compare-empty-state">
                <i class="fas fa-exclamation-circle" aria-hidden="true"></i>
                <h4>Unable to load packages</h4>
                <p>${escapeHtml(compareState.error)}</p>
            </div>
        `;
        return;
    }

    const packages = compareState.packages;
    if (packages.length === 0) {
        body.innerHTML = `
            <div class="compare-empty-state">
                <i class="fas fa-layer-group" aria-hidden="true"></i>
                <h4>No packages to compare yet</h4>
                <p>Packages for ${escapeHtml(compareState.category)} will appear here once available.</p>
            </div>
        `;
        return;
    }

    const maxCols = Math.min(getMaxVisibleColumns(), packages.length);
    const activeKeys = compareState.selectedKeys.slice(0, maxCols);
    const activePackages = activeKeys
        .map(k => packages.find(p => p.key === k))
        .filter(Boolean);

    const selectedCarInfo = state.getActiveCarInfo();
    const selectedVariant = selectedCarInfo?.selectedVariant;
    const carLabel = selectedVariant
        ? `${selectedVariant.brand || ''} ${selectedVariant.model || ''}`.trim()
        : '';
    const carMeta = [selectedVariant?.tag, selectedVariant?.fuel_type].filter(Boolean).join(' · ');

    // Compute difference counts across all rows for active columns
    const totalRows = compareState.sections.reduce((acc, s) => acc + s.rows.length, 0);
    const diffCount = compareState.sections.reduce(
        (acc, s) => acc + s.rows.filter(r => rowHasDifferences(r, activePackages)).length,
        0
    );

    const visibleSections = compareState.sections
        .map(sec => ({
            section: sec.section,
            rows: compareState.differencesOnly
                ? sec.rows.filter(r => rowHasDifferences(r, activePackages))
                : sec.rows
        }))
        .filter(sec => sec.rows.length > 0);

    const visibleRowCount = visibleSections.reduce((acc, s) => acc + s.rows.length, 0);

    const controlsHtml = `
        <div class="compare-topbar">
            <div class="compare-vehicle-context">
                <div class="compare-vehicle-text">
                    <i class="fas ${selectedVariant ? 'fa-car' : 'fa-car-side'}" aria-hidden="true"></i>
                    ${selectedVariant
                        ? `<span>Pricing for <strong>${escapeHtml(carLabel)}</strong>${carMeta ? ` (${escapeHtml(carMeta)})` : ''}</span>`
                        : `<span>Select your car for exact vehicle-size pricing</span>`}
                </div>
                <button type="button" id="compare-select-vehicle-btn" class="compare-text-action">
                    ${selectedVariant ? 'Change Car' : 'Select Car'}
                </button>
            </div>

            <div class="compare-toolbar">
                <div class="compare-category-tabs" role="tablist" aria-label="Service category">
                    <button type="button" role="tab" aria-selected="${compareState.category === 'Car Wash'}" class="compare-category-tab ${compareState.category === 'Car Wash' ? 'active' : ''}" data-compare-category="Car Wash">Car Wash</button>
                    <button type="button" role="tab" aria-selected="${compareState.category === 'Car Care'}" class="compare-category-tab ${compareState.category === 'Car Care' ? 'active' : ''}" data-compare-category="Car Care">Car Care</button>
                </div>

                <div class="compare-diff-controls">
                    <span class="compare-row-count" aria-live="polite">
                        ${compareState.differencesOnly
                            ? `Showing ${visibleRowCount} of ${totalRows} features`
                            : `${totalRows} features · ${diffCount} differences`}
                    </span>
                    <button type="button" id="compare-differences-toggle" class="compare-switch-btn" role="switch" aria-checked="${compareState.differencesOnly}">
                        <span class="compare-switch-track" aria-hidden="true">
                            <span class="compare-switch-thumb"></span>
                        </span>
                        <span class="compare-switch-label">Show differences only</span>
                    </button>
                </div>
            </div>
        </div>
    `;

    const columnsHeaderHtml = `
        <div class="compare-sticky-headers" style="--compare-cols: ${activePackages.length};">
            <div class="compare-corner-cell">
                <span class="compare-corner-kicker">Comparing ${activePackages.length} of ${packages.length} packages</span>
                <span class="compare-corner-hint">Use dropdowns to swap packages</span>
            </div>
            ${activePackages.map((pkg, idx) => {
                const { priceHtml, actionHtml } = renderPackagePriceSummary(pkg);
                return `
                    <div class="compare-pkg-header-card">
                        <div class="compare-pkg-picker-wrap">
                            <label class="sr-only" for="compare-slot-select-${idx}">Package ${idx + 1}</label>
                            <select id="compare-slot-select-${idx}" class="compare-package-select" data-slot-index="${idx}">
                                ${packages.map(opt => `
                                    <option value="${escapeHtml(opt.key)}" ${opt.key === pkg.key ? 'selected' : ''}>
                                        ${escapeHtml(opt.title)}
                                    </option>
                                `).join('')}
                            </select>
                        </div>
                        <div class="compare-pkg-meta">
                            <span>${escapeHtml(pkg.duration)}</span>
                            ${pkg.tagline && pkg.tagline !== pkg.duration ? `<span>· ${escapeHtml(pkg.tagline)}</span>` : ''}
                        </div>
                        <div class="compare-pkg-price-slot">
                            ${priceHtml}
                        </div>
                        <div class="compare-pkg-actions">
                            ${actionHtml}
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;

    let matrixBodyHtml = '';
    if (visibleSections.length === 0) {
        matrixBodyHtml = `
            <div class="compare-empty-diff-state">
                <i class="fas fa-equals" aria-hidden="true"></i>
                <h4>Selected packages match across all listed features</h4>
                <p>Swap one of the dropdowns above to compare a different tier, or view all features again.</p>
                <button type="button" id="compare-reset-diff-btn" class="compare-col-cta compare-col-cta-primary">Show All Features</button>
            </div>
        `;
    } else {
        matrixBodyHtml = `
            <div class="compare-matrix-body" style="--compare-cols: ${activePackages.length};">
                ${visibleSections.map(sec => `
                    <div class="compare-section-group">
                        <div class="compare-section-heading">${escapeHtml(sec.section)}</div>
                        ${sec.rows.map(row => {
                            const hasDiff = rowHasDifferences(row, activePackages);
                            return `
                                <div class="compare-matrix-row ${hasDiff ? 'has-difference' : ''}">
                                    <div class="compare-feature-cell">
                                        <span class="compare-feature-name">${escapeHtml(row.feature)}</span>
                                    </div>
                                    ${activePackages.map(pkg => `
                                        <div class="compare-value-cell" data-pkg-label="${escapeHtml(pkg.title)}">
                                            ${renderCellContent(row.values[pkg.key])}
                                        </div>
                                    `).join('')}
                                </div>
                            `;
                        }).join('')}
                    </div>
                `).join('')}
            </div>
        `;
    }

    body.innerHTML = `
        ${controlsHtml}
        <div class="compare-scroll-region">
            ${columnsHeaderHtml}
            ${matrixBodyHtml}
        </div>
    `;
};

const loadAndRenderCategory = async (category, initialPackageIds = []) => {
    compareState.category = category;
    compareState.error = '';

    let categoryServices = state.services.filter(
        s => s.segment?.trim().toLowerCase() === category.toLowerCase()
    );

    if (categoryServices.length === 0) {
        compareState.isLoading = true;
        renderCompareModalBody();
        try {
            const fetched = await api.fetchServicesByCategory(category);
            if (Array.isArray(fetched) && fetched.length > 0) {
                state.setServices(fetched);
                categoryServices = state.services.filter(
                    s => s.segment?.trim().toLowerCase() === category.toLowerCase()
                );
            }
        } catch (err) {
            console.error(`Compare modal failed to fetch ${category} services:`, err);
            if (category !== 'Car Wash') {
                compareState.error = 'Could not load packages right now. Please try again.';
            }
        } finally {
            compareState.isLoading = false;
        }
    }

    const built = category.toLowerCase() === 'car wash'
        ? buildCarWashComparisonData(categoryServices)
        : buildDynamicComparisonData(categoryServices);

    compareState.packages = built.packages;
    compareState.sections = built.sections;
    compareState.selectedKeys = pickDefaultSelectedKeys(
        built.packages,
        Math.min(3, built.packages.length),
        initialPackageIds
    );
    normalizeSelectedKeys();
    renderCompareModalBody();
};

export const openComparePackagesModal = async ({
    category = 'Car Wash',
    initialPackageIds = [],
    triggerEl = null
} = {}) => {
    const modal = ensureModalElement();
    bindModalEvents();

    compareState.triggerEl = triggerEl || document.activeElement;
    compareState.differencesOnly = false;
    compareState.isMobile = typeof window.matchMedia === 'function'
        ? window.matchMedia('(max-width: 899px)').matches
        : window.innerWidth < 900;

    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    await loadAndRenderCategory(category, initialPackageIds);

    const titleEl = document.getElementById('compare-modal-title');
    if (titleEl && typeof titleEl.focus === 'function') {
        titleEl.focus({ preventScroll: true });
    }
};

export const closeComparePackagesModal = () => {
    const modal = document.getElementById('compare-packages-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
    document.body.style.overflow = '';

    const triggerEl = compareState.triggerEl;
    compareState.triggerEl = null;
    if (triggerEl && typeof triggerEl.focus === 'function' && document.contains(triggerEl)) {
        triggerEl.focus({ preventScroll: true });
    }
};
