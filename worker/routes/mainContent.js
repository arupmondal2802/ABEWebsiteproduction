import { eq, asc, sql as rawSql } from 'drizzle-orm';
import { db, schema } from '../db.js';
import { requireAdminSession } from '../auth.js';
import { HOMEPAGE_BANNERS } from '../../lib/productsCatalog.js';
import { MAX_BULK_SERVICES_ROWS, normalizeBulkServicePayloadItem } from '../../lib/csvServices.js';
import { MAX_BULK_CAR_ROWS, normalizeBulkCarPayloadItem } from '../../lib/csvCarDatabase.js';
import { PPF_STUDIO_CONFIG_KEY, normalizePpfStudioConfig } from '../../lib/ppfStudioConfig.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (data = {}) => json({ status: 'success', ...data });
const notFound = () => json({ status: 'error', message: 'Not found.' }, 404);

const withAdmin = (handler) => async (request, env, ...args) => {
  const { error } = await requireAdminSession(request, env);
  if (error) return error;
  return handler(request, env, ...args);
};

// Schema property names already match the wire shape the frontend expects (estimatedTime,
// imageUrls, sizePricing, ...) — services can be returned almost verbatim, no heavy row-mapper
// needed like the User Data domain's hubRowToHub/orderRowToOrder.
const serviceRowToService = ({ createdAt, updatedAt, ...row }) => row;

// ---- Homepage content ----

const getHomepage = async (env) => {
  const database = db(env);
  const [reelRows, testimonialRows, bannerRows] = await Promise.all([
    database.select().from(schema.reels).orderBy(asc(schema.reels.sortOrder)),
    database.select().from(schema.testimonials).orderBy(asc(schema.testimonials.sortOrder)),
    database.select().from(schema.banners).orderBy(asc(schema.banners.sortOrder)),
  ]);
  const banners = bannerRows.length > 0
    ? bannerRows.map(({ sortOrder, ...b }) => b)
    : HOMEPAGE_BANNERS;
  return ok({
    reels: reelRows.map(({ sortOrder, ...r }) => r),
    testimonials: testimonialRows.map(({ sortOrder, ...t }) => t),
    banners,
  });
};

const saveReel = async (request, env, id) => {
  const body = await request.json();
  const values = { title: body.title || '', videoUrl: body.videoUrl || '', sortOrder: body.sortOrder || 0 };
  if (id) {
    const rows = await db(env).update(schema.reels).set(values).where(eq(schema.reels.id, Number(id))).returning({ id: schema.reels.id });
    if (rows.length === 0) return json({ status: 'error', message: `Reel ${id} not found.` }, 404);
    return ok({ message: 'Reel updated successfully.', id: rows[0].id });
  }
  const rows = await db(env).insert(schema.reels).values(values).returning({ id: schema.reels.id });
  return ok({ message: 'Reel created successfully.', id: rows[0].id });
};

const deleteReel = async (request, env, id) => {
  const rows = await db(env).delete(schema.reels).where(eq(schema.reels.id, Number(id))).returning({ id: schema.reels.id });
  if (rows.length === 0) return json({ status: 'error', message: `Reel ${id} not found.` }, 404);
  return ok({ message: 'Reel deleted successfully.' });
};

const saveTestimonial = async (request, env, id) => {
  const body = await request.json();
  const values = { text: body.text || '', customerName: body.customerName || '', mediaUrl: body.mediaUrl || '', sortOrder: body.sortOrder || 0 };
  if (id) {
    const rows = await db(env).update(schema.testimonials).set(values).where(eq(schema.testimonials.id, Number(id))).returning({ id: schema.testimonials.id });
    if (rows.length === 0) return json({ status: 'error', message: `Testimonial ${id} not found.` }, 404);
    return ok({ message: 'Testimonial updated successfully.', id: rows[0].id });
  }
  const rows = await db(env).insert(schema.testimonials).values(values).returning({ id: schema.testimonials.id });
  return ok({ message: 'Testimonial created successfully.', id: rows[0].id });
};

const deleteTestimonial = async (request, env, id) => {
  const rows = await db(env).delete(schema.testimonials).where(eq(schema.testimonials.id, Number(id))).returning({ id: schema.testimonials.id });
  if (rows.length === 0) return json({ status: 'error', message: `Testimonial ${id} not found.` }, 404);
  return ok({ message: 'Testimonial deleted successfully.' });
};

const saveBanner = async (request, env, id) => {
  const body = await request.json();
  const values = {
    title: body.title || '', imageUrl: body.imageUrl || '', linkUrl: body.linkUrl || '',
    placement: body.placement || 'home-body', status: body.status || 'active',
    scaling: body.scaling || 'cover', sortOrder: body.sortOrder || 0,
  };
  if (id) {
    const rows = await db(env).update(schema.banners).set(values).where(eq(schema.banners.id, Number(id))).returning({ id: schema.banners.id });
    if (rows.length === 0) return json({ status: 'error', message: `Banner ${id} not found.` }, 404);
    return ok({ message: 'Banner updated successfully.', id: rows[0].id });
  }
  const rows = await db(env).insert(schema.banners).values(values).returning({ id: schema.banners.id });
  return ok({ message: 'Banner created successfully.', id: rows[0].id });
};

