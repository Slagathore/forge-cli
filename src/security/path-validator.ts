import { normalize, relative, isAbsolute, sep, resolve, join } from 'path';
import type { ForgeConfig } from '../core/config.js';

export class PathValidator {
  constructor(
    private projectRoot: string,
    private config: ForgeConfig,
  ) {}

  isWriteAllowed(targetPath: string): boolean {
    const resolved = this.resolveGodotPath(targetPath);
    if (!resolved) return false;

    const absolutePath = isAbsolute(resolved)
      ? resolved
      : resolve(this.projectRoot, resolved);

    const normalized = normalize(absolutePath);
    const relativePath = relative(this.projectRoot, normalized);

    if (relativePath.startsWith('..') || isAbsolute(relativePath)) {
      return false;
    }

    const normalizedRelative = this.normalizePath(relativePath);

    for (const denied of this.config.writePermissions.deniedDirs) {
      if (this.pathStartsWith(normalizedRelative, denied)) {
        return false;
      }
    }

    if (!normalizedRelative.includes('/')) {
      if (this.config.writePermissions.deniedFiles.includes(normalizedRelative)) {
        return false;
      }
    }

    if (!normalizedRelative.includes('/')) {
      return this.config.writePermissions.allowedFiles.includes(normalizedRelative);
    }

    for (const allowed of this.config.writePermissions.allowedDirs) {
      if (this.pathStartsWith(normalizedRelative, allowed)) {
        return true;
      }
    }

    return false;
  }

  assertWriteAllowed(targetPath: string): void {
    if (!this.isWriteAllowed(targetPath)) {
      const rel = this.normalizePath(relative(this.projectRoot, normalize(targetPath)));
      throw new Error(
        `Write denied: ${rel}
` +
          `Allowed dirs: ${this.config.writePermissions.allowedDirs.join(', ')}
` +
          `Allowed files: ${this.config.writePermissions.allowedFiles.join(', ')}`,
      );
    }
  }

  private resolveGodotPath(targetPath: string): string | null {
    if (targetPath.startsWith('res://')) {
      return join(this.projectRoot, targetPath.slice('res://'.length));
    }
    if (targetPath.startsWith('user://')) {
      return null;
    }
    return targetPath;
  }

  private normalizePath(p: string): string {
    return p.split(sep).join('/');
  }

  private pathStartsWith(pathValue: string, dir: string): boolean {
    const normalized = this.normalizePath(pathValue);
    const normalizedDir = this.normalizePath(dir);
    return normalized === normalizedDir || normalized.startsWith(normalizedDir + '/');
  }
}
