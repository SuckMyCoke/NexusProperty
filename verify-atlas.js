const mongoose = require('mongoose');
require('dotenv').config();

// Simple verification script
const verifyAtlasConnection = async () => {
    try {
        console.log('🔗 Connecting to MongoDB Atlas...');
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✅ Connected successfully!');

        // Check collections
        const collections = await mongoose.connection.db.listCollections().toArray();
        console.log('\n📊 Collections found:');
        
        for (const collection of collections) {
            const count = await mongoose.connection.db.collection(collection.name).countDocuments();
            console.log(`   - ${collection.name}: ${count} documents`);
        }

        console.log('\n🎯 Your app will now pull all data from MongoDB Atlas!');
        
    } catch (error) {
        console.error('❌ Connection failed:', error.message);
        console.log('💡 Check your MONGODB_URI in .env file');
    } finally {
        await mongoose.disconnect();
        console.log('\n✅ Disconnected from Atlas');
    }
};

verifyAtlasConnection();