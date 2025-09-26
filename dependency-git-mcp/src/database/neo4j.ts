// Neo4j Graph Database - The "Dependency Git Log"
import neo4j, { Driver, Session } from 'neo4j-driver';
import * as path from 'path';
import * as fs from 'fs';
import { GraphNode, GraphEdge, DependencyCommit } from '../core/types.js';

export class Neo4jDatabase {
  private driver: Driver;
  private uri: string;
  private user: string;
  private password: string;

  constructor(uri = 'bolt://localhost:7687', user = 'neo4j', password = 'hackathon2024') {
    this.uri = uri;
    this.user = user;
    this.password = password;
    this.driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  }

  async connect(): Promise<void> {
    try {
      await this.driver.verifyConnectivity();
      console.log('✅ Connected to Neo4j');
      await this.initializeSchema();
    } catch (error) {
      console.error('❌ Failed to connect to Neo4j:', error);
      throw error;
    }
  }

  private async initializeSchema(): Promise<void> {
    const session = this.driver.session();
    try {
      // Create constraints and indexes for performance
      await session.run(`
        CREATE CONSTRAINT commit_id IF NOT EXISTS
        FOR (c:Commit) REQUIRE c.id IS UNIQUE
      `);

      await session.run(`
        CREATE CONSTRAINT file_path IF NOT EXISTS
        FOR (f:File) REQUIRE f.path IS UNIQUE
      `);

      await session.run(`
        CREATE INDEX commit_timestamp IF NOT EXISTS
        FOR (c:Commit) ON (c.timestamp)
      `);

      await session.run(`
        CREATE INDEX dependency_type IF NOT EXISTS
        FOR (d:InvisibleDep) ON (d.type)
      `);

      console.log('✅ Neo4j schema initialized');
    } finally {
      await session.close();
    }
  }

  async createCommit(commit: DependencyCommit): Promise<void> {
    const session = this.driver.session();
    try {
      // Use MERGE to avoid duplicate commits
      const result = await session.run(`
        MERGE (c:Commit {id: $id})
        ON CREATE SET
          c.timestamp = datetime($timestamp),
          c.author = $author,
          c.message = $message,
          c.bugRisk = $bugRisk,
          c.impactRadius = $impactRadius,
          c.hash = $hash
        ON MATCH SET
          c.timestamp = datetime($timestamp),
          c.author = $author,
          c.message = $message,
          c.bugRisk = $bugRisk,
          c.impactRadius = $impactRadius,
          c.hash = $hash
        RETURN c
      `, {
        id: commit.id,
        timestamp: commit.timestamp.toISOString(),
        author: commit.author,
        message: commit.message,
        bugRisk: commit.bugRisk,
        impactRadius: commit.impactRadius,
        hash: commit.hash
      });

      const isNewCommit = result.records.length > 0;
      if (isNewCommit) {
        console.log(`✅ Created commit: ${commit.id.substring(0, 8)} - ${commit.message}`);
      } else {
        console.log(`⚠️ Commit already exists: ${commit.id.substring(0, 8)}`);
      }

      // Create relationships to affected files (avoid duplicates)
      for (const filePath of commit.affectedFiles) {
        const absolutePath = path.resolve(filePath);
        await session.run(`
          MERGE (f:File {path: $path})
          WITH f
          MATCH (c:Commit {id: $commitId})
          MERGE (c)-[:AFFECTS]->(f)
        `, { path: absolutePath, commitId: commit.id });
      }

      // Create invisible dependencies (avoid duplicates)
      for (const dep of commit.invisibleDeps) {
        await session.run(`
          MERGE (d:InvisibleDep {
            type: $type,
            source: $source,
            target: $target,
            pattern: $pattern
          })
          ON CREATE SET
            d.confidence = $confidence,
            d.detectedAt = datetime($detectedAt)
          WITH d
          MATCH (c:Commit {id: $commitId})
          MERGE (c)-[:INTRODUCES]->(d)
        `, {
          type: dep.type,
          source: dep.source,
          target: dep.target,
          pattern: dep.pattern,
          confidence: dep.confidence,
          detectedAt: dep.detectedAt.toISOString(),
          commitId: commit.id
        });
      }
    } finally {
      await session.close();
    }
  }

