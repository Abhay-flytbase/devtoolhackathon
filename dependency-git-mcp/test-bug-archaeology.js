#!/usr/bin/env node

// Test bug archaeology features - the core "Git for Dependencies" functionality
import { DependencyGitCommands } from './dist/tools/dep-commands.js';
import { Neo4jDatabase } from './dist/database/neo4j.js';
import { MongoDatabase } from './dist/database/mongodb.js';

async function testBugArchaeology() {
  console.log('🔍 Testing Bug Archaeology Features - "The Authentication Bug Hunt"\n');

  try {
    // Connect to REAL databases (Neo4j + MongoDB)
    console.log('🔌 Connecting to real databases...');
    const neo4j = new Neo4jDatabase();
    const mongo = new MongoDatabase();

    await neo4j.connect();
    await mongo.connect();

    const depCommands = new DependencyGitCommands(neo4j, mongo);
    console.log('✅ Connected to real Neo4j + MongoDB databases\n');

    console.log('📋 Demo Scenario: "Users can\'t login after yesterday\'s updates"\n');

    // Test 1: dep_blame - Find the bug origin
    console.log('🔍 Step 1: Finding the bug origin with dep_blame...');
    const blameResult = await depCommands.depBlame('auth.js', {
      line: 45,
      bugDescription: 'login failure'
    });

    console.log(`✅ Bug Origin Found:`);
    console.log(`   📝 Commit: ${blameResult.commit.id.substring(0, 8)} - ${blameResult.commit.message}`);
    console.log(`   👤 Author: ${blameResult.commit.author}`);
    console.log(`   📅 Date: ${blameResult.commit.timestamp.toLocaleDateString()}`);
    console.log(`   ⚠️ Risk Level: ${blameResult.commit.bugRisk}`);
    console.log(`   🎯 Likely Cause: ${blameResult.bugAnalysis.likelyCause}`);
    console.log(`   🔗 Affected Systems: ${blameResult.bugAnalysis.affectedSystems.slice(0, 3).join(', ')}...`);
    console.log('');

    // Test 2: dep_impact - Preview fix impact
    console.log('🔍 Step 2: Analyzing fix impact with dep_impact...');
    const impactResult = await depCommands.depImpact(
      ['auth.js', 'middleware.js'],
      'Fix JWT rotation to include grace period for existing sessions'
    );

    console.log(`✅ Impact Analysis:`);
    console.log(`   ⚠️ Risk Level: ${impactResult.riskLevel}`);
    console.log(`   🎯 Affected Systems: ${impactResult.affectedSystems.length} endpoints/services`);
    console.log(`   🚨 Danger Zones: ${impactResult.dangerZones.length} components`);
    console.log('');

    console.log('📊 Detailed Impact Preview:');
    console.log('   🔗 Critical Endpoints:');
    impactResult.affectedSystems.slice(0, 5).forEach(system => {
      console.log(`     - ${system}`);
    });

    console.log('\n   ⚠️ Components at Risk:');
    impactResult.dangerZones.slice(0, 5).forEach(zone => {
      console.log(`     - ${zone.file}: ${zone.reason}`);
    });

    console.log('\n   💡 Recommendations:');
    impactResult.recommendations.slice(0, 3).forEach(rec => {
      console.log(`     - ${rec}`);
    });

    console.log('\n   ✅ Safety Checks:');
    impactResult.safetyChecks.slice(0, 3).forEach(check => {
      console.log(`     - ${check}`);
    });

    console.log('\n🎉 Bug Archaeology Test Completed Successfully!');
    console.log('\n🎯 Demo Ready: "From Bug Discovery to Safe Fix in 30 seconds"');
    console.log('   1️⃣ dep_blame auth.js 45 → Instant bug origin');
    console.log('   2️⃣ dep_impact auth.js middleware.js → Preview cascade effects');
    console.log('   3️⃣ claude_fix_with_context → Safe LLM fixing');

    // Clean up database connections
    console.log('\n🔌 Closing database connections...');
    await neo4j.close();
    await mongo.close();
    console.log('✅ Database connections closed');

    return true;

  } catch (error) {
    console.error('❌ Bug archaeology test failed:', error);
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

// Run the test
testBugArchaeology()
  .then(success => {
    if (success) {
      console.log('\n✅ Ready for Hour 3: LLM Context Engine');
      console.log('🚀 Magic Moments successfully implemented!');
    } else {
      console.log('\n❌ Hour 2 needs fixes before proceeding');
    }
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    console.error('❌ Test crashed:', error);
    process.exit(1);
  });