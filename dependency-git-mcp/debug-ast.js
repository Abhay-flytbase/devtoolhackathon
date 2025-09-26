#!/usr/bin/env node

// Debug AST parsing issues
import { parse } from '@babel/parser';
import fs from 'fs-extra';

async function debugAST() {
  console.log('🔍 Debugging AST parsing...\n');

  // Test files
  const testFiles = [
    './test-sample.js',
    './src/index.ts',
    './src/parsers/invisible-deps.ts'
  ];

  for (const filePath of testFiles) {
    console.log(`📄 Testing: ${filePath}`);

    try {
      const content = await fs.readFile(filePath, 'utf-8');
      console.log(`  ✅ File read successfully (${content.length} chars)`);

      // Try parsing with different configurations
      const configs = [
        { sourceType: 'module', plugins: ['typescript', 'jsx'] },
        { sourceType: 'script', plugins: ['typescript', 'jsx'] },
        { sourceType: 'module', plugins: ['typescript'] },
        { sourceType: 'module', plugins: [] },
      ];

      let success = false;
      for (const config of configs) {
        try {
          const ast = parse(content, config);
          console.log(`  ✅ AST parsed with config: ${JSON.stringify(config)}`);
          success = true;
          break;
        } catch (parseError) {
          console.log(`  ❌ Config ${JSON.stringify(config)} failed: ${parseError.message.split('\n')[0]}`);
        }
      }

      if (!success) {
        console.log(`  🚨 ALL AST parsing attempts failed for ${filePath}`);
      }

    } catch (error) {
      console.log(`  ❌ File read error: ${error.message}`);
    }

    console.log('');
  }
}

debugAST().catch(console.error);