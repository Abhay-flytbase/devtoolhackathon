// Core Git-like commands for dependency tracking
import { Neo4jDatabase } from '../database/neo4j.js';
import { MongoDatabase } from '../database/mongodb.js';
import {
  DependencyCommit,
  BlameResult,
  DiffResult,
  StatusResult,
  ImpactAnalysis,
  FixContext,
  LogOptions,
  BlameOptions,
  ImpactOptions
} from '../core/types.js';
import { v4 as uuidv4 } from 'uuid';
import chalk from 'chalk';

export class DependencyGitCommands {
  private neo4j: Neo4jDatabase;
  private mongo: MongoDatabase;

  constructor(neo4j: Neo4jDatabase, mongo: MongoDatabase) {
    this.neo4j = neo4j;
    this.mongo = mongo;
  }


  /**
   * dep_log - Show dependency change timeline (like "git log")
   */
  async depLog(options: LogOptions = {}): Promise<{
    commits: DependencyCommit[];
    formatted: string;
  }> {
    try {
      const commits = await this.mongo.getCommitHistory({
        since: options.since ? new Date(options.since) : undefined,
        file: options.file,
        author: options.author,
        limit: options.limit || 10
      });

      const formatted = this.formatLogOutput(commits, options.oneline || false);

      return { commits, formatted };
    } catch (error) {
      throw new Error(`Failed to get dependency log: ${error}`);
    }
  }

