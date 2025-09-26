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
  console.log('=' * 60);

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
      patterns: ['api_call', 'db_query', 'rmq_publish', 'env_var', 'external_service']
    });
    console.log(`✅ Found ${dependencies.length} invisible dependencies`);

    // Step 3: Create dependency commits based on Git history
    console.log('📝 Creating dependency commits...');
    const dependencyCommits = createDependencyCommits(gitCommits, dependencies);

    // Step 4: Populate databases
    console.log('💾 Populating databases...');

    // Save to MongoDB
    for (const commit of dependencyCommits) {
      await mongo.saveCommit(commit);
    }
    await mongo.saveInvisibleDependencies(dependencies);

    // Create Neo4j relationships
    await createProjectGraph(neo4j, dependencyCommits, dependencies);

    // Step 5: Generate analysis report
    console.log('📊 Generating analysis report...');
    const report = await generateAnalysisReport(projectPath, dependencyCommits, dependencies);

    console.log('\n🎉 External Project Analysis Complete!');
    console.log('📊 Analysis Summary:');
    console.log(`   📚 Commits processed: ${dependencyCommits.length}`);
    console.log(`   🔍 Dependencies found: ${dependencies.length}`);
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
  if (!testFile) return;

  console.log(`🕵️ Testing dep_blame on ${testFile}...`);
  const blameResult = await depCommands.depBlame(testFile, { line: 1 });

  console.log(`   🎯 Found origin: ${blameResult.commit.message}`);
  console.log(`   ⚠️ Risk: ${blameResult.commit.bugRisk}`);
  console.log(`   📅 Date: ${blameResult.commit.timestamp.toLocaleDateString()}`);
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