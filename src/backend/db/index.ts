import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as relations from './relations.js';
import * as schema from './schema.js';

const { Pool } = pg;

export const pool = new Pool({
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
  max: 20,
});

export const db = drizzle(pool, {
  schema: { ...schema, ...relations },
});
