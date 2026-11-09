# A Big Engine — production package

Website source code plus a ready-to-deploy production build.
Built 24 Oct 2026 from commit `34b5b88`.

Live site: https://abigengine.in (Cloudflare Worker `abignenginesite`)

## What's inside

| Path | What it is |
|---|---|
| `dist/` | Production build of the frontend, already built with the **live** Razorpay key. Deploys as-is. |
| `worker.js`, `worker/` | Cloudflare Worker: API routes (auth, orders, admin, content, Razorpay, maps/geo). |
| `index.html`, `index.js`, `pages/`, `components/`, `lib/`, `css/`, `public/` | Frontend source. |
| `db/` | Postgres (Neon) schema and migrations `0000`–`0007`. |
| `scripts/` | Admin password hashing and one-off data migration scripts. |
| `DEPLOY.md` | Full step-by-step deployment and secret setup guide. |

`README.md`, `README-main-backend.md`, `README-user-data-backend.md`, `Code-*-backend.*` and
`appsscript.json` describe the **old Google Apps Script backend**. That backend is no longer used;
the files are kept only for reference.

## What's deliberately NOT inside

- **Secrets / passwords / API keys.** They live in Cloudflare as Worker secrets, never in files.
  The Worker needs these seven (see `DEPLOY.md` step 4):
  `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_PASSWORD_HASH`, `MSG91_AUTH_KEY`,
  `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `GOOGLE_MAPS_API_KEY`.
- **`node_modules/`**. Recreate with `npm install`.

## Deploy

Requires Node.js 20+.

```
npm install
npx wrangler login        # the Cloudflare account that owns the site
npx wrangler deploy       # uploads worker.js + the prebuilt dist/
```

### Rebuilding the frontend after code changes

Create `.env.production.local` in the project root containing:

```
VITE_RAZORPAY_KEY_ID=rzp_live_xxxxxxxxxxxx
```

It must be the same Key ID as the `RAZORPAY_KEY_ID` Worker secret. Without it the build silently
falls back to a Razorpay **test** key and checkout fails on the live site. Then:

```
npm run build
npx wrangler deploy
```

## Run locally

1. Copy `.dev.vars.example` to `.dev.vars` and fill in development values (use a separate
   development database, not production).
2. In two terminals: `npm run dev:worker` (API on port 8787) and `npm run dev` (site on
   http://localhost:3000).

Admin panel: `/admin`
