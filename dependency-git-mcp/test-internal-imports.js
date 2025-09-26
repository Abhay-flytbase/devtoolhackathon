import neo4j from 'neo4j-driver';

async function testInternalImports() {
  const driver = neo4j.driver('bolt://localhost:7687', neo4j.auth.basic('neo4j', 'hackathon2024'));
  const session = driver.session();

  try {
    console.log('🔍 Testing internal file-to-file import relationships...\n');

    // Check for internal project imports (file to file within same project)
    const internalImports = await session.run(`
      MATCH (source:File)-[r:IMPORTS]->(target:File)
      WHERE source.name CONTAINS '/' AND target.name CONTAINS '/'
      AND NOT target.name CONTAINS '@'
      AND NOT target.name CONTAINS 'node_modules'
      RETURN source.name, target.name
    `);

    console.log('🏠 Internal project import relationships:');
    if (internalImports.records.length === 0) {
      console.log('   ❌ No internal project imports found!');
      console.log('   This means files are not importing other files within the same project.');
    } else {
      internalImports.records.forEach(record => {
        console.log('   ✅', record.get('source.name'), '->', record.get('target.name'));
      });
    }

    // Look specifically for auth-service internal imports
    const authInternal = await session.run(`
      MATCH (source:File)-[r:IMPORTS]->(target:File)
      WHERE source.name CONTAINS 'auth-service' AND target.name CONTAINS 'auth-service'
      RETURN source.name, target.name
    `);

    console.log('\n🎯 Auth service internal imports:');
    if (authInternal.records.length === 0) {
      console.log('   ❌ No auth-service internal imports found!');
      console.log('   Expected: auth-service/index.ts -> auth-service/raindrop.gen.ts');
    } else {
      authInternal.records.forEach(record => {
        console.log('   ✅', record.get('source.name'), '->', record.get('target.name'));
      });
    }

    // Check what auth-service/index.ts actually imports
    const authIndexImports = await session.run(`
      MATCH (source:File)-[r:IMPORTS]->(target:File)
      WHERE source.name CONTAINS 'auth-service/index.ts'
      RETURN source.name, target.name
    `);

    console.log('\n📋 What auth-service/index.ts imports:');
    authIndexImports.records.forEach(record => {
      console.log('   ', record.get('source.name'), '->', record.get('target.name'));
    });

    // Check if auth-service/raindrop.gen.ts exists as a file node
    const raindropExists = await session.run(`
      MATCH (f:File)
      WHERE f.name CONTAINS 'auth-service/raindrop.gen.ts'
      RETURN f.name, f.path
    `);

    console.log('\n🌧️ Auth service raindrop.gen.ts file nodes:');
    if (raindropExists.records.length === 0) {
      console.log('   ❌ No auth-service/raindrop.gen.ts file nodes found!');
    } else {
      raindropExists.records.forEach(record => {
        console.log('   ✅', record.get('f.name'), '(path:', record.get('f.path'), ')');
      });
    }

  } catch (error) {
    console.error('❌ Error testing internal imports:', error);
  } finally {
    await session.close();
    await driver.close();
  }
}

testInternalImports().catch(console.error);