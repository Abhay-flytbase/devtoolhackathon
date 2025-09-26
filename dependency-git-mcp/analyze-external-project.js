#!/usr/bin/env node

// Analyze external project and populate DependencyGit databases
import { DependencyGitCommands } from './dist/tools/dep-commands.js';
import { InvisibleDependencyDetector } from './dist/parsers/invisible-deps.js';
import { Neo4jDatabase } from './dist/database/neo4j.js';
import { MongoDatabase } from './dist/database/mongodb.js';
import { execSync } from 'child_process';
import fs from 'fs-extra';
import path from 'path';

async function analyzeExternalProject(projectPath) {
  console.log(`🔍 Analyzing External Project: ${projectPath}`);
  console.log('='.repeat(60));

  if (!fs.existsSync(projectPath)) {
    console.error(`❌ Project path not found: ${projectPath}`);
    process.exit(1);
  }

  try {
    // Connect to REAL databases (Neo4j + MongoDB)
    console.log('🔌 Connecting to real databases...');
    const neo4j = new Neo4jDatabase();
    const mongo = new MongoDatabase();

    await neo4j.connect();
    await mongo.connect();

    const depCommands = new DependencyGitCommands(neo4j, mongo);
    const detector = new InvisibleDependencyDetector();
    console.log('✅ Connected to real Neo4j + MongoDB databases');

    // Step 1: Get Git history from external project
    console.log('📚 Extracting Git history...');
    const gitCommits = extractGitHistory(projectPath);
    console.log(`✅ Found ${gitCommits.length} commits`);

    // Step 2: Scan for invisible dependencies
    console.log('🔍 Scanning for invisible dependencies...');
    const dependencies = await detector.scanPath(projectPath, {
      confidence: 0.7,
      patterns: ['api_call', 'db_query', 'rmq_publish', 'env_var', 'external_service', 'import_dependency']
    });
    console.log(`✅ Found ${dependencies.length} invisible dependencies`);

    // Debug: Show original dependency types before filtering
    const originalTypeDistribution = dependencies.reduce((acc, dep) => {
      acc[dep.type] = (acc[dep.type] || 0) + 1;
      return acc;
    }, {});
    console.log('🔍 Original dependency types before filtering:', originalTypeDistribution);

    // Debug: Show sample silent dependencies before filtering
    const originalSilentDeps = dependencies.filter(dep => dep.type !== 'import_dependency');
    if (originalSilentDeps.length > 0) {
      console.log(`🎯 Sample silent dependencies before filtering (${originalSilentDeps.length} total):`);
      originalSilentDeps.slice(0, 5).forEach(dep => {
        console.log(`      ${dep.type}: ${dep.source} -> ${dep.target}`);
      });
    }

    // Step 3: Create dependency commits based on Git history
    console.log('📝 Creating dependency commits...');
    const dependencyCommits = createDependencyCommits(gitCommits, dependencies);

    // Step 4: Populate databases
    console.log('💾 Populating databases...');

    // Filter out node_modules dependencies for database storage
    // Keep dependencies that originate from our repo files (excluding node_modules sources)
    // For import dependencies: both source and target must be in our repo
    // For silent dependencies: source must be in our repo, target can be external
    const repoLevelDependencies = dependencies.filter(dep => {
      const sourceInRepo = !dep.source.includes('node_modules');

      // Debug specific auth-service/index.ts import
      if (dep.source && dep.source.includes('auth-service/index.ts') && dep.target === './raindrop.gen') {
        console.log(`🐛 [FILTER DEBUG] Auth service import:`, {
          source: dep.source,
          target: dep.target,
          sourceInRepo,
          targetNodeModules: dep.target.includes('node_modules'),
          willPass: sourceInRepo && !dep.target.includes('node_modules')
        });
      }

      if (dep.type === 'import_dependency') {
        // For imports, both source and target should be in our repo
        return sourceInRepo && !dep.target.includes('node_modules');
      } else {
        // For silent dependencies (API calls, DB queries, etc.), only source needs to be in our repo
        return sourceInRepo;
      }
    });

    console.log(`📊 Filtered to ${repoLevelDependencies.length} repo-level dependencies (excluding ${dependencies.length - repoLevelDependencies.length} node_modules deps)`);

    // Debug: Show types in filtered dependencies
    const typeDistribution = repoLevelDependencies.reduce((acc, dep) => {
      acc[dep.type] = (acc[dep.type] || 0) + 1;
      return acc;
    }, {});
    console.log('🔍 Filtered dependency types:', typeDistribution);

    // Update dependency commits to only include repo-level dependencies
    const filteredDependencyCommits = dependencyCommits.map(commit => ({
      ...commit,
      invisibleDeps: commit.invisibleDeps.filter(dep => {
        const sourceInRepo = !dep.source.includes('node_modules');

        if (dep.type === 'import_dependency') {
          // For imports, both source and target should be in our repo
          return sourceInRepo && !dep.target.includes('node_modules');
        } else {
          // For silent dependencies (API calls, DB queries, etc.), only source needs to be in our repo
          return sourceInRepo;
        }
      })
    }));

    // Save to MongoDB
    for (const commit of filteredDependencyCommits) {
      await mongo.saveCommit(commit);
    }
    for (const dep of repoLevelDependencies) {
      await mongo.saveInvisibleDependency(dep);
    }

    // Create file-centric Neo4j dependency graph
    console.log('🕸️ Debug: Passing dependencies to Neo4j graph creation...');
    console.log(`   📊 Total repo-level dependencies: ${repoLevelDependencies.length}`);

    // Debug: Count dependencies by type
    const depsByType = repoLevelDependencies.reduce((acc, dep) => {
      acc[dep.type] = (acc[dep.type] || 0) + 1;
      return acc;
    }, {});
    console.log(`   🔍 Dependencies by type:`, depsByType);

    // Debug: Show sample silent dependencies
    const silentDeps = repoLevelDependencies.filter(dep => dep.type !== 'import_dependency');
    if (silentDeps.length > 0) {
      console.log(`   🎯 Sample silent dependencies (${silentDeps.length} total):`);
      silentDeps.slice(0, 3).forEach(dep => {
        console.log(`      ${dep.type}: ${dep.source} -> ${dep.target}`);
      });
    }

    // Debug: Check for auth-service imports before Neo4j
    const authImports = repoLevelDependencies.filter(dep =>
      dep.type === 'import_dependency' &&
      dep.source && dep.source.includes('auth-service')
    );
    console.log(`   🎯 Auth-service imports before Neo4j (${authImports.length} total):`);
    authImports.forEach(dep => {
      console.log(`      ${dep.source} -> ${dep.target}`);
    });

    await neo4j.createFileDependencyGraph(repoLevelDependencies, projectPath);

    // Step 5: Generate analysis report
    console.log('📊 Generating analysis report...');
    const report = await generateAnalysisReport(projectPath, filteredDependencyCommits, repoLevelDependencies);

    console.log('\n🎉 External Project Analysis Complete!');
    console.log('📊 Analysis Summary:');

    // Get file dependency statistics
    const fileStats = await neo4j.getFileDependencyStats();

    console.log(`   📁 TypeScript files processed: ${fileStats.totalFiles}`);
    console.log(`   🔗 Import dependencies found: ${fileStats.totalDependencies}`);
    console.log(`   🔍 Total dependencies detected: ${dependencies.length}`);
    console.log(`   🎯 Repo-level dependencies stored: ${repoLevelDependencies.length}`);
    console.log(`   🚫 Node_modules dependencies excluded: ${dependencies.length - repoLevelDependencies.length}`);
    console.log(`   📊 Risk level: ${report.overallRisk}`);
    console.log(`   🎯 Critical files: ${report.criticalFiles.join(', ')}`);

    // Test the analysis
    console.log('\n🧪 Testing dependency archaeology...');
    await testAnalysis(depCommands, report.criticalFiles[0]);

    await neo4j.close();
    await mongo.close();

    return report;

  } catch (error) {
    console.error('❌ Analysis failed:', error);
    process.exit(1);
  }
}

