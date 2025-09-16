const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  // Transaction basic information
  transactionHash: {
    type: String,
    required: true,
    unique: true,
    match: [/^0x[a-fA-F0-9]{64}$/, 'Please enter a valid transaction hash']
  },
  blockNumber: {
    type: Number,
    required: true,
    min: 0
  },
  blockHash: {
    type: String,
    required: true,
    match: [/^0x[a-fA-F0-9]{64}$/, 'Please enter a valid block hash']
  },
  transactionIndex: {
    type: Number,
    required: true,
    min: 0
  },
  
  // Transaction type and status
  type: {
    type: String,
    required: true,
    enum: [
      'property_listing',
      'share_purchase',
      'share_sale',
      'dividend_distribution',
      'dividend_claim',
      'transfer',
      'approval'
    ]
  },
  status: {
    type: String,
    required: true,
    enum: ['pending', 'confirmed', 'failed', 'reverted'],
    default: 'pending'
  },
  
  // Parties involved
  from: {
    type: String,
    required: true,
    lowercase: true,
    match: [/^0x[a-fA-F0-9]{40}$/, 'Please enter a valid Ethereum address']
  },
  to: {
    type: String,
    required: true,
    lowercase: true,
    match: [/^0x[a-fA-F0-9]{40}$/, 'Please enter a valid Ethereum address']
  },
  
  // User references
  fromUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  toUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  // Property and contract information
  property: {
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property'
    },
    tokenId: Number,
    contractAddress: {
      type: String,
      lowercase: true,
      match: [/^0x[a-fA-F0-9]{40}$/, 'Please enter a valid Ethereum address']
    }
  },
  
  // Transaction financial details
  financials: {
    amount: {
      type: String, // Store as string to handle large numbers and prevent precision loss
      required: true
    },
    amountInWei: {
      type: String,
      required: true
    },
    shares: {
      type: Number,
      min: 0
    },
    pricePerShare: {
      type: String
    },
    platformFee: {
      type: String,
      default: '0'
    },
    gasUsed: {
      type: Number,
      min: 0
    },
    gasPrice: {
      type: String
    },
    gasFee: {
      type: String
    }
  },
  
  // Network information
  network: {
    chainId: {
      type: Number,
      required: true
    },
    networkName: {
      type: String,
      required: true
    }
  },
  
  // Transaction metadata
  metadata: {
    description: String,
    notes: String,
    eventLogs: [{
      address: String,
      topics: [String],
      data: String,
      event: String,
      args: mongoose.Schema.Types.Mixed
    }],
    receiptStatus: Boolean,
    confirmations: {
      type: Number,
      default: 0
    },
    timestamp: {
      type: Date,
      required: true
    }
  },
  
  // Error handling
  error: {
    message: String,
    code: String,
    reason: String,
    recoverable: {
      type: Boolean,
      default: false
    }
  },
  
  // Admin and audit fields
  admin: {
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reviewedAt: Date,
    notes: String,
    flagged: {
      type: Boolean,
      default: false
    },
    flagReason: String
  },
  
  // Tracking fields
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  confirmedAt: Date,
  
  // Additional tracking
  retryCount: {
    type: Number,
    default: 0
  },
  lastRetryAt: Date
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
// `transactionHash` already has a unique index via the schema field definition.
// Avoid duplicating it here to prevent Mongoose duplicate index warnings.
transactionSchema.index({ from: 1, to: 1 });
transactionSchema.index({ type: 1, status: 1 });
transactionSchema.index({ 'property.propertyId': 1 });
transactionSchema.index({ 'property.tokenId': 1 });
transactionSchema.index({ fromUser: 1 });
transactionSchema.index({ toUser: 1 });
transactionSchema.index({ blockNumber: 1 });
transactionSchema.index({ 'metadata.timestamp': -1 });
transactionSchema.index({ status: 1, type: 1 });

// Compound indexes
transactionSchema.index({ 
  'property.propertyId': 1, 
  type: 1, 
  'metadata.timestamp': -1 
});

transactionSchema.index({ 
  fromUser: 1, 
  type: 1, 
  'metadata.timestamp': -1 
});

// Virtual for amount in ETH
transactionSchema.virtual('amountInEth').get(function() {
  if (!this.financials.amountInWei) return '0';
  // Convert wei to ETH (divide by 10^18)
  const wei = BigInt(this.financials.amountInWei);
  const eth = wei / BigInt('1000000000000000000');
  const remainder = wei % BigInt('1000000000000000000');
  return `${eth}.${remainder.toString().padStart(18, '0').substring(0, 4)}`;
});

