# 🚀 NexusPlay dApp Startup Guide

This guide shows the essential steps to start up your NexusPlay Real Estate dApp.

## 📋 Prerequisites

Ensure you have:
- ✅ Node.js installed (v16 or higher)
- ✅ MongoDB installed and running (or MongoDB Atlas account)
- ✅ MetaMask browser extension installed

## 🔧 Step 1: Setup MongoDB Atlas Data

Since you're using MongoDB Atlas (cloud database), run this one-time setup:

```powershell
# Populate Atlas database with sample data
node setup-atlas-data.js
```

**Expected Output:**
```
✅ Connected to MongoDB Atlas successfully!
🧹 Clearing existing data...
👥 Creating users...
✅ Created 3 users
🏠 Creating properties...
✅ Created 6 properties
🎉 Atlas database setup completed successfully!
```

**Login credentials created:**
- **Admin**: `admin@nexusplay.com` / `admin123`
- **User**: `test@example.com` / `password123`
- **Investor**: `investor1@nexusplay.com` / `password123`

## ⛓️ Step 2: Start Ganache Blockchain

Open **first terminal** and run:
```powershell
npm run ganache
```

**Expected Output:**
```
ganache v7.9.2
Available Accounts
==================
(0) 0x90F8bf6A479f320ead074411a4B0e7944Ea8c9C1 (1000 ETH)
RPC Listening on 0.0.0.0:8545
```

⚠️ **Keep this terminal open**

## � Step 3: Compile and Deploy Smart Contracts

Open **second terminal** and run:
```powershell
# Compile smart contracts
npm run compile

# Deploy contracts to Ganache
npm run migrate
```

**Expected Output:**
```
Compiling your contracts...
✓ Compilation successful

Starting migrations...
✓ Migration successful
```

## 🖥️ Step 4: Start the dApp Server

In the **same second terminal**, run:
```powershell
npm start
```

**Expected Output:**
```
🚀 NexusPlay Server running on http://localhost:3000
✅ Connected to MongoDB successfully!
```

## 🦊 Step 5: Configure MetaMask

### Add Ganache Network to MetaMask:
1. Click network dropdown in MetaMask
2. Click "Add Network" → "Add a network manually"
3. Enter these details:
   ```
   Network Name: Ganache Local
   New RPC URL: http://localhost:8545
   Chain ID: 1337
   Currency Symbol: ETH
   ```
4. Click "Save"

### Import Ganache Account:
1. In MetaMask: Account icon → "Import Account"
2. Select "Private Key"
3. Enter: `0x4f3edf983ac636a65a842ce7c78d9aa706d3b113bce9c46f30d7d21715b23b1d`
4. You should see 1000 ETH balance

## 🌐 Step 6: Access the dApp

Visit: `http://localhost:3000`

✅ **Your NexusPlay dApp is now running!**

---

## � Quick Troubleshooting

### MongoDB Atlas Issues:
```powershell
# If setup fails, check your .env file
# Ensure MONGODB_URI is correctly set
# Verify network access in Atlas dashboard
# Confirm database user has read/write permissions

# Re-run setup if needed
node setup-atlas-data.js
```

### Port Conflicts:
```powershell
# Kill process on port 8545 (Ganache)
netstat -ano | findstr :8545
taskkill /PID <PID_NUMBER> /F

# Kill process on port 3000 (Server)
netstat -ano | findstr :3000
taskkill /PID <PID_NUMBER> /F
```

### Restart Everything:
1. Stop all terminals (Ctrl+C)
2. Start Ganache: `npm run ganache`
3. Deploy contracts: `npm run compile && npm run migrate`
4. Start server: `npm start`

---

## 🌐 **Running on Other Devices - Important Notes**

### 🔒 **Security & Environment Variables**

**⚠️ CRITICAL: Never share your `.env` file directly!**

**For each new device, create a new `.env` file with:**
```env
# Copy these from your original .env but UPDATE sensitive values
NODE_ENV=development
PORT=3000

# MongoDB Atlas - SAME connection string (shared database)
MONGODB_URI=mongodb+srv://samsonpangszf_db_user:oqbVVUUUYDT9NQE5@nexus.4ttaun9.mongodb.net/nexusplay_realestate?retryWrites=true&w=majority

# Security - CHANGE these for production
JWT_SECRET=your_jwt_secret_here_change_in_production
BCRYPT_ROUNDS=12

# Blockchain - SAME for development
GANACHE_URL=http://127.0.0.1:8545
GANACHE_NETWORK_ID=5777

# Wallet - DIFFERENT private keys for each device
MNEMONIC=abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about
PRIVATE_KEY=your_private_key_here

# Admin - SAME admin address
ADMIN_ADDRESS=0x742d35Cc6bC8B12eC5C1F87BC8D5cE0B8a81F3f6
```

