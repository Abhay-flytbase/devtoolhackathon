#!/usr/bin/env node

// Simple test script for DependencyGit MCP
import { InvisibleDependencyDetector } from './dist/parsers/invisible-deps.js';

async function testDependencyDetection() {
  console.log('🔍 Testing Invisible Dependency Detection...\n');

  const detector = new InvisibleDependencyDetector();

  try {
    // Test with our sample file
    const dependencies = await detector.scanPath('./', {
      scanPath: './',
      patterns: ['api_call', 'db_query', 'rmq_publish', 'env_var'],
      confidence: 0.5,
      recursive: false
    });

    console.log(`✅ Found ${dependencies.length} dependencies:\n`);

    // Group by type
    const byType = dependencies.reduce((acc, dep) => {
      acc[dep.type] = (acc[dep.type] || 0) + 1;
      return acc;
    }, {});

    console.log('📊 Dependencies by type:');
    Object.entries(byType).forEach(([type, count]) => {
      console.log(`  ${type}: ${count}`);
    });

    console.log('\n🔍 Detailed dependencies:');
    dependencies.forEach(dep => {
      console.log(`  ${dep.type}: ${dep.source} → ${dep.target} (confidence: ${dep.confidence})`);
      if (dep.examples.length > 0) {
        console.log(`    Example: ${dep.examples[0]}`);
      }
    });

    // Test patterns
    console.log('\n📋 Available patterns:');
    const patterns = detector.getPatterns();
    patterns.forEach(pattern => {
      console.log(`  ${pattern.name} (${pattern.type}): confidence ${pattern.confidence}`);
    });

    console.log('\n🎉 Hour 1 implementation test completed successfully!');
    return true;

  } catch (error) {
    console.error('❌ Test failed:', error);
    return false;
  }
}

// Run the test
testDependencyDetection()
  .then(success => {
    if (success) {
      console.log('\n✅ Ready to proceed to Hour 2: Bug Archaeology Implementation');
    } else {
      console.log('\n❌ Hour 1 needs fixes before proceeding');
    }
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    console.error('❌ Test crashed:', error);
    process.exit(1);
  });