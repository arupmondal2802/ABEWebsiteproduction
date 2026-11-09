import { drizzle as drizzleHttp } from 'drizzle-orm/neon-http';
import { drizzle as drizzleServerless } from 'drizzle-orm/neon-serverless';
import { neon, Pool } from '@neondatabase/serverless';
import * as schema from '../db/schema.ts';

// One HTTP round-trip per query, no persistent connection — used for every route except the one
// below that needs a real multi-statement transaction (Neon's HTTP driver can't do those).
export const db = (env) => drizzleHttp(neon(env.DATABASE_URL), { schema });

// WebSocket-backed pool for transactional work (row-locking capacity checks in saveOrders,
// the user+addresses upsert in saveProfile). Opens and closes per call — Workers isolates
// shouldn't hold a pool open across invocations.
export const withTransaction = async (env, fn) => {
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  try {
    const txDb = drizzleServerless(pool, { schema });
    return await txDb.transaction(fn);
  } finally {
    await pool.end();
  }
};

export { schema };