### 📱 **Device-Specific Setup**

#### **On Windows (Other PCs):**
1. **Install Prerequisites**:
   ```powershell
   # Install Node.js (v16+)
   winget install OpenJS.NodeJS
   
   # Verify installation
   node --version
   npm --version
   ```

2. **Clone/Copy Project**:
   ```powershell
   # If using Git
   git clone <your-repo-url>
   
   # Or copy project folder manually
   ```

3. **Install Dependencies**:
   ```powershell
   npm install
   ```

#### **On Mac:**
1. **Install Prerequisites**:
   ```bash
   # Install Node.js using Homebrew
   brew install node
   
   # Or download from nodejs.org
   ```

2. **Setup Project**:
   ```bash
   # Same commands work
   npm install
   npm run ganache
   npm start
   ```

#### **On Linux (Ubuntu/Debian):**
1. **Install Prerequisites**:
   ```bash
   # Update package list
   sudo apt update
   
   # Install Node.js
   curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

2. **Setup Project**:
   ```bash
   npm install
   npm run ganache
   npm start
   ```

### 🌍 **Network Access Considerations**

#### **Local Network Access:**
To allow other devices on your network to access the dApp:

```javascript
// Update enhanced-server.js to allow external connections
// Change the server listen line to:
app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on http://0.0.0.0:${PORT}`);
});
```

#### **Access from Other Devices on Same Network:**
- **Find your IP address**:
  ```powershell
  # Windows
  ipconfig | findstr IPv4
  
  # Mac/Linux  
  ifconfig | grep inet
  ```
- **Access via**: `http://YOUR_IP_ADDRESS:3000`
- **Example**: `http://192.168.1.100:3000`

### ⛓️ **Blockchain Network Considerations**

#### **Shared Ganache (Same Network):**
```powershell
# On main development machine, run Ganache with network access
npm run ganache -- --host 0.0.0.0

# On other devices, update .env:
GANACHE_URL=http://MAIN_MACHINE_IP:8545
```

#### **Individual Ganache per Device:**
- Each device runs its own Ganache
- Contracts need to be deployed on each Ganache instance
- Different blockchain states (not connected)

### 📂 **File Structure Requirements**

**Ensure these exist on every device:**
```
Project_Root/
├── .env (device-specific)
├── package.json
├── enhanced-server.js
├── contracts/
├── migrations/
├── css/
├── js/
├── img/
└── uploads/ (will be created)
```

### 🔧 **Common Setup Issues**

#### **Port Conflicts:**
```powershell
# Check if ports are in use
netstat -ano | findstr :3000
netstat -ano | findstr :8545

# Kill processes if needed
taskkill /PID <PID_NUMBER> /F
```

#### **Permission Issues (Linux/Mac):**
```bash
# Fix npm permissions
sudo chown -R $(whoami) ~/.npm
sudo chown -R $(whoami) /usr/local/lib/node_modules
```

#### **Firewall Settings:**
- **Windows**: Allow Node.js through Windows Firewall
- **Mac**: System Preferences → Security → Firewall → Allow incoming connections
- **Linux**: Configure ufw if needed

### ✅ **Device Setup Checklist**

**Before running on new device:**
- [ ] Node.js (v16+) installed
- [ ] Project files copied/cloned
- [ ] `.env` file created (device-specific)
- [ ] Dependencies installed (`npm install`)
- [ ] Uploads directory exists
- [ ] Ports 3000 & 8545 available
- [ ] MetaMask installed (for testing)
- [ ] Firewall configured if needed

**To verify setup:**
- [ ] `npm run compile` works
- [ ] `npm run ganache` starts blockchain
- [ ] `npm start` launches server
- [ ] Can access `http://localhost:3000`
- [ ] MongoDB Atlas connection works
- [ ] Can login with test credentials

### 🚀 **Quick Setup for Team Members**

**Send this to teammates:**

1. **Install Node.js**: https://nodejs.org/
2. **Get project files** (via Git or file sharing)
3. **Create `.env` file** (I'll send you the template separately)
4. **Run setup**:
   ```powershell
   npm install
   npm run compile
   npm run ganache    # (in first terminal)
   npm start          # (in second terminal)
   ```
5. **Install MetaMask** and import test account
6. **Visit**: `http://localhost:3000`

**Login credentials:**
- Admin: `admin@nexusplay.com` / `admin123`
- User: `test@example.com` / `password123`

---

**🎯 Your NexusPlay dApp is ready for multi-device development!**