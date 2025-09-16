const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
require('dotenv').config();
// Reuse backend web3 service for on-chain actions
const web3Service = require('./backend/services/web3Service');
const Transaction = require('./backend/models/Transaction');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'nexusplay-secret-key-2024';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));
app.options('*', cors());

// Log API requests for debugging
app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
        console.log(`➡️  ${req.method} ${req.path}`);
    }
    next();
});

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer configuration for file uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadsDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: function (req, file, cb) {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed!'), false);
        }
    }
});

// MongoDB connection (force local db)
const MONGODB_URI = 'mongodb://127.0.0.1:27017/nexusplay_realestate';

console.log('🔗 Attempting to connect to MongoDB...');
console.log('📍 MongoDB URI:', MONGODB_URI);

mongoose.connect(MONGODB_URI)
    .then(() => {
        console.log('✅ Connected to MongoDB successfully!');
        console.log('🎉 Database connection established');
        console.log('📊 Database name: nexusplay_realestate');
    })
    .catch((error) => {
        console.error('❌ MongoDB connection error:', error.message);
        console.log('\n📋 MongoDB Setup Required:');
        console.log('Please install MongoDB to enable full functionality');
        console.log('\n⚠️  Server will continue without database functionality');
    });

// Initialize Web3 service (non-blocking)
(async () => {
    try {
        await web3Service.initialize();
        console.log('✅ Web3 service ready in enhanced server');
    } catch (e) {
        console.warn('⚠️ Web3 service init failed in enhanced server:', e.message);
    }
})();

// User Schema
const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    walletAddress: { type: String, unique: true, sparse: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    profile: {
        firstName: String,
        lastName: String,
        phone: String,
        avatar: String
    },
    preferences: {
        currency: { type: String, default: 'USD' },
        notifications: { type: Boolean, default: true }
    },
    createdAt: { type: Date, default: Date.now },
    lastLogin: { type: Date }
});

const User = mongoose.model('User', userSchema);

// Property Schema
const propertySchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: { type: String, required: true },
    price: { type: Number, required: true },
    category: { type: String, required: true },
    location: {
        address: String,
        city: String,
        state: String,
        zipCode: String,
        coordinates: {
            lat: Number,
            lng: Number
        }
    },
    images: [String],
    features: {
        bedrooms: Number,
        bathrooms: Number,
        squareFeet: Number,
        lotSize: Number,
        yearBuilt: Number,
        propertyType: String
    },
    blockchain: {
        contractAddress: String,
        tokenId: String,
        totalShares: { type: Number, default: 1000 },
        availableShares: { type: Number, default: 1000 }
    },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isActive: { type: Boolean, default: true },
    tags: [String],
    metadata: {
        rarity: { type: String, enum: ['Common', 'Rare', 'Epic', 'Legendary'], default: 'Common' },
        attributes: [{
            trait_type: String,
            value: String
        }]
    },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

const Property = mongoose.model('Property', propertySchema);

// Ensure indexes are created for unique fields
mongoose.connection.on('connected', async () => {
    try {
        await User.init();
        await Property.init();
        console.log('🧱 Mongoose indexes ensured');
    } catch (e) {
        console.warn('⚠️ Failed to ensure indexes:', e.message);
    }
});

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ success: false, error: 'Access token required' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ success: false, error: 'Invalid or expired token' });
        }
        req.user = user;
        next();
    });
};

// Middleware to check admin role
const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'Admin access required' });
    }
    next();
};

// Middleware to ensure DB connection
const requireDb = (req, res, next) => {
    if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ success: false, error: 'Database not connected' });
    }
    next();
};

// API Routes

// Health check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'NexusPlay Backend Server is running',
        mongodb: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
        timestamp: new Date().toISOString(),
        database: 'nexusplay_realestate',
        collections: mongoose.connection.readyState === 1 ? 
            Object.keys(mongoose.connection.collections) : []
    });
});

// Blockchain quick status
app.get('/api/blockchain/status', async (req, res) => {
    try {
        const hasPM = !!(web3Service && web3Service.contracts && web3Service.contracts.PropertyManager);
        const accounts = Array.isArray(web3Service?.accounts) ? web3Service.accounts.length : 0;
        res.json({ success: true, connected: !!web3Service?.isConnected, hasPM, accounts });
    } catch (e) {
        res.json({ success: false, connected: false, hasPM: false, error: e.message });
    }
});

// Get transaction + receipt by hash
app.get('/api/blockchain/transaction/:hash', async (req, res) => {
    try {
        const { hash } = req.params;
        if (!/^0x[a-fA-F0-9]{64}$/.test(hash)) {
            return res.status(400).json({ success: false, error: 'Invalid transaction hash' });
        }
        if (!web3Service?.isConnected) {
            return res.status(503).json({ success: false, error: 'Blockchain not initialized' });
        }
        const info = await web3Service.getTransaction(hash);
        res.json({ success: true, data: info });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message || 'Failed to get transaction' });
    }
});

// Blockchain contract info (addresses/ABIs) handled in a single endpoint below

