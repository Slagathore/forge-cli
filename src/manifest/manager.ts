import fs from 'fs/promises';
import path from 'path';
import { v4 as uuid } from 'uuid';
import type { Manifest, ManifestDelta, Component } from '../core/types.js';
import { ManifestSchema } from '../core/types.js';
import { Transaction } from '../core/transaction.js';
import { FileSystemError, ValidationError } from '../core/errors.js';
import { hashFile } from '../core/file-hash.js';
import { atomicWriteFile } from '../core/atomic-fs.js';
import { migrateManifest } from './migrations.js';

export class ManifestManager {
  private manifestPath: string;
  private cache: Manifest | null = null;

  constructor(private projectPath: string) {
    this.manifestPath = path.join(projectPath, 'forge', 'manifest.json');
  }

  async load(): Promise<Manifest> {
    if (this.cache) return this.cache;

    try {
      const content = await fs.readFile(this.manifestPath, 'utf-8');
      const parsed = JSON.parse(content);
      const migrated = await migrateManifest(parsed);
      this.cache = ManifestSchema.parse(migrated);
      return this.cache;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        const empty = this.createEmptyManifest();
        this.cache = empty;
        return empty;
      }

      throw new FileSystemError('Failed to load manifest', {
        manifestPath: this.manifestPath,
        error,
      });
    }
  }

  async save(manifest: Manifest, tx: Transaction): Promise<void> {
    manifest.lastModified = new Date().toISOString();

    const forgeDir = path.dirname(this.manifestPath);
    await tx.execute(
      async () => fs.mkdir(forgeDir, { recursive: true }),
      async () => {},
      'Create forge directory',
    );

    await tx.execute(
      async () => {
        const content = JSON.stringify(manifest, null, 2);
        await atomicWriteFile(this.manifestPath, content, 'utf8');
      },
      async () => {
        if (this.cache) {
          await atomicWriteFile(
            this.manifestPath,
            JSON.stringify(this.cache, null, 2),
            'utf8',
          );
        }
      },
      'Save manifest',
    );

    this.cache = manifest;
  }

  async applyDelta(delta: ManifestDelta, tx: Transaction): Promise<Manifest> {
    const manifest = await this.load();

    if (delta.components?.add) {
      for (const component of delta.components.add) {
        if (!component.id) {
          component.id = this.generateComponentId(component.name);
        }

        if (manifest.components[component.id]) {
          throw new ValidationError(`Component with ID ${component.id} already exists`, {
            componentId: component.id,
            component,
          });
        }

        manifest.components[component.id] = component;
      }
    }

    if (delta.components?.update) {
      for (const update of delta.components.update) {
        if (!manifest.components[update.id]) {
          throw new ValidationError(`Cannot update non-existent component ${update.id}`, {
            componentId: update.id,
          });
        }

        manifest.components[update.id] = {
          ...manifest.components[update.id],
          ...update.changes,
          lastModified: new Date().toISOString(),
        };
      }
    }

    if (delta.components?.remove) {
      for (const id of delta.components.remove) {
        delete manifest.components[id];
      }
    }

    await this.save(manifest, tx);
    return manifest;
  }

  async getComponent(id: string): Promise<Component | null> {
    const manifest = await this.load();
    return manifest.components[id] || null;
  }

  async getAllComponents(): Promise<Component[]> {
    const manifest = await this.load();
    return Object.values(manifest.components);
  }

  async getComponentsByType(type: string): Promise<Component[]> {
    const manifest = await this.load();
    return Object.values(manifest.components).filter(c => c.type === type);
  }

  async updateComponentHash(id: string, filePath: string, tx: Transaction): Promise<void> {
    const manifest = await this.load();
    const component = manifest.components[id];
    if (!component) {
      throw new ValidationError(`Component ${id} not found`, { id });
    }

    component.hash = await hashFile(path.join(this.projectPath, filePath));
    component.lastScanned = new Date().toISOString();
    await this.save(manifest, tx);
  }

  async updateHashes(ids: string[], tx: Transaction): Promise<void> {
    const manifest = await this.load();

    for (const id of ids) {
      const component = manifest.components[id];
      if (!component) {
        throw new ValidationError(`Component ${id} not found`, { id });
      }

      const resolvedPath = component.file.startsWith('res://')
        ? path.join(this.projectPath, component.file.slice('res://'.length))
        : path.join(this.projectPath, component.file);

      component.hash = await hashFile(resolvedPath);
      component.lastScanned = new Date().toISOString();
    }

    await this.save(manifest, tx);
  }

  private createEmptyManifest(): Manifest {
    const projectName = path.basename(this.projectPath);

    return {
      schemaVersion: 1,
      version: '0.1.0',
      projectName,
      projectPath: this.projectPath,
      created: new Date().toISOString(),
      lastModified: new Date().toISOString(),
      components: {},
    };
  }

  private generateComponentId(name: string): string {
    const kebab = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const shortId = uuid().split('-')[0];
    return `${kebab}-${shortId}`;
  }

  clearCache(): void {
    this.cache = null;
  }
}
