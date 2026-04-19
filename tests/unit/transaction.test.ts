import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Transaction, withTransaction } from '../../src/core/transaction.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

describe('Transaction', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-tx-test-'));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('commits successfully when no errors occur', async () => {
    const tx = new Transaction();
    const filePath = path.join(tempDir, 'test.txt');

    await tx.execute(
      async () => fs.writeFile(filePath, 'hello'),
      async () => fs.unlink(filePath),
      'Write test file',
    );

    await tx.commit();

    const exists = await fs.access(filePath)
      .then(() => true)
      .catch(() => false);

    expect(exists).toBe(true);
    expect(tx.getState().success).toBe(true);
    expect(tx.getState().actionsExecuted).toBe(1);
  });

  it('rolls back automatically on error', async () => {
    const tx = new Transaction();
    const filePath = path.join(tempDir, 'test.txt');

    try {
      await tx.execute(
        async () => fs.writeFile(filePath, 'hello'),
        async () => fs.unlink(filePath),
        'Write test file',
      );

      await tx.execute(
        async () => { throw new Error('Simulated failure'); },
        async () => {},
        'Failing action',
      );

      expect.fail('Should have thrown');
    } catch {
      // expected
    }

    const exists = await fs.access(filePath)
      .then(() => true)
      .catch(() => false);

    expect(exists).toBe(false);
    expect(tx.getState().success).toBe(false);
  });

  it('rolls back multiple actions in reverse order', async () => {
    const tx = new Transaction();
    const executionOrder: string[] = [];

    await tx.execute(
      async () => { executionOrder.push('exec1'); },
      async () => { executionOrder.push('rollback1'); },
      'Action 1',
    );

    await tx.execute(
      async () => { executionOrder.push('exec2'); },
      async () => { executionOrder.push('rollback2'); },
      'Action 2',
    );

    await tx.execute(
      async () => { executionOrder.push('exec3'); },
      async () => { executionOrder.push('rollback3'); },
      'Action 3',
    );

    await tx.rollback();

    expect(executionOrder).toEqual([
      'exec1',
      'exec2',
      'exec3',
      'rollback3',
      'rollback2',
      'rollback1',
    ]);
  });

  it('withTransaction helper commits on success', async () => {
    const filePath = path.join(tempDir, 'test.txt');

    const result = await withTransaction(async (tx) => {
      await tx.execute(
        async () => fs.writeFile(filePath, 'hello world'),
        async () => fs.unlink(filePath),
        'Write file',
      );
      return 'success_value';
    });

    expect(result.success).toBe(true);
    expect(result.data).toBe('success_value');

    const content = await fs.readFile(filePath, 'utf-8');
    expect(content).toBe('hello world');
  });

  it('withTransaction helper rolls back on error', async () => {
    const filePath = path.join(tempDir, 'test.txt');

    const result = await withTransaction(async (tx) => {
      await tx.execute(
        async () => fs.writeFile(filePath, 'hello'),
        async () => fs.unlink(filePath),
        'Write file',
      );

      throw new Error('Test error');
    });

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
    expect(result.error?.message).toBe('Test error');

    const exists = await fs.access(filePath)
      .then(() => true)
      .catch(() => false);

    expect(exists).toBe(false);
  });

  it('prevents execution after commit', async () => {
    const tx = new Transaction();

    await tx.execute(
      async () => {},
      async () => {},
      'Action 1',
    );

    await tx.commit();

    await expect(
      tx.execute(
        async () => {},
        async () => {},
        'Action 2',
      ),
    ).rejects.toThrow('committed transaction');
  });

  it('prevents execution after rollback', async () => {
    const tx = new Transaction();

    await tx.execute(
      async () => {},
      async () => {},
      'Action 1',
    );

    await tx.rollback();

    await expect(
      tx.execute(
        async () => {},
        async () => {},
        'Action 2',
      ),
    ).rejects.toThrow('rolled back transaction');
  });

  it('rollback is idempotent', async () => {
    const tx = new Transaction();
    let rollbackCount = 0;

    await tx.execute(
      async () => {},
      async () => { rollbackCount += 1; },
      'Action 1',
    );

    await tx.rollback();
    await tx.rollback();
    await tx.rollback();

    expect(rollbackCount).toBe(1);
  });

  it('continues rollback even if individual rollbacks fail', async () => {
    const tx = new Transaction();
    const rollbackOrder: number[] = [];

    await tx.execute(
      async () => {},
      async () => { rollbackOrder.push(1); },
      'Action 1',
    );

    await tx.execute(
      async () => {},
      async () => {
        rollbackOrder.push(2);
        throw new Error('Rollback 2 failed');
      },
      'Action 2',
    );

    await tx.execute(
      async () => {},
      async () => { rollbackOrder.push(3); },
      'Action 3',
    );

    await expect(tx.rollback()).rejects.toThrow('Rollback failed');
    expect(rollbackOrder).toEqual([3, 2, 1]);
  });
});
