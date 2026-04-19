import type { Manifest, ManifestDelta, Component, GDScriptInfo } from '../core/types.js';
import type { ScannedFile } from './scanner.js';
import path from 'path';

export function buildManifestDelta(
  manifest: Manifest,
  scanned: ScannedFile[],
): ManifestDelta {
  const now = new Date().toISOString();
  const byFile = new Map<string, Component>();

  for (const component of Object.values(manifest.components)) {
    byFile.set(component.file, component);
  }

  const add: Component[] = [];
  const update: Array<{ id: string; changes: Partial<Component> }> = [];
  const remove: string[] = [];

  const scannedPaths = new Set(scanned.map((f) => f.path));

  for (const file of scanned) {
    const existing = byFile.get(file.path);
    if (!existing) {
      const name = deriveName(file);
      const dependencies = extractDependencies(file);
      const api = buildApi(file.scriptInfo);
      add.push({
        id: '',
        name,
        type: file.type,
        file: file.path,
        hash: file.hash,
        purpose: 'Auto-scanned file',
        dependencies,
        api,
        created: now,
        lastModified: file.lastModified,
        lastScanned: now,
      });
      continue;
    }

    if (existing.hash !== file.hash || existing.type !== file.type) {
      const name = deriveName(file);
      const dependencies = extractDependencies(file);
      const api = buildApi(file.scriptInfo);
      update.push({
        id: existing.id,
        changes: {
          hash: file.hash,
          type: file.type,
          name,
          dependencies,
          api,
          lastModified: file.lastModified,
          lastScanned: now,
        },
      });
    } else {
      update.push({
        id: existing.id,
        changes: {
          lastScanned: now,
        },
      });
    }
  }

  for (const component of Object.values(manifest.components)) {
    if (!scannedPaths.has(component.file)) {
      remove.push(component.id);
    }
  }

  const delta: ManifestDelta = {};
  if (add.length > 0 || update.length > 0 || remove.length > 0) {
    delta.components = {};
  }

  if (add.length > 0) delta.components!.add = add;
  if (update.length > 0) delta.components!.update = update;
  if (remove.length > 0) delta.components!.remove = remove;

  return delta;
}

function deriveName(file: ScannedFile): string {
  if (file.type === 'script' && file.scriptInfo?.className) {
    return file.scriptInfo.className;
  }

  if (file.type === 'scene' && file.sceneInfo?.rootNode?.name) {
    return file.sceneInfo.rootNode.name;
  }

  return path.basename(file.path, path.extname(file.path));
}

function extractDependencies(file: ScannedFile): string[] {
  const deps = new Set<string>();

  if (file.scriptInfo) {
    for (const dep of file.scriptInfo.dependencies) {
      deps.add(normalizeResourcePath(dep.path));
    }
  }

  if (file.sceneInfo) {
    for (const res of file.sceneInfo.externalResources) {
      deps.add(normalizeResourcePath(res.path));
    }
  }

  return Array.from(deps).filter(Boolean);
}

function normalizeResourcePath(resourcePath: string): string {
  if (resourcePath.startsWith('res://')) {
    return resourcePath.slice('res://'.length);
  }

  return resourcePath;
}

function buildApi(info?: GDScriptInfo): Component['api'] {
  if (!info) return [];

  const api: Component['api'] = [];

  for (const func of info.functions) {
    if (!func.isPublic) continue;
    const signature = `(${func.parameters.join(', ')})${func.returnType ? ` -> ${func.returnType}` : ''}`;
    api.push({ name: func.name, type: 'function', signature });
  }

  for (const signal of info.signals) {
    const signature = signal.parameters.length > 0 ? `(${signal.parameters.join(', ')})` : undefined;
    api.push({ name: signal.name, type: 'signal', signature });
  }

  for (const exportedVar of info.exportedVars) {
    const signature = exportedVar.type ? `: ${exportedVar.type}` : undefined;
    api.push({ name: exportedVar.name, type: 'property', signature });
  }

  for (const constant of info.constants) {
    const signature = constant.value ? `= ${constant.value}` : undefined;
    api.push({ name: constant.name, type: 'constant', signature });
  }

  return api;
}
