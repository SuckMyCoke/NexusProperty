const express = require('express');
const { models: { Property, User, Transaction, ShareOwnership } } = require('../models');
const { auth, authorize } = require('../middleware/auth');
const { propertyLimiter } = require('../middleware/rateLimiter');
const { asyncHandler, createError } = require('../middleware/errorHandler');
const web3Service = require('../services/web3Service');

const router = express.Router();

// Get all properties (public endpoint with filters)
router.get('/', asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    sortBy = 'createdAt',
    sortOrder = 'desc',
    minPrice,
    maxPrice,
    propertyType,
    location,
    status,
    search
  } = req.query;

  // Build filter object
  const filter = {};

  if (minPrice || maxPrice) {
    filter.price = {};
    if (minPrice) filter.price.$gte = parseFloat(minPrice);
    if (maxPrice) filter.price.$lte = parseFloat(maxPrice);
  }

  if (propertyType) {
    filter.propertyType = propertyType;
  }

  if (location) {
    filter['location.city'] = { $regex: location, $options: 'i' };
  }

  if (status) {
    filter.status = status;
  } else {
    // Default: only show active properties for public
    filter.status = 'active';
  }

  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { 'location.city': { $regex: search, $options: 'i' } },
      { 'location.state': { $regex: search, $options: 'i' } }
    ];
  }

  // Calculate pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

  // Execute query
  const properties = await Property.find(filter)
    .sort(sortOptions)
    .skip(skip)
    .limit(parseInt(limit))
    .populate('createdBy', 'username email')
    .lean();

  const total = await Property.countDocuments(filter);

  res.json({
    success: true,
    data: {
      properties,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// Get single property by ID
router.get('/:id', asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id)
    .populate('createdBy', 'username email profile')
    .lean();

  if (!property) {
    throw createError.notFound('Property not found');
  }

  // Get share ownership data if property is fractionalized
  if (property.tokenId) {
    const shareOwnerships = await ShareOwnership.find({ 
      propertyId: property._id 
    })
    .populate('userId', 'username profile.firstName profile.lastName')
    .sort({ sharePercentage: -1 })
    .limit(10)
    .lean();

    property.topShareholders = shareOwnerships;
  }

  res.json({
    success: true,
    data: property
  });
}));

// Create new property (admin only)
router.post('/', auth, authorize('admin'), propertyLimiter, asyncHandler(async (req, res) => {
  const {
    title,
    description,
    price,
    totalShares,
    propertyType,
    location,
    images,
    features,
    documents,
    expectedROI,
    metadata
  } = req.body;

  // Validation
  if (!title || !description || !price || !totalShares || !propertyType || !location) {
    throw createError.validation('Missing required fields: title, description, price, totalShares, propertyType, location');
  }

  if (price <= 0 || totalShares <= 0) {
    throw createError.validation('Price and total shares must be positive numbers');
  }

  if (totalShares > 1000000) {
    throw createError.validation('Total shares cannot exceed 1,000,000');
  }

  // Create property in database
  const property = new Property({
    title,
    description,
    price,
    totalShares,
    propertyType,
    location,
    images: images || [],
    features: features || [],
    documents: documents || [],
    expectedROI,
    metadata: metadata || {},
    createdBy: req.user._id,
    status: 'pending' // Will be activated after blockchain deployment
  });

  await property.save();

  // Deploy property NFT to blockchain
  try {
    const metadataUri = `ipfs://property-${property._id}`;
    const blockchainResult = await web3Service.createProperty(
      property._id.toString(),
      title,
      price,
      totalShares,
      metadataUri
    );

    // Update property with blockchain data
    property.tokenId = blockchainResult.tokenId;
    property.contractAddress = blockchainResult.contractAddress;
    property.transactionHash = blockchainResult.transactionHash;
    property.blockNumber = blockchainResult.blockNumber;
    property.status = 'active';
    
    await property.save();

    // Create initial transaction record
    const transaction = new Transaction({
      type: 'property_creation',
      propertyId: property._id,
      userId: req.user._id,
      amount: price,
      shares: totalShares,
      pricePerShare: price / totalShares,
      transactionHash: blockchainResult.transactionHash,
      blockNumber: blockchainResult.blockNumber,
      status: 'completed'
    });

    await transaction.save();

    res.status(201).json({
      success: true,
      message: 'Property created and deployed to blockchain successfully',
      data: property
    });

  } catch (blockchainError) {
    // If blockchain deployment fails, mark property as failed
    property.status = 'failed';
    property.errorMessage = blockchainError.message;
    await property.save();

    throw createError.internal(`Failed to deploy property to blockchain: ${blockchainError.message}`);
  }
}));

