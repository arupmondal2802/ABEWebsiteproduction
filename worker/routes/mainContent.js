import { eq, asc, sql as rawSql } from 'drizzle-orm';
import { db, schema } from '../db.js';
import { requireAdminSession } from '../auth.js';
import { HOMEPAGE_BANNERS } from '../../lib/productsCatalog.js';
import { MAX_BULK_SERVICES_ROWS, normalizeBulkServicePayloadItem } from '../../lib/csvServices.js';
import { MAX_BULK_CAR_ROWS, normalizeBulkCarPayloadItem } from '../../lib/csvCarDatabase.js';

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
  return ok({ carData });
};

const getCarBrands = async (request, env) => {
  const rows = await db(env).select().from(schema.carBrands).orderBy(...carBrandOrder);
  return ok({ carBrands: rows });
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
    return ok({ message: 'Car brand updated successfully.', id: rows[0].id });
  }
  const rows = await db(env).insert(schema.carBrands).values(values).returning({ id: schema.carBrands.id });
  return ok({ message: 'Car brand created successfully.', id: rows[0].id });
};

const deleteCarBrand = async (request, env, id) => {
  const rows = await db(env).delete(schema.carBrands).where(eq(schema.carBrands.id, Number(id))).returning({ id: schema.carBrands.id });
  if (rows.length === 0) return json({ status: 'error', message: `Car brand ${id} not found.` }, 404);
  return ok({ message: 'Car brand deleted successfully.' });
};

const getCarModels = async (request, env) => {
  const rows = await db(env).select().from(schema.carModels).orderBy(asc(schema.carModels.name));
  return ok({ carModels: rows });
};

const saveCarModel = async (request, env, id) => {
  const body = await request.json();
  const values = { brandId: Number(body.brandId), name: body.name || '', image: body.image || '' };
  if (id) {
    const rows = await db(env).update(schema.carModels).set(values).where(eq(schema.carModels.id, Number(id))).returning({ id: schema.carModels.id });
    if (rows.length === 0) return json({ status: 'error', message: `Car model ${id} not found.` }, 404);
    return ok({ message: 'Car model updated successfully.', id: rows[0].id });
  }
  const rows = await db(env).insert(schema.carModels).values(values).returning({ id: schema.carModels.id });
  return ok({ message: 'Car model created successfully.', id: rows[0].id });
};

const deleteCarModel = async (request, env, id) => {
  const rows = await db(env).delete(schema.carModels).where(eq(schema.carModels.id, Number(id))).returning({ id: schema.carModels.id });
  if (rows.length === 0) return json({ status: 'error', message: `Car model ${id} not found.` }, 404);
  return ok({ message: 'Car model deleted successfully.' });
};

const getCarVariants = async (request, env) => {
  const rows = await db(env).select().from(schema.carVariants).orderBy(asc(schema.carVariants.version));
  return ok({ carVariants: rows });
};

const saveCarVariant = async (request, env, id) => {
  const body = await request.json();
  const values = {
    modelId: Number(body.modelId),
    version: body.version || '',
    yearRange: body.yearRange || '',
    fuelType: body.fuelType || '',
    tag: body.tag || '',
    frontTyresSpec: body.front_tyres?.full_spec || '',
    frontTyresWidth: body.front_tyres?.width || '',
    frontTyresProfile: body.front_tyres?.profile || '',
    frontTyresRadius: body.front_tyres?.radius || '',
    rearTyresSpec: body.rear_tyres?.full_spec || '',
    rearTyresWidth: body.rear_tyres?.width || '',
    rearTyresProfile: body.rear_tyres?.profile || '',
    rearTyresRadius: body.rear_tyres?.radius || '',
  };
  if (id) {
    const rows = await db(env).update(schema.carVariants).set(values).where(eq(schema.carVariants.id, Number(id))).returning({ id: schema.carVariants.id });
    if (rows.length === 0) return json({ status: 'error', message: `Car variant ${id} not found.` }, 404);
    return ok({ message: 'Car variant updated successfully.', id: rows[0].id });
  }
  const rows = await db(env).insert(schema.carVariants).values(values).returning({ id: schema.carVariants.id });
  return ok({ message: 'Car variant created successfully.', id: rows[0].id });
};

const deleteCarVariant = async (request, env, id) => {
  const rows = await db(env).delete(schema.carVariants).where(eq(schema.carVariants.id, Number(id))).returning({ id: schema.carVariants.id });
  if (rows.length === 0) return json({ status: 'error', message: `Car variant ${id} not found.` }, 404);
  return ok({ message: 'Car variant deleted successfully.' });
};

