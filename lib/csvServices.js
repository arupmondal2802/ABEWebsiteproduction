// Pure, runtime-agnostic CSV parser, smart header matcher, column mapper, validator, and serializer.
// Shared cleanly by the Admin UI (pages/adminServices.js), dev/Node servers, and Cloudflare Worker.

export const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_BULK_SERVICES_ROWS = 500;

export const CANONICAL_SERVICE_SEGMENTS = [
    'Car Wash',
    'Car Care',
    'Denting & Painting',
    'Tyre Replacement',
    'Battery Replacement',
    'Servicing',
    'Our Products',
    'Spare Parts',
];

const SEGMENT_BY_LOWER = new Map(CANONICAL_SERVICE_SEGMENTS.map((s) => [s.toLowerCase(), s]));

export const CAR_SIZE_TAGS = ['micro', 'hatchback', 'sedan', 'crossover', 'suv', 'luxury'];

export const SERVICE_CSV_COLUMNS = [
    'id',
    'segment',
    'title',
    'price',
    'mrp',
    'sizePricing',
    'tagline',
    'estimatedTime',
    'promoText',
    'description',
    'productCategoryId',
    'isAddon',
    'imageUrls',
    'galleryUrls',
    'features',
    'includedFeatures',
    'specifications',
    'addons',
    'tyre_brand',
    'tyre_model',
    'tyre_width',
    'tyre_profile',
    'tyre_radius',
    'tyre_loadIndex',
    'tyre_speedRating',
    'comparisonTable',
    'faqs',
];

export const TARGET_SERVICE_FIELDS = [
    { key: '', label: '— Ignore column —' },
    { key: 'title', label: 'Title * (Required)' },
    { key: 'segment', label: 'Category / Segment * (Required)' },
    { key: 'id', label: 'Service ID (optional; updates if matched)' },
    { key: 'price', label: 'Price (₹)' },
    { key: 'mrp', label: 'MRP (₹ or size map)' },
    { key: 'sizePricing', label: 'Size Pricing (JSON or size:price | ...)' },
    { key: 'tagline', label: 'Tagline' },
    { key: 'estimatedTime', label: 'Estimated Time' },
    { key: 'promoText', label: 'Promo / Offer Badge' },
    { key: 'description', label: 'Description' },
    { key: 'productCategoryId', label: 'Product Category (ID or Name)' },
    { key: 'isAddon', label: 'Is Add-on (true/false)' },
    { key: 'imageUrls', label: 'Image URLs (mergeable)' },
    { key: 'galleryUrls', label: 'Gallery URLs (mergeable)' },
    { key: 'features', label: 'Features (mergeable)' },
    { key: 'includedFeatures', label: 'Included Features (mergeable)' },
    { key: 'specifications', label: 'Specifications (mergeable Key:Value)' },
    { key: 'addons', label: 'Add-ons (mergeable Name:Price)' },
    { key: 'tyre_brand', label: 'Tyre Brand' },
    { key: 'tyre_model', label: 'Tyre Model' },
    { key: 'tyre_width', label: 'Tyre Width' },
    { key: 'tyre_profile', label: 'Tyre Profile' },
    { key: 'tyre_radius', label: 'Tyre Radius' },
    { key: 'tyre_loadIndex', label: 'Tyre Load Index' },
    { key: 'tyre_speedRating', label: 'Tyre Speed Rating' },
    { key: 'comparisonTable', label: 'Comparison Table (JSON)' },
    { key: 'faqs', label: 'FAQs (JSON)' },
    ...CAR_SIZE_TAGS.map((tag) => ({
        key: `sizePrice:${tag}`,
        label: `Size Price — ${tag.charAt(0).toUpperCase() + tag.slice(1)}`,
    })),
    ...CAR_SIZE_TAGS.map((tag) => ({
        key: `sizeMrp:${tag}`,
        label: `Size MRP — ${tag.charAt(0).toUpperCase() + tag.slice(1)}`,
    })),
];

const MERGEABLE_MULTI_FIELDS = new Set([
    'imageUrls',
    'galleryUrls',
    'features',
    'includedFeatures',
    'specifications',
    'addons',
]);

const HEADER_ALIASES = {
    id: 'id',
    serviceid: 'id',
    productid: 'id',
    sku: 'id',
    code: 'id',
    segment: 'segment',
    category: 'segment',
    categoryname: 'segment',
    servicecategory: 'segment',
    servicetype: 'segment',
    department: 'segment',
    vertical: 'segment',
    section: 'segment',
    title: 'title',
    name: 'title',
    servicename: 'title',
    servicetitle: 'title',
    productname: 'title',
    producttitle: 'title',
    packagename: 'title',
    packagetitle: 'title',
    itemname: 'title',
    price: 'price',
    sellingprice: 'price',
    offerprice: 'price',
    saleprice: 'price',
    ourprice: 'price',
    finalprice: 'price',
    rate: 'price',
    amount: 'price',
    cost: 'price',
    fee: 'price',
    mrp: 'mrp',
    sizemrp: 'mrp',
    originalprice: 'mrp',
    actualprice: 'mrp',
    listprice: 'mrp',
    strikeprice: 'mrp',
    regularprice: 'mrp',
    retailprice: 'mrp',
    sizepricing: 'sizePricing',
    sizes: 'sizePricing',
    pricingbysize: 'sizePricing',
    sizeprice: 'sizePricing',
    carpricing: 'sizePricing',
    tagline: 'tagline',
    subtitle: 'tagline',
    shortdesc: 'tagline',
    shortdescription: 'tagline',
    subheading: 'tagline',
    caption: 'tagline',
    estimatedtime: 'estimatedTime',
    duration: 'estimatedTime',
    time: 'estimatedTime',
    timerequired: 'estimatedTime',
    timetaken: 'estimatedTime',
    serviceduration: 'estimatedTime',
    servicetime: 'estimatedTime',
    eta: 'estimatedTime',
    promotext: 'promoText',
    promo: 'promoText',
    badge: 'promoText',
    offertext: 'promoText',
    offerbadge: 'promoText',
    discountlabel: 'promoText',
    highlight: 'promoText',
    description: 'description',
    desc: 'description',
    details: 'description',
    servicedetails: 'description',
    summary: 'description',
    overview: 'description',
    about: 'description',
    productcategoryid: 'productCategoryId',
    productcategory: 'productCategoryId',
    subcategory: 'productCategoryId',
    shelf: 'productCategoryId',
    isaddon: 'isAddon',
    addonflag: 'isAddon',
    addononly: 'isAddon',
    imageurls: 'imageUrls',
    imageurl: 'imageUrls',
    images: 'imageUrls',
    image: 'imageUrls',
    img: 'imageUrls',
    imgurl: 'imageUrls',
    photo: 'imageUrls',
    photos: 'imageUrls',
    photourl: 'imageUrls',
    picture: 'imageUrls',
    thumbnail: 'imageUrls',
    banner: 'imageUrls',
    galleryurls: 'galleryUrls',
    galleryurl: 'galleryUrls',
    gallery: 'galleryUrls',
    extraphotos: 'galleryUrls',
    moreimages: 'galleryUrls',
    features: 'features',
    feature: 'features',
    keyfeatures: 'features',
    highlights: 'features',
    benefits: 'features',
    usps: 'features',
    includedfeatures: 'includedFeatures',
    whatsincluded: 'includedFeatures',
    included: 'includedFeatures',
    inclusions: 'includedFeatures',
    checklist: 'includedFeatures',
    packageincludes: 'includedFeatures',
    specifications: 'specifications',
    specs: 'specifications',
    techspecs: 'specifications',
    technicaldetails: 'specifications',
    attributes: 'specifications',
    addons: 'addons',
    addon: 'addons',
    upsells: 'addons',
    extras: 'addons',
    tyrebrand: 'tyre_brand',
    brand: 'tyre_brand',
    make: 'tyre_brand',
    manufacturer: 'tyre_brand',
    tyremodel: 'tyre_model',
    model: 'tyre_model',
    pattern: 'tyre_model',
    tyrepattern: 'tyre_model',
    tyrewidth: 'tyre_width',
    width: 'tyre_width',
    sectionwidth: 'tyre_width',
    tyreprofile: 'tyre_profile',
    profile: 'tyre_profile',
    aspectratio: 'tyre_profile',
    tyreradius: 'tyre_radius',
    radius: 'tyre_radius',
    rim: 'tyre_radius',
    rimsize: 'tyre_radius',
    rimdiameter: 'tyre_radius',
    wheeldiameter: 'tyre_radius',
    tyreloadindex: 'tyre_loadIndex',
    loadindex: 'tyre_loadIndex',
    loadrating: 'tyre_loadIndex',
    tyrespeedrating: 'tyre_speedRating',
    speedrating: 'tyre_speedRating',
    speedindex: 'tyre_speedRating',
    comparisontable: 'comparisonTable',
    comparison: 'comparisonTable',
    faqs: 'faqs',
    faq: 'faqs',
    questions: 'faqs',
};

