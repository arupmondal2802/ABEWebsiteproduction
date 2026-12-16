
import*as state from'../../state.js';import*as api from'../../api.js';import{updateProfileUI}from'./profileModal.js';import{promptAddCarToGarage}from'./garagePromptModal.js';import{navigate,handleNavigation}from'../../router.js';import{setButtonLoadingState}from'../../dom-helpers.js';import{showNotification}from'../../lib/utils.js';let isOtpServiceInitialized=false;

export const openAuthModal=async(isCheckout=false)=>{
    if(!isOtpServiceInitialized){
        try{await initializeOtpService();isOtpServiceInitialized=true;}catch(err){console.error("Failed to initialize OTP service on demand:",err);showNotification("Authentication service is currently unavailable.","error");return;}
    }
    state.setAuthRedirect(isCheckout);
    
    // Clear inputs here (fresh open) instead of in showAuthStep so 'Edit Number' preserves value
    const mobileInput = document.getElementById('auth-mobile-input');
    if(mobileInput) mobileInput.value = '';
    
    showAuthStep('mobile');
    const modal=document.getElementById('auth-modal');
    if(modal){modal.classList.remove('hidden');modal.focus();}
};

export const showAuthStep=step=>{
    document.getElementById('auth-step-mobile')?.classList.add('hidden');
    document.getElementById('auth-step-otp')?.classList.add('hidden');
    document.getElementById('auth-step-success')?.classList.add('hidden');
    
    const stepElement=document.getElementById(`auth-step-${step}`);
    stepElement?.classList.remove('hidden');
    
    if(step==='otp'){
        const otpInputs=Array.from(document.querySelectorAll('#auth-step-otp .otp-input'));
        otpInputs.forEach(input=>input.value='');
        otpInputs[0]?.focus();
        if(!otpInputs[0].dataset.listenersAttached){
            otpInputs.forEach((input,index)=>{
                input.dataset.listenersAttached='true';
                input.addEventListener('keydown',e=>{if(e.key==='Backspace'&&!input.value&&index>0){otpInputs[index-1].focus();}});
                input.addEventListener('input',()=>{if(input.value&&index<otpInputs.length-1){otpInputs[index+1].focus();}});
            });
        }
    } else if(step==='mobile'){
        // Mobile input value is NOT cleared here anymore to support Edit Number
        const mobileError=document.getElementById('auth-mobile-error');
        if(mobileError)mobileError.classList.add('hidden');
        setTimeout(() => document.getElementById('auth-mobile-input')?.focus(), 100);
    }
};

export function handleEditNumber() {
    showAuthStep('mobile');
    const mobileInput = document.getElementById('auth-mobile-input');
    // Restore the number the user entered
    if (mobileInput && state.tempAuthMobile) {
        mobileInput.value = state.tempAuthMobile;
    }
}

export async function handleAuthContinue(e){
    const button=e.target.closest('button') || e.target;
    setButtonLoadingState(button,true);
    const mobileInput=document.getElementById('auth-mobile-input');
    const mobileError=document.getElementById('auth-mobile-error');
    const mobileNumber=mobileInput.value.trim();
    
    if(!/^\d{10}$/.test(mobileNumber)){
        mobileError.textContent='Please enter a valid 10-digit mobile number.';
        mobileError.classList.remove('hidden');
        setButtonLoadingState(button,false);
        return;
    }
    
    mobileError.classList.add('hidden');
    state.setTempAuthMobile(mobileNumber);
    const mobileWithCountryCode=`91${mobileNumber}`;
    
    try{
        await new Promise((resolve,reject)=>{
            if(typeof window.sendOtp!=='function'){return reject(new Error("OTP service is not available. Please try again later."));}
            window.sendOtp(mobileWithCountryCode,data=>resolve(data),error=>reject(error));
        });
        document.getElementById('auth-otp-prompt-number').textContent=`+91 ${mobileNumber}`;
        showAuthStep('otp');
    }catch(error){
        console.error("sendOtp error:",error);
        let errorMessage='Failed to send OTP. Please try again.';
        if(typeof error==='object'&&error!==null&&error.message){errorMessage=error.message;}
        else if(typeof error==='string'){errorMessage=error;}
        mobileError.textContent=errorMessage;
        mobileError.classList.remove('hidden');
    }finally{
        setButtonLoadingState(button,false);
    }
}

