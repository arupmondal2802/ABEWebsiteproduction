import * as state from '../state.js';
import { escapeHtml } from '../lib/utils.js';
import { normalizeBannersList } from '../lib/bannerHelpers.js';
import { renderBreadcrumbsHtml, CAR_WASH_USP_METADATA } from '../lib/seo.js';

const DEFAULT_CAR_WASH_BANNER = {
    title: 'Doorstep Car Washing Service',
    imageUrl: 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Banners/Car%20washing%20Banner.webp',
};

export const getCarWashBanner = () => {
    const activeBanners = normalizeBannersList(state.banners || []);
    const matched = activeBanners.find((b) => {
        const link = (b.linkUrl || '').toLowerCase();
        const title = (b.title || '').toLowerCase();
        return link.includes('/services/car-wash') || title.includes('wash');
    });
    return matched || DEFAULT_CAR_WASH_BANNER;
};

const uspMetaBySlug = Object.fromEntries(CAR_WASH_USP_METADATA.map((item) => [item.slug, item]));

const USP_ITEMS = [
    {
        slug: 'we-carry-our-own-water',
        num: '01.',
        title: 'We Carry Our Own Water',
        meta: 'Onboard Purified Tank',
        description: 'Every service van carries its own filtered water reserve — zero dependency on society taps, hoses, or apartment supply.',
        svg: `
            <svg viewBox="0 0 88 64" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Onboard purified water tank for water-independent doorstep car wash">
                <title>Doorstep Car Wash Carrying Own Purified Water</title>
                <desc>Illustration of an onboard filtered water tank inside a mobile car wash van, enabling tap-free doorstep car washing.</desc>
                <rect x="14" y="10" width="42" height="44" rx="8" fill="#e0f2fe" stroke="var(--brand-primary)" stroke-width="2"/>
                <path d="M15 33C23 28 29 37 36 33C43 29 48 36 55 33V52C55 53.1 54.1 54 53 54H17C15.9 54 15 53.1 15 52V33Z" fill="#0284c7"/>
                <line x1="22" y1="20" x2="29" y2="20" stroke="var(--brand-primary)" stroke-width="2" stroke-linecap="round"/>
                <line x1="22" y1="27" x2="27" y2="27" stroke="var(--brand-primary)" stroke-width="2" stroke-linecap="round"/>
                <path d="M68 18C68 18 60 28 60 34C60 38.4 63.6 42 68 42C72.4 42 76 38.4 76 34C76 28 68 18 68 18Z" fill="#38bdf8" stroke="var(--brand-primary)" stroke-width="1.8"/>
                <path d="M65 34C65 36 66.5 37.5 68 38" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>
            </svg>
        `,
    },
    {
        slug: 'own-electricity-and-power',
        num: '02.',
        title: 'Own Electricity & Power',
        meta: 'Self-Powered Mobile Rig',
        description: 'Built-in inverter power runs commercial washers and vacuums seamlessly in open lots, driveways, or roadside bays.',
        svg: `
            <svg viewBox="0 0 88 64" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Onboard inverter electricity system powering mobile pressure washers and vacuums">
                <title>Self-Powered Mobile Car Wash Electricity</title>
                <desc>Illustration of an onboard inverter power unit supplying electricity for doorstep pressure washing and vacuuming.</desc>
                <rect x="16" y="14" width="44" height="38" rx="8" fill="var(--bg-tertiary)" stroke="var(--brand-primary)" stroke-width="2"/>
                <rect x="26" y="8" width="24" height="6" rx="2" fill="var(--brand-primary)"/>
                <path d="M40 21L30 35H38L35 46L48 31H39L40 21Z" fill="var(--brand-accent)" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/>
                <path d="M60 34H69C72.3 34 75 31.3 75 28V20" stroke="var(--brand-primary)" stroke-width="2.2" stroke-linecap="round"/>
                <rect x="70" y="14" width="10" height="8" rx="2" fill="var(--brand-primary)"/>
            </svg>
        `,
    },
    {
        slug: 'ph-neutral-snow-foam-wash',
        num: '03.',
        title: 'pH-Neutral Snow Foam Wash',
        meta: 'pH 7.0 Balanced Formula',
        description: 'Rich lubricating foam encapsulates dust and lifts road film cleanly without stripping factory clear coat, wax, or ceramic layers.',
        svg: `
            <svg viewBox="0 0 88 64" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="pH-neutral foam wash pH 7.0 formula safe for ceramic coating and clear coat">
                <title>pH-Neutral Foam Wash Safe for Car Paint</title>
                <desc>Illustration of pH 7.0 balanced snow foam bubbles used for scratch-free, ceramic-safe doorstep car washing.</desc>
                <circle cx="34" cy="34" r="14" fill="#ffffff" stroke="#38bdf8" stroke-width="2"/>
                <circle cx="50" cy="30" r="15" fill="#ffffff" stroke="#38bdf8" stroke-width="2"/>
                <circle cx="42" cy="40" r="13" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.8"/>
                <circle cx="62" cy="42" r="9" fill="#ffffff" stroke="#38bdf8" stroke-width="1.8"/>
                <text x="42" y="38" text-anchor="middle" font-size="11" font-weight="800" fill="var(--brand-primary)">pH 7</text>
                <circle cx="20" cy="20" r="3.5" fill="#bae6fd"/>
                <circle cx="68" cy="20" r="3" fill="var(--brand-accent)"/>
            </svg>
        `,
    },
    {
        slug: 'branded-paint-safe-products',
        num: '04.',
        title: 'Branded Paint-Safe Products',
        meta: 'Zero Harsh Detergents',
        description: 'Genuine automotive-grade shampoos, trim conditioners, and fresh color-coded microfiber towels prevent swirl marks and fade.',
        svg: `
            <svg viewBox="0 0 88 64" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Doorstep paint safety guarantee with branded car shampoos and protective shield">
                <title>Doorstep Paint Safety and Branded Products</title>
                <desc>Illustration of a branded automotive shampoo bottle and verified shield representing swirl-free doorstep paint safety.</desc>
                <rect x="16" y="20" width="22" height="34" rx="4" fill="var(--brand-primary)"/>
                <rect x="22" y="12" width="10" height="8" rx="2" fill="var(--brand-accent)"/>
                <rect x="20" y="29" width="14" height="14" rx="2" fill="#ffffff" fill-opacity="0.9"/>
                <path d="M48 16L68 23V35C68 45 59.5 52 48 56C36.5 52 28 45 28 35V23L48 16Z" fill="var(--bg-secondary)" stroke="var(--brand-primary)" stroke-width="2" transform="translate(8 0)"/>
                <path d="M49 36L54 41L64 30" stroke="#16a34a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
        `,
    },
    {
        slug: 'doorstep-car-wash-delivery',
        num: '05.',
        title: '100% Doorstep Delivery',
        meta: 'Home or Office Parking',
        description: 'No waiting in service queues or driving across town — our uniformed team arrives on schedule right where your car is parked.',
        svg: `
            <svg viewBox="0 0 88 64" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="100% doorstep car wash delivery at home or office parking in Krishnanagar and Nadia">
                <title>100% Doorstep Car Wash Delivery</title>
                <desc>Illustration of a car parked at home receiving mobile doorstep car washing service on schedule.</desc>
                <path d="M18 32L44 13L70 32" stroke="var(--brand-primary)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M24 28V52H64V28" fill="var(--bg-tertiary)" stroke="var(--border-primary)" stroke-width="1.8"/>
                <rect x="33" y="34" width="28" height="15" rx="4" fill="var(--brand-primary)"/>
                <circle cx="40" cy="50" r="4.5" fill="#1e293b" stroke="#ffffff" stroke-width="1.5"/>
                <circle cx="54" cy="50" r="4.5" fill="#1e293b" stroke="#ffffff" stroke-width="1.5"/>
                <circle cx="67" cy="18" r="6" fill="var(--brand-accent)"/>
            </svg>
        `,
    },
    {
        slug: 'high-pressure-core-underbody-cleaning',
        num: '06.',
        title: 'High-Pressure Core & Underbody',
        meta: 'Deep Chassis & Wheel Flush',
        description: 'Pressurized nozzle jets blast packed mud, grease, and road grime out of wheel arches, core exterior seams, and the underbody.',
        svg: `
            <svg viewBox="0 0 88 64" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="High-pressure core exterior and underbody chassis car wash cleaning">
                <title>High-Pressure Core and Underbody Wash</title>
                <desc>Illustration of pressurized water jets cleaning vehicle wheel arches, chassis, and underbody components.</desc>
                <path d="M16 32C16 27 21 24 28 24L38 15H60L68 24C73 25 76 28 76 32V38H16V32Z" fill="var(--brand-primary)"/>
                <circle cx="29" cy="39" r="6.5" fill="#1e293b" stroke="#ffffff" stroke-width="1.8"/>
                <circle cx="63" cy="39" r="6.5" fill="#1e293b" stroke="#ffffff" stroke-width="1.8"/>
                <path d="M22 54L36 42" stroke="#0284c7" stroke-width="2.4" stroke-linecap="round"/>
                <path d="M44 55L44 41" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round"/>
                <path d="M66 54L52 42" stroke="#0284c7" stroke-width="2.4" stroke-linecap="round"/>
                <rect x="38" y="52" width="12" height="5" rx="2.5" fill="var(--brand-accent)"/>
            </svg>
        `,
    },
];

