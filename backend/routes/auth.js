const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { models: { User } } = require('../models');
const { auth, optionalAuth } = require('../middleware/auth');
const { authLimiter, passwordResetLimiter } = require('../middleware/rateLimiter');
const { asyncHandler, createError } = require('../middleware/errorHandler');
const web3Service = require('../services/web3Service');

const router = express.Router();

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: '24h',
  });
};

// Register endpoint
router.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const { username, email, password, role, walletAddress } = req.body;

  // Validation
  if (!username || !email || !password) {
    throw createError.validation('Username, email, and password are required');
  }

  if (password.length < 6) {
    throw createError.validation('Password must be at least 6 characters long');
  }

  // Validate wallet address if provided
  if (walletAddress && !web3Service.isValidAddress(walletAddress)) {
    throw createError.validation('Invalid wallet address format');
  }

  // Check if user already exists
  const existingUser = await User.findOne({
    $or: [
      { email: email.toLowerCase() },
      { username: username.toLowerCase() }
    ]
  });

  if (existingUser) {
    throw createError.conflict('User with this email or username already exists');
  }

  // Check if wallet address is already connected
  if (walletAddress) {
    const walletUser = await User.findOne({ 
      walletAddress: walletAddress.toLowerCase() 
    });
    
    if (walletUser) {
      throw createError.conflict('This wallet address is already connected to another account');
    }
  }

  // Create user
  const user = new User({
    username: username.toLowerCase().trim(),
    email: email.toLowerCase().trim(),
    password,
    role: role || 'customer',
    walletAddress: walletAddress?.toLowerCase(),
    isWalletConnected: !!walletAddress
  });

  await user.save();

  // Generate token
  const token = generateToken(user._id);

  // Remove password from response
  const userResponse = user.toObject();
  delete userResponse.password;

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    token,
    user: userResponse
  });
}));

// Login endpoint
router.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const { login, password, walletAddress } = req.body;

  if (!login || !password) {
    throw createError.validation('Email/username and password are required');
  }

  // Find user by email or username
  const user = await User.findByLogin(login);

  if (!user || user.isLocked) {
    throw createError.unauthorized('Invalid credentials or account locked');
  }

  // Check password
  const isPasswordValid = await user.comparePassword(password);

  if (!isPasswordValid) {
    await user.incLoginAttempts();
    throw createError.unauthorized('Invalid credentials');
  }

  // Reset login attempts on successful login
  if (user.loginAttempts > 0) {
    await user.resetLoginAttempts();
  }

  // Update wallet address if provided
  if (walletAddress) {
    if (!web3Service.isValidAddress(walletAddress)) {
      throw createError.validation('Invalid wallet address format');
    }

    // Check if wallet is already connected to another account
    const walletUser = await User.findOne({ 
      walletAddress: walletAddress.toLowerCase(),
      _id: { $ne: user._id }
    });
    
    if (walletUser) {
      throw createError.conflict('This wallet address is already connected to another account');
    }

    user.walletAddress = walletAddress.toLowerCase();
    user.isWalletConnected = true;
  }

  // Update last login
  user.lastLogin = Date.now();
  await user.save();

  // Generate token
  const token = generateToken(user._id);

  // Remove password from response
  const userResponse = user.toObject();
  delete userResponse.password;

  res.json({
    success: true,
    message: 'Login successful',
    token,
    user: userResponse
  });
}));

// Wallet login endpoint (MetaMask integration)
router.post('/wallet-login', authLimiter, asyncHandler(async (req, res) => {
  const { walletAddress, signature, message } = req.body;

  if (!walletAddress || !signature || !message) {
    throw createError.validation('Wallet address, signature, and message are required');
  }

  if (!web3Service.isValidAddress(walletAddress)) {
    throw createError.validation('Invalid wallet address format');
  }

  // TODO: Verify signature with Web3
  // For now, we'll just check if the wallet is registered
  
  const user = await User.findOne({ 
    walletAddress: walletAddress.toLowerCase() 
  });

  if (!user) {
    throw createError.notFound('No account found for this wallet address');
  }

  if (!user.isActive) {
    throw createError.unauthorized('Account is disabled');
  }

  // Update last login
  user.lastLogin = Date.now();
  await user.save();

  // Generate token
  const token = generateToken(user._id);

  // Remove password from response
  const userResponse = user.toObject();
  delete userResponse.password;

  res.json({
    success: true,
    message: 'Wallet login successful',
    token,
    user: userResponse
  });
}));