const KEYWORD_RULES = [
    { field: 'galleryUrls', tokens: ['gallery', 'extra image', 'more image', 'extra photo'], score: 0.88 },
    { field: 'imageUrls', tokens: ['image', 'img', 'photo', 'pic', 'thumb', 'banner'], score: 0.85 },
    { field: 'includedFeatures', tokens: ['included', 'inclusion', 'checklist', 'package include', 'whats include'], score: 0.88 },
    { field: 'features', tokens: ['feature', 'highlight', 'benefit', 'usp', 'bullet'], score: 0.84 },
    { field: 'specifications', tokens: ['spec', 'attribute', 'parameter', 'technical'], score: 0.85 },
    { field: 'isAddon', tokens: ['is addon', 'addon only', 'add on only', 'is add on'], score: 0.86 },
    { field: 'addons', tokens: ['addon', 'add on', 'upsell', 'extra service'], score: 0.82 },
    { field: 'sizePricing', tokens: ['size pricing', 'size price', 'car size', 'vehicle size', 'pricing by size'], score: 0.88 },
    { field: 'productCategoryId', tokens: ['product cat', 'shelf', 'sub cat', 'subcat'], score: 0.86 },
    { field: 'segment', tokens: ['segment', 'category', 'service type', 'dept', 'department', 'vertical', 'group'], score: 0.84 },
    { field: 'title', tokens: ['title', 'service name', 'product name', 'package name', 'item name', 'plan name'], score: 0.85 },
    { field: 'estimatedTime', tokens: ['estimated time', 'duration', 'time taken', 'time req', 'mins', 'minutes', 'eta'], score: 0.84 },
    { field: 'promoText', tokens: ['promo', 'badge', 'offer text', 'offer tag', 'discount label'], score: 0.82 },
    { field: 'tagline', tokens: ['tagline', 'subtitle', 'short desc', 'sub heading', 'caption'], score: 0.82 },
    { field: 'description', tokens: ['description', 'desc', 'details', 'overview', 'summary', 'about'], score: 0.8 },
    { field: 'mrp', tokens: ['mrp', 'actual price', 'original price', 'list price', 'strike', 'retail price'], score: 0.86 },
    { field: 'price', tokens: ['price', 'selling', 'offer price', 'sale', 'rate', 'amount', 'fee', 'cost', 'inr', 'rs'], score: 0.8 },
    { field: 'tyre_brand', tokens: ['tyre brand', 'tire brand', 'manufacturer', 'brand'], score: 0.82 },
    { field: 'tyre_model', tokens: ['tyre model', 'tire model', 'pattern', 'model'], score: 0.8 },
    { field: 'tyre_width', tokens: ['tyre width', 'tire width', 'section width', 'width'], score: 0.78 },
    { field: 'tyre_profile', tokens: ['tyre profile', 'tire profile', 'aspect ratio', 'profile'], score: 0.78 },
    { field: 'tyre_radius', tokens: ['tyre radius', 'tire radius', 'rim size', 'rim', 'wheel size', 'radius', 'diameter'], score: 0.78 },
    { field: 'tyre_loadIndex', tokens: ['load index', 'load rating'], score: 0.84 },
    { field: 'tyre_speedRating', tokens: ['speed rating', 'speed index'], score: 0.84 },
    { field: 'comparisonTable', tokens: ['comparison', 'compare table'], score: 0.82 },
    { field: 'faqs', tokens: ['faq', 'q&a', 'frequently asked'], score: 0.84 },
    { field: 'id', tokens: ['service id', 'product id', 'sku', 'unique id', 'external id'], score: 0.84 },
];

