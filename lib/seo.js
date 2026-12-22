// lib/seo.js
// Pure isomorphic SEO registry, schema builders, local area definitions, and HTML helpers.
// Safe in Browser, Express SSR, Vite dev middleware, and Cloudflare Workers (zero DOM dependency).

export const SITE_URL = 'https://abigengine.com';
export const BRAND_NAME = 'A Big Engine';
export const DEFAULT_OG_IMAGE = 'https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/logo/bigengine%203.png';
export const BRAND_PHONE = '+919403893552';
export const BRAND_EMAIL = 'support@abigengine.com';

export const escapeSeoHtml = (value) => {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

export const normalizeMetaText = (value) =>
    String(value || '')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();

export const clampMetaDescription = (text, maxLen = 158) => {
    const clean = normalizeMetaText(text);
    if (!clean || clean.length <= maxLen) return clean;

    // Prefer trimming cleanly at an earlier sentence break if still substantial
    const windowStr = clean.slice(0, maxLen - 1);
    const lastPeriod = Math.max(windowStr.lastIndexOf('. '), windowStr.lastIndexOf('! '));
    if (lastPeriod >= 105) {
        return clean.slice(0, lastPeriod + 1).trim();
    }

    const lastSpace = windowStr.lastIndexOf(' ');
    const cut = lastSpace >= 80 ? windowStr.slice(0, lastSpace) : windowStr;
    return `${cut.replace(/[,:;.\-–—]+$/, '').trim()}...`;
};

const seoSlugify = (text) => {
    if (typeof text !== 'string') return '';
    return text
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^\w-]+/g, '')
        .replace(/--+/g, '-');
};

const seoSlugToTitle = (slug) => {
    if (typeof slug !== 'string') return '';
    return slug
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
};

export const SERVICE_AREAS = [
    {
        slug: 'krishnanagar',
        name: 'Krishnanagar',
        district: 'Nadia',
        state: 'West Bengal',
        pincodes: ['741101', '741102', '741103'],
        arrivalWindow: '30–45 mins',
        hubLabel: 'Krishnanagar Primary Hub',
        lat: 23.4063,
        lon: 88.5022,
        corridors: 'Station Road, Nediar Para, Ghurni, Shaktinagar, Gobindapur, NH-12 Bypass & Palpara',
        intro: 'Our flagship doorstep mobile workshop covers every residential colony, apartment parking bay, and commercial lane across Krishnanagar with zero convenience fee inside core city limits.',
        highlights: [
            'Mobile wash vans carrying onboard purified water & inverter power',
            'Zero water or electricity required from your home or apartment',
            'Same-day doorstep periodic servicing, tyre fitting & battery jumpstart',
        ],
    },
    {
        slug: 'ranaghat',
        name: 'Ranaghat',
        district: 'Nadia',
        state: 'West Bengal',
        pincodes: ['741201', '741202'],
        arrivalWindow: '45–60 mins',
        hubLabel: 'Nadia South Corridor',
        lat: 23.1773,
        lon: 88.5677,
        corridors: 'Ranaghat Junction, Subhas Avenue, Cooper\'s Camp, Habibpur, Anulia & NH-12',
        intro: 'Skip crowded highway garages in Ranaghat. A Big Engine sends self-contained wash & maintenance teams straight to your driveway or office parking.',
        highlights: [
            'pH-neutral snow foam & high-pressure underbody mud flush',
            'Doorstep car battery health testing & warranty battery replacement',
            'On-site tyre replacement & puncture care across Ranaghat & Habibpur',
        ],
    },
    {
        slug: 'santipur',
        name: 'Santipur',
        district: 'Nadia',
        state: 'West Bengal',
        pincodes: ['741404'],
        arrivalWindow: '40–55 mins',
        hubLabel: 'Krishnanagar–Santipur Corridor',
        lat: 23.2528,
        lon: 88.4366,
        corridors: 'Santipur Station Road, Phulia, Babla, Sutragarh, Gobindapur & NH-12 Stretch',
        intro: 'Full-service doorstep car wash, interior sanitization, ceramic polishing, and periodic mechanical care across Santipur and Phulia.',
        highlights: [
            'Brand-safe microfiber & paint-safe shampoos for daily & luxury cars',
            'Engine bay degreasing, interior shampoo & odour removal at home',
            'Transparent upfront inspection before denting, painting, or repair',
        ],
    },
    {
        slug: 'kalyani',
        name: 'Kalyani',
        district: 'Nadia',
        state: 'West Bengal',
        pincodes: ['741235', '741245'],
        arrivalWindow: '60–75 mins',
        hubLabel: 'Kalyani Expressway & Nadia South',
        lat: 22.9751,
        lon: 88.4345,
        corridors: 'A-Block, B-Block, C-Block, Central Park, Kalyani University, AIIMS Kalyani & Kalyani Expressway',
        intro: 'Built for Kalyani\'s planned residential blocks, campus housing, and apartment complexes—our vans bring their own water and electricity so society rules are never an issue.',
        highlights: [
            'Zero tap or society socket needed inside Kalyani A/B/C/D Blocks',
            '9H ceramic coating, swirl mark removal & machine polishing at doorstep',
            'Scheduled oil change, filter checkups & roadside battery jumpstart',
        ],
    },
    {
        slug: 'nabadwip',
        name: 'Nabadwip',
        district: 'Nadia',
        state: 'West Bengal',
        pincodes: ['741302'],
        arrivalWindow: '45–60 mins',
        hubLabel: 'Krishnanagar–Nabadwip Route',
        lat: 23.4068,
        lon: 88.3666,
        corridors: 'Nabadwip Dham, Poramatala, Swarupganj, Mayapur Road & Gouranga Bridge Approach',
        intro: 'Reliable doorstep car washing, detailing, battery jumpstarts, and tyre care delivered across Nabadwip and Mayapur connecting roads.',
        highlights: [
            'High-pressure underchassis cleaning to prevent river-road mud rust',
            'Rapid emergency jumpstart & battery swap for stranded vehicles',
            'Complete interior vacuuming and UV dashboard protection at your gate',
        ],
    },
    {
        slug: 'chakdaha',
        name: 'Chakdaha',
        district: 'Nadia',
        state: 'West Bengal',
        pincodes: ['741222'],
        arrivalWindow: '50–65 mins',
        hubLabel: 'NH-12 Nadia Central',
        lat: 23.0762,
        lon: 88.5186,
        corridors: 'Chakdaha Station Road, Lalpur, Silinda, Hingnara & NH-12 Highway Corridor',
        intro: 'From quick exterior foam washes to periodic car servicing and tyre replacement, book certified doorstep technicians anywhere in Chakdaha.',
        highlights: [
            'Highway-ready multi-point checkups, brake inspection & fluid top-ups',
            'Doorstep alloy cleaning, tar & bug removal after NH-12 drives',
            'Same-day slot booking with live technician dispatch updates',
        ],
    },
    {
        slug: 'tehatta',
        name: 'Tehatta',
        district: 'Nadia',
        state: 'West Bengal',
        pincodes: ['741160'],
        arrivalWindow: '55–75 mins',
        hubLabel: 'Nadia North Corridor',
        lat: 23.7224,
        lon: 88.5326,
        corridors: 'Tehatta Bazar, Betai, Shyamnagar, Palashipara Road & Krishnanagar–Karimpur Highway',
        intro: 'Bringing showroom-grade car washing, underbody cleaning, periodic maintenance, and emergency battery support directly to homes across Tehatta.',
        highlights: [
            'Deep wheel-arch and chassis mud cleaning for rural & highway routes',
            'Genuine spare filters, engine oils, and branded car care products',
            'Free doorstep inspection estimate for denting & colour-matched painting',
        ],
    },
    {
        slug: 'karimpur',
        name: 'Karimpur',
        district: 'Nadia',
        state: 'West Bengal',
        pincodes: ['741152'],
        arrivalWindow: '65–90 mins',
        hubLabel: 'Nadia North Extended Hub',
        lat: 23.9726,
        lon: 88.6188,
        corridors: 'Karimpur Bazar, Shikarpur, Natidanga, Murutia & State Highway 11',
        intro: 'Scheduled doorstep car care, deep foam washes, dent & paint assessment, and battery replacement available across Karimpur and nearby localities.',
        highlights: [
            'Self-contained water & power setup ideal for independent homes & farms',
            'Thorough cabin sanitization, AC vent cleaning & seat shampooing',
            'Verified technicians for Maruti, Hyundai, Tata, Mahindra & premium cars',
        ],
    },
    {
        slug: 'baharampur',
        name: 'Baharampur',
        district: 'Murshidabad',
        state: 'West Bengal',
        pincodes: ['742101', '742102'],
        arrivalWindow: '75–95 mins',
        hubLabel: 'Murshidabad–Nadia Corridor',
        lat: 24.0988,
        lon: 88.2679,
        corridors: 'Khagra, Gorabazar, Berhampore Court, Cossimbazar, Panchanantala & NH-12',
        intro: 'Expanding doorstep car detailing, ceramic coating, denting & painting pickup, and scheduled car servicing across Baharampur and neighboring Murshidabad corridors.',
        highlights: [
            'Doorstep ceramic coating, paint correction & showroom gloss packages',
            'Denting, scratch repair & colour-matched panel painting estimates',
            'Dedicated booking support for residential complexes & fleet vehicles',
        ],
    },
];

