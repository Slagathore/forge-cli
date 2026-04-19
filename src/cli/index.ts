import { Command } from 'commander';
import chalk from 'chalk';
import path from 'path';
import dotenv from 'dotenv';
import { requireProjectRoot } from '../core/project-discovery.js';
import { loadConfig } from '../core/config.js';
import { initCommand } from './commands/init.js';
import { ManifestManager } from '../manifest/manager.js';
import { AIClient } from '../ai/client.js';
import { buildGeneratorSystemPrompt, buildUserPrompt } from '../ai/prompts/generator.js';
import { FileWriter } from '../godot/writer.js';
import { withTransaction } from '../core/transaction.js';
import { globalRequestQueue } from '../core/queue.js';
import { hashFile } from '../core/file-hash.js';
import type { GenerationResult } from '../core/types.js';
import { ProjectScanner } from '../godot/scanner.js';
import { buildManifestDelta } from '../godot/reconciler.js';
import { ProjectWatcher } from '../godot/watcher.js';

// Load .env
dotenv.config();

const program = new Command();

function normalizeProvider(value?: string): 'anthropic' | 'openai-compatible' {
  if (!value) return 'anthropic';
  const normalized = value.toLowerCase();
  if (normalized === 'anthropic') return 'anthropic';
  if ([
    'openai-compatible',
    'openai',
    'ollama',
    'ollama-cloud',
    'moonshot',
  ].includes(normalized)) {
    return 'openai-compatible';
  }

  throw new Error(`Unsupported provider: ${value}`);
}

async function syncProject(root: string, config: Awaited<ReturnType<typeof loadConfig>>): Promise<{
  added: number;
  updated: number;
  removed: number;
}> {
  const manifestManager = new ManifestManager(root);
  const scanner = new ProjectScanner(root, config);

  const scanned = await scanner.scan();
  const manifest = await manifestManager.load();
  const delta = buildManifestDelta(manifest, scanned);

  const added = delta.components?.add?.length ?? 0;
  const updated = delta.components?.update?.length ?? 0;
  const removed = delta.components?.remove?.length ?? 0;

  if (added === 0 && updated === 0 && removed === 0) {
    return { added, updated, removed };
  }

  await globalRequestQueue.add(async () => {
    const result = await withTransaction(async (tx) => {
      await manifestManager.applyDelta(delta, tx);
    });
    if (!result.success) {
      throw result.error ?? new Error('Sync transaction failed');
    }
  });

  return { added, updated, removed };
}

program
  .name('forge')
  .description('AI-powered Godot development assistant')
  .version('0.1.0');

program
  .command('init')
  .description('Initialize FORGE in a Godot project')
  .argument('[path]', 'Path to Godot project (default: current directory)', '.')
  .action(async (projectPath: string) => {
    try {
      const root = await requireProjectRoot(path.resolve(projectPath));
      await initCommand(root);
    } catch (error) {
      console.error(chalk.red('Initialization failed:'), (error as Error).message);
      process.exit(1);
    }
  });

program
  .command('info')
  .description('Show project info')
  .option('-p, --project <path>', 'Project path', '.')
  .action(async (options: { project: string }) => {
    try {
      const root = await requireProjectRoot(path.resolve(options.project));
      const config = await loadConfig(root);
      const manifest = await new ManifestManager(root).load();

      console.log(chalk.bold('FORGE Project Info'));
      console.log(chalk.gray('Project:'), manifest.projectName);
      console.log(chalk.gray('Path:'), manifest.projectPath);
      console.log(chalk.gray('Godot:'), config.godot.version);
      console.log(chalk.gray('Schema:'), manifest.schemaVersion);
    } catch (error) {
      console.error(chalk.red('Info failed:'), (error as Error).message);
      process.exit(1);
    }
  });

program
  .command('list')
  .description('List manifest components')
  .option('-p, --project <path>', 'Project path', '.')
  .action(async (options: { project: string }) => {
    try {
      const root = await requireProjectRoot(path.resolve(options.project));
      const manifest = await new ManifestManager(root).load();

      const components = Object.values(manifest.components);
      if (components.length === 0) {
        console.log(chalk.gray('No components in manifest yet.'));
        return;
      }

      for (const component of components) {
        console.log(`${component.id}  ${component.type}  ${component.file}`);
      }
    } catch (error) {
      console.error(chalk.red('List failed:'), (error as Error).message);
      process.exit(1);
    }
  });

program
  .command('scan')
  .description('Scan project and rebuild manifest (Phase 2, alias of sync)')
  .option('-p, --project <path>', 'Project path', '.')
  .action(async (options: { project: string }) => {
    try {
      const root = await requireProjectRoot(path.resolve(options.project));
      const config = await loadConfig(root);
      console.log(chalk.blue('Scanning project...'));
      const { added, updated, removed } = await syncProject(root, config);

      if (added === 0 && updated === 0 && removed === 0) {
        console.log(chalk.gray('No changes detected.'));
        return;
      }

      console.log(chalk.green('Scan complete.'));
      console.log(chalk.gray(`Added: ${added}, Updated: ${updated}, Removed: ${removed}`));
    } catch (error) {
      console.error(chalk.red('Scan failed:'), (error as Error).message);
      process.exit(1);
    }
  });

