const mongoose = require('mongoose');

// Import all models
const User = require('./User');
const Property = require('./Property');
const Transaction = require('./Transaction');
const ShareOwnership = require('./ShareOwnership');

// Database connection configuration
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log(`MongoDB Connected: ${conn.connection.host}`);
    
    // Log database name and collections
    console.log(`Database: ${conn.connection.name}`);
    console.log(`Collections: ${Object.keys(conn.connection.collections).join(', ')}`);
    
  } catch (error) {
    console.error('Database connection error:', error.message);
    process.exit(1);
  }
};

// Database initialization function
const initializeDB = async () => {
  try {
    // Create indexes if they don't exist
    await User.createIndexes();
    await Property.createIndexes();
    await Transaction.createIndexes();
    await ShareOwnership.createIndexes();
    
    console.log('Database indexes created successfully');
    
    // Create default admin user if not exists
    const adminExists = await User.findOne({ role: 'admin' });
    if (!adminExists) {
      const adminUser = new User({
        username: 'admin',
        email: 'admin@nexusplay.com',
        password: 'Admin123!',
        role: 'admin',
        isEmailVerified: true,
        profile: {
          firstName: 'System',
          lastName: 'Administrator'
        }
      });
      
      await adminUser.save();
      console.log('Default admin user created');
    }
    
  } catch (error) {
    console.error('Database initialization error:', error.message);
  }
};

// Database cleanup function for development
const cleanupDB = async () => {
  try {
    if (process.env.NODE_ENV === 'development') {
      // Optionally clear all collections for fresh start
      // await User.deleteMany({});
      // await Property.deleteMany({});
      // await Transaction.deleteMany({});
      // await ShareOwnership.deleteMany({});
      // console.log('Development database cleaned');
    }
  } catch (error) {
    console.error('Database cleanup error:', error.message);
  }
};

// Database health check
const healthCheck = async () => {
  try {
    const state = mongoose.connection.readyState;
    const states = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting'
    };
    
    return {
      status: states[state],
      database: mongoose.connection.name,
      host: mongoose.connection.host,
      port: mongoose.connection.port,
      collections: Object.keys(mongoose.connection.collections).length
    };
  } catch (error) {
    return {
      status: 'error',
      error: error.message
    };
  }
};

// Graceful shutdown
const closeDB = async () => {
  try {
    await mongoose.connection.close();
    console.log('Database connection closed');
  } catch (error) {
    console.error('Error closing database connection:', error.message);
  }
};

module.exports = {
  connectDB,
  initializeDB,
  cleanupDB,
  healthCheck,
  closeDB,
  models: {
    User,
    Property,
    Transaction,
    ShareOwnership
  }
};