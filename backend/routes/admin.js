const express = require('express');
const { models: { User, Property, Transaction, ShareOwnership } } = require('../models');
const { auth, authorize } = require('../middleware/auth');
const { adminLimiter } = require('../middleware/rateLimiter');
const { asyncHandler, createError } = require('../middleware/errorHandler');
const web3Service = require('../services/web3Service');

const router = express.Router();

// All routes require admin authentication
router.use(auth);
router.use(requireRole(['admin']));

// Get admin dashboard data
router.get('/dashboard', asyncHandler(async (req, res) => {
  // Get basic counts
  const [
    totalUsers,
    totalProperties,
    totalTransactions,
    activeInvestments
  ] = await Promise.all([
    User.countDocuments(),
    Property.countDocuments(),
    Transaction.countDocuments(),
    ShareOwnership.countDocuments()
  ]);

  // Get financial metrics
  const [
    totalInvestmentAmount,
    totalPropertyValue,
    platformRevenue
  ] = await Promise.all([
    ShareOwnership.aggregate([
      { $group: { _id: null, total: { $sum: '$totalInvestment' } } }
    ]),
    Property.aggregate([
      { $group: { _id: null, total: { $sum: '$price' } } }
    ]),
    Transaction.aggregate([
      { $match: { status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$fees' } } }
    ])
  ]);

  // Get recent activity
  const recentTransactions = await Transaction.find()
    .sort({ createdAt: -1 })
    .limit(10)
    .populate('userId', 'username email')
    .populate('propertyId', 'title')
    .lean();

  const recentUsers = await User.find()
    .sort({ createdAt: -1 })
    .limit(5)
    .select('username email createdAt isActive')
    .lean();

  // Get property status distribution
  const propertyStats = await Property.aggregate([
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalValue: { $sum: '$price' }
      }
    }
  ]);

  // Get monthly growth data
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

  const monthlyGrowth = await User.aggregate([
    { $match: { createdAt: { $gte: sixMonthsAgo } } },
    {
      $group: {
        _id: {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' }
        },
        userCount: { $sum: 1 }
      }
    },
    { $sort: { '_id.year': 1, '_id.month': 1 } }
  ]);

  res.json({
    success: true,
    data: {
      overview: {
        totalUsers,
        totalProperties,
        totalTransactions,
        activeInvestments,
        totalInvestmentAmount: totalInvestmentAmount[0]?.total || 0,
        totalPropertyValue: totalPropertyValue[0]?.total || 0,
        platformRevenue: platformRevenue[0]?.total || 0
      },
      propertyStats,
      recentActivity: {
        transactions: recentTransactions,
        users: recentUsers
      },
      monthlyGrowth
    }
  });
}));