const deleteBanner = async (request, env, id) => {
  const rows = await db(env).delete(schema.banners).where(eq(schema.banners.id, Number(id))).returning({ id: schema.banners.id });
  if (rows.length === 0) return json({ status: 'error', message: `Banner ${id} not found.` }, 404);
  return ok({ message: 'Banner deleted successfully.' });
};

// ---- Product categories (Our Products storefront) ----

// Public (like homepage banners): the storefront needs them without a login, and filters out
// status !== 'active' itself. sortOrder is kept in the payload so the admin table can show/edit it.
const getProductCategories = async (env) => {
  const rows = await db(env).select().from(schema.productCategories)
    .orderBy(asc(schema.productCategories.sortOrder), asc(schema.productCategories.name));
  return ok({ productCategories: rows });
};

const saveProductCategory = async (request, env, id) => {
  const body = await request.json();
  const name = (body.name || '').trim();
  if (!name) return json({ status: 'error', message: 'Category name is required.' }, 400);
  const values = {
    name,
    imageUrl: body.imageUrl || '',
    status: body.status === 'inactive' ? 'inactive' : 'active',
    sortOrder: Number(body.sortOrder) || 0,
  };
  try {
    if (id) {
      const rows = await db(env).update(schema.productCategories).set(values).where(eq(schema.productCategories.id, Number(id))).returning({ id: schema.productCategories.id });
      if (rows.length === 0) return json({ status: 'error', message: `Product category ${id} not found.` }, 404);
      return ok({ message: 'Product category updated successfully.', id: rows[0].id });
    }
    const rows = await db(env).insert(schema.productCategories).values(values).returning({ id: schema.productCategories.id });
    return ok({ message: 'Product category created successfully.', id: rows[0].id });
  } catch (err) {
    if (err.code === '23505') return json({ status: 'error', message: `A category named "${name}" already exists.` }, 409);
    throw err;
  }
};

const deleteProductCategory = async (request, env, id) => {
  // services.product_category_id is ON DELETE SET NULL, so its products just become uncategorized.
  const rows = await db(env).delete(schema.productCategories).where(eq(schema.productCategories.id, Number(id))).returning({ id: schema.productCategories.id });
  if (rows.length === 0) return json({ status: 'error', message: `Product category ${id} not found.` }, 404);
  return ok({ message: 'Product category deleted successfully.' });
};

// ---- Services ----

const getAllServices = async (env) => {
  const rows = await db(env).select().from(schema.services).orderBy(asc(schema.services.segment), asc(schema.services.title));
  return ok({ services: rows.map(serviceRowToService) });
};

const getServicesByCategory = async (env, category) => {
  const rows = await db(env).select().from(schema.services)
    .where(rawSql`lower(${schema.services.segment}) = lower(${category})`)
    .orderBy(asc(schema.services.title));
  return ok({ services: rows.map(serviceRowToService) });
};

const toServiceDbValues = (service, existingDate = new Date()) => ({
  id: service.id,
  segment: service.segment || '',
  productCategoryId: service.productCategoryId === undefined ? undefined : (Number(service.productCategoryId) || null),
  title: service.title || '',
  description: service.description || '',
  tagline: service.tagline || '',
  estimatedTime: service.estimatedTime || '',
  promoText: service.promoText || '',
  price: service.price !== undefined && service.price !== null ? String(service.price) : null,
  mrp: service.mrp ?? null,
  sizePricing: service.sizePricing ?? null,
  imageUrls: Array.isArray(service.imageUrls) ? service.imageUrls : [],
  galleryUrls: Array.isArray(service.galleryUrls) ? service.galleryUrls : [],
  features: Array.isArray(service.features) ? service.features : [],
  includedFeatures: Array.isArray(service.includedFeatures) ? service.includedFeatures : [],
  specifications: service.specifications || {},
  addons: Array.isArray(service.addons) ? service.addons : [],
  isAddon: service.isAddon === undefined ? undefined : !!service.isAddon,
  comparisonTable: service.comparisonTable ?? null,
  faqs: service.faqs ?? null,
  tyreBrand: service.tyre_brand || null,
  tyreModel: service.tyre_model || null,
  tyreWidth: service.tyre_width || null,
  tyreProfile: service.tyre_profile || null,
  tyreRadius: service.tyre_radius || null,
  tyreLoadIndex: service.tyre_loadIndex || null,
  tyreSpeedRating: service.tyre_speedRating || null,
  updatedAt: existingDate,
});

const saveService = async (request, env, id) => {
  if (!id || id === 'bulk') {
    return json({ status: 'error', message: 'Invalid service ID.' }, 400);
  }
  if (!env?.DATABASE_URL) {
    return json({ status: 'error', message: 'DATABASE_URL is not configured on the server.' }, 503);
  }
  const body = await request.json();
  const values = toServiceDbValues({ ...body, id });
  await db(env).insert(schema.services).values(values).onConflictDoUpdate({ target: schema.services.id, set: values });
  return ok({ message: 'Service saved successfully.', storage: 'neon' });
};