program
  .command('sync')
  .description('Sync manifest with filesystem (Phase 2)')
  .option('-p, --project <path>', 'Project path', '.')
  .action(async (options: { project: string }) => {
    try {
      const root = await requireProjectRoot(path.resolve(options.project));
      const config = await loadConfig(root);

      console.log(chalk.blue('Syncing project...'));
      const { added, updated, removed } = await syncProject(root, config);

      if (added === 0 && updated === 0 && removed === 0) {
        console.log(chalk.gray('No changes detected.'));
        return;
      }

      console.log(chalk.green('Sync complete.'));
      console.log(chalk.gray(`Added: ${added}, Updated: ${updated}, Removed: ${removed}`));
    } catch (error) {
      console.error(chalk.red('Sync failed:'), (error as Error).message);
      process.exit(1);
    }
  });

program
  .command('watch')
  .description('Watch for file changes and auto-sync manifest (Phase 2)')
  .option('-p, --project <path>', 'Project path', '.')
  .action(async (options: { project: string }) => {
    try {
      const root = await requireProjectRoot(path.resolve(options.project));
      const config = await loadConfig(root);

      console.log(chalk.blue('Running initial sync...'));
      await syncProject(root, config);
      console.log(chalk.green('Watching for changes...'));

      const watcher = new ProjectWatcher(root, config, async () => {
        const { added, updated, removed } = await syncProject(root, config);
        if (added === 0 && updated === 0 && removed === 0) {
          console.log(chalk.gray('No changes detected.'));
          return;
        }
        console.log(chalk.green('Sync complete.'));
        console.log(chalk.gray(`Added: ${added}, Updated: ${updated}, Removed: ${removed}`));
      });

      await watcher.start();

      process.on('SIGINT', async () => {
        console.log();
        console.log(chalk.yellow('Stopping watcher...'));
        await watcher.stop();
        process.exit(0);
      });
    } catch (error) {
      console.error(chalk.red('Watch failed:'), (error as Error).message);
      process.exit(1);
    }
  });

program
  .command('generate <description>')
  .description('Generate a new file from description (Phase 1)')
  .option('-p, --project <path>', 'Project path', '.')
  .action(async (description: string, options: { project: string }) => {
    try {
      const root = await requireProjectRoot(path.resolve(options.project));
      const config = await loadConfig(root);

      const provider = normalizeProvider(process.env.FORGE_PROVIDER || config.ai.provider || 'anthropic');
      const baseUrl = process.env.FORGE_BASE_URL || config.ai.baseUrl;
      const model = process.env.FORGE_MODEL || config.ai.model || 'claude-sonnet-4-20250514';
      const maxTokens = config.ai.maxTokens ?? 8192;
      const apiKey = provider === 'anthropic'
        ? process.env.ANTHROPIC_API_KEY
        : (process.env.FORGE_API_KEY
            || process.env.OPENAI_API_KEY
            || process.env.OLLAMA_API_KEY
            || process.env.MOONSHOT_API_KEY);

      if (provider === 'anthropic' && !apiKey) {
        console.error(chalk.red('ANTHROPIC_API_KEY not set'));
        process.exit(1);
      }

      const generation = await (async (): Promise<GenerationResult> => {
        if (process.env.FORGE_MOCK_AI === '1') {
          const now = new Date().toISOString();
          return {
            files: [
              {
                path: 'scripts/generated.gd',
                content: 'extends Node\\n\\nfunc _ready() -> void:\\n    pass\\n',
                type: 'script',
                isNew: true,
                description: `Mocked output for: ${description}`,
              },
            ],
            manifestDelta: {
              components: {
                add: [
                  {
                    id: 'generated-script',
                    name: 'Generated',
                    type: 'script',
                    file: 'scripts/generated.gd',
                    hash: '',
                    purpose: 'Mock generated script',
                    dependencies: [],
                    api: [],
                    created: now,
                    lastModified: now,
                    lastScanned: now,
                  },
                ],
              },
            },
            explanation: 'Mock generation used (FORGE_MOCK_AI=1).',
          };
        }

        const client = new AIClient({ apiKey, model, maxTokens, provider, baseUrl });
        const systemPrompt = buildGeneratorSystemPrompt(config.godot.version);
        const userPrompt = buildUserPrompt(description);

        console.log(chalk.blue('Generating code...'));
        return client.generate(userPrompt, systemPrompt);
      })();

      if (generation.files.length === 0) {
        console.error(chalk.red('No files returned from generation.'));
        process.exit(1);
      }

      const fileWriter = new FileWriter(root, config);
      const manifestManager = new ManifestManager(root);

      await globalRequestQueue.add(async () => {
        const result = await withTransaction(async (tx) => {
          await fileWriter.writeFiles(generation.files, tx);

          // Update hashes for newly written files (if manifest delta adds them)
          const addComponents = generation.manifestDelta?.components?.add;
          if (addComponents && addComponents.length > 0) {
            for (const component of addComponents) {
              const match = generation.files.find(f => f.path === component.file);
              if (match) {
                const resolvedPath = match.path.startsWith('res://')
                  ? path.join(root, match.path.slice('res://'.length))
                  : path.join(root, match.path);
                component.hash = await hashFile(resolvedPath);
                component.lastScanned = new Date().toISOString();
              }
            }
          }

          await manifestManager.applyDelta(generation.manifestDelta, tx);
        });

        if (!result.success) {
          throw result.error ?? new Error('Transaction failed');
        }
      });

      console.log(chalk.green('Generated files:'));
      for (const file of generation.files) {
        console.log(chalk.gray(`  - ${file.path}`));
      }
      console.log(chalk.gray(generation.explanation));
    } catch (error) {
      console.error(chalk.red('Generate failed:'), (error as Error).message);
      process.exit(1);
    }
  });

program.parse();
