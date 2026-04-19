import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ManifestManager } from '../../src/manifest/manager.js';
import { Transaction } from '../../src/core/transaction.js';
import { ValidationError } from '../../src/core/errors.js';
import type { Component } from '../../src/core/types.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

describe('ManifestManager', () => {
  let tempDir: string;
  let manager: ManifestManager;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-manifest-'));
    manager = new ManifestManager(tempDir);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('creates empty manifest if none exists', async () => {
    const manifest = await manager.load();

    expect(manifest.version).toBe('0.1.0');
    expect(manifest.projectPath).toBe(tempDir);
    expect(manifest.components).toEqual({});
    expect(manifest.schemaVersion).toBe(1);
  });

  it('loads existing manifest', async () => {
    const tx = new Transaction();

    const manifest = await manager.load();
    manifest.projectName = 'Test Project';
    await manager.save(manifest, tx);
    await tx.commit();

    manager.clearCache();
    const loaded = await manager.load();

    expect(loaded.projectName).toBe('Test Project');
  });

  it('applies component addition delta', async () => {
    const tx = new Transaction();

    const component: Component = {
      id: 'test-component',
      name: 'Test',
      type: 'script',
      file: 'scripts/test.gd',
      hash: '',
      purpose: 'Testing',
      dependencies: [],
      api: [],
      created: new Date().toISOString(),
      lastModified: new Date().toISOString(),
      lastScanned: new Date().toISOString(),
    };

    await manager.applyDelta({
      components: {
        add: [component],
      },
    }, tx);
    await tx.commit();

    const loaded = await manager.load();
    expect(loaded.components['test-component']).toBeDefined();
    expect(loaded.components['test-component'].name).toBe('Test');
  });

  it('prevents duplicate component IDs', async () => {
    const tx = new Transaction();

    const component: Component = {
      id: 'test-id',
      name: 'Test',
      type: 'script',
      file: 'scripts/test.gd',
      hash: '',
      purpose: 'Testing',
      dependencies: [],
      api: [],
      created: new Date().toISOString(),
      lastModified: new Date().toISOString(),
      lastScanned: new Date().toISOString(),
    };

    await manager.applyDelta({
      components: { add: [component] },
    }, tx);
    await tx.commit();

    const tx2 = new Transaction();

    await expect(
      manager.applyDelta({
        components: { add: [component] },
      }, tx2),
    ).rejects.toThrow(ValidationError);
  });

  it('applies component update delta', async () => {
    const tx = new Transaction();

    await manager.applyDelta({
      components: {
        add: [{
          id: 'test-id',
          name: 'Original',
          type: 'script',
          file: 'scripts/test.gd',
          hash: 'hash1',
          purpose: 'Original purpose',
          dependencies: [],
          api: [],
          created: new Date().toISOString(),
          lastModified: new Date().toISOString(),
          lastScanned: new Date().toISOString(),
        }],
      },
    }, tx);
    await tx.commit();

    const tx2 = new Transaction();

    await manager.applyDelta({
      components: {
        update: [{
          id: 'test-id',
          changes: {
            name: 'Updated',
            purpose: 'Updated purpose',
          },
        }],
      },
    }, tx2);
    await tx2.commit();

    const loaded = await manager.load();
    expect(loaded.components['test-id'].name).toBe('Updated');
    expect(loaded.components['test-id'].purpose).toBe('Updated purpose');
    expect(loaded.components['test-id'].hash).toBe('hash1');
  });

  it('applies component removal delta', async () => {
    const tx = new Transaction();

    await manager.applyDelta({
      components: {
        add: [{
          id: 'test-id',
          name: 'Test',
          type: 'script',
          file: 'scripts/test.gd',
          hash: '',
          purpose: 'Testing',
          dependencies: [],
          api: [],
          created: new Date().toISOString(),
          lastModified: new Date().toISOString(),
          lastScanned: new Date().toISOString(),
        }],
      },
    }, tx);
    await tx.commit();

    const tx2 = new Transaction();

    await manager.applyDelta({
      components: {
        remove: ['test-id'],
      },
    }, tx2);
    await tx2.commit();

    const loaded = await manager.load();
    expect(loaded.components['test-id']).toBeUndefined();
  });

  it('generates unique component IDs', async () => {
    const tx = new Transaction();

    await manager.applyDelta({
      components: {
        add: [{
          id: '',
          name: 'Player',
          type: 'script',
          file: 'scripts/player.gd',
          hash: '',
          purpose: 'Player character',
          dependencies: [],
          api: [],
          created: new Date().toISOString(),
          lastModified: new Date().toISOString(),
          lastScanned: new Date().toISOString(),
        }],
      },
    }, tx);
    await tx.commit();

    const loaded = await manager.load();
    const componentIds = Object.keys(loaded.components);

    expect(componentIds).toHaveLength(1);
    expect(componentIds[0]).toMatch(/^player-[a-f0-9]{8}$/);
  });

  it('updates component hashes after write', async () => {
    const tx = new Transaction();

    await manager.applyDelta({
      components: {
        add: [{
          id: 'player',
          name: 'Player',
          type: 'script',
          file: 'scripts/player.gd',
          hash: 'old-hash',
          purpose: 'Player',
          dependencies: [],
          api: [],
          created: new Date().toISOString(),
          lastModified: new Date().toISOString(),
          lastScanned: new Date().toISOString(),
        }],
      },
    }, tx);

    await fs.mkdir(path.join(tempDir, 'scripts'), { recursive: true });
    await fs.writeFile(
      path.join(tempDir, 'scripts/player.gd'),
      'extends CharacterBody2D',
    );

    await manager.updateHashes(['player'], tx);
    await tx.commit();

    const loaded = await manager.load();
    expect(loaded.components['player'].hash).not.toBe('old-hash');
    expect(loaded.components['player'].hash).toHaveLength(64);
  });

  it('provides query methods', async () => {
    const tx = new Transaction();

    await manager.applyDelta({
      components: {
        add: [
          {
            id: 'player',
            name: 'Player',
            type: 'script',
            file: 'scripts/player.gd',
            hash: '',
            purpose: 'Player',
            dependencies: [],
            api: [],
            created: new Date().toISOString(),
            lastModified: new Date().toISOString(),
            lastScanned: new Date().toISOString(),
          },
          {
            id: 'player-scene',
            name: 'Player Scene',
            type: 'scene',
            file: 'scenes/player.tscn',
            hash: '',
            purpose: 'Player scene',
            dependencies: [],
            api: [],
            created: new Date().toISOString(),
            lastModified: new Date().toISOString(),
            lastScanned: new Date().toISOString(),
          },
        ],
      },
    }, tx);
    await tx.commit();

    const player = await manager.getComponent('player');
    expect(player?.name).toBe('Player');

    const all = await manager.getAllComponents();
    expect(all).toHaveLength(2);

    const scripts = await manager.getComponentsByType('script');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].name).toBe('Player');
  });
});
