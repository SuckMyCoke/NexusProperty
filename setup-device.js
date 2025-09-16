const fs = require('fs');
const { execSync } = require('child_process');
const path = require('path');

console.log('🚀 Setting up NexusPlay on new device...\n');

// Check Node.js version
try {
    const nodeVersion = execSync('node --version', { encoding: 'utf8' });
    console.log(`✅ Node.js version: ${nodeVersion.trim()}`);
    
    const major = parseInt(nodeVersion.slice(1).split('.')[0]);
    if (major < 16) {
        console.log('⚠️  Warning: Node.js v16+ recommended');
    }
} catch (error) {
    console.log('❌ Node.js not found. Please install Node.js first.');
    console.log('   Download from: https://nodejs.org/');
    process.exit(1);
}

// Check npm version
try {
    const npmVersion = execSync('npm --version', { encoding: 'utf8' });
    console.log(`✅ npm version: ${npmVersion.trim()}`);
} catch (error) {
    console.log('❌ npm not found. Please install npm.');
    process.exit(1);
}

// Create uploads directory
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    console.log('✅ Created uploads directory');
} else {
    console.log('✅ Uploads directory exists');
}

// Check .env file
if (!fs.existsSync('.env')) {
    console.log('⚠️  .env file not found.');
    console.log('   Please create .env file with your MongoDB Atlas connection.');
    console.log('   See COMPLETE_TESTING_GUIDE.md for template.');
} else {
    console.log('✅ .env file found');
}

// Check package.json
if (!fs.existsSync('package.json')) {
    console.log('❌ package.json not found. Are you in the correct directory?');
    process.exit(1);
} else {
    console.log('✅ package.json found');
}

// Install dependencies
console.log('\n📦 Installing dependencies...');
try {
    execSync('npm install', { stdio: 'inherit' });
    console.log('✅ Dependencies installed successfully');
} catch (error) {
    console.log('❌ Failed to install dependencies');
    console.log('   Try running: npm install --force');
    process.exit(1);
}

// Check critical files
const criticalFiles = [
    'enhanced-server.js',
    'truffle-config.js',
    'contracts/FractionalToken.sol',
    'contracts/PropertyManager.sol',
    'migrations/1_initial_migration.js',
    'migrations/2_deploy_contracts.js'
];

console.log('\n🔍 Checking critical files...');
let missingFiles = [];

for (const file of criticalFiles) {
    if (fs.existsSync(file)) {
        console.log(`✅ ${file}`);
    } else {
        console.log(`❌ ${file} - MISSING`);
        missingFiles.push(file);
    }
}

if (missingFiles.length > 0) {
    console.log('\n⚠️  Some critical files are missing. Please ensure you have the complete project.');
}

// Test compilation
console.log('\n🔧 Testing smart contract compilation...');
try {
    execSync('npm run compile', { stdio: 'inherit' });
    console.log('✅ Smart contracts compiled successfully');
} catch (error) {
    console.log('❌ Compilation failed. Check for missing OpenZeppelin dependencies.');
    console.log('   Try running: npm install @openzeppelin/contracts');
}

console.log('\n🎉 Setup complete!');
console.log('\n📝 Next steps:');
console.log('1. Ensure .env file is configured with MongoDB Atlas connection');
console.log('2. Run: npm run ganache    (in first terminal)');
console.log('3. Run: npm run migrate    (in second terminal)');
console.log('4. Run: npm start          (in same second terminal)');
console.log('5. Visit: http://localhost:3000');
console.log('\n🔐 Test login credentials:');
console.log('   Admin: admin@nexusplay.com / admin123');
console.log('   User: test@example.com / password123');

// Display device-specific notes
const platform = process.platform;
console.log(`\n💻 Platform detected: ${platform}`);

if (platform === 'win32') {
    console.log('📝 Windows-specific notes:');
    console.log('   - Use PowerShell or Command Prompt');
    console.log('   - Allow Node.js through Windows Firewall if needed');
} else if (platform === 'darwin') {
    console.log('📝 macOS-specific notes:');
    console.log('   - Use Terminal app');
    console.log('   - May need to allow incoming connections in System Preferences');
} else if (platform === 'linux') {
    console.log('📝 Linux-specific notes:');
    console.log('   - May need to configure ufw firewall');
    console.log('   - Check npm permissions if installation issues occur');
}

console.log('\n🆘 Need help? Check COMPLETE_TESTING_GUIDE.md for detailed instructions.');