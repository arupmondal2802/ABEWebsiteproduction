// Shared CSV parser, smart column mapper, validator, normalizer, and serializer
// for bulk Car Database (Brand -> Model -> Variant) uploads & exports.
// Pure JS with zero Node/DOM dependencies so browser, Vite dev, Express, and Cloudflare Worker
// execute identical validation and parsing logic.

export const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_BULK_CAR_ROWS = 1000;

export const CAR_CSV_COLUMNS = [
    'brand',
    'brandLogo',
    'sortOrder',
    'model',
    'modelImage',
    'version',
    'yearRange',
    'fuelType',
    'tag',
    'frontTyresSpec',
    'frontTyresWidth',
    'frontTyresProfile',
    'frontTyresRadius',
    'rearTyresSpec',
    'rearTyresWidth',
    'rearTyresProfile',
    'rearTyresRadius',
];

export const TARGET_CAR_FIELDS = [
    { key: '', label: '— Ignore Column —' },
    { key: 'brand', label: 'Brand Name * (New or Existing)' },
    { key: 'brandLogo', label: 'Brand Logo URL' },
    { key: 'sortOrder', label: 'Brand Display Order' },
    { key: 'model', label: 'Model Name' },
    { key: 'modelImage', label: 'Model Image URL' },
    { key: 'version', label: 'Variant / Version Name' },
    { key: 'yearRange', label: 'Year Range (e.g. 2020-2025)' },
    { key: 'fuelType', label: 'Fuel Type (Petrol/Diesel/EV/CNG)' },
    { key: 'tag', label: 'Car Size Tag (hatchback/sedan/suv...)' },
    { key: 'frontTyresSpec', label: 'Front Tyre Spec (e.g. 195/55 R16)' },
    { key: 'frontTyresWidth', label: 'Front Tyre Width' },
    { key: 'frontTyresProfile', label: 'Front Tyre Profile' },
    { key: 'frontTyresRadius', label: 'Front Tyre Radius' },
    { key: 'rearTyresSpec', label: 'Rear Tyre Spec (e.g. 195/55 R16)' },
    { key: 'rearTyresWidth', label: 'Rear Tyre Width' },
    { key: 'rearTyresProfile', label: 'Rear Tyre Profile' },
    { key: 'rearTyresRadius', label: 'Rear Tyre Radius' },
];

const CANONICAL_FIELDS_LOWER = new Map(
    CAR_CSV_COLUMNS.map((col) => [col.toLowerCase(), col])
);

const HEADER_ALIASES = {
    brand: 'brand',
    brandname: 'brand',
    carbrand: 'brand',
    make: 'brand',
    manufacturer: 'brand',
    oem: 'brand',
    company: 'brand',
    vehiclebrand: 'brand',
    marque: 'brand',

    brandlogo: 'brandLogo',
    logo: 'brandLogo',
    logourl: 'brandLogo',
    brandlogourl: 'brandLogo',
    brandimg: 'brandLogo',
    brandimage: 'brandLogo',

    sortorder: 'sortOrder',
    displayorder: 'sortOrder',
    brandorder: 'sortOrder',
    order: 'sortOrder',
    priority: 'sortOrder',
    position: 'sortOrder',
    rank: 'sortOrder',

    model: 'model',
    modelname: 'model',
    carmodel: 'model',
    vehiclemodel: 'model',

    modelimage: 'modelImage',
    modelimg: 'modelImage',
    modelimageurl: 'modelImage',
    carimage: 'modelImage',
    image: 'modelImage',
    imageurl: 'modelImage',
    photo: 'modelImage',

    version: 'version',
    variant: 'version',
    variantname: 'version',
    carversion: 'version',
    carvariant: 'version',
    trim: 'version',
    grade: 'version',
    submodel: 'version',

    yearrange: 'yearRange',
    years: 'yearRange',
    year: 'yearRange',
    modelyear: 'yearRange',
    modelyears: 'yearRange',
    productionyears: 'yearRange',

    fueltype: 'fuelType',
    fuel: 'fuelType',
    engine: 'fuelType',
    powertrain: 'fuelType',

    tag: 'tag',
    carsizetag: 'tag',
    sizetag: 'tag',
    carsize: 'tag',
    size: 'tag',
    bodytype: 'tag',
    segment: 'tag',
    vehicletype: 'tag',
    category: 'tag',

    fronttyresspec: 'frontTyresSpec',
    fronttyres: 'frontTyresSpec',
    fronttyre: 'frontTyresSpec',
    fronttyresize: 'frontTyresSpec',
    fronttirespec: 'frontTyresSpec',
    fronttires: 'frontTyresSpec',
    fronttire: 'frontTyresSpec',
    frontspec: 'frontTyresSpec',

    fronttyreswidth: 'frontTyresWidth',
    frontwidth: 'frontTyresWidth',
    fronttyrewidth: 'frontTyresWidth',

    fronttyresprofile: 'frontTyresProfile',
    frontprofile: 'frontTyresProfile',
    fronttyreprofile: 'frontTyresProfile',

    fronttyresradius: 'frontTyresRadius',
    frontradius: 'frontTyresRadius',
    fronttyreradius: 'frontTyresRadius',
    frontrim: 'frontTyresRadius',

    reartyresspec: 'rearTyresSpec',
    reartyres: 'rearTyresSpec',
    reartyre: 'rearTyresSpec',
    reartyresize: 'rearTyresSpec',
    reartirespec: 'rearTyresSpec',
    reartires: 'rearTyresSpec',
    reartire: 'rearTyresSpec',
    rearspec: 'rearTyresSpec',

    reartyreswidth: 'rearTyresWidth',
    rearwidth: 'rearTyresWidth',
    reartyrewidth: 'rearTyresWidth',

    reartyresprofile: 'rearTyresProfile',
    rearprofile: 'rearTyresProfile',
    reartyreprofile: 'rearTyresProfile',

    reartyresradius: 'rearTyresRadius',
    rearradius: 'rearTyresRadius',
    reartyreradius: 'rearTyresRadius',
    rearrim: 'rearTyresRadius',
};

