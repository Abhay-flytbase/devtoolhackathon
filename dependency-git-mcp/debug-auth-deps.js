import { MongoClient } from 'mongodb';

async function debugAuthDependencies() {
  const client = new MongoClient('mongodb://depgit:hackathon2024@localhost:27017/dependency_git?authSource=admin');

  try {
    await client.connect();
    const db = client.db('dependency-git');
    const collection = db.collection('invisible_dependencies');

    console.log('🔍 Debugging auth-service dependencies...\n');

    // Look for all dependencies from auth-service/index.ts
    const authIndexDeps = await collection.find({
      source: { $regex: 'auth-service/index.ts' }
    }).toArray();

    console.log('📋 All dependencies from auth-service/index.ts:');
    authIndexDeps.forEach(dep => {
      console.log('  ', dep.type, ':', dep.source, '->', dep.target);
      if (dep.examples && dep.examples.length > 0) {
        console.log('    Examples:', dep.examples.slice(0, 2));
      }
    });

    // Look for any dependencies that target raindrop.gen
    const raindropTargets = await collection.find({
      target: { $regex: 'raindrop.gen' }
    }).toArray();

    console.log('\n🌧️ All dependencies targeting raindrop.gen:');
    raindropTargets.forEach(dep => {
      console.log('  ', dep.type, ':', dep.source, '->', dep.target);
      if (dep.examples && dep.examples.length > 0) {
        console.log('    Examples:', dep.examples.slice(0, 2));
      }
    });

    // Look for import dependencies from auth-service
    const authImports = await collection.find({
      type: 'import_dependency',
      source: { $regex: 'auth-service' }
    }).toArray();

    console.log('\n📦 All import dependencies from auth-service:');
    authImports.forEach(dep => {
      console.log('  ', dep.source, '->', dep.target);
      if (dep.examples && dep.examples.length > 0) {
        console.log('    Examples:', dep.examples.slice(0, 2));
      }
    });

  } catch (error) {
    console.error('❌ Error debugging dependencies:', error);
  } finally {
    await client.close();
  }
}

debugAuthDependencies().catch(console.error);