const levenshtein = (a, b) => {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const dp = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
        let prev = i - 1;
        dp[0] = i;
        for (let j = 1; j <= n; j++) {
            const temp = dp[j];
            dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
            prev = temp;
        }
    }
    return dp[n];
};

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function normalizeHeaderKey(header) {
    const compact = String(header || '')
        .replace(/^\uFEFF/, '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
    return HEADER_ALIASES[compact] || null;
}

/**
 * Smart header matcher: handles exact aliases, car-size pricing columns (e.g. "Hatchback Price",
 * "SUV MRP", "Sedan"), multi-token phrases ("Selling Price (INR)"), numbered list columns
 * ("Image 1", "Feature 2"), and common typos via edit distance.
 */
export function smartMatchHeader(rawHeader) {
    const cleaned = String(rawHeader || '').replace(/^\uFEFF/, '').trim();
    if (!cleaned) return { field: '', confidence: 'none', score: 0, reason: 'Empty header' };

    const compact = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!compact) return { field: '', confidence: 'none', score: 0, reason: 'Unrecognized symbol header' };

    // 1. Exact alias hit
    if (HEADER_ALIASES[compact]) {
        const field = HEADER_ALIASES[compact];
        const isCanonical = SERVICE_CSV_COLUMNS.some((c) => c.toLowerCase() === compact);
        return {
            field,
            confidence: isCanonical ? 'exact' : 'smart',
            score: isCanonical ? 1.0 : 0.96,
            reason: isCanonical ? 'Exact match' : 'Alias match',
        };
    }

    // 2. Numbered list columns (e.g. "Image 1", "Image URL 2", "Feature 3", "Spec 1")
    const compactNoTrailingDigits = compact.replace(/\d+$/, '');
    if (compactNoTrailingDigits && HEADER_ALIASES[compactNoTrailingDigits]) {
        const baseField = HEADER_ALIASES[compactNoTrailingDigits];
        if (MERGEABLE_MULTI_FIELDS.has(baseField)) {
            return {
                field: baseField,
                confidence: 'smart',
                score: 0.92,
                reason: 'Numbered column merged into list',
            };
        }
    }

    // 3. Dedicated car-size price / MRP columns (e.g. "Micro", "Hatchback Price", "SUV MRP")
    const spacedLower = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const matchedSizeTag = CAR_SIZE_TAGS.find((tag) => new RegExp(`\\b${tag}\\b`, 'i').test(spacedLower));
    if (matchedSizeTag) {
        const isMrpCol = /\b(mrp|actual|original|list|strike|retail)\b/i.test(spacedLower);
        const isOnlySizeOrPrice = spacedLower.split(' ').length <= 4;
        if (isOnlySizeOrPrice) {
            return {
                field: isMrpCol ? `sizeMrp:${matchedSizeTag}` : `sizePrice:${matchedSizeTag}`,
                confidence: 'smart',
                score: 0.9,
                reason: isMrpCol ? `Car size MRP (${matchedSizeTag})` : `Car size price (${matchedSizeTag})`,
            };
        }
    }

    // 4. Token/phrase matching (order-independent)
    let bestRule = null;
    for (const rule of KEYWORD_RULES) {
        for (const token of rule.tokens) {
            if (spacedLower === token || spacedLower.includes(token)) {
                const specificityBonus = token.length * 0.002;
                const score = Math.min(0.94, rule.score + specificityBonus);
                if (!bestRule || score > bestRule.score) {
                    bestRule = { field: rule.field, score, reason: `Matched keyword "${token}"` };
                }
            }
        }
    }
    if (bestRule) {
        return {
            field: bestRule.field,
            confidence: 'smart',
            score: bestRule.score,
            reason: bestRule.reason,
        };
    }

    // 5. Fuzzy typo recovery on single-word / compact headers (length >= 4)
    if (compact.length >= 4 && compact.length <= 24) {
        let bestFuzzy = null;
        for (const [alias, field] of Object.entries(HEADER_ALIASES)) {
            if (alias.length < 4) continue;
            const dist = levenshtein(compact, alias);
            const maxAllowed = alias.length >= 7 ? 2 : 1;
            if (dist > 0 && dist <= maxAllowed) {
                const score = 0.72 - dist * 0.08;
                if (!bestFuzzy || score > bestFuzzy.score) {
                    bestFuzzy = { field, score, reason: `Fuzzy match (~${alias})` };
                }
            }
        }
        if (bestFuzzy) {
            return {
                field: bestFuzzy.field,
                confidence: 'smart',
                score: bestFuzzy.score,
                reason: bestFuzzy.reason,
            };
        }
    }

    return { field: '', confidence: 'none', score: 0, reason: 'No automatic match' };
}

/**
 * Scans the top rows of a parsed CSV matrix to locate the actual header row
 * (handles files that start with blank lines or a spreadsheet title banner row).
 */
export function detectHeaderRowIndex(matrix) {
    if (!Array.isArray(matrix) || matrix.length === 0) return 0;
    const scanLimit = Math.min(matrix.length, 10);
    let bestIdx = 0;
    let bestScore = -1;

    for (let r = 0; r < scanLimit; r++) {
        const row = matrix[r] || [];
        const matchedFields = new Set();
        let rowScore = 0;
        let nonEmptyCount = 0;

        for (const cell of row) {
            const val = String(cell || '').trim();
            if (!val) continue;
            nonEmptyCount++;
            // Long sentences or URLs are unlikely to be header labels
            if (val.length > 48 || /^https?:\/\//i.test(val)) continue;
            const match = smartMatchHeader(val);
            if (match.field && !matchedFields.has(match.field)) {
                matchedFields.add(match.field);
                rowScore += match.score;
            }
        }

        // Strongly prefer rows that contain both core columns or >= 2 distinct columns
        if (matchedFields.has('title')) rowScore += 0.6;
        if (matchedFields.has('segment')) rowScore += 0.6;
        if (nonEmptyCount <= 1 && matrix.length > 1) rowScore -= 1;

        if (rowScore > bestScore) {
            bestScore = rowScore;
            bestIdx = r;
        }
    }

    return bestIdx;
}

/**
 * Builds an automatic column-to-field mapping array (indexed by CSV column index),
 * preventing accidental duplicate assignments of scalar fields while allowing multi-column merging
 * for list/map fields (imageUrls, galleryUrls, features, includedFeatures, specifications, addons).
 */
export function buildAutoColumnMapping(headerCells = []) {
    const candidates = headerCells.map((rawHeader, colIndex) => ({
        colIndex,
        rawHeader: String(rawHeader || '').trim(),
        ...smartMatchHeader(rawHeader),
    }));

    // Rank highest-confidence candidates first so exact headers always win scalar slots
    const sorted = [...candidates].sort((a, b) => b.score - a.score || a.colIndex - b.colIndex);
    const assignedScalarFields = new Set();
    const result = candidates.map((c) => ({
        colIndex: c.colIndex,
        rawHeader: c.rawHeader,
        field: '',
        confidence: 'none',
        reason: c.reason,
    }));

    for (const cand of sorted) {
        if (!cand.field) continue;
        const isMulti = MERGEABLE_MULTI_FIELDS.has(cand.field);
        if (!isMulti && assignedScalarFields.has(cand.field)) {
            result[cand.colIndex].field = '';
            result[cand.colIndex].confidence = 'none';
            result[cand.colIndex].reason = `Duplicate "${cand.field}" ignored`;
            continue;
        }
        if (!isMulti) assignedScalarFields.add(cand.field);
        result[cand.colIndex].field = cand.field;
        result[cand.colIndex].confidence = cand.confidence;
        result[cand.colIndex].reason = cand.reason;
    }

    return result;
}

/**
 * RFC-4180 compliant CSV parser handling quoted cells, escaped quotes (""),
 * embedded commas, embedded newlines, CRLF/LF/CR endings, and UTF-8 BOM.
 */
export function parseCsvMatrix(text) {
    const input = String(text || '').replace(/^\uFEFF/, '');
    if (!input.trim()) return [];

    const matrix = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < input.length; i++) {
        const ch = input[i];

        if (inQuotes) {
            if (ch === '"') {
                if (input[i + 1] === '"') {
                    cell += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                cell += ch;
            }
            continue;
        }

        if (ch === '"') {
            if (cell.length === 0) {
                inQuotes = true;
            } else {
                cell += ch;
            }
        } else if (ch === ',') {
            row.push(cell);
            cell = '';
        } else if (ch === '\r') {
            if (input[i + 1] === '\n') i++;
            row.push(cell);
            matrix.push(row);
            row = [];
            cell = '';
        } else if (ch === '\n') {
            row.push(cell);
            matrix.push(row);
            row = [];
            cell = '';
        } else {
            cell += ch;
        }
    }

    if (inQuotes) {
        throw new Error('Malformed CSV: unclosed quote detected.');
    }

    if (cell.length > 0 || row.length > 0) {
        row.push(cell);
        matrix.push(row);
    }

    return matrix.filter((r) => r.some((val) => String(val).trim() !== ''));
}

export function isSafeMediaUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return false;
    if (raw.startsWith('/') && !raw.startsWith('//')) return true;
    try {
        const parsed = new URL(raw);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
}

const stripNumericFormatting = (val) => String(val || '').replace(/[₹,\s]/g, '').trim();

const parseFiniteNonNegNumber = (val) => {
    const cleaned = stripNumericFormatting(val);
    if (!cleaned) return null;
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 0) return NaN;
    return num;
};

