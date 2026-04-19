import { TransactionError } from './errors.js';
import type { AtomicAction, TransactionResult } from './types.js';

export class Transaction {
  private actions: AtomicAction[] = [];
  private committed = false;
  private rolledBack = false;
  private startTime: Date;
  constructor() {
    this.startTime = new Date();
  }

  async execute<T>(
    action: () => Promise<T>,
    rollback: () => Promise<void>,
    description: string,
  ): Promise<T> {
    if (this.committed) {
      throw new TransactionError('Cannot execute action on committed transaction', {
        description,
        actionsExecuted: this.actions.length,
      });
    }

    if (this.rolledBack) {
      throw new TransactionError('Cannot execute action on rolled back transaction', {
        description,
        actionsExecuted: this.actions.length,
      });
    }

    try {
      const result = await action();
      this.actions.push({ execute: action as () => Promise<void>, rollback, description });
      return result;
    } catch (error) {
      await this.rollback();
      throw error;
    }
  }

  async commit(): Promise<void> {
    if (this.rolledBack) {
      throw new TransactionError('Cannot commit rolled back transaction', {
        actionsExecuted: this.actions.length,
      });
    }
    this.committed = true;
  }

  async rollback(): Promise<void> {
    if (this.rolledBack) return;
    this.rolledBack = true;

    const errors: Error[] = [];

    for (let i = this.actions.length - 1; i >= 0; i -= 1) {
      const action = this.actions[i];
      try {
        await action.rollback();
      } catch (err) {
        errors.push(err as Error);
      }
    }

    if (errors.length > 0) {
      throw new TransactionError('Rollback failed', {
        errors: errors.map(e => e.message),
      });
    }
  }

  getState(): TransactionResult {
    return {
      success: this.committed && !this.rolledBack,
      actionsExecuted: this.actions.length,
      actionsRolledBack: this.rolledBack ? this.actions.length : 0,
    };
  }

  getElapsedMs(): number {
    return Date.now() - this.startTime.getTime();
  }
}

export async function withTransaction<T>(
  fn: (tx: Transaction) => Promise<T>,
): Promise<TransactionResult<T>> {
  const tx = new Transaction();

  try {
    const data = await fn(tx);
    await tx.commit();
    return {
      success: true,
      data,
      actionsExecuted: tx.getState().actionsExecuted,
    };
  } catch (error) {
    await tx.rollback();
    return {
      success: false,
      error: error as Error,
      actionsExecuted: tx.getState().actionsExecuted,
      actionsRolledBack: tx.getState().actionsRolledBack,
    };
  }
}
