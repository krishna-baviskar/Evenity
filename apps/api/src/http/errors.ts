import type { ErrorRequestHandler, Response } from 'express';

export class InvalidRequest extends Error {}

function sendApiError(
  response: Response,
  status: number,
  code: string,
  message: string,
) {
  response.status(status).json({ error: { code, message } });
}

export const handleApiError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof InvalidRequest) {
    sendApiError(response, 400, 'INVALID_INPUT', error.message);
    return;
  }

  const parserError =
    error instanceof Error && 'type' in error ? error.type : undefined;
  if (parserError === 'entity.parse.failed') {
    sendApiError(response, 400, 'INVALID_JSON', 'Provide a JSON object.');
    return;
  }
  if (parserError === 'entity.too.large') {
    sendApiError(
      response,
      413,
      'BODY_TOO_LARGE',
      'Request body exceeds 8 KiB.',
    );
    return;
  }

  sendApiError(
    response,
    500,
    'INTERNAL_ERROR',
    'An unexpected error occurred.',
  );
};