export const renderCarWashShowcaseHTML = () => {
    const banner = getCarWashBanner();

    return `
    ${renderBreadcrumbsHtml([
        { name: 'Home', path: '/' },
        { name: 'Services', path: '/services' },
        { name: 'Car Wash', path: '/services/car-wash' },
    ])}
    <h1>Doorstep Car Wash &amp; Foam Cleaning in Krishnanagar &amp; Nadia</h1>
    <section class="cw-showcase-wrap" aria-label="Doorstep Car Wash Banner and Guarantees">
        <div class="cw-top-banner" id="cw-top-banner" role="button" tabindex="0" aria-label="${escapeHtml(banner.title || 'Car Washing Banner')} — view packages">
            <img
                src="${escapeHtml(banner.imageUrl)}"
                alt="${escapeHtml(banner.title || 'Car Washing Service')}"
                class="cw-top-banner-img"
                referrerpolicy="no-referrer"
            >
        </div>

        <div class="cw-usp-section" itemscope itemtype="https://schema.org/OfferCatalog">
            <meta itemprop="name" content="Doorstep Car Wash Capabilities &amp; Guarantees">
            <div class="cw-usp-section-head">
                <h2>Why Choose Our Doorstep Wash</h2>
                <p>Complete commercial-grade wash equipment and paint-safe detailing essentials brought straight to your parking spot.</p>
            </div>
            <div class="cw-usp-grid">
                ${USP_ITEMS.map((item) => {
                    const seoMeta = uspMetaBySlug[item.slug] || {};
                    return `
                    <article
                        id="${escapeHtml(item.slug)}"
                        class="cw-usp-card"
                        itemprop="itemListElement"
                        itemscope
                        itemtype="https://schema.org/Service"
                        data-usp-slug="${escapeHtml(item.slug)}"
                        aria-label="${escapeHtml(seoMeta.seoLabel || item.title)}"
                    >
                        <meta itemprop="serviceType" content="${escapeHtml(seoMeta.serviceType || item.meta)}">
                        <meta itemprop="alternateName" content="${escapeHtml(seoMeta.seoLabel || item.title)}">
                        <meta itemprop="keywords" content="${escapeHtml(seoMeta.keywords || item.meta)}">
                        <meta itemprop="disambiguatingDescription" content="${escapeHtml(seoMeta.schemaDescription || item.description)}">
                        <meta itemprop="additionalType" content="https://schema.org/AutoWash">
                        <meta itemprop="areaServed" content="Krishnanagar, Ranaghat, Santipur, Kalyani, Nabadwip, Chakdaha, Tehatta, Karimpur, Baharampur, Nadia, West Bengal">
                        <link itemprop="url" href="https://abigengine.com/services/car-wash#${escapeHtml(item.slug)}">
                        <div class="cw-usp-card-top">
                            <div class="cw-usp-graphic">${item.svg}</div>
                            <span class="cw-usp-index" aria-hidden="true">${item.num}</span>
                        </div>
                        <h3 itemprop="name">${item.title}</h3>
                        <p class="cw-usp-meta" itemprop="category">${item.meta}</p>
                        <p class="cw-usp-desc" itemprop="description">${item.description}</p>
                    </article>
                `;
                }).join('')}
            </div>
        </div>
    </section>
    `;
};