const parseStringListField = (raw) => {
    if (Array.isArray(raw)) {
        return { ok: true, value: raw.map((item) => String(item || '').trim()).filter(Boolean) };
    }
    const trimmed = String(raw || '').trim();
    if (!trimmed) return { ok: true, value: [] };
    if (trimmed.startsWith('[')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (!Array.isArray(parsed)) return { ok: false, error: 'must be a JSON array' };
            return { ok: true, value: parsed.map((item) => String(item || '').trim()).filter(Boolean) };
        } catch (err) {
            return { ok: false, error: `invalid JSON array (${err.message})` };
        }
    }
    const items = trimmed
        .split(/\s*(?:\||\r?\n|;)\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
    return { ok: true, value: items };
};

const parseUrlListField = (raw, label) => {
    const parsed = parseStringListField(raw);
    if (!parsed.ok) return { ok: false, error: `${label} ${parsed.error}` };
    for (const url of parsed.value) {
        if (!isSafeMediaUrl(url)) {
            return { ok: false, error: `${label} contains invalid or unsafe URL "${url}" (use https://, http://, or /path)` };
        }
    }
    return { ok: true, value: parsed.value };
};

const parseIncludedFeaturesField = (raw) => {
    if (Array.isArray(raw)) {
        const normalized = raw
            .map((item) => (typeof item === 'string' ? item.trim() : String(item?.name || '').trim()))
            .filter(Boolean)
            .map((name) => ({ name }));
        return { ok: true, value: normalized };
    }
    const trimmed = String(raw || '').trim();
    if (!trimmed) return { ok: true, value: [] };
    if (trimmed.startsWith('[')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (!Array.isArray(parsed)) return { ok: false, error: 'includedFeatures must be a JSON array' };
            const normalized = parsed
                .map((item) => (typeof item === 'string' ? item.trim() : String(item?.name || '').trim()))
                .filter(Boolean)
                .map((name) => ({ name }));
            return { ok: true, value: normalized };
        } catch (err) {
            return { ok: false, error: `includedFeatures invalid JSON (${err.message})` };
        }
    }
    const items = trimmed
        .split(/\s*(?:\||\r?\n|;)\s*/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name }));
    return { ok: true, value: items };
};

const parseNumericMapField = (raw, label) => {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const out = Object.create(null);
        for (const [k, v] of Object.entries(raw)) {
            const key = String(k || '').trim();
            if (!key || FORBIDDEN_OBJECT_KEYS.has(key)) continue;
            const num = parseFiniteNonNegNumber(v);
            if (num === null || Number.isNaN(num)) {
                return { ok: false, error: `${label} value for "${key}" must be a non-negative number` };
            }
            out[key] = num;
        }
        return { ok: true, value: Object.keys(out).length > 0 ? { ...out } : null };
    }

    const trimmed = String(raw || '').trim();
    if (!trimmed) return { ok: true, value: null };

    if (trimmed.startsWith('{')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                return { ok: false, error: `${label} must be a JSON object` };
            }
            return parseNumericMapField(parsed, label);
        } catch (err) {
            return { ok: false, error: `${label} invalid JSON (${err.message})` };
        }
    }

    const parts = trimmed.split(/\s*(?:\||\r?\n|;)\s*/).map((s) => s.trim()).filter(Boolean);
    const out = Object.create(null);
    for (const part of parts) {
        const sepIdx = part.includes(':') ? part.indexOf(':') : part.indexOf('=');
        if (sepIdx <= 0) {
            return { ok: false, error: `${label} entry "${part}" must use "size:price" format (e.g. hatchback:499)` };
        }
        const key = part.slice(0, sepIdx).trim();
        const rawVal = part.slice(sepIdx + 1).trim();
        if (!key || FORBIDDEN_OBJECT_KEYS.has(key)) continue;
        const num = parseFiniteNonNegNumber(rawVal);
        if (num === null || Number.isNaN(num)) {
            return { ok: false, error: `${label} price for "${key}" must be a non-negative number` };
        }
        out[key] = num;
    }
    return { ok: true, value: Object.keys(out).length > 0 ? { ...out } : null };
};

const parseSpecificationsField = (raw) => {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const out = {};
        for (const [k, v] of Object.entries(raw)) {
            const key = String(k || '').trim();
            if (!key || FORBIDDEN_OBJECT_KEYS.has(key)) continue;
            out[key] = String(v ?? '').trim();
        }
        return { ok: true, value: out };
    }
    const trimmed = String(raw || '').trim();
    if (!trimmed) return { ok: true, value: {} };
    if (trimmed.startsWith('{')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                return { ok: false, error: 'specifications must be a JSON object' };
            }
            return parseSpecificationsField(parsed);
        } catch (err) {
            return { ok: false, error: `specifications invalid JSON (${err.message})` };
        }
    }
    const parts = trimmed.split(/\s*(?:\||\r?\n|;)\s*/).map((s) => s.trim()).filter(Boolean);
    const out = {};
    for (const part of parts) {
        const sepIdx = part.includes(':') ? part.indexOf(':') : part.indexOf('=');
        if (sepIdx <= 0) {
            return { ok: false, error: `specifications entry "${part}" must use "Label: Value" format` };
        }
        const key = part.slice(0, sepIdx).trim();
        const val = part.slice(sepIdx + 1).trim();
        if (!key || FORBIDDEN_OBJECT_KEYS.has(key)) continue;
        out[key] = val;
    }
    return { ok: true, value: out };
};

const parseAddonsField = (raw) => {
    if (Array.isArray(raw)) {
        const out = [];
        for (const item of raw) {
            if (typeof item === 'string') {
                const sub = parseAddonsField(item);
                if (!sub.ok) return sub;
                out.push(...sub.value);
                continue;
            }
            const name = String(item?.name || '').trim();
            if (!name) continue;
            const price = parseFiniteNonNegNumber(item?.price ?? 0);
            if (Number.isNaN(price)) return { ok: false, error: `addons price for "${name}" is invalid` };
            out.push({ name, price: price ?? 0 });
        }
        return { ok: true, value: out };
    }
    const trimmed = String(raw || '').trim();
    if (!trimmed) return { ok: true, value: [] };
    if (trimmed.startsWith('[')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (!Array.isArray(parsed)) return { ok: false, error: 'addons must be a JSON array' };
            return parseAddonsField(parsed);
        } catch (err) {
            return { ok: false, error: `addons invalid JSON (${err.message})` };
        }
    }
    const parts = trimmed.split(/\s*(?:\||\r?\n|;)\s*/).map((s) => s.trim()).filter(Boolean);
    const out = [];
    for (const part of parts) {
        const lastColon = part.lastIndexOf(':');
        if (lastColon <= 0) {
            out.push({ name: part, price: 0 });
            continue;
        }
        const name = part.slice(0, lastColon).trim();
        const rawPrice = part.slice(lastColon + 1).trim();
        const price = parseFiniteNonNegNumber(rawPrice);
        if (Number.isNaN(price)) {
            return { ok: false, error: `addons entry "${part}" has an invalid price` };
        }
        if (name) out.push({ name, price: price ?? 0 });
    }
    return { ok: true, value: out };
};