const bulkSaveCarDatabase = async (request, env) => {
  if (!env?.DATABASE_URL) {
    return json({ status: 'error', message: 'DATABASE_URL is not configured on the server.' }, 503);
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

  let brandsCreated = 0;
  const updatedBrandIds = new Set();
  let modelsCreated = 0;
  const updatedModelIds = new Set();
  let variantsCreated = 0;
  const updatedVariantIds = new Set();

  for (const entry of entries) {
    const bName = String(entry.brand || '').trim();
    if (!bName) continue;
    const bKey = bName.toLowerCase();

    let brandObj = brandByLowerName.get(bKey);
    if (!brandObj) {
      const sortOrderVal = entry.sortOrder !== null && entry.sortOrder !== undefined ? Number(entry.sortOrder) : null;
      const inserted = await database
        .insert(schema.carBrands)
        .values({ name: bName, logo: String(entry.brandLogo || ''), sortOrder: sortOrderVal })
        .returning();
      brandObj = { ...inserted[0] };
      brandByLowerName.set(bKey, brandObj);
      brandsCreated += 1;
    } else {
      const nextLogo = entry.brandLogo ? String(entry.brandLogo) : brandObj.logo;
      const nextSort = (entry.sortOrder !== null && entry.sortOrder !== undefined) ? Number(entry.sortOrder) : brandObj.sortOrder;
      if (nextLogo !== brandObj.logo || nextSort !== brandObj.sortOrder) {
        await database
          .update(schema.carBrands)
          .set({ logo: nextLogo || '', sortOrder: nextSort })
          .where(eq(schema.carBrands.id, brandObj.id));
        brandObj.logo = nextLogo || '';
        brandObj.sortOrder = nextSort;
        updatedBrandIds.add(brandObj.id);
      }
    }

    const mName = String(entry.model || '').trim();
    if (!mName) continue;
    const mKey = `${brandObj.id}::${mName.toLowerCase()}`;

    let modelObj = modelByKey.get(mKey);
    if (!modelObj) {
      const inserted = await database
        .insert(schema.carModels)
        .values({ brandId: brandObj.id, name: mName, image: String(entry.modelImage || '') })
        .returning();
      modelObj = { ...inserted[0] };
      modelByKey.set(mKey, modelObj);
      modelsCreated += 1;
    } else {
      const nextImage = entry.modelImage ? String(entry.modelImage) : modelObj.image;
      if (nextImage !== modelObj.image) {
        await database
          .update(schema.carModels)
          .set({ image: nextImage || '' })
          .where(eq(schema.carModels.id, modelObj.id));
        modelObj.image = nextImage || '';
        updatedModelIds.add(modelObj.id);
      }
    }

    const vName = String(entry.version || '').trim();
    if (!vName) continue;
    const vKey = `${modelObj.id}::${vName.toLowerCase()}`;
    const existingVariant = variantByKey.get(vKey);

    if (!existingVariant) {
      const inserted = await database
        .insert(schema.carVariants)
        .values({
          modelId: modelObj.id,
          version: vName,
          yearRange: String(entry.yearRange || ''),
          fuelType: String(entry.fuelType || ''),
          tag: String(entry.tag || ''),
          frontTyresSpec: String(entry.frontTyresSpec || ''),
          frontTyresWidth: String(entry.frontTyresWidth || ''),
          frontTyresProfile: String(entry.frontTyresProfile || ''),
          frontTyresRadius: String(entry.frontTyresRadius || ''),
          rearTyresSpec: String(entry.rearTyresSpec || ''),
          rearTyresWidth: String(entry.rearTyresWidth || ''),
          rearTyresProfile: String(entry.rearTyresProfile || ''),
          rearTyresRadius: String(entry.rearTyresRadius || ''),
        })
        .returning();
      variantByKey.set(vKey, { ...inserted[0] });
      variantsCreated += 1;
    } else {
      const mergedValues = {
        yearRange: entry.yearRange || existingVariant.yearRange || '',
        fuelType: entry.fuelType || existingVariant.fuelType || '',
        tag: entry.tag || existingVariant.tag || '',
        frontTyresSpec: entry.frontTyresSpec || existingVariant.frontTyresSpec || '',
        frontTyresWidth: entry.frontTyresWidth || existingVariant.frontTyresWidth || '',
        frontTyresProfile: entry.frontTyresProfile || existingVariant.frontTyresProfile || '',
        frontTyresRadius: entry.frontTyresRadius || existingVariant.frontTyresRadius || '',
        rearTyresSpec: entry.rearTyresSpec || existingVariant.rearTyresSpec || '',
        rearTyresWidth: entry.rearTyresWidth || existingVariant.rearTyresWidth || '',
        rearTyresProfile: entry.rearTyresProfile || existingVariant.rearTyresProfile || '',
        rearTyresRadius: entry.rearTyresRadius || existingVariant.rearTyresRadius || '',
      };
      await database
        .update(schema.carVariants)
        .set(mergedValues)
        .where(eq(schema.carVariants.id, existingVariant.id));
      variantByKey.set(vKey, { ...existingVariant, ...mergedValues });
      updatedVariantIds.add(existingVariant.id);
    }
  }

  return ok({
    message: `Processed ${entries.length} car row(s) successfully.`,
    savedCount: entries.length,
    stats: {
      brandsCreated,
      brandsUpdated: updatedBrandIds.size,
      modelsCreated,
      modelsUpdated: updatedModelIds.size,
      variantsCreated,
      variantsUpdated: updatedVariantIds.size,
      totalProcessed: entries.length,
    },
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
