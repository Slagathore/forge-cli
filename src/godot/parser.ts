import fs from 'fs/promises';
import type { GDScriptInfo } from '../core/types.js';
import { ParseError } from '../core/errors.js';

export class GDScriptParser {
  async parse(filePath: string): Promise<GDScriptInfo> {
    try {
      const content = await fs.readFile(filePath, 'utf8');
      return this.parseContent(content, filePath);
    } catch (error) {
      throw new ParseError(`Failed to parse GDScript: ${filePath}`, { filePath, error });
    }
  }

  parseContent(content: string, filePath: string): GDScriptInfo {
    const lines = content.split('\n');

    const info: GDScriptInfo = {
      filePath,
      signals: [],
      functions: [],
      exportedVars: [],
      dependencies: [],
      constants: [],
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      if (line === '' || line.startsWith('#')) continue;

      if (line.startsWith('class_name ')) {
        info.className = line.split(/\s+/)[1];
        continue;
      }

      if (line.startsWith('extends ')) {
        info.extends = line.substring('extends '.length).trim();
        continue;
      }

      if (line.startsWith('signal ')) {
        const match = line.match(/signal\s+(\w+)(?:\((.*?)\))?/);
        if (match) {
          info.signals.push({
            name: match[1],
            parameters: match[2]
              ? match[2].split(',').map(p => p.trim()).filter(Boolean)
              : [],
          });
        }
        continue;
      }

      if (line.startsWith('func ')) {
        const funcMatch = line.match(/func\s+(\w+)\s*\((.*?)\)\s*(?:->\s*(\w+))?/);
        if (funcMatch) {
          const name = funcMatch[1];
          const params = funcMatch[2]
            ? funcMatch[2].split(',').map(p => p.trim()).filter(Boolean)
            : [];
          const returnType = funcMatch[3];

          info.functions.push({
            name,
            parameters: params,
            returnType,
            isPublic: !name.startsWith('_'),
          });
        }
        continue;
      }

      if (line.startsWith('@export')) {
        let varLine = line;
        if (!varLine.includes('var ')) {
          varLine = lines[i + 1]?.trim() || '';
        }

        const varMatch = varLine.match(/var\s+(\w+)(?:\s*:\s*(\w+))?/);
        if (varMatch) {
          info.exportedVars.push({
            name: varMatch[1],
            type: varMatch[2],
          });
        }
        continue;
      }

      if (line.startsWith('const ')) {
        const constMatch = line.match(/const\s+(\w+)(?:\s*:=\s*(.+))?/);
        if (constMatch) {
          info.constants.push({
            name: constMatch[1],
            value: constMatch[2],
          });
        }
        continue;
      }

      const preloadMatch = line.match(/preload\s*\(\s*["'](.+?)["']\s*\)/);
      if (preloadMatch) {
        info.dependencies.push({
          path: preloadMatch[1],
          type: 'preload',
        });
        continue;
      }

      if (!line.includes('preload')) {
        const loadMatch = line.match(/\bload\s*\(\s*["'](.+?)["']\s*\)/);
        if (loadMatch) {
          info.dependencies.push({
            path: loadMatch[1],
            type: 'load',
          });
        }
      }
    }

    return info;
  }
}