const parseOptionalJsonField = (raw, label) => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return { ok: true, value: null };
    try {
        const parsed = JSON.parse(trimmed);
        if (!parsed || typeof parsed !== 'object') {
            return { ok: false, error: `${label} must be a JSON array or object` };
        }
        return { ok: true, value: parsed };
    } catch (err) {
        return { ok: false, error: `${label} invalid JSON (${err.message})` };
    }
};

const parseBooleanField = (raw) => {
    const trimmed = String(raw ?? '').trim().toLowerCase();
    if (!trimmed || trimmed === 'false' || trimmed === '0' || trimmed === 'no' || trimmed === 'n') {
        return { ok: true, value: false };
    }
    if (trimmed === 'true' || trimmed === '1' || trimmed === 'yes' || trimmed === 'y') {
        return { ok: true, value: true };
    }
    return { ok: false, error: `isAddon must be true/false or yes/no (got "${raw}")` };
};

const extractTyreFromText = (text) => {
    const specRegex = /(?<width>\d{3})\/(?<profile>\d{2})\s*[rR-](?<radius>\d{2})(?:\s+(?<loadIndex>\d{2,3})(?<speedRating>[A-Za-z]))?/;
    const m = String(text || '').match(specRegex);
    if (!m?.groups) return null;
    return {
        width: m.groups.width || '',
        profile: m.groups.profile || '',
        radius: m.groups.radius || '',
        loadIndex: m.groups.loadIndex || '',
        speedRating: (m.groups.speedRating || '').toUpperCase(),
    };
};

export function canonicalizeSegment(segment) {
    const trimmed = String(segment || '').trim();
    if (!trimmed) return '';
    return SEGMENT_BY_LOWER.get(trimmed.toLowerCase()) || trimmed;
}

export function sanitizeServiceId(rawId, fallbackSeed) {
    const cleaned = String(rawId || '').trim().replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 120);
    if (cleaned && cleaned.toLowerCase() !== 'bulk') return cleaned;
    return `service_${fallbackSeed}`;
}

/**
 * Validates and converts one raw CSV row record (mapped to canonical field keys)
 * into a service payload ready for PUT / POST bulk endpoints.
 */