  async getCommitHistory(options: { since?: Date; file?: string; author?: string; limit?: number } = {}): Promise<DependencyCommit[]> {
    const session = this.driver.session();
    try {
      let query = `
        MATCH (c:Commit)
        ${options.file ? 'MATCH (c)-[:AFFECTS]->(f:File {path: $file})' : ''}
        ${options.author ? 'WHERE c.author = $author' : ''}
        ${options.since ? (options.author ? 'AND' : 'WHERE') + ' c.timestamp >= datetime($since)' : ''}
        RETURN c
        ORDER BY c.timestamp DESC
        ${options.limit ? 'LIMIT $limit' : ''}
      `;

      const result = await session.run(query, {
        file: options.file,
        author: options.author,
        since: options.since?.toISOString(),
        limit: options.limit
      });

      const commits: DependencyCommit[] = [];
      for (const record of result.records) {
        const commitNode = record.get('c');
        const commit: DependencyCommit = {
          id: commitNode.properties.id,
          timestamp: new Date(commitNode.properties.timestamp),
          author: commitNode.properties.author,
          message: commitNode.properties.message,
          bugRisk: commitNode.properties.bugRisk,
          impactRadius: commitNode.properties.impactRadius,
          hash: commitNode.properties.hash,
          parentCommits: [], // TODO: Implement parent relationships
          affectedFiles: await this.getCommitFiles(commitNode.properties.id),
          invisibleDeps: await this.getCommitDependencies(commitNode.properties.id)
        };
        commits.push(commit);
      }

      return commits;
    } finally {
      await session.close();
    }
  }

  async findCommitByFileAndLine(file: string, line?: number): Promise<DependencyCommit | null> {
    const session = this.driver.session();
    try {
      const absoluteFile = path.resolve(file);
      const result = await session.run(`
        MATCH (f:File {path: $file})<-[:AFFECTS]-(c:Commit)
        RETURN c
        ORDER BY c.timestamp DESC
        LIMIT 1
      `, { file: absoluteFile });

      if (result.records.length === 0) return null;

      const commitNode = result.records[0].get('c');
      return {
        id: commitNode.properties.id,
        timestamp: new Date(commitNode.properties.timestamp),
        author: commitNode.properties.author,
        message: commitNode.properties.message,
        bugRisk: commitNode.properties.bugRisk,
        impactRadius: commitNode.properties.impactRadius,
        hash: commitNode.properties.hash,
        parentCommits: [],
        affectedFiles: await this.getCommitFiles(commitNode.properties.id),
        invisibleDeps: await this.getCommitDependencies(commitNode.properties.id)
      };
    } finally {
      await session.close();
    }
  }

  async getImpactAnalysis(files: string[]): Promise<string[]> {
    const session = this.driver.session();
    try {
      const absoluteFiles = files.map(f => path.resolve(f));
      const result = await session.run(`
        MATCH (f:File)<-[:AFFECTS]-(c:Commit)-[:AFFECTS]->(affected:File)
        WHERE f.path IN $files
        RETURN DISTINCT affected.path as affectedFile
      `, { files: absoluteFiles });

      return result.records.map(record => record.get('affectedFile'));
    } finally {
      await session.close();
    }
  }

  private async getCommitFiles(commitId: string): Promise<string[]> {
    const session = this.driver.session();
    try {
      const result = await session.run(`
        MATCH (c:Commit {id: $commitId})-[:AFFECTS]->(f:File)
        RETURN f.path as filePath
      `, { commitId });

      return result.records.map(record => record.get('filePath'));
    } finally {
      await session.close();
    }
  }

