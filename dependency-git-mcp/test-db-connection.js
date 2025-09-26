#!/usr/bin/env node

// Test database connections for DependencyGit MCP
import { Neo4jDatabase } from './dist/database/neo4j.js';
import { MongoDatabase } from './dist/database/mongodb.js';

async function testDatabaseConnections() {
  console.log('🔌 Testing Database Connections\n');

  let neo4jConnected = false;
  let mongoConnected = false;

  // Test Neo4j Connection
  console.log('📊 Testing Neo4j connection...');
  try {
    const neo4j = new Neo4jDatabase();
    await neo4j.connect();

    // Test basic query
    const stats = await neo4j.getStats();
    console.log('✅ Neo4j connected successfully!');
    console.log(`   📈 Total commits: ${stats.totalCommits}`);
    console.log(`   📁 Total files: ${stats.totalFiles}`);

    if (stats.totalCommits === 0) {
      console.log('   💡 No data yet - run: node init-scripts/init-demo-data.js');
    }

    await neo4j.close();
    neo4jConnected = true;
  } catch (error) {
    console.error('❌ Neo4j connection failed:', error.message);
    console.log('💡 Make sure Neo4j is running: docker-compose up neo4j');
  }

  console.log('');

  // Test MongoDB Connection
  console.log('📚 Testing MongoDB connection...');
  try {
    const mongo = new MongoDatabase();
    await mongo.connect();

    // Test basic query
    const stats = await mongo.getStats();
    console.log('✅ MongoDB connected successfully!');
    console.log(`   📈 Total commits: ${stats.totalCommits}`);
    console.log(`   🔍 Total dependencies: ${stats.totalDependencies}`);
    console.log(`   📊 Risk distribution:`, stats.riskDistribution);

    if (stats.totalCommits === 0) {
      console.log('   💡 No data yet - run: node init-scripts/init-demo-data.js');
    }

    await mongo.close();
    mongoConnected = true;
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    console.log('💡 Make sure MongoDB is running: docker-compose up mongodb');
  }

  console.log('');

  // Summary
  if (neo4jConnected && mongoConnected) {
    console.log('🎉 All database connections successful!');
    console.log('✅ Ready to run: node test-bug-archaeology.js');
    return true;
  } else {
    console.log('⚠️ Some database connections failed.');
    console.log('🔧 Run setup: ./setup-demo.sh');

    if (!neo4jConnected) {
      console.log('   📊 Neo4j issue: Check http://localhost:7474');
    }

    if (!mongoConnected) {
      console.log('   📚 MongoDB issue: Check connection string');
    }

    return false;
  }
}

// Additional connection diagnostics
async function runDiagnostics() {
  console.log('\n🔍 Running Connection Diagnostics...\n');

  // Check if Docker containers are running
  console.log('🐳 Checking Docker containers...');
  try {
    const { execSync } = await import('child_process');

    const containers = execSync('docker ps --format "table {{.Names}}\t{{.Status}}"', { encoding: 'utf8' });
    console.log(containers);

    if (containers.includes('dependency-git-neo4j')) {
      console.log('✅ Neo4j container is running');
    } else {
      console.log('❌ Neo4j container not found');
    }

    if (containers.includes('dependency-git-mongodb')) {
      console.log('✅ MongoDB container is running');
    } else {
      console.log('❌ MongoDB container not found');
    }

  } catch (error) {
    console.log('⚠️ Could not check Docker containers:', error.message);
    console.log('💡 Make sure Docker is running and containers are started');
  }

  console.log('\n🌐 Connection URLs:');
  console.log('   📊 Neo4j Browser: http://localhost:7474');
  console.log('      Username: neo4j');
  console.log('      Password: hackathon2024');
  console.log('   📚 MongoDB Express: http://localhost:8081');
  console.log('      Username: admin');
  console.log('      Password: hackathon2024');
}

// Run tests
if (import.meta.url === `file://${process.argv[1]}`) {
  testDatabaseConnections()
    .then(async (success) => {
      if (!success) {
        await runDiagnostics();
      }
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('💥 Test crashed:', error);
      process.exit(1);
    });
}