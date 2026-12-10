import { createApp } from './app.ts';

const port = Number(process.env.API_PORT ?? '3000');

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('API_PORT must be an integer between 1 and 65535.');
}

createApp().listen(port, '127.0.0.1', () => {
  console.info(`Evenity API listening on http://127.0.0.1:${port}`);
});