export const CAR_WASH_USP_METADATA = [
    {
        slug: 'we-carry-our-own-water',
        title: 'We Carry Our Own Water',
        serviceType: 'Water-Independent Mobile Car Wash',
        seoLabel: 'Doorstep Car Wash Carrying Own Purified Water Tank in Krishnanagar & Nadia',
        keywords:
            'doorstep car wash with own water, onboard purified water tank, apartment car wash without tap, mobile car wash Krishnanagar, Nadia car wash',
        schemaDescription:
            'Self-contained mobile car wash vans arrive with a dedicated onboard filtered water tank in Krishnanagar & Nadia, requiring zero tap or building water connection.',
    },
    {
        slug: 'own-electricity-and-power',
        title: 'Own Electricity & Power',
        serviceType: 'Self-Powered Mobile Car Detailing Rig',
        seoLabel: 'Self-Powered Doorstep Car Wash with Onboard Inverter Electricity',
        keywords:
            'self-powered mobile car wash, onboard inverter electricity car wash, car wash without power socket, driveway foam wash Krishnanagar, Nadia',
        schemaDescription:
            'Onboard heavy-duty inverter power runs commercial high-pressure washers and interior vacuum cleaners seamlessly in driveways, society basements, or open parking.',
    },
    {
        slug: 'ph-neutral-snow-foam-wash',
        title: 'pH-Neutral Snow Foam Wash',
        serviceType: 'pH-Neutral Foam Wash & Clear-Coat Safe Cleaning',
        seoLabel: 'pH-Neutral Foam Wash Safe for Ceramic Coating & Factory Paint',
        keywords:
            'pH-neutral foam wash, pH 7.0 snow foam car wash, ceramic coating safe foam wash, swirl-free foam car wash Krishnanagar, paint-safe snow foam Nadia',
        schemaDescription:
            'Thick pH-neutral foam wash (pH 7.0) loosens bonded dust and road grime safely without stripping wax, PPF, or 9H ceramic coatings across Krishnanagar & Nadia.',
    },
    {
        slug: 'branded-paint-safe-products',
        title: 'Branded Paint-Safe Products',
        serviceType: 'Doorstep Paint Safety & Microfiber Detailing Care',
        seoLabel: 'Doorstep Paint Safety with Branded Automotive Shampoos & Microfibers',
        keywords:
            'doorstep paint safety, branded car wash shampoo, zero caustic detergent wash, color-coded microfiber towels, anti-swirl car wash Krishnanagar, paint protection',
        schemaDescription:
            'Dedicated doorstep paint safety using genuine branded automotive shampoos, zero harsh caustic detergents, and fresh color-coded microfiber towels to prevent swirl marks.',
    },
    {
        slug: 'doorstep-car-wash-delivery',
        title: '100% Doorstep Delivery',
        serviceType: 'Home & Office Doorstep Car Wash Service',
        seoLabel: '100% Doorstep Car Wash Delivery at Home or Office Parking in Krishnanagar & Nadia',
        keywords:
            '100% doorstep car wash, doorstep car wash in Krishnanagar, home parking foam car wash, office car cleaning service Nadia, mobile car wash Ranaghat Kalyani',
        schemaDescription:
            'Zero garage queues or pick-up delays — uniformed A Big Engine technicians perform complete doorstep car washing right at your home driveway or office parking bay.',
    },
    {
        slug: 'high-pressure-core-underbody-cleaning',
        title: 'High-Pressure Core & Underbody',
        serviceType: 'High-Pressure Core Exterior & Underbody Mud Flush',
        seoLabel: 'High-Pressure Core & Underbody Deep Chassis Car Wash in Krishnanagar & Nadia',
        keywords:
            'high-pressure core underbody wash, wheel arch mud cleaning, chassis rust prevention wash, deep underbody car wash Krishnanagar, underchassis jet flush Nadia',
        schemaDescription:
            'Precision high-pressure jet nozzles flush out caked monsoon mud, grease, and corrosive grime from wheel wells, core body seams, and vehicle underbody chassis.',
    },
];