const bulkSaveServices = async (request, env) => {
  if (!env?.DATABASE_URL) {
    return json({ status: 'error', message: 'DATABASE_URL is not configured on the server.' }, 503);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ status: 'error', message: 'Invalid JSON request body.' }, 400);
  }

  const incoming = body?.services;
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return json({ status: 'error', message: 'services array must contain at least one item.' }, 400);
  }
  if (incoming.length > MAX_BULK_SERVICES_ROWS) {
    return json({ status: 'error', message: `Bulk upload is limited to ${MAX_BULK_SERVICES_ROWS} services per request.` }, 400);
  }

  const validationErrors = [];
  const dedupedById = new Map();
  const now = new Date();

  incoming.forEach((item, index) => {
    const res = normalizeBulkServicePayloadItem(item, index);
    if (!res.ok) {
      validationErrors.push(res.error);
      return;
    }
    const rowValues = toServiceDbValues(res.service, now);
    rowValues.productCategoryId = res.service.productCategoryId ?? null;
    rowValues.isAddon = !!res.service.isAddon;
    dedupedById.set(rowValues.id, rowValues);
  });

  if (validationErrors.length > 0) {
    return json({
      status: 'error',
      message: validationErrors[0],
      errors: validationErrors.slice(0, 20),
    }, 400);
  }

  const rows = Array.from(dedupedById.values());
  const database = db(env);
  const CHUNK_SIZE = 50;

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    await database
      .insert(schema.services)
      .values(chunk)
      .onConflictDoUpdate({
        target: schema.services.id,
        set: {
          segment: rawSql`excluded.segment`,
          productCategoryId: rawSql`excluded.product_category_id`,
          title: rawSql`excluded.title`,
          description: rawSql`excluded.description`,
          tagline: rawSql`excluded.tagline`,
          estimatedTime: rawSql`excluded.estimated_time`,
          promoText: rawSql`excluded.promo_text`,
          price: rawSql`excluded.price`,
          mrp: rawSql`excluded.mrp`,
          sizePricing: rawSql`excluded.size_pricing`,
          imageUrls: rawSql`excluded.image_urls`,
          galleryUrls: rawSql`excluded.gallery_urls`,
          features: rawSql`excluded.features`,
          includedFeatures: rawSql`excluded.included_features`,
          specifications: rawSql`excluded.specifications`,
          addons: rawSql`excluded.addons`,
          isAddon: rawSql`excluded.is_addon`,
          comparisonTable: rawSql`excluded.comparison_table`,
          faqs: rawSql`excluded.faqs`,
          tyreBrand: rawSql`excluded.tyre_brand`,
          tyreModel: rawSql`excluded.tyre_model`,
          tyreWidth: rawSql`excluded.tyre_width`,
          tyreProfile: rawSql`excluded.tyre_profile`,
          tyreRadius: rawSql`excluded.tyre_radius`,
          tyreLoadIndex: rawSql`excluded.tyre_load_index`,
          tyreSpeedRating: rawSql`excluded.tyre_speed_rating`,
          updatedAt: rawSql`excluded.updated_at`,
        },
      });
  }

  return ok({
    message: `Saved ${rows.length} service(s) successfully.`,
    savedCount: rows.length,
    ids: rows.map((r) => r.id),
    storage: 'neon',
  });
};

const deleteService = async (request, env, id) => {
  if (!env?.DATABASE_URL) {
    return json({ status: 'error', message: 'DATABASE_URL is not configured on the server.' }, 503);
  }
  const rows = await db(env).delete(schema.services).where(eq(schema.services.id, id)).returning({ id: schema.services.id });
  if (rows.length === 0) return json({ status: 'error', message: `Service ${id} not found.` }, 404);
  return ok({ message: 'Service deleted successfully.' });
};

// ---- Car database ----

// Admin-pinned brands first (lowest sortOrder wins), then every unpinned brand alphabetically.
// Shared by the public picker and the admin tree so the admin sees exactly what customers see.
const carBrandOrder = [rawSql`${schema.carBrands.sortOrder} asc nulls last`, asc(schema.carBrands.name)];

const getCarData = async (env) => {
  const database = db(env);
  const [brandRows, modelRows, variantRows] = await Promise.all([
    database.select().from(schema.carBrands).orderBy(...carBrandOrder),
    database.select().from(schema.carModels),
    database.select().from(schema.carVariants),
  ]);

  const modelsByBrand = new Map();
  modelRows.forEach((m) => {
    if (!modelsByBrand.has(m.brandId)) modelsByBrand.set(m.brandId, []);
    modelsByBrand.get(m.brandId).push(m);
  });
  const variantsByModel = new Map();
  variantRows.forEach((v) => {
    if (!variantsByModel.has(v.modelId)) variantsByModel.set(v.modelId, []);
    variantsByModel.get(v.modelId).push(v);
  });

  const carData = brandRows.map((b) => ({
    name: b.name,
    logo: b.logo,
    models: Object.fromEntries((modelsByBrand.get(b.id) || []).map((m) => [m.name, {
      image: m.image,
      variants: Object.fromEntries((variantsByModel.get(m.id) || []).map((v) => [v.version, {
        version: v.version,
        year_range: v.yearRange,
        fuel_type: v.fuelType,
        tag: v.tag,
        front_tyres: { full_spec: v.frontTyresSpec, width: v.frontTyresWidth, profile: v.frontTyresProfile, radius: v.frontTyresRadius },
        rear_tyres: { full_spec: v.rearTyresSpec, width: v.rearTyresWidth, profile: v.rearTyresProfile, radius: v.rearTyresRadius },
      }])),
    }])),
  }));
  return ok({ carData, storage: 'neon' });
};

