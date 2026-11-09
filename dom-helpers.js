export const setAsyncImage = (imgElement, url, sizesAttr = '100vw') => {
    if (!imgElement || !imgElement.parentElement) return;

    imgElement.decoding = 'async';
    if (!imgElement.hasAttribute('loading')) imgElement.loading = 'lazy';

    const parent = imgElement.parentElement;
    const loadingContainer = parent.tagName === 'PICTURE' ? parent.parentElement : parent;
    loadingContainer?.classList.remove('error', 'no-image', 'loading');

    const trimmedUrl = (typeof url === 'string') ? url.trim() : '';
    if (!trimmedUrl || trimmedUrl === 'undefined' || trimmedUrl.includes('.mp4')) {
        loadingContainer?.classList.add('no-image');
        return;
    }

    loadingContainer?.classList.add('loading');

    // Decode as much as possible to get a clean raw path
    let decodedUrl = trimmedUrl;
    try {
        let prev;
        do {
            prev = decodedUrl;
            decodedUrl = decodeURIComponent(decodedUrl);
        } while (decodedUrl !== prev);
    } catch (e) {
        decodedUrl = trimmedUrl;
    }

    const handleLoad = () => loadingContainer?.classList.remove('loading');
    const handleError = () => {
        if (imgElement.dataset.triedOriginal !== 'true') {
            imgElement.dataset.triedOriginal = 'true';
            imgElement.removeAttribute('srcset');
            imgElement.removeAttribute('sizes');
            const picture = imgElement.closest('picture');
            if (picture) picture.querySelectorAll('source').forEach(s => s.remove());
            // If the responsive attempt failed, try the original trimmed URL exactly as provided
            imgElement.src = trimmedUrl;
            return;
        }
        loadingContainer?.classList.remove('loading');
        loadingContainer?.classList.add('error');
    };

    imgElement.onload = handleLoad;
    imgElement.onerror = handleError;
    imgElement.dataset.triedOriginal = 'false';

    const originalExtension = decodedUrl.split('.').pop().toLowerCase().split('?')[0];
    const supportedFormats = ['jpg', 'jpeg', 'png'];
    // Expanded regex to catch & (encoded as %26), + (encoded as %2B), (), and spaces.
    // These paths are usually from manual uploads and don't have responsive variants.
    const hasComplexChars = /[\(\)\s\+&%]/.test(decodedUrl);

    if (!supportedFormats.includes(originalExtension) || hasComplexChars) {
        // Just use the original URL, but ensure it's encoded once correctly
        imgElement.src = encodeURI(decodedUrl).replace(/%25/g, '%');
        return;
    }

    const SIZES = { s: 400, m: 800, l: 1200 };
    const generateSrcset = (baseUrl, format) => {
        const lastDotIndex = baseUrl.lastIndexOf('.');
        if (lastDotIndex === -1) return '';
        const base = baseUrl.substring(0, lastDotIndex);
        return Object.entries(SIZES).map(([suffix, width]) => {
            const path = `${base}-${suffix}.${format}`;
            return `${encodeURI(path)} ${width}w`;
        }).join(', ');
    };

    const picture = parent.tagName === 'PICTURE' ? parent : document.createElement('picture');
    picture.querySelectorAll('source').forEach(s => s.remove());

    const webpSource = document.createElement('source');
    webpSource.type = 'image/webp';
    webpSource.srcset = generateSrcset(decodedUrl, 'webp');
    webpSource.sizes = sizesAttr;

    const originalSource = document.createElement('source');
    originalSource.type = `image/${originalExtension === 'jpg' ? 'jpeg' : originalExtension}`;
    originalSource.srcset = generateSrcset(decodedUrl, originalExtension);
    originalSource.sizes = sizesAttr;

    picture.appendChild(webpSource);
    picture.appendChild(originalSource);

    const base = decodedUrl.substring(0, decodedUrl.lastIndexOf('.'));
    imgElement.src = encodeURI(`${base}-m.${originalExtension}`);
    imgElement.srcset = originalSource.srcset;
    imgElement.sizes = sizesAttr;

    if (parent.tagName !== 'PICTURE') {
        parent.insertBefore(picture, imgElement);
        picture.appendChild(imgElement);
    }
};

