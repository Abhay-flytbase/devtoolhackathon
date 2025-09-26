#!/bin/bash

# DependencyGit MCP Demo Setup Script
echo "🚀 Setting up DependencyGit MCP Demo Environment"
echo "================================================="

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker first."
    exit 1
fi

# Step 1: Start databases
echo "📊 Starting Neo4j and MongoDB..."
docker-compose up -d

# Wait for databases to be ready
echo "⏳ Waiting for databases to initialize..."
sleep 15

# Step 2: Build the project
echo "🔧 Building project..."
npm run build

# Step 3: Initialize demo data
echo "📚 Initializing demo data..."
node init-scripts/init-demo-data.js

# Step 4: Verify setup
echo "✅ Verifying setup..."

# Check Neo4j
echo "🔍 Checking Neo4j connection..."
curl -s http://localhost:7474 > /dev/null && echo "✅ Neo4j is running" || echo "❌ Neo4j connection failed"

# Check MongoDB
echo "🔍 Checking MongoDB connection..."
docker exec dependency-git-mongodb mongosh --eval "db.adminCommand('ping')" > /dev/null 2>&1 && echo "✅ MongoDB is running" || echo "❌ MongoDB connection failed"

echo ""
echo "🎉 Demo Environment Setup Complete!"
echo "=================================="
echo ""
echo "🌐 Access URLs:"
echo "   📊 Neo4j Browser: http://localhost:7474"
echo "      Username: neo4j"
echo "      Password: hackathon2024"
echo ""
echo "   📚 MongoDB Express: http://localhost:8081"
echo "      Username: admin"
echo "      Password: hackathon2024"
echo ""
echo "🧪 Test Commands:"
echo "   node test-bug-archaeology.js    # Quick demo (30 seconds)"
echo "   node test-scenarios.js          # Comprehensive test (2 minutes)"
echo "   npm start                       # Start MCP server"
echo ""
echo "🎪 Demo Ready! Run the tests to see the magic moments."