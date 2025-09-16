#!/usr/bin/env node

/**
 * Setup script for NexusPlay Real Estate dApp backend
 * This script installs all required dependencies and sets up the development environment
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Setting up NexusPlay Real Estate dApp Backend...\n');

// Check if we're in the correct directory
const currentDir = process.cwd();
const packageJsonPath = path.join(currentDir, 'package.json');

if (!fs.existsSync(packageJsonPath)) {
  console.error('❌ package.json not found. Please run this script from the backend directory.');
  process.exit(1);
}

try {
  // Install dependencies
  console.log('📦 Installing dependencies...');
  execSync('npm install', { stdio: 'inherit' });
  
  console.log('\n✅ Dependencies installed successfully!');
  
  // Create .env file if it doesn't exist
  const envPath = path.join(currentDir, '.env');
  if (!fs.existsSync(envPath)) {
    console.log('\n📝 Creating .env file...');
    
    const envContent = `# NexusPlay Real Estate dApp Configuration

# Server Configuration
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000

# Database Configuration
MONGODB_URI=mongodb://localhost:27017/nexusplay-realestate

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production

# Blockchain Configuration
BLOCKCHAIN_NETWORK=development
GANACHE_URL=http://localhost:8545
PRIVATE_KEY=your-private-key-here

# Contract Addresses (will be populated after deployment)
PROPERTY_MANAGER_ADDRESS=
PROPERTY_TOKEN_ADDRESS=
FRACTIONAL_TOKEN_ADDRESS=

# IPFS Configuration (optional)
IPFS_URL=http://localhost:5001

# Security Configuration
BCRYPT_SALT_ROUNDS=12
MAX_LOGIN_ATTEMPTS=5
LOCKOUT_TIME=30

# Rate Limiting
WINDOW_MS=900000
MAX_REQUESTS=100

# File Upload Configuration
MAX_FILE_SIZE=10485760
ALLOWED_FILE_TYPES=image/jpeg,image/png,image/gif,application/pdf

# Email Configuration (optional)
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
FROM_EMAIL=

# Admin Configuration
ADMIN_EMAIL=admin@nexusplay.com
ADMIN_PASSWORD=admin123
`;

    fs.writeFileSync(envPath, envContent);
    console.log('✅ .env file created with default configuration');
    console.log('⚠️  Please update the .env file with your actual configuration values');
  }
  
  // Create uploads directory
  const uploadsDir = path.join(currentDir, 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    console.log('📁 Created uploads directory');
  }
  
  // Create logs directory
  const logsDir = path.join(currentDir, 'logs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
    console.log('📁 Created logs directory');
  }
  
  console.log('\n🎉 Backend setup completed successfully!');
  console.log('\n📋 Next steps:');
  console.log('1. Update the .env file with your configuration');
  console.log('2. Make sure MongoDB is running');
  console.log('3. Make sure Ganache is running on http://localhost:8545');
  console.log('4. Deploy smart contracts using: npm run deploy');
  console.log('5. Start the development server: npm run dev');
  console.log('\n📚 Available scripts:');
  console.log('- npm run dev: Start development server with nodemon');
  console.log('- npm start: Start production server');
  console.log('- npm run deploy: Deploy smart contracts to Ganache');
  console.log('- npm test: Run tests');
  console.log('- npm run lint: Run ESLint');
  
} catch (error) {
  console.error('❌ Setup failed:', error.message);
  process.exit(1);
}