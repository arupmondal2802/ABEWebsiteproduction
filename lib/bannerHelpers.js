// lib/bannerHelpers.js
// Utility functions for normalizing banner data from database / Sheets backend.

/**
 * Normalizes a raw banner object from database/backend.
 * Handles quirks like image URLs stored inside linkUrl with escaped quotes,
 * missing default placements or statuses, etc.
 *
 * @param {Object} b - Raw banner record from database
 * @param {number} index - Index in list for fallback ID and sort order
 * @returns {Object|null} Normalized banner object or null if invalid
 */
export function normalizeBanner(b, index = 0) {
  if (!b || typeof b !== 'object') return null;

  let imgUrl = (typeof b.imageUrl === 'string' ? b.imageUrl : (typeof b.image_url === 'string' ? b.image_url : '')).trim();
  let link = (typeof b.linkUrl === 'string' ? b.linkUrl : (typeof b.link_url === 'string' ? b.link_url : '')).trim();

  // Strip surrounding quotes if present (e.g. "\"https://...\"")
  imgUrl = imgUrl.replace(/^["']+|["']+$/g, '').trim();
  link = link.replace(/^["']+|["']+$/g, '').trim();

  // If linkUrl contains an image URL and imageUrl is blank, swap it
  const isImageFile = (url) => /\.(jpg|jpeg|png|webp|gif|svg)(\?.*)?$/i.test(url);

  if (isImageFile(link) && !imgUrl) {
    imgUrl = link;
    const lowerTitle = (b.title || '').toLowerCase();
    if (lowerTitle.includes('wash')) {
      link = '/services/car-wash';
    } else if (lowerTitle.includes('tyre') || lowerTitle.includes('tire')) {
      link = '/services/tyre-replacement';
    } else if (lowerTitle.includes('batt')) {
      link = '/services/battery-replacement';
    } else if (lowerTitle.includes('servic')) {
      link = '/services/servicing';
    } else {
      link = '/services/car-care';
    }
  } else if (isImageFile(imgUrl) && (!link || link === imgUrl)) {
    const lowerTitle = (b.title || '').toLowerCase();
    if (lowerTitle.includes('wash')) {
      link = '/services/car-wash';
    } else if (lowerTitle.includes('tyre') || lowerTitle.includes('tire')) {
      link = '/services/tyre-replacement';
    } else if (lowerTitle.includes('batt')) {
      link = '/services/battery-replacement';
    } else if (lowerTitle.includes('servic')) {
      link = '/services/servicing';
    } else {
      link = '/services/car-care';
    }
  }

  // Must have an image URL
  if (!imgUrl) return null;

  const rawPlacement = (typeof b.placement === 'string' ? b.placement.trim() : '');
  const placement = rawPlacement || 'home-body';

  const rawStatus = (typeof b.status === 'string' ? b.status.trim().toLowerCase() : '');
  const status = (rawStatus === 'inactive') ? 'inactive' : 'active';

  const rawScaling = (typeof b.scaling === 'string' ? b.scaling.trim().toLowerCase() : '');
  const scaling = (rawScaling === 'contain' || rawScaling === 'fit') ? 'contain' : (rawScaling === 'fill' ? 'fill' : 'cover');

  const rawOrder = b.sortOrder ?? b.sort_order ?? b.orderIndex;
  const sortOrder = (rawOrder !== undefined && rawOrder !== null && !isNaN(Number(rawOrder)))
    ? Number(rawOrder)
    : index;

  return {
    id: (b.id !== undefined && b.id !== null && String(b.id) !== '') ? String(b.id) : `banner_db_${index + 1}`,
    title: (b.title || `Offer ${index + 1}`).trim(),
    imageUrl: imgUrl,
    linkUrl: link,
    placement,
    status,
    scaling,
    sortOrder,
  };
}

/**
 * Normalizes an array of raw database banners and filters for active banners with images.
 *
 * @param {Array} banners - List of raw banner records
 * @returns {Array} Array of clean normalized banners
 */
export function normalizeBannersList(banners) {
  if (!Array.isArray(banners)) return [];
  return banners
    .map((b, i) => normalizeBanner(b, i))
    .filter((b) => Boolean(b && b.imageUrl && b.status === 'active'));
}