// List an existing property on-chain (admin only)
router.post('/:id/list-onchain', auth, authorize('admin'), asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw createError.notFound('Property not found');
  if (property.blockchain && property.blockchain.tokenId) {
    return res.json({ success: true, message: 'Property already on-chain', data: property });
  }

  // Prepare on-chain listing parameters
  const adminEnv = process.env.ADMIN_ADDRESS;
  const ganacheAccounts = web3Service.accounts || [];
  let from = ganacheAccounts[0];
  if (adminEnv && ganacheAccounts.some(a => a.toLowerCase() === adminEnv.toLowerCase())) {
    from = adminEnv;
  }
  if (!from) throw createError.internal('No admin account available for on-chain listing');

  const name = property.title || 'Property';
  const description = property.description || '';
  const location = property.location?.city ? `${property.location.city}, ${property.location.state || ''}`.trim() : 'Unknown';
  const priceUSD = Number(property.price || property.financials?.totalValue || 0);
  const totalShares = String(property.totalShares || property.financials?.totalShares || 1000);
  if (!priceUSD || !totalShares) throw createError.validation('Missing total value or total shares');

  const metadataURI = `ipfs://property-${property._id}`;
  const usdPerEth = Number(process.env.USD_PER_ETH || process.env.EXCHANGE_RATE_USD_PER_ETH || 2000);
  if (!(usdPerEth > 0)) throw createError.internal('Invalid USD_PER_ETH configuration');
  const priceCents = Math.round(priceUSD * 100);
  const rateCents = Math.round(usdPerEth * 100);
  const totalValueWei = ((BigInt(priceCents) * 1000000000000000000n) / BigInt(rateCents)).toString();

  const result = await web3Service.listPropertyOnChain({
    fromAddress: from,
    name,
    description,
    location,
    totalValueWei,
    totalShares,
    metadataURI
  });

  // Persist blockchain identifiers
  property.blockchain = property.blockchain || {};
  if (result.propertyId != null) property.blockchain.tokenId = result.propertyId;
  if (result.blockNumber != null) property.blockchain.blockNumber = result.blockNumber;
  property.status = 'active';
  await property.save();

  res.json({ success: true, message: 'Property listed on-chain', data: property, tx: { hash: result.txHash } });
}));

// Update property (admin only)
router.put('/:id', auth, authorize('admin'), asyncHandler(async (req, res) => {
  const allowedUpdates = [
    'title', 'description', 'images', 'features', 'documents',
    'location', 'expectedROI', 'metadata', 'status'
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
    req.params.id,
    { $set: updates },
    { new: true, runValidators: true }
  ).populate('createdBy', 'username email');

  if (!property) {
    throw createError.notFound('Property not found');
  }

  res.json({
    success: true,
    message: 'Property updated successfully',
    data: property
  });
}));

// Delete property (admin only)
router.delete('/:id', auth, authorize('admin'), asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);

  if (!property) {
    throw createError.notFound('Property not found');
  }

  // Check if property has active shareholders
  if (property.availableShares < property.totalShares) {
    throw createError.conflict('Cannot delete property with active shareholders');
  }

  // Delete related data
  await Promise.all([
    ShareOwnership.deleteMany({ propertyId: property._id }),
    Transaction.deleteMany({ propertyId: property._id })
  ]);

  await Property.findByIdAndDelete(req.params.id);

  res.json({
    success: true,
    message: 'Property deleted successfully'
  });
}));

