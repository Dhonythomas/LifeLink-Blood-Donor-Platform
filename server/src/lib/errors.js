export class AppError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} message Safe, user-facing message
   * @param {object} [fieldErrors] Optional map of field -> message
   */
  constructor(status, message, fieldErrors) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export const badRequest = (msg = 'Bad request', fields) => new AppError(400, msg, fields);
export const unauthorized = (msg = 'Please sign in to continue') => new AppError(401, msg);
export const forbidden = (msg = 'You do not have permission to do that') => new AppError(403, msg);
export const notFound = (msg = 'Not found') => new AppError(404, msg);
export const conflict = (msg = 'Conflict') => new AppError(409, msg);
