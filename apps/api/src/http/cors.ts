import type { RequestHandler } from 'express';

export function createCors(
  allowedOrigin: string,
  methodsForPath: (path: string) => string,
): RequestHandler {
  const origin = URL.parse(allowedOrigin);
  if (
    !origin ||
    !['http:', 'https:'].includes(origin.protocol) ||
    origin.origin !== allowedOrigin
  ) {
    throw new Error(
      'CORS_ALLOWED_ORIGIN must be an exact HTTP or HTTPS origin.',
    );
  }

  return (request, response, next) => {
    response.vary('Origin');
    if (request.get('Origin') === allowedOrigin) {
      response.set('Access-Control-Allow-Origin', allowedOrigin);
      if (
        request.method === 'OPTIONS' &&
        request.get('Access-Control-Request-Method')
      ) {
        response.set(
          'Access-Control-Allow-Methods',
          methodsForPath(request.path),
        );
        response.set(
          'Access-Control-Allow-Headers',
          'Authorization, Content-Type',
        );
        response.status(204).end();
        return;
      }
    }
    next();
  };
}
