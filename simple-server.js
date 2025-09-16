const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..')));

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/nexusplay_realestate';

console.log('🔗 Attempting to connect to MongoDB...');
console.log('📍 MongoDB URI:', MONGODB_URI);

mongoose.connect(MONGODB_URI)
    .then(() => {
        console.log('✅ Connected to MongoDB successfully!');
        console.log('🎉 Database connection established');
    })
    .catch((error) => {
        console.error('❌ MongoDB connection error:', error.message);
        console.log('\n📋 MongoDB Setup Required:');
        console.log('===============================');
        console.log('Please install MongoDB:');
        console.log('1. Download from: https://www.mongodb.com/try/download/community');
        console.log('2. Install as Windows Service');
        console.log('3. MongoDB will start automatically on port 27017');
        console.log('4. Or use MongoDB Atlas: https://www.mongodb.com/cloud/atlas');
        console.log('\n💡 For detailed instructions, see: MONGODB_SETUP_GUIDE.md');
        console.log('\n⚠️  Server will continue without database functionality');
    });

// Basic health check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'NexusPlay Server is running',
        mongodb: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
        timestamp: new Date().toISOString()
    });
});

// Serve frontend
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'NexusPlay.html'));
});

// Handle all other routes - serve frontend files
app.get('*', (req, res) => {
    const requestedFile = req.path === '/' ? 'NexusPlay.html' : req.path.slice(1);
    const filePath = path.join(__dirname, requestedFile);
    
    // Check if file exists
    const fs = require('fs');
    if (fs.existsSync(filePath)) {
        res.sendFile(filePath);
    } else {
        // If file doesn't exist, serve the main page
        res.sendFile(path.join(__dirname, 'NexusPlay.html'));
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`\n🚀 NexusPlay Server running on http://localhost:${PORT}`);
    console.log(`📱 Frontend available at: http://localhost:${PORT}`);
    console.log(`🔧 Health check: http://localhost:${PORT}/api/health`);
    console.log(`\n📊 System Status:`);
    console.log(`   Node.js: ${process.version}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`   MongoDB: ${mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'}`);
    
    if (mongoose.connection.readyState !== 1) {
        console.log(`\n⚠️  MongoDB not connected - running in frontend-only mode`);
        console.log(`   Install MongoDB to enable full functionality`);
    }
});

module.exports = app;