export const CATEGORY_FAQS = {
    home: [
        {
            q: 'Do I need to provide water or electricity for doorstep car washing?',
            a: 'No. Every A Big Engine mobile wash van carries its own purified onboard water tank and inverter power supply, so we can wash and detail your car in apartment basements, office lots, or roadside parking.',
        },
        {
            q: 'Which areas does A Big Engine currently serve?',
            a: 'We serve Krishnanagar (741101) and nearby towns across Nadia & West Bengal including Ranaghat, Santipur, Kalyani, Nabadwip, Chakdaha, Tehatta, Karimpur, and Baharampur corridors.',
        },
        {
            q: 'Is pH-neutral snow foam safe for new or ceramic-coated cars?',
            a: 'Yes. We strictly use pH 7.0 balanced automotive shampoos and clean color-coded microfiber towels with zero harsh caustic detergents, protecting clear coat, wax, and ceramic layers.',
        },
        {
            q: 'How do I check exact pricing for my car model?',
            a: 'Select your car brand, model, and variant or click "Get Prices" on any service card to unlock transparent vehicle-specific pricing and book your preferred doorstep slot.',
        },
    ],
    'car-wash': [
        {
            q: 'Do you carry your own water and electricity for doorstep car wash?',
            a: 'Yes! Our mobile detailing vans arrive fully equipped with an onboard filtered water reserve and built-in inverter power—zero tap or electrical socket needed from your home or society.',
        },
        {
            q: 'What is included in your core and underbody high-pressure cleaning?',
            a: 'Packages from CoreCare Wash upward include pressurized jet flushing for wheel arches, chassis seams, and underbody mud/grease alongside exterior snow foam, interior vacuuming, and dashboard UV dressing.',
        },
        {
            q: 'Are your car wash chemicals safe for matte, PPF, or ceramic coatings?',
            a: 'Yes. We use pH-neutral automotive snow foam and branded paint-safe conditioners that encapsulate dirt cleanly without stripping wax, sealants, or ceramic coatings.',
        },
        {
            q: 'How long does a doorstep car wash take?',
            a: 'Depending on the package—from Daily Spark to Deluxe Spa or 360° Car Care—a doorstep wash takes between 45 minutes and 2.5 hours right at your parking bay.',
        },
    ],
    servicing: [
        {
            q: 'What is the recommended periodic car service interval in kilometers or months?',
            a: 'For most petrol, CNG, and diesel cars running full-synthetic engine oil, periodic car servicing is recommended every 10,000 km or 12 months (whichever comes first). If you regularly drive in heavy traffic, dusty local roads, or short stop-and-go trips around Krishnanagar and Nadia, checking engine oil and filters every 6 months or 5,000–7,500 km helps preserve engine life and fuel mileage.',
        },
        {
            q: 'How does doorstep car servicing and support work at my home or office?',
            a: 'Certified A Big Engine mechanics arrive directly at your home driveway or office parking across Krishnanagar, Ranaghat, Santipur, Kalyani, and Nadia with portable safety stands, spill-free oil drain pans, diagnostic tools, and OEM filters. A full service takes roughly 60–90 minutes on site, and our team provides transparent inspection feedback plus follow-up doorstep support if you ever need post-service assistance.',
        },
        {
            q: 'What does doorstep periodic car servicing include?',
            a: 'Our Standard and Comprehensive Servicing packages cover engine oil replacement, oil/air/cabin filter servicing, coolant & brake fluid top-ups, spark plug checks, brake cleaning, and a 40-to-60-point diagnostic inspection.',
        },
        {
            q: 'Which car brands do A Big Engine mechanics service?',
            a: 'Our certified technicians service Maruti Suzuki, Hyundai, Tata, Mahindra, Honda, Toyota, Kia, Volkswagen, Skoda, Renault, MG, and luxury vehicles across Krishnanagar and Nadia.',
        },
        {
            q: 'Do you use genuine engine oils and OEM-grade spare parts?',
            a: 'Yes. We strictly install manufacturer-recommended oil grades (mineral, semi-synthetic, or full synthetic) and verified OEM/OES oil, air, and cabin filters with transparent inspection.',
        },
        {
            q: 'Should I book a servicing checkup before a long highway drive?',
            a: 'Yes. Before long trips on NH-12 or interstate highways, a doorstep multi-point inspection verifies coolant level, brake pad thickness, battery charging health, and AC cooling to prevent unexpected roadside breakdowns.',
        },
    ],
    'car-care': [
        {
            q: 'Can 9H ceramic coating and machine polishing be done at my home?',
            a: 'Yes. Our detailing team brings rotary/DA polishers, paint-correction compounds, and ceramic applicators directly to covered residential or office parking bays.',
        },
        {
            q: 'What is the difference between exterior polishing and ceramic coating?',
            a: 'Machine rubbing and polishing removes oxidation, light scratches, and swirl marks to restore gloss, while 9H ceramic coating bonds a long-term hydrophobic layer protecting paint against UV rays, bird droppings, and hard water.',
        },
        {
            q: 'Does deep interior cleaning remove tough seat stains and bad odour?',
            a: 'Yes. Deep Interior Cleaning includes intensive seat and carpet shampooing, AC vent sanitization, dashboard dressing, and anti-bacterial odour neutralization.',
        },
    ],
    'ppf-ceramic-graphene': [
        {
            q: 'Should I choose TPU PPF, 10H Graphene, or 9H Ceramic Coating for my car?',
            a: 'Choose TPU Paint Protection Film (190–215+ microns) when you want physical defense against highway stone chips, gravel scratches, and parking scuffs with heat-activated self-healing. Choose 10H Graphene or 9H Ceramic Coating if your main goal is deep mirror gloss, UV rejection, easier washing, and strong resistance against monsoon water spotting and bird droppings.',
        },
        {
            q: 'Can I combine TPU PPF on high-impact panels with Ceramic or Graphene on the rest of the body?',
            a: 'Yes. Many SUV and sedan owners across Krishnanagar and Nadia protect the front bumper, bonnet, fenders, and side mirrors with self-healing TPU PPF while sealing the roof, doors, and rear panels with 9H Ceramic or 10H Graphene for a balanced budget.',
        },
        {
            q: 'Does self-healing TPU PPF turn yellow over time in West Bengal summers?',
            a: 'No. We use optically clear aliphatic TPU films engineered with UV stabilizers and hydrophobic topcoats, backed against premature yellowing, cracking, or bubbling.',
        },
        {
            q: 'Why is multi-stage paint correction performed before applying ceramic coating or PPF?',
            a: 'Ceramic, graphene, and clear TPU lock in the surface beneath them. Performing ultrasonic paint depth checks and swirl-removal machine polishing beforehand ensures maximum optical clarity and strong chemical or adhesive bonding.',
        },
        {
            q: 'Do PPF, Ceramic, or Graphene services require a minimum ₹1,499 cart value?',
            a: 'No. Just like our Washing & Detailing and Detailing & Paint Correction categories, PPF, Ceramic & Graphene services have zero minimum cart cap.',
        },
        {
            q: 'How long does TPU PPF, 10H Graphene, or 9H Ceramic Coating installation take?',
            a: '9H Ceramic and 10H Graphene coatings typically take 1 to 2 days including multi-stage paint correction and controlled infrared curing. Front-impact or partial TPU PPF takes 1 to 2 days, while full-body gloss or stealth matte TPU PPF requires 2 to 4 days inside our dust-controlled plotter bay.',
        },
        {
            q: 'How is pricing calculated for Hatchback, Sedan, and SUV sizes?',
            a: 'Film footage, coating volume, and paint-correction hours scale directly with panel surface area. Select your car from the header car selector or switch between Hatchback, Sedan, and SUV in our live quote estimator to recalculate instant package pricing for your vehicle.',
        },
        {
            q: 'What warranty and aftercare are included after coating or PPF installation?',
            a: 'Depending on the selected tier, installations carry 2-to-10-year warranty coverage against premature yellowing, cracking, peeling, or loss of gloss when maintained with pH-neutral washes. We recommend waiting 7 days before the first wash and avoiding harsh caustic detergents or abrasive rubbing.',
        },
    ],
    'denting-painting': [
        {
            q: 'Is denting and painting done at my doorstep or via pickup & drop?',
            a: 'Currently, our Denting & Painting service is provided via convenient doorstep pickup & drop to our dedicated paint booth & bodyshop for dust-free, factory-grade finishing—not on-site at your parking spot yet. Full on-site doorstep denting & painting will be launched in the near future.',
        },
        {
            q: 'How does denting and painting pickup & estimation work?',
            a: 'Request a free estimate or select a denting & painting service—our specialist assesses your panel damage, confirms exact colour-code matching and an upfront quote, and schedules doorstep pickup & drop back to your home.',
        },
        {
            q: 'Do you match the original factory paint colour?',
            a: 'Yes. We use OEM paint shade codes and multi-layer primer, basecoat, and clear-coat finishing inside a controlled booth so repaired bumpers, doors, and fenders blend seamlessly with original body panels.',
        },
        {
            q: 'Can minor bumper dents and scratches be repaired without replacing the whole panel?',
            a: 'In most cases, yes. Our technicians assess whether precision dent pulling and spot panel painting can restore the bumper or door cleanly at much lower cost than full replacement.',
        },
    ],
    'tyre-replacement': [
        {
            q: 'What is the recommended car tyre pressure (PSI), and do you calibrate it?',
            a: 'Most hatchbacks and sedans perform best between 30–33 PSI, while compact SUVs and MPVs typically require 32–36 PSI when cold (always confirm on your driver-door placard or fuel flap). Over- or under-inflated tyres wear unevenly and hurt braking distance, so every A Big Engine doorstep tyre installation includes precise digital PSI air pressure calibration.',
        },
        {
            q: 'How does doorstep tyre replacement and support work in Krishnanagar & Nadia?',
            a: 'Our mobile tyre support technicians bring your selected OEM-size tyres directly to your home, office parking, or roadside spot across Krishnanagar, Ranaghat, Santipur, Kalyani, and Nadia—typically arriving in 45–60 minutes within core hubs. We handle safe lifting, old tyre removal, tubeless valve checks, new tyre mounting, balancing check, and PSI calibration on site.',
        },
        {
            q: 'How do I know which tyre size fits my car?',
            a: 'Use the "Select Your Car" picker at the top of the page—we automatically match your vehicle\'s OEM front and rear tyre width, profile, and rim radius (such as 165/80 R14 or 195/55 R16), or you can filter by tyre brand and exact dimensions.',
        },
        {
            q: 'When should I replace my car tyres for safety?',
            a: 'Replace your car tyres when tread depth reaches 1.6–2.0 mm (level with the tread wear indicator bars), if you spot sidewall bulges, deep cuts, or dry-rot cracking, or once the rubber is 5–6 years old.',
        },
        {
            q: 'Is tyre fitting included with doorstep tyre replacement?',
            a: 'Yes. Every tyre order includes doorstep delivery, old-tyre removal, new tubeless tyre installation, wheel balancing check, and accurate air pressure calibration with zero garage waiting.',
        },
        {
            q: 'Do you offer bulk discounts for 3 or 4 tyres, and are tyres covered under warranty?',
            a: 'Yes. All genuine branded tyres carry official manufacturer warranty coverage, and ordering 3 or more tyres automatically applies a doorstep delivery discount in your cart outside Krishnanagar 741101.',
        },
    ],
    'battery-replacement': [
        {
            q: 'How fast can you reach me for a dead battery jumpstart or swap?',
            a: 'Within Krishnanagar and nearby Nadia corridors, our battery support team typically arrives within 30–60 minutes for emergency jumpstarts, alternator voltage testing, and new battery installation.',
        },
        {
            q: 'Do new car batteries come with manufacturer warranty?',
            a: 'Yes. All certified automotive batteries come with official manufacturer warranty cards and complimentary doorstep health check & terminal cleaning.',
        },
        {
            q: 'Will you test my alternator before replacing the battery?',
            a: 'Always. Our technicians test battery load and charging health first so you only replace the battery if it actually needs replacement.',
        },
    ],
};

export const PRIVATE_NOINDEX_PREFIXES = [
    '/admin',
    '/my-order',
    '/my-orders-list',
    '/order-details',
    '/payment-method',
    '/order-confirmation',
    '/my-cars',
    '/car-detail',
];

export const isPrivateNoIndexPath = (pathname = '/') => {
    const clean = String(pathname || '/').split('?')[0].toLowerCase();
    return PRIVATE_NOINDEX_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
};

export const buildAreaServedSchema = () =>
    [
        ...SERVICE_AREAS.map((area) => ({
            '@type': 'City',
            name: area.name,
            ...(area.slug === 'krishnanagar'
                ? { sameAs: 'https://en.wikipedia.org/wiki/Krishnanagar,_West_Bengal' }
                : {}),
        })),
        { '@type': 'AdministrativeArea', name: 'Nadia' },
        { '@type': 'AdministrativeArea', name: 'Murshidabad' },
        { '@type': 'AdministrativeArea', name: 'West Bengal' },
    ];