// Get detailed analytics
router.get('/analytics', asyncHandler(async (req, res) => {
  const { period = '30d' } = req.query;

  let startDate = new Date();
  switch (period) {
    case '7d':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(startDate.getDate() - 30);
      break;
    case '90d':
      startDate.setDate(startDate.getDate() - 90);
      break;
    case '1y':
      startDate.setFullYear(startDate.getFullYear() - 1);
      break;
    default:
      startDate.setDate(startDate.getDate() - 30);
  }

  // User analytics
  const userAnalytics = await User.aggregate([
    {
      $facet: {
        totalUsers: [{ $count: 'count' }],
        newUsers: [
          { $match: { createdAt: { $gte: startDate } } },
          { $count: 'count' }
        ],
        activeUsers: [
          { $match: { isActive: true } },
          { $count: 'count' }
        ],
        usersByRole: [
          {
            $group: {
              _id: '$role',
              count: { $sum: 1 }
            }
          }
        ],
        userGrowth: [
          { $match: { createdAt: { $gte: startDate } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: '$createdAt'
                }
              },
              count: { $sum: 1 }
            }
          },
          { $sort: { '_id': 1 } }
        ]
      }
    }
  ]);

  // Transaction analytics
  const transactionAnalytics = await Transaction.aggregate([
    {
      $facet: {
        totalTransactions: [
          { $match: { createdAt: { $gte: startDate } } },
          { $count: 'count' }
        ],
        transactionVolume: [
          { $match: { createdAt: { $gte: startDate }, status: 'completed' } },
          {
            $group: {
              _id: null,
              totalAmount: { $sum: '$amount' },
              totalFees: { $sum: '$fees' }
            }
          }
        ],
        transactionsByType: [
          { $match: { createdAt: { $gte: startDate } } },
          {
            $group: {
              _id: '$type',
              count: { $sum: 1 },
              totalAmount: { $sum: '$amount' }
            }
          }
        ],
        transactionsByStatus: [
          { $match: { createdAt: { $gte: startDate } } },
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 }
            }
          }
        ],
        dailyTransactions: [
          { $match: { createdAt: { $gte: startDate } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: '$createdAt'
                }
              },
              count: { $sum: 1 },
              volume: { $sum: '$amount' }
            }
          },
          { $sort: { '_id': 1 } }
        ]
      }
    }
  ]);

  // Property analytics
  const propertyAnalytics = await Property.aggregate([
    {
      $facet: {
        totalProperties: [{ $count: 'count' }],
        propertiesByStatus: [
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
              totalValue: { $sum: '$price' }
            }
          }
        ],
        propertiesByType: [
          {
            $group: {
              _id: '$propertyType',
              count: { $sum: 1 },
              averagePrice: { $avg: '$price' }
            }
          }
        ],
        fundingProgress: [
          {
            $project: {
              title: 1,
              totalShares: 1,
              availableShares: 1,
              fundedShares: { $subtract: ['$totalShares', '$availableShares'] },
              fundingPercentage: {
                $multiply: [
                  { $divide: [{ $subtract: ['$totalShares', '$availableShares'] }, '$totalShares'] },
                  100
                ]
              }
            }
          },
          { $sort: { fundingPercentage: -1 } },
          { $limit: 10 }
        ]
      }
    }
  ]);

  res.json({
    success: true,
    data: {
      period,
      users: userAnalytics[0],
      transactions: transactionAnalytics[0],
      properties: propertyAnalytics[0]
    }
  });
}));

// Get system health
router.get('/health', asyncHandler(async (req, res) => {
  const health = {
    database: 'healthy',
    blockchain: 'healthy',
    services: {}
  };

  // Check database connection
  try {
    await User.findOne().limit(1);
  } catch (error) {
    health.database = 'unhealthy';
    health.services.database = error.message;
  }

  // Check blockchain connection
  try {
    const isConnected = await web3Service.isConnected();
    if (!isConnected) {
      health.blockchain = 'unhealthy';
      health.services.blockchain = 'Not connected to blockchain network';
    }
  } catch (error) {
    health.blockchain = 'unhealthy';
    health.services.blockchain = error.message;
  }

  // Check pending transactions
  const pendingTransactions = await Transaction.countDocuments({ status: 'pending' });
  if (pendingTransactions > 100) {
    health.services.transactions = `${pendingTransactions} pending transactions (high)`;
  }

  // Check failed transactions in last hour
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentFailures = await Transaction.countDocuments({
    status: 'failed',
    createdAt: { $gte: oneHourAgo }
  });

  if (recentFailures > 10) {
    health.services.failedTransactions = `${recentFailures} failed transactions in last hour (high)`;
  }

  const overallHealth = health.database === 'healthy' && health.blockchain === 'healthy' ? 'healthy' : 'degraded';

  res.json({
    success: true,
    data: {
      status: overallHealth,
      ...health,
      timestamp: new Date().toISOString()
    }
  });
}));