export const showLoadingOverlay=(show,text='Loading...')=>{const overlay=document.getElementById('loading-overlay');if(!overlay)return;const textSpan=overlay.querySelector('span');if(textSpan)textSpan.textContent=text;overlay.classList.toggle('hidden',!show);};export const parseTyreTitle=(title)=>{const specRegex=/(?<width>\d+)\/(?<profile>\d+)\s*R(?<radius>\d+)\s+(?<loadIndex>\d+)(?<speedRating>[A-Za-z])$/;const specMatch=title.match(specRegex);if(specMatch&&specMatch.groups&&typeof specMatch.index==='number'){const brandAndModelStr=title.substring(0,specMatch.index).trim();const brandModelParts=brandAndModelStr.split(/\s+/);if(brandModelParts.length<2)return null;const brand=brandModelParts[0];const model=brandModelParts.slice(1).join(' ');return{brand:brand,model:model,width:specMatch.groups.width,profile:specMatch.groups.profile,radius:specMatch.groups.radius,loadIndex:specMatch.groups.loadIndex,speedRating:specMatch.groups.speedRating.toUpperCase(),};}
return null;};export function debounce(func,waitFor){let timeout=null;return(...args)=>{if(timeout){clearTimeout(timeout);}
timeout=setTimeout(()=>func(...args),waitFor);};}
export const slugify=(text)=>{if(typeof text!=='string')return'';return text.toString().toLowerCase().trim().replace(/\s+/g,'-').replace(/[^\w-]+/g,'').replace(/--+/g,'-');};
export const slugToTitle = (slug) => {
    if (typeof slug !== 'string') return '';
    return slug
        .split('-')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
};
export const setButtonLoadingState=(button,isLoading)=>{if(!button)return;if(isLoading){if(!button.dataset.originalContent){button.dataset.originalContent=button.innerHTML;}
button.disabled=true;button.classList.add('loading');button.innerHTML='<span class="spinner"></span>';}else{if(button.dataset.originalContent){button.innerHTML=button.dataset.originalContent;delete button.dataset.originalContent;}
button.disabled=false;button.classList.remove('loading');}};export const createPriceDisplay=(price,mrp,isDynamic=false)=>{const container=document.createElement('div');container.className='price-line';if(!price&&!mrp)return{element:container,discount:0};const numericPrice=parseFloat(String(price||0).replace(/[^\d.]/g,''));const numericMrp=mrp?parseFloat(String(mrp).replace(/[^\d.]/g,'')):0;let discount=0;const priceLabel=isDynamic?'From ':'';const offerPriceEl=document.createElement('span');offerPriceEl.className='offer-price';offerPriceEl.textContent=`${priceLabel}₹${numericPrice.toLocaleString()}`;container.appendChild(offerPriceEl);if(numericMrp>numericPrice){discount=Math.round(((numericMrp-numericPrice)/numericMrp)*100);const mrpEl=document.createElement('del');mrpEl.className='mrp-price';mrpEl.textContent=`₹${numericMrp.toLocaleString()}`;container.appendChild(mrpEl);if(discount>0){const discountEl=document.createElement('span');discountEl.className='discount';discountEl.textContent=`${discount}% OFF`;container.appendChild(discountEl);}}
return{element:container,discount};};

export const initScrollAnimations = () => {
    const observerOptions = {
        root: null,
        rootMargin: '0px',
        threshold: 0.1
    };

    const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('revealed');
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);

    const elementsToObserve = ['.reveal-element', '.service-grid-card', '.tyre-card', '.battery-product-card', '.reel-card', '.how-box'];

    const observeElements = () => {
        const selector = elementsToObserve.join(',');
        document.querySelectorAll(`${selector}:not(.observed)`).forEach(el => {
            if(!el.classList.contains('reveal-element')) {
                el.classList.add('reveal-element');
            }
            observer.observe(el);
            el.classList.add('observed');
        });
    };

    observeElements();

    const mutationObserver = new MutationObserver(() => {
        observeElements();
    });

    const pageContent = document.getElementById('page-content');
    if (pageContent) {
        mutationObserver.observe(pageContent, { childList: true, subtree: true });
    }
};