// Get property analytics (admin only)
router.get('/:id/analytics', auth, authorize('admin'), asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);

  if (!property) {
    throw createError.notFound('Property not found');
  }

  // Get comprehensive analytics
  const [
    transactions,
    shareOwnerships,
    totalInvestors,
    totalInvestment,
    averageInvestment
  ] = await Promise.all([
    Transaction.find({ propertyId: property._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('userId', 'username profile'),
    
    ShareOwnership.find({ propertyId: property._id })
      .populate('userId', 'username profile')
      .sort({ sharePercentage: -1 }),
    
    ShareOwnership.countDocuments({ propertyId: property._id }),
    
    ShareOwnership.aggregate([
      { $match: { propertyId: property._id } },
      { $group: { _id: null, total: { $sum: '$totalInvestment' } } }
    ]),
    
    ShareOwnership.aggregate([
      { $match: { propertyId: property._id } },
      { $group: { _id: null, average: { $avg: '$totalInvestment' } } }
    ])
  ]);

  // Calculate performance metrics
  const investmentTotal = totalInvestment[0]?.total || 0;
  const investmentAverage = averageInvestment[0]?.average || 0;
  const fundingProgress = (investmentTotal / property.price) * 100;

  res.json({
    success: true,
    data: {
      property,
      analytics: {
        totalInvestors,
        totalInvestment: investmentTotal,
        averageInvestment: investmentAverage,
        fundingProgress: Math.min(fundingProgress, 100),
        sharesSold: property.totalShares - property.availableShares,
        sharesRemaining: property.availableShares
      },
      recentTransactions: transactions,
      shareholders: shareOwnerships
    }
  });
}));

// Get property transactions
router.get('/:id/transactions', asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;

  const property = await Property.findById(req.params.id);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const transactions = await Transaction.find({ propertyId: property._id })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate('userId', 'username profile')
    .lean();

  const total = await Transaction.countDocuments({ propertyId: property._id });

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

// Get property shareholders
router.get('/:id/shareholders', asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;

  const property = await Property.findById(req.params.id);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const shareholders = await ShareOwnership.find({ propertyId: property._id })
    .sort({ sharePercentage: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate('userId', 'username profile walletAddress')
    .lean();

  const total = await ShareOwnership.countDocuments({ propertyId: property._id });

  res.json({
    success: true,
    data: {
      shareholders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// Upload property images (admin only)
router.post('/:id/images', auth, authorize('admin'), asyncHandler(async (req, res) => {
  const { images } = req.body;

  if (!images || !Array.isArray(images)) {
    throw createError.validation('Images array is required');
  }

  const property = await Property.findById(req.params.id);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  // Add new images to existing ones
  property.images = [...property.images, ...images];
  await property.save();

  res.json({
    success: true,
    message: 'Images uploaded successfully',
    data: property
  });
}));

// Remove property image (admin only)
router.delete('/:id/images/:imageIndex', auth, authorize('admin'), asyncHandler(async (req, res) => {
  const { imageIndex } = req.params;

  const property = await Property.findById(req.params.id);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  const index = parseInt(imageIndex);
  if (index < 0 || index >= property.images.length) {
    throw createError.validation('Invalid image index');
  }

  property.images.splice(index, 1);
  await property.save();

  res.json({
    success: true,
    message: 'Image removed successfully',
    data: property
  });
}));

// Search properties
router.get('/search/:query', asyncHandler(async (req, res) => {
  const { query } = req.params;
  const { page = 1, limit = 20 } = req.query;

  if (!query || query.length < 2) {
    throw createError.validation('Search query must be at least 2 characters long');
  }

  const searchFilter = {
    status: 'active',
    $or: [
      { title: { $regex: query, $options: 'i' } },
      { description: { $regex: query, $options: 'i' } },
      { 'location.city': { $regex: query, $options: 'i' } },
      { 'location.state': { $regex: query, $options: 'i' } },
      { propertyType: { $regex: query, $options: 'i' } }
    ]
  };

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const properties = await Property.find(searchFilter)
    .sort({ score: { $meta: 'textScore' }, createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate('createdBy', 'username')
    .lean();

  const total = await Property.countDocuments(searchFilter);

  res.json({
    success: true,
    data: {
      properties,
      query,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

module.exports = router;