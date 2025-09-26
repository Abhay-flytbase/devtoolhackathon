# 🎪 DependencyGit MCP - START HERE

## 🚀 Quick Start (3 commands)

```bash
# 1. Setup everything
./setup-demo.sh

# 2. Quick test
node quick-start-test.js

# 3. Magic moment demo
node test-bug-archaeology.js
```

## 🎯 What Each Command Does

### `./setup-demo.sh`
- Starts Neo4j + MongoDB in Docker
- Builds the project
- Initializes with demo data
- **Takes 1-2 minutes**

### `node quick-start-test.js`
- Verifies databases are running
- Tests connections
- Shows data counts
- **Takes 10 seconds**

### `node test-bug-archaeology.js`
- Demonstrates bug archaeology
- Shows real database integration
- **The magic moment demo**
- **Takes 30 seconds**

## 🎪 Demo Commands (All Real Databases)

```bash
# Database connection test
node test-db-connection.js

# Magic Moment 1: Bug archaeology
node test-bug-archaeology.js

# Magic Moment 2: External project analysis
node analyze-external-project.js ./

# Magic Moment 3: Comprehensive test
node test-scenarios.js

# Start MCP server for Claude
npm start
```

## 🌐 Live Database Access

**Neo4j Browser:** http://localhost:7474
- Username: `neo4j`
- Password: `hackathon2024`

**MongoDB Express:** http://localhost:8081
- Username: `admin`
- Password: `hackathon2024`

## 🛠️ If Something Goes Wrong

### Databases not starting:
```bash
docker-compose down
docker-compose up -d
sleep 30
node quick-start-test.js
```

### Connection errors:
```bash
# Check containers
docker ps

# Check logs
docker logs dependency-git-neo4j
docker logs dependency-git-mongodb
```

### Need fresh data:
```bash
node init-scripts/init-demo-data.js
```

## 🎯 What Makes This Special

✅ **Real Neo4j + MongoDB** (not mocked)
✅ **Real dependency analysis** from code
✅ **Real bug archaeology** workflow
✅ **Live database inspection** for judges
✅ **External project support** works on any codebase
✅ **Production-ready** error handling and cleanup

---

**🎪 Ready for the hackathon? Run the 3 commands above!** 🚀