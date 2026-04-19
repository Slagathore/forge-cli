import { AIError } from '../core/errors.js';
import { GenerationResultSchema, type GenerationResult } from '../core/types.js';

function tryParseJson(text: string): unknown {
  // Try direct JSON parse first
  try {
    return JSON.parse(text);
  } catch {
    // Try to extract from markdown-style code block
    const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (codeBlockMatch) {
      try {
        return JSON.parse(codeBlockMatch[1]);
      } catch {
        throw new AIError('Invalid JSON in code block', { text });
      }
    }

    // Try to find a JSON object in the response
    const objectMatch = text.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      try {
        return JSON.parse(objectMatch[0]);
      } catch {
        throw new AIError('Found JSON-like text but failed to parse', { text });
      }
    }

    throw new AIError('Could not find valid JSON in response', {
      preview: text.slice(0, 500),
    });
  }
}

export function parseGenerationResult(text: string): GenerationResult {
  const parsed = tryParseJson(text);
  const validated = GenerationResultSchema.safeParse(parsed);

  if (!validated.success) {
    throw new AIError('AI response failed schema validation', {
      issues: validated.error.issues,
    });
  }

  return validated.data;
}
