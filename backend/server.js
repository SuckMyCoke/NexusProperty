const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const connectDB = require('./config/database');
const web3Service = require('./services/web3Service');

// Load environment variables
dotenv.config();

// Import middleware
const { errorHandler } = require('./middleware/errorHandler');
const { requestLogger } = require('./middleware/logger');

// Import routes
const authRoutes = require('./routes/auth');
const propertyRoutes = require('./routes/properties');
const tradingRoutes = require('./routes/trading');
const userRoutes = require('./routes/users');
const blockchainRoutes = require('./routes/blockchain');
const adminRoutes = require('./routes/admin');

// Create Express app
const app = express();
const PORT = process.env.PORT || 5000;

// CORS configuration
const corsOptions = {
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key']
};

// Global middleware
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(requestLogger);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'NexusPlay Real Estate dApp API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/trading', tradingRoutes);
app.use('/api/users', userRoutes);
app.use('/api/blockchain', blockchainRoutes);
app.use('/api/admin', adminRoutes);

// API documentation endpoint
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'NexusPlay Real Estate dApp API',
    version: '1.0.0',
    endpoints: {
      auth: {
        description: 'Authentication and wallet management',
        routes: [
          'POST /api/auth/register - Register new user',
          'POST /api/auth/login - Login with credentials',
          'POST /api/auth/wallet-login - Login with MetaMask',
          'POST /api/auth/connect-wallet - Connect wallet to account',
          'GET /api/auth/me - Get current user',
          'PUT /api/auth/profile - Update user profile'
        ]
      },
      properties: {
        description: 'Property management and listing',
        routes: [
          'GET /api/properties - Get all properties',
          'GET /api/properties/:id - Get property details',
          'POST /api/properties - Create new property (admin)',
          'PUT /api/properties/:id - Update property (admin)',
          'GET /api/properties/:id/analytics - Get property analytics'
        ]
      },
      trading: {
        description: 'Share trading and portfolio management',
        routes: [
          'POST /api/trading/buy - Buy property shares',
          'POST /api/trading/sell - Sell property shares',
          'POST /api/trading/transfer - Transfer shares',
          'GET /api/trading/history - Get trading history',
          'GET /api/trading/portfolio - Get user portfolio'
        ]
      },
      users: {
        description: 'User management and analytics',
        routes: [
          'GET /api/users/dashboard - Get user dashboard',
          'GET /api/users/portfolio - Get detailed portfolio',
          'GET /api/users/transactions - Get transaction history',
          'GET /api/users/analytics - Get investment analytics'
        ]
      },
      blockchain: {
        description: 'Blockchain integration and monitoring',
        routes: [
          'GET /api/blockchain/status - Get blockchain status',
          'GET /api/blockchain/contracts - Get contract information',
          'POST /api/blockchain/sync - Sync blockchain events (admin)',
          'GET /api/blockchain/balance/:address - Get wallet balance'
        ]
      },
      admin: {
        description: 'Administrative functions',
        routes: [
          'GET /api/admin/dashboard - Get admin dashboard',
          'GET /api/admin/analytics - Get platform analytics',
          'GET /api/admin/users - Manage users',
          'GET /api/admin/properties - Manage properties',
          'GET /api/admin/transactions - View all transactions'
        ]
      }
    }
  });
});

// Handle 404 errors
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found',
    path: req.originalUrl
  });
});

// Global error handler (must be last)
app.use(errorHandler);

// Initialize services and start server
async function startServer() {
  try {
    // Connect to MongoDB
    console.log('🔗 Connecting to MongoDB...');
    await connectDB();
    console.log('✅ MongoDB connected successfully');

    // Initialize Web3 service
    console.log('🔗 Initializing Web3 service...');
    await web3Service.initialize();
    console.log('✅ Web3 service initialized successfully');

    // Check blockchain connection
    const isConnected = await web3Service.isConnected();
    if (isConnected) {
      console.log('✅ Blockchain connection established');
      
      // Get network info
      const networkInfo = await web3Service.getNetworkInfo();
      console.log(`📡 Connected to ${networkInfo.name} (Chain ID: ${networkInfo.chainId})`);
    } else {
      console.warn('⚠️  Blockchain connection failed - running in offline mode');
    }

    // Start HTTP server
    const server = app.listen(PORT, () => {
      console.log(`🚀 NexusPlay dApp API server running on port ${PORT}`);
      console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🌐 API documentation: http://localhost:${PORT}/api`);
      console.log(`❤️  Health check: http://localhost:${PORT}/health`);
    });

    // Graceful shutdown handler
    const gracefulShutdown = async (signal) => {
      console.log(`\n📥 Received ${signal}, shutting down gracefully...`);
      
      server.close(async () => {
        console.log('🔌 HTTP server closed');
        
        try {
          // Cleanup Web3 connections
          await web3Service.cleanup();
          console.log('🔌 Web3 service cleaned up');
          
          // Close database connection
          const mongoose = require('mongoose');
          await mongoose.connection.close();
          console.log('🔌 Database connection closed');
          
          console.log('✅ Graceful shutdown completed');
          process.exit(0);
        } catch (error) {
          console.error('❌ Error during shutdown:', error);
          process.exit(1);
        }
      });
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions and rejections
    process.on('uncaughtException', (error) => {
      console.error('💥 Uncaught Exception:', error);
      gracefulShutdown('uncaughtException');
    });

    process.on('unhandledRejection', (reason, promise) => {
      console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
      gracefulShutdown('unhandledRejection');
    });

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
startServer();

module.exports = app;