const KNOWN_CAR_SIZE_TAGS = new Set([
    'micro',
    'hatchback',
    'sedan',
    'crossover',
    'suv',
    'luxury',
]);

const normalizeHeaderKey = (raw) =>
    String(raw || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

const stripFormulaPrefix = (raw) => {
    const s = String(raw ?? '').trim();
    if (/^'[=+\-@\t\r]/.test(s)) return s.slice(1).trim();
    return s;
};

/**
 * RFC-4180 compliant CSV parser handling quoted newlines, escaped quotes (""),
 * UTF-8 BOM, and CR/CRLF/LF line endings. Skips completely blank rows.
 */
export function parseCarCsvMatrix(csvText) {
    if (typeof csvText !== 'string') return [];
    const text = csvText.replace(/^\uFEFF/, '');
    const rows = [];
    let currentRow = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];

        if (inQuotes) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    currentField += '"';
                    i += 1;
                } else {
                    inQuotes = false;
                }
            } else {
                currentField += ch;
            }
            continue;
        }

        if (ch === '"') {
            inQuotes = true;
        } else if (ch === ',') {
            currentRow.push(currentField);
            currentField = '';
        } else if (ch === '\r') {
            if (text[i + 1] === '\n') i += 1;
            currentRow.push(currentField);
            if (currentRow.some((cell) => cell.trim() !== '')) {
                rows.push(currentRow);
            }
            currentRow = [];
            currentField = '';
        } else if (ch === '\n') {
            currentRow.push(currentField);
            if (currentRow.some((cell) => cell.trim() !== '')) {
                rows.push(currentRow);
            }
            currentRow = [];
            currentField = '';
        } else {
            currentField += ch;
        }
    }

    if (inQuotes) {
        throw new Error('Malformed CSV: unclosed quotation mark.');
    }

    if (currentField.length > 0 || currentRow.length > 0) {
        currentRow.push(currentField);
        if (currentRow.some((cell) => cell.trim() !== '')) {
            rows.push(currentRow);
        }
    }

    return rows;
}

