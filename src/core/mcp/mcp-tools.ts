import { ITool } from '../tools';
import { ToolDefinition } from '../../types';
import { App } from 'obsidian';
import { SecurityManager } from '../security';
import { McpResourceProvider } from './resources';

abstract class BaseMcpTool implements ITool {
  protected provider: McpResourceProvider;

  constructor(app: App) {
    this.provider = new McpResourceProvider(app);
  }

  abstract getName(): string;
  abstract getDefinition(): ToolDefinition;

  async execute(args: Record<string, unknown>, _securityManager?: SecurityManager): Promise<string> {
    try {
      const data = await this.fetchData(args);
      return JSON.stringify(data, null, 2);
    } catch (err) {
      return `Error fetching MCP resource: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  protected abstract fetchData(args: Record<string, unknown>): Promise<unknown>;
}

export class GetVaultStatsTool extends BaseMcpTool {
  getName(): string { return 'get_vault_stats'; }
  getDefinition(): ToolDefinition {
    return {
      name: 'get_vault_stats',
      description: 'Get vault statistics including total files, folders, and file type distribution',
      parameters: {},
    };
  }
  protected async fetchData(): Promise<unknown> {
    const result = await this.provider.fetchResourceData('vault-stats');
    return result.data;
  }
}

export class GetVaultTagsTool extends BaseMcpTool {
  getName(): string { return 'get_vault_tags'; }
  getDefinition(): ToolDefinition {
    return {
      name: 'get_vault_tags',
      description: 'Get all tags used across the vault with usage counts, sorted by frequency',
      parameters: {},
    };
  }
  protected async fetchData(): Promise<unknown> {
    const result = await this.provider.fetchResourceData('vault-tags');
    return result.data;
  }
}

export class GetActiveFileTool extends BaseMcpTool {
  getName(): string { return 'get_active_file'; }
  getDefinition(): ToolDefinition {
    return {
      name: 'get_active_file',
      description: 'Get information about the currently active file in the editor',
      parameters: {},
    };
  }
  protected async fetchData(): Promise<unknown> {
    const result = await this.provider.fetchResourceData('active-file');
    return result.data;
  }
}

export class GetRecentFilesTool extends BaseMcpTool {
  getName(): string { return 'get_recent_files'; }
  getDefinition(): ToolDefinition {
    return {
      name: 'get_recent_files',
      description: 'Get list of recently opened files',
      parameters: {},
    };
  }
  protected async fetchData(): Promise<unknown> {
    const result = await this.provider.fetchResourceData('recent-files');
    return result.data;
  }
}

export class GetBacklinksTool extends BaseMcpTool {
  getName(): string { return 'get_backlinks'; }
  getDefinition(): ToolDefinition {
    return {
      name: 'get_backlinks',
      description: 'Get files that link to the currently active file',
      parameters: {},
    };
  }
  protected async fetchData(): Promise<unknown> {
    const result = await this.provider.fetchResourceData('backlinks');
    return result.data;
  }
}

export class GetDailyNoteTool extends BaseMcpTool {
  getName(): string { return 'get_daily_note'; }
  getDefinition(): ToolDefinition {
    return {
      name: 'get_daily_note',
      description: "Get today's daily note content if it exists",
      parameters: {},
    };
  }
  protected async fetchData(): Promise<unknown> {
    const result = await this.provider.fetchResourceData('daily-note');
    return result.data;
  }
}

export class GetActivePluginsTool extends BaseMcpTool {
  getName(): string { return 'get_active_plugins'; }
  getDefinition(): ToolDefinition {
    return {
      name: 'get_active_plugins',
      description: 'Get the list of currently enabled Obsidian plugins',
      parameters: {},
    };
  }
  protected async fetchData(): Promise<unknown> {
    const result = await this.provider.fetchResourceData('active-plugins');
    return result.data;
  }
}
