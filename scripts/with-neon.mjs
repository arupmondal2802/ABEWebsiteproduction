// Runs a given command with DATABASE_URL overridden to NEON_DATABASE_URL — used so drizzle-kit
// and the seed script (both of which read DATABASE_URL) can target Neon on demand, without
// disturbing DATABASE_URL's normal meaning (local Postgres) for everyday schema authoring.
// Usage: node scripts/with-neon.mjs <command> [args...]
import { spawnSync } from 'node:child_process';

if (!process.env.NEON_DATABASE_URL) {
  console.error('NEON_DATABASE_URL is not set. Add it to .env.local first.');
  process.exit(1);
}

const [cmd, ...args] = process.argv.slice(2);
const result = spawnSync(cmd, args, {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, DATABASE_URL: process.env.NEON_DATABASE_URL },
});
process.exit(result.status ?? 1);
