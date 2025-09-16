const mongoose = require('mongoose');

const shareOwnershipSchema = new mongoose.Schema({
  // Basic ownership information
  owner: {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    walletAddress: {
      type: String,
      required: true,
      lowercase: true,
      match: [/^0x[a-fA-F0-9]{40}$/, 'Please enter a valid Ethereum address']
    }
  },
  
  // Property reference
  property: {
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      required: true
    },
    tokenId: {
      type: Number,
      required: true
    },
    contractAddress: {
      type: String,
      required: true,
      lowercase: true,
      match: [/^0x[a-fA-F0-9]{40}$/, 'Please enter a valid Ethereum address']
    }
  },
  
  // Ownership details
  shares: {
    current: {
      type: Number,
      required: true,
      min: 0
    },
    total: {
      type: Number,
      required: true,
      min: 1
    },
    percentage: {
      type: Number,
      required: true,
      min: 0,
      max: 100
    }
  },
  
  // Financial tracking
  investment: {
    totalInvested: {
      type: Number,
      required: true,
      min: 0
    },
    avgPurchasePrice: {
      type: Number,
      required: true,
      min: 0
    },
    currentValue: {
      type: Number,
      min: 0
    },
    realizedGains: {
      type: Number,
      default: 0
    },
    unrealizedGains: {
      type: Number,
      default: 0
    }
  },
  
  // Dividend tracking
  dividends: {
    totalEarned: {
      type: Number,
      default: 0,
      min: 0
    },
    totalClaimed: {
      type: Number,
      default: 0,
      min: 0
    },
    unclaimed: {
      type: Number,
      default: 0,
      min: 0
    },
    lastClaimedAt: Date,
    payments: [{
      amount: {
        type: Number,
        required: true,
        min: 0
      },
      transactionHash: {
        type: String,
        match: [/^0x[a-fA-F0-9]{64}$/, 'Please enter a valid transaction hash']
      },
      paidAt: {
        type: Date,
        default: Date.now
      },
      status: {
        type: String,
        enum: ['pending', 'confirmed', 'failed'],
        default: 'pending'
      }
    }]
  },
  
  // Transaction history for this ownership
  transactions: [{
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction'
    },
    type: {
      type: String,
      enum: ['purchase', 'sale', 'dividend', 'transfer'],
      required: true
    },
    shares: {
      type: Number,
      required: true
    },
    amount: {
      type: Number,
      required: true
    },
    pricePerShare: {
      type: Number,
      required: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    transactionHash: {
      type: String,
      match: [/^0x[a-fA-F0-9]{64}$/, 'Please enter a valid transaction hash']
    }
  }],
  
  // Ownership status
  status: {
    type: String,
    enum: ['active', 'inactive', 'locked', 'transferred'],
    default: 'active'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  
  // Important dates
  firstPurchaseDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  lastTransactionDate: {
    type: Date,
    default: Date.now
  },
  
  // Performance metrics
  performance: {
    holdingPeriod: {
      type: Number, // in days
      default: 0
    },
    totalReturn: {
      type: Number,
      default: 0
    },
    annualizedReturn: {
      type: Number,
      default: 0
    },
    dividendYield: {
      type: Number,
      default: 0
    }
  },
  
  // Metadata
  metadata: {
    acquisitionMethod: {
      type: String,
      enum: ['direct_purchase', 'transfer', 'inheritance', 'airdrop'],
      default: 'direct_purchase'
    },
    tags: [String],
    notes: String
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Unique compound index to prevent duplicate ownership records
shareOwnershipSchema.index({ 
  'owner.userId': 1, 
  'property.propertyId': 1 
}, { unique: true });

// Other indexes for better query performance
shareOwnershipSchema.index({ 'owner.userId': 1, status: 1 });
shareOwnershipSchema.index({ 'property.propertyId': 1, status: 1 });
shareOwnershipSchema.index({ 'owner.walletAddress': 1 });
shareOwnershipSchema.index({ 'property.tokenId': 1 });
shareOwnershipSchema.index({ 'shares.percentage': -1 });
shareOwnershipSchema.index({ 'investment.totalInvested': -1 });
shareOwnershipSchema.index({ firstPurchaseDate: -1 });

// Virtual for current ownership value
shareOwnershipSchema.virtual('currentOwnershipValue').get(function() {
  return this.shares.current * (this.investment.currentValue || this.investment.avgPurchasePrice);
});

// Virtual for total return percentage
shareOwnershipSchema.virtual('totalReturnPercentage').get(function() {
  if (this.investment.totalInvested === 0) return 0;
  const currentValue = this.currentOwnershipValue;
  const totalReturn = (currentValue + this.dividends.totalClaimed - this.investment.totalInvested);
  return Math.round((totalReturn / this.investment.totalInvested) * 10000) / 100; // Percentage with 2 decimal places
});

// Virtual for holding period in days
shareOwnershipSchema.virtual('holdingPeriodDays').get(function() {
  const now = new Date();
  const diffTime = Math.abs(now - this.firstPurchaseDate);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Virtual for annualized return
shareOwnershipSchema.virtual('annualizedReturnPercentage').get(function() {
  const holdingDays = this.holdingPeriodDays;
  if (holdingDays === 0) return 0;
  
  const totalReturnPercent = this.totalReturnPercentage;
  const yearsHeld = holdingDays / 365.25;
  
  if (yearsHeld === 0) return 0;
  return Math.round(((Math.pow(1 + totalReturnPercent / 100, 1 / yearsHeld) - 1) * 100) * 100) / 100;
});

// Pre-save middleware to calculate performance metrics
shareOwnershipSchema.pre('save', function(next) {
  // Update percentage
  if (this.shares.total > 0) {
    this.shares.percentage = Math.round((this.shares.current / this.shares.total) * 10000) / 100;
  }
  
  // Update holding period
  this.performance.holdingPeriod = this.holdingPeriodDays;
  
  // Update total return
  this.performance.totalReturn = this.totalReturnPercentage;
  
  // Update annualized return
  this.performance.annualizedReturn = this.annualizedReturnPercentage;
  
  // Update dividend yield
  if (this.investment.totalInvested > 0) {
    this.performance.dividendYield = Math.round((this.dividends.totalClaimed / this.investment.totalInvested) * 10000) / 100;
  }
  
  // Update unrealized gains
  this.investment.unrealizedGains = this.currentOwnershipValue - this.investment.totalInvested + this.investment.realizedGains;
  
  // Update unclaimed dividends
  this.dividends.unclaimed = this.dividends.totalEarned - this.dividends.totalClaimed;
  
  this.updatedAt = Date.now();
  next();
});

// Instance method to add shares
shareOwnershipSchema.methods.addShares = function(shares, pricePerShare, transactionHash) {
  const investment = shares * pricePerShare;
  
  // Update shares
  this.shares.current += shares;
  
  // Update investment tracking
  const newTotalInvested = this.investment.totalInvested + investment;
  this.investment.avgPurchasePrice = newTotalInvested / this.shares.current;
  this.investment.totalInvested = newTotalInvested;
  
  // Add transaction record
  this.transactions.push({
    type: 'purchase',
    shares: shares,
    amount: investment,
    pricePerShare: pricePerShare,
    transactionHash: transactionHash
  });
  
  this.lastTransactionDate = Date.now();
  
  return this.save();
};

// Instance method to remove shares
shareOwnershipSchema.methods.removeShares = function(shares, pricePerShare, transactionHash) {
  if (this.shares.current < shares) {
    throw new Error('Insufficient shares to remove');
  }
  
  const saleAmount = shares * pricePerShare;
  const costBasis = shares * this.investment.avgPurchasePrice;
  
  // Calculate realized gains/losses
  const realizedGain = saleAmount - costBasis;
  this.investment.realizedGains += realizedGain;
  
  // Update shares
  this.shares.current -= shares;
  
  // Update total invested (reduce by cost basis, not sale amount)
  this.investment.totalInvested -= costBasis;
  
  // Add transaction record
  this.transactions.push({
    type: 'sale',
    shares: shares,
    amount: saleAmount,
    pricePerShare: pricePerShare,
    transactionHash: transactionHash
  });
  
  this.lastTransactionDate = Date.now();
  
  // If no shares left, mark as inactive
  if (this.shares.current === 0) {
    this.status = 'inactive';
    this.isActive = false;
  }
  
  return this.save();
};

// Instance method to add dividend payment
shareOwnershipSchema.methods.addDividendPayment = function(amount, transactionHash = null) {
  this.dividends.totalEarned += amount;
  
  this.dividends.payments.push({
    amount: amount,
    transactionHash: transactionHash,
    status: 'confirmed'
  });
  
  return this.save();
};

// Instance method to claim dividends
shareOwnershipSchema.methods.claimDividends = function(amount, transactionHash) {
  if (this.dividends.unclaimed < amount) {
    throw new Error('Insufficient unclaimed dividends');
  }
  
  this.dividends.totalClaimed += amount;
  this.dividends.lastClaimedAt = Date.now();
  
  // Update the most recent unclaimed payment
  const unclaimedPayments = this.dividends.payments.filter(p => p.status === 'pending');
  if (unclaimedPayments.length > 0) {
    unclaimedPayments[0].status = 'confirmed';
    unclaimedPayments[0].transactionHash = transactionHash;
  }
  
  // Add transaction record
  this.transactions.push({
    type: 'dividend',
    shares: 0,
    amount: amount,
    pricePerShare: 0,
    transactionHash: transactionHash
  });
  
  return this.save();
};

// Instance method to update current share value
shareOwnershipSchema.methods.updateCurrentValue = function(newPricePerShare) {
  this.investment.currentValue = newPricePerShare;
  return this.save();
};

// Static method to find ownership by user
shareOwnershipSchema.statics.findByUser = function(userId, status = 'active') {
  const query = { 'owner.userId': userId };
  if (status) query.status = status;
  return this.find(query).populate('property.propertyId');
};

// Static method to find ownership by property
shareOwnershipSchema.statics.findByProperty = function(propertyId, status = 'active') {
  const query = { 'property.propertyId': propertyId };
  if (status) query.status = status;
  return this.find(query).populate('owner.userId');
};

// Static method to find top shareholders for a property
shareOwnershipSchema.statics.findTopShareholders = function(propertyId, limit = 10) {
  return this.find({ 
    'property.propertyId': propertyId,
    status: 'active'
  })
  .sort({ 'shares.percentage': -1 })
  .limit(limit)
  .populate('owner.userId', 'username email profile.firstName profile.lastName');
};

// Static method to get portfolio summary for user
shareOwnershipSchema.statics.getPortfolioSummary = function(userId) {
  return this.aggregate([
    { $match: { 'owner.userId': mongoose.Types.ObjectId(userId), status: 'active' } },
    {
      $group: {
        _id: null,
        totalProperties: { $sum: 1 },
        totalShares: { $sum: '$shares.current' },
        totalInvested: { $sum: '$investment.totalInvested' },
        totalCurrentValue: { $sum: '$currentOwnershipValue' },
        totalDividendsEarned: { $sum: '$dividends.totalEarned' },
        totalDividendsClaimed: { $sum: '$dividends.totalClaimed' },
        totalUnclaimedDividends: { $sum: '$dividends.unclaimed' },
        avgReturn: { $avg: '$performance.totalReturn' }
      }
    }
  ]);
};

module.exports = mongoose.model('ShareOwnership', shareOwnershipSchema);