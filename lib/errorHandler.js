let hasErrorOccurred = false;

export const displayFallbackUI = (error, messagePrefix = 'An unexpected error occurred') => {
    // Prevent multiple error UIs from rendering if multiple errors fire quickly
    if (hasErrorOccurred) return;
    hasErrorOccurred = true;

    console.error(`${messagePrefix}:`, error);

    const loadingScreen = document.getElementById('initial-loading-screen');
    if (loadingScreen) loadingScreen.classList.add('hidden');

    document.body.innerHTML = `
        <div class="error-boundary-container">
            <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/logo/bigengine%201.png" alt="A Big Engine Logo" class="error-logo">
            <h1>Something Went Wrong</h1>
            <p>We've encountered an unexpected issue. Our team has been notified.</p>
            <p>Please try reloading the page. If the problem persists, feel free to contact our support team.</p>
            <button class="btn reload-btn" onclick="window.location.reload()">Reload Page</button>
        </div>
    `;
};

export const initGlobalErrorHandler = () => {
    // Catches runtime errors
    window.onerror = (message, source, lineno, colno, error) => {
        displayFallbackUI(error, `Unhandled runtime error: ${message} at ${source}:${lineno}:${colno}`);
        // Prevent the browser's default error handler from running
        return true;
    };

    // Catches unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
        event.preventDefault(); // Prevent default browser handling (e.g., logging to console)
        displayFallbackUI(event.reason, 'Unhandled promise rejection');
    });
};
