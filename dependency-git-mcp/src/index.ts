#!/usr/bin/env node

// DependencyGit MCP Server - "Git for Dependencies"
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from '@modelcontextprotocol/sdk/types.js';

import { Neo4jDatabase } from './database/neo4j.js';
import { MongoDatabase } from './database/mongodb.js';
import { DependencyGitCommands } from './tools/dep-commands.js';
import { InvisibleDependencyDetector } from './parsers/invisible-deps.js';
import { DependencyChangeTracker } from './core/change-tracker.js';
import { v4 as uuidv4 } from 'uuid';

class DependencyGitMCPServer {
  private server: Server;
  private neo4j: Neo4jDatabase;
  private mongo: MongoDatabase;
  private depCommands: DependencyGitCommands;
  private dependencyDetector: InvisibleDependencyDetector;
  private changeTracker: DependencyChangeTracker;
  constructor() {
    this.server = new Server(
      {
        name: 'dependency-git-mcp',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    // Initialize databases
    console.log('🔧 Starting with Neo4j and MongoDB');
    this.neo4j = new Neo4jDatabase();
    this.mongo = new MongoDatabase();

    this.depCommands = new DependencyGitCommands(this.neo4j, this.mongo);
    this.dependencyDetector = new InvisibleDependencyDetector();
    this.changeTracker = new DependencyChangeTracker(this.neo4j, this.mongo);

    this.setupHandlers();
  }

  private setupHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: this.getTools(),
    }));

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'dep_log':
            return await this.handleDepLog(args);

          case 'dep_blame':
            return await this.handleDepBlame(args);

          case 'dep_status':
            return await this.handleDepStatus(args);

          case 'dep_impact':
            return await this.handleDepImpact(args);

          case 'claude_fix_with_context':
            return await this.handleClaudeFixWithContext(args);

          case 'discover_invisible_deps':
            return await this.handleDiscoverInvisibleDeps(args);

          case 'track_change':
            return await this.handleTrackChange(args);

          case 'auto_track_changes':
            return await this.handleAutoTrackChanges(args);

          case 'start_real_time_tracking':
            return await this.handleStartRealTimeTracking(args);

          case 'stop_real_time_tracking':
            return await this.handleStopRealTimeTracking(args);

          case 'get_change_events':
            return await this.handleGetChangeEvents(args);

          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error executing ${name}: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
        };
      }
    });
  }

  private getTools(): Tool[] {
    return [
      {
        name: 'dep_log',
        description: 'Show dependency change timeline (like "git log")',
        inputSchema: {
          type: 'object',
          properties: {
            since: {
              type: 'string',
              description: 'Show commits since this date (ISO format)',
            },
            file: {
              type: 'string',
              description: 'Show commits affecting this file',
            },
            author: {
              type: 'string',
              description: 'Show commits by this author',
            },
            oneline: {
              type: 'boolean',
              description: 'Show compact one-line format',
            },
            limit: {
              type: 'number',
              description: 'Maximum number of commits to show',
            },
          },
        },
      },
      {
        name: 'dep_blame',
        description: 'Find what change caused a bug (like "git blame")',
        inputSchema: {
          type: 'object',
          properties: {
            file: {
              type: 'string',
              description: 'File to blame',
              required: true,
            },
            line: {
              type: 'number',
              description: 'Line number (optional)',
            },
            bugDescription: {
              type: 'string',
              description: 'Description of the bug',
            },
          },
          required: ['file'],
        },
      },
      {
        name: 'dep_status',
        description: 'Show current dependency state (like "git status")',
        inputSchema: {
          type: 'object',
          properties: {
            showInvisible: {
              type: 'boolean',
              description: 'Show invisible dependencies',
            },
          },
        },
      },
      {
        name: 'dep_impact',
        description: 'Preview what your change will affect',
        inputSchema: {
          type: 'object',
          properties: {
            targetFiles: {
              type: 'array',
              items: { type: 'string' },
              description: 'Files that will be changed',
              required: true,
            },
            fixDescription: {
              type: 'string',
              description: 'Description of the fix',
              required: true,
            },
            preview: {
              type: 'boolean',
              description: 'Preview mode (default: true)',
            },
          },
          required: ['targetFiles', 'fixDescription'],
        },
      },
      {
        name: 'claude_fix_with_context',
        description: 'Safe fix mode - Claude gets full dependency context',
        inputSchema: {
          type: 'object',
          properties: {
            bugDescription: {
              type: 'string',
              description: 'Description of the bug to fix',
              required: true,
            },
            file: {
              type: 'string',
              description: 'Primary file containing the bug',
            },
            riskTolerance: {
              type: 'string',
              enum: ['low', 'medium', 'high'],
              description: 'Risk tolerance for the fix',
            },
          },
          required: ['bugDescription'],
        },
      },
      {
        name: 'discover_invisible_deps',
        description: 'Find invisible dependencies (API calls, RMQ, DB)',
        inputSchema: {
          type: 'object',
          properties: {
            scanPath: {
              type: 'string',
              description: 'Path to scan for dependencies',
              required: true,
            },
            patterns: {
              type: 'array',
              items: { type: 'string' },
              description: 'Dependency patterns to look for (api, rmq, database)',
            },
            confidence: {
              type: 'number',
              description: 'Minimum confidence threshold (0-1)',
            },
          },
          required: ['scanPath'],
        },
      },
      {
        name: 'track_change',
        description: 'Record a dependency change',
        inputSchema: {
          type: 'object',
          properties: {
            files: {
              type: 'array',
              items: { type: 'string' },
              description: 'Files that were changed',
              required: true,
            },
            description: {
              type: 'string',
              description: 'Description of the change',
              required: true,
            },
            author: {
              type: 'string',
              description: 'Author of the change',
            },
          },
          required: ['files', 'description'],
        },
      },
      {
        name: 'auto_track_changes',
        description: 'Enable/disable automatic change tracking',
        inputSchema: {
          type: 'object',
          properties: {
            enabled: {
              type: 'boolean',
              description: 'Enable automatic tracking',
              required: true,
            },
            watchPatterns: {
              type: 'array',
              items: { type: 'string' },
              description: 'File patterns to watch',
            },
          },
          required: ['enabled'],
        },
      },
      {
        name: 'start_real_time_tracking',
        description: 'Start real-time dependency change tracking',
        inputSchema: {
          type: 'object',
          properties: {
            projectRoot: {
              type: 'string',
              description: 'Root directory of the project to track',
              required: true,
            },
            watchPatterns: {
              type: 'array',
              items: { type: 'string' },
              description: 'File patterns to watch (e.g., ["src/**/*.ts", "lib/**/*.js"])',
            },
            ignorePatterns: {
              type: 'array',
              items: { type: 'string' },
              description: 'Patterns to ignore (e.g., ["node_modules/**", ".git/**"])',
            },
          },
          required: ['projectRoot'],
        },
      },
      {
        name: 'stop_real_time_tracking',
        description: 'Stop real-time dependency change tracking',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'get_change_events',
        description: 'Get recent dependency change events',
        inputSchema: {
          type: 'object',
          properties: {
            limit: {
              type: 'number',
              description: 'Maximum number of events to return',
            },
            since: {
              type: 'string',
              description: 'Show events since this date (ISO format)',
            },
            file: {
              type: 'string',
              description: 'Filter by file name pattern',
            },
            type: {
              type: 'string',
              enum: ['added', 'modified', 'deleted'],
              description: 'Filter by change type',
            },
          },
        },
      },
    ];
  }

  // Tool handlers
  private async handleDepLog(args: any) {
    const result = await this.depCommands.depLog({
      since: args.since,
      file: args.file,
      author: args.author,
      oneline: args.oneline,
      limit: args.limit,
    });

    return {
      content: [
        {
          type: 'text',
          text: `# Dependency Log\n\n${result.formatted}\n\n**Total commits:** ${result.commits.length}`,
        },
      ],
    };
  }

  private async handleDepBlame(args: any) {
    const result = await this.depCommands.depBlame(args.file, {
      line: args.line,
      bugDescription: args.bugDescription,
    });

    const formattedOutput = [
      `# Dependency Blame: ${args.file}`,
      '',
      `**🔍 Bug Analysis:**`,
      `- **Likely Cause:** ${result.bugAnalysis.likelyCause}`,
      `- **Risk Level:** ${result.bugAnalysis.riskLevel}`,
      `- **Affected Systems:** ${result.bugAnalysis.affectedSystems.join(', ')}`,
      '',
      `**📝 Origin Commit:**`,
      `- **ID:** ${result.commit.id.substring(0, 8)}`,
      `- **Author:** ${result.commit.author}`,
      `- **Date:** ${result.commit.timestamp.toISOString()}`,
      `- **Message:** ${result.commit.message}`,
      '',
      `**🔗 Related Changes:**`,
      ...result.relatedCommits.map(commit =>
        `- ${commit.id.substring(0, 8)}: ${commit.message} (${commit.author})`
      ),
    ].join('\n');

    return {
      content: [{ type: 'text', text: formattedOutput }],
    };
  }

  private async handleDepStatus(args: any) {
    const result = await this.depCommands.depStatus(args.showInvisible);

    const formattedOutput = [
      `# Dependency Status`,
      '',
      `**Current Head:** ${result.currentHead}`,
      '',
      `**Health Check:**`,
      `- **Overall Risk:** ${result.healthCheck.riskLevel}`,
      `- **Circular Dependencies:** ${result.healthCheck.circularDependencies.length}`,
      `- **Missing Dependencies:** ${result.healthCheck.missingDependencies.length}`,
      '',
      args.showInvisible ? [
        `**Invisible Dependencies:**`,
        ...result.detectedDependencies.map(dep =>
          `- ${dep.source} → ${dep.target} (${dep.type}, confidence: ${dep.confidence})`
        ),
      ].join('\n') : '',
    ].join('\n');

    return {
      content: [{ type: 'text', text: formattedOutput }],
    };
  }

  private async handleDepImpact(args: any) {
    const result = await this.depCommands.depImpact(
      args.targetFiles,
      args.fixDescription,
      { preview: args.preview !== false }
    );

    const formattedOutput = [
      `# Dependency Impact Analysis`,
      '',
      `**🎯 Target Files:** ${args.targetFiles.join(', ')}`,
      `**📝 Fix Description:** ${args.fixDescription}`,
      `**⚠️ Risk Level:** ${result.riskLevel}`,
      '',
      `**🔄 Affected Systems:**`,
      ...result.affectedSystems.map(system => `- ${system}`),
      '',
      `**🚨 Danger Zones:**`,
      ...result.dangerZones.map(zone =>
        `- ${zone.file}: ${zone.reason} (${zone.affectedCount} dependencies)`
      ),
      '',
      `**💡 Recommendations:**`,
      ...result.recommendations.map(rec => `- ${rec}`),
      '',
      `**✅ Safety Checks:**`,
      ...result.safetyChecks.map(check => `- ${check}`),
    ].join('\n');

    return {
      content: [{ type: 'text', text: formattedOutput }],
    };
  }

  private async handleClaudeFixWithContext(args: any) {
    const result = await this.depCommands.claudeFixWithContext(
      args.bugDescription,
      args.file,
      args.riskTolerance || 'medium'
    );

    const formattedOutput = [
      `# Claude Fix Context`,
      '',
      `**🐛 Bug Description:** ${result.bugDescription}`,
      `**🎯 Recommended Approach:** ${result.recommendedApproach}`,
      '',
      `**📋 Safety Constraints:**`,
      ...result.safetyConstraints.map(constraint => `- ${constraint}`),
      '',
      `**🔗 Dependency Context:**`,
      `- **Incoming Dependencies:** ${result.dependencyContext.incoming.length}`,
      `- **Outgoing Dependencies:** ${result.dependencyContext.outgoing.length}`,
      '',
      `**📊 Impact Preview:**`,
      `- **Risk Level:** ${result.impactPreview.riskLevel}`,
      `- **Affected Systems:** ${result.impactPreview.affectedSystems.length}`,
      '',
      `**📚 Relevant Commits:**`,
      ...result.relevantCommits.slice(0, 3).map(commit =>
        `- ${commit.id.substring(0, 8)}: ${commit.message}`
      ),
    ].join('\n');

    return {
      content: [{ type: 'text', text: formattedOutput }],
    };
  }

  private async handleDiscoverInvisibleDeps(args: any) {
    const dependencies = await this.dependencyDetector.scanPath(args.scanPath, {
      scanPath: args.scanPath,
      patterns: args.patterns,
      confidence: args.confidence || 0.7,
      recursive: true,
    });

    // Save discovered dependencies
    for (const dep of dependencies) {
      await this.mongo.saveInvisibleDependency(dep);
    }

    const formattedOutput = [
      `# Invisible Dependencies Discovery`,
      '',
      `**📁 Scanned Path:** ${args.scanPath}`,
      `**🔍 Found:** ${dependencies.length} dependencies`,
      '',
      `**Dependencies by Type:**`,
      ...Object.entries(
        dependencies.reduce((acc, dep) => {
          acc[dep.type] = (acc[dep.type] || 0) + 1;
          return acc;
        }, {} as Record<string, number>)
      ).map(([type, count]) => `- ${type}: ${count}`),
      '',
      `**High Confidence Dependencies:**`,
      ...dependencies
        .filter(dep => dep.confidence > 0.8)
        .slice(0, 10)
        .map(dep => `- ${dep.source} → ${dep.target} (${dep.type}, ${dep.confidence})`),
    ].join('\n');

    return {
      content: [{ type: 'text', text: formattedOutput }],
    };
  }

  private async handleTrackChange(args: any) {
    // If real-time tracking is enabled, use the change tracker
    if (this.changeTracker.isTrackingEnabled()) {
      const changeEvent = await this.changeTracker.trackManualChange(
        args.files,
        args.description,
        args.author
      );

      return {
        content: [
          {
            type: 'text',
            text: `✅ Change tracked with dependency analysis: ${changeEvent.id.substring(0, 8)} - ${args.description}\n` +
                  `📊 Dependency changes: +${changeEvent.dependencyChanges.added.length} -${changeEvent.dependencyChanges.removed.length}`,
          },
        ],
      };
    }

    // Fallback to legacy tracking
    const commit = {
      id: uuidv4(),
      timestamp: new Date(),
      author: args.author || 'claude',
      message: args.description,
      parentCommits: [],
      affectedFiles: args.files,
      invisibleDeps: [],
      bugRisk: 'MEDIUM' as const,
      impactRadius: args.files.length,
      hash: this.generateHash(args.files.join('') + args.description),
    };

    await this.mongo.saveCommit(commit);
    await this.neo4j.createCommit(commit);

    return {
      content: [
        {
          type: 'text',
          text: `✅ Change tracked: ${commit.id.substring(0, 8)} - ${args.description}`,
        },
      ],
    };
  }

  private async handleAutoTrackChanges(args: any) {
    // For demo purposes, just acknowledge the setting
    const status = args.enabled ? 'enabled' : 'disabled';
    const patterns = args.watchPatterns ? ` (watching: ${args.watchPatterns.join(', ')})` : '';

    return {
      content: [
        {
          type: 'text',
          text: `✅ Auto-tracking ${status}${patterns}`,
        },
      ],
    };
  }

  private async handleStartRealTimeTracking(args: any) {
    try {
      const options = {
        projectRoot: args.projectRoot,
        watchPatterns: args.watchPatterns || ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
        ignorePatterns: args.ignorePatterns || ['node_modules/**', '.git/**', 'dist/**', 'build/**'],
        enabled: true,
      };

      await this.changeTracker.startTracking(options);

      return {
        content: [
          {
            type: 'text',
            text: `🔍 Real-time dependency tracking started!\n` +
                  `📁 Project: ${options.projectRoot}\n` +
                  `👀 Watching: ${options.watchPatterns.join(', ')}\n` +
                  `🚫 Ignoring: ${options.ignorePatterns.join(', ')}\n\n` +
                  `The system will now automatically:\n` +
                  `• Detect file changes in real-time\n` +
                  `• Update Neo4j dependency relationships\n` +
                  `• Log change events to MongoDB\n` +
                  `• Track silent dependencies (API calls, DB queries, etc.)\n` +
                  `• Provide autonomous change analysis`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `❌ Failed to start real-time tracking: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }

  private async handleStopRealTimeTracking(args: any) {
    try {
      await this.changeTracker.stopTracking();

      return {
        content: [
          {
            type: 'text',
            text: `🛑 Real-time dependency tracking stopped.\n` +
                  `All file watchers have been closed and resources cleaned up.`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `❌ Failed to stop tracking: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }

  private async handleGetChangeEvents(args: any) {
    try {
      const options = {
        limit: args.limit || 20,
        since: args.since ? new Date(args.since) : undefined,
        file: args.file,
        type: args.type,
      };

      const events = await this.mongo.getRecentChangeEvents(options);

      if (events.length === 0) {
        return {
          content: [
            {
              type: 'text',
              text: `📭 No change events found matching your criteria.`,
            },
          ],
        };
      }

      const formattedOutput = [
        `# Recent Dependency Change Events (${events.length} found)`,
        '',
        ...events.map(event => [
          `## ${event.type.toUpperCase()}: ${event.file}`,
          `**🕒 Time:** ${new Date(event.timestamp).toLocaleString()}`,
          `**👤 Author:** ${event.author}`,
          `**📊 Changes:** +${event.dependencyChanges.added.length} dependencies, -${event.dependencyChanges.removed.length} dependencies`,
          '',
          event.dependencyChanges.added.length > 0 ? [
            `**➕ Added Dependencies:**`,
            ...event.dependencyChanges.added.map((dep: any) =>
              `  • ${dep.source} → ${dep.target} (${dep.type})`
            ),
          ].join('\n') : '',
          '',
          event.dependencyChanges.removed.length > 0 ? [
            `**➖ Removed Dependencies:**`,
            ...event.dependencyChanges.removed.map((dep: any) =>
              `  • ${dep.source} → ${dep.target} (${dep.type})`
            ),
          ].join('\n') : '',
          '',
          `---`,
          '',
        ].join('\n')),
      ].join('\n');

      return {
        content: [
          {
            type: 'text',
            text: formattedOutput,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `❌ Failed to get change events: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }

  private generateHash(content: string): string {
    // Simple hash function for demo
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(16);
  }

  async start() {
    try {
      // Connect to databases
      await this.neo4j.connect();
      await this.mongo.connect();

      // Start the server
      const transport = new StdioServerTransport();
      await this.server.connect(transport);

      console.error('🚀 DependencyGit MCP Server started successfully');
      console.error('🔍 Git for Dependencies - Preventing "fix one, break three" disasters');
    } catch (error) {
      console.error('❌ Failed to start server:', error);
      process.exit(1);
    }
  }

  async shutdown() {
    await this.neo4j.close();
    await this.mongo.close();
  }
}

// Handle graceful shutdown
const server = new DependencyGitMCPServer();

process.on('SIGINT', async () => {
  console.error('\n🛑 Shutting down gracefully...');
  await server.shutdown();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.error('\n🛑 Shutting down gracefully...');
  await server.shutdown();
  process.exit(0);
});

// Start the server
server.start().catch((error) => {
  console.error('❌ Failed to start DependencyGit MCP Server:', error);
  process.exit(1);
});