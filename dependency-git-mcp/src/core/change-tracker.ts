// Real-time dependency change tracking system
import * as fs from 'fs';
import * as path from 'path';
import { watch, FSWatcher } from 'chokidar';
import { Neo4jDatabase } from '../database/neo4j.js';
import { MongoDatabase } from '../database/mongodb.js';
import { InvisibleDependencyDetector } from '../parsers/invisible-deps.js';
import { InvisibleDependency } from './types.js';
import { v4 as uuidv4 } from 'uuid';

export interface ChangeEvent {
  id: string;
  timestamp: Date;
  type: 'added' | 'modified' | 'deleted';
  file: string;
  author?: string;
  dependencyChanges: {
    added: Array<{ source: string; target: string; type: string }>;
    removed: Array<{ source: string; target: string; type: string }>;
  };
}

export interface TrackingOptions {
  projectRoot: string;
  watchPatterns: string[];
  ignorePatterns?: string[];
  enabled: boolean;
}

export class DependencyChangeTracker {
  private neo4j: Neo4jDatabase;
  private mongo: MongoDatabase;
  private detector: InvisibleDependencyDetector;
  private watcher?: FSWatcher;
  private isTracking = false;
  private options?: TrackingOptions;
  private fileDependencyCache = new Map<string, any[]>();

  constructor(neo4j: Neo4jDatabase, mongo: MongoDatabase) {
    this.neo4j = neo4j;
    this.mongo = mongo;
    this.detector = new InvisibleDependencyDetector();
  }

  async startTracking(options: TrackingOptions): Promise<void> {
    if (this.isTracking) {
      throw new Error('Change tracking is already enabled');
    }

    this.options = options;
    this.isTracking = true;

    console.log('🔍 Starting real-time dependency tracking...');
    console.log(`📁 Project root: ${options.projectRoot}`);
    console.log(`👀 Watching patterns: ${options.watchPatterns.join(', ')}`);

    // Initialize dependency cache for existing files
    await this.buildInitialDependencyCache();

    // Set up file watcher
    this.watcher = watch(options.watchPatterns, {
      cwd: options.projectRoot,
      ignored: options.ignorePatterns || ['node_modules/**', '.git/**', 'dist/**'],
      ignoreInitial: true,
      persistent: true,
    });

    this.watcher
      .on('add', (filePath: string) => this.handleFileChange('added', filePath))
      .on('change', (filePath: string) => this.handleFileChange('modified', filePath))
      .on('unlink', (filePath: string) => this.handleFileChange('deleted', filePath))
      .on('error', (error: any) => console.error('❌ File watcher error:', error));

    console.log('✅ Real-time dependency tracking started');
  }

  async stopTracking(): Promise<void> {
    if (!this.isTracking) {
      return;
    }

    if (this.watcher) {
      await this.watcher.close();
      this.watcher = undefined;
    }

    this.isTracking = false;
    this.fileDependencyCache.clear();
    console.log('🛑 Real-time dependency tracking stopped');
  }

  private async buildInitialDependencyCache(): Promise<void> {
    if (!this.options) return;

    console.log('🔄 Building initial dependency cache...');

    // Get all TypeScript/JavaScript files in the project
    const files = this.findSourceFiles(this.options.projectRoot);

    for (const file of files) {
      try {
        const absolutePath = path.resolve(this.options.projectRoot, file);
        const dependencies = await this.detector.scanPath(absolutePath, {
          scanPath: absolutePath,
          confidence: 0.7,
          patterns: ['import_dependency', 'api_call', 'db_query', 'rmq_publish', 'env_var']
        });

        this.fileDependencyCache.set(file, dependencies);
      } catch (error) {
        console.warn(`⚠️ Failed to cache dependencies for ${file}: ${error}`);
      }
    }

    console.log(`✅ Cached dependencies for ${this.fileDependencyCache.size} files`);
  }

