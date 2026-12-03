const ApiError = require('../utils/ApiError');

const notFound = (req, _res, next) => next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));

// Central error handler: one JSON shape, no stack traces in responses
function errorHandler(err, _req, res, next) {
  let { status = 500, code = 'SERVER_ERROR', message, details } = err;

  if (err.name === 'CastError') [status, code, message] = [400, 'VALIDATION_ERROR', `Invalid ${err.path}`];
  else if (err.name === 'ValidationError') [status, code] = [400, 'VALIDATION_ERROR'];
  else if (err.code === 11000) [status, code, message] = [409, 'DUPLICATE', 'Record already exists'];
  else if (err.name === 'MulterError') [status, code] = [400, 'INVALID_FILE'];
  else if (err.type === 'entity.parse.failed') [status, code, message] = [400, 'INVALID_JSON', 'Malformed JSON body'];
  else if (err.type === 'entity.too.large') [status, code] = [413, 'PAYLOAD_TOO_LARGE'];

  if (status >= 500) {
    console.error(err);
    if (!(err instanceof ApiError)) [code, message, details] = ['SERVER_ERROR', 'Something went wrong', undefined];
  }
  if (res.headersSent) return next(err);
  res.status(status).json({ success: false, error: { code, message, ...(details ? { details } : {}) } });
}

module.exports = { notFound, errorHandler };
