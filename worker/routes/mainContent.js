import { eq, asc, sql as rawSql } from 'drizzle-orm';
import { db, schema } from '../db.js';
import { requireAdminSession } from '../auth.js';
import { HOMEPAGE_BANNERS } from '../../lib/productsCatalog.js';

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

const saveService = async (request, env, id) => {
  const body = await request.json();
  const values = {
    id,
    segment: body.segment || '',
    // Left undefined (drizzle skips it in both insert and update-set) when the client didn't send
    // the field at all, so an older admin page can't silently wipe a product's category.
    productCategoryId: body.productCategoryId === undefined ? undefined : (Number(body.productCategoryId) || null),
    title: body.title || '',
    description: body.description || '',
    tagline: body.tagline || '',
    estimatedTime: body.estimatedTime || '',
    promoText: body.promoText || '',
    price: body.price !== undefined && body.price !== null ? String(body.price) : null,
    mrp: body.mrp ?? null,
    sizePricing: body.sizePricing ?? null,
    imageUrls: Array.isArray(body.imageUrls) ? body.imageUrls : [],
    galleryUrls: Array.isArray(body.galleryUrls) ? body.galleryUrls : [],
    features: Array.isArray(body.features) ? body.features : [],
    includedFeatures: Array.isArray(body.includedFeatures) ? body.includedFeatures : [],
    specifications: body.specifications || {},
    addons: Array.isArray(body.addons) ? body.addons : [],
    // Same as productCategoryId: skipped when not sent, so an older admin page can't un-flag an add-on.
    isAddon: body.isAddon === undefined ? undefined : !!body.isAddon,
    comparisonTable: body.comparisonTable ?? null,
    faqs: body.faqs ?? null,
    tyreBrand: body.tyre_brand || null,
    tyreModel: body.tyre_model || null,
    tyreWidth: body.tyre_width || null,
    tyreProfile: body.tyre_profile || null,
    tyreRadius: body.tyre_radius || null,
    tyreLoadIndex: body.tyre_loadIndex || null,
    tyreSpeedRating: body.tyre_speedRating || null,
    updatedAt: new Date(),
  };
  await db(env).insert(schema.services).values(values).onConflictDoUpdate({ target: schema.services.id, set: values });
  return ok({ message: 'Service saved successfully.' });
};

const deleteService = async (request, env, id) => {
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
      if (method === 'PUT' && id) return withAdmin(saveService)(request, env, id);
      if (method === 'DELETE' && id) return withAdmin(deleteService)(request, env, id);
    }

    if (resource === 'car-data' && method === 'GET') return getCarData(env);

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
