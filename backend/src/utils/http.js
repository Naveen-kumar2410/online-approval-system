export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

export const requireFields = (body, fields) => {
  const missing = fields.filter((field) => !body?.[field]);
  if (missing.length) {
    throw new HttpError(400, `Missing required field(s): ${missing.join(", ")}`);
  }
};