export function matchSingleCarHeader(rawHeader) {
    const trimmed = String(rawHeader || '').trim();
    if (!trimmed) return { field: '', confidence: 'ignored' };

    const exact = CANONICAL_FIELDS_LOWER.get(trimmed.toLowerCase());
    if (exact) return { field: exact, confidence: 'exact' };

    const norm = normalizeHeaderKey(trimmed);
    if (HEADER_ALIASES[norm]) {
        return { field: HEADER_ALIASES[norm], confidence: 'smart' };
    }

    // Fuzzy substring fallback for messy exports
    if (norm.includes('brand') && norm.includes('logo')) return { field: 'brandLogo', confidence: 'smart' };
    if (norm.includes('brand') && (norm.includes('order') || norm.includes('sort'))) return { field: 'sortOrder', confidence: 'smart' };
    if (norm.includes('brand') || norm === 'make' || norm.includes('manufacturer')) return { field: 'brand', confidence: 'smart' };
    if (norm.includes('model') && (norm.includes('img') || norm.includes('image') || norm.includes('photo') || norm.includes('url'))) {
        return { field: 'modelImage', confidence: 'smart' };
    }
    if (norm.includes('model')) return { field: 'model', confidence: 'smart' };
    if (norm.includes('version') || norm.includes('variant') || norm.includes('trim')) return { field: 'version', confidence: 'smart' };
    if (norm.includes('year')) return { field: 'yearRange', confidence: 'smart' };
    if (norm.includes('fuel')) return { field: 'fuelType', confidence: 'smart' };
    if (norm.includes('tag') || norm.includes('bodytype') || norm.includes('carsize')) return { field: 'tag', confidence: 'smart' };

    if (norm.includes('front') && (norm.includes('tyre') || norm.includes('tire'))) {
        if (norm.includes('width')) return { field: 'frontTyresWidth', confidence: 'smart' };
        if (norm.includes('profile') || norm.includes('aspect')) return { field: 'frontTyresProfile', confidence: 'smart' };
        if (norm.includes('radius') || norm.includes('rim')) return { field: 'frontTyresRadius', confidence: 'smart' };
        return { field: 'frontTyresSpec', confidence: 'smart' };
    }
    if (norm.includes('rear') && (norm.includes('tyre') || norm.includes('tire'))) {
        if (norm.includes('width')) return { field: 'rearTyresWidth', confidence: 'smart' };
        if (norm.includes('profile') || norm.includes('aspect')) return { field: 'rearTyresProfile', confidence: 'smart' };
        if (norm.includes('radius') || norm.includes('rim')) return { field: 'rearTyresRadius', confidence: 'smart' };
        return { field: 'rearTyresSpec', confidence: 'smart' };
    }

    return { field: '', confidence: 'ignored' };
}

export function detectCarCsvHeaderRowIndex(matrix) {
    if (!Array.isArray(matrix) || matrix.length === 0) return 0;
    const scanLimit = Math.min(matrix.length, 6);
    let bestIdx = 0;
    let bestScore = -1;

    for (let r = 0; r < scanLimit; r++) {
        const row = matrix[r] || [];
        let score = 0;
        const matchedFields = new Set();
        row.forEach((cell) => {
            const match = matchSingleCarHeader(cell);
            if (match.field && !matchedFields.has(match.field)) {
                matchedFields.add(match.field);
                score += match.confidence === 'exact' ? 3 : 2;
            }
        });
        if (matchedFields.has('brand')) score += 2;
        if (matchedFields.has('model')) score += 1;
        if (score > bestScore) {
            bestScore = score;
            bestIdx = r;
        }
    }

    return bestScore > 0 ? bestIdx : 0;
}

export function buildCarAutoColumnMapping(headerRow = []) {
    const usedFields = new Set();
    return headerRow.map((rawHeader, colIndex) => {
        const match = matchSingleCarHeader(rawHeader);
        let field = match.field;
        let confidence = match.confidence;
        if (field && usedFields.has(field)) {
            field = '';
            confidence = 'ignored';
        }
        if (field) usedFields.add(field);
        return {
            colIndex,
            rawHeader: String(rawHeader || '').trim(),
            field,
            confidence,
            sample: '',
        };
    });
}

const isSafeUrlOrEmpty = (rawUrl) => {
    const s = stripFormulaPrefix(rawUrl);
    if (!s) return { ok: true, value: '' };
    if (s.length > 1000) return { ok: false, error: 'URL exceeds 1000 characters' };
    if (/^(javascript|vbscript|data):/i.test(s)) {
        return { ok: false, error: `disallowed URL scheme in "${s.slice(0, 40)}"` };
    }
    if (s.startsWith('/') || /^https?:\/\//i.test(s)) {
        return { ok: true, value: s };
    }
    return { ok: false, error: `URL "${s.slice(0, 50)}" must start with https://, http://, or /` };
};

