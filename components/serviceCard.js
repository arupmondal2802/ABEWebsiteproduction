
import * as state from '../state.js';
import { setAsyncImage, slugify } from '../dom-helpers.js';
import { calculateServicePrice, isServicePriceHidden } from '../lib/utils.js';

const dailySparkFeatures = [
    { title: 'Foam Wash', description: 'Application of pH-neutral foam to gently lift dirt.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Pressure Rinse', description: 'High-pressure rinse to remove grime without scratching.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Glass Cleaning (Exterior)', description: 'Streak-free cleaning of all exterior glass surfaces.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Tyre Rinse', description: 'Removal of loose mud and dirt from tyres.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Tyrecleaning.jpg' },
    { title: 'Underbody Rinse', description: 'Basic rinse of the under-chassis to dislodge dirt.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Underchasis%20Cleaning.jpg' },
    { title: 'Number Plate Cleaning', description: 'Detailed cleaning of front and rear license plates.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Quick Drying with Microfiber Towels', description: 'Scratch-free drying using premium microfiber towels.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Basic Vacuum for Seats', description: 'Vacuuming of seats and footwells.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Website%20Assets_Services_Car%20washing%20Images_Car%20washing%20service%20steps_interior%20vaccum.webp' },
    { title: 'Basic Floor Vacuum', description: 'Cleaning of car carpets and floor area.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Website%20Assets_Services_Car%20washing%20Images_Car%20washing%20service%20steps_interior%20vaccum.webp' },
    { title: 'Dashboard Dusting', description: 'Wiping down dashboard surfaces.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/dashboard%20polish.webp' },
    { title: 'Door Panels Dusting', description: 'Cleaning of interior door panels.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/door-polish.webp' },
    { title: 'Quick Glass Cleaning (Interior)', description: 'Wiping of interior windows and windshield.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' },
    { title: 'Floor Mats Removal & Dusting', description: 'Removal, dusting, and replacement of floor mats.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Website%20Assets_Services_Car%20washing%20Images_Car%20washing%20service%20steps_interior%20vaccum.webp' },
    { title: 'Mild Air Freshener', description: 'Spraying mild air freshener for a pleasant scent.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/perfume-tissue.webp' },
    { title: 'Final Inspection', description: 'Quality check to ensure standard service delivery.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' }
];

const primePolishAdditions = [
    { title: 'Instant Spray Polish on Body', description: 'Application of spray polish for immediate shine.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Instant%20Polish.jpg' },
    { title: 'Premium Shampoo Foam', description: 'High-grade shampoo for deeper cleaning.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Tyre Dressing (Shine)', description: 'Polishing tyres for a rich, black look.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Tyrecleaning.jpg' },
    { title: 'Water Spot Removal (Basic)', description: 'Basic removal of water marks from the body.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Door Frame Cleaning', description: 'Wiping down door jambs and frames.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/door-polish.webp' },
    { title: 'Alloy Cleaning (Basic)', description: 'Surface cleaning of alloy wheels.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Alloy%20cleaning%20%26%20Polish.webp' },
    { title: 'Detailed Glass Cleaning', description: 'Intensive cleaning for crystal clear visibility.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Deep Vacuum (Seats + Boot)', description: 'Intensive vacuuming including the boot area.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Website%20Assets_Services_Car%20washing%20Images_Car%20washing%20service%20steps_interior%20vaccum.webp' },
    { title: 'Dashboard Polish', description: 'Protective polish for dashboard surfaces.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/dashboard%20polish.webp' },
    { title: 'Interior Perfume (Premium)', description: 'Long-lasting premium interior fragrance.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/perfume-tissue.webp' },
    { title: 'AC Vents Dusting', description: 'Cleaning dust from air conditioning vents.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' }
];

const coreCareAdditions = [
    { title: 'Engine Bay Cleaning', description: 'Degreasing and cleaning the engine compartment.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/engine%20bay.webp' },
    { title: 'Underbody Deep Cleaning', description: 'Thorough high-pressure wash of the undercarriage.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Underchasis%20Cleaning.jpg' },
    { title: 'Alloy Deep Cleaning', description: 'Removal of brake dust and grime from alloys.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Alloy%20cleaning%20%26%20Polish.webp' },
    { title: 'Hand Wax Coat', description: 'Application of wax for protection and shine.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Instant%20Polish.jpg' },
    { title: 'Mudguard Deep Wash', description: 'Intensive cleaning of wheel arches.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Tyrecleaning.jpg' },
    { title: 'Fuel Lid Cleaning', description: 'Cleaning the inside of the fuel filler cap area.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Boot Area Deep Vacuum', description: 'Thorough vacuuming of the trunk space.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Website%20Assets_Services_Car%20washing%20Images_Car%20washing%20service%20steps_interior%20vaccum.webp' },
    { title: 'Dashboard UV Protection', description: 'Application of UV protectant on dashboard.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/dashboard%20polish.webp' },
    { title: 'Door Jamb Degreasing', description: 'Removing grease from door hinges and jambs.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/door-polish.webp' },
    { title: 'Detailed Floor Mat Cleaning', description: 'Deep cleaning of rubber or carpet mats.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Website%20Assets_Services_Car%20washing%20Images_Car%20washing%20service%20steps_interior%20vaccum.webp' },
    { title: 'Front Console Deep Clean', description: 'Detailed cleaning of the center console area.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' }
];

