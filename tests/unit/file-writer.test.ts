import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FileWriter } from '../../src/godot/writer.js';
import { Transaction } from '../../src/core/transaction.js';
import type { GeneratedFile } from '../../src/core/types.js';
import { getDefaultConfig } from '../../src/core/config.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

describe('FileWriter', () => {
  let tempDir: string;
  let writer: FileWriter;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-writer-'));
    const config = getDefaultConfig();
    config.writePermissions.allowedDirs = ['scripts'];
    config.writePermissions.allowedFiles = ['project.godot'];
    writer = new FileWriter(tempDir, config);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('writes new file successfully', async () => {
    const tx = new Transaction();

    const file: GeneratedFile = {
      path: 'scripts/test.gd',
      content: 'extends Node',
      type: 'script',
      isNew: true,
      description: 'Test script',
    };

    const result = await writer.writeFiles([file], tx);
    await tx.commit();

    expect(result.written).toEqual(['scripts/test.gd']);
    expect(result.failed).toEqual([]);

    const content = await fs.readFile(
      path.join(tempDir, 'scripts/test.gd'),
      'utf-8',
    );
    expect(content).toBe('extends Node');
  });

  it('creates backup when modifying existing file', async () => {
    await fs.mkdir(path.join(tempDir, 'scripts'), { recursive: true });
    await fs.writeFile(
      path.join(tempDir, 'scripts/test.gd'),
      'original content',
    );

    const tx = new Transaction();

    const file: GeneratedFile = {
      path: 'scripts/test.gd',
      content: 'modified content',
      type: 'script',
      isNew: false,
      description: 'Modified script',
    };

    await writer.writeFiles([file], tx);
    await tx.commit();

    const content = await fs.readFile(
      path.join(tempDir, 'scripts/test.gd'),
      'utf-8',
    );
    expect(content).toBe('modified content');

    const backupDir = path.join(tempDir, 'forge/backups');
    const backups = await fs.readdir(backupDir);
    expect(backups.length).toBe(1);
    expect(backups[0]).toMatch(/test\.gd\..*\.bak/);

    const backupContent = await fs.readFile(
      path.join(backupDir, backups[0]),
      'utf-8',
    );
    expect(backupContent).toBe('original content');
  });

  it('rolls back on write failure', async () => {
    await fs.mkdir(path.join(tempDir, 'scripts'), { recursive: true });
    await fs.writeFile(
      path.join(tempDir, 'scripts/test.gd'),
      'original',
    );

    const tx = new Transaction();

    try {
      await writer.writeFiles([{
        path: 'scripts/test.gd',
        content: 'modified',
        type: 'script',
        isNew: false,
        description: 'Test',
      }], tx);

      await tx.execute(
        async () => { throw new Error('Forced failure'); },
        async () => {},
        'Failing action',
      );

      expect.fail('Should have thrown');
    } catch {
      // expected
    }

    const content = await fs.readFile(
      path.join(tempDir, 'scripts/test.gd'),
      'utf-8',
    );
    expect(content).toBe('original');
  });

  it('rejects path traversal attempts', async () => {
    const tx = new Transaction();

    const file: GeneratedFile = {
      path: '../../../etc/passwd',
      content: 'malicious',
      type: 'script',
      isNew: true,
      description: 'Attack',
    };

    await expect(
      writer.writeFiles([file], tx),
    ).rejects.toThrow();
  });

  it('rejects writes to disallowed directories', async () => {
    const tx = new Transaction();

    const file: GeneratedFile = {
      path: 'assets/sprite.png',
      content: 'data',
      type: 'script',
      isNew: true,
      description: 'Test',
    };

    await expect(
      writer.writeFiles([file], tx),
    ).rejects.toThrow();
  });

  it('handles multiple files in transaction', async () => {
    const tx = new Transaction();

    const files: GeneratedFile[] = [
      {
        path: 'scripts/player.gd',
        content: 'extends CharacterBody2D',
        type: 'script',
        isNew: true,
        description: 'Player',
      },
      {
        path: 'scripts/enemy.gd',
        content: 'extends CharacterBody2D',
        type: 'script',
        isNew: true,
        description: 'Enemy',
      },
    ];

    const result = await writer.writeFiles(files, tx);
    await tx.commit();

    expect(result.written).toHaveLength(2);

    const player = await fs.readFile(
      path.join(tempDir, 'scripts/player.gd'),
      'utf-8',
    );
    const enemy = await fs.readFile(
      path.join(tempDir, 'scripts/enemy.gd'),
      'utf-8',
    );

    expect(player).toBe('extends CharacterBody2D');
    expect(enemy).toBe('extends CharacterBody2D');
  });
});