  private findSourceFiles(rootPath: string): string[] {
    const files: string[] = [];
    const extensions = ['.ts', '.js', '.tsx', '.jsx'];

    const traverse = (dir: string, relativePath = '') => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relativeFilePath = path.join(relativePath, entry.name);

        if (entry.isDirectory() &&
            !entry.name.startsWith('.') &&
            entry.name !== 'node_modules' &&
            entry.name !== 'dist') {
          traverse(fullPath, relativeFilePath);
        } else if (entry.isFile() && extensions.includes(path.extname(entry.name))) {
          files.push(relativeFilePath);
        }
      }
    };

    traverse(rootPath);
    return files;
  }

  private async handleFileChange(type: 'added' | 'modified' | 'deleted', filePath: string): Promise<void> {
    if (!this.options) return;

    const absolutePath = path.resolve(this.options.projectRoot, filePath);
    console.log(`📝 Detected ${type}: ${filePath}`);

    try {
      const changeEvent: ChangeEvent = {
        id: uuidv4(),
        timestamp: new Date(),
        type,
        file: filePath,
        author: process.env.USER || 'unknown',
        dependencyChanges: {
          added: [],
          removed: []
        }
      };

      if (type === 'deleted') {
        // Handle file deletion - remove all relationships
        await this.handleFileDeletion(filePath, changeEvent);
      } else {
        // Handle file addition or modification
        await this.handleFileModification(filePath, absolutePath, changeEvent);
      }

      // Log the change event
      await this.logChangeEvent(changeEvent);

      // If there were dependency changes, update the graph
      if (changeEvent.dependencyChanges.added.length > 0 ||
          changeEvent.dependencyChanges.removed.length > 0) {
        console.log(`🔄 Dependency changes detected in ${filePath}:`);
        console.log(`  ➕ Added: ${changeEvent.dependencyChanges.added.length}`);
        console.log(`  ➖ Removed: ${changeEvent.dependencyChanges.removed.length}`);
      }

    } catch (error) {
      console.error(`❌ Error handling change for ${filePath}: ${error}`);
    }
  }

  private async handleFileDeletion(filePath: string, changeEvent: ChangeEvent): Promise<void> {
    // Get cached dependencies before removing them
    const cachedDeps = this.fileDependencyCache.get(filePath) || [];

    // Mark all cached dependencies as removed
    changeEvent.dependencyChanges.removed = cachedDeps.map(dep => ({
      source: dep.source,
      target: dep.target,
      type: dep.type
    }));

    // Remove file node and all its relationships from Neo4j
    await this.neo4j.removeFileNode(filePath);

    // Remove from cache
    this.fileDependencyCache.delete(filePath);
  }

  private async handleFileModification(filePath: string, absolutePath: string, changeEvent: ChangeEvent): Promise<void> {
    // Scan for current dependencies
    const currentDeps = await this.detector.scanPath(absolutePath, {
      scanPath: absolutePath,
      confidence: 0.7,
      patterns: ['import_dependency', 'api_call', 'db_query', 'rmq_publish', 'env_var']
    });

    // Get cached dependencies (previous state)
    const cachedDeps = this.fileDependencyCache.get(filePath) || [];

    // Compare dependencies to find changes
    const { added, removed } = this.compareDependencies(cachedDeps, currentDeps);

    changeEvent.dependencyChanges.added = added.map(dep => ({
      source: dep.source,
      target: dep.target,
      type: dep.type
    }));

    changeEvent.dependencyChanges.removed = removed.map(dep => ({
      source: dep.source,
      target: dep.target,
      type: dep.type
    }));

    // Update Neo4j graph
    if (added.length > 0) {
      await this.neo4j.addDependencyRelationships(added, this.options!.projectRoot);
    }

    if (removed.length > 0) {
      await this.neo4j.removeDependencyRelationships(removed);
    }

    // Update cache
    this.fileDependencyCache.set(filePath, currentDeps);

    // Save new dependencies to MongoDB
    for (const dep of added) {
      await this.mongo.saveInvisibleDependency(dep);
    }
  }

  private compareDependencies(oldDeps: any[], newDeps: any[]): { added: any[], removed: any[] } {
    const oldDepMap = new Map(oldDeps.map(dep =>
      [`${dep.source}:${dep.target}:${dep.type}`, dep]));
    const newDepMap = new Map(newDeps.map(dep =>
      [`${dep.source}:${dep.target}:${dep.type}`, dep]));

    const added = newDeps.filter(dep =>
      !oldDepMap.has(`${dep.source}:${dep.target}:${dep.type}`));
    const removed = oldDeps.filter(dep =>
      !newDepMap.has(`${dep.source}:${dep.target}:${dep.type}`));

    return { added, removed };
  }

  private async logChangeEvent(changeEvent: ChangeEvent): Promise<void> {
    // Create a dependency commit for the change
    const commit = {
      id: changeEvent.id,
      timestamp: changeEvent.timestamp,
      author: changeEvent.author || 'unknown',
      message: `${changeEvent.type}: ${changeEvent.file}`,
      parentCommits: [],
      affectedFiles: [changeEvent.file],
      invisibleDeps: [
        ...changeEvent.dependencyChanges.added.map(dep => ({
          type: dep.type as InvisibleDependency['type'],
          source: dep.source,
          target: dep.target,
          pattern: 'file_change_detected',
          confidence: 1.0,
          detectedAt: changeEvent.timestamp,
          examples: [`Change detected in ${changeEvent.file}`]
        } as InvisibleDependency)),
        ...changeEvent.dependencyChanges.removed.map(dep => ({
          type: dep.type as InvisibleDependency['type'],
          source: dep.source,
          target: dep.target,
          pattern: 'file_change_detected',
          confidence: 1.0,
          detectedAt: changeEvent.timestamp,
          examples: [`Change detected in ${changeEvent.file}`]
        } as InvisibleDependency))
      ],
      bugRisk: this.calculateRiskLevel(changeEvent),
      impactRadius: Math.max(1, changeEvent.dependencyChanges.added.length + changeEvent.dependencyChanges.removed.length),
      hash: this.generateHash(changeEvent.file + changeEvent.timestamp.getTime()),
    };

    // Save to MongoDB
    await this.mongo.saveCommit(commit);

    // Also save the raw change event
    await this.mongo.saveChangeEvent(changeEvent);
  }

  private calculateRiskLevel(changeEvent: ChangeEvent): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    const totalChanges = changeEvent.dependencyChanges.added.length + changeEvent.dependencyChanges.removed.length;

    if (totalChanges === 0) return 'LOW';
    if (totalChanges <= 2) return 'MEDIUM';
    if (totalChanges <= 5) return 'HIGH';
    return 'CRITICAL';
  }

  private generateHash(content: string): string {
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16);
  }

  // Manual change tracking method
  async trackManualChange(files: string[], description: string, author?: string): Promise<ChangeEvent> {
    if (!this.options) {
      throw new Error('Change tracking not initialized');
    }

    const changeEvent: ChangeEvent = {
      id: uuidv4(),
      timestamp: new Date(),
      type: 'modified',
      file: files.join(', '),
      author: author || process.env.USER || 'unknown',
      dependencyChanges: {
        added: [],
        removed: []
      }
    };

    // For manual tracking, we'll scan all files and detect changes
    for (const file of files) {
      const absolutePath = path.resolve(this.options.projectRoot, file);
      if (fs.existsSync(absolutePath)) {
        await this.handleFileModification(file, absolutePath, changeEvent);
      }
    }

    await this.logChangeEvent(changeEvent);
    return changeEvent;
  }

  isTrackingEnabled(): boolean {
    return this.isTracking;
  }

  getTrackingOptions(): TrackingOptions | undefined {
    return this.options;
  }
}