// Manage users
router.get('/users', adminLimiter, asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    search,
    role,
    isActive,
    sortBy = 'createdAt',
    sortOrder = 'desc'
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

  if (role) filter.role = role;
  if (isActive !== undefined) filter.isActive = isActive === 'true';

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

  const users = await User.find(filter)
    .select('-password')
    .sort(sortOptions)
    .skip(skip)
    .limit(parseInt(limit))
    .lean();

  const total = await User.countDocuments(filter);

  // Enhance with investment data
  const enhancedUsers = await Promise.all(users.map(async (user) => {
    const [investmentCount, totalInvestment, transactionCount] = await Promise.all([
      ShareOwnership.countDocuments({ userId: user._id }),
      ShareOwnership.aggregate([
        { $match: { userId: user._id } },
        { $group: { _id: null, total: { $sum: '$totalInvestment' } } }
      ]),
      Transaction.countDocuments({ userId: user._id })
    ]);

    return {
      ...user,
      stats: {
        investmentCount,
        totalInvestment: totalInvestment[0]?.total || 0,
        transactionCount
      }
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

// Update user
router.put('/users/:userId', adminLimiter, asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { role, isActive, notes } = req.body;

  const user = await User.findById(userId).select('-password');
  if (!user) {
    throw createError.notFound('User not found');
  }

  const updates = {};
  if (role) updates.role = role;
  if (isActive !== undefined) updates.isActive = isActive;
  if (notes !== undefined) updates.adminNotes = notes;

  Object.assign(user, updates);
  await user.save();

  res.json({
    success: true,
    message: 'User updated successfully',
    user
  });
}));

// Get user details for admin
router.get('/users/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;

  const user = await User.findById(userId).select('-password').lean();
  if (!user) {
    throw createError.notFound('User not found');
  }

  // Get user's complete activity
  const [shareOwnerships, transactions, totalInvestment, totalGains] = await Promise.all([
    ShareOwnership.find({ userId })
      .populate('propertyId', 'title location price totalShares')
      .lean(),
    
    Transaction.find({ $or: [{ userId }, { toUserId: userId }] })
      .sort({ createdAt: -1 })
      .populate('propertyId', 'title')
      .lean(),
    
    ShareOwnership.aggregate([
      { $match: { userId: user._id } },
      { $group: { _id: null, total: { $sum: '$totalInvestment' } } }
    ]),
    
    ShareOwnership.aggregate([
      { $match: { userId: user._id } },
      {
        $lookup: {
          from: 'properties',
          localField: 'propertyId',
          foreignField: '_id',
          as: 'property'
        }
      },
      { $unwind: '$property' },
      {
        $project: {
          currentValue: {
            $multiply: [
              '$shares',
              { $divide: ['$property.price', '$property.totalShares'] }
            ]
          },
          investment: '$totalInvestment'
        }
      },
      {
        $group: {
          _id: null,
          totalCurrentValue: { $sum: '$currentValue' },
          totalInvestment: { $sum: '$investment' }
        }
      },
      {
        $project: {
          totalGains: { $subtract: ['$totalCurrentValue', '$totalInvestment'] }
        }
      }
    ])
  ]);

  const userStats = {
    totalInvestment: totalInvestment[0]?.total || 0,
    totalGains: totalGains[0]?.totalGains || 0,
    propertyCount: shareOwnerships.length,
    transactionCount: transactions.length
  };

  res.json({
    success: true,
    data: {
      user,
      stats: userStats,
      portfolio: shareOwnerships,
      recentTransactions: transactions.slice(0, 20)
    }
  });
}));

// Manage properties
router.get('/properties', adminLimiter, asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    status,
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const filter = {};
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { 'location.city': { $regex: search, $options: 'i' } },
      { propertyType: { $regex: search, $options: 'i' } }
    ];
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

  const properties = await Property.find(filter)
    .sort(sortOptions)
    .skip(skip)
    .limit(parseInt(limit))
    .populate('createdBy', 'username email')
    .lean();

  const total = await Property.countDocuments(filter);

  // Enhance with investment data
  const enhancedProperties = await Promise.all(properties.map(async (property) => {
    const [investorCount, totalInvestment] = await Promise.all([
      ShareOwnership.countDocuments({ propertyId: property._id }),
      ShareOwnership.aggregate([
        { $match: { propertyId: property._id } },
        { $group: { _id: null, total: { $sum: '$totalInvestment' } } }
      ])
    ]);

    const fundingProgress = ((property.totalShares - property.availableShares) / property.totalShares) * 100;

    return {
      ...property,
      stats: {
        investorCount,
        totalInvestment: totalInvestment[0]?.total || 0,
        fundingProgress: Math.round(fundingProgress * 100) / 100
      }
    };
  }));

  res.json({
    success: true,
    data: {
      properties: enhancedProperties,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// Update property
router.put('/properties/:propertyId', adminLimiter, asyncHandler(async (req, res) => {
  const { propertyId } = req.params;
  
  const allowedUpdates = [
    'title', 'description', 'status', 'images', 'features',
    'location', 'expectedROI', 'metadata'
  ];

  const updates = {};
  Object.keys(req.body).forEach(key => {
    if (allowedUpdates.includes(key)) {
      updates[key] = req.body[key];
    }
  });

  if (Object.keys(updates).length === 0) {
    throw createError.validation('No valid fields to update');
  }

  const property = await Property.findByIdAndUpdate(
    propertyId,
    { $set: updates },
    { new: true, runValidators: true }
  ).populate('createdBy', 'username email');

  if (!property) {
    throw createError.notFound('Property not found');
  }

  res.json({
    success: true,
    message: 'Property updated successfully',
    property
  });
}));

// Get transactions with admin details
router.get('/transactions', adminLimiter, asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    status,
    type,
    userId,
    propertyId,
    startDate,
    endDate
  } = req.query;

  const filter = {};
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (userId) filter.userId = userId;
  if (propertyId) filter.propertyId = propertyId;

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
    .populate('userId', 'username email walletAddress')
    .populate('toUserId', 'username email walletAddress')
    .populate('propertyId', 'title location')
    .lean();

  const total = await Transaction.countDocuments(filter);

  res.json({
    success: true,
    data: {
      transactions,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// Platform settings
router.get('/settings', asyncHandler(async (req, res) => {
  // This would typically come from a settings collection
  // For now, we'll return some mock settings
  const settings = {
    platform: {
      name: 'NexusPlay Real Estate',
      version: '1.0.0',
      maintenanceMode: false
    },
    fees: {
      platformFee: 0.025, // 2.5%
      transferFee: 0.01,  // 1%
      minimumInvestment: 100
    },
    blockchain: {
      network: process.env.BLOCKCHAIN_NETWORK || 'development',
      gasPrice: 'auto',
      confirmations: 3
    },
    security: {
      maxLoginAttempts: 5,
      lockoutDuration: 30, // minutes
      sessionTimeout: 24   // hours
    }
  };

  res.json({
    success: true,
    data: settings
  });
}));

// Update platform settings
router.put('/settings', adminLimiter, asyncHandler(async (req, res) => {
  // In a real application, this would update a settings collection
  // For now, we'll just validate and return the updated settings
  
  const allowedSettings = [
    'platform.maintenanceMode',
    'fees.platformFee',
    'fees.transferFee',
    'fees.minimumInvestment',
    'security.maxLoginAttempts',
    'security.lockoutDuration',
    'security.sessionTimeout'
  ];

  const updates = {};
  Object.keys(req.body).forEach(key => {
    if (allowedSettings.includes(key)) {
      updates[key] = req.body[key];
    }
  });

  if (Object.keys(updates).length === 0) {
    throw createError.validation('No valid settings to update');
  }

  // Here you would update the settings in the database
  
  res.json({
    success: true,
    message: 'Settings updated successfully',
    updates
  });
}));

// Export data
router.post('/export', adminLimiter, asyncHandler(async (req, res) => {
  const { type, format = 'json', dateRange } = req.body;

  if (!type) {
    throw createError.validation('Export type is required');
  }

  let data;
  const filter = {};

  if (dateRange) {
    filter.createdAt = {
      $gte: new Date(dateRange.start),
      $lte: new Date(dateRange.end)
    };
  }

  switch (type) {
    case 'users':
      data = await User.find(filter).select('-password').lean();
      break;
    case 'properties':
      data = await Property.find(filter).populate('createdBy', 'username').lean();
      break;
    case 'transactions':
      data = await Transaction.find(filter)
        .populate('userId', 'username email')
        .populate('propertyId', 'title')
        .lean();
      break;
    default:
      throw createError.validation('Invalid export type');
  }

  res.json({
    success: true,
    data: {
      type,
      format,
      recordCount: data.length,
      exportDate: new Date().toISOString(),
      data
    }
  });
}));

module.exports = router;