export function validateAndBuildServiceRow(rawRecord, rowNumber, options = {}) {
    const {
        existingIds = new Set(),
        productCategories = [],
        idTimestampSeed = Date.now(),
    } = options;

    const errors = [];
    const warnings = [];

    const rawId = String(rawRecord.id || '').trim();
    if (rawId && rawId.toLowerCase() === 'bulk') {
        errors.push('id cannot be "bulk" (reserved route keyword)');
    }
    if (rawId && !/^[a-zA-Z0-9._-]{1,120}$/.test(rawId)) {
        errors.push('id may only contain letters, numbers, ".", "_", or "-" (max 120 chars)');
    }

    const segment = canonicalizeSegment(rawRecord.segment);
    if (!segment) errors.push('segment (Category) is required');

    const title = String(rawRecord.title || '').trim();
    if (!title) errors.push('title is required');

    const isProducts = segment.toLowerCase() === 'our products';

    // Price
    let price = null;
    const rawPrice = String(rawRecord.price ?? '').trim();
    if (rawPrice !== '') {
        const parsedPrice = parseFiniteNonNegNumber(rawPrice);
        if (Number.isNaN(parsedPrice)) {
            errors.push(`price "${rawPrice}" must be a valid non-negative number`);
        } else if (parsedPrice !== null) {
            price = String(parsedPrice);
        }
    }

    // Size Pricing (merge explicit sizePricing + any per-size column map)
    let sizePricingValue = null;
    if (rawRecord.sizePricing !== undefined && rawRecord.sizePricing !== '' && rawRecord.sizePricing !== null) {
        const sizePricingRes = parseNumericMapField(rawRecord.sizePricing, 'sizePricing');
        if (!sizePricingRes.ok) errors.push(sizePricingRes.error);
        else sizePricingValue = sizePricingRes.value;
    }
    if (rawRecord._sizePriceColumns && typeof rawRecord._sizePriceColumns === 'object') {
        const colRes = parseNumericMapField(rawRecord._sizePriceColumns, 'sizePricing');
        if (!colRes.ok) errors.push(colRes.error);
        else if (colRes.value) {
            sizePricingValue = { ...(sizePricingValue || {}), ...colRes.value };
        }
    }

    // MRP (dual shape: size map OR scalar number, plus per-size MRP columns)
    let mrp = null;
    const rawMrp = String(rawRecord.mrp ?? '').trim();
    if (rawMrp !== '') {
        if (rawMrp.startsWith('{') || rawMrp.includes(':') || rawMrp.includes('=')) {
            const mrpMapRes = parseNumericMapField(rawMrp, 'mrp');
            if (!mrpMapRes.ok) errors.push(mrpMapRes.error);
            else mrp = mrpMapRes.value;
        } else {
            const parsedMrp = parseFiniteNonNegNumber(rawMrp);
            if (Number.isNaN(parsedMrp)) {
                errors.push(`mrp "${rawMrp}" must be a non-negative number or size map`);
            } else if (parsedMrp !== null) {
                mrp = String(parsedMrp);
            }
        }
    }
    if (rawRecord._sizeMrpColumns && typeof rawRecord._sizeMrpColumns === 'object') {
        const mrpColRes = parseNumericMapField(rawRecord._sizeMrpColumns, 'mrp');
        if (!mrpColRes.ok) errors.push(mrpColRes.error);
        else if (mrpColRes.value) {
            const baseMap = mrp && typeof mrp === 'object' ? mrp : {};
            mrp = { ...baseMap, ...mrpColRes.value };
        }
    }

    // Product Category ID (only applicable when segment is Our Products)
    let productCategoryId = null;
    const rawProdCat = String(rawRecord.productCategoryId ?? '').trim();
    if (rawProdCat !== '' && isProducts) {
        if (/^\d+$/.test(rawProdCat)) {
            productCategoryId = Number(rawProdCat);
        } else if (productCategories.length > 0) {
            const matchedCat = productCategories.find(
                (c) => String(c.name || '').trim().toLowerCase() === rawProdCat.toLowerCase()
            );
            if (matchedCat) {
                productCategoryId = Number(matchedCat.id);
            } else {
                warnings.push(`Product category "${rawProdCat}" not found — will save as Uncategorized`);
            }
        } else {
            errors.push(`productCategoryId "${rawProdCat}" must be a numeric ID`);
        }
    }

    const isAddonRes = parseBooleanField(rawRecord.isAddon);
    if (!isAddonRes.ok) errors.push(isAddonRes.error);

    const imageUrlsRes = parseUrlListField(
        rawRecord._multiImageUrls?.length ? rawRecord._multiImageUrls : rawRecord.imageUrls,
        'imageUrls'
    );
    if (!imageUrlsRes.ok) errors.push(imageUrlsRes.error);

    const galleryUrlsRes = parseUrlListField(
        rawRecord._multiGalleryUrls?.length ? rawRecord._multiGalleryUrls : rawRecord.galleryUrls,
        'galleryUrls'
    );
    if (!galleryUrlsRes.ok) errors.push(galleryUrlsRes.error);

    const featuresRes = parseStringListField(
        rawRecord._multiFeatures?.length ? rawRecord._multiFeatures : rawRecord.features
    );
    if (!featuresRes.ok) errors.push(`features ${featuresRes.error}`);

    const includedFeaturesRes = parseIncludedFeaturesField(
        rawRecord._multiIncludedFeatures?.length ? rawRecord._multiIncludedFeatures : rawRecord.includedFeatures
    );
    if (!includedFeaturesRes.ok) errors.push(includedFeaturesRes.error);

    const specificationsRes = parseSpecificationsField(
        rawRecord._multiSpecs?.length ? rawRecord._multiSpecs.join(' | ') : rawRecord.specifications
    );
    if (!specificationsRes.ok) errors.push(specificationsRes.error);

    const addonsRes = parseAddonsField(
        rawRecord._multiAddons?.length ? rawRecord._multiAddons : rawRecord.addons
    );
    if (!addonsRes.ok) errors.push(addonsRes.error);

    const comparisonTableRes = parseOptionalJsonField(rawRecord.comparisonTable, 'comparisonTable');
    if (!comparisonTableRes.ok) errors.push(comparisonTableRes.error);

    const faqsRes = parseOptionalJsonField(rawRecord.faqs, 'faqs');
    if (!faqsRes.ok) errors.push(faqsRes.error);

    // Auto-extract tyre dimensions from title when segment is Tyre Replacement and specs omitted
    const parsedTitleTyre = segment.toLowerCase() === 'tyre replacement' ? extractTyreFromText(title) : null;
    const tyreBrand = String(rawRecord.tyre_brand ?? '').trim() || null;
    const tyreModel = String(rawRecord.tyre_model ?? '').trim() || null;
    const tyreWidth = String(rawRecord.tyre_width ?? '').trim() || parsedTitleTyre?.width || null;
    const tyreProfile = String(rawRecord.tyre_profile ?? '').trim() || parsedTitleTyre?.profile || null;
    const tyreRadius = String(rawRecord.tyre_radius ?? '').trim() || parsedTitleTyre?.radius || null;
    const tyreLoadIndex = String(rawRecord.tyre_loadIndex ?? '').trim() || parsedTitleTyre?.loadIndex || null;
    const tyreSpeedRating = String(rawRecord.tyre_speedRating ?? '').trim() || parsedTitleTyre?.speedRating || null;

    const generatedId = rawId || `service_${idTimestampSeed}_${rowNumber}`;
    const action = rawId && existingIds.has(rawId) ? 'update' : 'create';

    const service = {
        id: generatedId,
        segment,
        productCategoryId: isProducts ? productCategoryId : null,
        title,
        description: String(rawRecord.description ?? '').trim(),
        tagline: String(rawRecord.tagline ?? '').trim(),
        estimatedTime: String(rawRecord.estimatedTime ?? '').trim(),
        promoText: String(rawRecord.promoText ?? '').trim(),
        price,
        mrp,
        sizePricing: sizePricingValue,
        imageUrls: imageUrlsRes.value,
        galleryUrls: galleryUrlsRes.value,
        features: featuresRes.value,
        includedFeatures: includedFeaturesRes.value,
        specifications: specificationsRes.value,
        addons: addonsRes.value,
        isAddon: isAddonRes.value,
        comparisonTable: comparisonTableRes.value,
        faqs: faqsRes.value,
        tyre_brand: tyreBrand,
        tyre_model: tyreModel,
        tyre_width: tyreWidth,
        tyre_profile: tyreProfile,
        tyre_radius: tyreRadius,
        tyre_loadIndex: tyreLoadIndex,
        tyre_speedRating: tyreSpeedRating,
    };

    return {
        rowNumber,
        action,
        hasExplicitId: !!rawId,
        valid: errors.length === 0,
        errors,
        warnings,
        service,
    };
}

/**
 * Parses CSV text once and produces structural info + smart column auto-mapping
 * so callers can either upload immediately or inspect/adjust mappings in the UI.
 */
export function analyzeServicesCsv(csvText) {
    const matrix = parseCsvMatrix(csvText);
    if (matrix.length === 0) {
        return { ok: false, error: 'The CSV file is empty.', matrix: [] };
    }

    const headerRowIndex = detectHeaderRowIndex(matrix);
    const maxCols = Math.max(...matrix.map((r) => r.length));
    const headerRow = Array.from({ length: maxCols }, (_, i) => String(matrix[headerRowIndex]?.[i] ?? '').trim());
    const dataRows = matrix.slice(headerRowIndex + 1);

    if (dataRows.length === 0) {
        return { ok: false, error: 'CSV has headers but no service data rows.', matrix };
    }
    if (dataRows.length > MAX_BULK_SERVICES_ROWS) {
        return {
            ok: false,
            error: `CSV contains ${dataRows.length} rows, exceeding the maximum of ${MAX_BULK_SERVICES_ROWS} services per upload.`,
            matrix,
        };
    }

    const columns = buildAutoColumnMapping(headerRow).map((col) => ({
        ...col,
        sample: String(dataRows.find((r) => String(r[col.colIndex] ?? '').trim() !== '')?.[col.colIndex] ?? '').trim(),
    }));

    return {
        ok: true,
        error: null,
        matrix,
        headerRowIndex,
        hasHeaderRow: true,
        columns,
    };
}

/**
 * Converts a parsed CSV matrix + explicit/auto column mapping array into validated rows.
 */
