const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error for debugging
  console.error('\n🔥 Error Handler Caught:', {
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    url: req.url,
    method: req.method,
    ip: req.ip,
    user: req.user ? req.user.username : 'Anonymous'
  });

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    const message = 'Invalid ID format';
    error = { message, statusCode: 400 };
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    const message = `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`;
    error = { message, statusCode: 400 };
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map(val => val.message).join(', ');
    error = { message, statusCode: 400 };
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    const message = 'Invalid token';
    error = { message, statusCode: 401 };
  }

  if (err.name === 'TokenExpiredError') {
    const message = 'Token expired';
    error = { message, statusCode: 401 };
  }

  // Web3 errors
  if (err.message && err.message.includes('revert')) {
    const message = 'Smart contract transaction failed';
    error = { message, statusCode: 400 };
  }

  if (err.message && err.message.includes('insufficient funds')) {
    const message = 'Insufficient funds for transaction';
    error = { message, statusCode: 400 };
  }

  if (err.message && err.message.includes('gas')) {
    const message = 'Transaction gas estimation failed';
    error = { message, statusCode: 400 };
  }

  // Network errors
  if (err.code === 'ENOTFOUND' || err.code === 'ECONNREFUSED') {
    const message = 'Service temporarily unavailable';
    error = { message, statusCode: 503 };
  }

  // File upload errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    const message = 'File too large';
    error = { message, statusCode: 413 };
  }

  if (err.code === 'LIMIT_FILE_COUNT') {
    const message = 'Too many files';
    error = { message, statusCode: 413 };
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    const message = 'Unexpected file field';
    error = { message, statusCode: 400 };
  }

  // IPFS errors
  if (err.message && err.message.includes('IPFS')) {
    const message = 'File storage service unavailable';
    error = { message, statusCode: 503 };
  }

  // Database connection errors
  if (err.message && err.message.includes('ECONNREFUSED') && err.message.includes('27017')) {
    const message = 'Database connection failed';
    error = { message, statusCode: 503 };
  }

  // Rate limiting errors (handled by rate limiter middleware)
  if (err.status === 429) {
    error = { 
      message: err.message || 'Too many requests', 
      statusCode: 429,
      retryAfter: err.retryAfter 
    };
  }

  // Default to 500 server error
  const statusCode = error.statusCode || 500;
  const message = error.message || 'Internal server error';

  // Prepare error response
  const errorResponse = {
    success: false,
    error: message,
    ...(error.retryAfter && { retryAfter: error.retryAfter })
  };

  // Add stack trace in development
  if (process.env.NODE_ENV === 'development') {
    errorResponse.stack = err.stack;
    errorResponse.details = {
      name: err.name,
      code: err.code,
      syscall: err.syscall,
      errno: err.errno
    };
  }

  // Add request info for debugging
  if (process.env.NODE_ENV === 'development') {
    errorResponse.request = {
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: req.body,
      params: req.params,
      query: req.query
    };
  }

  res.status(statusCode).json(errorResponse);
};

// Async error handler wrapper
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Custom error class
class AppError extends Error {
  constructor(message, statusCode, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    
    Error.captureStackTrace(this, this.constructor);
  }
}

// Error types
const ErrorTypes = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR: 'AUTHORIZATION_ERROR',
  NOT_FOUND_ERROR: 'NOT_FOUND_ERROR',
  CONFLICT_ERROR: 'CONFLICT_ERROR',
  BLOCKCHAIN_ERROR: 'BLOCKCHAIN_ERROR',
  NETWORK_ERROR: 'NETWORK_ERROR',
  INTERNAL_ERROR: 'INTERNAL_ERROR'
};

// Pre-defined error creators
const createError = {
  validation: (message = 'Validation failed') => new AppError(message, 400),
  notFound: (resource = 'Resource') => new AppError(`${resource} not found`, 404),
  unauthorized: (message = 'Unauthorized access') => new AppError(message, 401),
  forbidden: (message = 'Forbidden access') => new AppError(message, 403),
  conflict: (message = 'Conflict occurred') => new AppError(message, 409),
  blockchain: (message = 'Blockchain operation failed') => new AppError(message, 400),
  network: (message = 'Network error occurred') => new AppError(message, 503),
  internal: (message = 'Internal server error') => new AppError(message, 500)
};

module.exports = {
  errorHandler,
  asyncHandler,
  AppError,
  ErrorTypes,
  createError
};