// User Registration
// Explicitly deny GET to register with 405 and guidance
app.get('/api/blockchain/contracts', (req, res) => {
    try {
        // Resolve possible build locations
        const candidates = [
            path.join(__dirname, 'build'),
            path.join(__dirname, 'backend', 'build')
        ];

        const findFirstExisting = (relative) => {
            for (const base of candidates) {
                const p = path.join(base, relative);
                if (fs.existsSync(p)) return p;
            }
            return null;
        };

        const addressesFile = findFirstExisting('contract-addresses.json');
        const artifactPath = (name) => findFirstExisting(path.join('contracts', `${name}.json`));

        let addresses = {};
        if (addressesFile) {
            try {
                addresses = JSON.parse(fs.readFileSync(addressesFile, 'utf8'));
            } catch {}
        }

        const loadArtifact = (name) => {
            const p = artifactPath(name);
            if (!p) {
                console.warn(`⚠️ Artifact not found for ${name}`);
                return null;
            }
            try {
                return JSON.parse(fs.readFileSync(p, 'utf8'));
            } catch (e) {
                console.error(`❌ Failed to parse artifact for ${name}:`, e.message);
                return null;
            }
        };

        const loadAbi = (name) => {
            const art = loadArtifact(name);
            if (art && Array.isArray(art.abi)) {
                console.log(`🧩 Loaded ABI for ${name} (${art.abi.length} entries)`);
                return art.abi;
            }
            return null;
        };

        const resolveAddressFromArtifact = (name) => {
            const art = loadArtifact(name);
            if (!art || !art.networks) return null;
            const netId = web3Service?.networkId || 1337;
            if (art.networks[String(netId)]?.address) return art.networks[String(netId)].address;
            // fallback: pick first network entry
            const first = Object.values(art.networks)[0];
            return first && first.address ? first.address : null;
        };

        const pmAddress = addresses.PropertyManager || process.env.PROPERTY_MANAGER_ADDRESS || resolveAddressFromArtifact('PropertyManager') || null;
        const ptAddress = addresses.PropertyToken || process.env.PROPERTY_TOKEN_ADDRESS || resolveAddressFromArtifact('PropertyToken') || null;
        const ftAddress = addresses.FractionalToken || process.env.FRACTIONAL_TOKEN_ADDRESS || resolveAddressFromArtifact('FractionalToken') || null;

        const response = {
            success: true,
            data: {
                propertyManager: {
                    address: pmAddress,
                    abi: loadAbi('PropertyManager')
                },
                propertyToken: {
                    address: ptAddress,
                    abi: loadAbi('PropertyToken')
                },
                fractionalToken: {
                    address: ftAddress,
                    abi: loadAbi('FractionalToken')
                }
            }
        };
        res.json(response);
    } catch (err) {
        console.error('❌ Contracts endpoint error:', err);
        res.status(500).json({ success: false, error: 'Failed to load contract info' });
    }
});

// User Registration
// Explicitly deny GET to register with 405 and guidance
app.get('/api/auth/register', (req, res) => {
    res.set('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method Not Allowed. Use POST /api/auth/register' });
});

