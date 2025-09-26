import neo4j from 'neo4j-driver';

async function testImportRelationships() {
  // Use the same auth as the main application
  const driver = neo4j.driver('bolt://localhost:7687', neo4j.auth.basic('neo4j', 'hackathon2024'));
  const session = driver.session();

  try {
    console.log('🔍 Testing import relationships in Neo4j...\n');

    // Count total import relationships
    const result = await session.run('MATCH ()-[r:IMPORTS]->() RETURN count(r) as count');
    console.log('📊 Total IMPORTS relationships:', result.records[0].get('count').toNumber());

    // Count total files
    const fileCount = await session.run('MATCH (f:File) RETURN count(f) as count');
    console.log('📁 Total File nodes:', fileCount.records[0].get('count').toNumber());

    // Get a sample of import relationships
    const sample = await session.run('MATCH (source:File)-[r:IMPORTS]->(target:File) RETURN source.name, target.name LIMIT 10');
    console.log('\n🔗 Sample import relationships:');
    sample.records.forEach(record => {
      console.log('   ', record.get('source.name'), '->', record.get('target.name'));
    });

    // Specifically check for auth-service relationships (from dependency-git-showcase)
    const authCheck = await session.run(`
      MATCH (source:File)-[r:IMPORTS]->(target:File)
      WHERE source.name CONTAINS 'auth-service' OR target.name CONTAINS 'auth-service'
      RETURN source.name, target.name
    `);
    console.log('\n🎯 Auth service import relationships:');
    if (authCheck.records.length === 0) {
      console.log('   No auth-service relationships found (expected in dependency-git-showcase project)');
    } else {
      authCheck.records.forEach(record => {
        console.log('   ', record.get('source.name'), '->', record.get('target.name'));
      });
    }

    // Check for raindrop.gen.ts relationships specifically
    const raindropCheck = await session.run(`
      MATCH (source:File)-[r:IMPORTS]->(target:File)
      WHERE source.name CONTAINS 'raindrop.gen.ts' OR target.name CONTAINS 'raindrop.gen.ts'
      RETURN source.name, target.name
    `);
    console.log('\n🌧️ Raindrop.gen.ts import relationships:');
    if (raindropCheck.records.length === 0) {
      console.log('   No raindrop.gen.ts relationships found');
    } else {
      raindropCheck.records.forEach(record => {
        console.log('   ', record.get('source.name'), '->', record.get('target.name'));
      });
    }

    // Get all import relationships to see the pattern
    const allImports = await session.run('MATCH (source:File)-[r:IMPORTS]->(target:File) RETURN source.name, target.name');
    console.log('\n📋 All import relationships:');
    allImports.records.forEach(record => {
      console.log('   ', record.get('source.name'), '->', record.get('target.name'));
    });

  } catch (error) {
    console.error('❌ Error testing import relationships:', error);
  } finally {
    await session.close();
    await driver.close();
  }
}

testImportRelationships().catch(console.error);