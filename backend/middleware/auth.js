const jwt = require('jsonwebtoken');
const { models: { User } } = require('../models');

// Authentication middleware
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ 
        error: 'No token provided', 
        message: 'Access denied. Please login.' 
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-password');
    
    if (!user) {
      return res.status(401).json({ 
        error: 'Invalid token', 
        message: 'User not found.' 
      });
    }

    if (!user.isActive) {
      return res.status(401).json({ 
        error: 'Account disabled', 
        message: 'Your account has been disabled.' 
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        error: 'Token expired', 
        message: 'Your session has expired. Please login again.' 
      });
    }
    
    res.status(401).json({ 
      error: 'Invalid token', 
      message: 'Authentication failed.' 
    });
  }
};

// Role-based authorization middleware
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        error: 'Authentication required', 
        message: 'Please login to access this resource.' 
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: 'Insufficient permissions', 
        message: `Access denied. Required role: ${roles.join(' or ')}` 
      });
    }

    next();
  };
};

// Admin authorization middleware
const adminOnly = authorize('admin');

// Property owner or admin authorization
const propertyOwnerOrAdmin = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ 
        error: 'Authentication required', 
        message: 'Please login to access this resource.' 
      });
    }

    // Admin can access everything
    if (req.user.role === 'admin') {
      return next();
    }

    // Check if user owns the property
    const propertyId = req.params.propertyId || req.body.propertyId;
    if (!propertyId) {
      return res.status(400).json({ 
        error: 'Property ID required', 
        message: 'Property ID must be provided.' 
      });
    }

    const { Property } = require('../models');
    const property = await Property.findById(propertyId);
    
    if (!property) {
      return res.status(404).json({ 
        error: 'Property not found', 
        message: 'The requested property does not exist.' 
      });
    }

    if (property.owner.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ 
        error: 'Insufficient permissions', 
        message: 'You can only manage your own properties.' 
      });
    }

    req.property = property;
    next();
  } catch (error) {
    res.status(500).json({ 
      error: 'Authorization error', 
      message: error.message 
    });
  }
};

// Wallet verification middleware
const verifyWallet = async (req, res, next) => {
  try {
    const walletAddress = req.body.walletAddress || req.headers['x-wallet-address'];
    
    if (!walletAddress) {
      return res.status(400).json({ 
        error: 'Wallet address required', 
        message: 'Please connect your wallet.' 
      });
    }

    // Validate Ethereum address format
    const ethAddressRegex = /^0x[a-fA-F0-9]{40}$/;
    if (!ethAddressRegex.test(walletAddress)) {
      return res.status(400).json({ 
        error: 'Invalid wallet address', 
        message: 'Please provide a valid Ethereum address.' 
      });
    }

    // Check if wallet belongs to the authenticated user
    if (req.user && req.user.walletAddress) {
      if (req.user.walletAddress.toLowerCase() !== walletAddress.toLowerCase()) {
        return res.status(403).json({ 
          error: 'Wallet mismatch', 
          message: 'The wallet address does not match your account.' 
        });
      }
    }

    req.walletAddress = walletAddress.toLowerCase();
    next();
  } catch (error) {
    res.status(500).json({ 
      error: 'Wallet verification error', 
      message: error.message 
    });
  }
};

// Transaction validation middleware
const validateTransaction = (req, res, next) => {
  try {
    const { transactionHash } = req.body;
    
    if (!transactionHash) {
      return res.status(400).json({ 
        error: 'Transaction hash required', 
        message: 'Please provide a transaction hash.' 
      });
    }

    // Validate transaction hash format
    const txHashRegex = /^0x[a-fA-F0-9]{64}$/;
    if (!txHashRegex.test(transactionHash)) {
      return res.status(400).json({ 
        error: 'Invalid transaction hash', 
        message: 'Please provide a valid transaction hash.' 
      });
    }

    next();
  } catch (error) {
    res.status(500).json({ 
      error: 'Transaction validation error', 
      message: error.message 
    });
  }
};

// Rate limiting check for expensive operations
const rateLimitExpensive = (req, res, next) => {
  // This is a placeholder for more sophisticated rate limiting
  // In production, you might want to use Redis-based rate limiting
  const userLimits = req.user ? req.user.rateLimit || {} : {};
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute window
  const maxRequests = req.user?.role === 'admin' ? 100 : 10;
  
  const userKey = req.user ? req.user._id.toString() : req.ip;
  const requestKey = `${req.method}:${req.path}`;
  
  if (!req.app.locals.rateLimitStore) {
    req.app.locals.rateLimitStore = {};
  }
  
  const store = req.app.locals.rateLimitStore;
  const key = `${userKey}:${requestKey}`;
  
  if (!store[key]) {
    store[key] = { count: 0, resetTime: now + windowMs };
  }
  
  if (now > store[key].resetTime) {
    store[key] = { count: 0, resetTime: now + windowMs };
  }
  
  store[key].count++;
  
  if (store[key].count > maxRequests) {
    return res.status(429).json({ 
      error: 'Rate limit exceeded', 
      message: 'Too many requests. Please try again later.',
      retryAfter: Math.ceil((store[key].resetTime - now) / 1000)
    });
  }
  
  next();
};

// Optional authentication middleware (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return next();
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-password');
    
    if (user && user.isActive) {
      req.user = user;
    }
    
    next();
  } catch (error) {
    // Don't fail on invalid token for optional auth
    next();
  }
};

module.exports = {
  auth,
  authorize,
  adminOnly,
  propertyOwnerOrAdmin,
  verifyWallet,
  validateTransaction,
  rateLimitExpensive,
  optionalAuth
};