// Connect wallet endpoint
router.post('/connect-wallet', auth, asyncHandler(async (req, res) => {
  const { walletAddress } = req.body;

  if (!walletAddress) {
    throw createError.validation('Wallet address is required');
  }

  if (!web3Service.isValidAddress(walletAddress)) {
    throw createError.validation('Invalid wallet address format');
  }

  // Check if wallet is already connected to another account
  const walletUser = await User.findOne({ 
    walletAddress: walletAddress.toLowerCase(),
    _id: { $ne: req.user._id }
  });
  
  if (walletUser) {
    throw createError.conflict('This wallet address is already connected to another account');
  }

  // Update user's wallet
  req.user.walletAddress = walletAddress.toLowerCase();
  req.user.isWalletConnected = true;
  await req.user.save();

  // Remove password from response
  const userResponse = req.user.toObject();
  delete userResponse.password;

  res.json({
    success: true,
    message: 'Wallet connected successfully',
    user: userResponse
  });
}));

// Disconnect wallet endpoint
router.post('/disconnect-wallet', auth, asyncHandler(async (req, res) => {
  req.user.walletAddress = null;
  req.user.isWalletConnected = false;
  await req.user.save();

  // Remove password from response
  const userResponse = req.user.toObject();
  delete userResponse.password;

  res.json({
    success: true,
    message: 'Wallet disconnected successfully',
    user: userResponse
  });
}));

// Get current user endpoint
router.get('/me', auth, asyncHandler(async (req, res) => {
  // Remove password from response
  const userResponse = req.user.toObject();
  delete userResponse.password;

  res.json({
    success: true,
    user: userResponse
  });
}));

// Update profile endpoint
router.put('/profile', auth, asyncHandler(async (req, res) => {
  const allowedUpdates = [
    'profile.firstName',
    'profile.lastName',
    'profile.phoneNumber',
    'profile.dateOfBirth',
    'profile.bio',
    'address.street',
    'address.city',
    'address.state',
    'address.zipCode',
    'address.country',
    'investmentProfile.riskTolerance',
    'investmentProfile.investmentGoals',
    'investmentProfile.maxInvestmentAmount'
  ];

  const updates = {};
  
  // Process nested updates
  Object.keys(req.body).forEach(key => {
    if (allowedUpdates.includes(key)) {
      const keys = key.split('.');
      if (keys.length === 2) {
        if (!updates[keys[0]]) updates[keys[0]] = {};
        updates[keys[0]][keys[1]] = req.body[key];
      } else {
        updates[key] = req.body[key];
      }
    }
  });

  if (Object.keys(updates).length === 0) {
    throw createError.validation('No valid fields to update');
  }

  // Update user
  Object.keys(updates).forEach(key => {
    if (typeof updates[key] === 'object' && !Array.isArray(updates[key])) {
      Object.keys(updates[key]).forEach(subKey => {
        req.user[key][subKey] = updates[key][subKey];
      });
    } else {
      req.user[key] = updates[key];
    }
  });

  await req.user.save();

  // Remove password from response
  const userResponse = req.user.toObject();
  delete userResponse.password;

  res.json({
    success: true,
    message: 'Profile updated successfully',
    user: userResponse
  });
}));

// Change password endpoint
router.put('/change-password', auth, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    throw createError.validation('Current password and new password are required');
  }

  if (newPassword.length < 6) {
    throw createError.validation('New password must be at least 6 characters long');
  }

  // Verify current password
  const isCurrentPasswordValid = await req.user.comparePassword(currentPassword);
  
  if (!isCurrentPasswordValid) {
    throw createError.unauthorized('Current password is incorrect');
  }

  // Update password
  req.user.password = newPassword;
  await req.user.save();

  res.json({
    success: true,
    message: 'Password changed successfully'
  });
}));

// Logout endpoint (optional - mainly for client-side token removal)
router.post('/logout', optionalAuth, (req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
});

// Check username availability
router.get('/check-username/:username', asyncHandler(async (req, res) => {
  const { username } = req.params;

  if (!username || username.length < 3) {
    throw createError.validation('Username must be at least 3 characters long');
  }

  const existingUser = await User.findOne({ 
    username: username.toLowerCase() 
  });

  res.json({
    success: true,
    available: !existingUser,
    message: existingUser ? 'Username is already taken' : 'Username is available'
  });
}));

// Check email availability
router.get('/check-email/:email', asyncHandler(async (req, res) => {
  const { email } = req.params;

  const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
  if (!emailRegex.test(email)) {
    throw createError.validation('Invalid email format');
  }

  const existingUser = await User.findOne({ 
    email: email.toLowerCase() 
  });

  res.json({
    success: true,
    available: !existingUser,
    message: existingUser ? 'Email is already registered' : 'Email is available'
  });
}));

// Refresh token endpoint
router.post('/refresh-token', auth, asyncHandler(async (req, res) => {
  // Generate new token
  const token = generateToken(req.user._id);

  res.json({
    success: true,
    message: 'Token refreshed successfully',
    token
  });
}));

module.exports = router;