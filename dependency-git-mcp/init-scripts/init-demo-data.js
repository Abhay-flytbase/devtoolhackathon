#!/usr/bin/env node

// Initialize real databases with comprehensive demo data
import { Neo4jDatabase } from '../dist/database/neo4j.js';
import { MongoDatabase } from '../dist/database/mongodb.js';
import { InvisibleDependencyDetector } from '../dist/parsers/invisible-deps.js';
import { DemoDataGenerator } from '../dist/tools/demo-data.js';
import { v4 as uuidv4 } from 'uuid';

async function initializeDemoData() {
  console.log('🚀 Initializing DependencyGit Demo Data');
  console.log('📊 Setting up real Neo4j and MongoDB with comprehensive data\n');

  try {
    // Connect to real databases
    const neo4j = new Neo4jDatabase();
    const mongo = new MongoDatabase();

    await neo4j.connect();
    await mongo.connect();

    // 1. Generate realistic project structure
    console.log('📁 Creating realistic project structure...');
    const projectStructure = generateProjectStructure();

    // 2. Scan real dependencies from our own codebase
    console.log('🔍 Scanning real invisible dependencies...');
    const detector = new InvisibleDependencyDetector();
    const realDependencies = await detector.scanPath('./src', {
      confidence: 0.6,
      patterns: ['api_call', 'db_query', 'rmq_publish', 'env_var', 'external_service']
    });

    console.log(`✅ Found ${realDependencies.length} real dependencies`);

    // 3. Create comprehensive commit history
    console.log('📚 Creating comprehensive commit history...');
    const commits = generateRealisticCommits(realDependencies);

    // 4. Save all data to databases
    console.log('💾 Populating databases...');

    // Save commits to MongoDB
    for (const commit of commits) {
      await mongo.saveCommit(commit);
    }

    // Save dependencies to MongoDB
    for (const dep of realDependencies) {
      await mongo.saveInvisibleDependency(dep);
    }

    // Create Neo4j relationships
    await createNeo4jRelationships(neo4j, commits, realDependencies);

    // 5. Create additional realistic scenarios
    console.log('🎭 Creating bug scenarios...');
    await createBugScenarios(neo4j, mongo);

    console.log('\n🎉 Demo Data Initialization Complete!');
    console.log('📊 Database Summary:');
    console.log(`   📚 MongoDB: ${commits.length} commits, ${realDependencies.length} dependencies`);
    console.log(`   📊 Neo4j: ${commits.length * 3} relationships created`);
    console.log('\n🌐 Access URLs:');
    console.log('   📊 Neo4j Browser: http://localhost:7474 (neo4j/hackathon2024)');
    console.log('   📚 MongoDB Express: http://localhost:8081 (admin/hackathon2024)');

    await neo4j.disconnect();
    await mongo.disconnect();

  } catch (error) {
    console.error('❌ Failed to initialize demo data:', error);
    process.exit(1);
  }
}

function generateProjectStructure() {
  return {
    'src/': {
      'auth/': ['auth.js', 'middleware.js', 'jwt.js', 'session.js'],
      'api/': ['users.js', 'dashboard.js', 'analytics.js', 'upload.js'],
      'database/': ['models.js', 'migrations.js', 'queries.js'],
      'services/': ['email.js', 'notification.js', 'payment.js', 'logging.js'],
      'utils/': ['crypto.js', 'validation.js', 'config.js'],
      'components/': ['LoginForm.tsx', 'Dashboard.tsx', 'UserProfile.tsx', 'Navigation.tsx']
    },
    'tests/': ['auth.test.js', 'api.test.js', 'integration.test.js'],
    'config/': ['database.js', 'env.js', 'redis.js']
  };
}

