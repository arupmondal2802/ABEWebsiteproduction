import { defineConfig } from 'drizzle-kit';

// Points at whatever DATABASE_URL is set to — a local Postgres instance for dev
// (npm run db:generate / db:migrate), or the Neon connection string for production.
export default defineConfig({
  schema: './db/schema.ts',
  out: './db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL as string,
  },
  strict: true,
  verbose: true,
});