const deluxeSpaAdditions = [
    { title: 'Full Alloy & Wheel Detailing', description: 'Comprehensive detailing of rims and tyres.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Alloy%20cleaning%20%26%20Polish.webp' },
    { title: 'Tar & Bug Removal', description: 'Special treatment to remove tar spots and insects.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Hard Water Stain Removal (Advanced)', description: 'Advanced removal of stubborn water marks.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Rain Repellent Coating', description: 'Hydrophobic coating for glass surfaces.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Rubber Trim Dressing', description: 'Restoring black shine to exterior rubber trims.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Tyrecleaning.jpg' },
    { title: 'Exterior Plastic Restoration', description: 'Reviving faded exterior plastic parts.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/trim-restorer.webp' },
    { title: 'Interior Shampoo (Seats/Roof Spot)', description: 'Shampooing seats and roof spots.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' },
    { title: 'Carpet Deep Vacuum', description: 'Intensive vacuuming of floor carpets.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Website%20Assets_Services_Car%20washing%20Images_Car%20washing%20service%20steps_interior%20vaccum.webp' },
    { title: 'Carpet Shampoo (Spot)', description: 'Spot cleaning of carpet stains.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Website%20Assets_Services_Car%20washing%20Images_Car%20washing%20service%20steps_interior%20vaccum.webp' },
    { title: 'AC Vent Deep Cleaning', description: 'Thorough cleaning of AC vents.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' },
    { title: 'Cup Holder & Storage Cleaning', description: 'Cleaning of all cup holders and cubbies.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' },
    { title: 'Steering Wheel Deep Clean', description: 'Disinfecting and cleaning the steering wheel.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' },
    { title: 'Door Pads Shampoo & Scrubbing', description: 'Scrubbing and cleaning door pads.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/door-polish.webp' }
];