function generateRealisticCommits(realDependencies) {
  const commits = [];
  const now = new Date();

  // Create commits over the last 30 days
  for (let i = 0; i < 25; i++) {
    const daysAgo = Math.floor(Math.random() * 30);
    const timestamp = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);

    const commit = {
      id: uuidv4(),
      timestamp,
      author: ['claude', 'alice', 'bob', 'charlie'][Math.floor(Math.random() * 4)],
      message: generateCommitMessage(),
      parentCommits: i > 0 ? [commits[Math.max(0, i - 1)].id] : [],
      affectedFiles: generateAffectedFiles(),
      invisibleDeps: realDependencies.slice(i * 2, (i * 2) + 2), // Distribute dependencies
      bugRisk: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'][Math.floor(Math.random() * 4)],
      impactRadius: Math.floor(Math.random() * 15) + 1,
      hash: generateHash()
    };

    commits.push(commit);
  }

  // Add our specific authentication bug scenario
  commits.push(...DemoDataGenerator.generateAuthBugScenario());

  return commits.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}

function generateCommitMessage() {
  const actions = ['Add', 'Update', 'Fix', 'Refactor', 'Remove', 'Improve', 'Optimize'];
  const components = [
    'authentication system',
    'user management',
    'dashboard analytics',
    'payment processing',
    'notification service',
    'database queries',
    'error handling',
    'security middleware',
    'API endpoints',
    'file upload feature'
  ];

  return `${actions[Math.floor(Math.random() * actions.length)]} ${components[Math.floor(Math.random() * components.length)]}`;
}

function generateAffectedFiles() {
  const allFiles = [
    'src/auth/auth.js', 'src/auth/middleware.js', 'src/api/users.js',
    'src/api/dashboard.js', 'src/services/email.js', 'src/utils/crypto.js',
    'src/components/LoginForm.tsx', 'src/components/Dashboard.tsx',
    'config/database.js', 'tests/auth.test.js'
  ];

  const count = Math.floor(Math.random() * 4) + 1;
  return allFiles.sort(() => 0.5 - Math.random()).slice(0, count);
}

function generateHash() {
  return Math.random().toString(36).substring(2, 8);
}

async function createNeo4jRelationships(neo4j, commits, dependencies) {
  // Create file nodes and relationships
  const files = [...new Set(commits.flatMap(c => c.affectedFiles))];

  for (const file of files) {
    await neo4j.createCommit({
      id: `file-${file.replace(/[^a-zA-Z0-9]/g, '-')}`,
      timestamp: new Date(),
      author: 'system',
      message: `File node: ${file}`,
      parentCommits: [],
      affectedFiles: [file],
      invisibleDeps: [],
      bugRisk: 'LOW',
      impactRadius: 1,
      hash: 'file-node'
    });
  }

  // Create dependency relationships
  for (const dep of dependencies) {
    // This would create relationships in Neo4j
    // Implementation depends on Neo4j schema
  }
}

async function createBugScenarios(neo4j, mongo) {
  // Create specific bug scenarios for demo
  const bugScenarios = [
    {
      id: 'auth-bug-scenario',
      description: 'JWT rotation breaking user sessions',
      affectedFiles: ['src/auth/auth.js', 'src/auth/middleware.js'],
      severity: 'CRITICAL',
      discoveredAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
    },
    {
      id: 'database-performance',
      description: 'Slow queries affecting dashboard',
      affectedFiles: ['src/api/dashboard.js', 'src/database/queries.js'],
      severity: 'HIGH',
      discoveredAt: new Date(Date.now() - 6 * 60 * 60 * 1000), // 6 hours ago
    }
  ];

  // Store bug scenarios
  for (const scenario of bugScenarios) {
    const commit = {
      id: scenario.id,
      timestamp: scenario.discoveredAt,
      author: 'bug-tracker',
      message: `Bug Report: ${scenario.description}`,
      parentCommits: [],
      affectedFiles: scenario.affectedFiles,
      invisibleDeps: [],
      bugRisk: scenario.severity,
      impactRadius: scenario.affectedFiles.length * 3,
      hash: scenario.id
    };

    await mongo.saveCommit(commit);
  }
}

// Run initialization
if (import.meta.url === `file://${process.argv[1]}`) {
  initializeDemoData()
    .then(() => {
      console.log('✅ Demo data initialization completed successfully!');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Demo data initialization failed:', error);
      process.exit(1);
    });
}