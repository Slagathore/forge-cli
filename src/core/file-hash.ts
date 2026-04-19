import fs from 'fs/promises';
import { createHash } from 'crypto';
import type { FileHash, FileState } from './types.js';
import { FileSystemError } from './errors.js';

export async function hashFile(filePath: string): Promise<string> {
  try {
    const content = await fs.readFile(filePath);
    return createHash('sha256').update(content).digest('hex');
  } catch (error) {
    throw new FileSystemError(`Failed to hash file: ${filePath}`, { filePath, error });
  }
}

export async function getFileState(filePath: string): Promise<FileState> {
  try {
    const stats = await fs.stat(filePath);
    const hash = await hashFile(filePath);

    return {
      path: filePath,
      exists: true,
      hash,
      lastModified: stats.mtime,
      size: stats.size,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return {
        path: filePath,
        exists: false,
        hash: '',
        lastModified: new Date(0),
        size: 0,
      };
    }
    throw new FileSystemError(`Failed to get file state: ${filePath}`, { filePath, error });
  }
}

export async function hasFileChanged(
  filePath: string,
  expectedHash: string,
): Promise<boolean> {
  const state = await getFileState(filePath);
  if (!state.exists) return true;
  return state.hash !== expectedHash;
}

export async function createFileHash(filePath: string): Promise<FileHash> {
  const hash = await hashFile(filePath);
  return {
    path: filePath,
    hash,
    timestamp: new Date(),
  };
}

export async function hashFiles(filePaths: string[]): Promise<Map<string, string>> {
  const hashes = new Map<string, string>();

  await Promise.all(
    filePaths.map(async (filePath) => {
      try {
        const hash = await hashFile(filePath);
        hashes.set(filePath, hash);
      } catch {
        // TODO: Decide whether to log skipped files or surface errors to caller.
      }
    }),
  );

  return hashes;
}
