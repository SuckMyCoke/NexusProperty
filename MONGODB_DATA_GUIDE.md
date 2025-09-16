# 📊 MongoDB Data Storage Guide - NexusPlay dApp

## ✅ **YES! Your Data IS Stored in MongoDB**

With the enhanced server (`enhanced-server.js`), all your data is now stored in MongoDB:

### 🗄️ **What Gets Stored:**

#### **User Registration** → MongoDB `users` collection
When you register a new account, it stores:
```javascript
{
  _id: ObjectId("..."),
  username: "your_username",
  email: "your@email.com", 
  password: "hashed_password",
  walletAddress: "0x...", // if connected with MetaMask
  role: "user" or "admin",
  profile: {
    firstName: "...",
    lastName: "...",
    phone: "..."
  },
  createdAt: "2025-09-14T...",
  lastLogin: "2025-09-14T..."
}
```

#### **Property Creation** → MongoDB `properties` collection
When admin adds new properties, it stores:
```javascript
{
  _id: ObjectId("..."),
  title: "Luxury Apartment",
  description: "Beautiful property...",
  price: 500000,
  category: "Residential",
  location: {
    address: "123 Main St",
    city: "New York",
    state: "NY",
    zipCode: "10001"
  },
  images: ["uploads/image1.jpg", "uploads/image2.jpg"],
  features: {
    bedrooms: 3,
    bathrooms: 2,
    squareFeet: 1200,
    yearBuilt: 2020
  },
  blockchain: {
    contractAddress: "0x...",
    tokenId: "123",
    totalShares: 1000
  },
  owner: ObjectId("..."), // References user who created it
  tags: ["luxury", "downtown"],
  createdAt: "2025-09-14T...",
  updatedAt: "2025-09-14T..."
}
```

## 🚀 **How to Test Data Storage:**

### **Start Enhanced Server**
```powershell
npm start
```
**This now uses `enhanced-server.js` with full MongoDB integration!**

### **Test User Registration**
1. Go to: `http://localhost:3000/signup.html`
2. Register a new user
3. ✅ **Data saved to MongoDB users collection**

### **Test Property Creation**
1. Login as admin user
2. Go to: `http://localhost:3000/admin.html`
3. Create a new property
4. ✅ **Data saved to MongoDB properties collection**

## 👀 **How to View Your MongoDB Data:**

### **Option 1: MongoDB Compass (GUI Tool)**
1. **Download**: https://www.mongodb.com/products/compass
2. **Install** MongoDB Compass
3. **Connect** to: `mongodb://localhost:27017`
4. **Browse Database**: `nexusplay_realestate`
5. **View Collections**:
   - `users` - All registered users
   - `properties` - All created properties

### **Option 2: MongoDB Shell (Command Line)**
```powershell
# Connect to MongoDB shell
mongo

# Switch to your database
use nexusplay_realestate

# View all users
db.users.find().pretty()

# View all properties  
db.properties.find().pretty()

# Count users
db.users.countDocuments()

# Count properties
db.properties.countDocuments()

# Find users by role
db.users.find({"role": "admin"}).pretty()

# Find properties by category
db.properties.find({"category": "Residential"}).pretty()
```

### **Option 3: API Endpoints (Browser/Postman)**
```
# Health check with database info
GET http://localhost:3000/api/health

# Get all properties (returns from MongoDB)
GET http://localhost:3000/api/properties

# Admin stats (requires admin login)
GET http://localhost:3000/api/admin/stats
Headers: Authorization: Bearer YOUR_JWT_TOKEN
```

### **Option 4: VS Code MongoDB Extension**
1. Install "MongoDB for VS Code" extension
2. Connect to: `mongodb://localhost:27017`
3. Browse `nexusplay_realestate` database
4. View collections directly in VS Code

## 📈 **Database Structure:**

### **Database Name**: `nexusplay_realestate`

### **Collections Created Automatically:**
- **`users`** - User accounts and profiles
- **`properties`** - Property listings and details

### **Sample Data After Testing:**
```
nexusplay_realestate/
├── users/
│   ├── { username: "testuser", email: "test@example.com", role: "user" }
│   ├── { username: "admin", email: "admin@nexus.com", role: "admin" }
│   └── { username: "john_doe", walletAddress: "0x123...", role: "user" }
├── properties/
│   ├── { title: "Downtown Apartment", price: 300000, category: "Residential" }
│   ├── { title: "Office Building", price: 1200000, category: "Commercial" }
│   └── { title: "Luxury Villa", price: 800000, category: "Luxury" }
```

## 🔍 **Real-Time Data Verification:**

### **Check Server Logs**
Watch your terminal for confirmation messages:
```
📝 User registration attempt: testuser test@example.com
✅ User created successfully: testuser

🏠 Creating new property: Downtown Apartment
✅ Property created successfully: Downtown Apartment

📊 Found 5 properties
```

### **Test API Responses**
```javascript
// In browser console at http://localhost:3000
fetch('/api/health')
  .then(r => r.json())
  .then(data => console.log(data));
  
// Should show:
{
  "status": "OK",
  "mongodb": "Connected", 
  "database": "nexusplay_realestate",
  "collections": ["users", "properties"]
}
```

## 🎯 **Verification Checklist:**

- [ ] Enhanced server running (`npm start`)
- [ ] Register new user → Check user appears in database
- [ ] Admin creates property → Check property appears in database  
- [ ] Login with created user → Authentication works from database
- [ ] Browse properties → Data loads from database
- [ ] Use MongoDB Compass/Shell to view raw data

## 📊 **MongoDB Connection Details:**

- **Host**: `localhost`
- **Port**: `27017`
- **Database**: `nexusplay_realestate`
- **Connection String**: `mongodb://localhost:27017/nexusplay_realestate`

## 🎉 **Summary:**

**YES, your data is fully stored in MongoDB!** 

- ✅ **User registrations** → Saved to `users` collection
- ✅ **Property creations** → Saved to `properties` collection  
- ✅ **Authentication** → Validated against database
- ✅ **All CRUD operations** → Persist in MongoDB
- ✅ **File uploads** → Images saved to `uploads` folder, paths in database

Your NexusPlay dApp now has **complete database integration** with persistent data storage!