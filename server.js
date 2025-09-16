const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
require('dotenv').config();

// Import database and models
const { connectDB, initializeDB, healthCheck } = require('./models');

// Import routes
const authRoutes = require('./routes/auth');
const propertyRoutes = require('./routes/properties');
const tradingRoutes = require('./routes/trading');
const userRoutes = require('./routes/users');
const blockchainRoutes = require('./routes/blockchain');
const adminRoutes = require('./routes/admin');

// Import middleware
const errorHandler = require('./middleware/errorHandler');
const logger = require('./middleware/logger');
const rateLimiter = require('./middleware/rateLimiter');

// Import services
const web3Service = require('./services/web3Service');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:5500', 'http://127.0.0.1:5500', 'http://localhost:5502'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, '../')));

// Apply rate limiting
app.use(rateLimiter);

// Apply logging middleware
app.use(logger);

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    const dbHealth = await healthCheck();
    const web3Health = await web3Service.getNetworkInfo();
    
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: dbHealth,
      blockchain: web3Health,
      environment: process.env.NODE_ENV || 'development'
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/trading', tradingRoutes);
app.use('/api/users', userRoutes);
app.use('/api/blockchain', blockchainRoutes);
app.use('/api/admin', adminRoutes);

// Serve contract ABIs
app.get('/api/contracts/:contractName', (req, res) => {
  try {
    const contractName = req.params.contractName;
    const contractPath = path.join(__dirname, '../build/contracts', `${contractName}.json`);
    res.sendFile(contractPath);
  } catch (error) {
    res.status(404).json({ error: 'Contract not found' });
  }
});

// Serve contract addresses
app.get('/api/contract-addresses', (req, res) => {
  try {
    const addressesPath = path.join(__dirname, '../build/contract-addresses.json');
    res.sendFile(addressesPath);
  } catch (error) {
    res.status(404).json({ error: 'Contract addresses not found' });
  }
});

// Serve frontend pages
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../NexusPlay.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '../admin.html'));
});

app.get('/property', (req, res) => {
  res.sendFile(path.join(__dirname, '../property.html'));
});

app.get('/trading', (req, res) => {
  res.sendFile(path.join(__dirname, '../trading.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, '../login.html'));
});

// Catch-all handler for SPA routing
app.get('*', (req, res) => {
  if (req.url.startsWith('/api/')) {
    res.status(404).json({ error: 'API endpoint not found' });
  } else {
    res.sendFile(path.join(__dirname, '../NexusPlay.html'));
  }
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Initialize services and start server
async function startServer() {
  try {
    // Connect to database
    await connectDB();
    console.log('✅ Database connected successfully');
    
    // Initialize database
    await initializeDB();
    console.log('✅ Database initialized successfully');
    
    // Initialize Web3 service
    await web3Service.initialize();
    console.log('✅ Web3 service initialized successfully');
    
    // Start the server
    const server = app.listen(PORT, () => {
      console.log(`🚀 NexusPlay Real Estate dApp Server running on port ${PORT}`);
      console.log(`📱 Frontend available at: http://localhost:${PORT}`);
      console.log(`🔗 API available at: http://localhost:${PORT}/api`);
      console.log(`💼 Admin dashboard at: http://localhost:${PORT}/admin`);
      console.log(`📊 Health check at: http://localhost:${PORT}/api/health`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    });
    
    // Graceful shutdown
    process.on('SIGTERM', gracefulShutdown);
    process.on('SIGINT', gracefulShutdown);
    
    async function gracefulShutdown() {
      console.log('\n🛑 Received shutdown signal, closing server gracefully...');
      
      server.close(async () => {
        console.log('✅ HTTP server closed');
        
        try {
          await web3Service.cleanup();
          console.log('✅ Web3 service cleaned up');
          
          const { closeDB } = require('./models');
          await closeDB();
          console.log('✅ Database connection closed');
          
          console.log('👋 Server shutdown complete');
          process.exit(0);
        } catch (error) {
          console.error('❌ Error during shutdown:', error.message);
          process.exit(1);
        }
      });
    }
    
  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    process.exit(1);
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('❌ Unhandled Promise Rejection:', err.message);
  console.error(err.stack);
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err.message);
  console.error(err.stack);
  process.exit(1);
});

// Start the server
if (require.main === module) {
  startServer();
}

module.exports = app;