import { describe, it, expect, vi } from 'vitest';
import { AIClient } from '../../src/ai/client.js';
import { AIError } from '../../src/core/errors.js';

describe('AIClient', () => {
  it('throws error if no API key provided', () => {
    expect(() => new AIClient({ apiKey: '' })).toThrow(AIError);
  });

  it('parses pure JSON response', async () => {
    const mockClient = {
      messages: {
        create: vi.fn().mockResolvedValue({
          content: [{
            type: 'text',
            text: JSON.stringify({
              files: [{
                path: 'test.gd',
                content: 'extends Node',
                type: 'script',
                isNew: true,
                description: 'Test',
              }],
              manifestDelta: { components: {} },
              explanation: 'Test file',
            }),
          }],
        }),
      },
    };

    const client = new AIClient({ apiKey: 'test-key' });
    (client as any).client = mockClient;

    const result = await client.generate('test', 'system prompt');

    expect(result.files).toHaveLength(1);
    expect(result.files[0].path).toBe('test.gd');
  });

  it('parses JSON from markdown code block', async () => {
    const mockClient = {
      messages: {
        create: vi.fn().mockResolvedValue({
          content: [{
            type: 'text',
            text: `\`\`\`json\n${JSON.stringify({
              files: [],
              manifestDelta: {},
              explanation: 'Test',
            })}\n\`\`\``,
          }],
        }),
      },
    };

    const client = new AIClient({ apiKey: 'test-key' });
    (client as any).client = mockClient;

    const result = await client.generate('test', 'system');
    expect(result.explanation).toBe('Test');
  });

  it('throws AIError on invalid JSON', async () => {
    const mockClient = {
      messages: {
        create: vi.fn().mockResolvedValue({
          content: [{
            type: 'text',
            text: 'This is not JSON',
          }],
        }),
      },
    };

    const client = new AIClient({ apiKey: 'test-key' });
    (client as any).client = mockClient;

    await expect(
      client.generate('test', 'system'),
    ).rejects.toThrow('Could not find valid JSON');
  });

  it('throws AIError if response fails schema validation', async () => {
    const mockClient = {
      messages: {
        create: vi.fn().mockResolvedValue({
          content: [{
            type: 'text',
            text: JSON.stringify({
              files: 'not an array',
            }),
          }],
        }),
      },
    };

    const client = new AIClient({ apiKey: 'test-key' });
    (client as any).client = mockClient;

    await expect(
      client.generate('test', 'system'),
    ).rejects.toThrow('schema validation');
  });

  it('supports openai-compatible provider', async () => {
    const originalFetch = global.fetch;
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              files: [],
              manifestDelta: {},
              explanation: 'ok',
            }),
          },
        }],
      }),
    });
    (global as any).fetch = mockFetch;

    const client = new AIClient({
      provider: 'openai-compatible',
      baseUrl: 'http://localhost:11434/v1',
      model: 'test-model',
      apiKey: 'test-key',
    });

    const result = await client.generate('test', 'system');
    expect(result.explanation).toBe('ok');

    (global as any).fetch = originalFetch;
  });
});
