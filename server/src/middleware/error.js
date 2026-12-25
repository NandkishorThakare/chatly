import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const notFound = (req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Something went wrong on the server';
  let details = err.details;

  // Multer upload errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    status = 400;
    message = `File is too large. Maximum allowed size is ${env.maxUploadMb} MB.`;
  } else if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
    status = 400;
    message = 'Only one file can be uploaded at a time.';
  } else if (err.name === 'MulterError') {
    status = 400;
    message = 'File upload failed. Please try again.';
  }

  // Mongoose validation / cast / duplicate errors
  if (err.name === 'ValidationError' && err.errors) {
    status = 400;
    const first = Object.values(err.errors)[0];
    message = first?.message || 'Invalid data provided';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid identifier supplied';
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'value';
    if (field === 'dmKey') message = 'This conversation already exists';
    else if (field === 'clientId') message = 'Duplicate message ignored';
    else message = `That ${field} is already in use`;
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Your session has expired. Please sign in again.';
  }

  if (status >= 500) {
    console.error('[error]', err);
    if (env.isProd) message = 'Something went wrong on the server';
  }

  res.status(status).json({
    message,
    ...(details ? { errors: details } : {}),
    ...(env.isProd ? {} : status >= 500 && err.stack ? { stack: err.stack } : {}),
  });
};
