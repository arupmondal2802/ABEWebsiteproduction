import { setButtonLoadingState } from '../dom-helpers.js';
import { showNotification, escapeHtml } from '../lib/utils.js';
import {
    MAX_CSV_BYTES,
    MAX_BULK_CAR_ROWS,
    CAR_CSV_COLUMNS,
    TARGET_CAR_FIELDS,
    analyzeCarDatabaseCsv,
    buildCarAutoColumnMapping,
    evaluateMappedCarCsvRows,
    generateSampleCarDatabaseCsv,
    serializeCarDatabaseToCsv,
} from '../lib/csvCarDatabase.js';
import * as api from '../api.js';

let carBrandsCache = [];
let carModelsCache = [];
let carVariantsCache = [];
let editingBrandId = null;
let editingModelId = null;
let editingVariantId = null;
let addingModelForBrandId = null;
let addingVariantForModelId = null;

// <details> open/closed state must be tracked explicitly across tree re-renders
let openBrandIds = new Set();
let openModelIds = new Set();

// ── Bulk CSV Upload state ────────────────────────────────────────────────────

let carDbStorageMode = 'unknown';

export const setCarDbStorageMode = (mode) => {
    carDbStorageMode = mode || 'unknown';
    refreshCarBulkCsvArea();
};

const bulkCarState = {
    isOpen: false,
    fileName: '',
    fileSize: 0,
    parseError: '',
    mappingError: '',
    matrix: [],
    headerRowIndex: 0,
    hasHeaderRow: true,
    columns: [],
    rows: [],
    skipInvalid: true,
    uploading: false,
    progressProcessed: 0,
    progressTotal: 0,
    resultSummary: null,
};

const resetBulkCarState = ({ keepOpen = false } = {}) => {
    bulkCarState.isOpen = keepOpen;
    bulkCarState.fileName = '';
    bulkCarState.fileSize = 0;
    bulkCarState.parseError = '';
    bulkCarState.mappingError = '';
    bulkCarState.matrix = [];
    bulkCarState.headerRowIndex = 0;
    bulkCarState.hasHeaderRow = true;
    bulkCarState.columns = [];
    bulkCarState.rows = [];
    bulkCarState.skipInvalid = true;
    bulkCarState.uploading = false;
    bulkCarState.progressProcessed = 0;
    bulkCarState.progressTotal = 0;
    bulkCarState.resultSummary = null;
};

const formatFileSize = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const triggerCsvDownload = (filename, csvContent) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const recalculateCarCsvRows = () => {
    if (!bulkCarState.matrix || bulkCarState.matrix.length === 0) {
        bulkCarState.rows = [];
        bulkCarState.mappingError = '';
        return;
    }
    const evaluated = evaluateMappedCarCsvRows({
        matrix: bulkCarState.matrix,
        headerRowIndex: bulkCarState.headerRowIndex,
        hasHeaderRow: bulkCarState.hasHeaderRow,
        columnMapping: bulkCarState.columns,
        existingBrands: carBrandsCache,
        existingModels: carModelsCache,
        existingVariants: carVariantsCache,
    });
    if (!evaluated.ok) {
        bulkCarState.mappingError = evaluated.error || 'Column mapping error.';
        bulkCarState.rows = [];
    } else {
        bulkCarState.mappingError = '';
        bulkCarState.rows = evaluated.rows;
    }
};

const renderCarStorageBadge = () => {
    if (carDbStorageMode === 'neon') {
        return `<div class="admin-bulk-storage-badge neon"><i class="fas fa-database"></i> Connected to Neon PostgreSQL — CSV uploads and brand/model/variant edits save permanently to your live Neon database.</div>`;
    }
    if (carDbStorageMode === 'preview-cache' || carDbStorageMode === 'unconfigured') {
        return `<div class="admin-bulk-storage-badge preview"><i class="fas fa-exclamation-triangle"></i> Neon PostgreSQL Not Connected on this server (<code>DATABASE_URL</code> missing here — Cloudflare Worker secrets are separate from AI Studio preview secrets). Add <code>DATABASE_URL</code> in this environment's Secrets so CSV uploads save permanently in Neon, or manage them on your redeployed Cloudflare site.</div>`;
    }
    return '';
};

const renderCarConfidenceBadge = (col) => {
    if (!col.field) return '<span class="admin-map-badge ignored">Ignored</span>';
    if (col.confidence === 'exact') return '<span class="admin-map-badge exact">Exact</span>';
    if (col.confidence === 'manual') return '<span class="admin-map-badge manual">Manual</span>';
    return '<span class="admin-map-badge smart">Auto-Matched</span>';
};

