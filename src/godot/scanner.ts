import fs from 'fs/promises';
import path from 'path';
import { glob } from 'glob';
import { hashFile } from '../core/file-hash.js';
import type { ForgeConfig } from '../core/config.js';
import type { GodotFileType, GDScriptInfo, SceneInfo } from '../core/types.js';
import { GDScriptParser } from './parser.js';
import { SceneParser } from './scene-parser.js';

export interface ScannedFile {
  path: string; // project-relative path (posix-style)
  type: GodotFileType;
  hash: string;
  lastModified: string;
  size: number;
  scriptInfo?: GDScriptInfo;
  sceneInfo?: SceneInfo;
}

export class ProjectScanner {
  private gdParser = new GDScriptParser();
  private sceneParser = new SceneParser();

  constructor(
    private projectPath: string,
    private config: ForgeConfig,
  ) {}

  async scan(): Promise<ScannedFile[]> {
    const patterns = this.buildPatterns();
    const ignore = this.buildIgnore();

    const files = await glob(patterns, {
      cwd: this.projectPath,
      nodir: true,
      dot: false,
      ignore,
    });

    const results: ScannedFile[] = [];

    for (const file of files) {
      const fullPath = path.join(this.projectPath, file);
      const stats = await fs.stat(fullPath);
      const type = this.detectType(file);
      const hash = await hashFile(fullPath);

      let scriptInfo: GDScriptInfo | undefined;
      let sceneInfo: SceneInfo | undefined;

      if (type === 'script') {
        try {
          scriptInfo = await this.gdParser.parse(fullPath);
        } catch (error) {
          console.warn(`Failed to parse script: ${file}`, error);
        }
      }

      if (type === 'scene') {
        try {
          sceneInfo = await this.sceneParser.parse(fullPath);
        } catch (error) {
          console.warn(`Failed to parse scene: ${file}`, error);
        }
      }

      results.push({
        path: file.split(path.sep).join('/'),
        type,
        hash,
        lastModified: stats.mtime.toISOString(),
        size: stats.size,
        scriptInfo,
        sceneInfo,
      });
    }

    return results;
  }

  private detectType(filePath: string): GodotFileType {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.gd') return 'script';
    if (ext === '.tscn') return 'scene';
    if (ext === '.tres' || ext === '.res') return 'resource';
    return 'unknown';
  }

  private buildPatterns(): string[] {
    const patterns: string[] = [];
    const allowedDirs = this.config.writePermissions.allowedDirs;

    for (const dir of allowedDirs) {
      patterns.push(`${dir}/**/*.gd`);
      patterns.push(`${dir}/**/*.tscn`);
      patterns.push(`${dir}/**/*.tres`);
      patterns.push(`${dir}/**/*.res`);
    }

    // Also scan allowed root files if they match known extensions
    for (const file of this.config.writePermissions.allowedFiles) {
      patterns.push(file);
    }

    return patterns;
  }

  private buildIgnore(): string[] {
    return this.config.writePermissions.deniedDirs.map((dir) => `${dir}/**/*`);
  }
}
