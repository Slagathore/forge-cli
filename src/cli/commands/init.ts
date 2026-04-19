import { writeFile, access } from 'fs/promises';
import { join } from 'path';
import chalk from 'chalk';
import { getDefaultConfig } from '../../core/config.js';

export async function initCommand(projectRoot: string): Promise<void> {
  const configPath = join(projectRoot, 'forge.config.json');

  try {
    await access(configPath);
    console.log(chalk.yellow('forge.config.json already exists'));
    console.log(chalk.gray(`Location: ${configPath}`));
    return;
  } catch {
    // Config doesn't exist, continue
  }

  const config = getDefaultConfig();
  await writeFile(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');

  console.log(chalk.green('Created forge.config.json'));
  console.log(chalk.gray(`Location: ${configPath}`));
  console.log();
  console.log(chalk.bold('Next steps:'));
  console.log(chalk.gray('  1. Edit forge.config.json to match your project structure'));
  console.log(chalk.gray('  2. Run `forge scan` to build initial manifest'));
  console.log(chalk.gray('  3. Start generating code with `forge generate`'));
}
