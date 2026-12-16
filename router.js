


import*as state from'./state.js';import * as analytics from './analytics.js';import { updatePageMetadata } from './lib/utils.js';const hideAllPages=()=>{const allContentIds=['home-content','about-us-content','all-services-content','car-wash-content','battery-replacement-content','tyre-replacement-content','car-care-content','ppf-ceramic-graphene-content','service-detail-page-content','my-order-content','my-orders-list-content','order-details-content','payment-method-content','order-confirmation-content','legal-policies-content','servicing-content','denting-painting-content','our-products-content','spare-parts-content','my-cars-content','car-detail-content','admin-content','areas-content'];allContentIds.forEach(id=>document.getElementById(id)?.classList.add('hidden'));document.getElementById('nav-back-btn')?.classList.add('hidden');};let clearPageIntervals=()=>{};let isNavigating = false;

export async function showPage(pageName,serviceId,serviceSlug){
    if (isNavigating) return;
    isNavigating = true;

    // Leaving the page cancels an in-flight "Add New Car" (the flow never navigates mid-way, so
    // reaching here means it was abandoned). Without this, the browser back button - which skips
    // navigate() and its modal cleanup entirely - left addCarMode stuck on. See index.js.
    state.setAddCarMode(false);

    const pageContent = document.getElementById('page-content');
    if (pageContent) pageContent.style.opacity = 0;
    // Short delay to allow opacity transition to start
    await new Promise(resolve => setTimeout(resolve, 50));

    hideAllPages();
    clearPageIntervals();
    const checkoutPages=['my-order','order-details','payment-method','order-confirmation'];
    if(!state.isLoggedIn&&!checkoutPages.includes(pageName)){
        state.setUserDetails(null);
    }

    const servicePages=['services','car-wash','battery-replacement','tyre-replacement','car-care','ppf-ceramic-graphene','service-detail','servicing','denting-painting','our-products','spare-parts'];
    const isHomePage=pageName==='home';
    const isAboutPage=pageName==='about-us';
    const isServicePage=servicePages.includes(pageName);
    document.querySelectorAll('#nav-home, #footer-nav-home, #mobile-nav-home').forEach(el=>el.classList.toggle('active',isHomePage));
    document.querySelectorAll('#nav-about, #footer-nav-about').forEach(el=>el.classList.toggle('active',isAboutPage));
    // Products has its own entry in the top nav and the mobile bottom bar, so the "Services" links
    // only light up for the other service pages.
    const isProductsPage=pageName==='our-products';
    document.querySelectorAll('#nav-services, #footer-nav-services, #mobile-nav-services').forEach(el=>el.classList.toggle('active',isServicePage&&!isProductsPage));
    document.querySelectorAll('#nav-products, #mobile-nav-products').forEach(el=>el.classList.toggle('active',isProductsPage));
    const backBtn=document.getElementById('nav-back-btn');
    if(backBtn){
        backBtn.classList.toggle('hidden',isHomePage);
    }

    let activeContent=null;
    clearPageIntervals=()=>{};
    
    // Note: Initialization functions are intentionally NOT awaited to allow 
    // the page container (and skeletons) to be revealed immediately.
    switch(pageName){
        case'home':
            activeContent=document.getElementById('home-content');
            import('./pages/home.js').then(home => {
                home.initializeHomePage();
                home.startHomePageIntervals();
                clearPageIntervals=home.clearHomePageIntervals;
            });
            break;
        case'about-us':
            activeContent=document.getElementById('about-us-content');
            import('./pages/about.js').then(about => about.renderAboutUsPage());
            break;
        case'services':
            activeContent=document.getElementById('all-services-content');
            import('./pages/allServices.js').then(m => m.initializeAllServicesPage());
            break;
        case'car-wash':
            activeContent=document.getElementById('car-wash-content');
            import('./pages/carWash.js').then(carWash => carWash.initializeCarWashPage());
            break;
        case'battery-replacement':
            activeContent=document.getElementById('battery-replacement-content');
            import('./pages/batteryReplacement.js').then(battery => battery.initializeBatteryReplacementPage());
            break;
        case'tyre-replacement':
            activeContent=document.getElementById('tyre-replacement-content');
            import('./pages/tyreReplacement.js').then(tyre => {
                tyre.initializeTyreReplacementPage();
                tyre.startTyrePageIntervals();
                clearPageIntervals=tyre.clearTyrePageIntervals;
            });
            break;
        case'car-care':
            activeContent=document.getElementById('car-care-content');
            import('./pages/carCare.js').then(carCare => carCare.initializeCarCarePage());
            break;
        case'ppf-ceramic-graphene':
            activeContent=document.getElementById('ppf-ceramic-graphene-content');
            import('./pages/ppfCeramicGraphene.js').then(m => m.initializePpfCeramicGraphenePage());
            break;
        case'servicing':
            activeContent=document.getElementById('servicing-content');
            import('./pages/servicing.js').then(servicing => servicing.initializeServicingPage());
            break;
        case'denting-painting':
            activeContent=document.getElementById('denting-painting-content');
            import('./pages/dentingPainting.js').then(m => m.initializeDentingPaintingPage());
            break;
        case'our-products':
            activeContent=document.getElementById('our-products-content');
            import('./pages/products.js').then(products => {
                products.initializeProductsPage();
                clearPageIntervals=products.clearProductsPageIntervals;
            });
            break;
        case'spare-parts':
            activeContent=document.getElementById('spare-parts-content');
            import('./pages/spareParts.js').then(spareParts => spareParts.renderSparePartsPage());
            break;
        case'service-detail':
            activeContent=document.getElementById('service-detail-page-content');
            import('./pages/serviceDetail.js').then(serviceDetail => serviceDetail.initializeServiceDetailPage(serviceId,serviceSlug));
            break;
        case'areas':
            activeContent=document.getElementById('areas-content');
            import('./pages/areaLanding.js').then(m => m.initializeAreaLandingPage(serviceId));
            break;
        case'my-order':
            activeContent=document.getElementById('my-order-content');
            updatePageMetadata('My Cart | A Big Engine', 'Review your selected doorstep car services and checkout.');
            import('./pages/cart.js').then(cart => cart.renderOrderPage());
            break;
        case'my-orders-list':
            if(!state.isLoggedIn){
                import('./components/modals/authModal.js').then(({openAuthModal}) => openAuthModal());
                isNavigating=false;
                if (pageContent) pageContent.style.opacity = 1;
                return;
            }
            activeContent=document.getElementById('my-orders-list-content');
            updatePageMetadata('My Orders | A Big Engine', 'Track your A Big Engine doorstep car service orders.');
            import('./pages/myOrders.js').then(myOrders => myOrders.renderMyOrdersListPage());
            break;
        case'order-details':
            activeContent=document.getElementById('order-details-content');
            updatePageMetadata('Order Details | A Big Engine', 'Confirm your address and schedule slot for doorstep service.');
            import('./pages/checkout.js').then(checkout1 => checkout1.renderOrderDetailsPage());
            break;
        case'payment-method':
            activeContent=document.getElementById('payment-method-content');
            updatePageMetadata('Payment Method | A Big Engine', 'Choose your payment option for A Big Engine services.');
            import('./pages/checkout.js').then(checkout2 => checkout2.renderPaymentMethodPage());
            break;
        case'order-confirmation':
            activeContent=document.getElementById('order-confirmation-content');
            updatePageMetadata('Order Confirmed | A Big Engine', 'Your doorstep car service booking is confirmed.');
            import('./pages/checkout.js').then(checkout3 => checkout3.renderOrderConfirmationPage());
            break;
        case'legal-policies':
            activeContent=document.getElementById('legal-policies-content');
            updatePageMetadata('Legal Policies | A Big Engine', 'Terms, Privacy Policy, and Refund Policy for A Big Engine.');
            import('./pages/legal.js').then(legal => legal.renderLegalPoliciesPage());
            break;
        case'my-cars':
            activeContent=document.getElementById('my-cars-content');
            updatePageMetadata('My Garage | A Big Engine', 'Manage your saved cars for instant doorstep pricing.');
            import('./pages/myCars.js').then(m => m.renderMyCarsPage());
            break;
        case'car-detail':
            activeContent=document.getElementById('car-detail-content');
            updatePageMetadata('Car Details | A Big Engine', 'View vehicle details and tailored car care packages.');
            import('./pages/carDetail.js').then(m => m.renderCarDetailPage());
            break;
        case'admin':
            activeContent=document.getElementById('admin-content');
            updatePageMetadata('Admin Dashboard | A Big Engine', 'Admin management console.');
            import('./pages/admin.js').then(m => m.renderAdminPage());
            break;
        default:
            activeContent=document.getElementById('home-content');
            import('./pages/home.js').then(defaultHome => {
                defaultHome.initializeHomePage();
                defaultHome.startHomePageIntervals();
                clearPageIntervals=defaultHome.clearHomePageIntervals;
            });
            break;
    }

    if(activeContent){
        activeContent.classList.remove('hidden');
        window.scrollTo(0,0);
    }

    document.querySelectorAll('#mobile-bottom-nav .nav-item').forEach(el=>el.classList.remove('active'));
    const isOrderPage=pageName==='my-orders-list'||pageName==='my-order';
    document.getElementById('mobile-nav-home')?.classList.toggle('active',isHomePage);
    document.getElementById('mobile-nav-services')?.classList.toggle('active',isServicePage&&!isProductsPage);
    document.getElementById('mobile-nav-products')?.classList.toggle('active',isProductsPage);
    document.getElementById('mobile-nav-orders')?.classList.toggle('active',isOrderPage);
    
    // Dynamically import profileModal to update UI only when needed, 
    // preventing it from blocking initial load.
    import('./components/modals/profileModal.js').then(({ updateProfileUI }) => updateProfileUI());

    if (pageContent) {
        // Slight delay to ensure browser painting logic catches up
        requestAnimationFrame(() => {
            pageContent.style.opacity = 1;
            
            // Check and run intelligent onboarding based on the new page context
            import('./components/onboarding.js').then(({ checkAndRunOnboarding }) => {
                checkAndRunOnboarding(pageName);
            }).catch(err => console.warn('Onboarding module failed to load', err));
        });
    }
    analytics.trackPageView(pageName, window.location.pathname);
    isNavigating = false;
}

