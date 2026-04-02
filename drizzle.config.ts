import './src/utils/load-dotenv-defaults.js';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  out: './src/backend/db/migrations',
  schema: './src/backend/db/schema.ts',
  dbCredentials: {
    host: process.env.DB_HOST!,
    database: process.env.DB_NAME!,
    user: process.env.DB_USERNAME!,
    password: process.env.DB_PASSWORD!,
    port: 5432,
    ssl: false,
  },
  schemaFilter: ['public', 'ui_tests', 'ui_tests_legacy', 'api_tests'],
});