const getCarBrands = async (request, env) => {
  const rows = await db(env).select().from(schema.carBrands).orderBy(...carBrandOrder);
  return ok({ carBrands: rows, storage: 'neon' });
};

const saveCarBrand = async (request, env, id) => {
  const body = await request.json();
  // Blank/null clears the pin. Left undefined (drizzle skips it) when the field isn't sent at all,
  // so an older cached admin page can't silently unpin a brand just by renaming it.
  const sortOrder = body.sortOrder === undefined ? undefined
    : (body.sortOrder === null || body.sortOrder === '' || !Number.isFinite(Number(body.sortOrder)) ? null : Math.trunc(Number(body.sortOrder)));
  const values = { name: body.name || '', logo: body.logo || '', sortOrder };
  if (id) {
    const rows = await db(env).update(schema.carBrands).set(values).where(eq(schema.carBrands.id, Number(id))).returning({ id: schema.carBrands.id });
    if (rows.length === 0) return json({ status: 'error', message: `Car brand ${id} not found.` }, 404);
    return ok({ message: 'Car brand updated successfully.', id: rows[0].id, storage: 'neon' });
  }
  const rows = await db(env).insert(schema.carBrands).values(values).returning({ id: schema.carBrands.id });
  return ok({ message: 'Car brand created successfully.', id: rows[0].id, storage: 'neon' });
};

const deleteCarBrand = async (request, env, id) => {
  const rows = await db(env).delete(schema.carBrands).where(eq(schema.carBrands.id, Number(id))).returning({ id: schema.carBrands.id });
  if (rows.length === 0) return json({ status: 'error', message: `Car brand ${id} not found.` }, 404);
  return ok({ message: 'Car brand deleted successfully.', storage: 'neon' });
};

const getCarModels = async (request, env) => {
  const rows = await db(env).select().from(schema.carModels).orderBy(asc(schema.carModels.name));
  return ok({ carModels: rows, storage: 'neon' });
};

const saveCarModel = async (request, env, id) => {
  const body = await request.json();
  const values = { brandId: Number(body.brandId), name: body.name || '', image: body.image || '' };
  if (id) {
    const rows = await db(env).update(schema.carModels).set(values).where(eq(schema.carModels.id, Number(id))).returning({ id: schema.carModels.id });
    if (rows.length === 0) return json({ status: 'error', message: `Car model ${id} not found.` }, 404);
    return ok({ message: 'Car model updated successfully.', id: rows[0].id, storage: 'neon' });
  }
  const rows = await db(env).insert(schema.carModels).values(values).returning({ id: schema.carModels.id });
  return ok({ message: 'Car model created successfully.', id: rows[0].id, storage: 'neon' });
};

const deleteCarModel = async (request, env, id) => {
  const rows = await db(env).delete(schema.carModels).where(eq(schema.carModels.id, Number(id))).returning({ id: schema.carModels.id });
  if (rows.length === 0) return json({ status: 'error', message: `Car model ${id} not found.` }, 404);
  return ok({ message: 'Car model deleted successfully.', storage: 'neon' });
};

const getCarVariants = async (request, env) => {
  const rows = await db(env).select().from(schema.carVariants).orderBy(asc(schema.carVariants.version));
  return ok({ carVariants: rows, storage: 'neon' });
};

const saveCarVariant = async (request, env, id) => {
  const body = await request.json();
  const values = {
    modelId: Number(body.modelId),
    version: body.version || '',
    yearRange: body.yearRange || '',
    fuelType: body.fuelType || '',
    tag: body.tag || '',
    frontTyresSpec: body.front_tyres?.full_spec ?? body.frontTyresSpec ?? '',
    frontTyresWidth: body.front_tyres?.width ?? body.frontTyresWidth ?? '',
    frontTyresProfile: body.front_tyres?.profile ?? body.frontTyresProfile ?? '',
    frontTyresRadius: body.front_tyres?.radius ?? body.frontTyresRadius ?? '',
    rearTyresSpec: body.rear_tyres?.full_spec ?? body.rearTyresSpec ?? '',
    rearTyresWidth: body.rear_tyres?.width ?? body.rearTyresWidth ?? '',
    rearTyresProfile: body.rear_tyres?.profile ?? body.rearTyresProfile ?? '',
    rearTyresRadius: body.rear_tyres?.radius ?? body.rearTyresRadius ?? '',
  };
  if (id) {
    const rows = await db(env).update(schema.carVariants).set(values).where(eq(schema.carVariants.id, Number(id))).returning({ id: schema.carVariants.id });
    if (rows.length === 0) return json({ status: 'error', message: `Car variant ${id} not found.` }, 404);
    return ok({ message: 'Car variant updated successfully.', id: rows[0].id, storage: 'neon' });
  }
  const rows = await db(env).insert(schema.carVariants).values(values).returning({ id: schema.carVariants.id });
  return ok({ message: 'Car variant created successfully.', id: rows[0].id, storage: 'neon' });
};

const deleteCarVariant = async (request, env, id) => {
  const rows = await db(env).delete(schema.carVariants).where(eq(schema.carVariants.id, Number(id))).returning({ id: schema.carVariants.id });
  if (rows.length === 0) return json({ status: 'error', message: `Car variant ${id} not found.` }, 404);
  return ok({ message: 'Car variant deleted successfully.', storage: 'neon' });
};

