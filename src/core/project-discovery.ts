import { access } from 'fs/promises';
import { join, dirname } from 'path';

export async function findProjectRoot(startDir: string): Promise<string | null> {
  let current = startDir;

  while (true) {
    const candidatePath = join(current, 'project.godot');

    try {
      await access(candidatePath);
      return current;
    } catch {
      const parent = dirname(current);
      if (parent === current) return null;
      current = parent;
    }
  }
}

export async function requireProjectRoot(startDir: string): Promise<string> {
  const root = await findProjectRoot(startDir);
  if (!root) {
    throw new Error(
      'Not inside a Godot project. Run this command from a directory ' +
        'containing project.godot, or initialize a new project in Godot first.',
    );
  }
  return root;
}
