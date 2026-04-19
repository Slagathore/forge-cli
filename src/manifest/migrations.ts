import type { Manifest } from '../core/types.js';

const CURRENT_SCHEMA_VERSION = 1;

type ManifestV0 = Omit<Manifest, 'schemaVersion'> & {
  schemaVersion?: undefined;
};

type ManifestV1 = Manifest;

export async function migrateManifest(raw: unknown): Promise<Manifest> {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Invalid manifest: not an object');
  }

  const obj = raw as ManifestV0 | ManifestV1;
  const schemaVersion = (obj as Manifest).schemaVersion ?? 0;

  if (schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Manifest schema ${schemaVersion} is newer than supported ` +
        `${CURRENT_SCHEMA_VERSION}. Please upgrade FORGE.`,
    );
  }

  let current: Manifest | ManifestV0 = obj as ManifestV0;

  if (schemaVersion < 1) {
    current = migrateV0toV1(current as ManifestV0);
  }

  return current as Manifest;
}

function migrateV0toV1(v0: ManifestV0): ManifestV1 {
  return {
    ...v0,
    schemaVersion: 1,
  };
}

export function needsMigration(raw: unknown): boolean {
  if (typeof raw !== 'object' || raw === null) return false;
  const schemaVersion = (raw as Manifest).schemaVersion ?? 0;
  return schemaVersion < CURRENT_SCHEMA_VERSION;
}