const bulkSaveCarDatabase = async (request, env) => {
  if (!env?.DATABASE_URL) {
    return json({ status: 'error', code: 'NEON_DATABASE_NOT_CONFIGURED', message: 'DATABASE_URL is not configured on the server.' }, 503);
  }
  const body = await request.json();
  const incoming = body?.rows;
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return json({ status: 'error', message: 'rows array must contain at least one car entry.' }, 400);
  }
  if (incoming.length > MAX_BULK_CAR_ROWS) {
    return json({ status: 'error', message: `Bulk upload is limited to ${MAX_BULK_CAR_ROWS} rows per request.` }, 400);
  }

  const validationErrors = [];
  const entries = [];
  incoming.forEach((item, idx) => {
    const resItem = normalizeBulkCarPayloadItem(item, idx);
    if (!resItem.ok) validationErrors.push(resItem.error);
    else entries.push(resItem.entry);
  });
  if (validationErrors.length > 0) {
    return json({ status: 'error', message: validationErrors[0], errors: validationErrors.slice(0, 20) }, 400);
  }

  const database = db(env);
  const [existingBrands, existingModels, existingVariants] = await Promise.all([
    database.select().from(schema.carBrands),
    database.select().from(schema.carModels),
    database.select().from(schema.carVariants),
  ]);

  const brandByLowerName = new Map(
    existingBrands.map((b) => [String(b.name || '').trim().toLowerCase(), { ...b }])
  );
  const modelByKey = new Map(
    existingModels.map((m) => [`${m.brandId}::${String(m.name || '').trim().toLowerCase()}`, { ...m }])
  );
  const variantByKey = new Map(
    existingVariants.map((v) => [`${v.modelId}::${String(v.version || '').trim().toLowerCase()}`, { ...v }])
  );

  // 1. Coalesce brands & batch insert
  const desiredBrands = new Map();
  for (const entry of entries) {
    const bName = String(entry.brand || '').trim();
    if (!bName) continue;
    const bKey = bName.toLowerCase();
    const prev = desiredBrands.get(bKey) || { name: bName, logo: '', sortOrder: null };
    desiredBrands.set(bKey, {
      name: prev.name || bName,
      logo: entry.brandLogo ? String(entry.brandLogo) : prev.logo,
      sortOrder: (entry.sortOrder !== null && entry.sortOrder !== undefined) ? Number(entry.sortOrder) : prev.sortOrder,
    });
  }

  const newBrandsToInsert = [];
  const brandsToUpdate = [];
  for (const [bKey, bSpec] of desiredBrands.entries()) {
    const existing = brandByLowerName.get(bKey);
    if (!existing) {
      newBrandsToInsert.push(bSpec);
    } else {
      const nextLogo = bSpec.logo || existing.logo;
      const nextSort = (bSpec.sortOrder !== null && bSpec.sortOrder !== undefined) ? bSpec.sortOrder : existing.sortOrder;
      if (nextLogo !== existing.logo || nextSort !== existing.sortOrder) {
        existing.logo = nextLogo || '';
        existing.sortOrder = nextSort;
        brandsToUpdate.push({ id: existing.id, logo: existing.logo, sortOrder: existing.sortOrder });
      }
    }
  }

  let brandsCreated = 0;
  if (newBrandsToInsert.length > 0) {
    const inserted = await database
      .insert(schema.carBrands)
      .values(newBrandsToInsert.map((b) => ({ name: b.name, logo: b.logo || '', sortOrder: b.sortOrder ?? null })))
      .onConflictDoUpdate({
        target: schema.carBrands.name,
        set: {
          logo: rawSql`CASE WHEN excluded.logo <> '' THEN excluded.logo ELSE ${schema.carBrands.logo} END`,
          sortOrder: rawSql`COALESCE(excluded.sort_order, ${schema.carBrands.sortOrder})`,
        },
      })
      .returning();
    for (const row of inserted) {
      brandByLowerName.set(String(row.name || '').trim().toLowerCase(), { ...row });
    }
    brandsCreated = inserted.length;
  }

  for (const upd of brandsToUpdate) {
    await database
      .update(schema.carBrands)
      .set({ logo: upd.logo, sortOrder: upd.sortOrder })
      .where(eq(schema.carBrands.id, upd.id));
  }

  // 2. Coalesce models & batch insert
  const desiredModels = new Map();
  for (const entry of entries) {
    const bKey = String(entry.brand || '').trim().toLowerCase();
    const mName = String(entry.model || '').trim();
    if (!bKey || !mName) continue;
    const brandObj = brandByLowerName.get(bKey);
    if (!brandObj) continue;
    const mKey = `${brandObj.id}::${mName.toLowerCase()}`;
    const prev = desiredModels.get(mKey) || { brandId: brandObj.id, name: mName, image: '' };
    desiredModels.set(mKey, {
      brandId: brandObj.id,
      name: prev.name || mName,
      image: entry.modelImage ? String(entry.modelImage) : prev.image,
    });
  }

  const newModelsToInsert = [];
  const modelsToUpdate = [];
  for (const [mKey, mSpec] of desiredModels.entries()) {
    const existing = modelByKey.get(mKey);
    if (!existing) {
      newModelsToInsert.push(mSpec);
    } else {
      const nextImage = mSpec.image || existing.image;
      if (nextImage !== existing.image) {
        existing.image = nextImage || '';
        modelsToUpdate.push({ id: existing.id, image: existing.image });
      }
    }
  }

  let modelsCreated = 0;
  if (newModelsToInsert.length > 0) {
    const inserted = await database
      .insert(schema.carModels)
      .values(newModelsToInsert.map((m) => ({ brandId: m.brandId, name: m.name, image: m.image || '' })))
      .onConflictDoUpdate({
        target: [schema.carModels.brandId, schema.carModels.name],
        set: {
          image: rawSql`CASE WHEN excluded.image <> '' THEN excluded.image ELSE ${schema.carModels.image} END`,
        },
      })
      .returning();
    for (const row of inserted) {
      modelByKey.set(`${row.brandId}::${String(row.name || '').trim().toLowerCase()}`, { ...row });
    }
    modelsCreated = inserted.length;
  }

  for (const upd of modelsToUpdate) {
    await database
      .update(schema.carModels)
      .set({ image: upd.image })
      .where(eq(schema.carModels.id, upd.id));
  }

  // 3. Coalesce variants & batch insert/update
  const desiredVariants = new Map();
  for (const entry of entries) {
    const bKey = String(entry.brand || '').trim().toLowerCase();
    const mName = String(entry.model || '').trim();
    const vName = String(entry.version || '').trim();
    if (!bKey || !mName || !vName) continue;
    const brandObj = brandByLowerName.get(bKey);
    const modelObj = brandObj ? modelByKey.get(`${brandObj.id}::${mName.toLowerCase()}`) : null;
    if (!modelObj) continue;
    const vKey = `${modelObj.id}::${vName.toLowerCase()}`;
    const prev = desiredVariants.get(vKey);
    desiredVariants.set(vKey, {
      modelId: modelObj.id,
      version: prev?.version || vName,
      yearRange: entry.yearRange || prev?.yearRange || '',
      fuelType: entry.fuelType || prev?.fuelType || '',
      tag: entry.tag || prev?.tag || '',
      frontTyresSpec: entry.frontTyresSpec || prev?.frontTyresSpec || '',
      frontTyresWidth: entry.frontTyresWidth || prev?.frontTyresWidth || '',
      frontTyresProfile: entry.frontTyresProfile || prev?.frontTyresProfile || '',
      frontTyresRadius: entry.frontTyresRadius || prev?.frontTyresRadius || '',
      rearTyresSpec: entry.rearTyresSpec || prev?.rearTyresSpec || '',
      rearTyresWidth: entry.rearTyresWidth || prev?.rearTyresWidth || '',
      rearTyresProfile: entry.rearTyresProfile || prev?.rearTyresProfile || '',
      rearTyresRadius: entry.rearTyresRadius || prev?.rearTyresRadius || '',
    });
  }

  const newVariantsToInsert = [];
  const variantsToUpdate = [];
  for (const [vKey, vSpec] of desiredVariants.entries()) {
    const existingVariant = variantByKey.get(vKey);
    if (!existingVariant) {
      newVariantsToInsert.push(vSpec);
    } else {
      const mergedValues = {
        ...existingVariant,
        yearRange: vSpec.yearRange || existingVariant.yearRange || '',
        fuelType: vSpec.fuelType || existingVariant.fuelType || '',
        tag: vSpec.tag || existingVariant.tag || '',
        frontTyresSpec: vSpec.frontTyresSpec || existingVariant.frontTyresSpec || '',
        frontTyresWidth: vSpec.frontTyresWidth || existingVariant.frontTyresWidth || '',
        frontTyresProfile: vSpec.frontTyresProfile || existingVariant.frontTyresProfile || '',
        frontTyresRadius: vSpec.frontTyresRadius || existingVariant.frontTyresRadius || '',
        rearTyresSpec: vSpec.rearTyresSpec || existingVariant.rearTyresSpec || '',
        rearTyresWidth: vSpec.rearTyresWidth || existingVariant.rearTyresWidth || '',
        rearTyresProfile: vSpec.rearTyresProfile || existingVariant.rearTyresProfile || '',
        rearTyresRadius: vSpec.rearTyresRadius || existingVariant.rearTyresRadius || '',
      };
      variantByKey.set(vKey, mergedValues);
      variantsToUpdate.push(mergedValues);
    }
  }

  let variantsCreated = 0;
  if (newVariantsToInsert.length > 0) {
    const inserted = await database
      .insert(schema.carVariants)
      .values(newVariantsToInsert)
      .onConflictDoUpdate({
        target: [schema.carVariants.modelId, schema.carVariants.version],
        set: {
          yearRange: rawSql`CASE WHEN excluded.year_range <> '' THEN excluded.year_range ELSE ${schema.carVariants.yearRange} END`,
          fuelType: rawSql`CASE WHEN excluded.fuel_type <> '' THEN excluded.fuel_type ELSE ${schema.carVariants.fuelType} END`,
          tag: rawSql`CASE WHEN excluded.tag <> '' THEN excluded.tag ELSE ${schema.carVariants.tag} END`,
          frontTyresSpec: rawSql`CASE WHEN excluded.front_tyres_spec <> '' THEN excluded.front_tyres_spec ELSE ${schema.carVariants.frontTyresSpec} END`,
          frontTyresWidth: rawSql`CASE WHEN excluded.front_tyres_width <> '' THEN excluded.front_tyres_width ELSE ${schema.carVariants.frontTyresWidth} END`,
          frontTyresProfile: rawSql`CASE WHEN excluded.front_tyres_profile <> '' THEN excluded.front_tyres_profile ELSE ${schema.carVariants.frontTyresProfile} END`,
          frontTyresRadius: rawSql`CASE WHEN excluded.front_tyres_radius <> '' THEN excluded.front_tyres_radius ELSE ${schema.carVariants.frontTyresRadius} END`,
          rearTyresSpec: rawSql`CASE WHEN excluded.rear_tyres_spec <> '' THEN excluded.rear_tyres_spec ELSE ${schema.carVariants.rearTyresSpec} END`,
          rearTyresWidth: rawSql`CASE WHEN excluded.rear_tyres_width <> '' THEN excluded.rear_tyres_width ELSE ${schema.carVariants.rearTyresWidth} END`,
          rearTyresProfile: rawSql`CASE WHEN excluded.rear_tyres_profile <> '' THEN excluded.rear_tyres_profile ELSE ${schema.carVariants.rearTyresProfile} END`,
          rearTyresRadius: rawSql`CASE WHEN excluded.rear_tyres_radius <> '' THEN excluded.rear_tyres_radius ELSE ${schema.carVariants.rearTyresRadius} END`,
        },
      })
      .returning({ id: schema.carVariants.id });
    variantsCreated = inserted.length;
  }

  if (variantsToUpdate.length > 0) {
    const payload = JSON.stringify(variantsToUpdate.map((v) => ({
      id: Number(v.id),
      yearRange: v.yearRange || '',
      fuelType: v.fuelType || '',
      tag: v.tag || '',
      frontTyresSpec: v.frontTyresSpec || '',
      frontTyresWidth: v.frontTyresWidth || '',
      frontTyresProfile: v.frontTyresProfile || '',
      frontTyresRadius: v.frontTyresRadius || '',
      rearTyresSpec: v.rearTyresSpec || '',
      rearTyresWidth: v.rearTyresWidth || '',
      rearTyresProfile: v.rearTyresProfile || '',
      rearTyresRadius: v.rearTyresRadius || '',
    })));
    await database.execute(rawSql`
      UPDATE car_variants AS cv
      SET
        year_range = COALESCE(u."yearRange", ''),
        fuel_type = COALESCE(u."fuelType", ''),
        tag = COALESCE(u.tag, ''),
        front_tyres_spec = COALESCE(u."frontTyresSpec", ''),
        front_tyres_width = COALESCE(u."frontTyresWidth", ''),
        front_tyres_profile = COALESCE(u."frontTyresProfile", ''),
        front_tyres_radius = COALESCE(u."frontTyresRadius", ''),
        rear_tyres_spec = COALESCE(u."rearTyresSpec", ''),
        rear_tyres_width = COALESCE(u."rearTyresWidth", ''),
        rear_tyres_profile = COALESCE(u."rearTyresProfile", ''),
        rear_tyres_radius = COALESCE(u."rearTyresRadius", '')
      FROM jsonb_to_recordset(${payload}::jsonb) AS u(
        id bigint,
        "yearRange" text,
        "fuelType" text,
        tag text,
        "frontTyresSpec" text,
        "frontTyresWidth" text,
        "frontTyresProfile" text,
        "frontTyresRadius" text,
        "rearTyresSpec" text,
        "rearTyresWidth" text,
        "rearTyresProfile" text,
        "rearTyresRadius" text
      )
      WHERE cv.id = u.id
    `);
  }

  return ok({
    message: `Processed ${entries.length} car row(s) successfully.`,
    savedCount: entries.length,
    stats: {
      brandsCreated,
      brandsUpdated: brandsToUpdate.length,
      modelsCreated,
      modelsUpdated: modelsToUpdate.length,
      variantsCreated,
      variantsUpdated: variantsToUpdate.length,
      totalProcessed: entries.length,
    },
    storage: 'neon',
  });
};

