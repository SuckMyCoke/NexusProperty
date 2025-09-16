const express = require('express');
const { Property, User, Transaction, ShareOwnership } = require('../models');
const { auth } = require('../middleware/auth');
const { tradingLimiter } = require('../middleware/rateLimiter');
const { asyncHandler, createError } = require('../middleware/errorHandler');
const web3Service = require('../services/web3Service');

const router = express.Router();

// Buy property shares
router.post('/buy', auth, tradingLimiter, asyncHandler(async (req, res) => {
  const { propertyId, shares, maxPricePerShare } = req.body;

  // Validation
  if (!propertyId || !shares || shares <= 0) {
    throw createError.validation('Property ID and valid number of shares are required');
  }

  if (!req.user.walletAddress) {
    throw createError.validation('Wallet address is required for trading. Please connect your wallet.');
  }

  // Get property
  const property = await Property.findById(propertyId);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  if (property.status !== 'active') {
    throw createError.conflict('Property is not available for investment');
  }

  // Check share availability
  if (shares > property.availableShares) {
    throw createError.conflict(`Only ${property.availableShares} shares available`);
  }

  // Calculate costs
  const pricePerShare = property.price / property.totalShares;
  const totalCost = shares * pricePerShare;
  const fees = totalCost * 0.025; // 2.5% platform fee
  const totalAmount = totalCost + fees;

  // Check max price per share if specified
  if (maxPricePerShare && pricePerShare > maxPricePerShare) {
    throw createError.conflict(`Price per share (${pricePerShare}) exceeds maximum (${maxPricePerShare})`);
  }

  // Check user's wallet balance (this would require Web3 integration)
  try {
    const balance = await web3Service.getBalance(req.user.walletAddress);
    if (balance < totalAmount) {
      throw createError.conflict('Insufficient wallet balance');
    }
  } catch (error) {
    console.error('Error checking wallet balance:', error);
    // Continue without balance check for now
  }

  // Create transaction record
  const transaction = new Transaction({
    type: 'share_purchase',
    propertyId,
    userId: req.user._id,
    fromUserId: null, // Direct purchase from property
    shares,
    pricePerShare,
    amount: totalCost,
    fees,
    totalAmount,
    status: 'pending'
  });

  await transaction.save();

  try {
    // Execute blockchain transaction
    const blockchainResult = await web3Service.purchaseShares(
      property.tokenId,
      shares,
      req.user.walletAddress,
      totalAmount
    );

    // Update transaction with blockchain data
    transaction.transactionHash = blockchainResult.transactionHash;
    transaction.blockNumber = blockchainResult.blockNumber;
    transaction.status = 'completed';
    await transaction.save();

    // Update property shares
    property.availableShares -= shares;
    await property.save();

    // Update or create share ownership
    let shareOwnership = await ShareOwnership.findOne({
      propertyId,
      userId: req.user._id
    });

    if (shareOwnership) {
      // Update existing ownership
      const totalShares = shareOwnership.shares + shares;
      const totalInvestment = shareOwnership.totalInvestment + totalCost;
      
      shareOwnership.shares = totalShares;
      shareOwnership.sharePercentage = (totalShares / property.totalShares) * 100;
      shareOwnership.totalInvestment = totalInvestment;
      shareOwnership.averagePurchasePrice = totalInvestment / totalShares;
      shareOwnership.lastPurchaseDate = Date.now();
      
      await shareOwnership.save();
    } else {
      // Create new ownership record
      shareOwnership = new ShareOwnership({
        propertyId,
        userId: req.user._id,
        shares,
        sharePercentage: (shares / property.totalShares) * 100,
        totalInvestment: totalCost,
        averagePurchasePrice: pricePerShare,
        firstPurchaseDate: Date.now(),
        lastPurchaseDate: Date.now()
      });

      await shareOwnership.save();
    }

    res.status(201).json({
      success: true,
      message: 'Shares purchased successfully',
      data: {
        transaction,
        shareOwnership,
        property: {
          id: property._id,
          title: property.title,
          availableShares: property.availableShares
        }
      }
    });

  } catch (blockchainError) {
    // Update transaction status to failed
    transaction.status = 'failed';
    transaction.errorMessage = blockchainError.message;
    await transaction.save();

    throw createError.internal(`Failed to execute blockchain transaction: ${blockchainError.message}`);
  }
}));

