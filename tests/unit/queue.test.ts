import { describe, it, expect, beforeEach } from 'vitest';
import { RequestQueue } from '../../src/core/queue.js';

describe('RequestQueue', () => {
  let queue: RequestQueue;

  beforeEach(() => {
    queue = new RequestQueue();
  });

  it('executes requests in order with concurrency=1', async () => {
    const executionOrder: number[] = [];

    const promises = [
      queue.add(async () => {
        await new Promise(r => setTimeout(r, 50));
        executionOrder.push(1);
      }),
      queue.add(async () => {
        await new Promise(r => setTimeout(r, 10));
        executionOrder.push(2);
      }),
      queue.add(async () => {
        executionOrder.push(3);
      }),
    ];

    await Promise.all(promises);
    expect(executionOrder).toEqual([1, 2, 3]);
  });

  it('prevents concurrent execution', async () => {
    let concurrent = 0;
    let maxConcurrent = 0;

    const task = async () => {
      concurrent += 1;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      await new Promise(r => setTimeout(r, 10));
      concurrent -= 1;
    };

    await Promise.all([
      queue.add(task),
      queue.add(task),
      queue.add(task),
      queue.add(task),
    ]);

    expect(maxConcurrent).toBe(1);
  });

  it('respects priority ordering', async () => {
    const executionOrder: number[] = [];

    const p1 = queue.add(async () => {
      await new Promise(r => setTimeout(r, 10));
      executionOrder.push(1);
    }, { priority: 1 });

    const p2 = queue.add(async () => {
      await new Promise(r => setTimeout(r, 10));
      executionOrder.push(2);
    }, { priority: 1 });

    const p3 = queue.add(async () => {
      await new Promise(r => setTimeout(r, 10));
      executionOrder.push(3);
    }, { priority: 10 });

    await Promise.all([p1, p2, p3]);

    // High priority may run first if the queue hasn't started yet.
    expect(executionOrder[0]).toBe(3);
    expect(executionOrder[1]).toBe(1);
    expect(executionOrder[2]).toBe(2);
  });

  it('provides accurate stats', async () => {
    const p1 = queue.add(async () => {
      await new Promise(r => setTimeout(r, 50));
    });

    const p2 = queue.add(async () => {
      await new Promise(r => setTimeout(r, 50));
    });

    await new Promise(r => setTimeout(r, 10));
    const stats = queue.getStats();

    expect(stats.pending).toBe(1);
    expect(stats.size).toBe(1);

    await Promise.all([p1, p2]);

    const finalStats = queue.getStats();
    expect(finalStats.pending).toBe(0);
    expect(finalStats.size).toBe(0);
  });

  it('can be paused and resumed', async () => {
    const results: number[] = [];

    queue.add(async () => results.push(1));
    queue.add(async () => results.push(2));

    queue.pause();
    queue.add(async () => results.push(3));

    await new Promise(r => setTimeout(r, 50));
    expect(results).toEqual([]);

    queue.start();
    await queue.onIdle();

    expect(results).toEqual([1, 2, 3]);
  });
});