export const buildLocalBusinessSchema = (siteOrigin = SITE_URL) => ({
    '@type': ['LocalBusiness', 'AutoRepair'],
    '@id': `${siteOrigin}/#localbusiness`,
    name: BRAND_NAME,
    alternateName: 'A Big Engine Doorstep Car Care',
    legalName: BRAND_NAME,
    url: `${siteOrigin}/`,
    logo: DEFAULT_OG_IMAGE,
    image: DEFAULT_OG_IMAGE,
    description:
        'A Big Engine provides doorstep car wash, detailing, periodic car servicing, denting & painting, tyre replacement, and battery installation across Krishnanagar, Ranaghat, Santipur, Kalyani, Nabadwip, Chakdaha, Tehatta, Karimpur, and Nadia, West Bengal.',
    telephone: BRAND_PHONE,
    email: BRAND_EMAIL,
    priceRange: '₹₹',
    currenciesAccepted: 'INR',
    paymentAccepted: 'Cash, Credit Card, Debit Card, UPI, Net Banking, Razorpay',
    address: {
        '@type': 'PostalAddress',
        streetAddress: 'Krishnanagar',
        addressLocality: 'Krishnanagar',
        addressRegion: 'West Bengal',
        postalCode: '741101',
        addressCountry: 'IN',
    },
    geo: {
        '@type': 'GeoCoordinates',
        latitude: 23.4063,
        longitude: 88.5022,
    },
    openingHoursSpecification: [
        {
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
            opens: '08:00',
            closes: '20:00',
        },
    ],
    areaServed: buildAreaServedSchema(),
    founder: {
        '@type': 'Person',
        name: 'Arkabrata Ghosh',
    },
    sameAs: [
        'https://www.facebook.com/abigengine',
        'https://www.instagram.com/abig.engine/',
        'https://www.linkedin.com/company/a-big-engine/',
        'https://wa.me/919403893552',
    ],
    hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'A Big Engine Doorstep Services Catalog',
        itemListElement: [
            {
                '@type': 'OfferCatalog',
                name: 'Car Washing & Detailing',
                itemListElement: [
                    {
                        '@type': 'Service',
                        name: 'Doorstep Car Washing & Foam Detailing',
                        description:
                            'Self-contained doorstep car foam wash with onboard water & power, pH-neutral shampoo, interior vacuuming, and high-pressure underbody deep cleaning across Krishnanagar & Nadia.',
                        url: `${siteOrigin}/services/car-wash`,
                        provider: { '@id': `${siteOrigin}/#localbusiness` },
                    },
                ],
            },
            {
                '@type': 'OfferCatalog',
                name: 'Car Servicing & Maintenance',
                itemListElement: [
                    {
                        '@type': 'Service',
                        name: 'Doorstep Periodic Car Servicing & Repair',
                        description:
                            'Scheduled car maintenance including engine oil change, filter replacement, coolant top-up, brake inspection, and 40-to-60-point health check at your doorstep.',
                        url: `${siteOrigin}/services/servicing`,
                        provider: { '@id': `${siteOrigin}/#localbusiness` },
                    },
                ],
            },
            {
                '@type': 'OfferCatalog',
                name: 'Ceramic Coating & Paint Care',
                itemListElement: [
                    {
                        '@type': 'Service',
                        name: 'Ceramic Coating, Polishing & Detailing',
                        description:
                            '9H ceramic coating, paint correction, swirl removal, machine polishing, and interior deep shampooing delivered at home.',
                        url: `${siteOrigin}/services/car-care`,
                        provider: { '@id': `${siteOrigin}/#localbusiness` },
                    },
                ],
            },
            {
                '@type': 'OfferCatalog',
                name: 'Tyre Replacement & Wheel Care',
                itemListElement: [
                    {
                        '@type': 'Service',
                        name: 'Doorstep Tyre Replacement & Wheel Care',
                        description:
                            'OEM-matched new car tyres, doorstep fitting, puncture repair, wheel balancing, and pressure calibration.',
                        url: `${siteOrigin}/services/tyre-replacement`,
                        provider: { '@id': `${siteOrigin}/#localbusiness` },
                    },
                ],
            },
            {
                '@type': 'OfferCatalog',
                name: 'Battery Replacement & Jumpstart',
                itemListElement: [
                    {
                        '@type': 'Service',
                        name: 'Doorstep Battery Replacement & Jumpstart Support',
                        description:
                            'Fast automotive battery health testing, emergency jumpstart, and warranty battery replacement at your home or roadside.',
                        url: `${siteOrigin}/services/battery-replacement`,
                        provider: { '@id': `${siteOrigin}/#localbusiness` },
                    },
                ],
            },
            {
                '@type': 'OfferCatalog',
                name: 'Denting & Painting',
                itemListElement: [
                    {
                        '@type': 'Service',
                        name: 'Car Denting & Painting Services',
                        description:
                            'Precision dent removal, bumper scratch repair, panel replacement, and colour-matched automotive painting via doorstep pickup & drop (on-site doorstep service launching soon).',
                        url: `${siteOrigin}/services/denting-painting`,
                        provider: { '@id': `${siteOrigin}/#localbusiness` },
                    },
                ],
            },
            {
                '@type': 'OfferCatalog',
                name: 'Car Products & Genuine Accessories',
                itemListElement: [
                    {
                        '@type': 'Service',
                        name: 'Car Accessories & Genuine Maintenance Products',
                        description:
                            'Curated car shampoos, waxes, microfiber cloths, air fresheners, and automotive care essentials delivered to your doorstep.',
                        url: `${siteOrigin}/services/our-products`,
                        provider: { '@id': `${siteOrigin}/#localbusiness` },
                    },
                ],
            },
        ],
    },
});

export const buildBreadcrumbSchema = (items, siteOrigin = SITE_URL) => ({
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        item: item.path.startsWith('http') ? item.path : `${siteOrigin}${item.path}`,
    })),
});

export const serializeJsonLd = (data) => {
    if (!data) return '';
    return JSON.stringify(data)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
};

export const buildFaqSchema = (faqs = [], options = {}) => {
    if (!Array.isArray(faqs) || faqs.length === 0) return null;
    const mainEntity = faqs
        .map((item) => {
            const question = normalizeMetaText(item?.q || item?.question || '');
            const answer = normalizeMetaText(item?.a || item?.answer || '');
            if (!question || !answer) return null;
            return {
                '@type': 'Question',
                name: question,
                acceptedAnswer: {
                    '@type': 'Answer',
                    text: answer,
                },
            };
        })
        .filter(Boolean);
    if (mainEntity.length === 0) return null;

    const schema = {
        ...(options.includeContext ? { '@context': 'https://schema.org' } : {}),
        '@type': 'FAQPage',
        ...(options.id ? { '@id': options.id } : {}),
        ...(options.name ? { name: options.name } : {}),
        ...(options.url ? { url: options.url } : {}),
        mainEntity,
    };
    return schema;
};

const toTitlePhrase = (text) => {
    const clean = normalizeMetaText(text);
    if (!clean) return '';
    return clean
        .toLowerCase()
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
};

