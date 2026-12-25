import { ApiError } from '../utils/ApiError.js';

/**
 * Validates `params`, `query` and `body` against a zod schema object and puts
 * the parsed (typed, stripped) values on `req.valid`. Controllers read from
 * `req.valid.*` so unknown fields can never sneak into database operations.
 */
export const validate = (schema) => (req, res, next) => {
  const valid = {};
  for (const key of ['params', 'query', 'body']) {
    if (!schema[key]) {
      valid[key] = key === 'params' ? req.params : undefined;
      continue;
    }
    const result = schema[key].safeParse(req[key] || {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || key,
        message: issue.message,
      }));
      return next(new ApiError(400, details[0]?.message || 'Invalid request', details));
    }
    valid[key] = result.data;
  }
  req.valid = valid;
  next();
};
