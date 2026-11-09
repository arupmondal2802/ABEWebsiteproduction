// One-off: seeds the admin_auth table (id=1) with a password hash, so the DB-backed login keeps
// working for whichever password this environment already uses — needed once, the moment the
// admin password hash moved from the ADMIN_PASSWORD_HASH Worker secret into Postgres (see
// worker/auth.js's getAdminPasswordHash/setAdminPasswordHash). After this, use the admin panel's
// own "Change Password" screen — this script is not part of any normal workflow.
//
// Usage:
//   node scripts/seed-admin-password.mjs "current-admin-password"                (local dev DB)
//   node scripts/with-neon.mjs node scripts/seed-admin-password.mjs "current-admin-password"  (Neon)
import pg from 'pg';
import { createAdminPasswordHash } from '../worker/auth.js';

const password = process.argv[2];
if (!password) {
  console.error('Usage: node scripts/seed-admin-password.mjs "current-admin-password"');
  process.exit(1);
}

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add it to .env.local (or export it) before running this.');
  process.exit(1);
}

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: /sslmode=require/.test(DATABASE_URL) ? { rejectUnauthorized: false } : false,
});
await client.connect();

const passwordHash = await createAdminPasswordHash(password);
await client.query(
  `INSERT INTO admin_auth (id, password_hash, updated_at) VALUES (1, $1, now())
   ON CONFLICT (id) DO UPDATE SET password_hash = $1, updated_at = now()`,
  [passwordHash]
);

console.log('admin_auth seeded successfully.');
await client.end();
