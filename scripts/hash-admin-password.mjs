// Run once locally to generate the value for the ADMIN_PASSWORD_HASH Worker secret.
// Usage: node scripts/hash-admin-password.mjs "your new admin password"
// Then:  wrangler secret put ADMIN_PASSWORD_HASH   (paste the printed value)
import { createAdminPasswordHash } from '../worker/auth.js';

const password = process.argv[2];
if (!password) {
  console.error('Usage: node scripts/hash-admin-password.mjs "your new admin password"');
  process.exit(1);
}

const hash = await createAdminPasswordHash(password);
console.log('\nADMIN_PASSWORD_HASH value (keep it secret, do not commit it):\n');
console.log(hash);
console.log('\nSet it with: wrangler secret put ADMIN_PASSWORD_HASH\n');
