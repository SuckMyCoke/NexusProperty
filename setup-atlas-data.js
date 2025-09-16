const mongoose = require('mongoose');
require('dotenv').config();

// Connect to MongoDB Atlas
const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✅ Connected to MongoDB Atlas successfully!');
    } catch (error) {
        console.error('❌ MongoDB Atlas connection failed:', error.message);
        process.exit(1);
    }
};

// User Schema
const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    walletAddress: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now }
});

// Property Schema
const propertySchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: { type: String, required: true },
    price: { type: Number, required: true },
    location: { type: String, required: true },
    category: { type: String, required: true },
    imageUrl: { type: String, default: '' },
    totalShares: { type: Number, default: 100 },
    availableShares: { type: Number, default: 100 },
    pricePerShare: { type: Number },
    isActive: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
    owner: { type: String, required: true }
});

const User = mongoose.model('User', userSchema);
const Property = mongoose.model('Property', propertySchema);

// Sample data
const sampleUsers = [
    {
        username: 'admin',
        email: 'admin@nexusplay.com',
        password: '$2b$12$LQv3c1yqBwEHxPrOKDrwHu6CXHK2iKPAJZQ5zLFJ8JQgYFgJ8r8yG', // password: admin123
        role: 'admin',
        walletAddress: '0x742d35Cc6bC8B12eC5C1F87BC8D5cE0B8a81F3f6'
    },
    {
        username: 'testuser',
        email: 'test@example.com',
        password: '$2b$12$LQv3c1yqBwEHxPrOKDrwHu6CXHK2iKPAJZQ5zLFJ8JQgYFgJ8r8yG', // password: password123
        role: 'user',
        walletAddress: '0x90F8bf6A479f320ead074411a4B0e7944Ea8c9C1'
    },
    {
        username: 'investor1',
        email: 'investor1@nexusplay.com',
        password: '$2b$12$LQv3c1yqBwEHxPrOKDrwHu6CXHK2iKPAJZQ5zLFJ8JQgYFgJ8r8yG', // password: password123
        role: 'user',
        walletAddress: '0xFFcf8FDEE72ac11b5c542428B35EEF5769C409f0'
    }
];

const sampleProperties = [
    {
        title: 'Luxury Downtown Apartment',
        description: 'Modern 3-bedroom apartment in the heart of downtown with stunning city views. Features include hardwood floors, granite countertops, and premium appliances.',
        price: 750000,
        location: 'Downtown, Metro City',
        category: 'Residential',
        imageUrl: '/img/property1.jpg',
        totalShares: 100,
        availableShares: 75,
        pricePerShare: 7500,
        owner: 'admin@nexusplay.com'
    },
    {
        title: 'Commercial Office Space',
        description: 'Prime commercial real estate in business district. Perfect for tech companies and startups. Includes parking spaces and modern amenities.',
        price: 1200000,
        location: 'Business District, Metro City',
        category: 'Commercial',
        imageUrl: '/img/property2.jpg',
        totalShares: 100,
        availableShares: 60,
        pricePerShare: 12000,
        owner: 'admin@nexusplay.com'
    },
    {
        title: 'Suburban Family Home',
        description: 'Beautiful 4-bedroom family home with large backyard, 2-car garage, and excellent school district. Perfect for growing families.',
        price: 450000,
        location: 'Greenwood Suburbs, Metro City',
        category: 'Residential',
        imageUrl: '/img/property3.jpg',
        totalShares: 100,
        availableShares: 90,
        pricePerShare: 4500,
        owner: 'admin@nexusplay.com'
    },
    {
        title: 'Retail Shopping Center',
        description: 'High-traffic retail location with multiple storefronts. Excellent investment opportunity with established tenant base.',
        price: 2500000,
        location: 'Shopping District, Metro City',
        category: 'Commercial',
        imageUrl: '/img/donggu.jpg',
        totalShares: 100,
        availableShares: 40,
        pricePerShare: 25000,
        owner: 'admin@nexusplay.com'
    },
    {
        title: 'Waterfront Condo',
        description: 'Stunning waterfront condominium with panoramic lake views. Resort-style amenities including pool, spa, and fitness center.',
        price: 850000,
        location: 'Lakefront, Metro City',
        category: 'Residential',
        imageUrl: '/img/tungfui.jpg',
        totalShares: 100,
        availableShares: 80,
        pricePerShare: 8500,
        owner: 'admin@nexusplay.com'
    },
    {
        title: 'Industrial Warehouse',
        description: 'Large industrial warehouse with loading docks and office space. Ideal for logistics and distribution companies.',
        price: 1800000,
        location: 'Industrial Zone, Metro City',
        category: 'Industrial',
        imageUrl: '/img/tungfui2.jpg',
        totalShares: 100,
        availableShares: 55,
        pricePerShare: 18000,
        owner: 'admin@nexusplay.com'
    }
];

const setupAtlasData = async () => {
    try {
        await connectDB();

        console.log('🧹 Clearing existing data...');
        await User.deleteMany({});
        await Property.deleteMany({});

        console.log('👥 Creating users...');
        const users = await User.insertMany(sampleUsers);
        console.log(`✅ Created ${users.length} users`);

        console.log('🏠 Creating properties...');
        const properties = await Property.insertMany(sampleProperties);
        console.log(`✅ Created ${properties.length} properties`);

        console.log('\n🎉 Atlas database setup completed successfully!');
        console.log('\n📊 Summary:');
        console.log(`   Users: ${users.length}`);
        console.log(`   Properties: ${properties.length}`);
        
        console.log('\n🔐 Login credentials:');
        console.log('   Admin: admin@nexusplay.com / admin123');
        console.log('   User: test@example.com / password123');
        console.log('   Investor: investor1@nexusplay.com / password123');

        console.log('\n🌐 Your app is now ready to use Atlas data!');
        console.log('   Start your server: npm start');
        console.log('   Visit: http://localhost:3000');

    } catch (error) {
        console.error('❌ Setup failed:', error.message);
    } finally {
        await mongoose.disconnect();
        console.log('\n✅ Disconnected from Atlas');
    }
};

// Run the setup
setupAtlasData();