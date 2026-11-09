# Production deployment guide — Postgres migration cutover

Covers both migrated domains together: User Data (users/orders/hubs/coupons/reviews/slot
blocks/addon availability) and Main Content (services/homepage content/car database). Both are
fully built, tested locally (`wrangler dev` + Neon), and verified — nothing below has been run
against production yet.

## Before you start

- [ ] Confirm `abignenginesite` (the name in `wrangler.json`) is genuinely the Cloudflare Worker
      serving your live domain — check the Cloudflare dashboard, or run `npx wrangler deployments
      list` once logged in (step 1) and compare against what's actually live.
- [ ] Decide the real admin password (not `dev-test-password-123`, which only exists in your local
      `.dev.vars`).
- [ ] Have your Neon **production** connection string ready — the same one already seeded by
      `npm run db:migrate-sheets-neon` and `npm run db:migrate-main-content-neon` (the project's
      default branch, literally named "production" in the Neon dashboard).
- [ ] Have your real `MSG91_AUTH_KEY` ready (the one already in `.dev.vars` locally, from the
      client).

## Steps

### 1. Authenticate Wrangler to the right Cloudflare account

```
npx wrangler login
```

Opens a browser window — log in with the account that owns the live site. Confirm:

```
npx wrangler whoami
```

### 2. Confirm the deploy target before touching anything

```
npx wrangler deployments list
```

Cross-check against the Cloudflare dashboard that this Worker is really the live
`abigengine.com` (or whatever the real domain is). Don't proceed until this is certain.

### 3. Generate the admin password hash locally

This never gets committed or stored in plaintext anywhere — only the hash becomes a secret.

```
node scripts/hash-admin-password.mjs "your-real-admin-password"
```

Copy the printed `salt:iterations:hex` value for step 4.

### 4. Set the production secrets

```
npx wrangler secret put DATABASE_URL
```
Paste your Neon **production** branch connection string when prompted.

```
npx wrangler secret put SESSION_SECRET
```
Paste a fresh random value — do **not** reuse the local dev one in `.dev.vars`. Generate one with:
```
node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"
```

```
npx wrangler secret put ADMIN_PASSWORD_HASH
```
Paste the hash from step 3.

```
npx wrangler secret put MSG91_AUTH_KEY
```
Paste the real MSG91 Auth Key.

```
npx wrangler secret put RAZORPAY_KEY_ID
npx wrangler secret put RAZORPAY_KEY_SECRET
```
Paste the Razorpay key pair (`rzp_test_...` for test mode, `rzp_live_...` for live). The Key ID must
match `VITE_RAZORPAY_KEY_ID` in the frontend build (`pages/checkout.js`) — a live secret with a test
key ID (or vice versa) makes checkout fail.

```
npx wrangler secret put GOOGLE_MAPS_API_KEY
```
Paste the Google Maps Platform key. This powers `/api/geo/*` (place search, reverse geocoding,
pincode lookup). It is deliberately a Worker secret rather than a `VITE_` build variable so it
never reaches the browser, where anyone could read it out of the bundle and bill usage to the
account. If it is absent the geo endpoints fall back to Nominatim and the site still works, just
with noticeably weaker search results — so a missing key degrades quietly rather than breaking
checkout.

Restrict it in Google Cloud Console (APIs & Services → Credentials) to the **Geocoding API** and
**Places API (New)** only, and set a budget alert in Cloud Billing. Do **not** add an HTTP referrer
restriction: the calls come from the Worker, which sends no `Origin` or `Referer`, so Google would
reject every one of them. An IP restriction is impractical for the same reason — Workers egress
addresses are not a fixed published range.

Verify what's set (values are never shown, just names):
```
npx wrangler secret list
```
You should see all seven: `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_PASSWORD_HASH`, `MSG91_AUTH_KEY`,
`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `GOOGLE_MAPS_API_KEY`.

### 5. Build and deploy

```
npm run build
npx wrangler deploy
```

### 6. Smoke test against the real production URL

- [ ] Homepage loads; reels/testimonials/banners show real content
- [ ] A service category page (Car Wash, Tyre Replacement, etc.) shows real services with correct
      pricing
- [ ] Car selector modal works (brand → model → variant)
- [ ] `/admin` login works with your **real** password (not the test one)
- [ ] Admin can edit a hub/coupon/service/banner and see it reflected live
- [ ] Customer OTP login works end-to-end (real phone, real OTP)
- [ ] Placing a real order (or a Razorpay test-mode order) succeeds and shows up in Neon
- [ ] Open the browser Network tab and confirm nothing is still hitting
      `script.google.com/macros/...` — everything should be same-origin `/api/...` now

### 7. Rollback window

Keep the old Apps Script deployments (both URLs) documented somewhere accessible for a couple of
weeks after cutover, in case something surfaces that needs falling back. Important trade-off to
remember: rolling back after this point means losing any orders/profile edits/content changes made
against Postgres in the interim — it's a real trade-off, not a costless safety net. Once the
window passes with no issues, retire the Apps Script deployments and archive
`Code-user-data-backend.md`, `Code-main-backend.md`, and their README files.
