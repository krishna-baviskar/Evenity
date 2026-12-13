import { createApp } from './app.ts';
import { readJwtConfig } from './auth/tokens.ts';
import { createDatabase } from './database.ts';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL is required.');
}

const database = createDatabase(databaseUrl);
const jwt = readJwtConfig(process.env);

const app = createApp({
  database,
  jwt,
  corsOrigin: process.env.CORS_ALLOWED_ORIGIN,
  googleClientId: process.env.GOOGLE_CLIENT_ID,
});

export default app;