  private async getCommitDependencies(commitId: string): Promise<any[]> {
    const session = this.driver.session();
    try {
      const result = await session.run(`
        MATCH (c:Commit {id: $commitId})-[:INTRODUCES]->(d:InvisibleDep)
        RETURN d
      `, { commitId });

      return result.records.map(record => {
        const dep = record.get('d');
        return {
          type: dep.properties.type,
          source: dep.properties.source,
          target: dep.properties.target,
          pattern: dep.properties.pattern,
          confidence: dep.properties.confidence,
          detectedAt: new Date(dep.properties.detectedAt),
          examples: [] // TODO: Store examples
        };
      });
    } finally {
      await session.close();
    }
  }

  async getStats(): Promise<{ totalCommits: number; totalFiles: number }> {
    const session = this.driver.session();
    try {
      // Count commits
      const commitResult = await session.run('MATCH (c:Commit) RETURN count(c) as total');
      const totalCommits = commitResult.records[0]?.get('total').toNumber() || 0;

      // Count files
      const fileResult = await session.run('MATCH (f:File) RETURN count(f) as total');
      const totalFiles = fileResult.records[0]?.get('total').toNumber() || 0;

      return { totalCommits, totalFiles };
    } finally {
      await session.close();
    }
  }

  async createFileDependencyGraph(dependencies: any[], projectRoot: string): Promise<void> {
    const session = this.driver.session();
    try {
      console.log('📊 Creating file-centric dependency graph...');

      // Debug: Check auth-service dependencies specifically
      const authServiceDeps = dependencies.filter(dep =>
        dep.source && dep.source.includes('auth-service') &&
        dep.type === 'import_dependency'
      );
      console.log('🐛 [DEBUG] Auth service import dependencies found:', authServiceDeps.length);
      authServiceDeps.forEach((dep, index) => {
        console.log(`   ${index + 1}. ${dep.source} -> ${dep.target} (type: ${dep.type})`);
      });

      // First, create all file nodes
      const fileNodes = new Set<string>();
      dependencies.forEach(dep => {
        // Add source files (always absolute paths)
        if (dep.source) {
          const absoluteSource = path.resolve(dep.source);
          fileNodes.add(absoluteSource);
        }

        // Add target files, resolving relative imports
        if (dep.target && dep.type === 'import_dependency') {
          let targetPath = dep.target;

          // Resolve relative imports to absolute paths
          if (dep.target.startsWith('./') || dep.target.startsWith('../')) {
            const sourceDir = path.dirname(dep.source);
            targetPath = path.resolve(sourceDir, dep.target);

            // Handle TypeScript files without extension
            if (!path.extname(targetPath)) {
              const tsPath = targetPath + '.ts';
              const jsPath = targetPath + '.js';
              // Check if .ts or .js version exists in the project
              try {
                if (fs.existsSync(tsPath)) {
                  targetPath = tsPath;
                } else if (fs.existsSync(jsPath)) {
                  targetPath = jsPath;
                }
              } catch (error) {
                // If filesystem check fails, try .ts by default
                targetPath = tsPath;
              }
            }
          } else if (!dep.target.startsWith('http') && dep.target.includes('/')) {
            // Handle absolute imports within project
            targetPath = path.resolve(projectRoot, dep.target);
          }

          // Only add if it looks like a local file (not npm packages)
          if (!dep.target.match(/^[a-zA-Z@]/)) {
            const absoluteTarget = path.resolve(targetPath);
            fileNodes.add(absoluteTarget);
          }
        }
      });

      // Create file nodes with proper path handling
      for (const filePath of fileNodes) {
        // Use the full absolute path as the primary identifier
        const absolutePath = path.resolve(filePath);
        // Create a relative name only if it's actually within the project
        const relativePath = path.relative(path.resolve(projectRoot), absolutePath);
        const displayName = relativePath.startsWith('..') ? absolutePath : relativePath;

        await session.run(`
          MERGE (f:File {path: $path})
          ON CREATE SET
            f.name = $name,
            f.extension = $extension,
            f.directory = $directory,
            f.absolutePath = $absolutePath
          ON MATCH SET
            f.name = $name,
            f.extension = $extension,
            f.directory = $directory,
            f.absolutePath = $absolutePath
        `, {
          path: absolutePath,  // Use absolute path as unique identifier
          name: displayName,   // Use clean display name
          extension: path.extname(absolutePath),
          directory: path.dirname(displayName),
          absolutePath: absolutePath
        });
      }

      // Create dependency relationships between files and external resources
      for (const dep of dependencies) {
        if (dep.type === 'import_dependency' && dep.source && dep.target) {
          // Handle file-to-file import dependencies
          let targetPath = dep.target;
          if (dep.target.startsWith('./') || dep.target.startsWith('../')) {
            const sourceDir = path.dirname(dep.source);
            targetPath = path.resolve(sourceDir, dep.target);

            // Debug logging for auth-service specifically
            if (dep.source.includes('auth-service') && dep.target.includes('raindrop.gen')) {
              console.log('🐛 [DEBUG] Auth service import resolution:');
              console.log('   Source:', dep.source);
              console.log('   Target:', dep.target);
              console.log('   Source dir:', sourceDir);
              console.log('   Resolved target path:', targetPath);
              console.log('   Target has extension:', path.extname(targetPath));
              console.log('   Target + .ts:', targetPath + '.ts');
              console.log('   fileNodes has target:', fileNodes.has(targetPath));
              console.log('   fileNodes has target.ts:', fileNodes.has(targetPath + '.ts'));
            }

            // Add .ts extension if not present and target exists
            if (!path.extname(targetPath) && fileNodes.has(targetPath + '.ts')) {
              targetPath = targetPath + '.ts';
            }
          }

          // Normalize both source and target paths to absolute paths
          const absoluteSourcePath = path.resolve(dep.source);
          const absoluteTargetPath = path.resolve(targetPath);

          // Debug logging for auth-service specifically
          if (dep.source.includes('auth-service') && dep.target.includes('raindrop.gen')) {
            console.log('   Final absolute target path:', absoluteTargetPath);
            console.log('   fileNodes has absolute target:', fileNodes.has(absoluteTargetPath));
          }

          // Only create relationships for files that exist in our project
          if (fileNodes.has(absoluteTargetPath)) {
            await session.run(`
              MATCH (source:File {path: $sourcePath})
              MATCH (target:File {path: $targetPath})
              MERGE (source)-[:IMPORTS {
                confidence: $confidence,
                pattern: $pattern,
                example: $example
              }]->(target)
            `, {
              sourcePath: absoluteSourcePath,
              targetPath: absoluteTargetPath,
              confidence: dep.confidence,
              pattern: dep.pattern,
              example: dep.examples[0] || ''
            });
          }
        } else if (dep.source && dep.target && dep.type !== 'import_dependency') {
          // Handle silent dependencies (API calls, DB queries, RMQ, env vars, etc.)
          console.log(`🔍 Processing silent dependency: ${dep.type} ${dep.source} -> ${dep.target}`);
          await this.createSilentDependencyRelationship(session, dep);
        }
      }

      console.log(`✅ Created file dependency graph with ${fileNodes.size} files`);
    } finally {
      await session.close();
    }
  }

