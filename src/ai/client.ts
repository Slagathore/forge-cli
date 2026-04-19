import Anthropic from '@anthropic-ai/sdk';
import { AIError } from '../core/errors.js';
import type { GenerationResult } from '../core/types.js';
import { parseGenerationResult } from './response-parser.js';

export interface AIClientConfig {
  apiKey?: string;
  provider?: 'anthropic' | 'openai-compatible';
  baseUrl?: string;
  model?: string;
  maxTokens?: number;
}

export class AIClient {
  private client: Anthropic | null = null;
  private provider: 'anthropic' | 'openai-compatible';
  private model: string;
  private maxTokens: number;
  private apiKey?: string;
  private baseUrl?: string;

  constructor(config: AIClientConfig) {
    this.provider = config.provider ?? 'anthropic';
    this.model = config.model ?? 'claude-sonnet-4-20250514';
    this.maxTokens = config.maxTokens ?? 8192;
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl;

    if (this.provider === 'anthropic') {
      if (!this.apiKey) {
        throw new AIError('API key is required', { config });
      }
      this.client = new Anthropic({ apiKey: this.apiKey });
    }
  }

  async generate(
    userPrompt: string,
    systemPrompt: string,
  ): Promise<GenerationResult> {
    try {
      if (this.provider === 'anthropic') {
        if (!this.client) {
          throw new AIError('Anthropic client not initialized', {});
        }

        const response = await this.client.messages.create({
          model: this.model,
          max_tokens: this.maxTokens,
          system: systemPrompt,
          messages: [
            {
              role: 'user',
              content: userPrompt,
            },
          ],
        });

        const textBlock = response.content.find(c => c.type === 'text');
        if (!textBlock || textBlock.type !== 'text') {
          throw new AIError('No text content in AI response', { response });
        }

        return parseGenerationResult(textBlock.text);
      }

      return this.generateOpenAICompatible(userPrompt, systemPrompt);
    } catch (error) {
      if (error instanceof Anthropic.APIError) {
        throw new AIError(`Anthropic API error: ${error.message}`, {
          status: error.status,
          message: error.message,
          name: error.name,
        });
      }

      throw error;
    }
  }

  private async generateOpenAICompatible(
    userPrompt: string,
    systemPrompt: string,
  ): Promise<GenerationResult> {
    const baseUrl = this.normalizeBaseUrl(this.baseUrl);
    const url = `${baseUrl}/chat/completions`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: this.model,
        max_tokens: this.maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new AIError('OpenAI-compatible API error', {
        status: response.status,
        body: text.slice(0, 500),
      });
    }

    const data = await response.json() as any;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') {
      throw new AIError('No text content in OpenAI-compatible response', { data });
    }

    return parseGenerationResult(content);
  }

  private normalizeBaseUrl(baseUrl?: string): string {
    const fallback = 'http://localhost:11434/v1';
    if (!baseUrl) return fallback;
    if (baseUrl.endsWith('/v1')) return baseUrl;
    if (baseUrl.endsWith('/v1/')) return baseUrl.slice(0, -1);
    return `${baseUrl.replace(/\/+$/, '')}/v1`;
  }
}
