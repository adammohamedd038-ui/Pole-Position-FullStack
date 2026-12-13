'use strict';

// One error type for the whole API. Anything thrown that is not an HttpError is
// an unexpected failure and becomes a 500 without leaking internals.
class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }
}

const badRequest = (message, details) => new HttpError(400, 'BAD_REQUEST', message, details);
const unauthorized = (message = 'Authentication is required.') => new HttpError(401, 'UNAUTHORIZED', message);
const forbidden = (message = 'Your role is not allowed to do this.') => new HttpError(403, 'FORBIDDEN', message);
const notFound = (message = 'The requested resource does not exist.') => new HttpError(404, 'NOT_FOUND', message);
const conflict = (message, details) => new HttpError(409, 'CONFLICT', message, details);
const unprocessable = (message = 'Validation failed.', details) => new HttpError(422, 'VALIDATION_ERROR', message, details);
const tooManyRequests = (message = 'Too many requests.') => new HttpError(429, 'TOO_MANY_REQUESTS', message);
const notImplemented = (message) => new HttpError(501, 'NOT_IMPLEMENTED', message);

module.exports = {
  HttpError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  unprocessable,
  tooManyRequests,
  notImplemented,
};