const bigEngineCareAdditions = [
    { title: '360° Exterior Decontamination (Clay, Iron, Tar)', description: 'Removing iron, clay, and tar contaminants.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Machine Polish (Stage 1 Correction)', description: 'Machine polishing to remove light swirls.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Instant%20Polish.jpg' },
    { title: 'Sealant / Ceramic Wax Finish', description: 'Long-lasting ceramic wax protection.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Instant%20Polish.jpg' },
    { title: 'Headlight Restoration', description: 'Restoring clarity to foggy headlights.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Exhaust Tip Polishing', description: 'Polishing exhaust tips to a mirror shine.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Exterior%20Foam%20Wash.jpg' },
    { title: 'Full Wheel & Alloy Restoration', description: 'Deep cleaning and restoration of wheels.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Alloy%20cleaning%20%26%20Polish.webp' },
    { title: 'High Gloss Body Protection', description: 'Maximizing gloss and paint protection.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/Instant%20Polish.jpg' },
    { title: 'Complete Interior Shampoo (Seats, Door Pads, Carpets, Roof)', description: 'Shampooing seats, carpets, roof, and door pads.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' },
    { title: 'Leather Conditioner / Fabric Protection', description: 'Conditioning leather or protecting fabric.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' },
    { title: 'Interior Anti-Bacterial Treatment', description: 'Sanitizing interior surfaces.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/perfume-tissue.webp' },
    { title: 'Dashboard UV Protection', description: 'Applying protective layer on dashboard.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Services/Car%20washing%20Images/Car%20washing%20service%20steps/dashboard%20polish.webp' },
    { title: 'Gear & Handbrake Deep Clean', description: 'Detailing gear knob and handbrake.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/interior-polish.webp' },
    { title: 'Odor Removal Treatment', description: 'Eliminating unpleasant odors.', imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Process%20Steps/perfume-tissue.webp' }
];

export const processStepsMap = {
  'Daily Spark': dailySparkFeatures,
  'Prime Polish': [...dailySparkFeatures, ...primePolishAdditions],
  'CoreCare Wash': [...dailySparkFeatures, ...primePolishAdditions, ...coreCareAdditions],
  'Deluxe Spa': [...dailySparkFeatures, ...primePolishAdditions, ...coreCareAdditions, ...deluxeSpaAdditions],
  'A Big Engine 360° Car Care': [...dailySparkFeatures, ...primePolishAdditions, ...coreCareAdditions, ...deluxeSpaAdditions, ...bigEngineCareAdditions]
};

export function createStarRatingDisplay(rating, reviewCount, type = 'summary') {
    if (reviewCount === 0 && type === 'summary') {
        return `<div class="star-rating" aria-label="No reviews yet."><i class="far fa-star"></i><span class="review-count">New</span></div>`;
    }
    if (reviewCount === 0 && type === 'full') {
        return `<div class="star-rating" aria-label="No reviews yet."><i class="far fa-star"></i><i class="far fa-star"></i><i class="far fa-star"></i><i class="far fa-star"></i><i class="far fa-star"></i><span class="review-count">No reviews yet</span></div>`;
    }

    let starsHtml = '';
    const roundedRating = Math.round(rating * 2) / 2;
    for (let i = 1; i <= 5; i++) {
        if (roundedRating >= i) starsHtml += '<i class="fas fa-star"></i>';
        else if (roundedRating >= i - 0.5) starsHtml += '<i class="fas fa-star-half-alt"></i>';
        else starsHtml += '<i class="far fa-star"></i>';
    }

    const ratingText = type === 'summary' ? `${rating.toFixed(1)} <i class="fas fa-star"></i>` : `${rating.toFixed(1)}`;
    const countText = type === 'summary' ? `(${reviewCount})` : `(${reviewCount} ratings)`;

    return `
        <div class="star-rating" aria-label="Rated ${rating.toFixed(1)} out of 5 stars from ${reviewCount} reviews.">
            ${type === 'full' ? starsHtml : ''}
            <span class="rating-value">${ratingText}</span>
            <span class="review-count">${countText}</span>
        </div>
    `;
}

export function renderReviewsList(reviews) {
    if (!reviews || reviews.length === 0) {
        return '<p class="no-data-message">No reviews for this service yet.</p>';
    }
    return `
        <div class="reviews-list">
            ${reviews.map(review => `
                <div class="review-item">
                    <div class="review-header">
                        <strong>${review.userName}</strong>
                        ${createStarRatingDisplay(review.rating, 1, 'full').replace('class="star-rating"', 'class="star-rating" style="margin-bottom:0;"').replace(/<span.*span>/g, '')}
                    </div>
                    <p class="review-comment">${review.comment}</p>
                </div>
            `).join('')}
        </div>
    `;
}

export const createPriceDisplay = (service) => {
    if (isServicePriceHidden(service)) {
        return {
            html: '<div class="price-container service-price-locked"><span class="locked-price-label"><i class="fas fa-lock" aria-hidden="true"></i> Verify mobile to view price</span></div>',
            discount: 0,
            locked: true,
        };
    }

    const { price, mrp, isStartingPrice, convenienceFee } = calculateServicePrice(service);

    const selectedCarInfo = state.isLoggedIn ? state.userDetails : state.guestSelectedCar;
    const selectedVariant = selectedCarInfo?.selectedVariant;
    const serviceSegment = service.segment?.toLowerCase();
    const isDynamicPriceService = serviceSegment === 'car wash' || serviceSegment === 'car care';

    let priceNote = '';
    if (isDynamicPriceService) {
        if (selectedVariant) {
            priceNote = `<p class="car-price-info">For your ${selectedVariant.tag || 'vehicle'}</p>`;
        } else if (isStartingPrice) {
            priceNote = `<p class="car-price-info">Starting price</p>`;
        }
    } else if (serviceSegment === 'tyre replacement' && convenienceFee > 0) {
        priceNote = `<p class="car-price-info">Incl. doorstep delivery charge</p>`;
    }

    if (price === 0 && isDynamicPriceService && !selectedVariant) {
        return { html: '<div class="price-container"><span class="offer-price">Select Car for Price</span></div>', discount: 0 };
    }
    if (price === 0) {
        return { html: '<div class="price-container"><span class="offer-price">Price on request</span></div>', discount: 0 };
    }

    const numericPrice = price;
    const numericMrp = mrp || 0;
    
    let discount = 0;
    let priceHtml = '';
    const priceLabel = isStartingPrice ? 'From ' : '';

    if (numericMrp > numericPrice) {
        discount = Math.round(((numericMrp - numericPrice) / numericMrp) * 100);
        priceHtml = `<div class="price-line">
                    <span class="offer-price">${priceLabel}₹${numericPrice.toLocaleString()}</span>
                    <del class="mrp-price">₹${numericMrp.toLocaleString()}</del>
                    ${discount > 0 ? `<span class="discount">${discount}% OFF</span>` : ''}
                </div>`;
    } else {
        priceHtml = `<div class="price-line"><span class="offer-price">${priceLabel}₹${numericPrice.toLocaleString()}</span></div>`;
    }
    
    return { html: priceHtml + priceNote, discount };
};

const generateServiceCardContent = (service, isGrid = false) => {
    const reviews = state.reviews.filter(r => r.serviceId === service.id);
    const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
    const priceInfo = createPriceDisplay(service);
    const serviceUrl = `/services/${slugify(service.segment)}/${service.slug}`;
    
    let featureList = [];
    if (processStepsMap[service.title]) {
        featureList = processStepsMap[service.title].map(s => s.title);
    } else {
        featureList = (service.includedFeatures && service.includedFeatures.length > 0)
            ? service.includedFeatures.map(f => f.name || f)
            : (Array.isArray(service.features) ? service.features : []);
    }

    const itemsToShow = isGrid ? 8 : 3; 
    const featuresPreview = featureList.slice(0, itemsToShow);
    const remainingCount = Math.max(0, featureList.length - itemsToShow);

    const mediaUrls = (service.galleryUrls || (Array.isArray(service.imageUrls) ? service.imageUrls : [service.imageUrls]) || []).filter(Boolean);
    let mediaHtml = '';
    
    if (mediaUrls.length > 1 && !isGrid) {
         mediaHtml = `<div class="card-gallery-container"><div class="card-gallery-wrapper">...</div></div>`; 
    } else {
         const primaryUrl = mediaUrls[0] || '';
         const isVideo = primaryUrl.toLowerCase().includes('.mp4');
         if (isVideo) {
            mediaHtml = `<video class="media-img" src="${primaryUrl}" loop muted playsinline></video>`;
         } else {
            mediaHtml = `<img class="media-img" src="" alt="${service.title}" loading="lazy" data-src="${primaryUrl}">`;
         }
    }

    const serviceSegment = service.segment?.trim().toLowerCase();
    const isCarWashOrCare = ['car wash', 'car care', 'ppf ceramic graphene', 'ppf / ceramic / graphene', 'ppf / graphene / ceramic', 'ppf, ceramic & graphene'].includes(serviceSegment || '');
    const priceHidden = isServicePriceHidden(service);

    const actionsHtml = priceHidden ? `
        <div class="product-actions">
            <a href="${serviceUrl}" data-nav-link class="add-to-cart-btn" style="text-decoration: none;">View Details</a>
            <button type="button" class="buy-now-btn get-prices-btn" data-id="${service.id}">Get Prices</button>
        </div>
    ` : (isCarWashOrCare ? `
        <div class="product-actions">
            <a href="${serviceUrl}" data-nav-link class="add-to-cart-btn" style="text-decoration: none;">View Details</a>
            <button class="buy-now-btn" data-id="${service.id}">Book Now</button>
        </div>
    ` : `
        <div class="product-actions">
            <button class="add-to-cart-btn" data-id="${service.id}">Add to Cart</button>
            <button class="buy-now-btn" data-id="${service.id}">Buy Now</button>
        </div>
    `);

    return {
        mediaHtml,
        title: service.title,
        url: serviceUrl,
        ratingHtml: createStarRatingDisplay(avgRating, reviews.length),
        featuresHtml: `
            <ul class="features-preview">
                ${featuresPreview.map(f => `<li><i class="fas fa-check-circle"></i> ${f}</li>`).join('')}
            </ul>
            <a href="${serviceUrl}" data-nav-link class="details-link">${remainingCount > 0 ? `+${remainingCount} more steps ` : ''}View Full Process</a>
        `,
        priceHtml: priceInfo.html,
        actionsHtml,
        estimatedTime: service.estimatedTime
    };
};

export const createServiceListCard = (service) => {
    const card = document.createElement('article');
    card.className = 'service-list-card';
    card.dataset.id = service.id;
    
    const content = generateServiceCardContent(service, false);
    
    const mediaUrls = (service.galleryUrls || (Array.isArray(service.imageUrls) ? service.imageUrls : [service.imageUrls]) || []).filter(Boolean);
    let mediaContainerHtml = '';

    if (mediaUrls.length > 1) {
        mediaContainerHtml = `
            <div class="card-gallery-container">
                <div class="card-gallery-wrapper">
                    ${mediaUrls.map(url => {
                        const isVideo = url.toLowerCase().includes('.mp4');
                        return `<div class="card-gallery-item">
                            ${isVideo 
                                ? `<video class="media-img" src="${url}" loop muted playsinline></video>` 
                                : `<img class="media-img" src="" alt="${service.title}" loading="lazy" data-src="${url}">`
                            }
                        </div>`;
                    }).join('')}
                </div>
                <button class="card-carousel-btn prev" aria-label="Previous image"><i class="fas fa-chevron-left"></i></button>
                <button class="card-carousel-btn next" aria-label="Next image"><i class="fas fa-chevron-right"></i></button>
                <div class="card-carousel-dots">
                    ${mediaUrls.map((_, index) => `<button class="dot ${index === 0 ? 'active' : ''}" data-index="${index}" aria-label="View image ${index + 1}"></button>`).join('')}
                </div>
            </div>`;
    } else {
        mediaContainerHtml = content.mediaHtml;
    }

    card.innerHTML = `
        <div class="media">${mediaContainerHtml}</div>
        <div class="info">
            <div class="card-content">
                <h3><a href="${content.url}" data-nav-link>${content.title}</a></h3>
                ${content.ratingHtml}
                ${content.estimatedTime ? `<div class="service-meta-info"><i class="fas fa-clock"></i><span>${content.estimatedTime}</span></div>` : ''}
                ${content.featuresHtml}
            </div>
            <div class="card-footer">
                <div class="price-container">${content.priceHtml}</div>
                ${content.actionsHtml}
            </div>
        </div>
    `;

    if (mediaUrls.length > 1) {
        const gallery = card.querySelector('.card-gallery-container');
        const wrapper = gallery.querySelector('.card-gallery-wrapper');
        const dots = gallery.querySelectorAll('.dot');
        let currentIndex = 0;

        const updateGallery = () => {
            wrapper.style.transform = `translateX(-${currentIndex * 100}%)`;
            dots.forEach((dot, index) => {
                dot.classList.toggle('active', index === currentIndex);
            });
        };

        const playCurrentVideo = () => {
            const allVideos = gallery.querySelectorAll('video');
            allVideos.forEach(v => v.pause());
            const currentVideo = gallery.querySelector(`.card-gallery-item:nth-child(${currentIndex + 1}) video`);
            currentVideo?.play().catch(() => {});
        };

        const pauseAllVideos = () => {
            const allVideos = gallery.querySelectorAll('video');
            allVideos.forEach(v => {
                v.pause();
                v.currentTime = 0;
            });
        };

        gallery.querySelector('.prev').addEventListener('click', (e) => {
            e.stopPropagation();
            currentIndex = (currentIndex - 1 + mediaUrls.length) % mediaUrls.length;
            updateGallery();
            if (card.matches(':hover')) playCurrentVideo();
        });

        gallery.querySelector('.next').addEventListener('click', (e) => {
            e.stopPropagation();
            currentIndex = (currentIndex + 1) % mediaUrls.length;
            updateGallery();
            if (card.matches(':hover')) playCurrentVideo();
        });

        dots.forEach(dot => {
            dot.addEventListener('click', (e) => {
                e.stopPropagation();
                currentIndex = parseInt(e.target.dataset.index, 10);
                updateGallery();
                if (card.matches(':hover')) playCurrentVideo();
            });
        });

        card.addEventListener('mouseenter', playCurrentVideo);
        card.addEventListener('mouseleave', pauseAllVideos);
        card.querySelectorAll('img[data-src]').forEach(img => setAsyncImage(img, img.dataset.src, '(max-width: 576px) 200px, 220px'));

    } else {
        const img = card.querySelector('img[data-src]');
        const video = card.querySelector('video.media-img');
        if (img) {
            setAsyncImage(img, img.dataset.src, '(max-width: 576px) 200px, 220px');
        } else if (video) {
             card.addEventListener('mouseenter', () => video.play().catch(() => {}));
             card.addEventListener('mouseleave', () => { video.pause(); video.currentTime = 0; });
        }
    }

    return card;
};

export const serviceHighlightsMap = {
  'Daily Spark': [
    'Foam Wash',
    'Exterior Pressure Wash',
    'Interior Vacuum',
    'Glass Cleaning',
    'Quick Microfiber Drying',
    'Mild Air Freshener'
  ],
  'Prime Polish': [
    'Includes Everything in Daily Spark',
    'Instant Exterior Polish',
    'Inspection & Pre-Check',
    'Tyre Dressing & Shine',
    'Deep Vacuum (Seats + Boot)'
  ],
  'CoreCare Wash': [
    'Includes Everything in Prime Polish',
    'Engine Bay Cleaning',
    'Underbody Deep Cleaning',
    'Hand Wax Coat',
    'Dashboard UV Protection'
  ],
  'Deluxe Spa': [
    'Full Alloy & Wheel Detailing',
    'Tar & Bug Removal',
    'Hard Water Stain Removal',
    'Rain Repellent Coating',
    'Interior Deep Shampoo'
  ],
  'A Big Engine 360° Car Care': [
    '360° Exterior Decontamination',
    'Machine Polish (Stage 1 Correction)',
    'Sealant / Ceramic Wax Finish',
    'Complete Interior Shampoo',
    'Headlight Restoration'
  ],
  'Polish (Interior & Exterior)': [
    'Full Interior Dashboard & Panel Polish',
    'Exterior Machine Rubbing & Polishing',
    'Gloss Enhancement',
    'Protective Wax Sealant'
  ],
  'Polish (Interior Only)': [
    'Dashboard Polishing',
    'Door Panel Polishing',
    'Center Console Cleaning & Polish',
    'Leather & Fabric Nourishing'
  ],
  'Polish (Exterior Only)': [
    'Exterior Machine Rubbing & Polishing',
    'Swirl Mark Reduction',
    'Gloss Enhancement & Sealant',
    'Tyre & Rim Dressing'
  ],
  'Deep Interior Cleaning': [
    'Complete Interior Vacuum & Dusting',
    'Seats & Carpet Deep Shampoo',
    'Dashboard & Console Detailing',
    'Anti-Bacterial Odor Treatment'
  ],
  'Ceramic Coating': [
    'Multi-Stage Paint Correction',
    '9H Ceramic Nano Coating',
    'Extreme Hydrophobic Gloss',
    'UV & Chemical Protection'
  ],
  'Standard Service': [
    'Engine Oil & Filter Replacement',
    'Air & Cabin Filter Cleaning',
    'Comprehensive 40-Point Inspection',
    'Brake & Fluid Top-Up'
  ],
  'Comprehensive Service': [
    'Complete Engine Service & Spark Plugs',
    'Coolant & Brake Fluid Replacement',
    '60-Point Vehicle Diagnostic Check',
    'Wheel Alignment & Balancing'
  ]
};

const getServiceFeatureList = (service) => {
  if (serviceHighlightsMap[service.title]) {
    return serviceHighlightsMap[service.title];
  }
  if (service.highlights && Array.isArray(service.highlights) && service.highlights.length > 0) {
    return service.highlights;
  }
  if (service.includedFeatures && Array.isArray(service.includedFeatures) && service.includedFeatures.length > 0) {
    return service.includedFeatures.map(f => typeof f === 'string' ? f : (f.title || f.name || ''));
  }
  if (Array.isArray(service.features) && service.features.length > 0) {
    return service.features.map(f => typeof f === 'string' ? f : (f.title || f.name || ''));
  }
  if (processStepsMap[service.title]) {
    return processStepsMap[service.title].map(s => s.title);
  }
  return [];
};

export const createServiceGridCard = (service, options = {}) => {
    const card = document.createElement('article');
    card.className = 'service-grid-card';
    card.dataset.id = service.id;

    const overrideCarInfo = options?.overrideCarInfo || null;
    const serviceUrl = `/services/${slugify(service.segment)}/${service.slug}`;
    const featureList = getServiceFeatureList(service);
    const displayFeatures = featureList.slice(0, 3);
    const remainingCount = Math.max(0, featureList.length - 3);

    const mediaUrls = (service.galleryUrls || (Array.isArray(service.imageUrls) ? service.imageUrls : [service.imageUrls]) || []).filter(Boolean);
    const primaryUrl = mediaUrls[0] || service.imageUrl || '';
    const isVideo = primaryUrl.toLowerCase().includes('.mp4');

    let mediaHtml = '';
    if (isVideo) {
        mediaHtml = `<video class="media-img" src="${primaryUrl}" loop muted playsinline></video>`;
    } else if (primaryUrl) {
        mediaHtml = `
            <img class="media-img" src="" alt="${service.title}" loading="lazy" data-src="${primaryUrl}" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';">
            <div class="service-card-thumb-empty" style="display:none;"><i class="fas fa-car-alt"></i></div>
        `;
    } else {
        mediaHtml = `<div class="service-card-thumb-empty"><i class="fas fa-car-alt"></i></div>`;
    }

    const priceHidden = isServicePriceHidden(service);
    let priceRowHtml = '';
    if (priceHidden) {
        priceRowHtml = `<span class="service-card-price service-price-locked-text"><i class="fas fa-lock" aria-hidden="true"></i> Verify mobile for price</span>`;
    } else {
        const { price, mrp, isStartingPrice } = calculateServicePrice(service, overrideCarInfo);
        const selectedCarInfo = overrideCarInfo || (state.isLoggedIn ? state.userDetails : state.guestSelectedCar);
        const selectedVariant = selectedCarInfo?.selectedVariant;
        const serviceSegment = service.segment?.toLowerCase().trim();
        const isDynamicPriceService = ['car wash', 'car care', 'ppf ceramic graphene', 'ppf / ceramic / graphene', 'ppf / graphene / ceramic', 'ppf, ceramic & graphene'].includes(serviceSegment || '');

        if (price === 0 && isDynamicPriceService && !selectedVariant) {
            priceRowHtml = `<span class="service-card-price">Select Car for Price</span>`;
        } else if (price === 0) {
            priceRowHtml = `<span class="service-card-price">Price on request</span>`;
        } else {
            const numericPrice = price;
            const numericMrp = mrp || 0;
            const priceLabel = isStartingPrice ? 'From ' : '';
            let discount = 0;
            if (numericMrp > numericPrice) {
                discount = Math.round(((numericMrp - numericPrice) / numericMrp) * 100);
            }

            priceRowHtml = `
                <span class="service-card-price">${priceLabel}₹${numericPrice.toLocaleString('en-IN')}</span>
                ${numericMrp > numericPrice ? `<del class="service-card-mrp">₹${numericMrp.toLocaleString('en-IN')}</del>` : ''}
                ${discount > 0 ? `<span class="service-card-discount-badge">${discount}% OFF</span>` : ''}
            `;
        }
    }

    card.innerHTML = `
        <div class="service-card-top">
            <div class="service-card-left">
                <h3 class="service-card-title"><a href="${serviceUrl}" data-nav-link>${service.title}</a></h3>
                <ul class="service-feature-checklist">
                    ${displayFeatures.map(f => `
                        <li>
                            <i class="fas fa-check-circle checkmark-icon"></i>
                            <span>${f}</span>
                        </li>
                    `).join('')}
                </ul>
                ${remainingCount > 0 ? `
                    <a href="${serviceUrl}" data-nav-link class="service-more-chip">+${remainingCount} more &gt;</a>
                ` : ''}
            </div>
            <div class="service-card-thumb">
                ${mediaHtml}
            </div>
        </div>

        <div class="service-card-price-row">
            ${priceRowHtml}
        </div>

        <div class="service-card-actions">
            <a href="${serviceUrl}" data-nav-link class="service-btn-details">View Details</a>
            ${priceHidden
                ? `<button type="button" class="service-btn-book get-prices-btn" data-id="${service.id}">Get Prices</button>`
                : `<button type="button" class="service-btn-book buy-now-btn" data-id="${service.id}">Book Now</button>`}
        </div>
    `;

    const img = card.querySelector('img[data-src]');
    const video = card.querySelector('video.media-img');
    if (img && img.dataset.src) {
        setAsyncImage(img, img.dataset.src, '120px');
    } else if (video) {
        card.addEventListener('mouseenter', () => video.play().catch(() => {}));
        card.addEventListener('mouseleave', () => { video.pause(); video.currentTime = 0; });
    }

    return card;
};

export const createServiceGridCardToString = (service) => {
    const serviceUrl = `/services/${slugify(service.segment)}/${service.slug}`;
    const featureList = getServiceFeatureList(service);
    const displayFeatures = featureList.slice(0, 3);
    const remainingCount = Math.max(0, featureList.length - 3);

    const mediaUrls = (service.galleryUrls || (Array.isArray(service.imageUrls) ? service.imageUrls : [service.imageUrls]) || []).filter(Boolean);
    const primaryUrl = mediaUrls[0] || service.imageUrl || '';
    const isVideo = primaryUrl.toLowerCase().includes('.mp4');

    let mediaHtml = '';
    if (isVideo) {
        mediaHtml = `<video class="media-img" src="${primaryUrl}" loop muted playsinline></video>`;
    } else if (primaryUrl) {
        mediaHtml = `
            <img class="media-img" src="${primaryUrl}" alt="${service.title}" loading="lazy" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';">
            <div class="service-card-thumb-empty" style="display:none;"><i class="fas fa-car-alt"></i></div>
        `;
    } else {
        mediaHtml = `<div class="service-card-thumb-empty"><i class="fas fa-car-alt"></i></div>`;
    }

    const priceHidden = isServicePriceHidden(service);
    let priceRowHtml = '';
    if (priceHidden) {
        priceRowHtml = `<span class="service-card-price service-price-locked-text"><i class="fas fa-lock" aria-hidden="true"></i> Verify mobile for price</span>`;
    } else {
        const { price, mrp, isStartingPrice } = calculateServicePrice(service);
        const selectedCarInfo = state.isLoggedIn ? state.userDetails : state.guestSelectedCar;
        const selectedVariant = selectedCarInfo?.selectedVariant;
        const serviceSegment = service.segment?.toLowerCase().trim();
        const isDynamicPriceService = ['car wash', 'car care', 'ppf ceramic graphene', 'ppf / ceramic / graphene', 'ppf / graphene / ceramic', 'ppf, ceramic & graphene'].includes(serviceSegment || '');

        if (price === 0 && isDynamicPriceService && !selectedVariant) {
            priceRowHtml = `<span class="service-card-price">Select Car for Price</span>`;
        } else if (price === 0) {
            priceRowHtml = `<span class="service-card-price">Price on request</span>`;
        } else {
            const numericPrice = price;
            const numericMrp = mrp || 0;
            const priceLabel = isStartingPrice ? 'From ' : '';
            let discount = 0;
            if (numericMrp > numericPrice) {
                discount = Math.round(((numericMrp - numericPrice) / numericMrp) * 100);
            }

            priceRowHtml = `
                <span class="service-card-price">${priceLabel}₹${numericPrice.toLocaleString('en-IN')}</span>
                ${numericMrp > numericPrice ? `<del class="service-card-mrp">₹${numericMrp.toLocaleString('en-IN')}</del>` : ''}
                ${discount > 0 ? `<span class="service-card-discount-badge">${discount}% OFF</span>` : ''}
            `;
        }
    }

    return `
    <article class="service-grid-card" data-id="${service.id}">
        <div class="service-card-top">
            <div class="service-card-left">
                <h3 class="service-card-title"><a href="${serviceUrl}" data-nav-link>${service.title}</a></h3>
                <ul class="service-feature-checklist">
                    ${displayFeatures.map(f => `
                        <li>
                            <i class="fas fa-check-circle checkmark-icon"></i>
                            <span>${f}</span>
                        </li>
                    `).join('')}
                </ul>
                ${remainingCount > 0 ? `
                    <a href="${serviceUrl}" data-nav-link class="service-more-chip">+${remainingCount} more &gt;</a>
                ` : ''}
            </div>
            <div class="service-card-thumb">
                ${mediaHtml}
            </div>
        </div>

        <div class="service-card-price-row">
            ${priceRowHtml}
        </div>

        <div class="service-card-actions">
            <a href="${serviceUrl}" data-nav-link class="service-btn-details">View Details</a>
            ${priceHidden
                ? `<button type="button" class="service-btn-book get-prices-btn" data-id="${service.id}">Get Prices</button>`
                : `<button type="button" class="service-btn-book buy-now-btn" data-id="${service.id}">Book Now</button>`}
        </div>
    </article>
    `;
};

export const createTyreCardToString = (service) => {
    return createServiceGridCardToString(service); 
};

export const createTyreCard = (service) => {
    const card = document.createElement('div');
    card.className = 'tyre-card';
    card.dataset.id = service.id;

    const features = Array.isArray(service.features) ? service.features : [];
    const specs = service.specifications ? Object.entries(service.specifications) : [];
    const images = Array.isArray(service.imageUrls) ? service.imageUrls : (typeof service.imageUrls === 'string' ? [service.imageUrls] : []);
    const reviews = state.reviews.filter(r => r.serviceId === service.id);
    const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
    
    const cleanTitle = service.title;
    const serviceUrl = `/services/${slugify(service.segment)}/${service.slug}`;

    const advantageHtml = `
        <div class="tyre-service-benefits">
            <div class="benefits-header">
                <h4 class="benefits-title">Your A Big Engine Advantage</h4>
                <p class="benefits-subtitle">With Advanced Equipment, Right at Your Doorstep</p>
            </div>
            <ul class="benefits-list">
                <li><i class="fas fa-truck"></i> Doorstep Fitting</li>
                <li><i class="fas fa-tools"></i> Free Installation</li>
                <li><i class="fas fa-balance-scale"></i> Free Wheel Balancing</li>
                <li><i class="fas fa-tachometer-alt"></i> Free Pressure Check</li>
            </ul>
        </div>
    `;

    card.innerHTML = `
        <div class="tyre-card-gallery" data-current-index="0">
            <div class="main-image-container">
                <img class="main-gallery-image" src="" alt="${service.title}" loading="lazy">
                ${images.length > 1 ? `
                    <button class="carousel-btn prev" aria-label="Previous image"><i class="fas fa-chevron-left"></i></button>
                    <button class="carousel-btn next" aria-label="Next image"><i class="fas fa-chevron-right"></i></button>
                ` : ''}
            </div>
        </div>
        <div class="tyre-card-details">
            <div class="card-content">
                <h3><a href="${serviceUrl}">${cleanTitle}</a></h3>
                ${createStarRatingDisplay(avgRating, reviews.length, 'full')}
                <div class="tyre-card-tabs">
                    <button class="tab-button active" data-tab="features">Features</button>
                    <button class="tab-button" data-tab="specifications">Specifications</button>
                    <button class="tab-button" data-tab="reviews">Reviews (${reviews.length})</button>
                </div>
                <div class="tyre-card-tab-content">
                    <div class="tab-pane active" data-tab-content="features">
                        <ul class="features">
                            ${(features).map(f => `<li>${f}</li>`).join('')}
                        </ul>
                        ${advantageHtml}
                    </div>
                    <div class="tab-pane hidden" data-tab-content="specifications">
                        ${specs.map(([key, value]) => `
                            <div class="spec-row">
                                <span class="spec-key">${key}</span>
                                <span class="spec-value">${value}</span>
                            </div>
                        `).join('')}
                    </div>
                    <div class="tab-pane hidden" data-tab-content="reviews">
                        ${renderReviewsList(reviews)}
                    </div>
                </div>
            </div>
            <div class="card-footer">
                <div class="price-container">
                     ${createPriceDisplay(service).html}
                </div>
                <div class="product-actions">
                    ${isServicePriceHidden(service)
                        ? `<button type="button" class="buy-now-btn get-prices-btn" data-id="${service.id}">Get Prices</button>`
                        : `<button class="add-to-cart-btn" data-id="${service.id}">Add to Cart</button>
                           <button class="buy-now-btn" data-id="${service.id}">Buy Now</button>`}
                </div>
            </div>
        </div>
    `;

    const mainImage = card.querySelector('.main-gallery-image');
    if (images.length > 0 && mainImage) {
        setAsyncImage(mainImage, images[0]);
    } else if (mainImage) {
        mainImage.parentElement.classList.add('no-image');
    }

    if (images.length > 1) {
        const gallery = card.querySelector('.tyre-card-gallery');
        const prevBtn = gallery.querySelector('.prev');
        const nextBtn = gallery.querySelector('.next');

        const updateImage = () => {
            const currentIndex = parseInt(gallery.dataset.currentIndex, 10);
            setAsyncImage(mainImage, images[currentIndex]);
        };

        prevBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            let currentIndex = parseInt(gallery.dataset.currentIndex, 10);
            currentIndex = (currentIndex - 1 + images.length) % images.length;
            gallery.dataset.currentIndex = currentIndex;
            updateImage();
        });

        nextBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            let currentIndex = parseInt(gallery.dataset.currentIndex, 10);
            currentIndex = (currentIndex + 1) % images.length;
            gallery.dataset.currentIndex = currentIndex;
            updateImage();
        });
    }

    const tabs = card.querySelectorAll('.tab-button');
    const panes = card.querySelectorAll('.tab-pane');
    tabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            e.stopPropagation();
            const tabName = e.target.dataset.tab;
            tabs.forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');
            panes.forEach(pane => {
                pane.classList.toggle('active', pane.dataset.tabContent === tabName);
                pane.classList.toggle('hidden', pane.dataset.tabContent !== tabName);
            });
        });
    });

    return card;
};