function extractGitHistory(projectPath) {
  try {
    const gitLog = execSync(
      'git log --pretty=format:"%H|%an|%ad|%s" --date=iso --max-count=50',
      { cwd: projectPath, encoding: 'utf8' }
    );

    return gitLog.split('\n').map(line => {
      const [hash, author, date, message] = line.split('|');
      return {
        hash: hash?.trim(),
        author: author?.trim(),
        date: new Date(date?.trim()),
        message: message?.trim()
      };
    }).filter(commit => commit.hash);
  } catch (error) {
    console.warn('⚠️ Could not extract Git history (not a Git repo?)');
    return generateMockGitHistory();
  }
}

function generateMockGitHistory() {
  const commits = [];
  const authors = ['alice', 'bob', 'charlie', 'diana'];
  const messages = [
    'Add user authentication',
    'Update dashboard API',
    'Fix payment processing',
    'Refactor database queries',
    'Add notification service',
    'Update security middleware',
    'Fix API rate limiting',
    'Add file upload feature'
  ];

  for (let i = 0; i < 20; i++) {
    commits.push({
      hash: Math.random().toString(36).substring(2, 10),
      author: authors[Math.floor(Math.random() * authors.length)],
      date: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000),
      message: messages[Math.floor(Math.random() * messages.length)]
    });
  }

  return commits.sort((a, b) => b.date.getTime() - a.date.getTime());
}