// ---- PPF, Ceramic & Graphene Studio Config ----

const getPpfStudioConfig = async (env) => {
  if (!env?.DATABASE_URL) {
    return ok({ config: normalizePpfStudioConfig(null), isCustom: false, updatedAt: null, storage: 'unconfigured' });
  }
  try {
    const rows = await db(env).select().from(schema.siteConfigs).where(eq(schema.siteConfigs.key, PPF_STUDIO_CONFIG_KEY));
    const row = rows[0] || null;
    return ok({
      config: normalizePpfStudioConfig(row?.value || null),
      isCustom: Boolean(row),
      updatedAt: row?.updatedAt || null,
      storage: 'neon',
    });
  } catch (err) {
    // Gracefully return defaults if site_configs table migration hasn't run yet
    console.warn('[ppf-studio-config] Fallback to defaults:', err?.message || err);
    return ok({ config: normalizePpfStudioConfig(null), isCustom: false, updatedAt: null, storage: 'neon' });
  }
};

const savePpfStudioConfig = async (request, env) => {
  if (!env?.DATABASE_URL) {
    return json({ status: 'error', code: 'NEON_DATABASE_NOT_CONFIGURED', message: 'DATABASE_URL is not configured on the server.' }, 503);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ status: 'error', message: 'Invalid JSON request body.' }, 400);
  }
  const normalized = normalizePpfStudioConfig(body?.config ?? body);
  const database = db(env);
  try {
    await database.execute(rawSql`
      CREATE TABLE IF NOT EXISTS site_configs (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
  } catch (_) {}
  const now = new Date();
  await database
    .insert(schema.siteConfigs)
    .values({ key: PPF_STUDIO_CONFIG_KEY, value: normalized, updatedAt: now })
    .onConflictDoUpdate({
      target: schema.siteConfigs.key,
      set: { value: normalized, updatedAt: now },
    });
  return ok({
    message: 'PPF, Ceramic & Graphene configuration saved permanently in Neon PostgreSQL.',
    config: normalized,
    isCustom: true,
    updatedAt: now.toISOString(),
    storage: 'neon',
  });
};

const deletePpfStudioConfig = async (request, env) => {
  if (!env?.DATABASE_URL) {
    return json({ status: 'error', code: 'NEON_DATABASE_NOT_CONFIGURED', message: 'DATABASE_URL is not configured on the server.' }, 503);
  }
  try {
    await db(env).delete(schema.siteConfigs).where(eq(schema.siteConfigs.key, PPF_STUDIO_CONFIG_KEY));
  } catch (_) {}
  return ok({
    message: 'PPF, Ceramic & Graphene configuration reset to defaults in Neon PostgreSQL.',
    config: normalizePpfStudioConfig(null),
    isCustom: false,
    updatedAt: null,
    storage: 'neon',
  });
};

// ---- Router ----

export async function handleMainContentRoute(request, env, url) {
  const segments = url.pathname.replace(/^\/api\/content\/?/, '').split('/').filter(Boolean);
  const [resource, id] = segments;
  const method = request.method;

  try {
    if (resource === 'homepage' && method === 'GET') return getHomepage(env);

    if (resource === 'ppf-studio-config' && !id) {
      if (method === 'GET') return getPpfStudioConfig(env);
      if (method === 'PUT' || method === 'POST') return withAdmin(savePpfStudioConfig)(request, env);
      if (method === 'DELETE') return withAdmin(deletePpfStudioConfig)(request, env);
    }

    if (resource === 'reels') {
      if (method === 'POST' && !id) return withAdmin(saveReel)(request, env, null);
      if (method === 'PUT' && id) return withAdmin(saveReel)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteReel)(request, env, id);
    }
    if (resource === 'testimonials') {
      if (method === 'POST' && !id) return withAdmin(saveTestimonial)(request, env, null);
      if (method === 'PUT' && id) return withAdmin(saveTestimonial)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteTestimonial)(request, env, id);
    }
    if (resource === 'banners') {
      if (method === 'POST' && !id) return withAdmin(saveBanner)(request, env, null);
      if (method === 'PUT' && id) return withAdmin(saveBanner)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteBanner)(request, env, id);
    }

    if (resource === 'product-categories') {
      if (method === 'GET' && !id) return getProductCategories(env);
      if (method === 'POST' && !id) return withAdmin(saveProductCategory)(request, env, null);
      if (method === 'PUT' && id) return withAdmin(saveProductCategory)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteProductCategory)(request, env, id);
    }

    if (resource === 'services') {
      if (method === 'GET' && !id) {
        const category = url.searchParams.get('category');
        return category ? getServicesByCategory(env, category) : getAllServices(env);
      }
      if (method === 'POST' && id === 'bulk') return withAdmin(bulkSaveServices)(request, env);
      if (method === 'PUT' && id && id !== 'bulk') return withAdmin(saveService)(request, env, id);
      if (method === 'DELETE' && id && id !== 'bulk') return withAdmin(deleteService)(request, env, id);
    }

    if (resource === 'car-data' && method === 'GET') return getCarData(env);

    if (resource === 'car-database' && id === 'bulk' && method === 'POST') {
      return withAdmin(bulkSaveCarDatabase)(request, env);
    }

    if (resource === 'car-brands') {
      if (method === 'GET' && !id) return withAdmin(getCarBrands)(request, env);
      if (method === 'POST' && !id) return withAdmin(saveCarBrand)(request, env, null);
      if (method === 'PUT' && id) return withAdmin(saveCarBrand)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteCarBrand)(request, env, id);
    }
    if (resource === 'car-models') {
      if (method === 'GET' && !id) return withAdmin(getCarModels)(request, env);
      if (method === 'POST' && !id) return withAdmin(saveCarModel)(request, env, null);
      if (method === 'PUT' && id) return withAdmin(saveCarModel)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteCarModel)(request, env, id);
    }
    if (resource === 'car-variants') {
      if (method === 'GET' && !id) return withAdmin(getCarVariants)(request, env);
      if (method === 'POST' && !id) return withAdmin(saveCarVariant)(request, env, null);
      if (method === 'PUT' && id) return withAdmin(saveCarVariant)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteCarVariant)(request, env, id);
    }

    return notFound();
  } catch (err) {
    console.error('[main-content]', err);
    return json({ status: 'error', message: err.message || 'Internal error.' }, 500);
  }
}

