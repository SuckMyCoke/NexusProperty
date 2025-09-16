# 🌐 NexusPlay Multi-Device Deployment Guide

## 🎯 Quick Setup for New Team Members

### 📋 Prerequisites
- **Node.js v16+**: https://nodejs.org/
- **MetaMask Browser Extension**: https://metamask.io/
- **Git** (optional): https://git-scm.com/

### 🚀 Quick Start (5 minutes)

1. **Get the project files**
2. **Run the setup script**:
   ```bash
   node setup-device.js
   ```
3. **Create `.env` file** from template:
   ```bash
   cp .env.template .env
   # Edit .env with your specific settings
   ```
4. **Start the application**:
   ```bash
   # Terminal 1: Start blockchain
   npm run ganache
   
   # Terminal 2: Deploy contracts and start server
   npm run migrate
   npm start
   ```
5. **Access the app**: http://localhost:3000

## 🔐 Login Credentials
- **Admin**: `admin@nexusplay.com` / `admin123`
- **User**: `test@example.com` / `password123`
- **Investor**: `investor1@nexusplay.com` / `password123`

---

## 📱 Platform-Specific Instructions

### Windows
```powershell
# Check Node.js installation
node --version
npm --version

# Install dependencies
npm install

# Run setup check
node setup-device.js
```

### macOS
```bash
# Install Node.js via Homebrew (if not installed)
brew install node

# Setup project
npm install
node setup-device.js
```

### Linux (Ubuntu/Debian)
```bash
# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Setup project
npm install
node setup-device.js
```

---

## 🌍 Network Configuration Options

### Option 1: Individual Development (Recommended)
Each developer runs their own:
- ✅ Ganache blockchain (localhost:8545)
- ✅ dApp server (localhost:3000)
- ✅ Shared MongoDB Atlas database

**Pros**: Independent development, no conflicts
**Cons**: Different blockchain states

### Option 2: Shared Blockchain Network
One main machine runs Ganache for the team:

**Main machine** (runs shared Ganache):
```bash
npm run ganache -- --host 0.0.0.0
```

**Other machines** (connect to shared Ganache):
```env
# In .env file
GANACHE_URL=http://MAIN_MACHINE_IP:8545
```

**Pros**: Shared blockchain state
**Cons**: Dependency on main machine

### Option 3: Local Network Access
Allow other devices to access your dApp:

**Update server configuration**:
```javascript
// In enhanced-server.js
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
});
```

**Find your IP address**:
```bash
# Windows
ipconfig | findstr IPv4

# Mac/Linux
ifconfig | grep inet
```

**Access from other devices**: `http://YOUR_IP:3000`

---

## 🔧 Troubleshooting Common Issues

### Port Already in Use
```bash
# Find process using port
netstat -ano | findstr :3000
netstat -ano | findstr :8545

# Kill process (Windows)
taskkill /PID <PID_NUMBER> /F

# Kill process (Mac/Linux)
sudo kill -9 <PID_NUMBER>
```

### MongoDB Connection Issues
- ✅ Check `.env` file has correct MONGODB_URI
- ✅ Verify internet connection
- ✅ Confirm MongoDB Atlas network access settings
- ✅ Test connection: `node verify-atlas.js`

### Compilation Errors
```bash
# Install missing dependencies
npm install @openzeppelin/contracts

# Clean and reinstall
rm -rf node_modules package-lock.json
npm install
```

### MetaMask Connection Issues
- ✅ Ensure MetaMask is unlocked
- ✅ Check network settings (Ganache Local, Chain ID: 1337)
- ✅ Import test account with private key:
  `0x4f3edf983ac636a65a842ce7c78d9aa706d3b113bce9c46f30d7d21715b23b1d`

---

## 🔒 Security Best Practices

### Development Environment
- ✅ Use provided test credentials
- ✅ Keep `.env` file in `.gitignore`
- ✅ Use test private keys only
- ✅ Enable firewall if exposing services

### Production Environment
- ❗ Change all default passwords
- ❗ Use environment variables (not `.env` files)
- ❗ Generate new JWT secrets
- ❗ Use HTTPS with SSL certificates
- ❗ Restrict database access by IP
- ❗ Use real wallet addresses

---

## 📊 Project Structure Overview

```
NexusPlay/
├── 📁 contracts/           # Smart contracts
├── 📁 migrations/          # Deployment scripts
├── 📁 css/                # Frontend styles
├── 📁 js/                 # Frontend JavaScript
├── 📁 img/                # Static images
├── 📁 uploads/            # User uploaded files
├── 📄 .env                # Environment variables (create from template)
├── 📄 .env.template       # Template for environment setup
├── 📄 enhanced-server.js  # Main server file
├── 📄 package.json        # Dependencies and scripts
├── 📄 truffle-config.js   # Blockchain configuration
└── 📄 setup-device.js     # Device setup script
```

---

## 🚀 Available npm Scripts

```bash
# Development
npm start              # Start the server
npm run dev            # Start with auto-reload
npm run ganache        # Start local blockchain

# Smart Contracts
npm run compile        # Compile contracts
npm run migrate        # Deploy contracts
npm run test           # Run contract tests

# Database
node setup-atlas-data.js   # Populate Atlas with sample data
node verify-atlas.js       # Verify Atlas connection

# Setup
node setup-device.js       # Check device setup
```

---

## 🆘 Getting Help

1. **Check the logs**: Look for error messages in terminal
2. **Verify prerequisites**: Run `node setup-device.js`
3. **Test connections**: Run `node verify-atlas.js`
4. **Check the guide**: See `COMPLETE_TESTING_GUIDE.md`
5. **Common issues**: Most problems are port conflicts or missing `.env` file

---

## 📞 Team Setup Checklist

**Project Lead (One-time setup):**
- [ ] Set up MongoDB Atlas cluster
- [ ] Share `.env.template` with team
- [ ] Provide login credentials
- [ ] Share project repository/files

**Team Members (Each device):**
- [ ] Install Node.js v16+
- [ ] Get project files
- [ ] Create `.env` from template
- [ ] Run `node setup-device.js`
- [ ] Install MetaMask
- [ ] Test login with provided credentials

**Ready for Development!** 🎉