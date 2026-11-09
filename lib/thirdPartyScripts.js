let scriptsLoaded = false;

function loadAnalyticsScripts() {
    if (scriptsLoaded) return;
    scriptsLoaded = true;

    // --- Google Tag Manager ---
    (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
    new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
    j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
    'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
    })(window,document,'script','dataLayer','GTM-PRKCQJCS');

    // --- Google Analytics (gtag.js) ---
    const gtagScript = document.createElement('script');
    gtagScript.async = true;
    gtagScript.src = 'https://www.googletagmanager.com/gtag/js?id=G-H8GVZRXJLZ';
    document.head.appendChild(gtagScript);

    const gtagConfigScript = document.createElement('script');
    gtagConfigScript.innerHTML = `
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', 'G-H8GVZRXJLZ');
    `;
    document.head.appendChild(gtagConfigScript);

    // --- Meta Pixel (moved out of index.html <head> so its 105KB download
    // doesn't compete with the hero image during initial page load) ---
    !function(f,b,e,v,n,t,s)
    {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
    n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t,s)}(window, document,'script',
    'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', '1530660441232872');
    window.fbq('track', 'PageView');

    console.log("Analytics scripts loaded on user interaction.");
}

export function initializeDelayedScripts() {
    // These events signal user interaction.
    const interactionEvents = ['scroll', 'mousemove', 'touchstart', 'click'];

    interactionEvents.forEach(event => {
        window.addEventListener(event, loadAnalyticsScripts, { once: true, passive: true });
    });

    // Fallback: users who never interact (and the Meta Pixel's PageView) still
    // get analytics a few seconds after the page finishes loading.
    const scheduleFallback = () => setTimeout(loadAnalyticsScripts, 5000);
    if (document.readyState === 'complete') {
        scheduleFallback();
    } else {
        window.addEventListener('load', scheduleFallback, { once: true });
    }
}
