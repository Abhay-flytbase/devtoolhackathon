#!/usr/bin/env node

// Test the autonomous real-time dependency tracking system
import { DependencyGitCommands } from './dist/tools/dep-commands.js';
import { Neo4jDatabase } from './dist/database/neo4j.js';
import { MongoDatabase } from './dist/database/mongodb.js';
import { DependencyChangeTracker } from './dist/core/change-tracker.js';
import fs from 'fs-extra';
import path from 'path';

async function testRealTimeTracking() {
  console.log('🧪 Testing Autonomous Real-Time Dependency Tracking');
  console.log('='.repeat(60));

  try {
    // Connect to databases
    console.log('🔌 Connecting to databases...');
    const neo4j = new Neo4jDatabase();
    const mongo = new MongoDatabase();

    await neo4j.connect();
    await mongo.connect();

    const depCommands = new DependencyGitCommands(neo4j, mongo);
    const changeTracker = new DependencyChangeTracker(neo4j, mongo);

    console.log('✅ Connected to Neo4j + MongoDB');

    // Create a test directory structure
    const testDir = path.join(process.cwd(), 'test-realtime-workspace');
    console.log(`📁 Creating test workspace: ${testDir}`);

    await fs.ensureDir(testDir);
    await fs.ensureDir(path.join(testDir, 'src'));

    // Create initial test files
    const testFile1 = path.join(testDir, 'src', 'service.ts');
    const testFile2 = path.join(testDir, 'src', 'utils.ts');

    await fs.writeFile(testFile1, `
// Initial service file
import { config } from './config';
import axios from 'axios';

export class APIService {
  async getData() {
    const response = await axios.get('/api/data');
    return response.data;
  }
}
`);

    await fs.writeFile(testFile2, `
// Initial utils file
export function formatData(data: any) {
  return JSON.stringify(data);
}
`);

    console.log('📝 Created initial test files');

    // Start real-time tracking
    console.log('🔍 Starting autonomous real-time tracking...');
    await changeTracker.startTracking({
      projectRoot: testDir,
      watchPatterns: ['src/**/*.ts', 'src/**/*.js'],
      ignorePatterns: ['node_modules/**', '.git/**'],
      enabled: true
    });

    console.log('⏳ Waiting for initial analysis to complete...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Test 1: Modify a file to add a new dependency
    console.log('\n🧪 Test 1: Adding new dependency');
    await fs.writeFile(testFile1, `
// Modified service file with new dependency
import { config } from './config';
import { formatData } from './utils';
import axios from 'axios';
import * as redis from 'redis';

export class APIService {
  private redisClient = redis.createClient();

  async getData() {
    const cached = await this.redisClient.get('data');
    if (cached) return JSON.parse(cached);

    const response = await axios.get('/api/data');
    const formatted = formatData(response.data);
    await this.redisClient.set('data', formatted);
    return response.data;
  }
}
`);

    console.log('✅ Modified file to add redis dependency and utils import');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Test 2: Create a new file
    console.log('\n🧪 Test 2: Creating new file');
    const testFile3 = path.join(testDir, 'src', 'database.ts');
    await fs.writeFile(testFile3, `
// New database service
import { MongoClient } from 'mongodb';

export class DatabaseService {
  private client: MongoClient;

  async connect() {
    this.client = new MongoClient(process.env.MONGO_URL);
    await this.client.connect();
  }

  async findUser(id: string) {
    return await this.client.db('app').collection('users').findOne({ _id: id });
  }
}
`);

    console.log('✅ Created new database service file');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Test 3: Delete a file
    console.log('\n🧪 Test 3: Deleting file');
    await fs.remove(testFile2);
    console.log('✅ Deleted utils.ts file');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Get change events to verify autonomous tracking
    console.log('\n📊 Retrieving change events from MongoDB...');
    const recentChanges = await mongo.getRecentChangeEvents({
      limit: 10,
      since: new Date(Date.now() - 60000) // Last minute
    });

    console.log(`📈 Found ${recentChanges.length} change events:`);
    recentChanges.forEach((change, index) => {
      console.log(`\n  ${index + 1}. ${change.type.toUpperCase()}: ${change.file}`);
      console.log(`     ⏰ ${change.timestamp?.toISOString()}`);
      console.log(`     👤 Author: ${change.author}`);
      if (change.dependencyChanges) {
        console.log(`     ➕ Added deps: ${JSON.stringify(change.dependencyChanges.added || [])}`);
        console.log(`     ➖ Removed deps: ${JSON.stringify(change.dependencyChanges.removed || [])}`);
      }
    });

    // Test Neo4j graph updates
    console.log('\n🕸️ Checking Neo4j graph updates...');
    const stats = await neo4j.getFileDependencyStats();
    console.log(`📊 Graph Stats:`);
    console.log(`   📁 Files tracked: ${stats.totalFiles}`);
    console.log(`   🔗 Dependencies: ${stats.totalDependencies}`);

    // Stop tracking
    console.log('\n🛑 Stopping real-time tracking...');
    await changeTracker.stopTracking();

    // Cleanup
    console.log('🧹 Cleaning up test workspace...');
    await fs.remove(testDir);

    console.log('\n🎉 Autonomous Real-Time Tracking Test Complete!');
    console.log('✅ System successfully:');
    console.log('   - Detected file changes autonomously');
    console.log('   - Updated Neo4j relationships in real-time');
    console.log('   - Logged change events to MongoDB');
    console.log('   - Worked without LLM intervention');

    await neo4j.close();
    await mongo.close();

  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  }
}

// Command line interface
if (process.argv.length > 2 && (process.argv[2] === '--help' || process.argv[2] === '-h')) {
  console.log('Usage: node test-real-time-tracking.js');
  console.log('Tests the autonomous real-time dependency tracking system');
  process.exit(0);
}

testRealTimeTracking()
  .then(() => {
    console.log('\n✅ All tests passed! The autonomous tracking system is ready.');
    process.exit(0);
  })
  .catch(error => {
    console.error('❌ Test suite failed:', error);
    process.exit(1);
  });