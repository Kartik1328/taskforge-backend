import ApiError from '../utils/ApiError.js';

const errorMiddleware = (err, req, res, next) => {
  console.error(err.stack);

  // Only ApiError messages are written deliberately for the client (e.g. "Invalid email or
  // password"). Anything else — a driver error, a bug, a missing table — is logged above but
  // never sent to the client, since it can leak internal details (schema, file paths, etc.).
  const isOperationalError = err instanceof ApiError;
  const statusCode = isOperationalError ? err.statusCode : 500;
  const message = isOperationalError ? err.message : 'Internal Server Error';

  res.status(statusCode).json({ success: false, message });
};

export default errorMiddleware;