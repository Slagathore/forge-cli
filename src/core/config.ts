import { z } from 'zod';
import { readFile } from 'fs/promises';
import { join } from 'path';

export const ForgeConfigSchema = z.object({
  version: z.literal('1.0'),

  godot: z.object({
    version: z.string(),
    projectPath: z.string().default('.'),
  }),

  writePermissions: z.object({
    allowedDirs: z.array(z.string()).default([
      'scripts',
      'scenes',
      'resources',
      'addons',
      'ui',
      'levels',
      'assets',
      'audio',
      'shaders',
      'autoload',
      'fonts',
    ]),
    allowedFiles: z.array(z.string()).default([
      'project.godot',
      'export_presets.cfg',
      'icon.png',
      'default_env.tres',
    ]),
    deniedDirs: z.array(z.string()).default([
      '.git',
      '.godot',
      'node_modules',
      '.import',
    ]),
    deniedFiles: z.array(z.string()).default([]),
  }),

  ai: z.object({
    provider: z.enum(['anthropic', 'openai-compatible', 'ollama', 'moonshot']).default('anthropic'),
    baseUrl: z.string().optional(),
    model: z.string().default('claude-sonnet-4-20250514'),
    maxTokens: z.number().default(8000),
  }),
});

export type ForgeConfig = z.infer<typeof ForgeConfigSchema>;

export async function loadConfig(projectRoot: string): Promise<ForgeConfig> {
  const configPath = join(projectRoot, 'forge.config.json');

  try {
    const raw = await readFile(configPath, 'utf8');
    return ForgeConfigSchema.parse(JSON.parse(raw));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return ForgeConfigSchema.parse({
        version: '1.0',
        godot: { version: '4.2', projectPath: '.' },
        writePermissions: {},
        ai: {},
      });
    }
    throw err;
  }
}

export function getDefaultConfig(): ForgeConfig {
  return ForgeConfigSchema.parse({
    version: '1.0',
    godot: { version: '4.2', projectPath: '.' },
    writePermissions: {},
    ai: {},
  });
}