export async function handleVerifyOtp(e){
    const button=e.target.closest('button') || e.target;
    setButtonLoadingState(button,true);
    
    // Strictly scope selection to the OTP step container
    const stepContainer = document.getElementById('auth-step-otp');
    const otpInputs = stepContainer ? stepContainer.querySelectorAll('.otp-input') : [];
    const otpError=document.getElementById('auth-otp-error');
    const otp=Array.from(otpInputs).map(input=>input.value).join('');
    const mobileNumber=state.tempAuthMobile;
    
    if(otp.length!==6){
        otpError.textContent='Please enter the complete 6-digit OTP.';
        otpError.classList.remove('hidden');
        setButtonLoadingState(button,false);
        return;
    }
    
    otpError.classList.add('hidden');
    try{
        const verifyResult=await new Promise((resolve,reject)=>{
            if(typeof window.verifyOtp!=='function'){return reject(new Error("OTP service is not available. Please try again later."));}
            window.verifyOtp(otp,data=>resolve(data),error=>reject(error));
        });
        // The widget confirming the OTP client-side isn't enough on its own — the access token it
        // hands back must be verified server-side before we trust this device as this mobile
        // number (otherwise anyone could forge a "success" callback and read/edit someone else's
        // profile and orders). This call also establishes the httpOnly session cookie the rest of
        // the user-data API relies on.
        const accessToken =
            typeof verifyResult === 'string'
                ? verifyResult
                : (verifyResult?.['access-token'] ||
                    verifyResult?.accessToken ||
                    verifyResult?.data?.['access-token'] ||
                    verifyResult?.data?.accessToken ||
                    verifyResult?.message ||
                    '');
        if(!accessToken){throw new Error('OTP verification did not return a token to confirm.');}
        const verifiedMobile=await api.verifyOtpWithServer(accessToken,mobileNumber);
        if(!verifiedMobile){throw new Error('Could not verify your OTP with the server. Please try again.');}
        // setLoggedIn clears guestSelectedCar, so capture it first.
        const carPickedAsGuest=state.guestSelectedCar;
        let userData=await api.fetchUserData();
        const isNewCustomer=!userData;
        if(!userData){
            userData={profile:{mobile:verifiedMobile,firstName:'',lastName:'',garageCars:[]},orders:[]};
        }
        state.setLoggedIn(true,userData);
        if(isNewCustomer){
            await api.saveCurrentUserProfile();
        }
        if(carPickedAsGuest?.selectedVariant){
            const{isVariantInUserGarage,addCarToGarageAndSave,setCarAsCurrent}=await import('../../pages/myCars.js');
            if(!isVariantInUserGarage(carPickedAsGuest.selectedVariant)){
                document.getElementById('auth-modal')?.classList.add('hidden');
                const shouldSave=await promptAddCarToGarage({carData:carPickedAsGuest,source:'login'});
                if(shouldSave){
                    await addCarToGarageAndSave(carPickedAsGuest,{makeCurrent:true});
                    showNotification(`${carPickedAsGuest.carBrandModel||carPickedAsGuest.selectedVariant.model} added to your garage & profile!`,'success');
                }else{
                    state.setSessionPriceCar(carPickedAsGuest);
                }
                updateProfileUI();
                const{updateCarSelectorDisplay}=await import('./carSelectorModal.js');
                updateCarSelectorDisplay();
                if(state.authRedirectsToCheckout){
                    state.setAuthRedirect(false);
                    navigate('/order-details');
                }else{
                    await handleNavigation();
                }
                return;
            }else if(!state.userDetails?.selectedVariant){
                await setCarAsCurrent(carPickedAsGuest);
            }
        }
        if(state.authRedirectsToCheckout){
            state.setAuthRedirect(false);
            document.getElementById('auth-modal')?.classList.add('hidden');
            navigate('/order-details');
        }else{
            updateProfileUI();
            const{updateCarSelectorDisplay}=await import('./carSelectorModal.js');
            updateCarSelectorDisplay();
            showAuthStep('success');
        }
    }catch(error){
        console.error("verifyOtp error:",error);
        let errorMessage='Invalid OTP. Please try again.';
        if(typeof error==='object'&&error!==null&&error.message){errorMessage=error.message;}
        else if(typeof error==='string'){errorMessage=error;}
        otpError.textContent=errorMessage;
        otpError.classList.remove('hidden');
    }finally{
        setButtonLoadingState(button,false);
    }
}

