// Invisible Dependency Detection - Static Analysis for API calls, RMQ, DB queries
import fs from 'fs-extra';
import * as path from 'path';
import { glob } from 'glob';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
// @ts-ignore - Fix ES modules compatibility
const traverseDefault = (traverse as any).default || traverse;
import * as t from '@babel/types';
import { InvisibleDependency, DependencyPattern, DiscoveryOptions } from '../core/types.js';

export class InvisibleDependencyDetector {
  private patterns: DependencyPattern[] = [
    // API Calls
    {
      name: 'fetch-api',
      type: 'api_call',
      patterns: [
        /fetch\s*\(\s*['"`]([^'"`]+)['"`]/g,
        /fetch\s*\(\s*`([^`]+)`/g,
      ],
      confidence: 0.9,
      examples: ['fetch("/api/users")', 'fetch(`/api/users/${id}`)'],
    },
    {
      name: 'axios-api',
      type: 'api_call',
      patterns: [
        /axios\.(get|post|put|delete|patch)\s*\(\s*['"`]([^'"`]+)['"`]/g,
        /axios\.(request|create)\s*\(\s*\{[^}]*url\s*:\s*['"`]([^'"`]+)['"`]/g,
      ],
      confidence: 0.95,
      examples: ['axios.get("/api/users")', 'axios.post("/api/login")'],
    },
    {
      name: 'http-module',
      type: 'api_call',
      patterns: [
        /http\.(get|request)\s*\(\s*['"`]([^'"`]+)['"`]/g,
        /https\.(get|request)\s*\(\s*['"`]([^'"`]+)['"`]/g,
      ],
      confidence: 0.85,
      examples: ['http.get("http://api.example.com")', 'https.request(options)'],
    },

    // Database Queries
    {
      name: 'mongodb-query',
      type: 'db_query',
      patterns: [
        /\.(find|findOne|insertOne|updateOne|deleteOne|aggregate)\s*\(/g,
        /db\.([a-zA-Z_][a-zA-Z0-9_]*)\.(find|insert|update|delete)/g,
      ],
      confidence: 0.8,
      examples: ['users.findOne()', 'db.users.find()'],
    },
    {
      name: 'sql-query',
      type: 'db_query',
      patterns: [
        /['"`]\s*(SELECT|INSERT|UPDATE|DELETE)\s+/gi,
        /query\s*\(\s*['"`][^'"`]*\b(SELECT|INSERT|UPDATE|DELETE)\b/gi,
      ],
      confidence: 0.9,
      examples: ['query("SELECT * FROM users")', '"INSERT INTO users"'],
    },

    // Message Queue (RabbitMQ, etc.)
    {
      name: 'rabbitmq-publish',
      type: 'rmq_publish',
      patterns: [
        /channel\.(publish|sendToQueue)\s*\(\s*['"`]([^'"`]+)['"`]/g,
        /\.(publish|send)\s*\(\s*['"`]([^'"`]+)['"`]/g,
      ],
      confidence: 0.85,
      examples: ['channel.publish("exchange", "routing.key")', 'queue.send("message")'],
    },
    {
      name: 'event-emit',
      type: 'rmq_publish',
      patterns: [
        /\.emit\s*\(\s*['"`]([^'"`]+)['"`]/g,
        /eventBus\.(publish|emit)\s*\(\s*['"`]([^'"`]+)['"`]/g,
      ],
      confidence: 0.7,
      examples: ['eventEmitter.emit("user.created")', 'eventBus.publish("order.placed")'],
    },

    // Environment Variables
    {
      name: 'env-vars',
      type: 'env_var',
      patterns: [
        /process\.env\.([A-Z_][A-Z0-9_]*)/g,
        /import\.meta\.env\.([A-Z_][A-Z0-9_]*)/g,
      ],
      confidence: 0.95,
      examples: ['process.env.DATABASE_URL', 'import.meta.env.VITE_API_URL'],
    },

    // External Services
    {
      name: 'external-service',
      type: 'external_service',
      patterns: [
        /https?:\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
      ],
      confidence: 0.6,
      examples: ['https://api.stripe.com', 'http://localhost:3000'],
    },

    // Import Dependencies
    {
      name: 'es6-import',
      type: 'import_dependency',
      patterns: [
        /import\s+(?:{[^}]*}|\*\s+as\s+\w+|\w+)\s+from\s+['"`]([^'"`]+)['"`]/g,
        /import\s+['"`]([^'"`]+)['"`]/g,
      ],
      confidence: 0.95,
      examples: ['import { Service } from "./service"', 'import "./styles.css"'],
    },
    {
      name: 'require-import',
      type: 'import_dependency',
      patterns: [
        /require\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g,
      ],
      confidence: 0.95,
      examples: ['require("./module")', 'require("express")'],
    },
    {
      name: 'dynamic-import',
      type: 'import_dependency',
      patterns: [
        /import\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g,
      ],
      confidence: 0.9,
      examples: ['import("./lazy-component")', 'import("../utils")'],
    },
  ];

  async scanPath(scanPath: string, options: DiscoveryOptions): Promise<InvisibleDependency[]> {
    const dependencies: InvisibleDependency[] = [];

    try {
      // Get all TypeScript files to scan
      const filePattern = path.join(scanPath, '**/*.ts');
      const files = await glob(filePattern, {
        ignore: [
          '**/node_modules/**',
          '**/dist/**',
          '**/.git/**',
          '**/build/**',
          '**/coverage/**',
          '**/.next/**',
          '**/target/**'
        ]
      });

      console.log(`🔍 Scanning ${files.length} files for invisible dependencies...`);

      for (const filePath of files) {
        const fileDeps = await this.scanFile(filePath, options);
        dependencies.push(...fileDeps);
      }

      // Filter by confidence threshold
      const filtered = dependencies.filter(dep => dep.confidence >= (options.confidence || 0.7));

      console.log(`✅ Found ${filtered.length} invisible dependencies (confidence >= ${options.confidence || 0.7})`);

      return filtered;
    } catch (error) {
      console.error(`❌ Error scanning path ${scanPath}:`, error);
      return [];
    }
  }

  private async scanFile(filePath: string, options: DiscoveryOptions): Promise<InvisibleDependency[]> {
    const dependencies: InvisibleDependency[] = [];

    try {
      const content = await fs.readFile(filePath, 'utf-8');
      const extension = path.extname(filePath);

      // Use different scanning methods based on file type
      if (['.js', '.ts', '.jsx', '.tsx'].includes(extension)) {
        dependencies.push(...this.scanJavaScriptFile(filePath, content, options));
      } else {
        dependencies.push(...this.scanGenericFile(filePath, content, options));
      }

      return dependencies;
    } catch (error) {
      console.error(`❌ Error scanning file ${filePath}:`, error);
      return [];
    }
  }

  private scanJavaScriptFile(filePath: string, content: string, options: DiscoveryOptions): InvisibleDependency[] {
    const dependencies: InvisibleDependency[] = [];

    try {
      // First, try regex-based scanning
      dependencies.push(...this.scanGenericFile(filePath, content, options));

      // Then, try AST-based scanning for more accurate results
      try {
        const ast = parse(content, {
          sourceType: 'module',
          plugins: ['typescript', 'jsx'],
          errorRecovery: true,
        });

        traverseDefault(ast, {
          CallExpression: (path: any) => {
            const deps = this.analyzeCallExpression(filePath, path.node, content);
            dependencies.push(...deps);
          },
          MemberExpression: (path: any) => {
            const deps = this.analyzeMemberExpression(filePath, path.node, content);
            dependencies.push(...deps);
          },
          ImportDeclaration: (path: any) => {
            const deps = this.analyzeImportDeclaration(filePath, path.node, content);
            dependencies.push(...deps);
          },
        });
      } catch (astError) {
        // If AST parsing fails, we still have regex results
        console.warn(`⚠️ AST parsing failed for ${filePath}: ${astError instanceof Error ? astError.message : astError}, using regex only`);
      }
    } catch (error) {
      console.error(`❌ Error scanning JavaScript file ${filePath}:`, error);
    }

    return this.deduplicateDependencies(dependencies);
  }

  private scanGenericFile(filePath: string, content: string, options: DiscoveryOptions): InvisibleDependency[] {
    const dependencies: InvisibleDependency[] = [];

    // Filter patterns based on options
    const patternsToUse = options.patterns
      ? this.patterns.filter(p => options.patterns!.includes(p.type))
      : this.patterns;

    for (const pattern of patternsToUse) {
      for (const regex of pattern.patterns) {
        let match;
        const regexCopy = new RegExp(regex.source, regex.flags);

        while ((match = regexCopy.exec(content)) !== null) {
          const target = match[1] || match[2] || match[0];
          const example = match[0];

          dependencies.push({
            type: pattern.type,
            source: filePath,
            target: target.trim(),
            pattern: pattern.name,
            confidence: pattern.confidence,
            detectedAt: new Date(),
            examples: [example.trim()],
          });
        }
      }
    }

    return dependencies;
  }

  private analyzeCallExpression(filePath: string, node: t.CallExpression, content: string): InvisibleDependency[] {
    const dependencies: InvisibleDependency[] = [];

    // Analyze function calls like fetch(), axios.get(), etc.
    if (t.isIdentifier(node.callee) && node.callee.name === 'fetch') {
      const urlArg = node.arguments[0];
      if (t.isStringLiteral(urlArg)) {
        dependencies.push({
          type: 'api_call',
          source: filePath,
          target: urlArg.value,
          pattern: 'ast-fetch',
          confidence: 0.95,
          detectedAt: new Date(),
          examples: [this.getCodeSnippet(content, node)],
        });
      }
    }

    // Analyze member expressions like axios.get(), channel.publish()
    if (t.isMemberExpression(node.callee)) {
      const deps = this.analyzeMemberCallExpression(filePath, node, content);
      dependencies.push(...deps);
    }

    return dependencies;
  }

  private analyzeMemberExpression(filePath: string, node: t.MemberExpression, content: string): InvisibleDependency[] {
    const dependencies: InvisibleDependency[] = [];

    // Analyze process.env access
    if (
      t.isMemberExpression(node.object) &&
      t.isIdentifier(node.object.object, { name: 'process' }) &&
      t.isIdentifier(node.object.property, { name: 'env' }) &&
      t.isIdentifier(node.property)
    ) {
      dependencies.push({
        type: 'env_var',
        source: filePath,
        target: node.property.name,
        pattern: 'ast-env-var',
        confidence: 0.98,
        detectedAt: new Date(),
        examples: [this.getCodeSnippet(content, node)],
      });
    }

    return dependencies;
  }

  private analyzeMemberCallExpression(filePath: string, node: t.CallExpression, content: string): InvisibleDependency[] {
    const dependencies: InvisibleDependency[] = [];

    if (!t.isMemberExpression(node.callee)) return dependencies;

    const object = node.callee.object;
    const property = node.callee.property;

    // axios.method() calls
    if (t.isIdentifier(object, { name: 'axios' }) && t.isIdentifier(property)) {
      const urlArg = node.arguments[0];
      if (t.isStringLiteral(urlArg)) {
        dependencies.push({
          type: 'api_call',
          source: filePath,
          target: urlArg.value,
          pattern: 'ast-axios',
          confidence: 0.95,
          detectedAt: new Date(),
          examples: [this.getCodeSnippet(content, node)],
        });
      }
    }

    // channel.publish() calls
    if (
      t.isIdentifier(property) &&
      ['publish', 'sendToQueue', 'send', 'emit'].includes(property.name)
    ) {
      const targetArg = node.arguments[0] || node.arguments[1];
      if (t.isStringLiteral(targetArg)) {
        dependencies.push({
          type: 'rmq_publish',
          source: filePath,
          target: targetArg.value,
          pattern: 'ast-message-queue',
          confidence: 0.85,
          detectedAt: new Date(),
          examples: [this.getCodeSnippet(content, node)],
        });
      }
    }

    return dependencies;
  }

  private analyzeImportDeclaration(filePath: string, node: t.ImportDeclaration, content: string): InvisibleDependency[] {
    const dependencies: InvisibleDependency[] = [];

    if (t.isStringLiteral(node.source)) {
      const importPath = node.source.value;

      // Determine confidence based on import type
      let confidence = 0.95;
      if (importPath.startsWith('.') || importPath.startsWith('/')) {
        confidence = 0.98; // Local imports are very reliable
      } else if (importPath.includes('@')) {
        confidence = 0.90; // Scoped packages
      }

      dependencies.push({
        type: 'import_dependency',
        source: filePath,
        target: importPath,
        pattern: 'ast-import-declaration',
        confidence,
        detectedAt: new Date(),
        examples: [this.getCodeSnippet(content, node)],
      });
    }

    return dependencies;
  }

  private getCodeSnippet(content: string, node: t.Node): string {
    if (node.start === null || node.end === null) return '';
    return content.slice(node.start, node.end);
  }

  private deduplicateDependencies(dependencies: InvisibleDependency[]): InvisibleDependency[] {
    const seen = new Map<string, InvisibleDependency>();

    for (const dep of dependencies) {
      const key = `${dep.source}:${dep.target}:${dep.type}`;
      const existing = seen.get(key);

      if (!existing || dep.confidence > existing.confidence) {
        seen.set(key, dep);
      } else if (existing && dep.confidence === existing.confidence) {
        // Merge examples
        existing.examples.push(...dep.examples);
        existing.examples = [...new Set(existing.examples)];
      }
    }

    return Array.from(seen.values());
  }

  // Add custom patterns for specific projects
  addCustomPattern(pattern: DependencyPattern): void {
    this.patterns.push(pattern);
  }

  // Get all detected patterns
  getPatterns(): DependencyPattern[] {
    return this.patterns;
  }

  // Get patterns by type
  getPatternsByType(type: InvisibleDependency['type']): DependencyPattern[] {
    return this.patterns.filter(p => p.type === type);
  }
}