app.post('/api/auth/register', requireDb, async (req, res) => {
    try {
        console.log('📝 User registration attempt:', req.body.username, req.body.email);
        const { username, email, password, walletAddress, role, phone } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({ success: false, error: 'Username, email, and password are required' });
        }
        if (password.length < 6) {
            return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({ success: false, error: 'Invalid email format' });
        }

        const existingUser = await User.findOne({
            $or: [{ email }, { username }, ...(walletAddress ? [{ walletAddress }] : [])]
        });
        if (existingUser) {
            return res.status(400).json({ success: false, error: 'User already exists with this email, username, or wallet address' });
        }

        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        const roleNormalized = (role || 'user').toLowerCase();
        const allowedRoles = ['user', 'admin'];
        const finalRole = allowedRoles.includes(roleNormalized) ? roleNormalized : 'user';

        const user = new User({
            username,
            email,
            password: hashedPassword,
            walletAddress: walletAddress ? walletAddress.toLowerCase() : undefined,
            role: finalRole,
            profile: { phone: phone || undefined }
        });
        await user.save();
        console.log('✅ User created successfully:', user.username);

        const token = jwt.sign({ userId: user._id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '24h' });

        res.status(201).json({
            success: true,
            message: 'User registered successfully',
            token,
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                walletAddress: user.walletAddress,
                role: user.role,
                profile: user.profile
            }
        });
    } catch (error) {
        if (error && error.code === 11000) {
            const fields = Object.keys(error.keyPattern || {});
            let which = 'email/username';
            if (fields.includes('email')) which = 'email';
            else if (fields.includes('username')) which = 'username';
            else if (fields.includes('walletAddress')) which = 'wallet address';
            return res.status(400).json({ success: false, error: `A user with this ${which} already exists` });
        }
        if (error && error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(e => e.message).join(', ');
            return res.status(400).json({ success: false, error: messages || 'Invalid data' });
        }
        console.error('❌ Registration error:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// User Login
// Explicitly deny GET to login with 405 and guidance
app.get('/api/auth/login', (req, res) => {
    res.set('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method Not Allowed. Use POST /api/auth/login' });
});

app.post('/api/auth/login', requireDb, async (req, res) => {
    try {
        console.log('🔐 Login attempt:', req.body.identifier || req.body.walletAddress);
        
        const { identifier, password, walletAddress } = req.body || {};

        if (!walletAddress && (!identifier || !password)) {
            return res.status(400).json({ success: false, error: 'identifier and password are required' });
        }

        // Find user by email, username, or wallet address
        const query = walletAddress 
            ? { walletAddress: walletAddress.toLowerCase() }
            : { $or: [{ email: (identifier || '').trim() }, { username: (identifier || '').trim() }] };

        const user = await User.findOne(query);

        if (!user) {
            return res.status(401).json({ success: false, error: 'Invalid credentials: user not found' });
        }

        // For wallet login, skip password check
        if (walletAddress) {
            const token = jwt.sign(
                { 
                    userId: user._id, 
                    username: user.username,
                    role: user.role 
                }, 
                JWT_SECRET, 
                { expiresIn: '24h' }
            );

            // Update last login
            user.lastLogin = new Date();
            await user.save();

            console.log('✅ Wallet login successful:', user.username);

            return res.json({
                success: true,
                message: 'Login successful',
                token,
                user: {
                    id: user._id,
                    username: user.username,
                    email: user.email,
                    walletAddress: user.walletAddress,
                    role: user.role,
                    profile: user.profile
                }
            });
        }

        // Check password for traditional login
        const isValidPassword = await bcrypt.compare(password, user.password);
        if (!isValidPassword) {
            return res.status(401).json({ success: false, error: 'Invalid credentials: incorrect password' });
        }

        // Generate JWT token
        const token = jwt.sign(
            { 
                userId: user._id, 
                username: user.username,
                role: user.role 
            }, 
            JWT_SECRET, 
            { expiresIn: '24h' }
        );

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        console.log('✅ Login successful:', user.username);

        res.json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                walletAddress: user.walletAddress,
                role: user.role,
                profile: user.profile
            }
        });
    } catch (error) {
        console.error('❌ Login error:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Get current user
app.get('/api/auth/me', authenticateToken, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select('-password');
        if (!user) {
            return res.status(404).json({ success: false, error: 'User not found' });
        }

        res.json({
            success: true,
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                walletAddress: user.walletAddress,
                role: user.role,
                profile: user.profile,
                createdAt: user.createdAt,
                lastLogin: user.lastLogin
            }
        });
    } catch (error) {
        console.error('❌ Get user error:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Connect wallet to authenticated user
app.post('/api/auth/connect-wallet', authenticateToken, async (req, res) => {
    try {
        const { walletAddress } = req.body;
        if (!walletAddress) {
            return res.status(400).json({ success: false, error: 'walletAddress is required' });
        }

        const normalized = walletAddress.toLowerCase();
        const taken = await User.findOne({ walletAddress: normalized });
        if (taken && taken._id.toString() !== req.user.userId) {
            return res.status(400).json({ success: false, error: 'Wallet address already linked to another account' });
        }

        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ success: false, error: 'User not found' });
        }

        user.walletAddress = normalized;
        await user.save();

        res.json({ success: true, message: 'Wallet connected', user: { id: user._id, username: user.username, email: user.email, walletAddress: user.walletAddress, role: user.role } });
    } catch (error) {
        console.error('❌ Connect wallet error:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Update profile for authenticated user
app.put('/api/auth/profile', authenticateToken, async (req, res) => {
    try {
        const updates = req.body || {};
        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ success: false, error: 'User not found' });
        }

        user.profile = { ...user.profile, ...updates.profile };
        if (typeof updates.preferences === 'object') {
            user.preferences = { ...user.preferences, ...updates.preferences };
        }
        await user.save();

        res.json({ success: true, user: { id: user._id, username: user.username, email: user.email, walletAddress: user.walletAddress, role: user.role, profile: user.profile, preferences: user.preferences } });
    } catch (error) {
        console.error('❌ Update profile error:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Get all properties
app.get('/api/properties', async (req, res) => {
    try {
        const { search, category, minPrice, maxPrice, sort } = req.query;
        
        let filter = { isActive: true };

        // Search filter
        if (search) {
            filter.$or = [
                { title: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { tags: { $in: [new RegExp(search, 'i')] } }
            ];
        }

        // Category filter
        if (category && category !== 'all') {
            filter.category = category;
        }

        // Price filter
        if (minPrice) {
            filter.price = { ...filter.price, $gte: parseFloat(minPrice) };
        }
        if (maxPrice) {
            filter.price = { ...filter.price, $lte: parseFloat(maxPrice) };
        }

        // Build sort object
        let sortObj = {};
        switch (sort) {
            case 'price-low':
                sortObj.price = 1;
                break;
            case 'price-high':
                sortObj.price = -1;
                break;
            case 'newest':
                sortObj.createdAt = -1;
                break;
            case 'oldest':
                sortObj.createdAt = 1;
                break;
            default:
                sortObj.createdAt = -1;
        }

        const properties = await Property.find(filter)
            .populate('owner', 'username')
            .sort(sortObj);

        console.log(`📊 Found ${properties.length} properties`);

        res.json({ 
            success: true,
            count: properties.length,
            properties: properties.map(property => ({
                id: property._id,
                title: property.title,
                description: property.description,
                price: property.price,
                category: property.category,
                location: property.location,
                images: property.images,
                features: property.features,
                blockchain: property.blockchain,
                owner: property.owner,
                metadata: property.metadata,
                tags: property.tags,
                createdAt: property.createdAt
            }))
        });
    } catch (error) {
        console.error('❌ Properties fetch error:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Get single property by ID
app.get('/api/properties/:id', async (req, res) => {
    try {
        const property = await Property.findById(req.params.id).populate('owner', 'username');
        if (!property) {
            return res.status(404).json({ success: false, error: 'Property not found' });
        }
        res.json({ success: true, data: property });
    } catch (error) {
        console.error('❌ Property fetch error:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Create new property (Admin only)
app.post('/api/properties', authenticateToken, requireAdmin, upload.array('images', 5), async (req, res) => {
    try {
        console.log('🏠 Creating new property:', req.body.title);
        
        const { 
            title, description, price, category, 
            address, city, state, zipCode,
            bedrooms, bathrooms, squareFeet, yearBuilt,
            contractAddress, tokenId, tags 
        } = req.body;
        
        // Process uploaded images
        const images = req.files ? req.files.map(file => `uploads/${file.filename}`) : [];
        
        const property = new Property({
            title,
            description,
            price: parseFloat(price),
            category,
            location: {
                address,
                city,
                state,
                zipCode
            },
            images,
            features: {
                bedrooms: bedrooms ? parseInt(bedrooms) : undefined,
                bathrooms: bathrooms ? parseInt(bathrooms) : undefined,
                squareFeet: squareFeet ? parseInt(squareFeet) : undefined,
                yearBuilt: yearBuilt ? parseInt(yearBuilt) : undefined
            },
            blockchain: {
                contractAddress,
                tokenId
            },
            owner: req.user.userId,
            tags: tags ? tags.split(',').map(tag => tag.trim()) : []
        });

        await property.save();
        console.log('✅ Property created successfully:', property.title);

        res.status(201).json({
            success: true,
            message: 'Property created successfully',
            property: {
                id: property._id,
                title: property.title,
                description: property.description,
                price: property.price,
                category: property.category,
                location: property.location,
                images: property.images,
                features: property.features,
                blockchain: property.blockchain,
                tags: property.tags,
                createdAt: property.createdAt
            }
        });
    } catch (error) {
        console.error('❌ Property creation error:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// List an existing property on-chain (admin only)
app.post('/api/properties/:id/list-onchain', authenticateToken, requireAdmin, requireDb, async (req, res) => {
    try {
        const id = req.params.id;
        const property = await Property.findById(id);
        if (!property) return res.status(404).json({ success: false, error: 'Property not found' });
        // If DB has a tokenId, verify it actually exists on-chain (after migrate --reset it won't)
        if (property.blockchain && property.blockchain.tokenId) {
            try {
                if (!web3Service?.contracts?.PropertyManager) throw new Error('PM not loaded');
                const pm = web3Service.contracts.PropertyManager;
                const tid = String(property.blockchain.tokenId);
                await pm.methods.getPropertyDetails(tid).call();
                // If call succeeds, treat as already on-chain
                return res.json({ success: true, message: 'Property already on-chain', data: property });
            } catch (verifyErr) {
                // TokenId is stale on this chain; continue to re-list
                console.warn(`Stale tokenId for property ${id}; re-listing on-chain.`);
            }
        }

        if (!web3Service || !web3Service.contracts || !web3Service.contracts.PropertyManager) {
            return res.status(503).json({ success: false, error: 'Blockchain not initialized' });
        }

        const adminEnv = process.env.ADMIN_ADDRESS;
        const ganacheAccounts = web3Service.accounts || [];
        let from = ganacheAccounts[0];
        if (adminEnv && ganacheAccounts.some(a => a.toLowerCase() === adminEnv.toLowerCase())) {
            from = adminEnv;
        }
        if (!from) return res.status(500).json({ success: false, error: 'No admin account available' });

        const name = property.title || 'Property';
        const description = property.description || '';
        const location = property.location?.city ? `${property.location.city}${property.location.state ? ', ' + property.location.state : ''}` : 'Unknown';
        // Allow overriding total shares for better demo pricing
        const totalShares = String(property.blockchain?.totalShares || process.env.DEFAULT_TOTAL_SHARES || 100);
        const priceUSD = Number(property.price || 0);
        if (!priceUSD && !process.env.DEMO_SHARE_PRICE_ETH) {
            return res.status(400).json({ success: false, error: 'Property price is required to list on-chain' });
        }

        const metadataURI = `ipfs://property-${property._id}`;
        // If DEMO_SHARE_PRICE_ETH is set, force per-share price
        let totalValueWei;
        const demoPerShareEth = process.env.DEMO_SHARE_PRICE_ETH ? Number(process.env.DEMO_SHARE_PRICE_ETH) : null;
        if (demoPerShareEth && demoPerShareEth > 0) {
            const perShareWei = BigInt(Math.floor(demoPerShareEth * 1e18));
            totalValueWei = (perShareWei * BigInt(totalShares)).toString();
        } else {
            // Convert USD price to wei using configurable USD_PER_ETH (default 2000)
            const usdPerEth = Number(process.env.USD_PER_ETH || process.env.EXCHANGE_RATE_USD_PER_ETH || 2000);
            if (!(usdPerEth > 0)) return res.status(500).json({ success: false, error: 'Invalid USD_PER_ETH configuration' });
            const priceCents = Math.round(priceUSD * 100);
            const rateCents = Math.round(usdPerEth * 100);
            let totalValueWeiBig = (BigInt(priceCents) * 1000000000000000000n) / BigInt(rateCents);
            // Optional multiplier to scale price up/down for demos
            const scale = Number(process.env.PRICE_SCALE || 1);
            if (scale && scale !== 1) {
                totalValueWeiBig = totalValueWeiBig * BigInt(Math.floor(scale));
            }
            totalValueWei = totalValueWeiBig.toString();
        }

        const result = await web3Service.listPropertyOnChain({
            fromAddress: from,
            name,
            description,
            location,
            totalValueWei,
            totalShares,
            metadataURI
        });

        property.blockchain = property.blockchain || {};
        if (result.propertyId != null) property.blockchain.tokenId = String(result.propertyId);
        if (result.blockNumber != null) property.blockchain.blockNumber = result.blockNumber;
        property.isActive = true;
        await property.save();

        res.json({ success: true, message: 'Property listed on-chain', data: property, tx: { hash: result.txHash } });
    } catch (err) {
        console.error('❌ list-onchain error:', err);
        res.status(500).json({ success: false, error: err.message || 'Failed to list on-chain' });
    }
});

// Admin: Relist all properties that are missing or have stale on-chain entries
app.post('/api/admin/relist-missing', authenticateToken, requireAdmin, requireDb, async (req, res) => {
    try {
        if (!web3Service?.contracts?.PropertyManager) return res.status(503).json({ success: false, error: 'Blockchain not initialized' });
        const pm = web3Service.contracts.PropertyManager;
        const adminEnv = process.env.ADMIN_ADDRESS;
        const ganacheAccounts = web3Service.accounts || [];
        let from = ganacheAccounts[0];
        if (adminEnv && ganacheAccounts.some(a => a.toLowerCase() === adminEnv.toLowerCase())) from = adminEnv;
        if (!from) return res.status(500).json({ success: false, error: 'No admin account available' });

        const all = await Property.find({}).lean();
        const results = [];
        for (const p of all) {
            let needsRelist = false;
            const tokenId = p?.blockchain?.tokenId;
            if (!tokenId) {
                needsRelist = true;
            } else {
                try { await pm.methods.getPropertyDetails(String(tokenId)).call(); }
                catch { needsRelist = true; }
            }
            if (!needsRelist) { results.push({ id: String(p._id), status: 'ok', tokenId }); continue; }

            try {
                const name = p.title || 'Property';
                const description = p.description || '';
                const location = p.location?.city ? `${p.location.city}${p.location.state ? ', ' + p.location.state : ''}` : 'Unknown';
                const totalShares = String(p.blockchain?.totalShares || process.env.DEFAULT_TOTAL_SHARES || 100);
                const metadataURI = `ipfs://property-${p._id}`;
                // Compute totalValueWei (use DEMO_SHARE_PRICE_ETH if set)
                let totalValueWei;
                const demoPerShareEth = process.env.DEMO_SHARE_PRICE_ETH ? Number(process.env.DEMO_SHARE_PRICE_ETH) : null;
                if (demoPerShareEth && demoPerShareEth > 0) {
                    const perShareWei = BigInt(Math.floor(demoPerShareEth * 1e18));
                    totalValueWei = (perShareWei * BigInt(totalShares)).toString();
                } else {
                    const usdPerEth = Number(process.env.USD_PER_ETH || process.env.EXCHANGE_RATE_USD_PER_ETH || 2000);
                    const priceUSD = Number(p.price || 0);
                    if (!(usdPerEth > 0) || !(priceUSD > 0)) throw new Error('Invalid pricing to relist');
                    const priceCents = Math.round(priceUSD * 100);
                    const rateCents = Math.round(usdPerEth * 100);
                    let wei = (BigInt(priceCents) * 1000000000000000000n) / BigInt(rateCents);
                    const scale = Number(process.env.PRICE_SCALE || 1);
                    if (scale && scale !== 1) wei = wei * BigInt(Math.floor(scale));
                    totalValueWei = wei.toString();
                }
                const r = await web3Service.listPropertyOnChain({ fromAddress: from, name, description, location, totalValueWei, totalShares, metadataURI });
                await Property.updateOne({ _id: p._id }, { $set: { 'blockchain.tokenId': String(r.propertyId), 'blockchain.blockNumber': r.blockNumber, isActive: true } });
                results.push({ id: String(p._id), status: 'relisted', tokenId: r.propertyId, tx: r.txHash });
            } catch (e) {
                results.push({ id: String(p._id), status: 'error', error: e.message });
            }
        }
        res.json({ success: true, count: results.length, results });
    } catch (e) {
        console.error('❌ relist-missing error:', e);
        res.status(500).json({ success: false, error: e.message || 'Failed to relist properties' });
    }
});

// Admin: set on-chain per-share price for a listed property (demo/testing helper)
app.post('/api/properties/:id/set-share-price', authenticateToken, requireAdmin, requireDb, async (req, res) => {
    try {
        const id = req.params.id;
        const perShareEth = Number(req.body?.perShareEth);
        if (!(perShareEth > 0)) return res.status(400).json({ success: false, error: 'perShareEth must be > 0' });

        const property = await Property.findById(id);
        if (!property) return res.status(404).json({ success: false, error: 'Property not found' });
        const propertyId = parseInt(property?.blockchain?.tokenId, 10);
        if (!Number.isFinite(propertyId)) return res.status(400).json({ success: false, error: 'Property not listed on-chain' });

        // Verify property exists on-chain and fetch totalShares from chain for accuracy
        if (!web3Service?.contracts?.PropertyManager) {
            return res.status(503).json({ success: false, error: 'Blockchain not initialized' });
        }
        let onChainDetails;
        try {
            onChainDetails = await web3Service.getPropertyDetails(String(propertyId));
        } catch (err) {
            return res.status(409).json({ success: false, error: 'On-chain property missing or invalid. Use "Relist All Missing" and retry.' });
        }
        const totalSharesChain = onChainDetails && onChainDetails.totalShares ? BigInt(onChainDetails.totalShares) : BigInt(String(property.blockchain?.totalShares || process.env.DEFAULT_TOTAL_SHARES || 100));
        const perShareWei = BigInt(Math.floor(perShareEth * 1e18));
        const newTotalValueWei = (perShareWei * totalSharesChain).toString();

        // Ensure tx is sent from an authorized lister/owner account
        const defaultFrom = (web3Service.accounts && web3Service.accounts[0]) || null;
        if (!defaultFrom) return res.status(503).json({ success: false, error: 'Blockchain account not available' });
        let from = defaultFrom;
        try {
            const isAuth = await web3Service.isAuthorizedLister(from);
            if (!isAuth) {
                const owner = await web3Service.getOwner();
                from = owner || from;
            }
        } catch {}

        try {
            const result = await web3Service.updatePropertyValue(from, propertyId, newTotalValueWei);
                const tx = result && typeof result.blockNumber !== 'undefined' ? { ...result, blockNumber: Number(result.blockNumber) } : result;
                res.json({ success: true, message: 'Share price updated', tx, onChain: { perShareEth } });
        } catch (chainErr) {
            const msg = chainErr?.message || String(chainErr);
            const friendly = /authorized|onlyAuthorizedLister/i.test(msg) ? 'Not authorized to update price. Ensure admin wallet is an authorized lister.' :
                             /does not exist/i.test(msg) ? 'On-chain property not found. Use "Relist All Missing" then retry.' :
                             /greater than 0/i.test(msg) ? 'New total value invalid. Try a larger per-share price.' :
                             'Error happened while executing contract function.';
            res.status(400).json({ success: false, error: friendly, details: msg });
        }
    } catch (e) {
        console.error('❌ set-share-price error:', e);
        res.status(500).json({ success: false, error: e.message || 'Failed to set share price' });
    }
});

// Admin: update global liquidity reserve percent retained from buys (basis points)
app.post('/api/admin/liquidity-reserve', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const bps = Number(req.body?.reserveBps);
        if (!Number.isFinite(bps) || bps < 0 || bps > 5000) {
            return res.status(400).json({ success: false, error: 'reserveBps must be between 0 and 5000' });
        }
        const admin = (web3Service.accounts && web3Service.accounts[0]) || null;
        if (!admin) return res.status(503).json({ success: false, error: 'Blockchain not initialized' });
        const result = await web3Service.updateLiquidityReservePercent(admin, bps);
        res.json({ success: true, tx: result, reserveBps: bps });
    } catch (e) {
        console.error('❌ liquidity-reserve error:', e);
        res.status(500).json({ success: false, error: e.message || 'Failed to update reserve' });
    }
});

// Admin: distribute dividends for a property using server's authorized account
app.post('/api/properties/:id/distribute-dividends', authenticateToken, requireAdmin, requireDb, async (req, res) => {
    try {
        const id = req.params.id;
        const amountEth = Number(req.body?.amountEth);
        if (!(amountEth > 0)) return res.status(400).json({ success: false, error: 'amountEth must be > 0' });
        const property = await Property.findById(id);
        if (!property) return res.status(404).json({ success: false, error: 'Property not found' });
        const propertyId = parseInt(property?.blockchain?.tokenId, 10);
        if (!Number.isFinite(propertyId)) return res.status(400).json({ success: false, error: 'Property not listed on-chain' });

        if (!web3Service?.contracts?.PropertyManager) {
            return res.status(503).json({ success: false, error: 'Blockchain not initialized' });
        }
        const ganacheAccounts = web3Service.accounts || [];
        const from = ganacheAccounts[0];
        if (!from) return res.status(500).json({ success: false, error: 'No blockchain account available on server' });

        const wei = BigInt(Math.floor(amountEth * 1e18));
        const result = await web3Service.distributeDividends(from, String(propertyId), wei.toString());
        const txHash = result?.transactionHash;
        const pmAddress = web3Service.contracts.PropertyManager?.options?.address?.toLowerCase() || undefined;
        let txInfo = null;
        try {
            txInfo = txHash ? await web3Service.getTransaction(txHash) : null;
        } catch (e) {
            console.warn('⚠️ Could not fetch tx info for dividend distribution:', e?.message || e);
        }

        // Attempt to persist a Transaction log for this distribution
        try {
            if (txInfo && txInfo.transaction) {
                const { transaction, receipt, confirmations } = txInfo;
                const chainId = await web3Service.web3.eth.getChainId();
                const netId = await web3Service.web3.eth.net.getId();
                const record = {
                    transactionHash: txHash,
                    blockNumber: receipt?.blockNumber ?? 0,
                    blockHash: receipt?.blockHash ?? '0x' + '0'.repeat(64),
                    transactionIndex: receipt?.transactionIndex ?? 0,
                    type: 'dividend_distribution',
                    status: receipt?.status ? 'confirmed' : 'failed',
                    from: (transaction.from || from || '').toLowerCase(),
                    to: (transaction.to || pmAddress || '').toLowerCase(),
                    fromUser: req.user?.userId || undefined,
                    toUser: undefined,
                    property: {
                        propertyId: property._id,
                        tokenId: propertyId,
                        contractAddress: pmAddress
                    },
                    financials: {
                        amount: wei.toString(),
                        amountInWei: wei.toString(),
                        shares: undefined,
                        pricePerShare: undefined,
                        platformFee: '0',
                        gasUsed: receipt?.gasUsed ?? undefined,
                        gasPrice: transaction.gasPrice ?? undefined,
                        gasFee: receipt?.gasUsed && transaction.gasPrice ? (BigInt(receipt.gasUsed) * BigInt(transaction.gasPrice)).toString() : undefined
                    },
                    network: {
                        chainId: Number(chainId),
                        networkName: networkNameFromId(Number(netId))
                    },
                    metadata: {
                        description: 'Admin distributed dividends via server route',
                        notes: undefined,
                        eventLogs: (receipt?.logs || []).map(l => ({ address: l.address, topics: l.topics, data: l.data })),
                        receiptStatus: !!receipt?.status,
                        confirmations: confirmations || 0,
                        timestamp: new Date()
                    }
                };
                await Transaction.updateOne(
                    { transactionHash: txHash },
                    { $setOnInsert: record },
                    { upsert: true }
                );
            }
        } catch (logErr) {
            console.warn('⚠️ Failed to log dividend distribution transaction:', logErr?.message || logErr);
        }

        const tx = result && typeof result.blockNumber !== 'undefined' ? { ...result, blockNumber: Number(result.blockNumber) } : result;
        res.json({ success: true, message: 'Dividends distributed', tx });
    } catch (e) {
        const msg = e?.message || 'Failed to distribute dividends';
        const friendly = /Only property owner or admin/i.test(msg) ? 'Not authorized to distribute dividends from wallet. Use Admin server route.' : msg;
        console.error('❌ distribute-dividends error:', e);
        res.status(400).json({ success: false, error: friendly, details: msg });
    }
});

// Delete a property listing (admin only). Prevent deleting if on-chain.
app.delete('/api/properties/:id', authenticateToken, requireAdmin, requireDb, async (req, res) => {
    try {
        const id = req.params.id;
        const property = await Property.findById(id);
        if (!property) {
            return res.status(404).json({ success: false, error: 'Property not found' });
        }
        if (property.blockchain && property.blockchain.tokenId) {
            return res.status(409).json({ success: false, error: 'Cannot delete an on-chain property. Unlist/reset chain first.' });
        }
        await Property.findByIdAndDelete(id);
        return res.json({ success: true, message: 'Property deleted successfully' });
    } catch (e) {
        console.error('❌ delete property error:', e);
        res.status(500).json({ success: false, error: e.message || 'Failed to delete property' });
    }
});

// Helper to map address to user id
async function findUserByWallet(address) {
    if (!address) return null;
    try { return await User.findOne({ walletAddress: address.toLowerCase() }).select('_id'); } catch { return null; }
}

function networkNameFromId(id) {
    if (id === 1337) return 'Ganache 1337';
    if (id === 5777) return 'Ganache 5777';
    return `Network ${id}`;
}

// Record a transaction (client reports after on-chain success)
app.post('/api/trading/log', requireDb, async (req, res) => {
    try {
        const { txHash, type, propertyDbId, tokenId, shares, amountWei, perShareWei } = req.body || {};
        if (!txHash || !type) return res.status(400).json({ success: false, error: 'txHash and type are required' });
        if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) return res.status(400).json({ success: false, error: 'Invalid txHash' });

        // Pull tx + receipt
        if (!web3Service?.isConnected) return res.status(503).json({ success: false, error: 'Blockchain not initialized' });
        let { transaction, receipt, confirmations } = await web3Service.getTransaction(txHash);
        if (!transaction) return res.status(404).json({ success: false, error: 'Transaction not found on chain' });
        if (!receipt) {
            try { receipt = await web3Service.waitForTransaction(txHash, 1); confirmations = await web3Service.getConfirmations(receipt.blockNumber); } catch {}
        }

        const from = (transaction.from || '').toLowerCase();
        const to = (transaction.to || '').toLowerCase();
        const fromUser = await findUserByWallet(from);
        const toUser = await findUserByWallet(to);
        // Optional auth: if a token is present, associate to that user as a fallback
        let authUserId = undefined;
        try {
            const hdr = req.headers['authorization'];
            const tok = hdr && hdr.split(' ')[1];
            if (tok) { const u = jwt.verify(tok, JWT_SECRET); authUserId = u?.userId; }
        } catch {}
        const chainId = await web3Service.web3.eth.getChainId();
        const netId = await web3Service.web3.eth.net.getId();
        const record = {
            transactionHash: txHash,
            blockNumber: receipt?.blockNumber ?? 0,
            blockHash: receipt?.blockHash ?? '0x' + '0'.repeat(64),
            transactionIndex: receipt?.transactionIndex ?? 0,
            type,
            status: receipt?.status ? 'confirmed' : 'failed',
            from,
            to,
            fromUser: fromUser?._id || authUserId,
            toUser: toUser?._id || undefined,
            property: {
                propertyId: propertyDbId || undefined,
                tokenId: Number.isFinite(parseInt(tokenId, 10)) ? parseInt(tokenId, 10) : undefined,
                contractAddress: to || undefined
            },
            financials: {
                amount: amountWei ? amountWei.toString() : (transaction.value || '0'),
                amountInWei: amountWei ? amountWei.toString() : (transaction.value || '0'),
                shares: Number.isFinite(parseInt(shares, 10)) ? parseInt(shares, 10) : undefined,
                pricePerShare: perShareWei ? String(perShareWei) : undefined,
                platformFee: '0',
                gasUsed: receipt?.gasUsed ?? undefined,
                gasPrice: transaction.gasPrice ?? undefined,
                gasFee: receipt?.gasUsed && transaction.gasPrice ? (BigInt(receipt.gasUsed) * BigInt(transaction.gasPrice)).toString() : undefined
            },
            network: {
                chainId: Number(chainId),
                networkName: networkNameFromId(Number(netId))
            },
            metadata: {
                description: undefined,
                notes: undefined,
                eventLogs: (receipt?.logs || []).map(l => ({ address: l.address, topics: l.topics, data: l.data })),
                receiptStatus: !!receipt?.status,
                confirmations: confirmations || 0,
                timestamp: new Date()
            }
        };
        const upsert = await Transaction.updateOne(
            { transactionHash: txHash },
            { $setOnInsert: record },
            { upsert: true }
        );
        const existing = await Transaction.findOne({ transactionHash: txHash }).select('_id');
        res.json({ success: true, data: { id: existing?._id || null, upserted: !!upsert.upsertedCount } });
    } catch (e) {
        console.error('❌ trading/log error:', e);
        res.status(500).json({ success: false, error: e.message || 'Failed to log transaction' });
    }
});

// Current user transaction history
app.get('/api/users/transactions', authenticateToken, requireDb, async (req, res) => {
    try {
        const items = await Transaction.findByUser(req.user.userId);
        res.json({ success: true, count: items.length, transactions: items });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message || 'Failed to fetch transactions' });
    }
});

// Get database statistics
app.get('/api/admin/stats', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const totalUsers = await User.countDocuments();
        const totalProperties = await Property.countDocuments({ isActive: true });
        const totalValue = await Property.aggregate([
            { $match: { isActive: true } },
            { $group: { _id: null, total: { $sum: '$price' } } }
        ]);

        const recentUsers = await User.find()
            .sort({ createdAt: -1 })
            .limit(5)
            .select('username email role createdAt');

        const recentProperties = await Property.find({ isActive: true })
            .populate('owner', 'username')
            .sort({ createdAt: -1 })
            .limit(5);

        res.json({
            success: true,
            stats: {
                totalUsers,
                totalProperties,
                totalValue: totalValue[0]?.total || 0,
                recentUsers,
                recentProperties: recentProperties.map(property => ({
                    id: property._id,
                    title: property.title,
                    price: property.price,
                    category: property.category,
                    owner: property.owner,
                    createdAt: property.createdAt
                }))
            }
        });
    } catch (error) {
        console.error('❌ Admin stats error:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Admin: list transactions with pagination and optional filters
app.get('/api/admin/transactions', authenticateToken, requireAdmin, requireDb, async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page || '1', 10), 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit || '20', 10), 1), 100);
        const type = req.query.type ? String(req.query.type) : null;
        const status = req.query.status ? String(req.query.status) : null;
        const propertyId = req.query.propertyId ? String(req.query.propertyId) : null;
        const userId = req.query.userId ? String(req.query.userId) : null;

        const query = {};
        if (type) query.type = type;
        if (status) query.status = status;
        if (propertyId) query['property.propertyId'] = propertyId;
        if (userId) query.$or = [{ fromUser: userId }, { toUser: userId }];

        const skip = (page - 1) * limit;
        const [items, total] = await Promise.all([
            Transaction.find(query)
                .sort({ 'metadata.timestamp': -1 })
                .skip(skip)
                .limit(limit),
            Transaction.countDocuments(query)
        ]);
        res.json({ success: true, total, page, limit, transactions: items });
    } catch (e) {
        console.error('❌ admin transactions error:', e);
        res.status(500).json({ success: false, error: e.message || 'Failed to fetch transactions' });
    }
});

// Serve static files
app.use('/uploads', express.static(uploadsDir));

// Serve frontend files
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'NexusPlay.html'));
});

// Handle all other routes - serve frontend
app.get('*', (req, res) => {
    const requestedFile = req.path === '/' ? 'NexusPlay.html' : req.path.slice(1);
    const filePath = path.join(__dirname, requestedFile);
    
    // Check if file exists
    if (fs.existsSync(filePath)) {
        res.sendFile(filePath);
    } else {
        // If file doesn't exist, serve the main page
        res.sendFile(path.join(__dirname, 'NexusPlay.html'));
    }
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Server error:', error);
    
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ success: false, error: 'File too large. Maximum size is 5MB.' });
        }
    }
    
    res.status(500).json({ success: false, error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
    console.log(`\n🚀 NexusPlay Enhanced Server running on http://localhost:${PORT}`);
    console.log(`📱 Frontend available at: http://localhost:${PORT}`);
    console.log(`🔧 API endpoints available at: http://localhost:${PORT}/api`);
    console.log(`📊 Database: ${mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'}`);
    
    if (mongoose.connection.readyState === 1) {
        console.log(`\n✅ MongoDB Features Available:`);
        console.log(`   • User registration and authentication`);
        console.log(`   • Property storage and management`);
        console.log(`   • Admin dashboard with statistics`);
        console.log(`   • File uploads for property images`);
    }
});

module.exports = app;