// Sell property shares
router.post('/sell', auth, tradingLimiter, asyncHandler(async (req, res) => {
  const { propertyId, shares, minPricePerShare } = req.body;

  // Validation
  if (!propertyId || !shares || shares <= 0) {
    throw createError.validation('Property ID and valid number of shares are required');
  }

  if (!req.user.walletAddress) {
    throw createError.validation('Wallet address is required for trading. Please connect your wallet.');
  }

  // Get property
  const property = await Property.findById(propertyId);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  // Get user's share ownership
  const shareOwnership = await ShareOwnership.findOne({
    propertyId,
    userId: req.user._id
  });

  if (!shareOwnership || shareOwnership.shares < shares) {
    throw createError.conflict('Insufficient shares to sell');
  }

  // Calculate selling price (using current market price)
  const currentPricePerShare = property.price / property.totalShares;
  const saleAmount = shares * currentPricePerShare;
  const fees = saleAmount * 0.025; // 2.5% platform fee
  const netAmount = saleAmount - fees;

  // Check minimum price per share if specified
  if (minPricePerShare && currentPricePerShare < minPricePerShare) {
    throw createError.conflict(`Current price per share (${currentPricePerShare}) is below minimum (${minPricePerShare})`);
  }

  // Create transaction record
  const transaction = new Transaction({
    type: 'share_sale',
    propertyId,
    userId: req.user._id,
    toUserId: null, // Direct sale to market
    shares,
    pricePerShare: currentPricePerShare,
    amount: saleAmount,
    fees,
    totalAmount: netAmount,
    status: 'pending'
  });

  await transaction.save();

  try {
    // Execute blockchain transaction
    const blockchainResult = await web3Service.sellShares(
      property.tokenId,
      shares,
      req.user.walletAddress,
      netAmount
    );

    // Update transaction with blockchain data
    transaction.transactionHash = blockchainResult.transactionHash;
    transaction.blockNumber = blockchainResult.blockNumber;
    transaction.status = 'completed';
    await transaction.save();

    // Update property shares
    property.availableShares += shares;
    await property.save();

    // Update share ownership
    shareOwnership.shares -= shares;
    shareOwnership.sharePercentage = (shareOwnership.shares / property.totalShares) * 100;
    
    if (shareOwnership.shares === 0) {
      // Remove ownership record if no shares left
      await ShareOwnership.findByIdAndDelete(shareOwnership._id);
      shareOwnership.shares = 0;
      shareOwnership.sharePercentage = 0;
    } else {
      await shareOwnership.save();
    }

    res.json({
      success: true,
      message: 'Shares sold successfully',
      data: {
        transaction,
        shareOwnership,
        property: {
          id: property._id,
          title: property.title,
          availableShares: property.availableShares
        }
      }
    });

  } catch (blockchainError) {
    // Update transaction status to failed
    transaction.status = 'failed';
    transaction.errorMessage = blockchainError.message;
    await transaction.save();

    throw createError.internal(`Failed to execute blockchain transaction: ${blockchainError.message}`);
  }
}));

