import fs from 'fs/promises';
import path from 'path';
import type { GeneratedFile } from '../core/types.js';
import { Transaction } from '../core/transaction.js';
import { atomicWriteFile } from '../core/atomic-fs.js';
import type { ForgeConfig } from '../core/config.js';
import { PathValidator } from '../security/path-validator.js';

export interface WriteResult {
  written: string[];
  failed: Array<{ file: string; error: string }>;
  backedUp: string[];
}

export class FileWriter {
  private validator: PathValidator;

  constructor(
    private projectPath: string,
    config: ForgeConfig,
  ) {
    this.validator = new PathValidator(projectPath, config);
  }

  async writeFiles(
    files: GeneratedFile[],
    tx: Transaction,
  ): Promise<WriteResult> {
    const result: WriteResult = {
      written: [],
      failed: [],
      backedUp: [],
    };

    for (const file of files) {
      try {
        const backedUp = await this.writeFile(file, tx);
        if (backedUp) {
          result.backedUp.push(backedUp);
        }
        result.written.push(file.path);
      } catch (error) {
        result.failed.push({
          file: file.path,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        throw error;
      }
    }

    return result;
  }

  private async writeFile(
    file: GeneratedFile,
    tx: Transaction,
  ): Promise<string | null> {
    this.validator.assertWriteAllowed(file.path);

    const fullPath = this.resolvePath(file.path);
    const dir = path.dirname(fullPath);

    await tx.execute(
      async () => fs.mkdir(dir, { recursive: true }),
      async () => {},
      `Create directory ${dir}`,
    );

    let backupPath: string | null = null;
    const exists = await this.fileExists(fullPath);
    if (exists) {
      backupPath = await this.createBackup(fullPath, tx);
    }

    await tx.execute(
      async () => {
        await atomicWriteFile(fullPath, file.content, 'utf8');
      },
      async () => {
        if (backupPath) {
          await fs.copyFile(backupPath, fullPath);
        } else {
          await fs.unlink(fullPath).catch(() => {});
        }
      },
      `Write file ${fullPath}`,
    );

    return backupPath;
  }

  private async createBackup(
    filePath: string,
    tx: Transaction,
  ): Promise<string> {
    const backupDir = path.join(this.projectPath, 'forge', 'backups');

    await tx.execute(
      async () => fs.mkdir(backupDir, { recursive: true }),
      async () => {},
      'Create backup directory',
    );

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const basename = path.basename(filePath);
    const backupPath = path.join(backupDir, `${basename}.${timestamp}.bak`);

    await tx.execute(
      async () => fs.copyFile(filePath, backupPath),
      async () => fs.unlink(backupPath).catch(() => {}),
      `Backup ${filePath} to ${backupPath}`,
    );

    return backupPath;
  }

  private resolvePath(filePath: string): string {
    if (filePath.startsWith('res://')) {
      return path.join(this.projectPath, filePath.slice('res://'.length));
    }

    if (path.isAbsolute(filePath)) {
      return filePath;
    }

    return path.join(this.projectPath, filePath);
  }

  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

}
