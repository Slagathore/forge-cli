import chokidar from 'chokidar';
import path from 'path';
import type { ForgeConfig } from '../core/config.js';

export class ProjectWatcher {
  private watcher: chokidar.FSWatcher | null = null;
  private debounceTimer: NodeJS.Timeout | null = null;
  private running = false;
  private pending = false;

  constructor(
    private projectPath: string,
    private config: ForgeConfig,
    private onSync: () => Promise<void>,
    private debounceMs: number = 300,
  ) {}

  async start(): Promise<void> {
    const watchPaths = this.buildWatchPaths();
    const ignored = this.buildIgnored();

    this.watcher = chokidar.watch(watchPaths, {
      cwd: this.projectPath,
      ignoreInitial: true,
      ignored,
    });

    const trigger = () => this.scheduleSync();

    this.watcher.on('add', trigger);
    this.watcher.on('change', trigger);
    this.watcher.on('unlink', trigger);
  }

  async stop(): Promise<void> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
  }

  private scheduleSync(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      this.runSync().catch((error) => {
        console.error('Watch sync failed:', error);
      });
    }, this.debounceMs);
  }

  private async runSync(): Promise<void> {
    if (this.running) {
      this.pending = true;
      return;
    }

    this.running = true;
    try {
      await this.onSync();
    } finally {
      this.running = false;
      if (this.pending) {
        this.pending = false;
        await this.runSync();
      }
    }
  }

  private buildWatchPaths(): string[] {
    const paths: string[] = [];

    for (const dir of this.config.writePermissions.allowedDirs) {
      paths.push(path.join(this.projectPath, dir));
    }

    for (const file of this.config.writePermissions.allowedFiles) {
      paths.push(path.join(this.projectPath, file));
    }

    return paths;
  }

  private buildIgnored(): string[] {
    return this.config.writePermissions.deniedDirs.map((dir) =>
      path.join(this.projectPath, dir, '**'),
    );
  }
}