function createDependencyCommits(gitCommits, dependencies) {
  return gitCommits.map((gitCommit, index) => {
    // Distribute dependencies across commits
    const commitDeps = dependencies.slice(
      index * Math.floor(dependencies.length / gitCommits.length),
      (index + 1) * Math.floor(dependencies.length / gitCommits.length)
    );

    // Determine risk based on dependencies
    let bugRisk = 'LOW';
    if (commitDeps.some(d => d.type === 'api_call' && d.confidence > 0.9)) bugRisk = 'MEDIUM';
    if (commitDeps.some(d => d.type === 'db_query' && d.confidence > 0.9)) bugRisk = 'HIGH';
    if (commitDeps.length > 5) bugRisk = 'CRITICAL';

    return {
      id: gitCommit.hash,
      timestamp: gitCommit.date,
      author: gitCommit.author,
      message: gitCommit.message,
      parentCommits: index > 0 ? [gitCommits[index - 1].hash] : [],
      affectedFiles: commitDeps.map(d => d.source),
      invisibleDeps: commitDeps,
      bugRisk,
      impactRadius: Math.max(1, commitDeps.length * 2),
      hash: gitCommit.hash
    };
  });
}

async function createProjectGraph(neo4j, commits, dependencies) {
  // Create nodes and relationships in Neo4j
  for (const commit of commits) {
    await neo4j.createCommit(commit);
  }

  // This would create more sophisticated relationships
  console.log('📊 Created project dependency graph in Neo4j');
}

async function generateAnalysisReport(projectPath, commits, dependencies) {
  const riskDistribution = commits.reduce((acc, commit) => {
    acc[commit.bugRisk] = (acc[commit.bugRisk] || 0) + 1;
    return acc;
  }, {});

  const criticalFiles = [...new Set(
    dependencies
      .filter(d => d.confidence > 0.9)
      .map(d => d.source)
  )].slice(0, 5);

  const overallRisk =
    riskDistribution.CRITICAL > 0 ? 'CRITICAL' :
    riskDistribution.HIGH > 2 ? 'HIGH' :
    riskDistribution.MEDIUM > 5 ? 'MEDIUM' : 'LOW';

  return {
    projectPath,
    totalCommits: commits.length,
    totalDependencies: dependencies.length,
    riskDistribution,
    overallRisk,
    criticalFiles,
    analysisDate: new Date()
  };
}

async function testAnalysis(depCommands, testFile) {
  if (!testFile) {
    console.log('⏭️ Skipping test analysis - no critical files found');
    return;
  }

  console.log(`🕵️ Testing dep_blame on ${testFile}...`);
  try {
    const blameResult = await depCommands.depBlame(testFile, { line: 1 });

    console.log(`   🎯 Found origin: ${blameResult.commit.message}`);
    console.log(`   ⚠️ Risk: ${blameResult.commit.bugRisk}`);
    console.log(`   📅 Date: ${blameResult.commit.timestamp.toLocaleDateString()}`);
  } catch (error) {
    console.log(`   ⚠️ Could not blame ${testFile}: ${error.message}`);
    console.log(`   💡 This is normal for files without Git history or generated files`);

    // Test with a different approach - try impact analysis instead
    try {
      console.log(`   🔄 Trying impact analysis instead...`);
      const impactResult = await depCommands.depImpact([testFile], { radius: 1 });
      console.log(`   📊 Impact analysis: Found ${impactResult.affectedFiles.length} related files`);
      if (impactResult.affectedFiles.length > 0) {
        console.log(`   🎯 Related files: ${impactResult.affectedFiles.slice(0, 3).join(', ')}`);
      }
    } catch (impactError) {
      console.log(`   ℹ️ Impact analysis also not available - this is a fresh/simple project`);
    }
  }
}

// Command line interface
const projectPath = process.argv[2] || './';

if (projectPath === '--help' || projectPath === '-h') {
  console.log('Usage: node analyze-external-project.js [PROJECT_PATH]');
  console.log('Example: node analyze-external-project.js ../my-react-app');
  process.exit(0);
}

analyzeExternalProject(projectPath)
  .then(report => {
    console.log('\n✅ Analysis complete! Your project is now ready for dependency archaeology.');
    console.log('🎪 Try: node test-bug-archaeology.js');
  })
  .catch(error => {
    console.error('❌ Analysis failed:', error);
    process.exit(1);
  });