const renderCarSmartMapper = () => {
    if (!bulkCarState.columns.length) return '';
    const mappedCount = bulkCarState.columns.filter((c) => c.field).length;
    const headerCandidates = bulkCarState.matrix.slice(0, Math.min(5, bulkCarState.matrix.length));

    return `
        <div class="admin-bulk-mapping-card">
            <div class="admin-bulk-mapping-head">
                <div>
                    <strong style="font-size:14px"><i class="fas fa-wand-magic-sparkles"></i> Smart Column Mapping</strong>
                    <span class="admin-bulk-mapping-count">${mappedCount} of ${bulkCarState.columns.length} columns mapped</span>
                </div>
                <div class="admin-bulk-mapping-controls">
                    <label class="day-checkbox" style="font-size:13px">
                        <input type="checkbox" id="car-bulk-csv-has-header-checkbox" ${bulkCarState.hasHeaderRow ? 'checked' : ''} ${bulkCarState.uploading ? 'disabled' : ''}>
                        First row is header
                    </label>
                    ${bulkCarState.hasHeaderRow && headerCandidates.length > 1 ? `
                        <label style="font-size:12px;color:var(--text-secondary)">
                            Header row:
                            <select id="car-bulk-csv-header-row-select" class="admin-map-select-compact" ${bulkCarState.uploading ? 'disabled' : ''}>
                                ${headerCandidates.map((row, idx) => {
                                    const snippet = row.filter(Boolean).slice(0, 3).join(', ').slice(0, 40) || '(blank)';
                                    return `<option value="${idx}" ${idx === bulkCarState.headerRowIndex ? 'selected' : ''}>Row ${idx + 1}: ${escapeHtml(snippet)}</option>`;
                                }).join('')}
                            </select>
                        </label>
                    ` : ''}
                </div>
            </div>

            <div class="admin-bulk-mapping-wrap">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>CSV Column Header</th>
                            <th>Sample Cell</th>
                            <th>Match</th>
                            <th>Maps To Car Field</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${bulkCarState.columns.map((col) => `
                            <tr class="${col.field ? '' : 'row-inactive'}">
                                <td><strong>${escapeHtml(col.rawHeader || `(Col ${col.colIndex + 1})`)}</strong></td>
                                <td class="admin-map-sample">${col.sample ? escapeHtml(col.sample.slice(0, 60)) : '<span style="color:var(--text-muted)">—</span>'}</td>
                                <td>${renderCarConfidenceBadge(col)}</td>
                                <td>
                                    <select class="form-group-input car-bulk-csv-col-map-select bulk-csv-col-map-select" data-col-index="${col.colIndex}" ${bulkCarState.uploading ? 'disabled' : ''}>
                                        ${TARGET_CAR_FIELDS.map((tf) => `
                                            <option value="${escapeHtml(tf.key)}" ${col.field === tf.key ? 'selected' : ''}>${escapeHtml(tf.label)}</option>
                                        `).join('')}
                                    </select>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
};

const renderCarActionBadge = (r) => {
    if (!r.valid) return '<span class="status-badge inactive">Error</span>';
    if (r.action === 'new-brand') return `<span class="status-badge scope-services">${escapeHtml(r.actionLabel)}</span>`;
    if (r.action === 'new-model') return `<span class="status-badge scope-services">${escapeHtml(r.actionLabel)}</span>`;
    if (r.action === 'new-variant') return `<span class="status-badge scope-services">${escapeHtml(r.actionLabel)}</span>`;
    return `<span class="status-badge active">${escapeHtml(r.actionLabel)}</span>`;
};

