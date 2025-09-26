// Neo4j Graph Database - The "Dependency Git Log"
import neo4j, { Driver, Session } from 'neo4j-driver';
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
      await session.run(`
        CREATE (c:Commit {
          id: $id,
          timestamp: datetime($timestamp),
          author: $author,
          message: $message,
          bugRisk: $bugRisk,
          impactRadius: $impactRadius,
          hash: $hash
        })
      `, {
        id: commit.id,
        timestamp: commit.timestamp.toISOString(),
        author: commit.author,
        message: commit.message,
        bugRisk: commit.bugRisk,
        impactRadius: commit.impactRadius,
        hash: commit.hash
      });

      // Create relationships to affected files
      for (const filePath of commit.affectedFiles) {
        await session.run(`
          MERGE (f:File {path: $path})
          WITH f
          MATCH (c:Commit {id: $commitId})
          CREATE (c)-[:AFFECTS]->(f)
        `, { path: filePath, commitId: commit.id });
      }

      // Create invisible dependencies
      for (const dep of commit.invisibleDeps) {
        await session.run(`
          CREATE (d:InvisibleDep {
            type: $type,
            source: $source,
            target: $target,
            pattern: $pattern,
            confidence: $confidence,
            detectedAt: datetime($detectedAt)
          })
          WITH d
          MATCH (c:Commit {id: $commitId})
          CREATE (c)-[:INTRODUCES]->(d)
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

      console.log(`✅ Created commit: ${commit.id.substring(0, 8)} - ${commit.message}`);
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
      const result = await session.run(`
        MATCH (f:File {path: $file})<-[:AFFECTS]-(c:Commit)
        RETURN c
        ORDER BY c.timestamp DESC
        LIMIT 1
      `, { file });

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
      const result = await session.run(`
        MATCH (f:File)<-[:AFFECTS]-(c:Commit)-[:AFFECTS]->(affected:File)
        WHERE f.path IN $files
        RETURN DISTINCT affected.path as affectedFile
      `, { files });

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

  async close(): Promise<void> {
    await this.driver.close();
    console.log('✅ Neo4j connection closed');
  }
}