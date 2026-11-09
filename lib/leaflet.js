let leafletPromise = null;

export const loadLeaflet = () => {
    if (!leafletPromise) {
        leafletPromise = new Promise((resolve, reject) => {
            if (window.L) {
                return resolve();
            }

            // Both the script AND its stylesheet must finish loading before L.map()
            // is safe to call - resolving as soon as the script loads (without waiting
            // for the CSS) renders an unstyled, unsized map with floating markers.
            let cssLoaded = false;
            let scriptLoaded = false;
            const tryResolve = () => { if (cssLoaded && scriptLoaded) resolve(); };

            const cssLink = document.createElement('link');
            cssLink.id = 'leaflet-css';
            cssLink.rel = 'stylesheet';
            cssLink.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
            cssLink.onload = () => { cssLoaded = true; tryResolve(); };
            cssLink.onerror = () => { cssLoaded = true; tryResolve(); }; // don't block forever if the CSS fails
            document.head.appendChild(cssLink);

            const script = document.createElement('script');
            script.id = 'leaflet-script';
            script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
            script.onload = () => { scriptLoaded = true; tryResolve(); };
            script.onerror = () => {
                console.error('Failed to load Leaflet script.');
                reject(new Error('Failed to load map library.'));
            };
            document.head.appendChild(script);
        });
    }
    return leafletPromise;
};
