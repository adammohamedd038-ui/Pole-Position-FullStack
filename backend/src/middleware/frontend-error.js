const { ZodError } = require('zod');

// An error we throw on purpose, with the HTTP status the client should receive.
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Lets us use async functions in routes: any error is passed to errorHandler.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const notFound = (req, res, next) => next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));

const isUnique = (err) => err.code === 'ER_DUP_ENTRY' || /duplicate key|unique constraint/i.test(err.message || '');
const isForeignKey = (err) => ['ER_NO_REFERENCED_ROW_2','ER_ROW_IS_REFERENCED_2'].includes(err.code) || /foreign key/i.test(err.message || '');
// A column the code expects but the database does not have yet: the Task 4 SQL was not imported.
const isMissingColumn = (err) => err.code === 'ER_BAD_FIELD_ERROR' || /unknown column/i.test(err.message || '');

// ONE place that turns every error into a clean JSON response: { error: { message, details? } }
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message;
  let details = err.details;

  if (err instanceof ZodError) {
    status = 400;
    message = 'Validation failed';
    details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON body';
  } else if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    message = 'Image must be smaller than 2MB';
  } else if (err.name === 'MulterError') {
    status = 400;
    message = 'Invalid file upload';
  } else if (!err.status && isMissingColumn(err)) {
    status = 503;
    message = 'The database needs the Task 4 upgrade. Import backend/sql/05_task4_upgrade.sql into the pole_position database, then restart the API.';
  } else if (!err.status && isUnique(err)) {
    status = 409;
    message = 'This record already exists (duplicate value)';
  } else if (!err.status && isForeignKey(err)) {
    status = 409;
    message = 'This record is linked to other records';
  }

  if (status >= 500 && status !== 503) {
    console.error(err);
    message = 'Internal server error'; // never leak internals in production
  }
  res.status(status).json({ error: { message, ...(details ? { details } : {}) } });
}

module.exports = { ApiError, wrap, notFound, errorHandler };
