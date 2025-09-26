// MongoDB Document Store - The "Dependency Commits"
import { MongoClient, Db, Collection } from 'mongodb';
import { DependencyCommit, InvisibleDependency, ProjectConfig } from '../core/types.js';

export class MongoDatabase {
  private client: MongoClient;
  private db: Db | null = null;
  private uri: string;

  // Collections
  private commits: Collection<DependencyCommit> | null = null;
  private invisibleDeps: Collection<InvisibleDependency> | null = null;
  private projects: Collection<ProjectConfig> | null = null;

  constructor(uri = 'mongodb://depgit:hackathon2024@localhost:27017/dependency_git?authSource=admin') {
    this.uri = uri;
    this.client = new MongoClient(uri);
  }

  async connect(): Promise<void> {
    try {
      await this.client.connect();
      this.db = this.client.db('dependency-git');

      // Initialize collections
      this.commits = this.db.collection<DependencyCommit>('commits');
      this.invisibleDeps = this.db.collection<InvisibleDependency>('invisible_dependencies');
      this.projects = this.db.collection<ProjectConfig>('projects');

      // Create indexes for performance
      await this.initializeIndexes();

      console.log('✅ Connected to MongoDB');
    } catch (error) {
      console.error('❌ Failed to connect to MongoDB:', error);
      throw error;
    }
  }

  private async initializeIndexes(): Promise<void> {
    if (!this.commits || !this.invisibleDeps || !this.projects) return;

    try {
      // Commits collection indexes
      await this.commits.createIndex({ id: 1 }, { unique: true });
      await this.commits.createIndex({ timestamp: -1 });
      await this.commits.createIndex({ author: 1 });
      await this.commits.createIndex({ 'affectedFiles': 1 });
      await this.commits.createIndex({ bugRisk: 1 });

      // Invisible dependencies indexes
      await this.invisibleDeps.createIndex({ source: 1 });
      await this.invisibleDeps.createIndex({ target: 1 });
      await this.invisibleDeps.createIndex({ type: 1 });
      await this.invisibleDeps.createIndex({ confidence: -1 });

      // Projects index
      await this.projects.createIndex({ name: 1 }, { unique: true });

      console.log('✅ MongoDB indexes created');
    } catch (error) {
      console.error('❌ Failed to create MongoDB indexes:', error);
    }
  }

  async saveCommit(commit: DependencyCommit): Promise<void> {
    if (!this.commits) throw new Error('Database not connected');

    try {
      await this.commits.insertOne(commit);
      console.log(`✅ Saved commit to MongoDB: ${commit.id.substring(0, 8)} - ${commit.message}`);
    } catch (error) {
      if ((error as any).code === 11000) {
        // Duplicate key error - commit already exists
        console.log(`⚠️ Commit already exists: ${commit.id.substring(0, 8)}`);
        return;
      }
      throw error;
    }
  }

  async getCommit(id: string): Promise<DependencyCommit | null> {
    if (!this.commits) throw new Error('Database not connected');

    const commit = await this.commits.findOne({ id });
    return commit;
  }

  async getCommitHistory(options: {
    since?: Date;
    file?: string;
    author?: string;
    limit?: number;
    riskLevel?: string;
  } = {}): Promise<DependencyCommit[]> {
    if (!this.commits) throw new Error('Database not connected');

    const filter: any = {};

    if (options.since) {
      filter.timestamp = { $gte: options.since };
    }

    if (options.file) {
      filter.affectedFiles = options.file;
    }

    if (options.author) {
      filter.author = options.author;
    }

    if (options.riskLevel) {
      filter.bugRisk = options.riskLevel;
    }

    const cursor = this.commits
      .find(filter)
      .sort({ timestamp: -1 });

    if (options.limit) {
      cursor.limit(options.limit);
    }

    return await cursor.toArray();
  }

  async saveInvisibleDependency(dependency: InvisibleDependency): Promise<void> {
    if (!this.invisibleDeps) throw new Error('Database not connected');

    try {
      await this.invisibleDeps.insertOne(dependency);
      console.log(`✅ Saved invisible dependency: ${dependency.source} → ${dependency.target}`);
    } catch (error) {
      console.error('❌ Failed to save invisible dependency:', error);
      throw error;
    }
  }

  async getInvisibleDependencies(options: {
    source?: string;
    target?: string;
    type?: string;
    minConfidence?: number;
  } = {}): Promise<InvisibleDependency[]> {
    if (!this.invisibleDeps) throw new Error('Database not connected');

    const filter: any = {};

    if (options.source) {
      filter.source = new RegExp(options.source, 'i');
    }

    if (options.target) {
      filter.target = new RegExp(options.target, 'i');
    }

    if (options.type) {
      filter.type = options.type;
    }

    if (options.minConfidence) {
      filter.confidence = { $gte: options.minConfidence };
    }

    return await this.invisibleDeps
      .find(filter)
      .sort({ confidence: -1 })
      .toArray();
  }

  async findRelatedCommits(files: string[], maxResults = 10): Promise<DependencyCommit[]> {
    if (!this.commits) throw new Error('Database not connected');

    return await this.commits
      .find({
        affectedFiles: { $in: files }
      })
      .sort({ timestamp: -1 })
      .limit(maxResults)
      .toArray();
  }

