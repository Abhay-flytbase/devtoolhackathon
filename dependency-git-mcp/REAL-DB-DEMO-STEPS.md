# 🎪 Real Database Demo Steps - DependencyGit MCP

## 🚀 Step 1: Setup Real Databases (2 minutes)

```bash
# Start Neo4j + MongoDB with Docker
./setup-demo.sh
```

**Expected Output:**
```
🚀 Setting up DependencyGit MCP Demo Environment
📊 Starting Neo4j and MongoDB...
⏳ Waiting for databases to initialize...
🔧 Building project...
📚 Initializing demo data...
✅ Neo4j is running
✅ MongoDB is running
🎉 Demo Environment Setup Complete!
```

## 🧪 Step 2: Test Database Connections

```bash
# Verify connections are working
node test-db-connection.js
```

**Expected Output:**
```
🔌 Testing Database Connections

📊 Testing Neo4j connection...
✅ Neo4j connected successfully!
   📈 Total commits: 25
   📁 Total files: 15

📚 Testing MongoDB connection...
✅ MongoDB connected successfully!
   📈 Total commits: 25
   🔍 Total dependencies: 30
   📊 Risk distribution: { HIGH: 3, MEDIUM: 8, LOW: 14 }

🎉 All database connections successful!
✅ Ready to run: node test-bug-archaeology.js
```

## 🎪 Step 3: Magic Moment 1 - Bug Archaeology (30 seconds)

```bash
# Real bug archaeology with real databases
node test-bug-archaeology.js
```

**Expected Output:**
```
🔍 Testing Bug Archaeology Features - "The Authentication Bug Hunt"

🔌 Connecting to real databases...
✅ Connected to real Neo4j + MongoDB databases

📋 Demo Scenario: "Users can't login after yesterday's updates"

🔍 Step 1: Finding the bug origin with dep_blame...
✅ Bug Origin Found:
   📝 Commit: b2c3d4e5 - Add JWT secret rotation for enhanced security
   👤 Author: claude
   📅 Date: 24/9/2025
   ⚠️ Risk Level: HIGH
   🎯 Likely Cause: JWT secret rotation logic is invalidating active user sessions
   🔗 Affected Systems: /api/auth/validate, /api/users/profile, /api/dashboard/metrics...

🔍 Step 2: Analyzing fix impact with dep_impact...
✅ Impact Analysis:
   ⚠️ Risk Level: CRITICAL
   🎯 Affected Systems: 12 endpoints/services
   🚨 Danger Zones: 11 components

🎉 Bug Archaeology Test Completed Successfully!
🔌 Closing database connections...
✅ Database connections closed
```

## 🌊 Step 4: Magic Moment 2 - External Project Analysis (1 minute)

```bash
# Analyze any external project and populate real databases
node analyze-external-project.js ../your-react-app

# Or analyze current project
node analyze-external-project.js ./
```

**Expected Output:**
```
🔍 Analyzing External Project: ./

🔌 Connecting to real databases...
✅ Connected to real Neo4j + MongoDB databases
📚 Extracting Git history...
✅ Found 15 commits
🔍 Scanning for invisible dependencies...
✅ Found 30 invisible dependencies
📝 Creating dependency commits...
💾 Populating databases...
📊 Creating project dependency graph in Neo4j

🎉 External Project Analysis Complete!
📊 Analysis Summary:
   📚 Commits processed: 15
   🔍 Dependencies found: 30
   📊 Risk level: MEDIUM
   🎯 Critical files: src/auth/auth.js, src/api/users.js, src/database/queries.js
```

## 🔬 Step 5: Comprehensive Test Suite (2 minutes)

```bash
# Run full test suite with real databases
node test-scenarios.js
```

**Expected Output:**
```
🧪 DependencyGit MCP - Comprehensive Test Suite

🔌 Connecting to real databases...
✅ Connected to real Neo4j + MongoDB databases

🔍 TEST 1: Invisible Dependency Discovery
==================================================
✅ Found 30 invisible dependencies:
   📊 api_call: 7 dependencies
   📊 db_query: 13 dependencies
   📊 rmq_publish: 7 dependencies
   📊 env_var: 3 dependencies

📋 Sample Dependencies:
   🎯 src/auth/auth.js → /api/auth/validate (95% confidence)
   🎯 src/api/users.js → users.findOne() (90% confidence)
   ...

🔍 TEST 2: Git-like Command Interface
==================================================
📊 Testing dep_status...
   📍 Current Head: b2c3d4e5-jwt-rotation
   🔍 Detected Dependencies: 30
   ⚠️ Health: MEDIUM risk level

🎉 All Tests Completed Successfully!
🔌 Closing database connections...
✅ Database connections closed
```

## 🤖 Step 6: Magic Moment 3 - Claude Integration (1 minute)

```bash
# Start MCP server for Claude integration
npm start
```

Then in Claude (if available), use these tools:
- `dep_blame("auth.js", {"line": 45})` - Find bug origin
- `dep_impact(["auth.js", "middleware.js"], "Fix JWT rotation")` - Preview impact
- `discover_invisible_deps("./src")` - Find hidden dependencies

## 🌐 Step 7: Live Database Inspection (30 seconds)

**Neo4j Browser:** http://localhost:7474
- Username: `neo4j`
- Password: `hackathon2024`

**Query to run:**
```cypher
MATCH (c:Commit)-[:AFFECTS]->(f:File)
RETURN c.message, f.path
LIMIT 10
```

**MongoDB Express:** http://localhost:8081
- Username: `admin`
- Password: `hackathon2024`

**Collections to inspect:**
- `commits` - View all dependency commits
- `invisibleDeps` - View detected dependencies

## 🎯 What Judges Will See

### Real Infrastructure
- ✅ **Neo4j Graph Database** with dependency relationships
- ✅ **MongoDB Document Store** with commit history
- ✅ **Live web interfaces** for database inspection
- ✅ **Real data** from external project analysis

### Technical Sophistication
- ✅ **Dual-database architecture** for different data types
- ✅ **Graph relationships** showing dependency connections
- ✅ **Time-series analysis** of dependency changes
- ✅ **Risk assessment algorithms** with real data

### Magic Moments
- ✅ **30-second bug archaeology** from problem to root cause
- ✅ **External project analysis** works on any codebase
- ✅ **Claude integration** with real MCP tools

## 🛡️ Troubleshooting

### If Databases Don't Start:
```bash
# Check Docker status
docker ps

# Restart containers
docker-compose down
docker-compose up -d

# Wait and test
sleep 15
node test-db-connection.js
```

### If Connection Fails:
```bash
# Check connection details
node test-db-connection.js

# View Docker logs
docker logs dependency-git-neo4j
docker logs dependency-git-mongodb
```

### If Data is Missing:
```bash
# Reinitialize data
node init-scripts/init-demo-data.js

# Or run full setup again
./setup-demo.sh
```

## 🏆 Demo Success Criteria

✅ **Real databases running** with live web access
✅ **30+ dependencies detected** from real code analysis
✅ **25+ commits with history** showing real timeline
✅ **3 magic moments working** with real data
✅ **External project analysis** demonstrating versatility
✅ **Judge can inspect databases** and see real relationships

---

**🎪 You're Ready for Hackathon Domination!**

This is a **real production system** with **real databases** and **real dependency analysis**. The judges will be blown away by the technical depth and real-world applicability!