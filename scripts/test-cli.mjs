import { execFileSync } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

async function main() {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-cli-'));
  const projectPath = tempDir;
  const cliPath = path.join(process.cwd(), 'bin', 'forge.js');

  await fs.writeFile(
    path.join(projectPath, 'project.godot'),
    '[application]\nconfig/name="CLI Test Project"\n',
    'utf8',
  );

  execFileSync('node', [cliPath, 'init', projectPath], { stdio: 'inherit' });
  execFileSync('node', [cliPath, 'info', '-p', projectPath], { stdio: 'inherit' });
  execFileSync('node', [cliPath, 'list', '-p', projectPath], { stdio: 'inherit' });

  execFileSync('node', [cliPath, 'generate', 'create a simple node script', '-p', projectPath], {
    stdio: 'inherit',
    env: {
      ...process.env,
      FORGE_MOCK_AI: '1',
    },
  });

  console.log('CLI smoke test complete:', projectPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
