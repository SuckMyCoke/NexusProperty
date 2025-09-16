# 📍 NexusPlay Data Source Locations Guide

## 🗄️ **MongoDB Database Path & Location**

### **Database Connection Details**
- **Database Name**: `nexusplay_realestate`
- **Host**: `localhost`
- **Port**: `27017`
- **Full Connection String**: `mongodb://localhost:27017/nexusplay_realestate`

### **Physical Database Files Location**
MongoDB stores data files on your Windows system at:

```
Default Path: C:\Program Files\MongoDB\Server\8.0\data\
```

**Specific files for your database:**
```
C:\Program Files\MongoDB\Server\8.0\data\
├── nexusplay_realestate\
│   ├── collection-0.wt          # users collection
│   ├── collection-1.wt          # properties collection  
│   ├── index-*.wt               # database indexes
│   └── storage.bson             # metadata
```

### **Alternative Data Paths** (if custom installation)
```
# Custom installation paths
C:\MongoDB\data\db\
C:\data\db\
%USERPROFILE%\data\db\
```

## 🔍 **How to Access Your Data**

### **Method 1: MongoDB Shell (Command Line)**
```bash
# Connect to MongoDB
mongosh

# Switch to your database
use nexusplay_realestate

# List all collections
show collections

# View users data
db.users.find().pretty()

# View properties data
db.properties.find().pretty()

# Count records
db.users.countDocuments()
db.properties.countDocuments()
```

### **Method 2: MongoDB Compass (GUI)**
1. **Download**: https://www.mongodb.com/products/compass
2. **Connect to**: `mongodb://localhost:27017`
3. **Navigate to**: `nexusplay_realestate` database
4. **View Collections**:
   - `users` - All user accounts
   - `properties` - All property listings

### **Method 3: VS Code Extension**
1. **Install**: "MongoDB for VS Code" extension
2. **Add Connection**: `mongodb://localhost:27017`
3. **Browse**: `nexusplay_realestate` database
4. **Query Data**: Directly in VS Code

### **Method 4: API Endpoints**
Your enhanced server provides direct access:
```
# Database health and info
GET http://localhost:3000/api/health

# All properties from database
GET http://localhost:3000/api/properties

# Admin statistics (requires login)
GET http://localhost:3000/api/admin/stats
```

## 📊 **Data Structure in MongoDB**

### **Collections (Tables)**
```
nexusplay_realestate/
├── users/           # User accounts and profiles
└── properties/      # Property listings and details
```

### **Sample Data Paths**
```javascript
// Users Collection
nexusplay_realestate.users
{
  _id: ObjectId("..."),
  username: "testuser",
  email: "test@example.com",
  password: "hashed_password",
  role: "user",
  createdAt: "2025-09-14T..."
}

// Properties Collection  
nexusplay_realestate.properties
{
  _id: ObjectId("..."),
  title: "Luxury Apartment",
  description: "Beautiful property...",
  price: 500000,
  category: "Residential",
  location: { address: "123 Main St", city: "New York" },
  images: ["uploads/image1.jpg"],
  owner: ObjectId("..."),
  createdAt: "2025-09-14T..."
}
```

## 🔧 **Configuration Files**

### **MongoDB Configuration**
```
# MongoDB config file location
C:\Program Files\MongoDB\Server\8.0\bin\mongod.cfg

# Key settings
storage:
  dbPath: C:\Program Files\MongoDB\Server\8.0\data
net:
  port: 27017
  bindIp: 127.0.0.1
```

### **NexusPlay App Configuration**
```javascript
// In your enhanced-server.js
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/nexusplay_realestate';

// Environment file (.env)
MONGODB_URI=mongodb://localhost:27017/nexusplay_realestate
```

## 📁 **File System Paths**

### **Application Files**
```
Your Project Root:
C:\Users\Zhan\Downloads\Blockchain_frontend\NexusPlay RIS1G3\Nexus\

Key Files:
├── enhanced-server.js       # Server with MongoDB integration
├── .env                     # Environment configuration
├── uploads/                 # Property images storage
└── backend/models/          # Database schema definitions
    ├── User.js              # User model
    └── Property.js          # Property model
```

### **Uploaded Files Path**
```
Property Images Storage:
C:\Users\Zhan\Downloads\Blockchain_frontend\NexusPlay RIS1G3\Nexus\uploads\

Example files:
├── property-image-1726327890123-456789.jpg
├── property-image-1726327891234-567890.png
└── avatar-1726327892345-678901.jpg
```

## 🔍 **Quick Commands to Find Your Data**

### **Find MongoDB Data Directory**
```powershell
# Check MongoDB service
Get-Service -Name MongoDB

# Find MongoDB installation path
Get-WmiObject -Query "SELECT * FROM Win32_Service WHERE Name='MongoDB'" | Select-Object PathName

# Alternative: Check registry
reg query "HKLM\SOFTWARE\MongoDB" /s
```

### **Check Database Size**
```javascript
// In MongoDB shell
use nexusplay_realestate
db.stats()
db.users.stats()
db.properties.stats()
```

### **Export Your Data**
```bash
# Export entire database
mongodump --db nexusplay_realestate --out C:\backup\

# Export specific collection
mongoexport --db nexusplay_realestate --collection users --out users.json
mongoexport --db nexusplay_realestate --collection properties --out properties.json
```

## 📊 **Data Access Summary**

| **Access Method** | **Path/URL** | **Use Case** |
|------------------|-------------|-------------|
| **MongoDB Shell** | `mongosh → use nexusplay_realestate` | Raw data queries |
| **MongoDB Compass** | `mongodb://localhost:27017` | Visual data browsing |
| **API Endpoints** | `http://localhost:3000/api/...` | Application access |
| **Physical Files** | `C:\Program Files\MongoDB\Server\8.0\data\` | System-level access |
| **VS Code Extension** | MongoDB connection in VS Code | Development access |

## 🎯 **Your Data is Located At:**

1. **Database**: `nexusplay_realestate` on MongoDB port 27017
2. **Physical Files**: `C:\Program Files\MongoDB\Server\8.0\data\`
3. **API Access**: `http://localhost:3000/api/` endpoints
4. **Uploaded Images**: `C:\Users\Zhan\Downloads\...\Nexus\uploads\`

**🔍 To view your data right now:**
1. Use MongoDB Compass at `mongodb://localhost:27017`
2. Or visit `http://localhost:3000/api/health` to see database status
3. Or use `mongosh` commands shown above