export const createBatteryProductCardToString = (service) => {
    return `<div class="battery-product-card" data-id="${service.id}"><h3>${service.title}</h3></div>`;
};

export const createBatteryProductCard = (service) => {
    const card = document.createElement('div');
    card.className = 'battery-product-card';
    card.dataset.id = service.id;
    
    const priceInfo = createPriceDisplay(service);
    const serviceUrl = `/services/${slugify(service.segment)}/${service.slug}`;

    card.innerHTML = `
        <div class="battery-details">
            <div class="battery-header">
                <h3><a href="${serviceUrl}">${service.title}</a></h3>
            </div>
            <div class="product-info-table">
                ${(service.specifications ? Object.entries(service.specifications) : []).map(([k,v]) => `<div class="info-row"><span class="label">${k}</span><span class="value">${v}</span></div>`).join('')}
            </div>
             <div class="card-footer">
                <div class="price-container">${priceInfo.html}</div>
                <div class="product-actions">
                    ${isServicePriceHidden(service)
                        ? `<button type="button" class="buy-now-btn get-prices-btn" data-id="${service.id}">Get Prices</button>`
                        : `<button class="add-to-cart-btn" data-id="${service.id}">Add to Cart</button>
                           <button class="buy-now-btn" data-id="${service.id}">Buy Now</button>`}
                </div>
            </div>
        </div>
    `;
    return card;
};
