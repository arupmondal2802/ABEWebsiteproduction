# A Big Engine - Developer Handbook

Welcome to the Developer Handbook for **A Big Engine**, a progressively enhanced Single Page Application (SPA) providing an elegant Booking & Services platform for automotive care.

This project uses an optimized mix of a lightweight **Node/Express backend** and a modular **Vanilla JS/ESM frontend** powered by **Vite**.

---

## 🏗️ Architecture & Tech Stack

### Frontend
- **Framework**: Pure Vanilla JavaScript with ES6+ Modules (`import`/`export`).
- **DOM Updates**: Direct DOM manipulation paired with template literals for rendering.
- **Routing**: Custom Client-Side Router (`router.js`) managing History API and view updates.
- **State Management**: Centralized custom store (`state.js`) mapping to UI updates.
- **Build Tool**: Vite (bundling, dev server, asset optimization).

### Backend
- **Framework**: Express.js running on Node.js.
- **Runtime Compiler**: `tsx` for running standard TypeScript directly in the dev environment.
- **API**: Internal REST points (e.g., `/api/db`) for data fetching, mimicking a robust database layer (using local JSON files or bridging to external APIs like Google Apps Script).

---

## 📂 Directory Structure

A quick guide to finding your way around the codebase:

```text
/
├── server.ts             # Main Node/Express backend server entry point
├── package.json          # Node dependencies and project scripts
├── vite.config.ts        # Vite configuration for building the frontend
├── /pages                # High-level page modules (e.g., cart.js, serviceDetail.js)
├── /components           # Reusable UI widgets (e.g., serviceCard.js)
├── /lib                  # Utility functions (e.g., utils.js)
├── api.js                # Frontend API client layer (fetches from server.ts)
├── state.js              # Global Application State engine
├── router.js             # Client-side router handling URL changes
├── ui.js                 # Global UI controllers & event bindings (auth, modals, etc.)
├── dom-helpers.js        # Helper functions for common DOM operations
├── analytics.js          # Telemetry and tracking integration (FB Pixel, GTM)
└── index.html            # Main SPA Document structure
```

---

## 🚀 Getting Started

### 1. Installation
Ensure you have the dependencies installed. All packages are managed via npm.
```bash
npm install
```

### 2. Development Mode
To start the application locally with full Hot Module Replacement (HMR) and the attached backend server:
```bash
npm run dev
```
Behind the scenes, this runs `tsx server.ts`. Express mounts the `/api/*` routes and injects Vite as a middleware. The application is served on `http://localhost:3000`.

### 3. Production Build
To prepare the application for deployment:
```bash
npm run build
```
This compiles the backend (via TypeScript) and outputs optimized frontend static files into the `dist/` directory.

To run the production build locally:
```bash
npm start
```

---

## 🧠 Core Systems Guide

### 1. The State engine (`state.js`)
We avoid prop-drilling by keeping global objects in `state.js` (like User Data, the Cart, the Service Catalog, etc.).

**Best Practice:**
Always use the exact setter functions (like `setServices(data)`) provided in `state.js`. Avoid directly mutating objects to ensure consistency.

### 2. Networking (`api.js` & `server.ts`)
Instead of allowing the frontend to make unsecured, scattered requests across the internet, cross-origin communication is centralized:

1. **Frontend Request** (`api.js`): Performs a simple `fetch('/api/db')`.
2. **Backend Resolver** (`server.ts`): Express catches `/api/*` and performs file system operations (like reading `db.json`) or secured external requests. 
*(Note: As of recent updates, the server safely retrieves its working directory via `path.dirname(fileURLToPath(import.meta.url))` to support native ESM environments).*

### 3. Routing (`router.js`)
Pages are not physical HTML files. Instead, `router.js`:
1. Listens for URL changes.
2. Hides all `[id$="-content"]` elements.
3. Removes the `.hidden` class from the active view.
4. Executes specific page initialization logic (e.g., executing `initializeServiceDetailPage` when navigating to a specific service package).

### 4. DOM Safety & Head Tags
When modifying `index.html`, remember that strict HTML parsers (like Vite's asset compiler) enforce web standards rigorously:
* Ensure `<noscript>` tags containing elements like `<img>` or `<iframe>` (often found in trackers like Facebook Pixel or Google Tag Manager) are placed inside the **`<body>`**, NOT the **`<head>`**. Doing otherwise will break the build process (`disallowed-content-in-noscript-in-head`).

---

## 🛠️ Adding New Features

### Adding a New Screen/Page
1. **Create the HTML Shell:** Add a hidden div container inside `<main id="page-content">` in `index.html`. 
   ```html
   <div id="new-feature-content" class="hidden"></div>
   ```
2. **Create the Logic File:** Create `/pages/newFeature.js` to render data inside your new container.
3. **Register the Route:** Inside `router.js`, map a URL path (e.g., `/new-feature`) to execute your module and unhide the `new-feature-content` div.
4. **Update Navigation:** Add navigation `<a href="/new-feature" data-nav-link>` links inside the Navbar component or footer.

### Adding a New API Endpoint
1. Open `server.ts`.
2. Define an Express route **before** the catch-all/Vite middleware:
   ```typescript
   app.get('/api/my-new-data', async (req, res) => {
       res.json({ message: "Hello World" });
   });
   ```
3. Open `api.js` and add the frontend fetcher:
   ```javascript
   export const fetchMyNewData = async () => {
       const res = await fetch('/api/my-new-data');
       return await res.json();
   };
   ```

---

## 🐛 Troubleshooting

* **Blank Screen on Load:** Check the console. If no errors appear, verify that `router.js` is accurately mapping `window.location.pathname` to your container IDs.
* **"Failed to fetch" (Status 500):** This means `server.ts` encountered a backend error (like trying to read a missing JSON file). Check the terminal output where `npm run dev` is running for detailed Node.js stack traces.
* **Linter Errors (`no-useless-assignment` / `no-undef`):** Before committing changes, test with `npm run lint`. If you temporarily define variables to use later, ensure they are not assigned mock strings like `let text = ''` if they are immediately overwritten. Instead simply declare them `let text;`.

--- 