const buildSegmentDetailMetaDescription = (segSlug, serviceTitle, tagline, rawDesc, ratingSummary = '', features = []) => {
    const cleanTitle = normalizeMetaText(serviceTitle);
    const cleanTagline = normalizeMetaText(tagline).replace(/\.+$/, '');
    const cleanRaw = normalizeMetaText(rawDesc);

    const firstSentence = cleanRaw
        ? (cleanRaw.split(/(?<=[.!?])\s+/)[0] || cleanRaw).replace(/\.+$/, '')
        : '';

    const hookCandidate =
        cleanTagline &&
        cleanTagline.length >= 18 &&
        cleanTagline.toLowerCase() !== cleanTitle.toLowerCase()
            ? cleanTagline
            : firstSentence && firstSentence.length >= 20 && !firstSentence.toLowerCase().startsWith(cleanTitle.toLowerCase())
              ? firstSentence
              : '';

    const cleanFeatures = (Array.isArray(features) ? features : [])
        .map((f) => toTitlePhrase(typeof f === 'string' ? f : f?.name || ''))
        .filter(Boolean)
        .slice(0, 2)
        .join(' & ');

    const ratingSuffix = ratingSummary ? ` ${ratingSummary}` : '';
    const hasDoorstepWord = /\bdoorstep\b/i.test(cleanTitle);
    const hasCarWashWord = /\bcar\s*wash\b/i.test(cleanTitle);

    let baseCopy = '';
    switch (segSlug) {
        case 'car-wash': {
            const prefix = hasCarWashWord
                ? `Book ${cleanTitle} in Krishnanagar & Nadia.`
                : `Book ${cleanTitle} doorstep car wash in Krishnanagar & Nadia.`;
            baseCopy = hookCandidate
                ? `${prefix} ${hookCandidate} — own water & power.${ratingSuffix}`
                : `${prefix} pH-neutral snow foam with onboard water & power. Check price.${ratingSuffix}`;
            break;
        }
        case 'car-care': {
            const prefix = hasDoorstepWord
                ? `Book ${cleanTitle} in Krishnanagar & Nadia.`
                : `Doorstep ${cleanTitle} in Krishnanagar & Nadia.`;
            baseCopy = hookCandidate
                ? `${prefix} ${hookCandidate}. Check car detailing price.${ratingSuffix}`
                : `${prefix} Paint-safe car detailing & maintenance at home. Check prices.${ratingSuffix}`;
            break;
        }
        case 'servicing': {
            const prefix = hasDoorstepWord
                ? `Book ${cleanTitle} in Krishnanagar & Nadia.`
                : `Book doorstep ${cleanTitle} in Krishnanagar & Nadia.`;
            baseCopy = hookCandidate
                ? `${prefix} ${hookCandidate}. Check vehicle price.${ratingSuffix}`
                : `${prefix} Certified mechanics, genuine oils & OEM spares. Get quote.${ratingSuffix}`;
            break;
        }
        case 'denting-painting':
            baseCopy = hookCandidate
                ? `${cleanTitle} in Krishnanagar & Nadia — ${hookCandidate}. Free doorstep estimate.${ratingSuffix}`
                : `Book ${cleanTitle} in Krishnanagar & Nadia with OEM colour-matched auto paint & dent repair. Free estimate.${ratingSuffix}`;
            break;
        case 'tyre-replacement':
            baseCopy = cleanFeatures
                ? `Order ${cleanTitle} (${cleanFeatures}) with doorstep fitting & balancing in Krishnanagar & Nadia.${ratingSuffix}`
                : `Order ${cleanTitle} with doorstep fitting & wheel balancing in Krishnanagar & Nadia. Check car tyre price.${ratingSuffix}`;
            break;
        case 'battery-replacement':
            baseCopy = `Fast doorstep ${cleanTitle} in Krishnanagar & Nadia. Alternator health test, jumpstart & warranty swap in 30–60 mins.${ratingSuffix}`;
            break;
        case 'our-products':
        case 'products':
            baseCopy = hookCandidate
                ? `Buy ${cleanTitle} online in Krishnanagar & Nadia. ${hookCandidate}. Fast delivery by ${BRAND_NAME}.${ratingSuffix}`
                : `Shop ${cleanTitle} for doorstep car maintenance in Krishnanagar & Nadia. Genuine essentials from ${BRAND_NAME}.${ratingSuffix}`;
            break;
        default:
            baseCopy = hookCandidate
                ? `${hasDoorstepWord ? 'Book' : 'Book doorstep'} ${cleanTitle} in Krishnanagar & Nadia. ${hookCandidate}.${ratingSuffix}`
                : `${hasDoorstepWord ? 'Book' : 'Book doorstep'} ${cleanTitle} in Krishnanagar & Nadia with ${BRAND_NAME}. Check price.${ratingSuffix}`;
            break;
    }

    if (baseCopy.length <= 160) return baseCopy;

    if (hookCandidate && segSlug !== 'tyre-replacement' && segSlug !== 'battery-replacement') {
        const clampedWithHook = clampMetaDescription(
            `${cleanTitle} in Krishnanagar & Nadia — ${hookCandidate}.${ratingSuffix}`,
            160
        );
        if (clampedWithHook.length <= 160) return clampedWithHook;
    }

    const compactMap = {
        'car-wash': `Book ${cleanTitle} doorstep car wash in Krishnanagar & Nadia. Own water, power & snow foam. Check price.${ratingSuffix}`,
        'car-care': `Book ${hasDoorstepWord ? '' : 'doorstep '}${cleanTitle} in Krishnanagar & Nadia. Paint-safe detailing. Check price.${ratingSuffix}`,
        servicing: `Book ${hasDoorstepWord ? '' : 'doorstep '}${cleanTitle} in Krishnanagar & Nadia with verified mechanics. Check price.${ratingSuffix}`,
        'denting-painting': `Book ${cleanTitle} in Krishnanagar & Nadia with OEM paint match via doorstep pickup & drop. Free estimate.${ratingSuffix}`,
        'tyre-replacement': `Buy ${cleanTitle} with doorstep fitting & balancing in Krishnanagar & Nadia. Check price.${ratingSuffix}`,
        'battery-replacement': `Fast doorstep ${cleanTitle} in Krishnanagar & Nadia with alternator test & warranty swap.${ratingSuffix}`,
        'our-products': `Buy ${cleanTitle} online for car care in Krishnanagar & Nadia. Delivered fast by ${BRAND_NAME}.${ratingSuffix}`,
        products: `Buy ${cleanTitle} online for car care in Krishnanagar & Nadia. Delivered fast by ${BRAND_NAME}.${ratingSuffix}`,
    };

    const compact = compactMap[segSlug] || `Book ${cleanTitle} at your doorstep in Krishnanagar & Nadia with ${BRAND_NAME}. Check price.${ratingSuffix}`;
    return clampMetaDescription(compact, 160);
};

export const buildServiceDetailSeo = (service, reviews = [], siteOrigin = SITE_URL) => {
    const segSlug = seoSlugify(service?.segment || 'services');
    const rawSvcSlug = service?.slug || seoSlugify(service?.title || '');
    const categoryName = segSlug === 'denting-painting' ? 'Denting & Painting' : seoSlugToTitle(segSlug);
    const defaultServiceLabel =
        segSlug === 'battery-replacement'
            ? 'Car Battery Replacement'
            : segSlug === 'tyre-replacement'
              ? 'Car Tyre Replacement'
              : `${categoryName} Service`;
    const displayTitle =
        normalizeMetaText(service?.title) ||
        (rawSvcSlug && rawSvcSlug !== 'service' ? seoSlugToTitle(rawSvcSlug) : '') ||
        defaultServiceLabel;
    const svcSlug = rawSvcSlug || seoSlugify(displayTitle);
    const canonicalPath = `/services/${segSlug}/${svcSlug}`;
    const isProduct = segSlug === 'our-products' || segSlug === 'products';

    const validReviews = (Array.isArray(reviews) ? reviews : []).filter((r) => Number(r?.rating) > 0);
    const avgRating =
        validReviews.length > 0
            ? Number((validReviews.reduce((sum, r) => sum + Number(r.rating), 0) / validReviews.length).toFixed(1))
            : null;
    const ratingSummary = avgRating && validReviews.length > 0 ? `Rated ${avgRating}/5 (${validReviews.length}).` : '';

    const rawDesc = normalizeMetaText(service?.description || service?.tagline || '');
    const metaDescription = buildSegmentDetailMetaDescription(
        segSlug,
        displayTitle,
        service?.tagline || '',
        rawDesc,
        ratingSummary,
        service?.features || []
    );
    const schemaDescription = rawDesc
        ? `${rawDesc} Available at your doorstep across Krishnanagar, Ranaghat, Santipur, Kalyani & Nadia by ${BRAND_NAME}.`
        : metaDescription;

    const primaryMedia =
        (Array.isArray(service?.galleryUrls) && service.galleryUrls[0]) ||
        (Array.isArray(service?.imageUrls) ? service.imageUrls[0] : service?.imageUrls) ||
        DEFAULT_OG_IMAGE;
    const imageUrl = primaryMedia && !String(primaryMedia).toLowerCase().includes('.mp4') ? primaryMedia : DEFAULT_OG_IMAGE;

    const entitySchema = isProduct
        ? {
              '@type': 'Product',
              name: displayTitle,
              description: schemaDescription,
              image: imageUrl,
              brand: { '@type': 'Brand', name: BRAND_NAME },
              url: `${siteOrigin}${canonicalPath}`,
          }
        : {
              '@type': 'Service',
              name: displayTitle,
              serviceType: categoryName,
              description: schemaDescription,
              image: imageUrl,
              url: `${siteOrigin}${canonicalPath}`,
              provider: { '@id': `${siteOrigin}/#localbusiness` },
              areaServed: buildAreaServedSchema(),
          };

    if (avgRating && validReviews.length > 0) {
        entitySchema.aggregateRating = {
            '@type': 'AggregateRating',
            ratingValue: avgRating,
            reviewCount: validReviews.length,
            bestRating: 5,
            worstRating: 1,
        };
        entitySchema.review = validReviews.slice(0, 5).map((r) => ({
            '@type': 'Review',
            author: { '@type': 'Person', name: r.userName || 'Verified Customer' },
            reviewRating: {
                '@type': 'Rating',
                ratingValue: Number(r.rating),
                bestRating: 5,
                worstRating: 1,
            },
            reviewBody: r.comment || '',
        }));
    }

    const graph = [
        buildLocalBusinessSchema(siteOrigin),
        buildBreadcrumbSchema(
            [
                { name: 'Home', path: '/' },
                { name: 'Services', path: '/services' },
                { name: categoryName, path: `/services/${segSlug}` },
                { name: displayTitle, path: canonicalPath },
            ],
            siteOrigin
        ),
        entitySchema,
    ];

    return {
        title: `${displayTitle} in Krishnanagar & Nadia | ${categoryName} | ${BRAND_NAME}`,
        description: metaDescription,
        canonicalPath,
        imageUrl,
        robots: 'index, follow, max-image-preview:large',
        structuredData: {
            '@context': 'https://schema.org',
            '@graph': graph,
        },
    };
};

