const mongoose = require('mongoose');

const propertySchema = new mongoose.Schema({
  // Basic property information
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  description: {
    type: String,
    required: true,
    maxlength: 2000
  },
  
  // Location details
  location: {
    address: {
      type: String,
      required: true,
      maxlength: 200
    },
    city: {
      type: String,
      required: true,
      maxlength: 50
    },
    state: {
      type: String,
      required: true,
      maxlength: 50
    },
    zipCode: {
      type: String,
      required: true,
      maxlength: 20
    },
    country: {
      type: String,
      required: true,
      maxlength: 50
    },
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  },
  
  // Property specifications
  specifications: {
    propertyType: {
      type: String,
      required: true,
      enum: ['residential', 'commercial', 'industrial', 'land', 'mixed_use']
    },
    subType: {
      type: String,
      enum: [
        // Residential subtypes
        'single_family', 'townhouse', 'condo', 'apartment', 'villa', 'duplex',
        // Commercial subtypes
        'office', 'retail', 'warehouse', 'hotel', 'restaurant',
        // Industrial subtypes
        'manufacturing', 'distribution', 'flex_space',
        // Land subtypes
        'residential_land', 'commercial_land', 'agricultural_land'
      ]
    },
    bedrooms: {
      type: Number,
      min: 0
    },
    bathrooms: {
      type: Number,
      min: 0
    },
    squareFootage: {
      type: Number,
      required: true,
      min: 1
    },
    lotSize: {
      type: Number,
      min: 0
    },
    yearBuilt: {
      type: Number,
      min: 1800,
      max: new Date().getFullYear() + 1
    },
    parkingSpaces: {
      type: Number,
      min: 0,
      default: 0
    }
  },
  
  // Financial information
  financials: {
    totalValue: {
      type: Number,
      required: true,
      min: 1
    },
    purchasePrice: {
      type: Number,
      required: true,
      min: 1
    },
    totalShares: {
      type: Number,
      required: true,
      min: 1
    },
    sharePrice: {
      type: Number,
      required: true,
      min: 0.01
    },
    sharesIssued: {
      type: Number,
      default: 0,
      min: 0
    },
    sharesAvailable: {
      type: Number,
      default: function() {
        return this.financials.totalShares;
      }
    },
    expectedAnnualReturn: {
      type: Number,
      min: 0,
      max: 100 // Percentage
    },
    monthlyRent: {
      type: Number,
      min: 0
    },
    monthlyExpenses: {
      type: Number,
      min: 0
    }
  },
  
  // Blockchain information
  blockchain: {
    tokenId: {
      type: Number,
      unique: true,
      sparse: true
    },
    propertyTokenAddress: {
      type: String,
      match: [/^0x[a-fA-F0-9]{40}$/, 'Please enter a valid Ethereum address']
    },
    fractionalTokenAddress: {
      type: String,
      match: [/^0x[a-fA-F0-9]{40}$/, 'Please enter a valid Ethereum address']
    },
    transactionHash: {
      type: String,
      match: [/^0x[a-fA-F0-9]{64}$/, 'Please enter a valid transaction hash']
    },
    blockNumber: {
      type: Number,
      min: 0
    },
    networkId: {
      type: Number,
      default: 5777 // Ganache default
    }
  },
  
  // Media and documentation
  media: {
    images: [{
      url: {
        type: String,
        required: true
      },
      caption: String,
      isPrimary: {
        type: Boolean,
        default: false
      },
      order: {
        type: Number,
        default: 0
      }
    }],
    virtualTourUrl: String,
    videos: [{
      url: String,
      caption: String
    }],
    documents: [{
      name: String,
      url: String,
      type: {
        type: String,
        enum: ['deed', 'inspection', 'appraisal', 'insurance', 'tax_record', 'other']
      },
      uploadedAt: {
        type: Date,
        default: Date.now
      }
    }]
  },
  
  // IPFS metadata
  ipfs: {
    metadataHash: String,
    imagesHash: String,
    documentsHash: String
  },
  
  // Property management
  management: {
    propertyManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    managementCompany: {
      name: String,
      contactEmail: String,
      contactPhone: String
    },
    maintenanceContacts: [{
      name: String,
      service: String,
      phone: String,
      email: String
    }]
  },
  
  // Investment tracking
  investment: {
    investors: [{
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      walletAddress: String,
      shares: {
        type: Number,
        min: 0
      },
      investmentAmount: {
        type: Number,
        min: 0
      },
      purchaseDate: {
        type: Date,
        default: Date.now
      },
      dividendsEarned: {
        type: Number,
        default: 0,
        min: 0
      }
    }],
    totalInvestmentReceived: {
      type: Number,
      default: 0,
      min: 0
    },
    totalDividendsPaid: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  
  // Property owner information
  owner: {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    walletAddress: {
      type: String,
      required: true,
      match: [/^0x[a-fA-F0-9]{40}$/, 'Please enter a valid Ethereum address']
    },
    ownershipPercentage: {
      type: Number,
      default: 100,
      min: 0,
      max: 100
    }
  },
  
  // Property status and visibility
  status: {
    type: String,
    enum: ['draft', 'pending_approval', 'active', 'fully_funded', 'inactive', 'sold'],
    default: 'draft'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isFeatured: {
    type: Boolean,
    default: false
  },
  isFullyFunded: {
    type: Boolean,
    default: false
  },
  
  // Approval workflow
  approval: {
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    approvedAt: Date,
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    rejectedAt: Date,
    rejectionReason: String,
    notes: String
  },
  
  // Analytics and metrics
  analytics: {
    views: {
      type: Number,
      default: 0
    },
    favorites: {
      type: Number,
      default: 0
    },
    inquiries: {
      type: Number,
      default: 0
    },
    conversionRate: {
      type: Number,
      default: 0
    }
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  
  // Investment timeline
  investmentDeadline: Date,
  listingStartDate: {
    type: Date,
    default: Date.now
  },
  listingEndDate: Date
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
propertySchema.index({ status: 1, isActive: 1 });
propertySchema.index({ 'location.city': 1, 'location.state': 1 });
propertySchema.index({ 'specifications.propertyType': 1 });
propertySchema.index({ 'financials.sharePrice': 1 });
propertySchema.index({ 'blockchain.tokenId': 1 });
propertySchema.index({ isFeatured: 1, status: 1 });
propertySchema.index({ createdAt: -1 });
propertySchema.index({ 'owner.userId': 1 });

// Compound indexes
propertySchema.index({ 
  'financials.totalValue': 1, 
  'specifications.propertyType': 1, 
  'location.city': 1 
});

// Virtual for funding percentage
propertySchema.virtual('fundingPercentage').get(function() {
  if (!this.financials.totalShares) return 0;
  return Math.round((this.financials.sharesIssued / this.financials.totalShares) * 100);
});

// Virtual for remaining shares
propertySchema.virtual('sharesRemaining').get(function() {
  return this.financials.totalShares - this.financials.sharesIssued;
});

// Virtual for primary image
propertySchema.virtual('primaryImage').get(function() {
  if (!this.media.images || this.media.images.length === 0) return null;
  const primary = this.media.images.find(img => img.isPrimary);
  return primary || this.media.images[0];
});

// Virtual for full address
propertySchema.virtual('fullAddress').get(function() {
  const loc = this.location;
  return `${loc.address}, ${loc.city}, ${loc.state} ${loc.zipCode}, ${loc.country}`;
});

// Virtual for annual ROI
propertySchema.virtual('annualROI').get(function() {
  if (!this.financials.monthlyRent || !this.financials.sharePrice) return 0;
  const annualRent = this.financials.monthlyRent * 12;
  const annualExpenses = (this.financials.monthlyExpenses || 0) * 12;
  const netAnnualIncome = annualRent - annualExpenses;
  const totalValue = this.financials.totalValue;
  return totalValue > 0 ? Math.round((netAnnualIncome / totalValue) * 100 * 100) / 100 : 0;
});

// Pre-save middleware to update shares available
propertySchema.pre('save', function(next) {
  this.financials.sharesAvailable = this.financials.totalShares - this.financials.sharesIssued;
  this.isFullyFunded = this.financials.sharesIssued >= this.financials.totalShares;
  this.updatedAt = Date.now();
  next();
});

// Instance method to add investor
propertySchema.methods.addInvestor = function(userId, walletAddress, shares, investmentAmount) {
  const existingInvestor = this.investment.investors.find(
    inv => inv.userId.toString() === userId.toString()
  );
  
  if (existingInvestor) {
    existingInvestor.shares += shares;
    existingInvestor.investmentAmount += investmentAmount;
  } else {
    this.investment.investors.push({
      userId,
      walletAddress,
      shares,
      investmentAmount
    });
  }
  
  this.financials.sharesIssued += shares;
  this.investment.totalInvestmentReceived += investmentAmount;
  
  return this.save();
};

// Instance method to remove investor shares
propertySchema.methods.removeInvestorShares = function(userId, shares, investmentAmount) {
  const investorIndex = this.investment.investors.findIndex(
    inv => inv.userId.toString() === userId.toString()
  );
  
  if (investorIndex !== -1) {
    const investor = this.investment.investors[investorIndex];
    investor.shares -= shares;
    investor.investmentAmount -= investmentAmount;
    
    if (investor.shares <= 0) {
      this.investment.investors.splice(investorIndex, 1);
    }
  }
  
  this.financials.sharesIssued -= shares;
  this.investment.totalInvestmentReceived -= investmentAmount;
  
  return this.save();
};

// Instance method to record dividend payment
propertySchema.methods.recordDividendPayment = function(totalAmount) {
  this.investment.totalDividendsPaid += totalAmount;
  return this.save();
};

// Static method to find active properties
propertySchema.statics.findActive = function() {
  return this.find({ status: 'active', isActive: true });
};

// Static method to find featured properties
propertySchema.statics.findFeatured = function() {
  return this.find({ isFeatured: true, status: 'active', isActive: true });
};

// Static method to find properties by type
propertySchema.statics.findByType = function(propertyType) {
  return this.find({ 
    'specifications.propertyType': propertyType,
    status: 'active',
    isActive: true 
  });
};

// Static method to find properties by location
propertySchema.statics.findByLocation = function(city, state) {
  const query = { status: 'active', isActive: true };
  if (city) query['location.city'] = new RegExp(city, 'i');
  if (state) query['location.state'] = new RegExp(state, 'i');
  return this.find(query);
};

// Static method to find properties by price range
propertySchema.statics.findByPriceRange = function(minPrice, maxPrice) {
  const query = { status: 'active', isActive: true };
  if (minPrice) query['financials.sharePrice'] = { $gte: minPrice };
  if (maxPrice) {
    if (query['financials.sharePrice']) {
      query['financials.sharePrice'].$lte = maxPrice;
    } else {
      query['financials.sharePrice'] = { $lte: maxPrice };
    }
  }
  return this.find(query);
};

module.exports = mongoose.model('Property', propertySchema);