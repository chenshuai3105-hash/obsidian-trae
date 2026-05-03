import { ToolDefinition } from '../../types';
import { ITool, resolveVaultPath } from './index';
import { SecurityManager } from '../security';

import fs from 'fs/promises';
import pathModule from 'path';

export class SearchFilesTool implements ITool {
  getName(): string {
    return 'search_files';
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'search_files',
      description: 'Search for text in files',
      parameters: {
        query: {
          type: 'string',
          description: 'The search query',
          required: true,
        },
        path: {
          type: 'string',
          description: 'The directory path to search in',
          required: false,
        },
      },
    };
  }

  async execute(args: Record<string, unknown>, securityManager?: SecurityManager): Promise<string> {
    const query = args.query as string;
    const searchPath = resolveVaultPath((args.path as string) || '');

    if (!query) {
      return 'Error: query is required';
    }

    if (securityManager) {
      const allowed = await securityManager.checkFileRead(searchPath);
      if (!allowed) {
        return 'Error: Access denied. Directory is outside vault or not allowed.';
      }
    }

    try {
      const results: Array<{
        file: string;
        matches: Array<{ line: number; text: string }>;
      }> = [];

      await this.searchDirectory(searchPath, query, results, securityManager);

      if (results.length === 0) {
        return 'No matches found';
      }

      return JSON.stringify(results, null, 2);
    } catch (error) {
      return `Error searching files: ${error instanceof Error ? error.message : 'Unknown error'}`;
    }
  }

  private async searchDirectory(
    dir: string,
    query: string,
    results: Array<{ file: string; matches: Array<{ line: number; text: string }> }>,
    securityManager?: SecurityManager
  ): Promise<void> {
    const files = await fs.readdir(dir, { withFileTypes: true });

    for (const file of files) {
      const fullPath = pathModule.join(dir, file.name);

      if (file.isDirectory()) {
        if (file.name !== '.git') {
          await this.searchDirectory(fullPath, query, results, securityManager);
        }
      } else {
        try {
          if (securityManager) {
            const allowed = await securityManager.checkFileRead(fullPath);
            if (!allowed) {
              continue;
            }
          }

          const content = await fs.readFile(fullPath, 'utf-8');
          const lines = content.split('\n');
          const matches = lines
            .map((line: string, index: number) => ({
              line: index + 1,
              text: line,
            }))
            .filter((match: { text: string }) =>
              match.text.toLowerCase().includes(query.toLowerCase())
            );

          if (matches.length > 0) {
            results.push({
              file: fullPath,
              matches: matches.slice(0, 10),
            });
          }
        } catch {
          continue;
        }
      }
    }
  }
}