  private async createSilentDependencyRelationship(session: any, dep: any): Promise<void> {
    console.log(`🧩 [DEBUG] Creating silent dependency: ${dep.type} ${dep.source} -> ${dep.target}`);

    const absoluteSourcePath = path.resolve(dep.source);

    try {
      if (dep.type === 'db_query') {
        // For database queries, we need to parse the collection and operation from the example
        await this.createDatabaseQueryRelationship(session, dep, absoluteSourcePath);
      } else {
        // Handle other types as before
        await this.createGenericSilentDependencyRelationship(session, dep, absoluteSourcePath);
      }

      console.log(`✅ [DEBUG] Successfully created silent dependency relationship`);

    } catch (error) {
      console.warn(`⚠️ Failed to create silent dependency: ${dep.source} -> ${dep.target}:`, error instanceof Error ? error.message : error);
    }
  }

  private async createDatabaseQueryRelationship(session: any, dep: any, absoluteSourcePath: string): Promise<void> {
    // Parse the example to extract collection and operation
    const example = dep.examples[0] || dep.target;
    let collectionName = dep.target;
    let operation = 'query';

    // Try to parse from examples like "users.findOne()" or "db.users.find()"
    const dbMethodMatch = example.match(/(?:db\.)?([a-zA-Z_][a-zA-Z0-9_]*)\.(find|findOne|insertOne|updateOne|deleteOne|aggregate|insert|update|delete)/);
    const methodOnlyMatch = example.match(/\.(find|findOne|insertOne|updateOne|deleteOne|aggregate)\s*\(/);

    if (dbMethodMatch) {
      collectionName = dbMethodMatch[1];
      operation = dbMethodMatch[2];
    } else if (methodOnlyMatch) {
      operation = methodOnlyMatch[1];
      // If we only have the method, try to infer collection from context or use target
      // For now, use the target as collection name if it doesn't look like a method
      if (!dep.target.match(/^(find|findOne|insertOne|updateOne|deleteOne|aggregate)$/)) {
        collectionName = dep.target;
      } else {
        // If target is a method name, try to extract collection from the file context
        collectionName = this.inferCollectionFromContext(example) || dep.target;
      }
    }

    console.log(`📊 [DEBUG] DB Query - Collection: ${collectionName}, Operation: ${operation}`);

    // Create collection node
    await session.run(`
      MERGE (collection:Collection {name: $collectionName})
      ON CREATE SET
        collection.type = 'database_collection',
        collection.firstDetected = datetime($detectedAt)
      ON MATCH SET
        collection.lastSeen = datetime($detectedAt)
    `, {
      collectionName,
      detectedAt: dep.detectedAt.toISOString()
    });

    // Create relationship with operation as the relationship type
    const relationshipType = operation.toUpperCase();
    await session.run(`
      MATCH (file:File {path: $sourcePath})
      MATCH (collection:Collection {name: $collectionName})
      MERGE (file)-[:${relationshipType} {
        confidence: $confidence,
        pattern: $pattern,
        example: $example,
        detectedAt: datetime($detectedAt)
      }]->(collection)
    `, {
      sourcePath: absoluteSourcePath,
      collectionName,
      confidence: dep.confidence,
      pattern: dep.pattern,
      example: dep.examples[0] || '',
      detectedAt: dep.detectedAt.toISOString()
    });
  }

  private async createGenericSilentDependencyRelationship(session: any, dep: any, absoluteSourcePath: string): Promise<void> {
    let nodeLabel = 'Resource';
    let relationshipType = 'DEPENDS_ON';

    // Determine node label and relationship type based on dependency type
    switch (dep.type) {
      case 'api_call':
        nodeLabel = 'ApiEndpoint';
        relationshipType = 'CALLS_API';
        break;
      case 'rmq_publish':
        nodeLabel = 'MessageQueue';
        relationshipType = 'PUBLISHES_TO';
        break;
      case 'env_var':
        nodeLabel = 'EnvironmentVariable';
        relationshipType = 'READS_ENV';
        break;
      case 'external_service':
        nodeLabel = 'ExternalService';
        relationshipType = 'CONNECTS_TO';
        break;
      default:
        nodeLabel = 'Resource';
        relationshipType = 'DEPENDS_ON';
    }

    console.log(`🏷️ [DEBUG] Using nodeLabel: ${nodeLabel}, relationshipType: ${relationshipType}`);

    // Create the external resource node
    console.log(`📦 [DEBUG] Creating ${nodeLabel} node: ${dep.target}`);
    await session.run(`
      MERGE (resource:${nodeLabel} {name: $target})
      ON CREATE SET
        resource.type = $type,
        resource.firstDetected = datetime($detectedAt)
      ON MATCH SET
        resource.lastSeen = datetime($detectedAt)
    `, {
      target: dep.target,
      type: dep.type,
      detectedAt: dep.detectedAt.toISOString()
    });

    // Create relationship from file to external resource
    console.log(`🔗 [DEBUG] Creating ${relationshipType} relationship: ${absoluteSourcePath} -> ${dep.target}`);
    await session.run(`
      MATCH (file:File {path: $sourcePath})
      MATCH (resource:${nodeLabel} {name: $target})
      MERGE (file)-[:${relationshipType} {
        confidence: $confidence,
        pattern: $pattern,
        example: $example,
        detectedAt: datetime($detectedAt)
      }]->(resource)
    `, {
      sourcePath: absoluteSourcePath,
      target: dep.target,
      confidence: dep.confidence,
      pattern: dep.pattern,
      example: dep.examples[0] || '',
      detectedAt: dep.detectedAt.toISOString()
    });
  }

  private inferCollectionFromContext(example: string): string | null {
    // Try to extract collection name from context like "const result = users.findOne()"
    const contextMatch = example.match(/([a-zA-Z_][a-zA-Z0-9_]*)\.(find|findOne|insertOne|updateOne|deleteOne|aggregate)/);
    return contextMatch ? contextMatch[1] : null;
  }

  async getFileDependencyStats(): Promise<{totalFiles: number; totalDependencies: number; silentDependencies: number; externalResources: number}> {
    const session = this.driver.session();
    try {
      // Count files
      const fileResult = await session.run('MATCH (f:File) RETURN count(f) as total');
      const totalFiles = fileResult.records[0]?.get('total').toNumber() || 0;

      // Count import relationships
      const importResult = await session.run('MATCH ()-[:IMPORTS]->() RETURN count(*) as total');
      const importDependencies = importResult.records[0]?.get('total').toNumber() || 0;

      // Count silent dependencies (all non-import relationships)
      const silentResult = await session.run(`
        MATCH ()-[r]->()
        WHERE type(r) <> 'IMPORTS'
        RETURN count(r) as total
      `);
      const silentDependencies = silentResult.records[0]?.get('total').toNumber() || 0;

      // Count external resources
      const resourceResult = await session.run(`
        MATCH (r)
        WHERE r:ApiEndpoint OR r:Database OR r:MessageQueue OR r:EnvironmentVariable OR r:ExternalService OR r:Resource OR r:Collection
        RETURN count(r) as total
      `);
      const externalResources = resourceResult.records[0]?.get('total').toNumber() || 0;

      return {
        totalFiles,
        totalDependencies: importDependencies,
        silentDependencies,
        externalResources
      };
    } finally {
      await session.close();
    }
  }

  /**
   * Add new dependency relationships to the graph
   */
  async addDependencyRelationships(dependencies: any[], projectRoot: string): Promise<void> {
    console.log(`➕ Adding ${dependencies.length} new dependency relationships`);

    for (const dep of dependencies) {
      if (dep.type === 'import_dependency') {
        await this.createImportRelationship(dep, projectRoot);
      } else {
        await this.createRealTimeSilentDependencyRelationship(dep, projectRoot);
      }
    }
  }

  /**
   * Remove dependency relationships from the graph
   */
  async removeDependencyRelationships(dependencies: any[]): Promise<void> {
    const session = this.driver.session();

    try {
      console.log(`➖ Removing ${dependencies.length} dependency relationships`);

      for (const dep of dependencies) {
        const sourceFile = dep.source;
        const targetFile = dep.target;

        // Remove the specific relationship
        await session.run(`
          MATCH (source:File {name: $sourceFile})-[r]->(target)
          WHERE target.name = $targetFile OR target.path = $targetFile
          DELETE r
        `, { sourceFile, targetFile });

        console.log(`🗑️ Removed relationship: ${sourceFile} -> ${targetFile}`);
      }
    } finally {
      await session.close();
    }
  }

  /**
   * Remove a file node and all its relationships
   */
  async removeFileNode(filePath: string): Promise<void> {
    const session = this.driver.session();

    try {
      console.log(`🗑️ Removing file node: ${filePath}`);

      // Remove the file node and all its relationships
      await session.run(`
        MATCH (f:File)
        WHERE f.name = $filePath OR f.path = $filePath
        DETACH DELETE f
      `, { filePath });

      console.log(`✅ Removed file node and relationships for: ${filePath}`);
    } finally {
      await session.close();
    }
  }

  /**
   * Create import relationship between files
   */
  private async createImportRelationship(dep: any, projectRoot: string): Promise<void> {
    const session = this.driver.session();

    try {
      const sourceFile = dep.source;
      let targetPath = dep.target;

      // Resolve relative imports to absolute paths
      if (dep.target.startsWith('./') || dep.target.startsWith('../')) {
        const sourceDir = path.dirname(dep.source);
        targetPath = path.resolve(sourceDir, dep.target);

        // Handle TypeScript files without extension
        if (!path.extname(targetPath)) {
          const tsPath = targetPath + '.ts';
          const jsPath = targetPath + '.js';
          try {
            if (fs.existsSync(tsPath)) {
              targetPath = tsPath;
            } else if (fs.existsSync(jsPath)) {
              targetPath = jsPath;
            }
          } catch (error) {
            console.warn(`⚠️ Could not check file existence: ${error}`);
          }
        }
      }

      // Ensure both file nodes exist
      await this.ensureFileNode(sourceFile, projectRoot);
      await this.ensureFileNode(targetPath, projectRoot);

      // Create the import relationship
      await session.run(`
        MATCH (source:File {name: $sourceFile})
        MATCH (target:File {name: $targetPath})
        MERGE (source)-[:IMPORTS]->(target)
      `, { sourceFile, targetPath });

      console.log(`✅ Added import relationship: ${sourceFile} -> ${targetPath}`);
    } finally {
      await session.close();
    }
  }

  /**
   * Create silent dependency relationship for real-time tracking (API calls, DB queries, etc.)
   */
  private async createRealTimeSilentDependencyRelationship(dep: any, projectRoot: string): Promise<void> {
    const session = this.driver.session();

    try {
      // Ensure source file node exists
      await this.ensureFileNode(dep.source, projectRoot);

      if (dep.type === 'db_query') {
        await this.createDatabaseQueryRelationship(session, dep, dep.source);
      } else {
        // Handle other silent dependencies (API calls, etc.)
        await this.createGenericSilentRelationship(session, dep);
      }
    } finally {
      await session.close();
    }
  }

  /**
   * Ensure a file node exists in the graph
   */
  private async ensureFileNode(filePath: string, projectRoot: string): Promise<void> {
    const session = this.driver.session();

    try {
      const absolutePath = path.resolve(filePath);
      const relativePath = path.relative(path.resolve(projectRoot), absolutePath);
      const displayName = relativePath.startsWith('..') ? absolutePath : relativePath;

      await session.run(`
        MERGE (f:File {name: $filePath})
        SET f.path = $absolutePath,
            f.relativePath = $relativePath,
            f.displayName = $displayName
      `, {
        filePath,
        absolutePath,
        relativePath,
        displayName
      });
    } finally {
      await session.close();
    }
  }

  /**
   * Create generic silent dependency relationship
   */
  private async createGenericSilentRelationship(session: any, dep: any): Promise<void> {
    let nodeLabel = 'Resource';
    let relationshipType = 'DEPENDS_ON';

    // Determine node label and relationship type based on dependency type
    switch (dep.type) {
      case 'api_call':
        nodeLabel = 'ApiEndpoint';
        relationshipType = 'CALLS_API';
        break;
      case 'rmq_publish':
        nodeLabel = 'MessageQueue';
        relationshipType = 'PUBLISHES_TO';
        break;
      case 'env_var':
        nodeLabel = 'EnvironmentVariable';
        relationshipType = 'READS_ENV';
        break;
      case 'external_service':
        nodeLabel = 'ExternalService';
        relationshipType = 'CONNECTS_TO';
        break;
      default:
        nodeLabel = 'Resource';
        relationshipType = 'DEPENDS_ON';
    }

    // Create the resource node and relationship
    await session.run(`
      MATCH (source:File {name: $sourceFile})
      MERGE (target:${nodeLabel} {name: $targetName})
      MERGE (source)-[:${relationshipType}]->(target)
    `, {
      sourceFile: dep.source,
      targetName: dep.target
    });

    console.log(`✅ Added ${dep.type} relationship: ${dep.source} -> ${dep.target}`);
  }

  async close(): Promise<void> {
    await this.driver.close();
    console.log('✅ Neo4j connection closed');
  }
}