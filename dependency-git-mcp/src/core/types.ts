// Core types for DependencyGit MCP - "Git for Dependencies"

export interface DependencyCommit {
  id: string; // Like git commit hash
  timestamp: Date;
  author: "claude" | "human" | string;
  message: string; // Change description
  parentCommits: string[]; // Like git parents
  affectedFiles: string[];
  invisibleDeps: InvisibleDependency[];
  bugRisk: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  impactRadius: number; // How many things this affects
  hash: string; // Content-based hash for integrity
}

export interface InvisibleDependency {
  type: "api_call" | "db_query" | "rmq_publish" | "env_var" | "config" | "external_service" | "import_dependency";
  source: string; // File that makes the call
  target: string; // API endpoint, queue name, imported module, etc.
  pattern: string; // Regex/AST pattern that detected it
  confidence: number; // 0-1, how sure we are
  detectedAt: Date;
  examples: string[]; // Code snippets showing the dependency
}

export interface FileChange {
  path: string;
  type: "create" | "modify" | "delete";
  linesAdded: number;
  linesDeleted: number;
  functionsChanged: string[];
  importsChanged: string[];
  exportsChanged: string[];
  beforeHash: string;
  afterHash: string;
}

// Git-like command results
export interface BlameResult {
  file: string;
  line?: number;
  commit: DependencyCommit;
  relatedCommits: DependencyCommit[];
  bugAnalysis: {
    likelyCause: string;
    affectedSystems: string[];
    riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  };
}

export interface DiffResult {
  fromCommit: string;
  toCommit: string;
  changedFiles: FileChange[];
  addedDependencies: InvisibleDependency[];
  removedDependencies: InvisibleDependency[];
  impactAnalysis: {
    affectedSystems: string[];
    riskAssessment: string;
    recommendations: string[];
  };
}

export interface StatusResult {
  currentHead: string;
  uncommittedChanges: FileChange[];
  detectedDependencies: InvisibleDependency[];
  healthCheck: {
    circularDependencies: string[];
    missingDependencies: string[];
    riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  };
}

export interface ImpactAnalysis {
  targetFiles: string[];
  affectedSystems: string[];
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  dangerZones: {
    file: string;
    reason: string;
    affectedCount: number;
  }[];
  recommendations: string[];
  safetyChecks: string[];
}

export interface FixContext {
  bugDescription: string;
  relevantCommits: DependencyCommit[];
  dependencyContext: {
    incoming: InvisibleDependency[];
    outgoing: InvisibleDependency[];
  };
  impactPreview: ImpactAnalysis;
  safetyConstraints: string[];
  recommendedApproach: string;
}

// Database schemas
export interface GraphNode {
  id: string;
  type: "file" | "function" | "component" | "dependency";
  name: string;
  properties: Record<string, any>;
}

export interface GraphEdge {
  from: string;
  to: string;
  type: "imports" | "calls" | "depends_on" | "affects" | "caused_by";
  properties: Record<string, any>;
}

// MCP Tool configurations
export interface DependencyPattern {
  name: string;
  type: InvisibleDependency["type"];
  patterns: RegExp[];
  confidence: number;
  examples: string[];
}

export interface ProjectConfig {
  name: string;
  rootPath: string;
  techStack: string[];
  watchPatterns: string[];
  excludePatterns: string[];
  customPatterns: DependencyPattern[];
}

// Command options
export interface LogOptions {
  since?: string;
  file?: string;
  author?: string;
  oneline?: boolean;
  limit?: number;
}

export interface BlameOptions {
  line?: number;
  bugDescription?: string;
  includeRelated?: boolean;
}

export interface ImpactOptions {
  preview?: boolean;
  riskTolerance?: "low" | "medium" | "high";
  includeInvisible?: boolean;
}

export interface DiscoveryOptions {
  scanPath: string;
  patterns?: string[];
  confidence?: number;
  recursive?: boolean;
  maxDepth?: number;
}