export function evaluateMappedCsvRows({
    matrix,
    headerRowIndex = 0,
    hasHeaderRow = true,
    columnMapping = [],
    existingIds = new Set(),
    productCategories = [],
    idTimestampSeed = Date.now(),
}) {
    if (!Array.isArray(matrix) || matrix.length === 0) {
        return { ok: false, error: 'The CSV file is empty.', rows: [], hasTitle: false, hasSegment: false };
    }

    const dataStartIdx = hasHeaderRow ? headerRowIndex + 1 : 0;
    const dataRows = matrix.slice(dataStartIdx);
    if (dataRows.length === 0) {
        return { ok: false, error: 'CSV has no data rows beneath the header row.', rows: [], hasTitle: false, hasSegment: false };
    }
    if (dataRows.length > MAX_BULK_SERVICES_ROWS) {
        return {
            ok: false,
            error: `CSV contains ${dataRows.length} rows, exceeding the maximum of ${MAX_BULK_SERVICES_ROWS} services per upload.`,
            rows: [],
            hasTitle: false,
            hasSegment: false,
        };
    }

    const mappedFieldsSet = new Set(columnMapping.map((c) => c.field).filter(Boolean));
    const hasTitle = mappedFieldsSet.has('title');
    const hasSegment = mappedFieldsSet.has('segment');

    if (!hasTitle || !hasSegment) {
        const missing = [!hasSegment && 'Category / Segment', !hasTitle && 'Title'].filter(Boolean).join(' & ');
        return {
            ok: false,
            error: `Please map column(s) for required field(s): ${missing}. Use the Smart Column Mapping dropdowns above.`,
            rows: [],
            hasTitle,
            hasSegment,
        };
    }

    const seenExplicitIds = new Set();
    const rows = dataRows.map((cells, idx) => {
        const record = {
            _multiImageUrls: [],
            _multiGalleryUrls: [],
            _multiFeatures: [],
            _multiIncludedFeatures: [],
            _multiSpecs: [],
            _multiAddons: [],
            _sizePriceColumns: null,
            _sizeMrpColumns: null,
        };

        columnMapping.forEach(({ colIndex, field }) => {
            if (!field) return;
            const rawVal = cells[colIndex] !== undefined ? String(cells[colIndex]).trim() : '';
            if (!rawVal) return;

            if (field.startsWith('sizePrice:')) {
                const tag = field.slice('sizePrice:'.length);
                if (!record._sizePriceColumns) record._sizePriceColumns = {};
                record._sizePriceColumns[tag] = rawVal;
            } else if (field.startsWith('sizeMrp:')) {
                const tag = field.slice('sizeMrp:'.length);
                if (!record._sizeMrpColumns) record._sizeMrpColumns = {};
                record._sizeMrpColumns[tag] = rawVal;
            } else if (field === 'imageUrls') {
                const parsed = parseStringListField(rawVal);
                if (parsed.ok) record._multiImageUrls.push(...parsed.value);
                else record.imageUrls = rawVal;
            } else if (field === 'galleryUrls') {
                const parsed = parseStringListField(rawVal);
                if (parsed.ok) record._multiGalleryUrls.push(...parsed.value);
                else record.galleryUrls = rawVal;
            } else if (field === 'features') {
                const parsed = parseStringListField(rawVal);
                if (parsed.ok) record._multiFeatures.push(...parsed.value);
                else record.features = rawVal;
            } else if (field === 'includedFeatures') {
                const parsed = parseStringListField(rawVal);
                if (parsed.ok) record._multiIncludedFeatures.push(...parsed.value);
                else record.includedFeatures = rawVal;
            } else if (field === 'specifications') {
                record._multiSpecs.push(rawVal);
            } else if (field === 'addons') {
                const parsed = parseAddonsField(rawVal);
                if (parsed.ok) record._multiAddons.push(...parsed.value);
                else record.addons = rawVal;
            } else {
                record[field] = rawVal;
            }
        });

        const rowResult = validateAndBuildServiceRow(record, dataStartIdx + idx + 1, {
            existingIds,
            productCategories,
            idTimestampSeed,
        });

        if (rowResult.hasExplicitId) {
            if (seenExplicitIds.has(rowResult.service.id)) {
                rowResult.warnings.push(`Duplicate ID "${rowResult.service.id}" in CSV — this later row will overwrite the earlier one.`);
            }
            seenExplicitIds.add(rowResult.service.id);
        }

        return rowResult;
    });

    return { ok: true, error: null, rows, hasTitle, hasSegment };
}

/**
 * Convenience single-call CSV parser with automatic smart header matching & row detection.
 */
export function parseServicesCsv(csvText, options = {}) {
    let analyzed;
    try {
        analyzed = analyzeServicesCsv(csvText);
    } catch (err) {
        return { ok: false, error: err.message, rows: [] };
    }
    if (!analyzed.ok) {
        return { ok: false, error: analyzed.error, rows: [] };
    }

    return evaluateMappedCsvRows({
        matrix: analyzed.matrix,
        headerRowIndex: analyzed.headerRowIndex,
        hasHeaderRow: analyzed.hasHeaderRow,
        columnMapping: analyzed.columns,
        existingIds: options.existingIds,
        productCategories: options.productCategories,
        idTimestampSeed: options.idTimestampSeed,
    });
}

/**
 * Validates and normalizes an array of already-parsed JSON service objects (used server-side on POST /api/content/services/bulk).
 */
export function normalizeBulkServicePayloadItem(item, index = 0) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return { ok: false, error: `Item at index ${index} must be an object.` };
    }

    const record = {
        id: item.id,
        segment: item.segment,
        title: item.title,
        description: item.description,
        tagline: item.tagline,
        estimatedTime: item.estimatedTime,
        promoText: item.promoText,
        price: item.price ?? '',
        mrp: item.mrp && typeof item.mrp === 'object' ? JSON.stringify(item.mrp) : (item.mrp ?? ''),
        sizePricing: item.sizePricing && typeof item.sizePricing === 'object' ? JSON.stringify(item.sizePricing) : (item.sizePricing ?? ''),
        productCategoryId: item.productCategoryId ?? '',
        isAddon: item.isAddon === undefined ? 'false' : String(!!item.isAddon),
        imageUrls: Array.isArray(item.imageUrls) ? JSON.stringify(item.imageUrls) : (item.imageUrls ?? ''),
        galleryUrls: Array.isArray(item.galleryUrls) ? JSON.stringify(item.galleryUrls) : (item.galleryUrls ?? ''),
        features: Array.isArray(item.features) ? JSON.stringify(item.features) : (item.features ?? ''),
        includedFeatures: Array.isArray(item.includedFeatures) ? JSON.stringify(item.includedFeatures) : (item.includedFeatures ?? ''),
        specifications: item.specifications && typeof item.specifications === 'object' ? JSON.stringify(item.specifications) : (item.specifications ?? ''),
        addons: Array.isArray(item.addons) ? JSON.stringify(item.addons) : (item.addons ?? ''),
        comparisonTable: item.comparisonTable ? JSON.stringify(item.comparisonTable) : '',
        faqs: item.faqs ? JSON.stringify(item.faqs) : '',
        tyre_brand: item.tyre_brand ?? item.tyreBrand ?? '',
        tyre_model: item.tyre_model ?? item.tyreModel ?? '',
        tyre_width: item.tyre_width ?? item.tyreWidth ?? '',
        tyre_profile: item.tyre_profile ?? item.tyreProfile ?? '',
        tyre_radius: item.tyre_radius ?? item.tyreRadius ?? '',
        tyre_loadIndex: item.tyre_loadIndex ?? item.tyreLoadIndex ?? '',
        tyre_speedRating: item.tyre_speedRating ?? item.tyreSpeedRating ?? '',
    };

    const validated = validateAndBuildServiceRow(record, index + 1);
    if (!validated.valid) {
        return { ok: false, error: `Row ${index + 1} (${validated.service.title || 'untitled'}): ${validated.errors.join('; ')}` };
    }
    return { ok: true, service: validated.service };
}

const neutralizeSpreadsheetFormula = (value) => {
    const str = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(str)) {
        return `'${str}`;
    }
    return str;
};

