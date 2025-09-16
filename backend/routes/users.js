const express = require('express');
const { User, ShareOwnership, Transaction, Property } = require('../models');
const { auth, requireRole } = require('../middleware/auth');
const { generalLimiter } = require('../middleware/rateLimiter');
const { asyncHandler, createError } = require('../middleware/errorHandler');
const web3Service = require('../services/web3Service');

const router = express.Router();

// Get user dashboard data
router.get('/dashboard', auth, asyncHandler(async (req, res) => {
  const userId = req.user._id;

  // Get user's portfolio
  const shareOwnerships = await ShareOwnership.find({ userId })
    .populate('propertyId', 'title location price totalShares status expectedROI images')
    .lean();

  // Get recent transactions
  const recentTransactions = await Transaction.find({
    $or: [{ userId }, { toUserId: userId }]
  })
    .sort({ createdAt: -1 })
    .limit(10)
    .populate('propertyId', 'title')
    .lean();

  // Calculate portfolio metrics
  let totalInvestment = 0;
  let totalCurrentValue = 0;
  let totalPropertiesOwned = shareOwnerships.length;

  const portfolioProperties = shareOwnerships.map(ownership => {
    const property = ownership.propertyId;
    const currentPricePerShare = property.price / property.totalShares;
    const currentValue = ownership.shares * currentPricePerShare;
    const gain = currentValue - ownership.totalInvestment;
    const gainPercent = ownership.totalInvestment > 0 ? (gain / ownership.totalInvestment) * 100 : 0;

    totalInvestment += ownership.totalInvestment;
    totalCurrentValue += currentValue;

    return {
      propertyId: property._id,
      title: property.title,
      location: property.location,
      image: property.images[0] || null,
      shares: ownership.shares,
      sharePercentage: ownership.sharePercentage,
      totalInvestment: ownership.totalInvestment,
      currentValue,
      gain,
      gainPercent,
      expectedROI: property.expectedROI,
      status: property.status
    };
  });

  const totalGain = totalCurrentValue - totalInvestment;
  const totalGainPercent = totalInvestment > 0 ? (totalGain / totalInvestment) * 100 : 0;

  // Get wallet balance if connected
  let walletBalance = 0;
  if (req.user.walletAddress) {
    try {
      walletBalance = await web3Service.getBalance(req.user.walletAddress);
    } catch (error) {
      console.error('Error fetching wallet balance:', error);
    }
  }

  res.json({
    success: true,
    data: {
      user: {
        id: req.user._id,
        username: req.user.username,
        email: req.user.email,
        walletAddress: req.user.walletAddress,
        isWalletConnected: req.user.isWalletConnected,
        walletBalance
      },
      portfolio: {
        totalInvestment,
        totalCurrentValue,
        totalGain,
        totalGainPercent,
        totalPropertiesOwned,
        properties: portfolioProperties
      },
      recentTransactions: recentTransactions.slice(0, 5),
      stats: {
        totalTransactions: recentTransactions.length,
        activeProperties: portfolioProperties.filter(p => p.status === 'active').length
      }
    }
  });
}));

