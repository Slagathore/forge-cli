import { describe, it, expect } from 'vitest';
import { buildManifestDelta } from '../../src/godot/reconciler.js';
import type { Manifest } from '../../src/core/types.js';
import type { ScannedFile } from '../../src/godot/scanner.js';

function baseManifest(): Manifest {
  return {
    schemaVersion: 1,
    version: '0.1.0',
    projectName: 'Test',
    projectPath: '/tmp',
    created: new Date().toISOString(),
    lastModified: new Date().toISOString(),
    components: {
      'player-id': {
        id: 'player-id',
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
      },
    },
  };
}

describe('buildManifestDelta', () => {
  it('adds, updates, and removes based on scan', () => {
    const manifest = baseManifest();

    const scanned: ScannedFile[] = [
      {
        path: 'scripts/player.gd',
        type: 'script',
        hash: 'new-hash',
        lastModified: new Date().toISOString(),
        size: 10,
      },
      {
        path: 'scenes/world.tscn',
        type: 'scene',
        hash: 'scene-hash',
        lastModified: new Date().toISOString(),
        size: 20,
      },
    ];

    const delta = buildManifestDelta(manifest, scanned);

    expect(delta.components?.update?.length ?? 0).toBe(1);
    expect(delta.components?.add?.length ?? 0).toBe(1);
    expect(delta.components?.remove?.length ?? 0).toBe(0);
  });

  it('updates api and dependencies when script info is available', () => {
    const manifest = baseManifest();

    const scanned: ScannedFile[] = [
      {
        path: 'scripts/player.gd',
        type: 'script',
        hash: 'new-hash',
        lastModified: new Date().toISOString(),
        size: 10,
        scriptInfo: {
          filePath: 'scripts/player.gd',
          className: 'Player',
          signals: [{ name: 'died', parameters: [] }],
          functions: [
            { name: 'move', parameters: ['dir'], returnType: 'void', isPublic: true },
          ],
          exportedVars: [],
          dependencies: [{ path: 'res://scripts/input.gd', type: 'preload' }],
          constants: [],
        },
      },
    ];

    const delta = buildManifestDelta(manifest, scanned);
    const update = delta.components?.update?.[0];

    expect(update?.changes.api?.length ?? 0).toBeGreaterThan(0);
    expect(update?.changes.dependencies).toContain('scripts/input.gd');
    expect(update?.changes.name).toBe('Player');
  });

  it('removes missing files', () => {
    const manifest = baseManifest();

    const scanned: ScannedFile[] = [];
    const delta = buildManifestDelta(manifest, scanned);

    expect(delta.components?.remove).toEqual(['player-id']);
  });
});