const extractTyreParts = (spec) => {
    const clean = String(spec || '').trim();
    if (!clean) return { width: '', profile: '', radius: '' };
    const m = clean.match(/(\d{3})\s*[\/\\-]\s*(\d{2,3})\s*[RrZz-]*\s*(\d{2})/);
    if (!m) return { width: '', profile: '', radius: '' };
    return { width: m[1] || '', profile: m[2] || '', radius: m[3] || '' };
};

const normalizeSizeTag = (raw) => {
    const clean = stripFormulaPrefix(raw).slice(0, 60);
    if (!clean) return '';
    const lower = clean.toLowerCase();
    return KNOWN_CAR_SIZE_TAGS.has(lower) ? lower : clean;
};

export function validateAndBuildCarRow(rawRecord = {}, rowNumber = 1) {
    const errors = [];
    const warnings = [];

    const brand = stripFormulaPrefix(rawRecord.brand).slice(0, 120);
    if (!brand) errors.push('brand is required');

    const brandLogoRes = isSafeUrlOrEmpty(rawRecord.brandLogo);
    if (!brandLogoRes.ok) errors.push(`brandLogo ${brandLogoRes.error}`);

    let sortOrder = null;
    const rawSortOrder = stripFormulaPrefix(rawRecord.sortOrder);
    if (rawSortOrder !== '') {
        const num = Number(rawSortOrder);
        if (!Number.isFinite(num) || !Number.isInteger(num) || num < -10000 || num > 100000) {
            errors.push(`sortOrder "${rawSortOrder}" must be a whole number`);
        } else {
            sortOrder = num;
        }
    }

    const model = stripFormulaPrefix(rawRecord.model).slice(0, 120);
    const modelImageRes = isSafeUrlOrEmpty(rawRecord.modelImage);
    if (!modelImageRes.ok) errors.push(`modelImage ${modelImageRes.error}`);

    const version = stripFormulaPrefix(rawRecord.version).slice(0, 140);
    const yearRange = stripFormulaPrefix(rawRecord.yearRange).slice(0, 60);
    const fuelType = stripFormulaPrefix(rawRecord.fuelType).slice(0, 60);
    const tag = normalizeSizeTag(rawRecord.tag);

    const frontTyresSpec = stripFormulaPrefix(rawRecord.frontTyresSpec).slice(0, 80);
    const parsedFront = extractTyreParts(frontTyresSpec);
    const frontTyresWidth = (stripFormulaPrefix(rawRecord.frontTyresWidth) || parsedFront.width).slice(0, 20);
    const frontTyresProfile = (stripFormulaPrefix(rawRecord.frontTyresProfile) || parsedFront.profile).slice(0, 20);
    const frontTyresRadius = (stripFormulaPrefix(rawRecord.frontTyresRadius) || parsedFront.radius).slice(0, 20);

    const rearTyresSpec = (stripFormulaPrefix(rawRecord.rearTyresSpec) || frontTyresSpec).slice(0, 80);
    const parsedRear = extractTyreParts(rearTyresSpec);
    const rearTyresWidth = (stripFormulaPrefix(rawRecord.rearTyresWidth) || parsedRear.width || frontTyresWidth).slice(0, 20);
    const rearTyresProfile = (stripFormulaPrefix(rawRecord.rearTyresProfile) || parsedRear.profile || frontTyresProfile).slice(0, 20);
    const rearTyresRadius = (stripFormulaPrefix(rawRecord.rearTyresRadius) || parsedRear.radius || frontTyresRadius).slice(0, 20);

    const hasVariantAttrs = Boolean(
        yearRange || fuelType || tag || frontTyresSpec || frontTyresWidth ||
        frontTyresProfile || frontTyresRadius || rearTyresSpec || rearTyresWidth ||
        rearTyresProfile || rearTyresRadius
    );

    if (modelImageRes.value && !model) {
        errors.push('model name is required when providing modelImage');
    }
    if ((version || hasVariantAttrs) && !model) {
        errors.push('model name is required when adding a variant');
    }
    if (hasVariantAttrs && !version) {
        errors.push('version (variant name) is required when variant fields (fuelType/yearRange/tag/tyres) are provided');
    }

    return {
        rowNumber,
        valid: errors.length === 0,
        errors,
        warnings,
        entry: {
            brand,
            brandLogo: brandLogoRes.value,
            sortOrder,
            model,
            modelImage: modelImageRes.value,
            version,
            yearRange,
            fuelType,
            tag,
            frontTyresSpec,
            frontTyresWidth,
            frontTyresProfile,
            frontTyresRadius,
            rearTyresSpec,
            rearTyresWidth,
            rearTyresProfile,
            rearTyresRadius,
        },
    };
}

