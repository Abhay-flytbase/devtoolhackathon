#!/usr/bin/env node

import { DependencyGitCommands } from './dist/tools/dep-commands.js';
import { Neo4jDatabase } from './dist/database/neo4j.js';
import { MongoDatabase } from './dist/database/mongodb.js';

async function testBlame() {
  console.log('🧪 Testing dep_blame with real data...');

  const neo4j = new Neo4jDatabase();
  const mongo = new MongoDatabase();
  const commands = new DependencyGitCommands(neo4j, mongo);

  try {
    await neo4j.connect();
    await mongo.connect();

    // Test with a file that exists
    console.log('🔍 Testing blame for src/parsers/invisible-deps.ts...');
    const result = await commands.depBlame('src/parsers/invisible-deps.ts', {});

    console.log('✅ Blame result:');
    console.log(`   📝 Commit: ${result.commit.message}`);
    console.log(`   👤 Author: ${result.commit.author}`);
    console.log(`   📅 Date: ${result.commit.timestamp.toLocaleDateString()}`);
    console.log(`   ⚠️ Risk: ${result.commit.bugRisk}`);
    console.log(`   🔗 Related commits: ${result.relatedCommits.length}`);

    console.log('\n🎯 Testing dep_status...');
    const status = await commands.depStatus();
    console.log(`   📍 Current Head: ${status.currentHead.substring(0, 8)}`);
    console.log(`   🔍 Dependencies: ${status.detectedDependencies}`);
    console.log(`   ⚠️ Health: ${status.healthStatus}`);

  } catch (error) {
    console.log('❌ Test failed:', error.message);
  } finally {
    await neo4j.close();
    await mongo.close();
  }
}

testBlame();