// Get user's complete portfolio
router.get('/portfolio', auth, asyncHandler(async (req, res) => {
  const { sortBy = 'totalInvestment', sortOrder = 'desc' } = req.query;

  const shareOwnerships = await ShareOwnership.find({ userId: req.user._id })
    .populate('propertyId', 'title location price totalShares status expectedROI images createdAt')
    .lean();

  // Calculate detailed portfolio data
  const portfolio = shareOwnerships.map(ownership => {
    const property = ownership.propertyId;
    const currentPricePerShare = property.price / property.totalShares;
    const currentValue = ownership.shares * currentPricePerShare;
    const gain = currentValue - ownership.totalInvestment;
    const gainPercent = ownership.totalInvestment > 0 ? (gain / ownership.totalInvestment) * 100 : 0;

    return {
      propertyId: property._id,
      title: property.title,
      location: property.location,
      images: property.images,
      shares: ownership.shares,
      sharePercentage: ownership.sharePercentage,
      totalInvestment: ownership.totalInvestment,
      averagePurchasePrice: ownership.averagePurchasePrice,
      currentPricePerShare,
      currentValue,
      gain,
      gainPercent,
      expectedROI: property.expectedROI,
      status: property.status,
      firstPurchaseDate: ownership.firstPurchaseDate,
      lastPurchaseDate: ownership.lastPurchaseDate,
      propertyCreatedAt: property.createdAt
    };
  });

  // Sort portfolio
  portfolio.sort((a, b) => {
    const aValue = a[sortBy];
    const bValue = b[sortBy];
    
    if (sortOrder === 'asc') {
      return aValue > bValue ? 1 : -1;
    } else {
      return aValue < bValue ? 1 : -1;
    }
  });

  // Calculate summary
  const summary = portfolio.reduce((acc, item) => {
    acc.totalInvestment += item.totalInvestment;
    acc.totalCurrentValue += item.currentValue;
    acc.totalShares += item.shares;
    return acc;
  }, { totalInvestment: 0, totalCurrentValue: 0, totalShares: 0 });

  summary.totalGain = summary.totalCurrentValue - summary.totalInvestment;
  summary.totalGainPercent = summary.totalInvestment > 0 ? (summary.totalGain / summary.totalInvestment) * 100 : 0;
  summary.propertyCount = portfolio.length;

  res.json({
    success: true,
    data: {
      portfolio,
      summary
    }
  });
}));

