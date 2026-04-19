import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ProjectScanner } from '../../src/godot/scanner.js';
import { getDefaultConfig } from '../../src/core/config.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

describe('ProjectScanner', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-scan-'));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('scans allowed dirs for known Godot files', async () => {
    await fs.mkdir(path.join(tempDir, 'scripts'), { recursive: true });
    await fs.mkdir(path.join(tempDir, 'scenes'), { recursive: true });

    await fs.writeFile(
      path.join(tempDir, 'scripts', 'player.gd'),
      'extends Node\\nclass_name Player\\n',
    );
    await fs.writeFile(
      path.join(tempDir, 'scenes', 'world.tscn'),
      '[node name=\"World\" type=\"Node2D\"]\\n',
    );

    const config = getDefaultConfig();
    config.writePermissions.allowedDirs = ['scripts', 'scenes'];

    const scanner = new ProjectScanner(tempDir, config);
    const scanned = await scanner.scan();

    const paths = scanned.map((f) => f.path).sort();
    expect(paths).toEqual(['scenes/world.tscn', 'scripts/player.gd']);

    const types = scanned.reduce((acc, f) => {
      acc[f.path] = f.type;
      return acc;
    }, {} as Record<string, string>);

    expect(types['scripts/player.gd']).toBe('script');
    expect(types['scenes/world.tscn']).toBe('scene');

    const player = scanned.find((f) => f.path === 'scripts/player.gd');
    const world = scanned.find((f) => f.path === 'scenes/world.tscn');
    expect(player).toBeDefined();
    expect(world).toBeDefined();
  });
});
