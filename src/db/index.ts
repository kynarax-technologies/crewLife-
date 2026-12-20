import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function getConnectionString(): string | undefined {
  return (
    process.env['DATABASE_URL']?.trim() ||
    process.env['POSTGRES_URL']?.trim() ||
    process.env['POSTGRES_URL_NON_POOLING']?.trim() ||
    process.env['SUPABASE_DB_URL']?.trim() ||
    undefined
  );
}

export function hasDatabaseConfig(): boolean {
  return Boolean(process.env['SQL_HOST']?.trim() || getConnectionString());
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = getConnectionString();
    const isVercel = Boolean(process.env['VERCEL']);

    global._postgresPool =
      connectionString && !process.env['SQL_HOST']
        ? new Pool({
            connectionString,
            ssl: process.env['PGSSLMODE'] === 'disable' ? false : { rejectUnauthorized: false },
            max: isVercel ? 3 : 10,
            connectionTimeoutMillis: 15000,
          })
        : new Pool({
            host: process.env['SQL_HOST'],
            user: process.env['SQL_USER'],
            password: process.env['SQL_PASSWORD'],
            database: process.env['SQL_DB_NAME'],
            ssl: process.env['SQL_SSL'] === 'true' ? { rejectUnauthorized: false } : undefined,
            max: isVercel ? 3 : 10,
            connectionTimeoutMillis: 15000,
          });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