// Transfer shares between users
router.post('/transfer', auth, tradingLimiter, asyncHandler(async (req, res) => {
  const { propertyId, shares, toAddress, pricePerShare } = req.body;

  // Validation
  if (!propertyId || !shares || shares <= 0 || !toAddress) {
    throw createError.validation('Property ID, shares, and recipient address are required');
  }

  if (!req.user.walletAddress) {
    throw createError.validation('Wallet address is required for trading. Please connect your wallet.');
  }

  if (!web3Service.isValidAddress(toAddress)) {
    throw createError.validation('Invalid recipient wallet address');
  }

  if (toAddress.toLowerCase() === req.user.walletAddress.toLowerCase()) {
    throw createError.validation('Cannot transfer shares to yourself');
  }

  // Get property
  const property = await Property.findById(propertyId);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  // Get sender's share ownership
  const senderOwnership = await ShareOwnership.findOne({
    propertyId,
    userId: req.user._id
  });

  if (!senderOwnership || senderOwnership.shares < shares) {
    throw createError.conflict('Insufficient shares to transfer');
  }

  // Get recipient user
  const recipient = await User.findOne({ 
    walletAddress: toAddress.toLowerCase() 
  });

  if (!recipient) {
    throw createError.notFound('Recipient wallet address not found in our system');
  }

  // Calculate transfer details
  const transferPrice = pricePerShare || (property.price / property.totalShares);
  const transferAmount = shares * transferPrice;
  const fees = transferAmount * 0.01; // 1% transfer fee
  const netAmount = transferAmount - fees;

  // Create transaction record
  const transaction = new Transaction({
    type: 'share_transfer',
    propertyId,
    userId: req.user._id,
    toUserId: recipient._id,
    shares,
    pricePerShare: transferPrice,
    amount: transferAmount,
    fees,
    totalAmount: netAmount,
    status: 'pending'
  });

  await transaction.save();

  try {
    // Execute blockchain transaction
    const blockchainResult = await web3Service.transferShares(
      property.tokenId,
      shares,
      req.user.walletAddress,
      toAddress,
      transferAmount
    );

    // Update transaction with blockchain data
    transaction.transactionHash = blockchainResult.transactionHash;
    transaction.blockNumber = blockchainResult.blockNumber;
    transaction.status = 'completed';
    await transaction.save();

    // Update sender's ownership
    senderOwnership.shares -= shares;
    senderOwnership.sharePercentage = (senderOwnership.shares / property.totalShares) * 100;
    
    if (senderOwnership.shares === 0) {
      await ShareOwnership.findByIdAndDelete(senderOwnership._id);
    } else {
      await senderOwnership.save();
    }

    // Update or create recipient's ownership
    let recipientOwnership = await ShareOwnership.findOne({
      propertyId,
      userId: recipient._id
    });

    if (recipientOwnership) {
      const totalShares = recipientOwnership.shares + shares;
      const totalInvestment = recipientOwnership.totalInvestment + transferAmount;
      
      recipientOwnership.shares = totalShares;
      recipientOwnership.sharePercentage = (totalShares / property.totalShares) * 100;
      recipientOwnership.totalInvestment = totalInvestment;
      recipientOwnership.averagePurchasePrice = totalInvestment / totalShares;
      recipientOwnership.lastPurchaseDate = Date.now();
      
      await recipientOwnership.save();
    } else {
      recipientOwnership = new ShareOwnership({
        propertyId,
        userId: recipient._id,
        shares,
        sharePercentage: (shares / property.totalShares) * 100,
        totalInvestment: transferAmount,
        averagePurchasePrice: transferPrice,
        firstPurchaseDate: Date.now(),
        lastPurchaseDate: Date.now()
      });

      await recipientOwnership.save();
    }

    res.json({
      success: true,
      message: 'Shares transferred successfully',
      data: {
        transaction,
        senderOwnership: senderOwnership.shares > 0 ? senderOwnership : null,
        recipientOwnership,
        property: {
          id: property._id,
          title: property.title
        }
      }
    });

  } catch (blockchainError) {
    // Update transaction status to failed
    transaction.status = 'failed';
    transaction.errorMessage = blockchainError.message;
    await transaction.save();

    throw createError.internal(`Failed to execute blockchain transaction: ${blockchainError.message}`);
  }
}));

// Get trading history for user
router.get('/history', auth, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, type, propertyId } = req.query;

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

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const transactions = await Transaction.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate('propertyId', 'title location price totalShares')
    .populate('userId', 'username profile')
    .populate('toUserId', 'username profile')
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

