const ApiError = require('../utils/ApiError');

/** validate({ body, query, params }) with Zod. Parsed values replace the raw ones in req.valid. */
const validate = (schemas) => (req, _res, next) => {
  req.valid = req.valid || {}; // several validate() calls can share one request
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      return next(ApiError.badRequest(details[0]?.message || 'Invalid input', 'VALIDATION_ERROR', details));
    }
    req.valid[part] = result.data;
  }
  next();
};

module.exports = validate;