const formatCsvCell = (value, { neutralizeFormula = true } = {}) => {
    const raw = value === null || value === undefined ? '' : String(value);
    const safe = neutralizeFormula ? neutralizeSpreadsheetFormula(raw) : raw;
    if (/[",\r\n]/.test(safe)) {
        return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
};

export function serializeServicesToCsv(services = []) {
    const lines = [SERVICE_CSV_COLUMNS.map((c) => formatCsvCell(c, { neutralizeFormula: false })).join(',')];

    for (const s of services) {
        if (!s) continue;
        const sizePricingStr = s.sizePricing && typeof s.sizePricing === 'object'
            ? Object.entries(s.sizePricing).map(([k, v]) => `${k}:${v}`).join(' | ')
            : '';
        const mrpStr = s.mrp && typeof s.mrp === 'object'
            ? Object.entries(s.mrp).map(([k, v]) => `${k}:${v}`).join(' | ')
            : (s.mrp ?? '');
        const specsStr = s.specifications && typeof s.specifications === 'object'
            ? Object.entries(s.specifications).map(([k, v]) => `${k}:${v}`).join(' | ')
            : '';
        const includedStr = Array.isArray(s.includedFeatures)
            ? s.includedFeatures.map((f) => (typeof f === 'string' ? f : f?.name || '')).filter(Boolean).join(' | ')
            : '';
        const addonsStr = Array.isArray(s.addons)
            ? s.addons.map((a) => `${a.name || ''}:${a.price ?? 0}`).join(' | ')
            : '';

        const values = [
            s.id || '',
            s.segment || '',
            s.title || '',
            s.price ?? '',
            mrpStr,
            sizePricingStr,
            s.tagline || '',
            s.estimatedTime || '',
            s.promoText || '',
            s.description || '',
            s.productCategoryId ?? '',
            s.isAddon ? 'true' : 'false',
            Array.isArray(s.imageUrls) ? s.imageUrls.join(' | ') : '',
            Array.isArray(s.galleryUrls) ? s.galleryUrls.join(' | ') : '',
            Array.isArray(s.features) ? s.features.join(' | ') : '',
            includedStr,
            specsStr,
            addonsStr,
            s.tyreBrand || s.tyre_brand || '',
            s.tyreModel || s.tyre_model || '',
            s.tyreWidth || s.tyre_width || '',
            s.tyreProfile || s.tyre_profile || '',
            s.tyreRadius || s.tyre_radius || '',
            s.tyreLoadIndex || s.tyre_loadIndex || '',
            s.tyreSpeedRating || s.tyre_speedRating || '',
            s.comparisonTable ? JSON.stringify(s.comparisonTable) : '',
            s.faqs ? JSON.stringify(s.faqs) : '',
        ];

        lines.push(values.map((v) => formatCsvCell(v)).join(','));
    }

    return lines.join('\r\n');
}

export function generateSampleServicesCsv() {
    const sampleRows = [
        {
            id: '',
            segment: 'Car Wash',
            title: 'Sample Doorstep Snow Foam Wash',
            price: '',
            mrp: { micro: 599, hatchback: 699, sedan: 799, crossover: 849, suv: 899, luxury: 1199 },
            sizePricing: { micro: 449, hatchback: 499, sedan: 599, crossover: 649, suv: 699, luxury: 899 },
            tagline: 'Self-contained doorstep wash with onboard purified water',
            estimatedTime: '45 mins',
            promoText: 'Most Popular',
            description: 'Doorstep pH-neutral snow foam exterior wash, high-pressure underbody rinse, wheel arch detailing, and interior vacuuming.',
            productCategoryId: '',
            isAddon: false,
            imageUrls: ['https://abigengine.in/assets/banners/car-wash-mobile-rig.png'],
            galleryUrls: [],
            features: ['Onboard water & power', 'pH-neutral snow foam', 'Microfiber dry finish'],
            includedFeatures: [{ name: 'High-pressure exterior rinse' }, { name: 'Wheel & tyre dressing' }],
            specifications: { Duration: '45 mins', Water: 'Purified Onboard' },
            addons: [{ name: 'Underbody Anti-Rust Rinse', price: 199 }],
            tyre_brand: '',
            tyre_model: '',
            tyre_width: '',
            tyre_profile: '',
            tyre_radius: '',
            tyre_loadIndex: '',
            tyre_speedRating: '',
            comparisonTable: null,
            faqs: [{ question: 'Do I need to provide water or electricity?', answer: 'No, our mobile unit carries purified water and power.' }],
        },
        {
            id: '',
            segment: 'Servicing',
            title: 'Sample Periodic Synthetic Oil Service',
            price: '3499',
            mrp: '4299',
            sizePricing: null,
            tagline: 'Full 40-point doorstep inspection & synthetic oil change',
            estimatedTime: '90 mins',
            promoText: 'Save 18%',
            description: 'Complete engine oil replacement with 5W-30/5W-40 synthetic oil, genuine oil & air filter replacement, and fluid top-up at your location.',
            productCategoryId: '',
            isAddon: false,
            imageUrls: ['https://abigengine.in/assets/images/servicing-banner.png'],
            galleryUrls: [],
            features: ['5W-30 Fully Synthetic Oil', 'Oil & Air Filter Included', '40-Point Checkup'],
            includedFeatures: [{ name: 'Engine Oil Replacement' }, { name: 'Brake & Coolant Top-up' }],
            specifications: { Interval: '10,000 km or 12 months', Warranty: '1 Month Workmanship' },
            addons: [{ name: 'AC Cabin Filter Replacement', price: 499 }],
            tyre_brand: '',
            tyre_model: '',
            tyre_width: '',
            tyre_profile: '',
            tyre_radius: '',
            tyre_loadIndex: '',
            tyre_speedRating: '',
            comparisonTable: null,
            faqs: null,
        },
        {
            id: '',
            segment: 'Tyre Replacement',
            title: 'MRF ZVTV 185/65 R15 88T',
            price: '4850',
            mrp: '5400',
            sizePricing: null,
            tagline: 'Doorstep fitment, wheel balancing & old tyre disposal',
            estimatedTime: '45 mins',
            promoText: 'Free Valve & Fitment',
            description: 'Tubeless radial passenger car tyre engineered for wet grip and low road noise on Indian highways.',
            productCategoryId: '',
            isAddon: false,
            imageUrls: ['https://abigengine.in/assets/images/tyre-sample.png'],
            galleryUrls: [],
            features: ['5-Year Manufacturer Warranty', 'Doorstep Fitment Included'],
            includedFeatures: [{ name: 'Tubeless tyre valve' }, { name: 'Digital wheel balancing' }],
            specifications: { Construction: 'Tubeless Radial', Origin: 'India' },
            addons: [],
            tyre_brand: 'MRF',
            tyre_model: 'ZVTV',
            tyre_width: '185',
            tyre_profile: '65',
            tyre_radius: '15',
            tyre_loadIndex: '88',
            tyre_speedRating: 'T',
            comparisonTable: null,
            faqs: null,
        },
    ];

    return serializeServicesToCsv(sampleRows);
}
