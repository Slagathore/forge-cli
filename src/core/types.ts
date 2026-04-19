import { z } from 'zod';

// ============================================================================
// SAFETY & TRANSACTION TYPES
// ============================================================================

export interface AtomicAction {
  execute: () => Promise<void>;
  rollback: () => Promise<void>;
  description: string;
}

export interface TransactionResult<T = void> {
  success: boolean;
  data?: T;
  error?: Error;
  actionsExecuted: number;
  actionsRolledBack?: number;
}

// ============================================================================
// FILE SYSTEM TYPES
// ============================================================================

export interface FileHash {
  path: string;
  hash: string;
  timestamp: Date;
}

export interface FileState {
  path: string;
  exists: boolean;
  hash: string;
  lastModified: Date;
  size: number;
}

// ============================================================================
// GODOT TYPES
// ============================================================================

export const GodotFileTypeSchema = z.enum([
  'script',
  'scene',
  'resource',
  'unknown',
]);
export type GodotFileType = z.infer<typeof GodotFileTypeSchema>;

export const GodotVersionSchema = z.object({
  major: z.number(),
  minor: z.number(),
  patch: z.number(),
  configVersion: z.number(),
  string: z.string(),
});
export type GodotVersion = z.infer<typeof GodotVersionSchema>;

export interface GDScriptInfo {
  filePath: string;
  className?: string;
  extends?: string;
  signals: Array<{
    name: string;
    parameters: string[];
  }>;
  functions: Array<{
    name: string;
    parameters: string[];
    returnType?: string;
    isPublic: boolean;
  }>;
  exportedVars: Array<{
    name: string;
    type?: string;
  }>;
  dependencies: Array<{
    path: string;
    type: 'preload' | 'load';
  }>;
  constants: Array<{
    name: string;
    value?: string;
  }>;
}

export interface SceneInfo {
  filePath: string;
  rootNode: {
    name: string;
    type: string;
  };
  externalResources: Array<{
    path: string;
    type: string;
    id: string;
  }>;
  nodes: Array<{
    name: string;
    type: string;
    parent?: string;
  }>;
}

// ============================================================================
// MANIFEST TYPES
// ============================================================================

export const ComponentSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: GodotFileTypeSchema,
  file: z.string(),
  hash: z.string(),
  purpose: z.string(),
  dependencies: z.array(z.string()),
  api: z.array(z.object({
    name: z.string(),
    type: z.enum(['function', 'property', 'signal', 'constant']),
    signature: z.string().optional(),
  })),
  created: z.string().datetime(),
  lastModified: z.string().datetime(),
  lastScanned: z.string().datetime(),
});
export type Component = z.infer<typeof ComponentSchema>;

export const ManifestSchema = z.object({
  schemaVersion: z.number().int(),
  version: z.string(), // CLI version
  projectName: z.string(),
  projectPath: z.string(),
  godotVersion: GodotVersionSchema.optional(),
  created: z.string().datetime(),
  lastModified: z.string().datetime(),
  components: z.record(ComponentSchema),
});
export type Manifest = z.infer<typeof ManifestSchema>;

export const ManifestDeltaSchema = z.object({
  components: z.object({
    add: z.array(ComponentSchema).optional(),
    update: z.array(z.object({
      id: z.string(),
      changes: ComponentSchema.partial(),
    })).optional(),
    remove: z.array(z.string()).optional(),
  }).optional(),
});
export type ManifestDelta = z.infer<typeof ManifestDeltaSchema>;

// ============================================================================
// AI TYPES
// ============================================================================

export const GeneratedFileSchema = z.object({
  path: z.string(),
  content: z.string(),
  type: GodotFileTypeSchema,
  isNew: z.boolean(),
  description: z.string(),
});
export type GeneratedFile = z.infer<typeof GeneratedFileSchema>;

export const GenerationResultSchema = z.object({
  files: z.array(GeneratedFileSchema),
  manifestDelta: ManifestDeltaSchema,
  explanation: z.string(),
  referencesUsed: z.array(z.object({
    source: z.enum(['godot', 'project', 'pattern']),
    id: z.string(),
    snippet: z.string().optional(),
  })).optional(),
});
export type GenerationResult = z.infer<typeof GenerationResultSchema>;

// ============================================================================
// REVIEW TYPES
// ============================================================================

export const ReviewResultSchema = z.object({
  id: z.string(),
  persona: z.enum(['SCAR', 'ARCH', 'WILD']),
  urgency: z.number().min(1).max(10),
  assessment: z.string(),
  tags: z.array(z.string()),
  suggestion: z.string().optional(),
  codeLocation: z.object({
    file: z.string(),
    lineStart: z.number().optional(),
    lineEnd: z.number().optional(),
  }).optional(),
  patch: z.object({
    file: z.string(),
    operation: z.enum(['insert', 'replace', 'delete']),
    lineStart: z.number(),
    lineEnd: z.number().optional(),
    content: z.string().optional(),
  }).optional(),
});
export type ReviewResult = z.infer<typeof ReviewResultSchema>;

// ============================================================================
// REQUEST/RESPONSE TYPES
// ============================================================================

export interface ForgeRequest {
  id: string;
  type: 'generate' | 'modify' | 'fix' | 'query';
  userMessage: string;
  timestamp: Date;
  projectPath: string;
}

export interface ForgeResponse {
  id: string;
  requestId: string;
  success: boolean;
  filesWritten: string[];
  filesModified: string[];
  reviews: ReviewResult[];
  explanation: string;
  error?: string;
  tokensUsed?: {
    input: number;
    output: number;
  };
}

// ============================================================================
// SECURITY TYPES
// ============================================================================

export interface PathValidationResult {
  valid: boolean;
  normalizedPath?: string;
  error?: string;
  reason?: string;
}

// NOTE: write permissions come from forge.config.json (see src/core/config.ts)
