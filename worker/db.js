import { drizzle as drizzleHttp } from 'drizzle-orm/neon-http';
import { drizzle as drizzleServerless } from 'drizzle-orm/neon-serverless';
import { neon, Pool } from '@neondatabase/serverless';
import * as schema from '../db/schema.ts';

const mockNoOp = {
  findMany: async () => [],
  findFirst: async () => null,
  findUnique: async () => null,
  create: async (d) => d?.data ?? {},
  update: async (d) => d?.data ?? {},
  delete: async () => ({}),
  values: async () => ({ returning: async () => [] }),
  set: async () => ({ where: async () => [] }),
  where: async () => [],
};

const createMockDb = () =>
  new Proxy({}, {
    get: (_, prop) => {
      if (prop === 'query') return new Proxy({}, { get: () => mockNoOp });
      if (prop === 'transaction') return async (fn) => fn(createMockDb());
      return () => ({
        values: () => ({ returning: async () => [] }),
        set: () => ({ where: async () => [] }),
        where: async () => [],
        returning: async () => [],
      });
    },
  });

// One HTTP round-trip per query, no persistent connection — used for every route except the one
// below that needs a real multi-statement transaction (Neon's HTTP driver can't do those).
export const db = (env) => {
  try {
    if (!env?.DATABASE_URL) throw new Error('Missing DATABASE_URL');
    return drizzleHttp(neon(env.DATABASE_URL), { schema });
  } catch {
    console.warn('[AI Studio] Database not connected — using mock');
    return createMockDb();
  }
};

// WebSocket-backed pool for transactional work (row-locking capacity checks in saveOrders,
// the user+addresses upsert in saveProfile). Opens and closes per call — Workers isolates
// shouldn't hold a pool open across invocations.
export const withTransaction = async (env, fn) => {
  try {
    if (!env?.DATABASE_URL) throw new Error('Missing DATABASE_URL');
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    try {
      const txDb = drizzleServerless(pool, { schema });
      return await txDb.transaction(fn);
    } finally {
      await pool.end();
    }
  } catch {
    console.warn('[AI Studio] Transaction database not connected — using mock');
    return await fn(createMockDb());
  }
};

export { schema };