// Get market data for a property
router.get('/market/:propertyId', asyncHandler(async (req, res) => {
  const { propertyId } = req.params;

  const property = await Property.findById(propertyId);
  if (!property) {
    throw createError.notFound('Property not found');
  }

  // Get recent transactions for price history
  const recentTransactions = await Transaction.find({
    propertyId,
    type: { $in: ['share_purchase', 'share_sale', 'share_transfer'] },
    status: 'completed'
  })
  .sort({ createdAt: -1 })
  .limit(50)
  .select('pricePerShare amount shares createdAt type')
  .lean();

  // Calculate market metrics
  const currentPrice = property.price / property.totalShares;
  const sharesSold = property.totalShares - property.availableShares;
  const fundingProgress = (sharesSold / property.totalShares) * 100;

  // Calculate price trends
  let priceChange = 0;
  let priceChangePercent = 0;

  if (recentTransactions.length >= 2) {
    const latestPrice = recentTransactions[0].pricePerShare;
    const previousPrice = recentTransactions[recentTransactions.length - 1].pricePerShare;
    priceChange = latestPrice - previousPrice;
    priceChangePercent = (priceChange / previousPrice) * 100;
  }

  // Calculate volume (last 30 days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const volumeData = await Transaction.aggregate([
    {
      $match: {
        propertyId: property._id,
        createdAt: { $gte: thirtyDaysAgo },
        status: 'completed',
        type: { $in: ['share_purchase', 'share_sale', 'share_transfer'] }
      }
    },
    {
      $group: {
        _id: null,
        totalVolume: { $sum: '$amount' },
        totalShares: { $sum: '$shares' },
        transactionCount: { $sum: 1 }
      }
    }
  ]);

  const volume = volumeData[0] || { totalVolume: 0, totalShares: 0, transactionCount: 0 };

  res.json({
    success: true,
    data: {
      property: {
        id: property._id,
        title: property.title,
        totalShares: property.totalShares,
        availableShares: property.availableShares,
        sharesSold,
        fundingProgress
      },
      market: {
        currentPrice,
        priceChange,
        priceChangePercent,
        volume: volume.totalVolume,
        volumeShares: volume.totalShares,
        transactionCount: volume.transactionCount
      },
      recentTransactions: recentTransactions.slice(0, 10)
    }
  });
}));

// Get portfolio for user
router.get('/portfolio', auth, asyncHandler(async (req, res) => {
  const shareOwnerships = await ShareOwnership.find({ userId: req.user._id })
    .populate('propertyId', 'title location price totalShares status expectedROI')
    .lean();

  // Calculate portfolio metrics
  let totalInvestment = 0;
  let totalCurrentValue = 0;
  let totalShares = 0;

  const portfolio = shareOwnerships.map(ownership => {
    const property = ownership.propertyId;
    const currentPricePerShare = property.price / property.totalShares;
    const currentValue = ownership.shares * currentPricePerShare;
    const gain = currentValue - ownership.totalInvestment;
    const gainPercent = (gain / ownership.totalInvestment) * 100;

    totalInvestment += ownership.totalInvestment;
    totalCurrentValue += currentValue;
    totalShares += ownership.shares;

    return {
      ...ownership,
      currentPricePerShare,
      currentValue,
      gain,
      gainPercent
    };
  });

  const totalGain = totalCurrentValue - totalInvestment;
  const totalGainPercent = totalInvestment > 0 ? (totalGain / totalInvestment) * 100 : 0;

  res.json({
    success: true,
    data: {
      portfolio,
      summary: {
        totalInvestment,
        totalCurrentValue,
        totalGain,
        totalGainPercent,
        totalShares,
        propertyCount: portfolio.length
      }
    }
  });
}));

// Cancel pending transaction
router.put('/cancel/:transactionId', auth, asyncHandler(async (req, res) => {
  const transaction = await Transaction.findById(req.params.transactionId);

  if (!transaction) {
    throw createError.notFound('Transaction not found');
  }

  if (transaction.userId.toString() !== req.user._id.toString()) {
    throw createError.forbidden('Not authorized to cancel this transaction');
  }

  if (transaction.status !== 'pending') {
    throw createError.conflict('Can only cancel pending transactions');
  }

  transaction.status = 'cancelled';
  transaction.cancelledAt = Date.now();
  await transaction.save();

  res.json({
    success: true,
    message: 'Transaction cancelled successfully',
    data: transaction
  });
}));

module.exports = router;