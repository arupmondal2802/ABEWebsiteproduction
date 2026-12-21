import{MAIN_BACKEND_URL,MSG91_WIDGET_ID,MSG91_TOKEN_AUTH}from'./config.js';import{slugify}from'./dom-helpers.js';import{normalizeBannersList}from'./lib/bannerHelpers.js';export let carDatabase=null;export let services=[];export let addons=[];export let reviews=[];export let reels=[];export let testimonials=[];export let banners=[];export let bookings=[];export let userOrders=[];export let hubs=[];export let slotBlocks=[];export let coupons=[];export const setHubs=(data)=>{hubs=data||[];};export const setSlotBlocks=(data)=>{slotBlocks=data||[];};export const setCoupons=(data)=>{coupons=data||[];};export const PRODUCTS_PER_PAGE=12;export const setCarDatabase=(data)=>{carDatabase=data;if(typeof window!=='undefined'&&typeof CustomEvent==='function'){window.dispatchEvent(new CustomEvent('car-database-loaded',{detail:data}));}};export const setServices=(data)=>{const existingIds=new Set(services.map(s=>s.id));const uniqueNewServices=data.filter(s=>s&&s.id&&!existingIds.has(s.id));const processedNewServices=uniqueNewServices.map(service=>{const sanitizedService={...service,slug:slugify(service.title)};if(sanitizedService.segment&&sanitizedService.segment.trim().toLowerCase()==='tyre replacement'){
    let processedUrls = [];
    const imageUrlsValue = sanitizedService.imageUrls;

    if (Array.isArray(imageUrlsValue)) {
        processedUrls = [...imageUrlsValue];
    } else if (typeof imageUrlsValue === 'string' && imageUrlsValue.trim()) {
        const trimmed = imageUrlsValue.trim();
        if (trimmed.startsWith('[')) {
            try {
                processedUrls = JSON.parse(trimmed.replace(/'/g, '"'));
            } catch (e) {
                processedUrls = trimmed.match(/https?:\/\/[^\s",\[\]{}]+/g) || [];
            }
        } else {
            processedUrls = trimmed.split(',').map(u => u.trim());
        }
    }

    const collectedUrls = [...processedUrls];
    for (let i = 1; i <= 20; i++) {
        const key = `imageUrl_${i}`;
        if (sanitizedService[key] && typeof sanitizedService[key] === 'string' && sanitizedService[key].trim()) {
            collectedUrls.push(sanitizedService[key].trim());
            delete sanitizedService[key];
        }
    }
    
    sanitizedService.imageUrls = [...new Set(collectedUrls.filter(Boolean))];
}
const fieldsToSanitize=['sizePricing','mrp','includedFeatures','galleryUrls','addons'];fieldsToSanitize.forEach(field=>{const value=sanitizedService[field];if(typeof value==='string'&&value.trim()){let cleanValue=value.trim();while(cleanValue.startsWith('"')&&cleanValue.endsWith('"')){cleanValue=cleanValue.slice(1,-1);}
try{sanitizedService[field]=JSON.parse(cleanValue);}catch(e){try{const keysQuoted=cleanValue.replace(/([{,]\s*)(\w+)(\s*:)/g,'$1"$2"$3');const allDoubleQuoted=keysQuoted.replace(/'/g,'"');sanitizedService[field]=JSON.parse(allDoubleQuoted);}catch(e2){if(field==='galleryUrls' || field==='imageUrls'){const urls=cleanValue.match(/https?:\/\/[^\s"\]}]+(?:\.[a-zA-Z0-9]+)?/g);sanitizedService[field]=urls||[];}else{sanitizedService[field]=(field==='sizePricing'||field==='mrp'?{}:[]);}}}}else if(!value){sanitizedService[field]=(field==='sizePricing'||field==='mrp'?{}:[]);}});return sanitizedService;});services.push(...processedNewServices);};export const setAddons=(data)=>{addons=data;};export const setReviews=(data)=>{reviews=data;};export const setReels=(data)=>{reels=data;};export const setTestimonials=(data)=>{testimonials=data;};export const setBanners=(data)=>{banners=normalizeBannersList(data);};export const setBookings=(data)=>{bookings=data;};export const setUserOrders=(data)=>{userOrders=data;};export let backendUrl=MAIN_BACKEND_URL.startsWith('REPLACE_WITH')?'':MAIN_BACKEND_URL;export let msg91WidgetId=MSG91_WIDGET_ID.startsWith('REPLACE_WITH')?'':MSG91_WIDGET_ID;export let msg91TokenAuth=MSG91_TOKEN_AUTH.startsWith('REPLACE_WITH')?'':MSG91_TOKEN_AUTH;export const setBackendUrl=(url)=>{backendUrl=url;};export const setMsg91WidgetId=(id)=>{msg91WidgetId=id;};export const setMsg91TokenAuth=(token)=>{msg91TokenAuth=token;};export let isLoggedIn=false;export let userDetails=null;export let cart=[];export let currentOrder={paymentMethod:''};export let selectionState={step:'brand',brand:null,model:null,variant:null};export let tyreFilters={brand:'',width:'',profile:'',radius:''};export let carWashPriceFilter={max:null};export let guestSelectedCar=null;export let guestPincode=null;export let deliveryCharge=null;export let pagination={'car-wash':1,'battery-replacement':1,'tyre-replacement':1,'car-care':1,'ppf-ceramic-graphene':1,'servicing':1,'denting-painting':1,};export let currentBookingServiceId=null;export let currentBookingSelection={date:null,time:null};export let currentBookingIsBuyNow=false;export let currentReviewServiceId=null;export let mediaUploadTargetInputId=null;export let tempAuthMobile=null;export let authRedirectsToCheckout=false;export let userLocation=null;export const setPageForCategory=(category,page)=>{if(pagination.hasOwnProperty(category)){pagination[category]=page;}};export const setTyreFilters=(filters)=>{tyreFilters=filters;};export const setCarWashPriceFilter=(filter)=>{carWashPriceFilter=filter;};export const resetTyreFilters=()=>{setTyreFilters({brand:'',width:'',profile:'',radius:''});};export const resetCarWashPriceFilter=()=>{setCarWashPriceFilter({max:null});};export let sessionPriceCar=null;let lastActiveCarIdentity='';const getActiveCarIdentity=(carInfo)=>{const v=carInfo?.selectedVariant;if(!v)return'';return[v.brand||'',v.model||'',v.name||'',v.tag||'',v.fuel_type||''].map(s=>String(s).trim().toLowerCase()).join('|');};const notifyActiveCarChanged=()=>{if(typeof window==='undefined'||typeof CustomEvent!=='function')return;const activeCar=getActiveCarInfo();const identity=getActiveCarIdentity(activeCar);if(identity===lastActiveCarIdentity)return;lastActiveCarIdentity=identity;window.dispatchEvent(new CustomEvent('active-car-changed',{detail:activeCar}));};export const setSessionPriceCar=(car)=>{sessionPriceCar=car||null;updateTyreFiltersFromUserCar();};export const getActiveCarInfo=()=>sessionPriceCar||(isLoggedIn?userDetails:guestSelectedCar);export const updateTyreFiltersFromUserCar=()=>{const variant=getActiveCarInfo()?.selectedVariant;if(variant?.front_tyres){const{width,profile,radius}=variant.front_tyres;setTyreFilters({brand:'',width:width||'',profile:profile||'',radius:radius||'',});}else{resetTyreFilters();}notifyActiveCarChanged();};export const setCurrentBookingServiceId=(id)=>{currentBookingServiceId=id;};export const setCurrentBookingSelection=(selection)=>{currentBookingSelection=selection;};export const setCurrentBookingIsBuyNow=(isBuyNow)=>{currentBookingIsBuyNow=isBuyNow;};export const setCurrentReviewServiceId=(id)=>{currentReviewServiceId=id;};export const setMediaUploadTargetInputId=(id)=>{mediaUploadTargetInputId=id;};export const setTempAuthMobile=(mobile)=>{tempAuthMobile=mobile;};export const setAuthRedirect=(value)=>{authRedirectsToCheckout=value;};export const setGuestSelectedCar=(car)=>{guestSelectedCar=car;if(car){localStorage.setItem('guestSelectedCar',JSON.stringify(car));}else{localStorage.removeItem('guestSelectedCar');}
updateTyreFiltersFromUserCar();};export const setGuestPincode=(pincode)=>{guestPincode=pincode;if(pincode){localStorage.setItem('guestPincode',pincode);}else{localStorage.removeItem('guestPincode');}};export const setLoggedIn=(status,details)=>{isLoggedIn=status;if(status&&details){if(details.profile.selectedVariant&&typeof details.profile.selectedVariant==='string'){try{details.profile.selectedVariant=JSON.parse(details.profile.selectedVariant);}catch(e){(details.profile).selectedVariant=undefined;}}
if(details.profile){if(!Array.isArray(details.profile.garageCars))details.profile.garageCars=[];if(details.profile.mobile)details.profile.mobile=String(details.profile.mobile);}
sessionPriceCar=null;setGuestSelectedCar(null);setGuestPincode(null);userDetails=details.profile;setUserOrders(details.orders);localStorage.setItem('loggedInUserSession',JSON.stringify(details));updateTyreFiltersFromUserCar();}else{sessionPriceCar=null;userDetails=null;setUserOrders([]);cart=[];clearStoredCart();localStorage.removeItem('loggedInUserSession');setGuestPincode(null);updateTyreFiltersFromUserCar();}};export const setSessionData=(profile,orders)=>{isLoggedIn=true;if(profile.selectedVariant&&typeof profile.selectedVariant==='string'){try{profile.selectedVariant=JSON.parse(profile.selectedVariant);}catch(e){(profile).selectedVariant=undefined;}}
if(profile){if(!Array.isArray(profile.garageCars))profile.garageCars=[];if(profile.mobile)profile.mobile=String(profile.mobile);}
userDetails=profile;setUserOrders(orders);updateTyreFiltersFromUserCar();};export const setUserDetails=(details)=>{if(details){if(!Array.isArray(details.garageCars))details.garageCars=[];if(details.mobile)details.mobile=String(details.mobile);}
userDetails=details;if(isLoggedIn&&userDetails){const sessionData={profile:userDetails,orders:userOrders};localStorage.setItem('loggedInUserSession',JSON.stringify(sessionData));}
updateTyreFiltersFromUserCar();};export const setCart=(newCart)=>{cart=Array.isArray(newCart)?newCart:[];persistCart();};export const setCurrentOrderPaymentMethod=(method)=>{currentOrder.paymentMethod=method;};export const setSelectionState=(state)=>{selectionState=state;};export const resetSelectionState=()=>{selectionState={step:'brand',brand:null,model:null,variant:null};};export const setUserLocation=location=>{userLocation=location;};export const setDeliveryCharge=charge=>{deliveryCharge=charge;};
export let currentCarDetailId = null;
export const setCurrentCarDetailId = (id) => { currentCarDetailId = id; };
export let addCarMode = false;
export const setAddCarMode = (mode) => { addCarMode = mode; };

export let appliedCoupon = null;
export const setAppliedCoupon = (coupon) => { appliedCoupon = coupon; };

export let homepageDataLoaded = false;
export const setHomepageDataLoaded = (loaded) => { homepageDataLoaded = loaded; };

export let addonAvailability = [];
export const setAddonAvailability = (data) => { addonAvailability = data || []; };

export let ppfStudioConfig = null;
export const setPpfStudioConfig = (config) => { ppfStudioConfig = config || null; };

// --- Cart persistence ---
// The cart lived only in this module's memory, so every page refresh - or following any link that
// reloads the document - silently emptied it. Every cart write already goes through setCart(), so
// saving there is enough to cover add / remove / quantity / clear. restoreCart() is called once
// during app init, before the first render, so the badge and the cart page are correct on load.
const CART_STORAGE_KEY = 'abe_cart';
const persistCart = () => {
    try {
        if (cart && cart.length) localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
        else localStorage.removeItem(CART_STORAGE_KEY);
    } catch (e) {
        // Private mode or a full quota: the cart still works for this session, it just won't survive
        // a refresh. Never let this break adding to cart.
        console.warn('Could not save cart to storage:', e);
    }
};
export const restoreCart = () => {
    try {
        const saved = localStorage.getItem(CART_STORAGE_KEY);
        if (!saved) return;
        const parsed = JSON.parse(saved);
        // Assign directly rather than via setCart, so restoring doesn't immediately write back.
        if (Array.isArray(parsed)) cart = parsed;
    } catch (e) {
        console.warn('Could not restore saved cart:', e);
        try { localStorage.removeItem(CART_STORAGE_KEY); } catch (_) { /* nothing more we can do */ }
    }
};
export const clearStoredCart = () => {
    try { localStorage.removeItem(CART_STORAGE_KEY); } catch (e) { /* nothing more we can do */ }
};
