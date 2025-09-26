#!/usr/bin/env node

import { DependencyGitCommands } from './dist/tools/dep-commands.js';
import { Neo4jDatabase } from './dist/database/neo4j.js';
import { MongoDatabase } from './dist/database/mongodb.js';

async function testImpact() {
  console.log('🧪 Testing dep_impact with real data...');

  const neo4j = new Neo4jDatabase();
  const mongo = new MongoDatabase();
  const commands = new DependencyGitCommands(neo4j, mongo);

  try {
    await neo4j.connect();
    await mongo.connect();

    console.log('🔍 Testing impact analysis for database files...');
    const result = await commands.depImpact(
      ['src/database/mongodb.ts', 'src/database/neo4j.ts'],
      'Update database connection handling',
      {}
    );

    console.log('✅ Impact analysis result:');
    console.log(`   🎯 Target files: ${result.targetFiles.join(', ')}`);
    console.log(`   ⚠️ Risk level: ${result.riskLevel}`);
    console.log(`   🔗 Affected systems: ${result.affectedSystems.length}`);
    console.log(`   🚨 Danger zones: ${result.dangerZones.length}`);
    console.log(`   💡 Recommendations: ${result.recommendations.length}`);
    console.log(`   ✅ Safety checks: ${result.safetyChecks.length}`);

    console.log('\n📋 Sample recommendations:');
    result.recommendations.slice(0, 3).forEach(rec => {
      console.log(`   - ${rec}`);
    });

  } catch (error) {
    console.log('❌ Test failed:', error.message);
  } finally {
    await neo4j.close();
    await mongo.close();
  }
}

testImpact();