export const getRouteSeoConfig = (pathname = '/', siteOrigin = SITE_URL) => {
    const [rawPath, rawQuery = ''] = String(pathname || '/').split('?');
    const cleanPath = rawPath || '/';
    const normalized = cleanPath === '/home' ? '/' : cleanPath.replace(/\/+$/, '') || '/';
    const segments = normalized.split('/').filter(Boolean);
    const searchParams = rawQuery ? new URLSearchParams(rawQuery) : null;

    if (isPrivateNoIndexPath(normalized)) {
        return {
            title: `${seoSlugToTitle(segments[0] || 'Account')} | ${BRAND_NAME}`,
            description: `Manage your ${BRAND_NAME} bookings, garage, and orders.`,
            canonicalPath: normalized,
            imageUrl: DEFAULT_OG_IMAGE,
            robots: 'noindex, nofollow',
            structuredData: null,
        };
    }

    if (normalized === '/') {
        const faqSchema = buildFaqSchema(CATEGORY_FAQS.home);
        return {
            title: 'A Big Engine | Doorstep Car Wash, Servicing & Repair in Krishnanagar & Nadia',
            description:
                'Book doorstep car wash in Krishnanagar & Nadia with onboard water & power. Periodic servicing, ceramic coating, tyres & battery jumpstart. Check car prices now.',
            canonicalPath: '/',
            imageUrl: DEFAULT_OG_IMAGE,
            robots: 'index, follow, max-image-preview:large',
            structuredData: {
                '@context': 'https://schema.org',
                '@graph': [buildLocalBusinessSchema(siteOrigin), ...(faqSchema ? [faqSchema] : [])],
            },
        };
    }

    if (normalized === '/services') {
        return {
            title: 'All Doorstep Car Services & Vehicle Maintenance in Krishnanagar & Nadia | A Big Engine',
            description:
                'Book doorstep vehicle maintenance in Krishnanagar & Nadia: foam car wash, periodic car servicing, ceramic coating, denting, tyres & battery swap. Get prices.',
            canonicalPath: '/services',
            imageUrl: DEFAULT_OG_IMAGE,
            robots: 'index, follow, max-image-preview:large',
            structuredData: {
                '@context': 'https://schema.org',
                '@graph': [
                    buildLocalBusinessSchema(siteOrigin),
                    buildBreadcrumbSchema(
                        [
                            { name: 'Home', path: '/' },
                            { name: 'All Services', path: '/services' },
                        ],
                        siteOrigin
                    ),
                ],
            },
        };
    }

    if (normalized === '/about-us') {
        return {
            title: 'About A Big Engine | Doorstep Car Care Across Krishnanagar & Nadia',
            description:
                'Discover how A Big Engine delivers mobile car wash & repair workshops across Krishnanagar & Nadia with own water, inverter power & verified mechanics.',
            canonicalPath: '/about-us',
            imageUrl: DEFAULT_OG_IMAGE,
            robots: 'index, follow, max-image-preview:large',
            structuredData: {
                '@context': 'https://schema.org',
                '@graph': [
                    buildLocalBusinessSchema(siteOrigin),
                    buildBreadcrumbSchema(
                        [
                            { name: 'Home', path: '/' },
                            { name: 'About Us', path: '/about-us' },
                        ],
                        siteOrigin
                    ),
                ],
            },
        };
    }

    if (normalized === '/legal-policies') {
        return {
            title: 'Terms, Privacy & Refund Policies | A Big Engine',
            description: 'Read A Big Engine terms of service, customer privacy policy, booking cancellation rules, and doorstep car service refund guidelines.',
            canonicalPath: '/legal-policies',
            imageUrl: DEFAULT_OG_IMAGE,
            robots: 'index, follow',
            structuredData: {
                '@context': 'https://schema.org',
                '@graph': [
                    buildBreadcrumbSchema(
                        [
                            { name: 'Home', path: '/' },
                            { name: 'Legal Policies', path: '/legal-policies' },
                        ],
                        siteOrigin
                    ),
                ],
            },
        };
    }

    if (segments[0] === 'areas') {
        const areaSlug = segments[1] ? segments[1].toLowerCase() : '';
        const area = SERVICE_AREAS.find((a) => a.slug === areaSlug);
        if (area) {
            const areaFaqs = [
                {
                    q: `Does A Big Engine provide doorstep car wash in ${area.name}?`,
                    a: `Yes! Our self-contained mobile vans cover ${area.name} (${area.pincodes.join(', ')}) carrying onboard purified water and electricity—typically arriving in ${area.arrivalWindow}.`,
                },
                {
                    q: `Which car services are available at home in ${area.name}?`,
                    a: `In ${area.name} and nearby ${area.corridors}, you can book doorstep foam car washing, interior deep cleaning, periodic car servicing, ceramic coating, tyre fitting, battery replacement, plus denting & painting via doorstep pickup & drop (full on-site denting & painting launching soon).`,
                },
                ...CATEGORY_FAQS.home.slice(2),
            ];
            return {
                title: `Doorstep Car Wash & Car Service in ${area.name}, ${area.district} | A Big Engine`,
                description: clampMetaDescription(
                    `Book doorstep car wash in ${area.name} (${area.pincodes[0]}) with own water & power, plus servicing, tyres & battery jumpstart. Arrival in ${area.arrivalWindow}.`,
                    160
                ),
                canonicalPath: `/areas/${area.slug}`,
                imageUrl: DEFAULT_OG_IMAGE,
                robots: 'index, follow, max-image-preview:large',
                area,
                areaFaqs,
                structuredData: {
                    '@context': 'https://schema.org',
                    '@graph': [
                        buildLocalBusinessSchema(siteOrigin),
                        buildBreadcrumbSchema(
                            [
                                { name: 'Home', path: '/' },
                                { name: 'Service Areas', path: '/areas' },
                                { name: area.name, path: `/areas/${area.slug}` },
                            ],
                            siteOrigin
                        ),
                        {
                            '@type': 'Service',
                            name: `Doorstep Car Wash & Automotive Service in ${area.name}`,
                            provider: { '@id': `${siteOrigin}/#localbusiness` },
                            areaServed: {
                                '@type': 'City',
                                name: area.name,
                            },
                            url: `${siteOrigin}/areas/${area.slug}`,
                        },
                        buildFaqSchema(areaFaqs),
                    ].filter(Boolean),
                },
            };
        }

        return {
            title: 'Doorstep Car Service Areas Across Krishnanagar, Nadia & West Bengal | A Big Engine',
            description:
                'Check A Big Engine doorstep car wash & servicing coverage across Krishnanagar, Ranaghat, Santipur, Kalyani, Nabadwip, Chakdaha, Tehatta, Karimpur & Baharampur.',
            canonicalPath: '/areas',
            imageUrl: DEFAULT_OG_IMAGE,
            robots: 'index, follow, max-image-preview:large',
            structuredData: {
                '@context': 'https://schema.org',
                '@graph': [
                    buildLocalBusinessSchema(siteOrigin),
                    buildBreadcrumbSchema(
                        [
                            { name: 'Home', path: '/' },
                            { name: 'Service Areas', path: '/areas' },
                        ],
                        siteOrigin
                    ),
                ],
            },
        };
    }

    if (segments[0] === 'services' && segments.length === 2) {
        const cat = segments[1].toLowerCase();
        const categorySeoMap = {
            'car-wash': {
                name: 'Car Wash',
                title: 'Doorstep Car Wash in Krishnanagar & Nadia | Own Water & Power | A Big Engine',
                description:
                    'Book doorstep car wash in Krishnanagar & Nadia. Vans bring water & power for pH-neutral snow foam, interior vacuum & underbody wash. Check prices now.',
                faqs: CATEGORY_FAQS['car-wash'],
            },
            servicing: {
                name: 'Car Servicing & Repair',
                title: 'Doorstep Car Servicing & Vehicle Maintenance in Krishnanagar & Nadia | A Big Engine',
                description:
                    'Doorstep car servicing & vehicle maintenance in Krishnanagar & Nadia. Synthetic oil change, OEM filters, brake check & 60-point inspection at home. Book now.',
                faqs: CATEGORY_FAQS.servicing,
            },
            'car-care': {
                name: 'Car Care & Detailing',
                title: '9H Ceramic Coating, Polishing & Car Detailing in Krishnanagar & Nadia | A Big Engine',
                description:
                    'Get 9H ceramic coating, graphene car detailing, machine rubbing & deep interior cleaning in Krishnanagar & Nadia. Paint-safe gloss at home. Check car prices.',
                faqs: CATEGORY_FAQS['car-care'],
            },
            'ppf-ceramic-graphene': {
                name: 'PPF, Ceramic & Graphene',
                title: 'TPU PPF, 10H Graphene & 9H Ceramic Coating in Krishnanagar & Nadia | A Big Engine',
                description:
                    'Compare self-healing TPU Paint Protection Film (190–215 µm), 10H Graphene Thermal Shield & 9H SiO2 Ceramic Coating in Krishnanagar & Nadia. Explore packages or get a studio quote.',
                faqs: CATEGORY_FAQS['ppf-ceramic-graphene'],
            },
            'denting-painting': {
                name: 'Denting & Painting',
                title: 'Car Dent Repair & Colour-Matched Auto Painting (Pickup & Drop) in Krishnanagar & Nadia | A Big Engine',
                description:
                    'Car dent repair, scratch removal & OEM colour-matched painting in Krishnanagar & Nadia via doorstep pickup & drop. On-site doorstep service launching soon.',
                faqs: CATEGORY_FAQS['denting-painting'],
            },
            'tyre-replacement': {
                name: 'Tyre Replacement',
                title: 'Doorstep Car Tyre Replacement & Wheel Fitting in Krishnanagar & Nadia | A Big Engine',
                description:
                    'Order OEM-fit car tyres with doorstep delivery, fitting & wheel balancing in Krishnanagar & Nadia. Select your car model & save on bulk sets of 3+ tyres.',
                faqs: CATEGORY_FAQS['tyre-replacement'],
            },
            'battery-replacement': {
                name: 'Battery Replacement',
                title: 'Doorstep Car Battery Replacement & Jumpstart in Krishnanagar & Nadia | A Big Engine',
                description:
                    'Need a car battery jumpstart or warranty replacement in Krishnanagar & Nadia? Doorstep alternator test & fast installation in 30–60 mins. Book urgent help now.',
                faqs: CATEGORY_FAQS['battery-replacement'],
            },
            'our-products': (() => {
                const viewParam = searchParams?.get('view') || '';
                const categoryParam = searchParams?.get('category') || '';
                if (viewParam === 'deals') {
                    return {
                        name: 'Top Car Care Deals',
                        title: 'Top Deals | Car Care Products in Krishnanagar & Nadia | A Big Engine',
                        description:
                            'Save on discounted pH-neutral car shampoos, ceramic waxes & car maintenance kits in Krishnanagar & Nadia. Shop top automotive care deals from A Big Engine.',
                        faqs: [],
                    };
                }
                if (viewParam === 'all') {
                    return {
                        name: 'All Car Care Products',
                        title: 'All Products | Car Care Accessories in Krishnanagar & Nadia | A Big Engine',
                        description:
                            'Browse all genuine car shampoos, waxes, microfiber towels & vehicle care accessories delivered across Krishnanagar & Nadia by A Big Engine. Order online now.',
                        faqs: [],
                    };
                }
                if (categoryParam) {
                    const catTitle = seoSlugToTitle(categoryParam);
                    return {
                        name: catTitle,
                        title: `${catTitle} | Car Care Products in Krishnanagar & Nadia | A Big Engine`,
                        description: clampMetaDescription(
                            `Shop genuine ${catTitle} for vehicle maintenance in Krishnanagar & Nadia. Paint-safe detailing quality & fast doorstep delivery from A Big Engine.`,
                            160
                        ),
                        faqs: [],
                    };
                }
                return {
                    name: 'Our Products',
                    title: 'Car Care Products & Genuine Accessories in Krishnanagar & Nadia | A Big Engine',
                    description:
                        'Shop pH-neutral car shampoos, ceramic waxes, microfiber towels & genuine detailing essentials delivered in Krishnanagar & Nadia. Explore exclusive bundle deals.',
                    faqs: [],
                };
            })(),
            'spare-parts': {
                name: 'Spare Parts',
                title: 'Genuine OEM Car Spare Parts in Krishnanagar & Nadia (Coming Soon) | A Big Engine',
                description:
                    'Genuine OEM & OES car spare parts launching soon for doorstep delivery & vehicle maintenance across Krishnanagar & Nadia. Request a part enquiry online today.',
                faqs: [],
            },
        };

        const entry = categorySeoMap[cat];
        if (entry) {
            const categoryUrl = `${siteOrigin}/services/${cat}`;
            const faqSchema = buildFaqSchema(entry.faqs, {
                id: `${categoryUrl}#faq`,
                name: `${entry.name} FAQs`,
                url: categoryUrl,
            });
            const categoryServiceSchema = {
                '@type': 'Service',
                name: `${entry.name} by ${BRAND_NAME}`,
                serviceType: entry.name,
                description: entry.description,
                url: `${siteOrigin}/services/${cat}`,
                provider: { '@id': `${siteOrigin}/#localbusiness` },
                areaServed: buildAreaServedSchema(),
            };
            if (cat === 'car-wash') {
                categoryServiceSchema.hasOfferCatalog = {
                    '@type': 'OfferCatalog',
                    name: 'Doorstep Car Wash Capabilities & Service Guarantees',
                    itemListElement: CAR_WASH_USP_METADATA.map((usp, index) => ({
                        '@type': 'ListItem',
                        position: index + 1,
                        item: {
                            '@type': 'Service',
                            name: usp.title,
                            alternateName: usp.seoLabel,
                            serviceType: usp.serviceType,
                            description: usp.schemaDescription,
                            url: `${siteOrigin}/services/car-wash#${usp.slug}`,
                            provider: { '@id': `${siteOrigin}/#localbusiness` },
                        },
                    })),
                };
            }
            return {
                title: entry.title,
                description: entry.description,
                canonicalPath: `/services/${cat}`,
                imageUrl: DEFAULT_OG_IMAGE,
                robots: 'index, follow, max-image-preview:large',
                structuredData: {
                    '@context': 'https://schema.org',
                    '@graph': [
                        buildLocalBusinessSchema(siteOrigin),
                        buildBreadcrumbSchema(
                            [
                                { name: 'Home', path: '/' },
                                { name: 'Services', path: '/services' },
                                { name: entry.name, path: `/services/${cat}` },
                            ],
                            siteOrigin
                        ),
                        categoryServiceSchema,
                        ...(faqSchema ? [faqSchema] : []),
                    ],
                },
            };
        }
    }

    if (segments[0] === 'services' && segments.length === 3) {
        const segSlug = segments[1].toLowerCase();
        const categoryName = segSlug === 'denting-painting' ? 'Denting & Painting' : seoSlugToTitle(segSlug);
        const serviceTitle = seoSlugToTitle(segments[2]);
        return {
            title: `${serviceTitle} in Krishnanagar & Nadia | ${categoryName} | ${BRAND_NAME}`,
            description: buildSegmentDetailMetaDescription(segSlug, serviceTitle, '', '', ''),
            canonicalPath: normalized,
            imageUrl: DEFAULT_OG_IMAGE,
            robots: 'index, follow, max-image-preview:large',
            structuredData: {
                '@context': 'https://schema.org',
                '@graph': [
                    buildLocalBusinessSchema(siteOrigin),
                    buildBreadcrumbSchema(
                        [
                            { name: 'Home', path: '/' },
                            { name: 'Services', path: '/services' },
                            { name: categoryName, path: `/services/${segments[1]}` },
                            { name: serviceTitle, path: normalized },
                        ],
                        siteOrigin
                    ),
                ],
            },
        };
    }

    return {
        title: 'A Big Engine | Doorstep Car Wash, Servicing & Repair in Krishnanagar & Nadia',
        description:
            'Book doorstep car wash in Krishnanagar & Nadia with onboard water & power. Periodic servicing, ceramic coating, tyres & battery jumpstart. Check car prices now.',
        canonicalPath: normalized,
        imageUrl: DEFAULT_OG_IMAGE,
        robots: 'index, follow, max-image-preview:large',
        structuredData: {
            '@context': 'https://schema.org',
            '@graph': [buildLocalBusinessSchema(siteOrigin)],
        },
    };
};