export function analyzeCarDatabaseCsv(csvText) {
    const matrix = parseCarCsvMatrix(csvText);
    if (matrix.length === 0) {
        return { ok: false, error: 'The CSV file is empty.', matrix: [] };
    }

    const headerRowIndex = detectCarCsvHeaderRowIndex(matrix);
    const maxCols = Math.max(...matrix.map((r) => r.length));
    const headerRow = Array.from({ length: maxCols }, (_, i) => String(matrix[headerRowIndex]?.[i] ?? '').trim());
    const dataRows = matrix.slice(headerRowIndex + 1);

    if (dataRows.length === 0) {
        return { ok: false, error: 'CSV has headers but no car data rows.', matrix };
    }
    if (dataRows.length > MAX_BULK_CAR_ROWS) {
        return {
            ok: false,
            error: `CSV contains ${dataRows.length} rows, exceeding the maximum of ${MAX_BULK_CAR_ROWS} rows per upload.`,
            matrix,
        };
    }

    const columns = buildCarAutoColumnMapping(headerRow).map((col) => ({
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

export function evaluateMappedCarCsvRows({
    matrix,
    headerRowIndex = 0,
    hasHeaderRow = true,
    columnMapping = [],
    existingBrands = [],
    existingModels = [],
    existingVariants = [],
}) {
    if (!Array.isArray(matrix) || matrix.length === 0) {
        return { ok: false, error: 'The CSV file is empty.', rows: [], hasBrand: false };
    }

    const dataStartIdx = hasHeaderRow ? headerRowIndex + 1 : 0;
    const dataRows = matrix.slice(dataStartIdx);
    if (dataRows.length === 0) {
        return { ok: false, error: 'CSV has no data rows beneath the header row.', rows: [], hasBrand: false };
    }
    if (dataRows.length > MAX_BULK_CAR_ROWS) {
        return {
            ok: false,
            error: `CSV contains ${dataRows.length} rows, exceeding the maximum of ${MAX_BULK_CAR_ROWS} rows per upload.`,
            rows: [],
            hasBrand: false,
        };
    }

    const mappedFieldsSet = new Set(columnMapping.map((c) => c.field).filter(Boolean));
    const hasBrand = mappedFieldsSet.has('brand');
    if (!hasBrand) {
        return {
            ok: false,
            error: 'Please map a column for Brand Name * in Smart Column Mapping.',
            rows: [],
            hasBrand: false,
        };
    }

    // Build case-insensitive lookup state combining DB rows + earlier rows in the same CSV
    const brandMap = new Map();
    const brandById = new Map();
    existingBrands.forEach((b) => {
        if (!b?.name) return;
        const key = String(b.name).trim().toLowerCase();
        brandMap.set(key, b.id);
        brandById.set(b.id, key);
    });

    const modelMap = new Map();
    const modelById = new Map();
    existingModels.forEach((m) => {
        const bKey = brandById.get(m.brandId);
        if (!bKey || !m?.name) return;
        const key = `${bKey}::${String(m.name).trim().toLowerCase()}`;
        modelMap.set(key, m.id);
        modelById.set(m.id, key);
    });

    const variantSet = new Set();
    existingVariants.forEach((v) => {
        const mKey = modelById.get(v.modelId);
        if (!mKey || !v?.version) return;
        variantSet.add(`${mKey}::${String(v.version).trim().toLowerCase()}`);
    });

    const csvSeenBrands = new Set();
    const csvSeenModels = new Set();
    const csvSeenVariants = new Set();

    const rows = dataRows.map((cells, idx) => {
        const record = {};
        columnMapping.forEach(({ colIndex, field }) => {
            if (!field) return;
            const rawVal = cells[colIndex] !== undefined ? String(cells[colIndex]).trim() : '';
            if (rawVal) record[field] = rawVal;
        });

        const base = validateAndBuildCarRow(record, dataStartIdx + idx + 1);
        const { brand, model, version } = base.entry;
        const bKey = brand.toLowerCase();
        const mKey = model ? `${bKey}::${model.toLowerCase()}` : '';
        const vKey = version ? `${mKey}::${version.toLowerCase()}` : '';

        let action = 'update';
        let actionLabel = 'Update';
        if (!base.valid) {
            action = 'error';
            actionLabel = 'Error';
        } else {
            const brandExistsInDb = brandMap.has(bKey);
            const brandKnownNow = brandExistsInDb || csvSeenBrands.has(bKey);
            const modelExistsInDb = mKey ? modelMap.has(mKey) : false;
            const modelKnownNow = mKey ? (modelExistsInDb || csvSeenModels.has(mKey)) : false;
            const variantExistsInDb = vKey ? variantSet.has(vKey) : false;
            const variantKnownNow = vKey ? (variantExistsInDb || csvSeenVariants.has(vKey)) : false;

            if (!brandKnownNow) {
                action = 'new-brand';
                actionLabel = model ? 'New Brand + Model' : 'New Brand';
            } else if (mKey && !modelKnownNow) {
                action = 'new-model';
                actionLabel = brandExistsInDb ? 'Add Model to Brand' : 'New Model';
            } else if (vKey && !variantKnownNow) {
                action = 'new-variant';
                actionLabel = 'New Variant';
            } else {
                action = 'update';
                actionLabel = vKey ? 'Update Variant' : (mKey ? 'Update Model' : 'Update Brand');
            }

            if (vKey && csvSeenVariants.has(vKey)) {
                base.warnings.push(`Duplicate "${brand} ${model} ${version}" in CSV — later row wins.`);
            }

            if (bKey) csvSeenBrands.add(bKey);
            if (mKey) csvSeenModels.add(mKey);
            if (vKey) csvSeenVariants.add(vKey);
        }

        return {
            ...base,
            action,
            actionLabel,
        };
    });

    return { ok: true, error: null, rows, hasBrand: true };
}

export function parseCarDatabaseCsv(csvText, options = {}) {
    let analyzed;
    try {
        analyzed = analyzeCarDatabaseCsv(csvText);
    } catch (err) {
        return { ok: false, error: err.message, rows: [] };
    }
    if (!analyzed.ok) {
        return { ok: false, error: analyzed.error, rows: [] };
    }

    return evaluateMappedCarCsvRows({
        matrix: analyzed.matrix,
        headerRowIndex: analyzed.headerRowIndex,
        hasHeaderRow: analyzed.hasHeaderRow,
        columnMapping: analyzed.columns,
        existingBrands: options.existingBrands,
        existingModels: options.existingModels,
        existingVariants: options.existingVariants,
    });
}

export function normalizeBulkCarPayloadItem(item, index = 0) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return { ok: false, error: `Item at index ${index} must be an object.` };
    }

    const record = {
        brand: item.brand ?? item.brandName ?? item.make ?? '',
        brandLogo: item.brandLogo ?? item.logo ?? '',
        sortOrder: item.sortOrder ?? '',
        model: item.model ?? item.modelName ?? '',
        modelImage: item.modelImage ?? item.image ?? '',
        version: item.version ?? item.variant ?? '',
        yearRange: item.yearRange ?? item.year_range ?? '',
        fuelType: item.fuelType ?? item.fuel_type ?? '',
        tag: item.tag ?? '',
        frontTyresSpec: item.frontTyresSpec ?? item.front_tyres?.full_spec ?? '',
        frontTyresWidth: item.frontTyresWidth ?? item.front_tyres?.width ?? '',
        frontTyresProfile: item.frontTyresProfile ?? item.front_tyres?.profile ?? '',
        frontTyresRadius: item.frontTyresRadius ?? item.front_tyres?.radius ?? '',
        rearTyresSpec: item.rearTyresSpec ?? item.rear_tyres?.full_spec ?? '',
        rearTyresWidth: item.rearTyresWidth ?? item.rear_tyres?.width ?? '',
        rearTyresProfile: item.rearTyresProfile ?? item.rear_tyres?.profile ?? '',
        rearTyresRadius: item.rearTyresRadius ?? item.rear_tyres?.radius ?? '',
    };

    const validated = validateAndBuildCarRow(record, index + 1);
    if (!validated.valid) {
        const label = [validated.entry.brand, validated.entry.model].filter(Boolean).join(' ') || 'row';
        return { ok: false, error: `Row ${index + 1} (${label}): ${validated.errors.join('; ')}` };
    }
    return { ok: true, entry: validated.entry };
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

export function serializeCarDatabaseToCsv(brands = [], models = [], variants = []) {
    const lines = [CAR_CSV_COLUMNS.map((c) => formatCsvCell(c, { neutralizeFormula: false })).join(',')];

    const modelsByBrand = new Map();
    for (const m of models) {
        if (!modelsByBrand.has(m.brandId)) modelsByBrand.set(m.brandId, []);
        modelsByBrand.get(m.brandId).push(m);
    }

    const variantsByModel = new Map();
    for (const v of variants) {
        if (!variantsByModel.has(v.modelId)) variantsByModel.set(v.modelId, []);
        variantsByModel.get(v.modelId).push(v);
    }

    const pushRow = (b, m = null, v = null) => {
        const row = [
            b.name || '',
            b.logo || '',
            b.sortOrder ?? '',
            m?.name || '',
            m?.image || '',
            v?.version || '',
            v?.yearRange || '',
            v?.fuelType || '',
            v?.tag || '',
            v?.frontTyresSpec || '',
            v?.frontTyresWidth || '',
            v?.frontTyresProfile || '',
            v?.frontTyresRadius || '',
            v?.rearTyresSpec || '',
            v?.rearTyresWidth || '',
            v?.rearTyresProfile || '',
            v?.rearTyresRadius || '',
        ];
        lines.push(row.map((val) => formatCsvCell(val)).join(','));
    };

    for (const b of brands) {
        const brandModels = modelsByBrand.get(b.id) || [];
        if (brandModels.length === 0) {
            pushRow(b);
            continue;
        }
        for (const m of brandModels) {
            const modelVariants = variantsByModel.get(m.id) || [];
            if (modelVariants.length === 0) {
                pushRow(b, m);
                continue;
            }
            for (const v of modelVariants) {
                pushRow(b, m, v);
            }
        }
    }

    return lines.join('\r\n');
}

export function generateSampleCarDatabaseCsv() {
    const sampleBrands = [
        { id: 1, name: 'BYD', logo: 'https://abigengine.in/assets/images/car-brand-default.png', sortOrder: 15 },
        { id: 2, name: 'Hyundai', logo: '', sortOrder: null },
    ];
    const sampleModels = [
        { id: 1, brandId: 1, name: 'Seal', image: 'https://abigengine.in/assets/images/car-model-default.png' },
        { id: 2, brandId: 1, name: 'Atto 3', image: 'https://abigengine.in/assets/images/car-model-default.png' },
        { id: 3, brandId: 2, name: 'Creta EV', image: 'https://abigengine.in/assets/images/car-model-default.png' },
    ];
    const sampleVariants = [
        {
            id: 1,
            modelId: 1,
            version: 'Dynamic 61.4 kWh',
            yearRange: '2024-2026',
            fuelType: 'EV',
            tag: 'sedan',
            frontTyresSpec: '225/50 R18',
            frontTyresWidth: '225',
            frontTyresProfile: '50',
            frontTyresRadius: '18',
            rearTyresSpec: '225/50 R18',
            rearTyresWidth: '225',
            rearTyresProfile: '50',
            rearTyresRadius: '18',
        },
        {
            id: 2,
            modelId: 2,
            version: 'Superior 60.48 kWh',
            yearRange: '2023-2026',
            fuelType: 'EV',
            tag: 'suv',
            frontTyresSpec: '215/55 R18',
            frontTyresWidth: '215',
            frontTyresProfile: '55',
            frontTyresRadius: '18',
            rearTyresSpec: '215/55 R18',
            rearTyresWidth: '215',
            rearTyresProfile: '55',
            rearTyresRadius: '18',
        },
        {
            id: 3,
            modelId: 3,
            version: 'Excellence LR 51.4 kWh',
            yearRange: '2025-2026',
            fuelType: 'EV',
            tag: 'suv',
            frontTyresSpec: '215/60 R17',
            frontTyresWidth: '215',
            frontTyresProfile: '60',
            frontTyresRadius: '17',
            rearTyresSpec: '215/60 R17',
            rearTyresWidth: '215',
            rearTyresProfile: '60',
            rearTyresRadius: '17',
        },
    ];
    return serializeCarDatabaseToCsv(sampleBrands, sampleModels, sampleVariants);
}
