const rateLimit = require('express-rate-limit');

// Basic rate limiter for all routes
const basicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'Too many requests from this IP, please try again later.',
    retryAfter: 15 * 60 // 15 minutes in seconds
  },
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests',
      message: 'Too many requests from this IP, please try again later.',
      retryAfter: 15 * 60
    });
  }
});

// Strict rate limiter for authentication routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 requests per windowMs for auth routes
  skipSuccessfulRequests: true, // Don't count successful requests
  message: {
    error: 'Too many authentication attempts',
    message: 'Too many login attempts from this IP, please try again later.',
    retryAfter: 15 * 60
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many authentication attempts',
      message: 'Too many login attempts from this IP, please try again later.',
      retryAfter: 15 * 60
    });
  }
});

// Very strict rate limiter for password reset
const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // Limit each IP to 3 password reset requests per hour
  message: {
    error: 'Too many password reset attempts',
    message: 'Too many password reset attempts from this IP, please try again later.',
    retryAfter: 60 * 60
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many password reset attempts',
      message: 'Too many password reset attempts from this IP, please try again later.',
      retryAfter: 60 * 60
    });
  }
});

// Rate limiter for expensive blockchain operations
const blockchainLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20, // Limit each IP to 20 blockchain requests per minute
  message: {
    error: 'Too many blockchain requests',
    message: 'Too many blockchain requests, please try again later.',
    retryAfter: 60
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many blockchain requests',
      message: 'Too many blockchain requests, please try again later.',
      retryAfter: 60
    });
  }
});

// Rate limiter for trading operations
const tradingLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // Limit each IP to 30 trading requests per minute
  message: {
    error: 'Too many trading requests',
    message: 'Too many trading requests, please try again later.',
    retryAfter: 60
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many trading requests',
      message: 'Too many trading requests, please try again later.',
      retryAfter: 60
    });
  }
});

// Rate limiter for file uploads
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50, // Limit each IP to 50 uploads per 15 minutes
  message: {
    error: 'Too many upload requests',
    message: 'Too many file uploads from this IP, please try again later.',
    retryAfter: 15 * 60
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many upload requests',
      message: 'Too many file uploads from this IP, please try again later.',
      retryAfter: 15 * 60
    });
  }
});

// Custom rate limiter factory for specific use cases
const createCustomLimiter = (windowMs, max, message, skipSuccessfulRequests = false) => {
  return rateLimit({
    windowMs,
    max,
    skipSuccessfulRequests,
    message: {
      error: 'Rate limit exceeded',
      message,
      retryAfter: Math.ceil(windowMs / 1000)
    },
    handler: (req, res) => {
      res.status(429).json({
        error: 'Rate limit exceeded',
        message,
        retryAfter: Math.ceil(windowMs / 1000)
      });
    }
  });
};

module.exports = {
  basicLimiter,
  authLimiter,
  passwordResetLimiter,
  blockchainLimiter,
  tradingLimiter,
  uploadLimiter,
  createCustomLimiter
};