export const renderBreadcrumbsHtml = (items = []) => {
    if (!items.length) return '';
    return `
        <nav class="seo-breadcrumb" aria-label="Breadcrumb">
            ${items
                .map((item, idx) =>
                    idx === items.length - 1
                        ? `<span aria-current="page">${escapeSeoHtml(item.name)}</span>`
                        : `<a href="${escapeSeoHtml(item.path)}" data-nav-link>${escapeSeoHtml(item.name)}</a><span class="seo-breadcrumb-sep" aria-hidden="true">/</span>`
                )
                .join('')}
        </nav>
    `;
};

export const renderFaqSectionHtml = (
    title,
    faqs = [],
    subtitle = 'Quick answers about our doorstep workflow, equipment, and serviceable locations.',
    options = {}
) => {
    if (!Array.isArray(faqs) || faqs.length === 0) return '';
    const sectionIdAttr = options?.id ? ` id="${escapeSeoHtml(options.id)}"` : '';
    return `
        <section class="seo-faq-section"${sectionIdAttr} aria-label="${escapeSeoHtml(title)}">
            <div class="seo-section-head">
                <h2>${escapeSeoHtml(title)}</h2>
                <p>${escapeSeoHtml(subtitle)}</p>
            </div>
            <div class="seo-faq-list">
                ${faqs
                    .map(
                        (item, index) => `
                    <details class="seo-faq-item"${index === 0 ? ' open' : ''}>
                        <summary class="seo-faq-question">
                            <span>${escapeSeoHtml(item.q)}</span>
                            <i class="fas fa-chevron-down" aria-hidden="true"></i>
                        </summary>
                        <div class="seo-faq-answer">
                            <p>${escapeSeoHtml(item.a)}</p>
                        </div>
                    </details>
                `
                    )
                    .join('')}
            </div>
        </section>
    `;
};

