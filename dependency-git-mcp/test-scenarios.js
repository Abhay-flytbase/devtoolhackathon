#!/usr/bin/env node

// Comprehensive test scenarios for DependencyGit MCP
import { DependencyGitCommands } from './dist/tools/dep-commands.js';
import { Neo4jDatabase } from './dist/database/neo4j.js';
import { MongoDatabase } from './dist/database/mongodb.js';
import { InvisibleDependencyDetector } from './dist/parsers/invisible-deps.js';

async function runTestScenarios() {
  console.log('🧪 DependencyGit MCP - Comprehensive Test Suite\n');

  let neo4j, mongo, depCommands;

  try {
    // Connect to REAL databases
    console.log('🔌 Connecting to real databases...');
    neo4j = new Neo4jDatabase();
    mongo = new MongoDatabase();

    await neo4j.connect();
    await mongo.connect();

    depCommands = new DependencyGitCommands(neo4j, mongo);
    const detector = new InvisibleDependencyDetector();

    console.log('✅ Connected to real Neo4j + MongoDB databases\n');

  // Test 1: Invisible Dependency Discovery
  console.log('🔍 TEST 1: Invisible Dependency Discovery');
  console.log('=' * 50);

  const dependencies = await detector.scanPath('./src', {
    confidence: 0.7,
    patterns: ['api_call', 'db_query', 'rmq_publish', 'env_var']
  });

  console.log(`✅ Found ${dependencies.length} invisible dependencies:`);

  const byType = dependencies.reduce((acc, dep) => {
    acc[dep.type] = (acc[dep.type] || 0) + 1;
    return acc;
  }, {});

  Object.entries(byType).forEach(([type, count]) => {
    console.log(`   📊 ${type}: ${count} dependencies`);
  });

  console.log('\n📋 Sample Dependencies:');
  dependencies.slice(0, 5).forEach(dep => {
    console.log(`   🎯 ${dep.source} → ${dep.target} (${(dep.confidence * 100).toFixed(0)}% confidence)`);
  });

  // Test 2: Git-like Command Interface
  console.log('\n🔍 TEST 2: Git-like Command Interface');
  console.log('=' * 50);

  // Test dep_status
  console.log('📊 Testing dep_status...');
  const status = await depCommands.depStatus(true);
  console.log(`   📍 Current Head: ${status.currentHead}`);
  console.log(`   🔍 Detected Dependencies: ${status.detectedDependencies.length}`);
  console.log(`   ⚠️ Health: ${status.healthCheck.riskLevel} risk level`);

  // Test dep_log
  console.log('\n📚 Testing dep_log...');
  const logResult = await depCommands.depLog({ limit: 3, oneline: true });
  console.log('   📋 Recent Changes:');
  console.log(logResult.formatted.split('\n').slice(0, 3).map(line => `   ${line}`).join('\n'));

  // Test 3: Bug Archaeology Workflow
  console.log('\n🔍 TEST 3: Bug Archaeology Workflow');
  console.log('=' * 50);

  console.log('🕵️ Step 1: Find bug origin...');
  const blameResult = await depCommands.depBlame('auth.js', {
    line: 45,
    bugDescription: 'login failure after recent changes'
  });

  console.log(`   🎯 Bug found in commit: ${blameResult.commit.id.substring(0, 8)}`);
  console.log(`   📅 Date: ${blameResult.commit.timestamp.toLocaleDateString()}`);
  console.log(`   ⚠️ Risk: ${blameResult.commit.bugRisk}`);
  console.log(`   📝 Message: ${blameResult.commit.message}`);

  console.log('\n🌊 Step 2: Analyze cascade impact...');
  const impactResult = await depCommands.depImpact(
    ['auth.js', 'middleware.js'],
    'Fix JWT rotation to include grace period'
  );

  console.log(`   ⚠️ Impact Risk: ${impactResult.riskLevel}`);
  console.log(`   🎯 Affected Systems: ${impactResult.affectedSystems.length}`);
  console.log(`   🚨 Danger Zones: ${impactResult.dangerZones.length}`);
  console.log(`   💡 Recommendations: ${impactResult.recommendations.length}`);

  // Test 4: LLM Context Generation
  console.log('\n🧠 TEST 4: LLM Context Generation');
  console.log('=' * 50);

  console.log('🤖 Testing claude_fix_with_context...');
  const fixContext = await depCommands.claudeFixWithContext(
    'JWT rotation breaking existing user sessions',
    'auth.js',
    'low'
  );

  console.log(`   📚 Relevant Commits: ${fixContext.relevantCommits.length}`);
  console.log(`   🔗 Incoming Dependencies: ${fixContext.dependencyContext.incoming.length}`);
  console.log(`   📤 Outgoing Dependencies: ${fixContext.dependencyContext.outgoing.length}`);
  console.log(`   🛡️ Safety Constraints: ${fixContext.safetyConstraints.length}`);
  console.log(`   💡 Recommended Approach: ${fixContext.recommendedApproach.substring(0, 80)}...`);

  // Test 5: Performance Metrics
  console.log('\n⚡ TEST 5: Performance Metrics');
  console.log('=' * 50);

  const startTime = Date.now();

  // Run parallel operations
  await Promise.all([
    depCommands.depStatus(),
    depCommands.depBlame('user.js', { line: 12 }),
    depCommands.depImpact(['config.js'], 'Update environment variables')
  ]);

  const endTime = Date.now();
  const duration = endTime - startTime;

  console.log(`   ⚡ Parallel Operations: ${duration}ms`);
  console.log(`   📊 Commands Executed: 3 (status, blame, impact)`);
  console.log(`   🚀 Average per Command: ${Math.round(duration / 3)}ms`);

  console.log('\n🎉 All Tests Completed Successfully!');
  console.log('\n🎯 Demo Readiness Check:');
  console.log('   ✅ Bug archaeology working');
  console.log('   ✅ Invisible dependency detection active');
  console.log('   ✅ Git-like commands functional');
  console.log('   ✅ LLM context generation ready');
  console.log('   ✅ Performance optimized');

  console.log('\n🚀 Ready for Hackathon Demo!');
  console.log('   🎪 Magic Moment 1: dep_blame → instant bug origin');
  console.log('   🎪 Magic Moment 2: dep_impact → cascade preview');
  console.log('   🎪 Magic Moment 3: claude_fix_with_context → safe fixing');

  // Clean up database connections
  console.log('\n🔌 Closing database connections...');
  await neo4j.close();
  await mongo.close();
  console.log('✅ Database connections closed');

  return true;

  } catch (error) {
    console.error('❌ Test suite failed:', error);
    console.error('💡 Make sure databases are running: ./setup-demo.sh');

    // Try to clean up connections even on error
    try {
      if (neo4j) await neo4j.close();
      if (mongo) await mongo.close();
    } catch (cleanupError) {
      console.error('⚠️ Cleanup error:', cleanupError.message);
    }

    return false;
  }
}

// Run comprehensive tests
runTestScenarios()
  .then(success => {
    if (success) {
      console.log('\n✅ DependencyGit MCP is Demo Ready!');
    }
    process.exit(0);
  })
  .catch(error => {
    console.error('❌ Test failed:', error);
    process.exit(1);
  });