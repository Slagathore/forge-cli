import fs from 'fs/promises';
import type { SceneInfo } from '../core/types.js';
import { ParseError } from '../core/errors.js';

export class SceneParser {
  async parse(filePath: string): Promise<SceneInfo> {
    try {
      const content = await fs.readFile(filePath, 'utf8');
      return this.parseContent(content, filePath);
    } catch (error) {
      throw new ParseError(`Failed to parse scene: ${filePath}`, { filePath, error });
    }
  }

  parseContent(content: string, filePath: string): SceneInfo {
    const lines = content.split('\n');

    const info: SceneInfo = {
      filePath,
      rootNode: {
        name: '',
        type: '',
      },
      externalResources: [],
      nodes: [],
    };

    for (const line of lines) {
      const trimmed = line.trim();

      const extMatch = trimmed.match(/\[ext_resource.*?path="(.+?)".*?type="(.+?)".*?id="(.+?)"/);
      if (extMatch) {
        info.externalResources.push({
          path: extMatch[1],
          type: extMatch[2],
          id: extMatch[3],
        });
        continue;
      }

      const nodeMatch = trimmed.match(/\[node\s+name="(.+?)"\s+type="(.+?)"(?:\s+parent="(.+?)")?\]/);
      if (nodeMatch) {
        const node = {
          name: nodeMatch[1],
          type: nodeMatch[2],
          parent: nodeMatch[3],
        };

        if (!info.rootNode.name) {
          info.rootNode = {
            name: node.name,
            type: node.type,
          };
        }

        info.nodes.push(node);
      }
    }

    return info;
  }
}