export const renderServiceableAreasSectionHtml = (activeSlug = '') => {
    return `
        <section class="seo-areas-section" id="service-areas-section" aria-label="Serviceable Areas Across Nadia & West Bengal">
            <div class="container">
                <div class="seo-section-head seo-areas-head">
                    <div>
                        <h2>Doorstep Car Care Across Krishnanagar, Nadia &amp; Beyond</h2>
                        <p>Mobile workshops dispatched from our hubs with onboard water, inverter power &amp; certified technicians.</p>
                    </div>
                    <a href="/areas" data-nav-link class="services-view-all">All Service Areas</a>
                </div>
                <div class="seo-areas-grid">
                    ${SERVICE_AREAS.map(
                        (area) => `
                        <a href="/areas/${escapeSeoHtml(area.slug)}" data-nav-link class="seo-area-chip${area.slug === activeSlug ? ' active' : ''}">
                            <span class="seo-area-chip-title"><i class="fas fa-map-marker-alt" aria-hidden="true"></i> ${escapeSeoHtml(area.name)}</span>
                            <span class="seo-area-chip-meta">${escapeSeoHtml(area.district)} · ${escapeSeoHtml(area.arrivalWindow)}</span>
                        </a>
                    `
                    ).join('')}
                </div>
            </div>
        </section>
    `;
};

export const renderAreaOverviewPageHtml = () => `
    ${renderBreadcrumbsHtml([
        { name: 'Home', path: '/' },
        { name: 'Service Areas', path: '/areas' },
    ])}
    <div class="all-services-header">
        <h1>Doorstep Car Service Areas Across Nadia &amp; West Bengal</h1>
        <p class="all-services-subtitle">Select your town or corridor to view pincodes covered, arrival times, and doorstep car wash, servicing, detailing, tyre, and battery support.</p>
    </div>
    <div class="seo-area-cards-grid">
        ${SERVICE_AREAS.map(
            (area) => `
            <article class="seo-area-detail-card">
                <div class="seo-area-card-top">
                    <h2>${escapeSeoHtml(area.name)}</h2>
                    <span class="seo-area-eta">${escapeSeoHtml(area.arrivalWindow)}</span>
                </div>
                <p class="seo-area-district">${escapeSeoHtml(area.district)}, ${escapeSeoHtml(area.state)} · Pincodes: ${escapeSeoHtml(area.pincodes.join(', '))}</p>
                <p class="seo-area-corridors">${escapeSeoHtml(area.intro)}</p>
                <a href="/areas/${escapeSeoHtml(area.slug)}" data-nav-link class="service-btn-book" style="display:inline-flex;justify-content:center;text-decoration:none;margin-top:auto;">
                    Explore ${escapeSeoHtml(area.name)} Services
                </a>
            </article>
        `
        ).join('')}
    </div>
`;

export const renderAreaCityPageHtml = (area) => {
    const seo = getRouteSeoConfig(`/areas/${area.slug}`);
    const serviceLinks = [
        { title: 'Doorstep Foam Car Wash', href: '/services/car-wash', desc: 'Own water & power, pH-neutral foam & underbody cleaning', icon: 'fas fa-soap' },
        { title: 'Car Servicing & Repair', href: '/services/servicing', desc: 'Engine oil, filters & 40–60 point health inspection', icon: 'fas fa-tools' },
        { title: 'Detailing & Paint Correction', href: '/services/car-care', desc: 'Machine polishing, swirl correction & deep cabin spa', icon: 'fas fa-sparkles' },
        { title: 'PPF, Ceramic & Graphene', href: '/services/ppf-ceramic-graphene', desc: 'Self-healing TPU PPF, 10H graphene & 9H ceramic shields', icon: 'fas fa-shield-alt' },
        { title: 'Denting & Painting', href: '/services/denting-painting', desc: 'Doorstep pickup & drop denting & OEM paint booth finish (on-site launching soon)', icon: 'fas fa-spray-can' },
        { title: 'Tyre Replacement & Fitting', href: '/services/tyre-replacement', desc: 'OEM-size tyres delivered & balanced at your doorstep', icon: 'fas fa-dharmachakra' },
        { title: 'Battery Replacement & Jumpstart', href: '/services/battery-replacement', desc: 'Rapid dead-battery jumpstart & warranty swap', icon: 'fas fa-car-battery' },
    ];

    return `
        ${renderBreadcrumbsHtml([
            { name: 'Home', path: '/' },
            { name: 'Service Areas', path: '/areas' },
            { name: area.name, path: `/areas/${area.slug}` },
        ])}
        <section class="area-hero-card">
            <span class="area-hero-badge"><i class="fas fa-location-dot" aria-hidden="true"></i> ${escapeSeoHtml(area.hubLabel)} · ETA ${escapeSeoHtml(area.arrivalWindow)}</span>
            <h1>Doorstep Car Wash, Servicing &amp; Repair in ${escapeSeoHtml(area.name)}</h1>
            <p class="area-hero-intro">${escapeSeoHtml(area.intro)}</p>
            <div class="area-meta-strip">
                <div><strong>District:</strong> ${escapeSeoHtml(area.district)}, ${escapeSeoHtml(area.state)}</div>
                <div><strong>Pincodes Served:</strong> ${escapeSeoHtml(area.pincodes.join(', '))}</div>
                <div><strong>Key Localities:</strong> ${escapeSeoHtml(area.corridors)}</div>
            </div>
            <ul class="area-highlights-list">
                ${area.highlights.map((h) => `<li><i class="fas fa-check-circle" aria-hidden="true"></i> <span>${escapeSeoHtml(h)}</span></li>`).join('')}
            </ul>
            <div class="area-hero-actions">
                <a href="/services/car-wash" data-nav-link class="btn" style="opacity:1;animation:none;">Browse Car Wash Packages</a>
                <button type="button" class="btn area-enquire-btn" data-area="${escapeSeoHtml(area.name)}" style="opacity:1;animation:none;background:transparent;color:var(--brand-primary);">Request Quote in ${escapeSeoHtml(area.name)}</button>
            </div>
        </section>

        <section class="area-services-section">
            <div class="seo-section-head">
                <h2>Available Doorstep Services in ${escapeSeoHtml(area.name)}</h2>
                <p>Select any category below to check packages and unlock vehicle-specific prices.</p>
            </div>
            <div class="seo-area-services-grid">
                ${serviceLinks
                    .map(
                        (svc) => `
                    <a href="${svc.href}" data-nav-link class="seo-area-service-card">
                        <div class="seo-area-service-icon"><i class="${svc.icon}" aria-hidden="true"></i></div>
                        <div>
                            <h3>${escapeSeoHtml(svc.title)}</h3>
                            <p>${escapeSeoHtml(svc.desc)}</p>
                        </div>
                    </a>
                `
                    )
                    .join('')}
            </div>
        </section>

        ${renderFaqSectionHtml(`Car Care FAQs in ${area.name}`, seo.areaFaqs || [])}
        ${renderServiceableAreasSectionHtml(area.slug)}
    `;
};
