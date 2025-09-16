const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  // Basic user information
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 30
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  
  // User role
  role: {
    type: String,
    enum: ['customer', 'admin', 'property_owner'],
    default: 'customer'
  },
  
  // Blockchain-related fields
  walletAddress: {
    type: String,
    sparse: true, // Allows multiple null values but unique non-null values
    lowercase: true,
    match: [/^0x[a-fA-F0-9]{40}$/, 'Please enter a valid Ethereum address']
  },
  
  // Profile information
  profile: {
    firstName: {
      type: String,
      trim: true,
      maxlength: 50
    },
    lastName: {
      type: String,
      trim: true,
      maxlength: 50
    },
    phoneNumber: {
      type: String,
      trim: true,
      match: [/^\+?[\d\s-()]+$/, 'Please enter a valid phone number']
    },
    dateOfBirth: {
      type: Date
    },
    avatar: {
      type: String, // URL to profile image
      default: null
    },
    bio: {
      type: String,
      maxlength: 500
    }
  },
  
  // Address information
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String
  },
  
  // Investment preferences
  investmentProfile: {
    riskTolerance: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium'
    },
    investmentGoals: [{
      type: String,
      enum: ['capital_appreciation', 'passive_income', 'diversification', 'long_term_wealth']
    }],
    maxInvestmentAmount: {
      type: Number,
      min: 0
    }
  },
  
  // Portfolio summary
  portfolio: {
    totalInvestment: {
      type: Number,
      default: 0,
      min: 0
    },
    totalShares: {
      type: Number,
      default: 0,
      min: 0
    },
    totalDividendsEarned: {
      type: Number,
      default: 0,
      min: 0
    },
    propertiesOwned: [{
      propertyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Property'
      },
      tokenId: Number,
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
      }
    }]
  },
  
  // Account status and security
  isActive: {
    type: Boolean,
    default: true
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  isWalletConnected: {
    type: Boolean,
    default: false
  },
  
  // Security fields
  lastLogin: {
    type: Date
  },
  loginAttempts: {
    type: Number,
    default: 0
  },
  lockUntil: Date,
  
  // Email verification
  emailVerificationToken: String,
  emailVerificationExpires: Date,
  
  // Password reset
  passwordResetToken: String,
  passwordResetExpires: Date,
  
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

// Indexes for better query performance
userSchema.index({ email: 1 });
userSchema.index({ walletAddress: 1 });
userSchema.index({ username: 1 });
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  if (this.profile.firstName && this.profile.lastName) {
    return `${this.profile.firstName} ${this.profile.lastName}`;
  }
  return this.username;
});

// Virtual for account lock status
userSchema.virtual('isLocked').get(function() {
  return !!(this.lockUntil && this.lockUntil > Date.now());
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('password')) return next();
  
  try {
    // Hash password with cost of 12
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Pre-save middleware to update timestamps
userSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Instance method to check password
userSchema.methods.comparePassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw error;
  }
};

// Instance method to increment login attempts
userSchema.methods.incLoginAttempts = function() {
  // If we have a previous lock that has expired, restart at 1
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $unset: {
        lockUntil: 1
      },
      $set: {
        loginAttempts: 1
      }
    });
  }
  
  const updates = { $inc: { loginAttempts: 1 } };
  
  // If we hit max attempts and it's not locked already, lock the account
  if (this.loginAttempts + 1 >= 5 && !this.isLocked) {
    updates.$set = {
      lockUntil: Date.now() + 2 * 60 * 60 * 1000 // Lock for 2 hours
    };
  }
  
  return this.updateOne(updates);
};

// Instance method to reset login attempts
userSchema.methods.resetLoginAttempts = function() {
  return this.updateOne({
    $unset: {
      loginAttempts: 1,
      lockUntil: 1
    }
  });
};

// Instance method to add property to portfolio
userSchema.methods.addToPortfolio = function(propertyId, tokenId, shares, investmentAmount) {
  const existingProperty = this.portfolio.propertiesOwned.find(
    p => p.propertyId.toString() === propertyId.toString()
  );
  
  if (existingProperty) {
    // Update existing investment
    existingProperty.shares += shares;
    existingProperty.investmentAmount += investmentAmount;
  } else {
    // Add new property investment
    this.portfolio.propertiesOwned.push({
      propertyId,
      tokenId,
      shares,
      investmentAmount
    });
  }
  
  // Update totals
  this.portfolio.totalInvestment += investmentAmount;
  this.portfolio.totalShares += shares;
  
  return this.save();
};

// Instance method to remove property from portfolio
userSchema.methods.removeFromPortfolio = function(propertyId, shares, investmentAmount) {
  const propertyIndex = this.portfolio.propertiesOwned.findIndex(
    p => p.propertyId.toString() === propertyId.toString()
  );
  
  if (propertyIndex !== -1) {
    const property = this.portfolio.propertiesOwned[propertyIndex];
    property.shares -= shares;
    property.investmentAmount -= investmentAmount;
    
    // Remove property if no shares left
    if (property.shares <= 0) {
      this.portfolio.propertiesOwned.splice(propertyIndex, 1);
    }
  }
  
  // Update totals
  this.portfolio.totalInvestment -= investmentAmount;
  this.portfolio.totalShares -= shares;
  
  return this.save();
};

// Static method to find by email or username
userSchema.statics.findByLogin = function(login) {
  return this.findOne({
    $or: [
      { email: login.toLowerCase() },
      { username: login }
    ]
  });
};

// Static method to find active users
userSchema.statics.findActive = function() {
  return this.find({ isActive: true });
};

module.exports = mongoose.model('User', userSchema);