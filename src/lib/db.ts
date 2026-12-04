import { Pool } from "pg";

let pool: Pool | null = null;

function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured for this deployment environment."
    );
  }

  if (!pool) {
    pool = new Pool({
      connectionString,
      ssl: {
        rejectUnauthorized: true,
      },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }

  return pool;
}

/**
 * Create the PostgreSQL pool on first actual database use, not at module
 * import time. Next.js imports route modules while collecting build data,
 * and those imports must not require production-only secrets to exist in
 * the Preview build environment.
 */
export const db = new Proxy({} as Pool, {
  get(_target, property) {
    // Avoid Promise/thenable assimilation when frameworks inspect exports.
    if (property === "then") return undefined;

    const instance = getPool();
    const value = Reflect.get(instance, property, instance);

    return typeof value === "function" ? value.bind(instance) : value;
  },
});
