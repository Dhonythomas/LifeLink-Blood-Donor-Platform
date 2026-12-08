import { AppError } from '../lib/errors.js';

function toAppError(zodError) {
  const fieldErrors = {};
  for (const issue of zodError.issues) {
    const key = issue.path.length ? String(issue.path[issue.path.length - 1]) : '_';
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  const keys = Object.keys(fieldErrors);
  const message =
    keys.length === 1 && keys[0] === '_' ? fieldErrors._ : 'Please check the highlighted fields and try again.';
  return new AppError(422, message, fieldErrors);
}

/**
 * Server-side validation. Parsed (and sanitised) values are placed on req.valid –
 * controllers must read from there, never from the raw req.body / req.query.
 */
export const validate = (schemas) => (req, res, next) => {
  const valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) return next(toAppError(result.error));
    valid[part] = result.data;
  }
  req.valid = valid;
  next();
};
