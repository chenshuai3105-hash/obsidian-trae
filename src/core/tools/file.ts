import { ToolDefinition } from '../../types';
import { ITool, resolveVaultPath } from './index';
import { SecurityManager } from '../security';

import fs from 'fs/promises';

export class ReadFileTool implements ITool {
  getName(): string {
    return 'read_file';
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'read_file',
      description: 'Read the contents of a file',
      parameters: {
        path: {
          type: 'string',
          description: 'The path to the file',
          required: true,
        },
      },
    };
  }

  async execute(args: Record<string, unknown>, securityManager?: SecurityManager): Promise<string> {
    const path = args.path as string;
    if (!path) {
      return 'Error: path is required';
    }

    const resolvedPath = resolveVaultPath(path);

    if (securityManager) {
      const allowed = await securityManager.checkFileRead(resolvedPath);
      if (!allowed) {
        return 'Error: Access denied. File is outside vault or not allowed.';
      }
    }

    try {
      const content = await fs.readFile(resolvedPath, 'utf-8');
      return content;
    } catch (error) {
      return `Error reading file: ${error instanceof Error ? error.message : 'Unknown error'}`;
    }
  }
}

export class WriteFileTool implements ITool {
  getName(): string {
    return 'write_file';
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'write_file',
      description: 'Write content to a file',
      parameters: {
        path: {
          type: 'string',
          description: 'The path to the file',
          required: true,
        },
        content: {
          type: 'string',
          description: 'The content to write',
          required: true,
        },
        append: {
          type: 'boolean',
          description: 'Whether to append to the file',
          required: false,
        },
      },
    };
  }

  async execute(args: Record<string, unknown>, securityManager?: SecurityManager): Promise<string> {
    const path = args.path as string;
    const content = args.content as string;
    const append = (args.append as boolean) || false;

    if (!path) {
      return 'Error: path is required';
    }
    if (content === undefined) {
      return 'Error: content is required';
    }

    const resolvedPath = resolveVaultPath(path);

    if (securityManager) {
      const allowed = await securityManager.checkFileWrite(resolvedPath);
      if (!allowed) {
        return 'Error: Access denied. File is outside vault or not allowed.';
      }
    }

    try {
      if (append) {
        await fs.appendFile(resolvedPath, content);
      } else {
        await fs.writeFile(resolvedPath, content);
      }
      return `Successfully ${append ? 'appended to' : 'wrote to'} file: ${path}`;
    } catch (error) {
      return `Error writing file: ${error instanceof Error ? error.message : 'Unknown error'}`;
    }
  }
}

export class ListFilesTool implements ITool {
  getName(): string {
    return 'list_files';
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'list_files',
      description: 'List files in a directory',
      parameters: {
        path: {
          type: 'string',
          description: 'The directory path',
          required: true,
        },
      },
    };
  }

  async execute(args: Record<string, unknown>, securityManager?: SecurityManager): Promise<string> {
    const path = args.path as string;
    if (!path) {
      return 'Error: path is required';
    }

    const resolvedPath = resolveVaultPath(path);

    if (securityManager) {
      const allowed = await securityManager.checkFileRead(resolvedPath);
      if (!allowed) {
        return 'Error: Access denied. Directory is outside vault or not allowed.';
      }
    }

    try {
      const files = await fs.readdir(resolvedPath, { withFileTypes: true });

      const result = files.map((file: { name: string; isDirectory(): boolean }) => ({
        name: file.name,
        type: file.isDirectory() ? 'directory' : 'file',
      }));

      return JSON.stringify(result, null, 2);
    } catch (error) {
      return `Error listing files: ${error instanceof Error ? error.message : 'Unknown error'}`;
    }
  }
}