export const GTM_CONTAINER_ID = 'GTM-PRKCQJCS';
export const GA4_MEASUREMENT_ID = 'G-H8GVZRXJLZ';
export const META_PIXEL_ID = '1530660441232872';

let scriptsLoaded = false;

/**
 * Installs synchronous dataLayer, gtag, and Meta Pixel (fbq) queue stubs
 * before initial navigation runs so early PageView / ViewContent / ecommerce
 * events are never dropped while external scripts wait for interaction/idle.
 */
export function ensureAnalyticsStubs() {
    if (typeof window === 'undefined') return;

    window.dataLayer = window.dataLayer || [];

    if (typeof window.gtag !== 'function') {
        window.gtag = function gtag() {
            window.dataLayer.push(arguments);
        };
    }

    if (!window.__abeGtagInitialized) {
        window.__abeGtagInitialized = true;
        window.gtag('js', new Date());
        // trackPageView() handles initial + SPA page_view calls cleanly without double-counting.
        window.gtag('config', GA4_MEASUREMENT_ID, { send_page_view: false });
    }

    if (typeof window.fbq !== 'function') {
        const fbqStub = function () {
            if (fbqStub.callMethod) {
                fbqStub.callMethod.apply(fbqStub, arguments);
            } else {
                fbqStub.queue.push(arguments);
            }
        };
        if (!window._fbq) window._fbq = fbqStub;
        fbqStub.push = fbqStub;
        fbqStub.loaded = true;
        fbqStub.version = '2.0';
        fbqStub.queue = [];
        window.fbq = fbqStub;
    }

    if (!window.__abeFbqInitialized) {
        window.__abeFbqInitialized = true;
        window.fbq('init', META_PIXEL_ID);
    }
}

export function loadAnalyticsScripts() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    ensureAnalyticsStubs();

    if (scriptsLoaded) return;
    scriptsLoaded = true;

    const head = document.head || document.getElementsByTagName('head')[0] || document.documentElement;

    // --- Google Tag Manager ---
    if (!document.querySelector(`script[src*="googletagmanager.com/gtm.js?id=${GTM_CONTAINER_ID}"]`)) {
        window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        const gtmScript = document.createElement('script');
        gtmScript.async = true;
        gtmScript.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_CONTAINER_ID}`;
        head.appendChild(gtmScript);
    }

    // --- Google Analytics (gtag.js) ---
    if (!document.querySelector(`script[src*="googletagmanager.com/gtag/js?id=${GA4_MEASUREMENT_ID}"]`)) {
        const gtagScript = document.createElement('script');
        gtagScript.async = true;
        gtagScript.src = `https://www.googletagmanager.com/gtag/js?id=${GA4_MEASUREMENT_ID}`;
        head.appendChild(gtagScript);
    }

    // --- Meta Pixel (inject directly so pre-created fbq stub doesn't short-circuit download) ---
    if (!document.querySelector('script[src*="connect.facebook.net/en_US/fbevents.js"]')) {
        const fbScript = document.createElement('script');
        fbScript.async = true;
        fbScript.src = 'https://connect.facebook.net/en_US/fbevents.js';
        head.appendChild(fbScript);
    }
}

export function initializeDelayedScripts() {
    if (typeof window === 'undefined') return;

    // Install queue stubs synchronously before initial route tracking fires.
    ensureAnalyticsStubs();

    const interactionEvents = ['scroll', 'mousemove', 'touchstart', 'click', 'keydown'];
    interactionEvents.forEach((event) => {
        window.addEventListener(event, loadAnalyticsScripts, { once: true, passive: true });
    });

    // Load quickly on idle / short timeout (1.5s) after initial paint so quick visits still fire beacons.
    const scheduleFallback = () => {
        if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(() => loadAnalyticsScripts(), { timeout: 1500 });
        }
        setTimeout(loadAnalyticsScripts, 1500);
    };

    if (document.readyState === 'complete') {
        scheduleFallback();
    } else {
        window.addEventListener('load', scheduleFallback, { once: true });
    }
}