// Virtual for gas fee in ETH
transactionSchema.virtual('gasFeeInEth').get(function() {
  if (!this.financials.gasFee) return '0';
  const wei = BigInt(this.financials.gasFee);
  const eth = wei / BigInt('1000000000000000000');
  const remainder = wei % BigInt('1000000000000000000');
  return `${eth}.${remainder.toString().padStart(18, '0').substring(0, 4)}`;
});

// Virtual for transaction age
transactionSchema.virtual('age').get(function() {
  if (!this.metadata.timestamp) return null;
  const now = new Date();
  const diffMs = now - this.metadata.timestamp;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  
  if (diffDays > 0) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  if (diffHours > 0) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  if (diffMins > 0) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
  return 'Just now';
});

// Virtual for success status
transactionSchema.virtual('isSuccessful').get(function() {
  return this.status === 'confirmed' && this.metadata.receiptStatus === true;
});

// Pre-save middleware to update timestamps
transactionSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  
  // Set confirmedAt when status changes to confirmed
  if (this.isModified('status') && this.status === 'confirmed' && !this.confirmedAt) {
    this.confirmedAt = Date.now();
  }
  
  next();
});

// Instance method to mark as confirmed
transactionSchema.methods.markConfirmed = function(receiptStatus = true) {
  this.status = 'confirmed';
  this.metadata.receiptStatus = receiptStatus;
  this.confirmedAt = Date.now();
  return this.save();
};

// Instance method to mark as failed
transactionSchema.methods.markFailed = function(errorMessage, errorCode = null) {
  this.status = 'failed';
  this.error = {
    message: errorMessage,
    code: errorCode,
    reason: errorMessage
  };
  return this.save();
};

// Instance method to increment retry count
transactionSchema.methods.incrementRetry = function() {
  this.retryCount += 1;
  this.lastRetryAt = Date.now();
  return this.save();
};

// Instance method to add event log
transactionSchema.methods.addEventLog = function(eventLog) {
  if (!this.metadata.eventLogs) {
    this.metadata.eventLogs = [];
  }
  this.metadata.eventLogs.push(eventLog);
  return this.save();
};

// Static method to find transactions by user
transactionSchema.statics.findByUser = function(userId, type = null) {
  const query = {
    $or: [
      { fromUser: userId },
      { toUser: userId }
    ]
  };
  
  if (type) {
    query.type = type;
  }
  
  return this.find(query).sort({ 'metadata.timestamp': -1 });
};

// Static method to find transactions by property
transactionSchema.statics.findByProperty = function(propertyId, type = null) {
  const query = { 'property.propertyId': propertyId };
  
  if (type) {
    query.type = type;
  }
  
  return this.find(query).sort({ 'metadata.timestamp': -1 });
};

// Static method to find pending transactions
transactionSchema.statics.findPending = function() {
  return this.find({ status: 'pending' }).sort({ createdAt: 1 });
};

// Static method to find failed transactions that can be retried
transactionSchema.statics.findRetryable = function() {
  return this.find({
    status: 'failed',
    'error.recoverable': true,
    retryCount: { $lt: 3 }
  }).sort({ lastRetryAt: 1 });
};

// Static method to get transaction statistics
transactionSchema.statics.getStats = function(startDate = null, endDate = null) {
  const matchStage = {};
  
  if (startDate || endDate) {
    matchStage['metadata.timestamp'] = {};
    if (startDate) matchStage['metadata.timestamp'].$gte = startDate;
    if (endDate) matchStage['metadata.timestamp'].$lte = endDate;
  }
  
  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: {
          type: '$type',
          status: '$status'
        },
        count: { $sum: 1 },
        totalAmount: { $sum: { $toDouble: '$financials.amount' } },
        avgGasFee: { $avg: { $toDouble: '$financials.gasFee' } }
      }
    },
    {
      $group: {
        _id: '$_id.type',
        statuses: {
          $push: {
            status: '$_id.status',
            count: '$count',
            totalAmount: '$totalAmount',
            avgGasFee: '$avgGasFee'
          }
        },
        totalCount: { $sum: '$count' },
        totalAmount: { $sum: '$totalAmount' }
      }
    }
  ]);
};

module.exports = mongoose.model('Transaction', transactionSchema);