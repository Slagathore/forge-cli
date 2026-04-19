import PQueue from 'p-queue';

export class RequestQueue {
  private queue: PQueue;
  private requestCount = 0;
  private paused = false;

  constructor(options?: { concurrency?: number; timeout?: number }) {
    this.queue = new PQueue({
      concurrency: options?.concurrency ?? 1,
      timeout: options?.timeout,
      autoStart: false,
    });
  }

  async add<T>(
    fn: () => Promise<T>,
    options?: { priority?: number },
  ): Promise<T> {
    this.requestCount += 1;
    const requestId = this.requestCount;
    const basePriority = options?.priority ?? 0;
    const orderBias = 1e-6 * (1_000_000 - requestId);
    const effectivePriority = basePriority + orderBias;

    const promise = this.queue.add<T>(async () => {
      const start = Date.now();
      try {
        const result = await fn();
        const duration = Date.now() - start;
        console.log(`[Queue] Request ${requestId} completed in ${duration}ms`);
        return result;
      } catch (error) {
        const duration = Date.now() - start;
        console.error(`[Queue] Request ${requestId} failed after ${duration}ms:`, error);
        throw error;
      }
    }, { priority: effectivePriority });
    this.maybeStart();
    const result = await promise;
    return result as T;
  }

  getStats(): { size: number; pending: number; isPaused: boolean } {
    return {
      size: this.queue.size,
      pending: this.queue.pending,
      isPaused: this.queue.isPaused,
    };
  }

  async onIdle(): Promise<void> {
    await this.queue.onIdle();
  }

  clear(): void {
    this.queue.clear();
  }

  pause(): void {
    this.paused = true;
    this.queue.pause();
  }

  start(): void {
    this.paused = false;
    this.queue.start();
  }

  private maybeStart(): void {
    if (this.paused) return;
    queueMicrotask(() => {
      if (!this.paused) {
        this.queue.start();
      }
    });
  }
}

export const globalRequestQueue = new RequestQueue();
