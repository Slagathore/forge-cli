import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  hashFile,
  getFileState,
  hasFileChanged,
  createFileHash,
  hashFiles,
} from '../../src/core/file-hash.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

describe('File Hashing', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-hash-'));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('produces consistent hashes for identical content', async () => {
    const filePath = path.join(tempDir, 'test.txt');
    await fs.writeFile(filePath, 'hello world');

    const hash1 = await hashFile(filePath);
    const hash2 = await hashFile(filePath);

    expect(hash1).toBe(hash2);
    expect(hash1).toMatch(/^[a-f0-9]{64}$/);
  });

  it('produces different hashes for different content', async () => {
    const file1 = path.join(tempDir, 'test1.txt');
    const file2 = path.join(tempDir, 'test2.txt');

    await fs.writeFile(file1, 'hello');
    await fs.writeFile(file2, 'world');

    const hash1 = await hashFile(file1);
    const hash2 = await hashFile(file2);

    expect(hash1).not.toBe(hash2);
  });

  it('detects file changes', async () => {
    const filePath = path.join(tempDir, 'test.txt');
    await fs.writeFile(filePath, 'original');

    const originalHash = await hashFile(filePath);

    await fs.writeFile(filePath, 'modified');

    const changed = await hasFileChanged(filePath, originalHash);
    expect(changed).toBe(true);
  });

  it('detects file deletion as a change', async () => {
    const filePath = path.join(tempDir, 'test.txt');
    await fs.writeFile(filePath, 'content');

    const hash = await hashFile(filePath);
    await fs.unlink(filePath);

    const changed = await hasFileChanged(filePath, hash);
    expect(changed).toBe(true);
  });

  it('getFileState returns correct info for existing file', async () => {
    const filePath = path.join(tempDir, 'test.txt');
    const content = 'test content';
    await fs.writeFile(filePath, content);

    const state = await getFileState(filePath);

    expect(state.exists).toBe(true);
    expect(state.hash).toBeTruthy();
    expect(state.size).toBe(content.length);
    expect(state.lastModified).toBeInstanceOf(Date);
  });

  it('getFileState returns correct info for non-existent file', async () => {
    const filePath = path.join(tempDir, 'nonexistent.txt');

    const state = await getFileState(filePath);

    expect(state.exists).toBe(false);
    expect(state.hash).toBe('');
    expect(state.size).toBe(0);
  });

  it('createFileHash creates valid FileHash object', async () => {
    const filePath = path.join(tempDir, 'test.txt');
    await fs.writeFile(filePath, 'content');

    const fileHash = await createFileHash(filePath);

    expect(fileHash.path).toBe(filePath);
    expect(fileHash.hash).toBeTruthy();
    expect(fileHash.timestamp).toBeInstanceOf(Date);
  });

  it('hashFiles batches multiple files', async () => {
    const files = ['file1.txt', 'file2.txt', 'file3.txt'];

    for (const file of files) {
      await fs.writeFile(
        path.join(tempDir, file),
        `content of ${file}`,
      );
    }

    const filePaths = files.map(f => path.join(tempDir, f));
    const hashes = await hashFiles(filePaths);

    expect(hashes.size).toBe(3);
    for (const filePath of filePaths) {
      expect(hashes.get(filePath)).toBeTruthy();
    }
  });

  it('hashFiles skips missing files without throwing', async () => {
    const file1 = path.join(tempDir, 'exists.txt');
    const file2 = path.join(tempDir, 'missing.txt');

    await fs.writeFile(file1, 'content');

    const hashes = await hashFiles([file1, file2]);

    expect(hashes.size).toBe(1);
    expect(hashes.has(file1)).toBe(true);
    expect(hashes.has(file2)).toBe(false);
  });
});