const renderCarBulkCsvPreview = () => {
    if (bulkCarState.parseError) {
        return `<div class="admin-bulk-alert error"><strong>Could not parse CSV:</strong> ${escapeHtml(bulkCarState.parseError)}</div>`;
    }
    if (!bulkCarState.matrix.length && bulkCarState.rows.length === 0) return '';

    const mapperHtml = renderCarSmartMapper();
    if (bulkCarState.mappingError) {
        return `${mapperHtml}<div class="admin-bulk-alert error"><strong>Column mapping needed:</strong> ${escapeHtml(bulkCarState.mappingError)}</div>`;
    }
    if (bulkCarState.rows.length === 0) return mapperHtml;

    const validRows = bulkCarState.rows.filter((r) => r.valid);
    const invalidRows = bulkCarState.rows.filter((r) => !r.valid);
    const warnRows = bulkCarState.rows.filter((r) => r.warnings.length > 0);
    const newBrandsCount = validRows.filter((r) => r.action === 'new-brand').length;
    const newModelsCount = validRows.filter((r) => r.action === 'new-model').length;
    const newVariantsCount = validRows.filter((r) => r.action === 'new-variant').length;
    const updateCount = validRows.filter((r) => r.action === 'update').length;
    const uploadableCount = validRows.length;
    const canUpload = !bulkCarState.uploading && uploadableCount > 0 && (bulkCarState.skipInvalid || invalidRows.length === 0);

    return `
        ${mapperHtml}

        <div class="admin-bulk-stats">
            <span class="admin-bulk-stat">File: ${escapeHtml(bulkCarState.fileName)} (${formatFileSize(bulkCarState.fileSize)})</span>
            <span class="admin-bulk-stat">Rows: ${bulkCarState.rows.length}</span>
            ${newBrandsCount > 0 ? `<span class="admin-bulk-stat create">New Brands: ${newBrandsCount}</span>` : ''}
            ${newModelsCount > 0 ? `<span class="admin-bulk-stat create">New Models: ${newModelsCount}</span>` : ''}
            ${newVariantsCount > 0 ? `<span class="admin-bulk-stat create">New Variants: ${newVariantsCount}</span>` : ''}
            <span class="admin-bulk-stat update">Updates: ${updateCount}</span>
            ${warnRows.length > 0 ? `<span class="admin-bulk-stat warn">Warnings: ${warnRows.length}</span>` : ''}
            ${invalidRows.length > 0 ? `<span class="admin-bulk-stat error">Errors: ${invalidRows.length}</span>` : ''}
        </div>

        ${invalidRows.length > 0 ? `
            <div class="form-group" style="margin-bottom:12px">
                <label class="day-checkbox">
                    <input type="checkbox" id="car-bulk-csv-skip-invalid" ${bulkCarState.skipInvalid ? 'checked' : ''} ${bulkCarState.uploading ? 'disabled' : ''}>
                    Skip ${invalidRows.length} invalid row(s) and upload the ${uploadableCount} valid row(s)
                </label>
            </div>
        ` : ''}

        <div class="admin-bulk-preview-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Row</th>
                        <th>Action</th>
                        <th>Brand</th>
                        <th>Model</th>
                        <th>Variant / Version</th>
                        <th>Fuel / Tag</th>
                        <th>Validation Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${bulkCarState.rows.map((r) => {
                        const notesHtml = r.errors.length > 0
                            ? `<div class="admin-bulk-note-error">${r.errors.map(escapeHtml).join('; ')}</div>`
                            : (r.warnings.length > 0
                                ? `<div class="admin-bulk-note-warn">${r.warnings.map(escapeHtml).join('; ')}</div>`
                                : '<span class="admin-bulk-note-ok">Ready</span>');
                        const fuelTag = [r.entry.fuelType, r.entry.tag].filter(Boolean).join(' · ') || '—';
                        return `
                            <tr class="${r.valid ? '' : 'row-inactive'}">
                                <td>${r.rowNumber}</td>
                                <td>${renderCarActionBadge(r)}</td>
                                <td><strong>${escapeHtml(r.entry.brand || '(missing brand)')}</strong></td>
                                <td>${escapeHtml(r.entry.model || '—')}</td>
                                <td>${escapeHtml(r.entry.version || '—')}</td>
                                <td>${escapeHtml(fuelTag)}</td>
                                <td>${notesHtml}</td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>

        ${bulkCarState.uploading ? `
            <div style="margin-bottom:12px">
                <div style="font-size:13px;font-weight:600;margin-bottom:6px">
                    Saving car database (${bulkCarState.progressProcessed} / ${bulkCarState.progressTotal})...
                </div>
                <progress class="admin-bulk-progress" max="${Math.max(bulkCarState.progressTotal, 1)}" value="${bulkCarState.progressProcessed}"></progress>
            </div>
        ` : ''}

        <div class="admin-bulk-actions-row">
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                <button type="button" class="auth-btn" id="start-car-bulk-csv-upload-btn" style="max-width:290px" ${canUpload ? '' : 'disabled'}>
                    <i class="fas fa-database"></i> Finalize &amp; Save ${uploadableCount} Row(s)
                </button>
                <button type="button" class="admin-btn-sm" id="reset-car-bulk-csv-btn" ${bulkCarState.uploading ? 'disabled' : ''}>Clear File</button>
            </div>
            ${invalidRows.length > 0 && !bulkCarState.skipInvalid ? '<span class="admin-bulk-note-error">Fix invalid rows or check "Skip invalid rows" to continue.</span>' : ''}
        </div>
    `;
};

const renderCarBulkCsvCard = () => {
    if (!bulkCarState.isOpen) return '';
    const summary = bulkCarState.resultSummary;
    const stats = summary?.stats;
    const statsDetail = stats
        ? ` Brands: +${stats.brandsCreated} new / ${stats.brandsUpdated} updated; Models: +${stats.modelsCreated} new / ${stats.modelsUpdated} updated; Variants: +${stats.variantsCreated} new / ${stats.variantsUpdated} updated.`
        : '';
    const isNeonSaved = summary?.storage === 'neon';
    const storageNote = isNeonSaved
        ? ' Saved permanently in Neon PostgreSQL.'
        : (summary?.warning ? ` (${escapeHtml(summary.warning)})` : '');
    const summaryHtml = summary ? `
        <div class="admin-bulk-alert ${summary.failedCount === 0 && isNeonSaved ? 'success' : (summary.savedCount > 0 ? 'warn' : 'error')}">
            <strong>${summary.failedCount === 0 && isNeonSaved ? 'Car database saved permanently to Neon PostgreSQL!' : 'Car database upload failed or could not save to Neon.'}</strong>
            ${summary.savedCount > 0 ? `Processed ${summary.savedCount} row(s)${summary.failedCount > 0 ? `, failed ${summary.failedCount}` : ''}.${escapeHtml(statsDetail)}${storageNote}` : ''}
            ${summary.errors?.length ? `<div style="margin-top:4px">${summary.errors.slice(0, 5).map(escapeHtml).join('<br>')}</div>` : ''}
        </div>` : '';

    return `
    <div class="admin-card admin-bulk-card" id="car-bulk-csv-card" style="margin-bottom:16px">
        <div class="admin-leads-header">
            <h3 style="margin:0"><i class="fas fa-file-csv"></i> Bulk Upload Car Database via CSV</h3>
            <button type="button" class="admin-btn-sm" id="close-car-bulk-csv-btn" ${bulkCarState.uploading ? 'disabled' : ''}>Close</button>
        </div>

        ${renderCarStorageBadge()}

        <div class="admin-bulk-step-row">
            <div>
                <strong style="font-size:14px">1. Download Sample CSV or Export Current Car Database</strong>
                <div style="font-size:12px;color:var(--text-secondary)">Add brand-new makes, add new models to existing brands, or update variants &amp; tyre specs in bulk. Blank brand/model metadata cells won&apos;t overwrite existing logos or images.</div>
            </div>
            <button type="button" class="admin-btn-sm" id="download-car-csv-sample-btn">
                <i class="fas fa-download"></i> Download Sample CSV
            </button>
        </div>

        <div class="admin-bulk-guide">
            Required column: <strong>brand</strong> (matches existing brands case-insensitively or creates new brands). Include <strong>model</strong> to add/update models, and optional <strong>version</strong> + tyre/fuel details to add/update variants. Max ${MAX_BULK_CAR_ROWS} rows / 2 MB per file.
            <details>
                <summary>View all canonical CSV column names (${CAR_CSV_COLUMNS.length})</summary>
                <div class="admin-bulk-cols-list">${CAR_CSV_COLUMNS.map((c) => `<code>${escapeHtml(c)}</code>`).join(', ')}</div>
            </details>
        </div>

        <div class="admin-bulk-dropzone" id="car-bulk-csv-dropzone">
            <div class="admin-bulk-dropzone-icon"><i class="fas fa-cloud-upload-alt"></i></div>
            <strong>Drag and drop your car database .csv file here</strong>
            <p>Supports reordered headers &amp; aliases (Make, Model, Variant, Body Type, Tyre Spec...)</p>
            <input type="file" id="car-bulk-csv-file-input" class="admin-bulk-file-input" accept=".csv,text/csv">
            <button type="button" class="admin-btn-sm primary" id="pick-car-bulk-csv-file-btn" ${bulkCarState.uploading ? 'disabled' : ''}>
                <i class="fas fa-folder-open"></i> Choose CSV File
            </button>
        </div>

        ${summaryHtml}
        <div id="car-bulk-csv-preview-area">${renderCarBulkCsvPreview()}</div>
    </div>`;
};

const refreshCarBulkCsvArea = () => {
    const area = document.getElementById('car-bulk-upload-area');
    if (area) area.innerHTML = renderCarBulkCsvCard();
};

const processSelectedCarCsvFile = async (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv' && file.type !== 'application/vnd.ms-excel') {
        resetBulkCarState({ keepOpen: true });
        bulkCarState.fileName = file.name;
        bulkCarState.fileSize = file.size;
        bulkCarState.parseError = 'Please select a valid .csv file.';
        refreshCarBulkCsvArea();
        return;
    }
    if (file.size > MAX_CSV_BYTES) {
        resetBulkCarState({ keepOpen: true });
        bulkCarState.fileName = file.name;
        bulkCarState.fileSize = file.size;
        bulkCarState.parseError = `File is ${formatFileSize(file.size)}, which exceeds the 2 MB limit.`;
        refreshCarBulkCsvArea();
        return;
    }

    try {
        const text = await file.text();
        const analyzed = analyzeCarDatabaseCsv(text);
        bulkCarState.fileName = file.name;
        bulkCarState.fileSize = file.size;
        bulkCarState.resultSummary = null;
        if (!analyzed.ok) {
            bulkCarState.parseError = analyzed.error || 'Failed to parse CSV.';
            bulkCarState.matrix = [];
            bulkCarState.columns = [];
            bulkCarState.rows = [];
            bulkCarState.mappingError = '';
        } else {
            bulkCarState.parseError = '';
            bulkCarState.matrix = analyzed.matrix;
            bulkCarState.headerRowIndex = analyzed.headerRowIndex;
            bulkCarState.hasHeaderRow = analyzed.hasHeaderRow;
            bulkCarState.columns = analyzed.columns;
            recalculateCarCsvRows();
        }
    } catch (err) {
        bulkCarState.parseError = err instanceof Error ? err.message : 'Unable to read CSV file.';
        bulkCarState.matrix = [];
        bulkCarState.columns = [];
        bulkCarState.rows = [];
        bulkCarState.mappingError = '';
    }
    refreshCarBulkCsvArea();
};

const handleCarBulkCsvUpload = async () => {
    if (bulkCarState.uploading) return;
    const validRows = bulkCarState.rows.filter((r) => r.valid);
    const invalidRows = bulkCarState.rows.filter((r) => !r.valid);

    if (validRows.length === 0) {
        showNotification('No valid car rows to upload.', 'error');
        return;
    }
    if (invalidRows.length > 0 && !bulkCarState.skipInvalid) {
        showNotification('Fix invalid rows or enable "Skip invalid rows" first.', 'error');
        return;
    }

    bulkCarState.uploading = true;
    bulkCarState.progressProcessed = 0;
    bulkCarState.progressTotal = validRows.length;
    bulkCarState.resultSummary = null;
    refreshCarBulkCsvArea();

    const payload = validRows.map((r) => r.entry);
    const result = await api.bulkSaveCarDatabase(payload, ({ processed, total }) => {
        bulkCarState.progressProcessed = processed;
        bulkCarState.progressTotal = total;
        refreshCarBulkCsvArea();
    });

    if (result.storage) carDbStorageMode = result.storage;
    bulkCarState.uploading = false;
    bulkCarState.resultSummary = result;

    if (result.savedCount > 0 && result.failedCount === 0) {
        await loadCarDatabaseData();
        api.fetchCarDatabase().catch(() => {});
        const s = result.stats;
        const msg = s
            ? `Saved permanently to Neon: +${s.brandsCreated} brand(s), +${s.modelsCreated} model(s), +${s.variantsCreated} variant(s)`
            : `Processed ${result.savedCount} car row(s) in Neon!`;
        showNotification(msg, 'success');
    } else if (result.errorCode === 'NEON_DATABASE_NOT_CONFIGURED') {
        showNotification('Neon DATABASE_URL is not configured — add DATABASE_URL in Secrets so uploads save permanently.', 'error');
    } else {
        if (result.savedCount > 0) {
            await loadCarDatabaseData();
            api.fetchCarDatabase().catch(() => {});
        }
        showNotification(result.errors?.[0] || 'Car database CSV upload failed.', 'error');
    }
    refreshCarBulkCsvArea();
};

// ── Tree render ──────────────────────────────────────────────────────────────

const renderVariantRow = (v) => `
    <tr>
        <td>${escapeHtml(v.version)}</td>
        <td>${escapeHtml(v.yearRange || '—')}</td>
        <td>${escapeHtml(v.fuelType || '—')}</td>
        <td>${escapeHtml(v.tag || '—')}</td>
        <td>${escapeHtml(v.frontTyresSpec || '—')}</td>
        <td class="action-cell">
            <button class="admin-btn-sm edit-variant-btn" data-id="${v.id}">Edit</button>
            <button class="admin-btn-sm danger delete-variant-btn" data-id="${v.id}">Delete</button>
        </td>
    </tr>`;

const renderVariantForm = (modelId, editing) => `
    <div class="variant-form-wrap" data-model-id="${modelId}" data-id="${editing?.id || ''}">
        <div class="admin-form-grid" style="margin-top:8px">
            <div class="form-group"><label>Version *</label><input type="text" class="form-group-input variant-version-input" value="${escapeHtml(editing?.version || '')}"></div>
            <div class="form-group"><label>Year Range</label><input type="text" class="form-group-input variant-year-range-input" value="${escapeHtml(editing?.yearRange || '')}"></div>
            <div class="form-group"><label>Fuel Type</label><input type="text" class="form-group-input variant-fuel-type-input" value="${escapeHtml(editing?.fuelType || '')}"></div>
            <div class="form-group"><label>Car-size Tag</label><input type="text" class="form-group-input variant-tag-input" placeholder="e.g. hatchback" value="${escapeHtml(editing?.tag || '')}"></div>
            <div class="form-group"><label>Front Tyre Spec</label><input type="text" class="form-group-input variant-front-spec-input" value="${escapeHtml(editing?.frontTyresSpec || '')}"></div>
            <div class="form-group"><label>Front Width</label><input type="text" class="form-group-input variant-front-width-input" value="${escapeHtml(editing?.frontTyresWidth || '')}"></div>
            <div class="form-group"><label>Front Profile</label><input type="text" class="form-group-input variant-front-profile-input" value="${escapeHtml(editing?.frontTyresProfile || '')}"></div>
            <div class="form-group"><label>Front Radius</label><input type="text" class="form-group-input variant-front-radius-input" value="${escapeHtml(editing?.frontTyresRadius || '')}"></div>
            <div class="form-group"><label>Rear Tyre Spec</label><input type="text" class="form-group-input variant-rear-spec-input" value="${escapeHtml(editing?.rearTyresSpec || '')}"></div>
            <div class="form-group"><label>Rear Width</label><input type="text" class="form-group-input variant-rear-width-input" value="${escapeHtml(editing?.rearTyresWidth || '')}"></div>
            <div class="form-group"><label>Rear Profile</label><input type="text" class="form-group-input variant-rear-profile-input" value="${escapeHtml(editing?.rearTyresProfile || '')}"></div>
            <div class="form-group"><label>Rear Radius</label><input type="text" class="form-group-input variant-rear-radius-input" value="${escapeHtml(editing?.rearTyresRadius || '')}"></div>
        </div>
        <div style="margin-top:10px;display:flex;gap:10px">
            <button class="admin-btn-sm save-variant-btn">${editing ? 'Update Variant' : 'Add Variant'}</button>
            <button class="admin-btn-sm cancel-variant-btn">Cancel</button>
        </div>
    </div>`;

const renderModelBlock = (model) => {
    const variants = carVariantsCache.filter(v => v.modelId === model.id);
    const isEditing = editingModelId === model.id;
    const isAddingVariant = addingVariantForModelId === model.id;
    const editingVariant = editingVariantId ? variants.find(v => v.id === editingVariantId) : null;
    return `
    <details class="admin-tree-node" data-model-node-id="${model.id}" ${openModelIds.has(model.id) ? 'open' : ''}>
        <summary>
            <strong>${escapeHtml(model.name)}</strong> <span class="admin-empty">(${variants.length} variant${variants.length === 1 ? '' : 's'})</span>
            <button class="admin-btn-sm edit-model-btn" data-id="${model.id}">Edit</button>
            <button class="admin-btn-sm add-variant-btn" data-model-id="${model.id}">Add Variant</button>
            <button class="admin-btn-sm danger delete-model-btn" data-id="${model.id}">Delete</button>
        </summary>
        <div style="padding:10px 0 10px 20px">
            ${isEditing ? `
                <div class="admin-form-grid">
                    <div class="form-group"><label>Model Name *</label><input type="text" id="edit-model-name" class="form-group-input" value="${escapeHtml(model.name)}"></div>
                    <div class="form-group"><label>Image URL</label><input type="text" id="edit-model-image" class="form-group-input" value="${escapeHtml(model.image || '')}"></div>
                </div>
                <div style="margin-top:8px;display:flex;gap:10px">
                    <button class="admin-btn-sm save-model-edit-btn" data-id="${model.id}" data-brand-id="${model.brandId}">Save</button>
                    <button class="admin-btn-sm cancel-model-edit-btn">Cancel</button>
                </div>` : ''}
            ${variants.length > 0 ? `
                <div class="admin-table-wrap">
                    <table class="admin-table">
                        <thead><tr><th>Version</th><th>Years</th><th>Fuel</th><th>Tag</th><th>Front Tyre</th><th>Actions</th></tr></thead>
                        <tbody>${variants.map(renderVariantRow).join('')}</tbody>
                    </table>
                </div>` : '<p class="admin-empty">No variants yet.</p>'}
            ${isAddingVariant ? renderVariantForm(model.id, null) : ''}
            ${editingVariant ? renderVariantForm(model.id, editingVariant) : ''}
        </div>
    </details>`;
};

const renderBrandBlock = (brand) => {
    const models = carModelsCache.filter(m => m.brandId === brand.id);
    const isEditing = editingBrandId === brand.id;
    const isAddingModel = addingModelForBrandId === brand.id;
    return `
    <details class="admin-tree-node" data-brand-node-id="${brand.id}" ${openBrandIds.has(brand.id) ? 'open' : ''}>
        <summary>
            ${brand.sortOrder != null ? `<span class="status-badge active" title="Display order in the car picker">#${brand.sortOrder}</span>` : ''}
            ${brand.logo ? `<img src="${escapeHtml(brand.logo)}" alt="" style="width:20px;height:20px;object-fit:contain;vertical-align:middle;margin-right:6px">` : ''}
            <strong>${escapeHtml(brand.name)}</strong> <span class="admin-empty">(${models.length} model${models.length === 1 ? '' : 's'})</span>
            <button class="admin-btn-sm edit-brand-btn" data-id="${brand.id}">Edit</button>
            <button class="admin-btn-sm add-model-btn" data-brand-id="${brand.id}">Add Model</button>
            <button class="admin-btn-sm danger delete-brand-btn" data-id="${brand.id}">Delete</button>
        </summary>
        <div style="padding:10px 0 10px 20px">
            ${isEditing ? `
                <div class="admin-form-grid">
                    <div class="form-group"><label>Brand Name *</label><input type="text" id="edit-brand-name" class="form-group-input" value="${escapeHtml(brand.name)}"></div>
                    <div class="form-group"><label>Logo URL</label><input type="text" id="edit-brand-logo" class="form-group-input" value="${escapeHtml(brand.logo || '')}"></div>
                    <div class="form-group"><label>Display Order (lowest first)</label><input type="number" id="edit-brand-sort-order" class="form-group-input" placeholder="Blank = A–Z after ordered brands" value="${brand.sortOrder ?? ''}"></div>
                </div>
                <div style="margin-top:8px;display:flex;gap:10px">
                    <button class="admin-btn-sm save-brand-edit-btn" data-id="${brand.id}">Save</button>
                    <button class="admin-btn-sm cancel-brand-edit-btn">Cancel</button>
                </div>` : ''}
            ${isAddingModel ? `
                <div class="admin-form-grid">
                    <div class="form-group"><label>Model Name *</label><input type="text" id="new-model-name" class="form-group-input"></div>
                    <div class="form-group"><label>Image URL</label><input type="text" id="new-model-image" class="form-group-input"></div>
                </div>
                <div style="margin-top:8px;display:flex;gap:10px">
                    <button class="admin-btn-sm save-new-model-btn" data-brand-id="${brand.id}">Add Model</button>
                    <button class="admin-btn-sm cancel-new-model-btn">Cancel</button>
                </div>` : ''}
            ${models.map(renderModelBlock).join('') || (isAddingModel ? '' : '<p class="admin-empty">No models yet.</p>')}
        </div>
    </details>`;
};

export const renderCarDatabaseSection = () => `
    <div id="car-bulk-upload-area">${renderCarBulkCsvCard()}</div>
    <div class="admin-card">
        <div class="admin-leads-header">
            <h3 style="margin:0">Car Database</h3>
            <div class="admin-svc-header-actions">
                <button type="button" class="admin-btn-sm primary" id="open-car-bulk-csv-btn">
                    <i class="fas fa-file-csv"></i> Bulk Upload CSV
                </button>
                <button type="button" class="admin-btn-sm" id="export-car-csv-btn">
                    <i class="fas fa-file-export"></i> Export CSV
                </button>
            </div>
        </div>
        <div id="car-db-storage-banner" style="margin-bottom:12px">${renderCarStorageBadge()}</div>
        <p style="color:var(--text-secondary);font-size:14px;margin-bottom:12px">Brand → Model → Variant. Click a row to expand it, or upload a CSV above to add new brands, add new models under existing brands, or update variants permanently in Neon PostgreSQL.</p>
        <div id="car-db-tree-area"><p class="admin-empty">Loading car database...</p></div>
        <div style="margin-top:14px">
            <div class="admin-form-grid">
                <div class="form-group"><label>New Brand Name</label><input type="text" id="new-brand-name" class="form-group-input"></div>
                <div class="form-group"><label>Logo URL</label><input type="text" id="new-brand-logo" class="form-group-input"></div>
                <div class="form-group"><label>Display Order (lowest first)</label><input type="number" id="new-brand-sort-order" class="form-group-input" placeholder="Blank = A–Z after ordered brands"></div>
            </div>
            <button class="admin-btn-sm" id="save-new-brand-btn" style="margin-top:8px">Add Brand</button>
            <div id="save-brand-msg" style="margin-top:10px;font-size:14px"></div>
        </div>
    </div>`;

const renderTree = () => {
    if (carBrandsCache.length === 0) return '<p class="admin-empty">No brands yet. Add one below or bulk upload via CSV.</p>';
    return carBrandsCache.map(renderBrandBlock).join('');
};

const refreshTree = () => {
    const a = document.getElementById('car-db-tree-area');
    if (a) a.innerHTML = renderTree();
    const banner = document.getElementById('car-db-storage-banner');
    if (banner) banner.innerHTML = renderCarStorageBadge();
};

const readSortOrder = (inputId) => {
    const raw = document.getElementById(inputId)?.value.trim();
    return raw ? Number(raw) : null;
};

export const loadCarDatabaseData = async () => {
    const [brandsMeta, models, variants] = await Promise.all([
        api.fetchCarBrandsAdmin({ withMeta: true }),
        api.fetchCarModelsAdmin(),
        api.fetchCarVariantsAdmin(),
    ]);
    carBrandsCache = brandsMeta.carBrands || [];
    if (brandsMeta.storage) carDbStorageMode = brandsMeta.storage;
    carModelsCache = models;
    carVariantsCache = variants;
    refreshTree();
    if (bulkCarState.matrix.length > 0) {
        recalculateCarCsvRows();
    }
    refreshCarBulkCsvArea();
};

export const bindCarDatabaseListeners = (container) => {
    container.addEventListener('toggle', (e) => {
        const brandId = e.target.dataset?.brandNodeId;
        const modelId = e.target.dataset?.modelNodeId;
        if (brandId !== undefined) { if (e.target.open) openBrandIds.add(Number(brandId)); else openBrandIds.delete(Number(brandId)); }
        if (modelId !== undefined) { if (e.target.open) openModelIds.add(Number(modelId)); else openModelIds.delete(Number(modelId)); }
    }, true);

    container.addEventListener('dragover', (e) => {
        const dz = e.target.closest('#car-bulk-csv-dropzone');
        if (!dz) return;
        e.preventDefault();
        dz.classList.add('drag-over');
    });

    container.addEventListener('dragleave', (e) => {
        const dz = e.target.closest('#car-bulk-csv-dropzone');
        if (!dz) return;
        if (!dz.contains(e.relatedTarget)) {
            dz.classList.remove('drag-over');
        }
    });

    container.addEventListener('drop', (e) => {
        const dz = e.target.closest('#car-bulk-csv-dropzone');
        if (!dz) return;
        e.preventDefault();
        dz.classList.remove('drag-over');
        const file = e.dataTransfer?.files?.[0];
        if (file) processSelectedCarCsvFile(file);
    });

    container.addEventListener('change', (e) => {
        if (e.target.id === 'car-bulk-csv-file-input') {
            const file = e.target.files?.[0];
            if (file) processSelectedCarCsvFile(file);
            e.target.value = '';
            return;
        }
        if (e.target.id === 'car-bulk-csv-skip-invalid') {
            bulkCarState.skipInvalid = e.target.checked;
            refreshCarBulkCsvArea();
            return;
        }
        if (e.target.id === 'car-bulk-csv-has-header-checkbox') {
            bulkCarState.hasHeaderRow = e.target.checked;
            const rowIdx = bulkCarState.hasHeaderRow ? bulkCarState.headerRowIndex : 0;
            const hdrRow = bulkCarState.hasHeaderRow
                ? (bulkCarState.matrix[rowIdx] || [])
                : (bulkCarState.matrix[0] || []).map((_, i) => `Column ${i + 1}`);
            const dataStart = bulkCarState.hasHeaderRow ? rowIdx + 1 : 0;
            const dataRows = bulkCarState.matrix.slice(dataStart);
            bulkCarState.columns = buildCarAutoColumnMapping(hdrRow).map((col) => ({
                ...col,
                sample: String(dataRows.find((r) => String(r[col.colIndex] ?? '').trim() !== '')?.[col.colIndex] ?? '').trim(),
            }));
            recalculateCarCsvRows();
            refreshCarBulkCsvArea();
            return;
        }
        if (e.target.id === 'car-bulk-csv-header-row-select') {
            const nextIdx = Math.max(0, parseInt(e.target.value, 10) || 0);
            bulkCarState.headerRowIndex = nextIdx;
            const hdrRow = bulkCarState.matrix[nextIdx] || [];
            const dataRows = bulkCarState.matrix.slice(nextIdx + 1);
            bulkCarState.columns = buildCarAutoColumnMapping(hdrRow).map((col) => ({
                ...col,
                sample: String(dataRows.find((r) => String(r[col.colIndex] ?? '').trim() !== '')?.[col.colIndex] ?? '').trim(),
            }));
            recalculateCarCsvRows();
            refreshCarBulkCsvArea();
            return;
        }
        const colSelect = e.target.closest('.car-bulk-csv-col-map-select');
        if (colSelect) {
            const colIdx = parseInt(colSelect.dataset.colIndex, 10);
            const chosenField = colSelect.value;
            bulkCarState.columns = bulkCarState.columns.map((c) => {
                if (c.colIndex === colIdx) {
                    return { ...c, field: chosenField, confidence: chosenField ? 'manual' : 'ignored' };
                }
                if (chosenField && c.field === chosenField) {
                    return { ...c, field: '', confidence: 'ignored' };
                }
                return c;
            });
            recalculateCarCsvRows();
            refreshCarBulkCsvArea();
        }
    });

    container.addEventListener('click', async (e) => {
        if (e.target.closest('summary') && e.target.closest('button')) {
            e.preventDefault();
        }

        // Bulk CSV controls
        if (e.target.closest('#open-car-bulk-csv-btn')) {
            bulkCarState.isOpen = !bulkCarState.isOpen;
            refreshCarBulkCsvArea();
            return;
        }
        if (e.target.closest('#close-car-bulk-csv-btn')) {
            if (!bulkCarState.uploading) {
                resetBulkCarState({ keepOpen: false });
                refreshCarBulkCsvArea();
            }
            return;
        }
        if (e.target.closest('#download-car-csv-sample-btn')) {
            triggerCsvDownload('abigengine-car-database-sample.csv', generateSampleCarDatabaseCsv());
            showNotification('Sample Car Database CSV downloaded.', 'success');
            return;
        }
        if (e.target.closest('#export-car-csv-btn')) {
            if (carBrandsCache.length === 0) {
                showNotification('No cars in database to export yet.', 'info');
                return;
            }
            triggerCsvDownload(
                `abigengine-car-database-export-${new Date().toISOString().slice(0, 10)}.csv`,
                serializeCarDatabaseToCsv(carBrandsCache, carModelsCache, carVariantsCache)
            );
            showNotification(`Exported ${carBrandsCache.length} brand(s) & ${carModelsCache.length} model(s) to CSV.`, 'success');
            return;
        }
        if (e.target.closest('#pick-car-bulk-csv-file-btn')) {
            document.getElementById('car-bulk-csv-file-input')?.click();
            return;
        }
        if (e.target.closest('#reset-car-bulk-csv-btn')) {
            if (!bulkCarState.uploading) {
                resetBulkCarState({ keepOpen: true });
                refreshCarBulkCsvArea();
            }
            return;
        }
        if (e.target.closest('#start-car-bulk-csv-upload-btn')) {
            await handleCarBulkCsvUpload();
            return;
        }

        // Brand: add
        if (e.target.closest('#save-new-brand-btn')) {
            const btn = e.target.closest('#save-new-brand-btn');
            const name = document.getElementById('new-brand-name')?.value.trim();
            const msgEl = document.getElementById('save-brand-msg');
            if (!name) { msgEl.textContent = 'Brand name is required.'; msgEl.style.color = '#ef4444'; return; }
            setButtonLoadingState(btn, true);
            const success = await api.saveCarBrand({ name, logo: document.getElementById('new-brand-logo')?.value || '', sortOrder: readSortOrder('new-brand-sort-order') });
            setButtonLoadingState(btn, false);
            if (success) {
                document.getElementById('new-brand-name').value = '';
                document.getElementById('new-brand-logo').value = '';
                document.getElementById('new-brand-sort-order').value = '';
                await loadCarDatabaseData();
                api.fetchCarDatabase().catch(() => {});
            }
            else { msgEl.textContent = 'Failed to add brand.'; msgEl.style.color = '#ef4444'; }
            return;
        }
        // Brand: edit toggle / save / cancel
        const editBrandBtn = e.target.closest('.edit-brand-btn');
        if (editBrandBtn) { editingBrandId = Number(editBrandBtn.dataset.id); openBrandIds.add(editingBrandId); refreshTree(); return; }
        const cancelBrandEditBtn = e.target.closest('.cancel-brand-edit-btn');
        if (cancelBrandEditBtn) { editingBrandId = null; refreshTree(); return; }
        const saveBrandEditBtn = e.target.closest('.save-brand-edit-btn');
        if (saveBrandEditBtn) {
            const id = Number(saveBrandEditBtn.dataset.id);
            const name = document.getElementById('edit-brand-name')?.value.trim();
            if (!name) return;
            const success = await api.saveCarBrand({ id, name, logo: document.getElementById('edit-brand-logo')?.value || '', sortOrder: readSortOrder('edit-brand-sort-order') });
            if (success) { editingBrandId = null; await loadCarDatabaseData(); api.fetchCarDatabase().catch(() => {}); }
            return;
        }
        const deleteBrandBtn = e.target.closest('.delete-brand-btn');
        if (deleteBrandBtn) {
            const id = Number(deleteBrandBtn.dataset.id);
            const brand = carBrandsCache.find(b => b.id === id);
            const modelCount = carModelsCache.filter(m => m.brandId === id).length;
            const variantCount = carVariantsCache.filter(v => carModelsCache.some(m => m.brandId === id && m.id === v.modelId)).length;
            if (brand && confirm(`Delete "${brand.name}" and its ${modelCount} model(s) / ${variantCount} variant(s)? This cannot be undone.`)) {
                const success = await api.deleteCarBrand(id);
                if (success) { await loadCarDatabaseData(); api.fetchCarDatabase().catch(() => {}); }
            }
            return;
        }

        // Model: add toggle / save / cancel
        const addModelBtn = e.target.closest('.add-model-btn');
        if (addModelBtn) { addingModelForBrandId = Number(addModelBtn.dataset.brandId); openBrandIds.add(addingModelForBrandId); refreshTree(); return; }
        const cancelNewModelBtn = e.target.closest('.cancel-new-model-btn');
        if (cancelNewModelBtn) { addingModelForBrandId = null; refreshTree(); return; }
        const saveNewModelBtn = e.target.closest('.save-new-model-btn');
        if (saveNewModelBtn) {
            const brandId = Number(saveNewModelBtn.dataset.brandId);
            const name = document.getElementById('new-model-name')?.value.trim();
            if (!name) return;
            const success = await api.saveCarModel({ brandId, name, image: document.getElementById('new-model-image')?.value || '' });
            if (success) { addingModelForBrandId = null; await loadCarDatabaseData(); api.fetchCarDatabase().catch(() => {}); }
            return;
        }
        const editModelBtn = e.target.closest('.edit-model-btn');
        if (editModelBtn) { editingModelId = Number(editModelBtn.dataset.id); openModelIds.add(editingModelId); refreshTree(); return; }
        const cancelModelEditBtn = e.target.closest('.cancel-model-edit-btn');
        if (cancelModelEditBtn) { editingModelId = null; refreshTree(); return; }
        const saveModelEditBtn = e.target.closest('.save-model-edit-btn');
        if (saveModelEditBtn) {
            const id = Number(saveModelEditBtn.dataset.id);
            const brandId = Number(saveModelEditBtn.dataset.brandId);
            const name = document.getElementById('edit-model-name')?.value.trim();
            if (!name) return;
            const success = await api.saveCarModel({ id, brandId, name, image: document.getElementById('edit-model-image')?.value || '' });
            if (success) { editingModelId = null; await loadCarDatabaseData(); api.fetchCarDatabase().catch(() => {}); }
            return;
        }
        const deleteModelBtn = e.target.closest('.delete-model-btn');
        if (deleteModelBtn) {
            const id = Number(deleteModelBtn.dataset.id);
            const model = carModelsCache.find(m => m.id === id);
            const variantCount = carVariantsCache.filter(v => v.modelId === id).length;
            if (model && confirm(`Delete "${model.name}" and its ${variantCount} variant(s)? This cannot be undone.`)) {
                const success = await api.deleteCarModel(id);
                if (success) { await loadCarDatabaseData(); api.fetchCarDatabase().catch(() => {}); }
            }
            return;
        }

        // Variant: add toggle / save / cancel
        const addVariantBtn = e.target.closest('.add-variant-btn');
        if (addVariantBtn) { addingVariantForModelId = Number(addVariantBtn.dataset.modelId); editingVariantId = null; openModelIds.add(addingVariantForModelId); refreshTree(); return; }
        const cancelVariantBtn = e.target.closest('.cancel-variant-btn');
        if (cancelVariantBtn) { addingVariantForModelId = null; editingVariantId = null; refreshTree(); return; }
        const editVariantBtn = e.target.closest('.edit-variant-btn');
        if (editVariantBtn) { editingVariantId = Number(editVariantBtn.dataset.id); addingVariantForModelId = null; refreshTree(); return; }
        const saveVariantBtn = e.target.closest('.save-variant-btn');
        if (saveVariantBtn) {
            const scope = saveVariantBtn.closest('.variant-form-wrap');
            const modelId = Number(scope.dataset.modelId);
            const id = scope.dataset.id ? Number(scope.dataset.id) : null;
            const version = scope.querySelector('.variant-version-input')?.value.trim();
            if (!version) return;
            const variantData = {
                id, modelId, version,
                yearRange: scope.querySelector('.variant-year-range-input')?.value || '',
                fuelType: scope.querySelector('.variant-fuel-type-input')?.value || '',
                tag: scope.querySelector('.variant-tag-input')?.value || '',
                front_tyres: {
                    full_spec: scope.querySelector('.variant-front-spec-input')?.value || '',
                    width: scope.querySelector('.variant-front-width-input')?.value || '',
                    profile: scope.querySelector('.variant-front-profile-input')?.value || '',
                    radius: scope.querySelector('.variant-front-radius-input')?.value || '',
                },
                rear_tyres: {
                    full_spec: scope.querySelector('.variant-rear-spec-input')?.value || '',
                    width: scope.querySelector('.variant-rear-width-input')?.value || '',
                    profile: scope.querySelector('.variant-rear-profile-input')?.value || '',
                    radius: scope.querySelector('.variant-rear-radius-input')?.value || '',
                },
            };
            const success = await api.saveCarVariant(variantData);
            if (success) { addingVariantForModelId = null; editingVariantId = null; await loadCarDatabaseData(); api.fetchCarDatabase().catch(() => {}); }
            return;
        }
        const deleteVariantBtn = e.target.closest('.delete-variant-btn');
        if (deleteVariantBtn) {
            const id = Number(deleteVariantBtn.dataset.id);
            if (confirm('Delete this variant? This cannot be undone.')) {
                const success = await api.deleteCarVariant(id);
                if (success) { await loadCarDatabaseData(); api.fetchCarDatabase().catch(() => {}); }
            }
        }
    });
};
