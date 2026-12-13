import { createApp } from './app.ts';
import { readJwtConfig } from './auth/tokens.ts';
import { createDatabase } from './database.ts';

const port = Number(process.env.API_PORT ?? '3000');

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('API_PORT must be an integer between 1 and 65535.');
}

const database = createDatabase(process.env.DATABASE_URL ?? '');
const jwt = readJwtConfig(process.env);

createApp({
  database,
  jwt,
  corsOrigin: process.env.CORS_ALLOWED_ORIGIN,
  googleClientId: process.env.GOOGLE_CLIENT_ID,
}).listen(port, '127.0.0.1', () => {
  console.info(`Evenity API listening on http://127.0.0.1:${port}`);
});