  /**
   * dep_blame - Find what change caused a bug (like "git blame")
   */
  async depBlame(file: string, options: BlameOptions = {}): Promise<BlameResult> {
    try {
      // Find the most recent commit that affected this file
      const commit = await this.neo4j.findCommitByFileAndLine(file, options.line);

      if (!commit) {
        throw new Error(`No commits found affecting ${file}${options.line ? ` at line ${options.line}` : ''}`);
      }

      // Get related commits for context
      const relatedCommits = await this.mongo.findRelatedCommits([file], 5);

      // Analyze the bug context
      const impactAnalysis = await this.mongo.getImpactAnalysis([file]);

      const bugAnalysis = {
        likelyCause: commit.message,
        affectedSystems: impactAnalysis.affectedDependencies.map(dep => dep.target),
        riskLevel: commit.bugRisk
      };

      return {
        file,
        line: options.line,
        commit,
        relatedCommits: relatedCommits.filter(c => c.id !== commit.id),
        bugAnalysis
      };
    } catch (error) {
      throw new Error(`Failed to blame ${file}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * dep_status - Show current dependency state (like "git status")
   */
  async depStatus(showInvisible = false): Promise<StatusResult> {
    try {
      // Get recent commits (current "head")
      const recentCommits = await this.mongo.getCommitHistory({ limit: 1 });
      const currentHead = recentCommits[0]?.id || 'no commits';

      // For demo purposes, simulate uncommitted changes
      const uncommittedChanges: any[] = []; // TODO: Implement real file watching

      // Get detected dependencies
      const detectedDependencies = showInvisible
        ? await this.mongo.getInvisibleDependencies({ minConfidence: 0.7 })
        : [];

      // Health check
      const stats = await this.mongo.getStats();
      const healthCheck = {
        circularDependencies: [], // TODO: Implement circular dependency detection
        missingDependencies: [], // TODO: Implement missing dependency detection
        riskLevel: this.calculateOverallRisk(stats.riskDistribution)
      };

      return {
        currentHead,
        uncommittedChanges,
        detectedDependencies,
        healthCheck
      };
    } catch (error) {
      throw new Error(`Failed to get dependency status: ${error}`);
    }
  }


  /**
   * claude_fix_with_context - Safe fix mode with full dependency context
   */
  async claudeFixWithContext(
    bugDescription: string,
    file?: string,
    riskTolerance: 'low' | 'medium' | 'high' = 'medium'
  ): Promise<FixContext> {
    try {
      const targetFiles = file ? [file] : [];

      // Get relevant commits
      const relevantCommits = file
        ? await this.mongo.findRelatedCommits([file], 5)
        : await this.mongo.getCommitHistory({ limit: 10 });

      // Get dependency context
      const dependencyContext = {
        incoming: await this.mongo.getInvisibleDependencies({ target: file }),
        outgoing: await this.mongo.getInvisibleDependencies({ source: file })
      };

      // Get impact preview
      const impactPreview = targetFiles.length > 0
        ? await this.depImpact(targetFiles, bugDescription)
        : {
            targetFiles: [],
            affectedSystems: [],
            riskLevel: 'LOW' as const,
            dangerZones: [],
            recommendations: [],
            safetyChecks: []
          };

      // Generate safety constraints based on risk tolerance
      const safetyConstraints = this.generateSafetyConstraints(riskTolerance, impactPreview);

      // Recommend approach
      const recommendedApproach = this.generateFixApproach(
        bugDescription,
        impactPreview,
        riskTolerance
      );

      return {
        bugDescription,
        relevantCommits,
        dependencyContext,
        impactPreview,
        safetyConstraints,
        recommendedApproach
      };
    } catch (error) {
      throw new Error(`Failed to generate fix context: ${error}`);
    }
  }

  // Helper methods
  private formatLogOutput(commits: DependencyCommit[], oneline: boolean): string {
    if (commits.length === 0) {
      return chalk.yellow('No commits found');
    }

    return commits.map(commit => {
      const shortId = commit.id.substring(0, 8);
      const date = commit.timestamp.toISOString().split('T')[0];
      const riskColor = this.getRiskColor(commit.bugRisk);

      if (oneline) {
        return `${chalk.yellow(shortId)} ${riskColor(commit.bugRisk)} ${commit.message} (${commit.author}, ${date})`;
      } else {
        return [
          `${chalk.yellow('commit')} ${commit.id}`,
          `${chalk.gray('Author:')} ${commit.author}`,
          `${chalk.gray('Date:')} ${commit.timestamp.toISOString()}`,
          `${chalk.gray('Risk:')} ${riskColor(commit.bugRisk)}`,
          `${chalk.gray('Impact:')} ${commit.impactRadius} systems`,
          `${chalk.gray('Files:')} ${commit.affectedFiles.join(', ')}`,
          '',
          `    ${commit.message}`,
          ''
        ].join('\n');
      }
    }).join('\n');
  }

  private getRiskColor(risk: string): (text: string) => string {
    switch (risk) {
      case 'CRITICAL': return chalk.red.bold;
      case 'HIGH': return chalk.red;
      case 'MEDIUM': return chalk.yellow;
      case 'LOW': return chalk.green;
      default: return chalk.gray;
    }
  }

  private calculateOverallRisk(riskDistribution: Record<string, number>): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    const total = Object.values(riskDistribution).reduce((sum, count) => sum + count, 0);
    if (total === 0) return 'LOW';

    const criticalPercent = (riskDistribution.CRITICAL || 0) / total;
    const highPercent = (riskDistribution.HIGH || 0) / total;

    if (criticalPercent > 0.1) return 'CRITICAL';
    if (highPercent > 0.2) return 'HIGH';
    if ((riskDistribution.MEDIUM || 0) / total > 0.3) return 'MEDIUM';
    return 'LOW';
  }

  private calculateRiskLevel(
    affectedSystemsCount: number,
    highRiskCommits: number,
    averageImpactRadius: number
  ): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    let score = 0;

    // Factor in affected systems
    if (affectedSystemsCount > 10) score += 3;
    else if (affectedSystemsCount > 5) score += 2;
    else if (affectedSystemsCount > 2) score += 1;

    // Factor in high risk commits
    if (highRiskCommits > 3) score += 3;
    else if (highRiskCommits > 1) score += 2;
    else if (highRiskCommits > 0) score += 1;

    // Factor in impact radius
    if (averageImpactRadius > 15) score += 2;
    else if (averageImpactRadius > 8) score += 1;

    if (score >= 7) return 'CRITICAL';
    if (score >= 5) return 'HIGH';
    if (score >= 3) return 'MEDIUM';
    return 'LOW';
  }

  private generateRecommendations(
    riskLevel: string,
    dangerZones: Array<{ file: string; reason: string; affectedCount: number }>
  ): string[] {
    const recommendations: string[] = [];

    if (riskLevel === 'CRITICAL') {
      recommendations.push('🚨 STOP: This change affects critical systems');
      recommendations.push('Consider breaking this into smaller, safer changes');
      recommendations.push('Review all affected dependencies before proceeding');
    } else if (riskLevel === 'HIGH') {
      recommendations.push('⚠️ High risk change detected');
      recommendations.push('Test thoroughly in staging environment');
      recommendations.push('Consider gradual rollout strategy');
    }

    if (dangerZones.length > 0) {
      recommendations.push(`Monitor these systems closely: ${dangerZones.map(z => z.file).join(', ')}`);
    }

    recommendations.push('Run comprehensive integration tests');
    recommendations.push('Have rollback plan ready');

    return recommendations;
  }

  private generateSafetyChecks(riskLevel: string, affectedSystems: string[]): string[] {
    const checks: string[] = [];

    checks.push('Verify all affected systems are properly tested');
    checks.push('Check that rollback procedures are in place');

    if (riskLevel === 'CRITICAL' || riskLevel === 'HIGH') {
      checks.push('Get additional code review');
      checks.push('Deploy to staging environment first');
      checks.push('Monitor system metrics after deployment');
    }

    if (affectedSystems.length > 5) {
      checks.push('Coordinate with teams owning affected systems');
    }

    return checks;
  }

  private generateSafetyConstraints(
    riskTolerance: string,
    impact: ImpactAnalysis
  ): string[] {
    const constraints: string[] = [];

    if (riskTolerance === 'low') {
      constraints.push('Avoid changes that affect more than 3 systems');
      constraints.push('Test all changes in isolation first');
      constraints.push('Get explicit approval for any breaking changes');
    }

    if (impact.riskLevel === 'CRITICAL' || impact.riskLevel === 'HIGH') {
      constraints.push('Mandatory staging deployment');
      constraints.push('Additional code review required');
    }

    constraints.push('Maintain backward compatibility');
    constraints.push('Document all dependency changes');

    return constraints;
  }

  private generateFixApproach(
    bugDescription: string,
    impact: ImpactAnalysis,
    riskTolerance: string
  ): string {
    if (impact.riskLevel === 'CRITICAL') {
      return 'Isolate the bug fix to minimize impact. Consider feature flags for gradual rollout.';
    }

    if (impact.riskLevel === 'HIGH') {
      return 'Fix with comprehensive testing. Deploy to staging first, then production with monitoring.';
    }

    if (riskTolerance === 'low') {
      return 'Conservative fix approach: minimal changes, extensive testing, gradual rollout.';
    }

    return 'Standard fix approach: targeted changes with appropriate testing and monitoring.';
  }


  // dep_impact - Analyze potential impact of changes
  async depImpact(
    targetFiles: string[],
    fixDescription: string,
    options: ImpactOptions = {}
  ): Promise<ImpactAnalysis> {
    try {
      // Real analysis
      const impact = await this.mongo.getImpactAnalysis(targetFiles);

      // Get graph-based impact analysis
      const graphImpact = await this.neo4j.getImpactAnalysis(targetFiles);

      const affectedSystems = [
        ...impact.riskAssessment.affectedSystems,
        ...graphImpact
      ];

      // Calculate risk level based on impact radius and affected systems
      const riskLevel = this.calculateRiskLevel(
        affectedSystems.length,
        impact.riskAssessment.highRiskCommits,
        impact.riskAssessment.averageImpactRadius
      );

      // Identify danger zones
      const dangerZones = affectedSystems.map(system => ({
        file: system,
        reason: `Invisible dependency detected`,
        affectedCount: impact.affectedDependencies.filter(dep => dep.target === system).length
      }));

      const recommendations = this.generateRecommendations(riskLevel, dangerZones);
      const safetyChecks = this.generateSafetyChecks(riskLevel, affectedSystems);

      return {
        targetFiles,
        affectedSystems: [...new Set(affectedSystems)],
        riskLevel,
        dangerZones,
        recommendations,
        safetyChecks
      };
    } catch (error) {
      throw new Error(`Failed to analyze impact for ${targetFiles.join(', ')}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}