export async function handleResendOtp(){
    const resendBtn=document.getElementById('auth-resend-otp-btn');
    if(!resendBtn||resendBtn.disabled)return;
    resendBtn.disabled=true;
    resendBtn.textContent='Sending...';
    const otpError=document.getElementById('auth-otp-error');
    try{
        await new Promise((resolve,reject)=>{
            if(typeof window.retryOtp!=='function'){return reject(new Error("OTP service is not available."));}
            window.retryOtp(null,data=>resolve(data),error=>reject(error));
        });
        otpError.classList.add('hidden');
        showNotification('A new OTP has been sent.','success');
        let cooldown=30;
        resendBtn.textContent=`Resend in ${cooldown}s`;
        const interval=setInterval(()=>{
            cooldown--;
            if(cooldown>0){
                resendBtn.textContent=`Resend in ${cooldown}s`;
            }else{
                clearInterval(interval);
                resendBtn.disabled=false;
                resendBtn.textContent='Resend OTP';
            }
        },1000);
    }catch(error){
        console.error("Resend OTP error:",error);
        let errorMessage='Failed to resend OTP.';
        if(typeof error==='object'&&error!==null&&error.message){errorMessage=error.message;}
        else if(typeof error==='string'){errorMessage=error;}
        otpError.textContent=errorMessage;
        otpError.classList.remove('hidden');
        resendBtn.disabled=false;
        resendBtn.textContent='Resend OTP';
    }
}

export function initializeOtpService(){
    return new Promise((resolve,reject)=>{
        if(!state.msg91WidgetId||!state.msg91TokenAuth){console.warn("MSG91 credentials not configured. OTP service disabled.");return resolve();}
        if(typeof window.sendOtp==='function'){console.log("MSG91 service already initialized.");return resolve();}
        const script=document.createElement('script');script.src='https://verify.msg91.com/otp-provider.js';script.async=true;
        script.onload=()=>{
            if(typeof window.initSendOTP!=='function'){return reject(new Error("initSendOTP function not found after script load."));}
            const configuration={widgetId:state.msg91WidgetId,tokenAuth:state.msg91TokenAuth,exposeMethods:true,success:data=>console.log('MSG91 global success:',data),failure:error=>console.error('MSG91 global failure:',error),};
            try{
                window.initSendOTP(configuration);
                const pollInterval=100;const timeout=5000;let elapsedTime=0;
                const waitForMethods=setInterval(()=>{
                    elapsedTime+=pollInterval;
                    if(typeof window.sendOtp==='function'){
                        clearInterval(waitForMethods);console.log("MSG91 OTP Widget is fully initialized.");resolve();
                    }else if(elapsedTime>=timeout){
                        clearInterval(waitForMethods);reject(new Error("MSG91 methods were not exposed after initialization. Check widget configuration."));
                    }
                },pollInterval);
            }catch(e){console.error("Error calling initSendOTP:",e);reject(e);}
        };
        script.onerror=()=>{reject(new Error("Failed to load the MSG91 OTP provider script. Check network connection or ad blockers."));};
        document.head.appendChild(script);
    });
}