  async getImpactAnalysis(files: string[]): Promise<{
    relatedCommits: DependencyCommit[];
    affectedDependencies: InvisibleDependency[];
    riskAssessment: {
      highRiskCommits: number;
      affectedSystems: string[];
      averageImpactRadius: number;
    };
  }> {
    if (!this.commits || !this.invisibleDeps) throw new Error('Database not connected');

    // Get related commits
    const relatedCommits = await this.findRelatedCommits(files, 20);

    // Get affected invisible dependencies
    const affectedDependencies = await this.invisibleDeps
      .find({
        source: { $in: files }
      })
      .toArray();

    // Calculate risk assessment
    const highRiskCommits = relatedCommits.filter(c =>
      c.bugRisk === 'HIGH' || c.bugRisk === 'CRITICAL'
    ).length;

    const affectedSystems = [...new Set(
      affectedDependencies.map(dep => dep.target)
    )];

    const averageImpactRadius = relatedCommits.length > 0
      ? relatedCommits.reduce((sum, commit) => sum + commit.impactRadius, 0) / relatedCommits.length
      : 0;

    return {
      relatedCommits,
      affectedDependencies,
      riskAssessment: {
        highRiskCommits,
        affectedSystems,
        averageImpactRadius
      }
    };
  }

  async saveProject(project: ProjectConfig): Promise<void> {
    if (!this.projects) throw new Error('Database not connected');

    try {
      await this.projects.replaceOne(
        { name: project.name },
        project,
        { upsert: true }
      );
      console.log(`✅ Saved project configuration: ${project.name}`);
    } catch (error) {
      console.error('❌ Failed to save project:', error);
      throw error;
    }
  }

  async getProject(name: string): Promise<ProjectConfig | null> {
    if (!this.projects) throw new Error('Database not connected');

    return await this.projects.findOne({ name });
  }

  async getAllProjects(): Promise<ProjectConfig[]> {
    if (!this.projects) throw new Error('Database not connected');

    return await this.projects.find({}).toArray();
  }

  async deleteProject(name: string): Promise<void> {
    if (!this.projects || !this.commits) throw new Error('Database not connected');

    // Delete project configuration
    await this.projects.deleteOne({ name });

    // Optionally clean up related commits (be careful in production!)
    // await this.commits.deleteMany({ projectName: name });

    console.log(`✅ Deleted project: ${name}`);
  }

  async getStats(): Promise<{
    totalCommits: number;
    totalDependencies: number;
    totalProjects: number;
    riskDistribution: Record<string, number>;
    recentActivity: {
      last24h: number;
      last7d: number;
      last30d: number;
    };
  }> {
    if (!this.commits || !this.invisibleDeps || !this.projects) {
      throw new Error('Database not connected');
    }

    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalCommits,
      totalDependencies,
      totalProjects,
      riskDistribution,
      activity24h,
      activity7d,
      activity30d
    ] = await Promise.all([
      this.commits.countDocuments(),
      this.invisibleDeps.countDocuments(),
      this.projects.countDocuments(),
      this.commits.aggregate([
        { $group: { _id: '$bugRisk', count: { $sum: 1 } } }
      ]).toArray(),
      this.commits.countDocuments({ timestamp: { $gte: last24h } }),
      this.commits.countDocuments({ timestamp: { $gte: last7d } }),
      this.commits.countDocuments({ timestamp: { $gte: last30d } })
    ]);

    const riskDist = riskDistribution.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {} as Record<string, number>);

    return {
      totalCommits,
      totalDependencies,
      totalProjects,
      riskDistribution: riskDist,
      recentActivity: {
        last24h: activity24h,
        last7d: activity7d,
        last30d: activity30d
      }
    };
  }

  /**
   * Save a real-time change event
   */
  async saveChangeEvent(changeEvent: any): Promise<void> {
    if (!this.db) throw new Error('Database not connected');

    try {
      const changeEvents = this.db.collection('change_events');
      await changeEvents.insertOne(changeEvent);
      console.log(`✅ Saved change event: ${changeEvent.type} ${changeEvent.file}`);
    } catch (error) {
      console.error('❌ Failed to save change event:', error);
      throw error;
    }
  }

  /**
   * Get recent change events
   */
  async getRecentChangeEvents(options: {
    limit?: number;
    since?: Date;
    file?: string;
    type?: 'added' | 'modified' | 'deleted';
  } = {}): Promise<any[]> {
    if (!this.db) throw new Error('Database not connected');

    const changeEvents = this.db.collection('change_events');
    const filter: any = {};

    if (options.since) {
      filter.timestamp = { $gte: options.since };
    }

    if (options.file) {
      filter.file = { $regex: options.file, $options: 'i' };
    }

    if (options.type) {
      filter.type = options.type;
    }

    return await changeEvents
      .find(filter)
      .sort({ timestamp: -1 })
      .limit(options.limit || 50)
      .toArray();
  }

  async close(): Promise<void> {
    await this.client.close();
    console.log('✅ MongoDB connection closed');
  }
}