export async function handleNavigation(){
    const path=window.location.pathname;
    const hash=window.location.hash;
    const segments=path.split('/').filter(Boolean);
    let route;
    let params=[];
    if(segments.length===0){
        route='home';
    }else{
        const page=segments[0];
        switch(page){
            case'home':case'about-us':case'my-order':case'my-orders-list':case'order-details':case'payment-method':case'order-confirmation':case'legal-policies':case'my-cars':case'car-detail':case'admin':route=page;break;
            case'areas':route='areas';params=[segments[1]||''];break;
            case'services':if(segments.length===1){route='services';}else if(segments.length===2){route=segments[1];}else if(segments.length===3){route='service-detail';params=[segments[1],segments[2]];}else{route='services';}
break;
            default:route='home';break;
        }
    }

    await showPage(route,...params);
    if(hash){
        setTimeout(()=>{
            const element=document.getElementById(hash.substring(1));
            if(element){
                element.scrollIntoView({behavior:'smooth'});
            }
        },150);
    }
}

export async function navigate(path){
    // Close all modals when navigating for a cleaner UX
    document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(modal => {
        modal.classList.add('hidden');
    });
    // Specifically remove the active state from the profile button if it was active
    document.getElementById('mobile-profile-btn')?.classList.remove('active');

    if(window.location.pathname+window.location.hash!==path){
        window.history.pushState({},'',path);
    }
    await handleNavigation();
}