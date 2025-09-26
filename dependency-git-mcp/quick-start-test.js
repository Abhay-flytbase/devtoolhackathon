#!/usr/bin/env node

// Quick test to verify everything is working
console.log('🚀 DependencyGit MCP - Quick Start Test\n');

console.log('Step 1: Check if databases are running...');

try {
  // Test database connection first
  const { execSync } = await import('child_process');

  console.log('🐳 Checking Docker containers...');
  const containers = execSync('docker ps --format "table {{.Names}}\t{{.Status}}"', { encoding: 'utf8' });

  if (containers.includes('dependency-git-neo4j')) {
    console.log('✅ Neo4j container is running');
  } else {
    console.log('❌ Neo4j container not found - run: docker-compose up -d');
    process.exit(1);
  }

  if (containers.includes('dependency-git-mongodb')) {
    console.log('✅ MongoDB container is running');
  } else {
    console.log('❌ MongoDB container not found - run: docker-compose up -d');
    process.exit(1);
  }

  console.log('\nStep 2: Test database connections...');

  // Dynamic import to test db connections
  const { Neo4jDatabase } = await import('./dist/database/neo4j.js');
  const { MongoDatabase } = await import('./dist/database/mongodb.js');

  // Test Neo4j
  console.log('📊 Testing Neo4j...');
  const neo4j = new Neo4jDatabase();
  await neo4j.connect();
  const neoStats = await neo4j.getStats();
  console.log(`   ✅ Connected - ${neoStats.totalCommits} commits, ${neoStats.totalFiles} files`);
  await neo4j.close();

  // Test MongoDB
  console.log('📚 Testing MongoDB...');
  const mongo = new MongoDatabase();
  await mongo.connect();
  const mongoStats = await mongo.getStats();
  console.log(`   ✅ Connected - ${mongoStats.totalCommits} commits, ${mongoStats.totalDependencies} dependencies`);
  await mongo.close();

  console.log('\n🎉 All systems operational!');
  console.log('\n🎪 Ready to run:');
  console.log('   node test-bug-archaeology.js    # Magic Moment 1');
  console.log('   node analyze-external-project.js # Magic Moment 2');
  console.log('   node test-scenarios.js          # Full test suite');

} catch (error) {
  console.error('❌ Test failed:', error.message);
  console.log('\n🔧 To fix:');
  console.log('   1. Start databases: ./setup-demo.sh');
  console.log('   2. Wait 30 seconds for initialization');
  console.log('   3. Run this test again');
  process.exit(1);
}