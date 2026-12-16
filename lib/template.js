import { getRouteSeoConfig, DEFAULT_OG_IMAGE, escapeSeoHtml } from './seo.js';

export function createPageTemplate({ title, description, content, initialState, canonicalUrl, imageUrl, structuredData, robots }) {
    const routeSeo = getRouteSeoConfig(canonicalUrl ? new URL(canonicalUrl).pathname : '/');
    const finalTitle = escapeSeoHtml(title || routeSeo.title);
    const finalDescription = escapeSeoHtml(description || routeSeo.description);
    const finalCanonicalUrl = escapeSeoHtml(canonicalUrl || `https://abigengine.com${routeSeo.canonicalPath}`);
    const finalImageUrl = escapeSeoHtml(imageUrl || routeSeo.imageUrl || DEFAULT_OG_IMAGE);
    const finalRobots = escapeSeoHtml(robots || routeSeo.robots || 'index, follow, max-image-preview:large');
    const finalStructuredData = structuredData !== undefined ? structuredData : routeSeo.structuredData;

    // Note: The main 'content' is injected, and all other page divs are included but hidden.
    // This allows the client-side router to take over seamlessly after the initial server-rendered page.
    return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <!-- Trusted Types Policy: Enables use of innerHTML by defining a default policy -->
        <script>
            if (window.trustedTypes && window.trustedTypes.createPolicy) {
                window.trustedTypes.createPolicy('default', {
                    createHTML: (string, sink) => string
                });
            }
        </script>
        
        <!-- Performance Optimizations -->
        <link rel="preconnect" href="https://script.google.com">
        <link rel="preconnect" href="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev">
        <link rel="dns-prefetch" href="https://script.google.com">
        <link rel="dns-prefetch" href="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev">
        <link rel="dns-prefetch" href="https://cdnjs.cloudflare.com">
        <link rel="dns-prefetch" href="https://fonts.googleapis.com">
        
        <!-- Analytics scripts are now loaded on user interaction via index.js -->
        
        <meta charset="UTF-8">
        <meta http-equiv="X-UA-Compatible" content="IE=edge">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta name="theme-color" content="#010350">
        <meta http-equiv="Content-Security-Policy" content="default-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:; style-src 'self' 'unsafe-inline' https: fonts.googleapis.com cdnjs.cloudflare.com unpkg.com; img-src 'self' data: https: blob:; media-src 'self' data: https: blob:; font-src 'self' data: https: fonts.gstatic.com cdnjs.cloudflare.com; connect-src 'self' https: wss: blob:; frame-src 'self' https: blob: about:; object-src 'none';">
        
        <title>${finalTitle}</title>
        <meta name="description" content="${finalDescription}">
        
        <!-- ✅ Robots -->
        <meta name="robots" content="${finalRobots}">

        <!-- ✅ Canonical URL -->
        <link rel="canonical" href="${finalCanonicalUrl}">
        
        <!-- ✅ Open Graph / Social Media Meta Tags -->
        <meta property="og:title" content="${finalTitle}">
        <meta property="og:description" content="${finalDescription}">
        <meta property="og:image" content="${finalImageUrl}">
        <meta property="og:url" content="${finalCanonicalUrl}">
        <meta property="og:type" content="website">
        <meta property="og:site_name" content="A Big Engine">

        <!-- ✅ Twitter Card Meta Tags -->
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:title" content="${finalTitle}">
        <meta name="twitter:description" content="${finalDescription}">
        <meta name="twitter:image" content="${finalImageUrl}">

        <link rel="icon" type="image/jpeg" href="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/logo/bigengine%203.jpg">
        <link rel="preload" href="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/logo/bigengine%203.png" as="image">
        
        <link rel="preload" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" as="style" onload="this.onload=null;this.rel='stylesheet'" integrity="sha512-iecdLmaskl7CVkqkXNQ/ZH/XLlvWZOJyj7Yy7tcenmpD1ypASozpmT/E0iPtmFIB46ZmdtAc9eNBvH0H/ZpiBw==" crossorigin="anonymous" referrerpolicy="no-referrer" />
        <noscript><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" integrity="sha512-iecdLmaskl7CVkqkXNQ/ZH/XLlvWZOJyj7Yy7tcenmpD1ypASozpmT/E0iPtmFIB46ZmdtAc9eNBvH0H/ZpiBw==" crossorigin="anonymous" referrerpolicy="no-referrer"></noscript>
        
        <style>
          /* CRITICAL CSS - Inlined for instant rendering of above-the-fold content */
          :root,body[data-theme=default]{--brand-primary:#010350;--brand-accent:#f8bf2a;--brand-accent-text:#212121;--text-primary:#212121;--text-secondary:#737373;--text-muted:#9e9e9e;--text-inverted:#fff;--text-link:#010350;--bg-primary:#f7f9fc;--bg-secondary:#fff;--bg-tertiary:#f0f2f5;--border-primary:#dee2e6;--shadow-color:rgba(0,0,0,.08);}
          *{margin:0;padding:0;box-sizing:border-box;font-family:'Poppins','Trebuchet MS',Arial,sans-serif}
          body{background-color:var(--bg-primary);color:var(--text-primary)}
          #initial-loading-screen{position:fixed;top:0;left:0;width:100vw;height:100vh;background-color:var(--bg-primary);z-index:10000;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:20px;transition:opacity .5s ease,visibility .5s;visibility:visible;opacity:1}
          #initial-loading-screen.hidden{opacity:0;visibility:hidden;pointer-events:none}
          .loader-logo{width:150px;height:auto;opacity:.8}
          #initial-loading-screen .loading-spinner{width:40px;height:40px;border:4px solid var(--border-primary);border-top-color:var(--brand-primary);border-radius:50%;animation:spin 1s linear infinite}
          .btn{display:inline-block;padding:14px 32px;background:var(--brand-primary);border:2px solid var(--brand-primary);border-radius:6px;color:var(--text-inverted);font-weight:600;text-transform:uppercase}
          .container{max-width:1620px;width:90%;margin:0 auto}
          body>nav,nav.site-navbar{background:var(--bg-secondary);padding:15px 5%;box-shadow:0 4px 20px rgba(0,0,0,.05);width:100%;position:fixed;left:0;top:0;z-index:100;display:flex;justify-content:center;align-items:center;border-bottom:1px solid rgba(0,0,0,.05)}
          .nav-container{display:flex;justify-content:space-between;align-items:center;width:100%;gap:20px}
          .nav-left{display:flex;align-items:center;gap:10px}
          .nav-back-btn{background:0 0;border:none;color:var(--text-primary);font-size:22px;cursor:pointer;padding:8px}
          .logo{cursor:pointer}.logo img{height:48px;object-fit:contain}
          .nav-menu{display:flex;align-items:center;gap:40px}
          .nav-actions{display:flex;align-items:center;gap:20px}
          .nav-link,.social-link{display:flex;align-items:center;list-style:none;gap:20px}
          .nav-link a,.social-link a{text-decoration:none;color:var(--text-link);font-weight:600}
          .nav-link a.active{color:var(--brand-accent);font-weight:700}
          .extras{display:flex;align-items:center;gap:20px}
          .car-selector-trigger{border:1px solid var(--border-primary);padding:8px 12px;border-radius:5px;display:flex;align-items:center;gap:15px;cursor:pointer;background-color:var(--bg-tertiary);color:var(--text-primary);min-width:180px}
          .profile-section{display:flex;align-items:center;gap:8px;font-weight:600;color:var(--text-link);cursor:pointer}
          .profile-button{background:0 0;border:none;padding:0;margin:0;font:inherit}
          .cart-icon-container{position:relative;cursor:pointer;color:var(--text-link);font-size:22px}
          header{width:100%;min-height:58vh;padding:72px 8%;display:grid;place-items:center;position:relative;overflow:hidden;text-align:center}
          header::before{content:'';position:absolute;top:0;left:0;width:100%;height:100%;background:linear-gradient(135deg,rgba(1,3,80,.74),rgba(0,0,0,.68));z-index:1}
          header>*{grid-column:1/-1;grid-row:1/-1}
          .hero-image-picture,.hero-image{width:100%;height:100%;object-fit:cover;object-position:center}
          .hero-image-picture{display:block;z-index:0}
          .header-container{display:grid;place-items:center;height:100%;position:relative;z-index:2;width:100%}
          .header-left{max-width:750px;position:relative}
          .header-left h1,.header-left h2{font-size:clamp(2.25rem,4.5vw,3.75rem);line-height:1.2;color:var(--text-inverted);font-weight:700;text-shadow:2px 2px 8px rgba(0,0,0,.5);text-wrap:balance}
          .header-left h3{font-size:clamp(1.35rem,3.5vw,2rem);font-weight:500;color:var(--text-inverted);opacity:.95;text-shadow:1px 1px 6px rgba(0,0,0,.4);margin-top:.85rem}
          .header-left p{margin:20px auto 32px;line-height:1.7;font-size:clamp(1rem,2.5vw,1.125rem);max-width:600px;color:var(--text-inverted);opacity:.92}
          .header-left .btn{margin:0 auto;background-color:var(--brand-accent);border-color:var(--brand-accent);color:var(--brand-accent-text);opacity:1;animation:none}
          .services-section{padding:108px 5% 44px;min-height:calc(100vh - 10px);display:flex;flex-direction:column;justify-content:center;background:var(--bg-primary,#f7f9fc)}
          .services-header-text h1,.services-header-text h2{font-size:28px;font-weight:700;color:var(--text-primary,#0f172a);margin:0;text-align:left;line-height:1.2}
          .hidden{display:none!important}
          @keyframes spin{to{transform:rotate(360deg)}}
          @keyframes H1Ani{0%{transform:translateY(100px);opacity:0}100%{transform:translateY(0);opacity:1}}
          @media (max-width:992px){.nav-menu{display:none}.extras .profile-section{display:none}}
          @media (max-width: 900px) {
            .services-section { padding: 102px 4% 40px; min-height: auto; display: block; }
          }
          @media (max-width: 768px) {
            header { min-height: 360px; padding: 56px 6%; }
            .services-section { padding-top: 92px; }
          }
          @media (max-width: 480px) {
            header { min-height: 320px; padding: 48px 5%; }
            .services-section { padding-top: 84px; }
            .services-header-text h1,.services-header-text h2{font-size:22px}
          }
        </style>

        <link rel="stylesheet" href="/index.css" media="print" onload="this.media='all'">
        <noscript><link rel="stylesheet" href="/index.css"></noscript>
        
        <base href="/">
        
        <script type="importmap">
        {
          "imports": {
            "@googlemaps/js-api-loader": "https://aistudiocdn.com/@googlemaps/js-api-loader@^1.16.8",
            "express": "https://aistudiocdn.com/express@^5.1.0",
            "url": "https://aistudiocdn.com/url@^0.11.4",
            "path": "https://aistudiocdn.com/path@^0.12.7",
            "node-fetch": "https://aistudiocdn.com/node-fetch@^3.3.2"
          }
        }
        </script>
        <script type="application/ld+json" id="ld-json-script">${finalStructuredData ? JSON.stringify(finalStructuredData).replace(/</g, '\\u003c') : ''}</script>
        
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link rel="preload" href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap" as="style" onload="this.onload=null;this.rel='stylesheet'">
        <noscript><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap" rel="stylesheet"></noscript>
    </head>
    
    <body>
        <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-PRKCQJCS"
        height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>

        <div id="initial-loading-screen">
            <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/logo/bigengine%201.png" alt="A Big Engine Logo" class="loader-logo">
            <div class="loading-spinner"></div>
        </div>

        <nav class="site-navbar">
            <div class="nav-container">
                <div class="nav-left">
                    <button id="nav-back-btn" class="nav-back-btn hidden" aria-label="Go back">
                        <i class="fas fa-arrow-left"></i>
                    </button>
                    <div class="logo" id="nav-logo">
                        <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/logo/bigengine%203.png" alt="A Big Engine Logo">
                    </div>
                </div>

                <div class="nav-menu" id="nav-menu">
                    <ul class="nav-link">
                        <li style="--i:1;"><a href="/home" class="active" id="nav-home" data-nav-link>Home</a></li>
                        <li style="--i:2;"><a href="/services" id="nav-services" data-nav-link>Services</a></li>
                        <li style="--i:3;"><a href="/services/our-products" id="nav-products" data-nav-link>Products</a></li>
                        <li style="--i:4;"><a href="/about-us" id="nav-about" data-nav-link>About Us</a></li>
                    </ul>
                    <ul class="social-link">
                        <li style="--i:1;"><a href="https://www.facebook.com/abigengine" target="_blank" rel="noopener noreferrer"><i class="fab fa-facebook"></i></a></li>
                        <li style="--i:2;"><a href="https://www.instagram.com/abig.engine/" target="_blank" rel="noopener noreferrer"><i class="fab fa-instagram"></i></a></li>
                    </ul>
                </div>

                <div class="nav-actions">
                    <div class="search-container" id="search-container">
                        <button id="search-icon-btn" class="search-icon-btn" aria-label="Open Search">
                            <i class="fas fa-search"></i>
                        </button>
                        <div id="search-bar" class="search-bar hidden">
                            <input type="text" id="search-input" placeholder="Search for services...">
                            <button id="search-close-btn" class="search-close-btn" aria-label="Close Search">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                        <div id="search-results" class="search-results-container hidden">
                            <!-- Search results will be injected here -->
                        </div>
                    </div>
                    <div class="extras">
                        <div class="car-selector-trigger" id="car-selector-trigger">
                            <div class="car-info">
                                <i class="fas fa-car-alt"></i>
                                <span>Select Your Car</span>
                            </div>
                            <i class="fas fa-chevron-right"></i>
                        </div>

                        <div class="cart-icon-container" id="cart-icon-container" aria-label="View Cart" role="button"
                            tabindex="0">
                            <i class="fas fa-shopping-cart"></i>
                            <span id="cart-item-count" class="cart-item-count hidden">0</span>
                        </div>

                        <button id="profile-action-btn" class="profile-section profile-button">
                            <div id="logged-out-view" class="profile-state-view">
                                <i class="fas fa-user-circle"></i>
                                <span>My Profile</span>
                            </div>
                            <div id="logged-in-view" class="profile-state-view hidden">
                                <i class="fas fa-user-circle"></i>
                                <span id="user-display">My Profile</span>
                            </div>
                        </button>
                    </div>
                </div>
            </div>
        </nav>

        <!-- ..................End Navbar................... -->

        <main id="page-content">
            ${content}
            <div id="about-us-content" class="hidden"></div>
            ${content && content.includes('id="all-services-content"') ? '' : '<div id="all-services-content" class="hidden service-page-container"></div>'}
            <div id="car-wash-content" class="hidden service-page-container"></div>
            <div id="battery-replacement-content" class="hidden service-page-container"></div>
            <div id="tyre-replacement-content" class="hidden service-page-container"></div>
            <div id="car-care-content" class="hidden service-page-container"></div>
            ${content && content.includes('id="ppf-ceramic-graphene-content"') ? '' : '<div id="ppf-ceramic-graphene-content" class="hidden service-page-container ppf-page-shell"></div>'}
            <div id="servicing-content" class="hidden service-page-container"></div>
            <div id="denting-painting-content" class="hidden service-page-container"></div>
            <div id="our-products-content" class="hidden service-page-container"></div>
            <div id="spare-parts-content" class="hidden service-page-container"></div>
            <div id="service-detail-page-content" class="hidden"></div>
            <div id="my-order-content" class="hidden service-page-container"></div>
            <div id="my-orders-list-content" class="hidden service-page-container"></div>
            <div id="order-details-content" class="hidden service-page-container checkout-container"></div>
            <div id="payment-method-content" class="hidden service-page-container checkout-container"></div>
            <div id="order-confirmation-content" class="hidden service-page-container checkout-container"></div>
            <div id="legal-policies-content" class="hidden"></div>
            <div id="areas-content" class="hidden service-page-container"></div>
        </main>

        <!-- Floating Action Buttons -->
        <div class="fab-container">
            <a href="#" id="enquiry-fab" aria-label="Make an Enquiry" role="button">
                <i class="fas fa-comment-dots"></i>
            </a>
            <a href="https://wa.me/919403893552" id="whatsapp-fab" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp Support">
                <i class="fab fa-whatsapp"></i>
            </a>
        </div>

        <!-- Mobile Bottom Navigation -->
        <div id="mobile-bottom-nav">
            <a href="/home" class="nav-item active" id="mobile-nav-home" data-nav-link>
                <i class="fas fa-home"></i>
                <span>Home</span>
            </a>
            <a href="/services" class="nav-item" id="mobile-nav-services" data-nav-link>
                <i class="fas fa-cogs"></i>
                <span>Services</span>
            </a>
            <a href="/my-orders-list" class="nav-item" id="mobile-nav-orders" data-nav-link>
                <i class="fas fa-box-open"></i>
                <span id="mobile-order-count" class="cart-item-count hidden">0</span>
                <span>Orders</span>
            </a>
            <button class="nav-item" id="mobile-profile-btn">
                <i class="fas fa-user-circle"></i>
                <span>Profile</span>
            </button>
        </div>

        <!-- ..................Start Footer Section................... -->
        <footer class="footer">
            <div class="container footer-container">
                 <div class="footer-col">
                    <div class="logo" id="footer-logo">
                         <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/logo/bigengine%203.png" alt="A Big Engine Logo" loading="lazy">
                    </div>
                    <p>Redefining car care with quality, convenience, and trust. Your vehicle deserves the best, and we deliver it right to your doorstep.</p>
                    <div class="footer-socials">
                        <a href="https://www.facebook.com/abigengine" target="_blank" rel="noopener noreferrer"><i class="fab fa-facebook"></i><span class="sr-only">(opens in new tab)</span></a>
                        <a href="https://www.instagram.com/abig.engine/" target="_blank" rel="noopener noreferrer"><i class="fab fa-instagram"></i><span class="sr-only">(opens in new tab)</span></a>
                        <a href="https://wa.me/919403893552" target="_blank" rel="noopener noreferrer"><i class="fab fa-whatsapp"></i><span class="sr-only">(opens in new tab)</span></a>
                        <a href="https://www.linkedin.com/company/a-big-engine/" target="_blank" rel="noopener noreferrer"><i class="fab fa-linkedin"></i></a>
                        <a href="https://twitter.com" target="_blank" rel="noopener noreferrer"><i class="fab fa-twitter"></i></a>
                       
                    </div>
                </div>

                <div class="footer-col">
                    <h4>Quick Links</h4>
                    <ul>
                        <li><a href="/home" id="footer-nav-home" data-nav-link>Home</a></li>
                        <li><a href="/services" id="footer-nav-services" data-nav-link>Services</a></li>
                        <li><a href="/areas" id="footer-nav-areas" data-nav-link>Service Areas</a></li>
                        <li><a href="/about-us" id="footer-nav-about" data-nav-link>About Us</a></li>
                        <li><a href="/about-us" data-nav-link>Contact Us</a></li>
                    </ul>
                </div>

                <div class="footer-col">
                    <h4>Our Services</h4>
                    <ul>
                        <li><a href="/services/car-wash" data-nav-link>Car Wash</a></li>
                        <li><a href="/services/our-products" data-nav-link>Our Products</a></li>
                        <li><a href="/services/car-care" data-nav-link>Detailing &amp; Paint Correction</a></li>
                        <li><a href="/services/ppf-ceramic-graphene" data-nav-link>PPF, Ceramic &amp; Graphene</a></li>
                        <li><a href="/services/servicing" data-nav-link>Servicing</a></li>
                        <li><a href="/services/denting-painting" data-nav-link>Denting &amp; Painting</a></li>
                        <li><a href="/services/spare-parts" data-nav-link>Spare Parts</a></li>
                    </ul>
                </div>

                <div class="footer-col">
                    <h4>Contact Us</h4>
                    <p><i class="fas fa-map-marker-alt"></i> Krishnanagar,Nadia,741101</p>
                    <p><i class="fas fa-phone"></i> +91 9403893552</p>
                    <p><i class="fas fa-envelope"></i> support@abigengine.com</p>
                </div>

                <div class="footer-col">
                    <h4>Theme</h4>
                    <ul class="theme-switcher">
                        <li><a href="#" data-theme="default">Default</a></li>
                        <li><a href="#" data-theme="dark">Dark Mode</a></li>
                        <li><a href="#" data-theme="corporate">Corporate</a></li>
                    </ul>
                </div>
            </div>
            <div class="footer-bottom">
                <p>&copy; 2024 A Big Engine. All Rights Reserved.</p>
            </div>
        </footer>
        <!-- ..................End Footer Section................... -->

        <!-- Modals and other hidden elements are here, but omitted for brevity in template -->
        <!-- The client-side JS will hydrate these from the main index.html structure -->
        
        <script id="initial-state" type="application/json">
            ${JSON.stringify(initialState || {})}
        </script>
        
        <script type="module" src="/index.js" defer></script>
    </body>
    </html>
    `;
}