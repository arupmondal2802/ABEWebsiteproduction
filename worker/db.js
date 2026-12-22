import { drizzle as drizzleHttp } from 'drizzle-orm/neon-http';
import { drizzle as drizzleServerless } from 'drizzle-orm/neon-serverless';
import { neon, Pool } from '@neondatabase/serverless';
import * as schema from '../db/schema.ts';

export const getWorkerDatabaseUrl = (env) => {
  const raw = String(env?.DATABASE_URL || env?.NEON_DATABASE_URL || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (
    lower === 'placeholder' ||
    lower.includes('placeholder') ||
    lower.includes('your_database') ||
    lower.includes('your-database')
  ) {
    return '';
  }
  return raw;
};

// One HTTP round-trip per query, no persistent connection — used for every route except the one
// below that needs a real multi-statement transaction (Neon's HTTP driver can't do those).
export const db = (env) => {
  const databaseUrl = getWorkerDatabaseUrl(env);
  if (!databaseUrl) {
    throw new Error('Neon PostgreSQL (DATABASE_URL) is not configured on this server.');
  }
  return drizzleHttp(neon(databaseUrl), { schema });
};

// WebSocket-backed pool for transactional work (row-locking capacity checks in saveOrders,
// the user+addresses upsert in saveProfile). Opens and closes per call — Workers isolates
// shouldn't hold a pool open across invocations.
export const withTransaction = async (env, fn) => {
  const databaseUrl = getWorkerDatabaseUrl(env);
  if (!databaseUrl) {
    throw new Error('Neon PostgreSQL (DATABASE_URL) is not configured on this server.');
  }
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const txDb = drizzleServerless(pool, { schema });
    return await txDb.transaction(fn);
  } finally {
    await pool.end();
  }
};

export { schema };