// Get user's transaction history
router.get('/transactions', auth, asyncHandler(async (req, res) => {
  const { 
    page = 1, 
    limit = 20, 
    type, 
    propertyId, 
    status,
    startDate,
    endDate 
  } = req.query;

  // Build filter
  const filter = {
    $or: [
      { userId: req.user._id },
      { toUserId: req.user._id }
    ]
  };

  if (type) {
    filter.type = type;
  }

  if (propertyId) {
    filter.propertyId = propertyId;
  }

  if (status) {
    filter.status = status;
  }

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) filter.createdAt.$lte = new Date(endDate);
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const transactions = await Transaction.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate('propertyId', 'title location images')
    .populate('userId', 'username profile')
    .populate('toUserId', 'username profile')
    .lean();

  const total = await Transaction.countDocuments(filter);

  // Enhance transactions with user context
  const enhancedTransactions = transactions.map(transaction => {
    const isReceiver = transaction.toUserId && transaction.toUserId._id.toString() === req.user._id.toString();
    const isSender = transaction.userId._id.toString() === req.user._id.toString();

    return {
      ...transaction,
      userRole: isReceiver ? 'receiver' : 'sender',
      direction: isReceiver ? 'received' : 'sent'
    };
  });

  res.json({
    success: true,
    data: {
      transactions: enhancedTransactions,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// Get user's investment analytics
router.get('/analytics', auth, asyncHandler(async (req, res) => {
  const userId = req.user._id;

  // Get all user transactions
  const transactions = await Transaction.find({
    $or: [{ userId }, { toUserId: userId }],
    status: 'completed'
  })
    .populate('propertyId', 'title propertyType location')
    .sort({ createdAt: 1 })
    .lean();

  // Get portfolio data
  const shareOwnerships = await ShareOwnership.find({ userId })
    .populate('propertyId', 'price totalShares propertyType location expectedROI')
    .lean();

  // Calculate monthly investment flow
  const monthlyData = {};
  transactions.forEach(transaction => {
    const month = new Date(transaction.createdAt).toISOString().substring(0, 7); // YYYY-MM
    const isIncoming = transaction.toUserId && transaction.toUserId.toString() === userId.toString();
    
    if (!monthlyData[month]) {
      monthlyData[month] = { investment: 0, returns: 0, transactions: 0 };
    }

    if (transaction.type === 'share_purchase' && !isIncoming) {
      monthlyData[month].investment += transaction.amount;
    } else if (transaction.type === 'share_sale' && !isIncoming) {
      monthlyData[month].returns += transaction.amount;
    } else if (transaction.type === 'dividend' && isIncoming) {
      monthlyData[month].returns += transaction.amount;
    }

    monthlyData[month].transactions++;
  });

  // Property type distribution
  const propertyTypes = {};
  shareOwnerships.forEach(ownership => {
    const type = ownership.propertyId.propertyType;
    if (!propertyTypes[type]) {
      propertyTypes[type] = { count: 0, investment: 0, currentValue: 0 };
    }
    
    const currentValue = ownership.shares * (ownership.propertyId.price / ownership.propertyId.totalShares);
    propertyTypes[type].count++;
    propertyTypes[type].investment += ownership.totalInvestment;
    propertyTypes[type].currentValue += currentValue;
  });

  // Geographic distribution
  const locations = {};
  shareOwnerships.forEach(ownership => {
    const location = `${ownership.propertyId.location.city}, ${ownership.propertyId.location.state}`;
    if (!locations[location]) {
      locations[location] = { count: 0, investment: 0 };
    }
    
    locations[location].count++;
    locations[location].investment += ownership.totalInvestment;
  });

  // Performance metrics
  const totalInvestment = shareOwnerships.reduce((sum, ownership) => sum + ownership.totalInvestment, 0);
  const totalCurrentValue = shareOwnerships.reduce((sum, ownership) => {
    return sum + (ownership.shares * (ownership.propertyId.price / ownership.propertyId.totalShares));
  }, 0);

  const performance = {
    totalInvestment,
    totalCurrentValue,
    totalGain: totalCurrentValue - totalInvestment,
    totalGainPercent: totalInvestment > 0 ? ((totalCurrentValue - totalInvestment) / totalInvestment) * 100 : 0,
    averageROI: shareOwnerships.length > 0 ? 
      shareOwnerships.reduce((sum, ownership) => sum + (ownership.propertyId.expectedROI || 0), 0) / shareOwnerships.length : 0
  };

  res.json({
    success: true,
    data: {
      monthlyData: Object.keys(monthlyData).map(month => ({
        month,
        ...monthlyData[month]
      })).sort((a, b) => a.month.localeCompare(b.month)),
      propertyTypes: Object.keys(propertyTypes).map(type => ({
        type,
        ...propertyTypes[type]
      })),
      locations: Object.keys(locations).map(location => ({
        location,
        ...locations[location]
      })),
      performance,
      totalTransactions: transactions.length,
      activeInvestments: shareOwnerships.length
    }
  });
}));

// Update user profile
router.put('/profile', auth, generalLimiter, asyncHandler(async (req, res) => {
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

// Get user notifications
router.get('/notifications', auth, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, unreadOnly = false } = req.query;

  // This would typically come from a notifications collection
  // For now, we'll create notifications based on recent transactions and events
  const recentTransactions = await Transaction.find({
    $or: [{ userId: req.user._id }, { toUserId: req.user._id }]
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('propertyId', 'title')
    .lean();

  // Convert transactions to notification format
  const notifications = recentTransactions.map(transaction => {
    let title, message, type;
    const isReceiver = transaction.toUserId && transaction.toUserId.toString() === req.user._id.toString();

    switch (transaction.type) {
      case 'share_purchase':
        title = 'Share Purchase';
        message = `You purchased ${transaction.shares} shares of ${transaction.propertyId.title}`;
        type = 'transaction';
        break;
      case 'share_sale':
        title = 'Share Sale';
        message = `You sold ${transaction.shares} shares of ${transaction.propertyId.title}`;
        type = 'transaction';
        break;
      case 'share_transfer':
        title = isReceiver ? 'Shares Received' : 'Shares Transferred';
        message = isReceiver 
          ? `You received ${transaction.shares} shares of ${transaction.propertyId.title}`
          : `You transferred ${transaction.shares} shares of ${transaction.propertyId.title}`;
        type = 'transaction';
        break;
      case 'dividend':
        title = 'Dividend Payment';
        message = `You received a dividend payment of $${transaction.amount}`;
        type = 'dividend';
        break;
      default:
        title = 'Transaction Update';
        message = `Transaction ${transaction.status}`;
        type = 'update';
    }

    return {
      id: transaction._id,
      title,
      message,
      type,
      status: transaction.status,
      isRead: Math.random() > 0.3, // Random read status for demo
      createdAt: transaction.createdAt,
      propertyId: transaction.propertyId._id,
      propertyTitle: transaction.propertyId.title
    };
  });

  // Filter unread if requested
  const filteredNotifications = unreadOnly === 'true' 
    ? notifications.filter(n => !n.isRead)
    : notifications;

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const paginatedNotifications = filteredNotifications.slice(skip, skip + parseInt(limit));

  res.json({
    success: true,
    data: {
      notifications: paginatedNotifications,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: filteredNotifications.length,
        pages: Math.ceil(filteredNotifications.length / parseInt(limit))
      },
      unreadCount: notifications.filter(n => !n.isRead).length
    }
  });
}));

// Get user's favorite properties
router.get('/favorites', auth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate('favoriteProperties', 'title description price totalShares availableShares location images status')
    .lean();

  res.json({
    success: true,
    data: user.favoriteProperties || []
  });
}));

// Add property to favorites
router.post('/favorites/:propertyId', auth, asyncHandler(async (req, res) => {
  const { propertyId } = req.params;

  const property = await Property.findById(propertyId);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  if (req.user.favoriteProperties.includes(propertyId)) {
    throw createError.conflict('Property is already in favorites');
  }

  req.user.favoriteProperties.push(propertyId);
  await req.user.save();

  res.json({
    success: true,
    message: 'Property added to favorites',
    favoriteProperties: req.user.favoriteProperties
  });
}));

// Remove property from favorites
router.delete('/favorites/:propertyId', auth, asyncHandler(async (req, res) => {
  const { propertyId } = req.params;

  const index = req.user.favoriteProperties.indexOf(propertyId);
  if (index === -1) {
    throw createError.notFound('Property not found in favorites');
  }

  req.user.favoriteProperties.splice(index, 1);
  await req.user.save();

  res.json({
    success: true,
    message: 'Property removed from favorites',
    favoriteProperties: req.user.favoriteProperties
  });
}));

// Deactivate user account
router.put('/deactivate', auth, asyncHandler(async (req, res) => {
  const { password } = req.body;

  if (!password) {
    throw createError.validation('Password is required to deactivate account');
  }

  const isPasswordValid = await req.user.comparePassword(password);
  if (!isPasswordValid) {
    throw createError.unauthorized('Invalid password');
  }

  // Check if user has active investments
  const activeInvestments = await ShareOwnership.find({ userId: req.user._id });
  if (activeInvestments.length > 0) {
    throw createError.conflict('Cannot deactivate account with active investments. Please sell all shares first.');
  }

  req.user.isActive = false;
  req.user.deactivatedAt = Date.now();
  await req.user.save();

  res.json({
    success: true,
    message: 'Account deactivated successfully'
  });
}));

// Admin routes
// Get all users (admin only)
router.get('/admin/users', auth, requireRole(['admin']), asyncHandler(async (req, res) => {
  const { 
    page = 1, 
    limit = 20, 
    search, 
    role, 
    isActive 
  } = req.query;

  const filter = {};

  if (search) {
    filter.$or = [
      { username: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { 'profile.firstName': { $regex: search, $options: 'i' } },
      { 'profile.lastName': { $regex: search, $options: 'i' } }
    ];
  }

  if (role) {
    filter.role = role;
  }

  if (isActive !== undefined) {
    filter.isActive = isActive === 'true';
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const users = await User.find(filter)
    .select('-password')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .lean();

  const total = await User.countDocuments(filter);

  // Enhance users with investment data
  const enhancedUsers = await Promise.all(users.map(async (user) => {
    const investmentCount = await ShareOwnership.countDocuments({ userId: user._id });
    const totalInvestment = await ShareOwnership.aggregate([
      { $match: { userId: user._id } },
      { $group: { _id: null, total: { $sum: '$totalInvestment' } } }
    ]);

    return {
      ...user,
      investmentCount,
      totalInvestment: totalInvestment[0]?.total || 0
    };
  }));

  res.json({
    success: true,
    data: {
      users: enhancedUsers,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// Update user by admin
router.put('/admin/users/:userId', auth, requireRole(['admin']), asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { role, isActive } = req.body;

  const user = await User.findById(userId).select('-password');
  if (!user) {
    throw createError.notFound('User not found');
  }

  if (role) {
    user.role = role;
  }

  if (isActive !== undefined) {
    user.isActive = isActive;
  }

  await user.save();

  res.json({
    success: true,
    message: 'User updated successfully',
    user
  });
}));

module.exports = router;