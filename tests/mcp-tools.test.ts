/* eslint-disable @typescript-eslint/no-explicit-any */
import { App, TFile } from 'obsidian';

function mockFile(path: string): TFile {
  const parts = path.split('/');
  const fileName = parts.pop() || '';
  const dotIdx = fileName.lastIndexOf('.');
  const basename = dotIdx >= 0 ? fileName.slice(0, dotIdx) : fileName;
  const ext = dotIdx >= 0 ? fileName.slice(dotIdx + 1) : '';
  return { path, name: fileName, basename, extension: ext, vault: null, stat: { size: 100, ctime: 1000, mtime: 2000 } } as unknown as TFile;
}
import { GetVaultStatsTool, GetVaultTagsTool, GetActiveFileTool, GetRecentFilesTool, GetBacklinksTool, GetDailyNoteTool, GetActivePluginsTool } from '../src/core/mcp/mcp-tools';

function createApp(): App {
  return new App();
}

describe('MCP Tools', () => {
  let app: App;

  beforeEach(() => {
    app = createApp();
  });

  describe('GetVaultStatsTool', () => {
    it('getName returns get_vault_stats', () => {
      const tool = new GetVaultStatsTool(app);
      expect(tool.getName()).toBe('get_vault_stats');
    });

    it('getDefinition returns tool definition', () => {
      const tool = new GetVaultStatsTool(app);
      const def = tool.getDefinition();
      expect(def.name).toBe('get_vault_stats');
      expect(def.description).toBeTruthy();
      expect(def.parameters).toBeDefined();
    });

    it('execute returns vault stats JSON', async () => {
      app.vault.getFiles = () => [mockFile('test.md')];
      const tool = new GetVaultStatsTool(app);
      const result = await tool.execute({});
      const parsed = JSON.parse(result);
      expect(parsed.totalFiles).toBe(1);
    });

    it('execute handles errors gracefully', async () => {
      app.vault.getFiles = () => { throw new Error('vault error'); };
      const tool = new GetVaultStatsTool(app);
      const result = await tool.execute({});
      expect(result).toContain('Error fetching MCP resource');
    });
  });

  describe('GetVaultTagsTool', () => {
    it('getName returns get_vault_tags', () => {
      const tool = new GetVaultTagsTool(app);
      expect(tool.getName()).toBe('get_vault_tags');
    });

    it('execute returns tags JSON', async () => {
      app.vault.getFiles = () => [mockFile('test.md')];
      const tool = new GetVaultTagsTool(app);
      const result = await tool.execute({});
      const parsed = JSON.parse(result);
      expect(Array.isArray(parsed)).toBe(true);
    });
  });

  describe('GetActiveFileTool', () => {
    it('getName returns get_active_file', () => {
      const tool = new GetActiveFileTool(app);
      expect(tool.getName()).toBe('get_active_file');
    });

    it('execute returns null JSON when no active file', async () => {
      const tool = new GetActiveFileTool(app);
      const result = await tool.execute({});
      expect(JSON.parse(result)).toBeNull();
    });
  });

  describe('GetRecentFilesTool', () => {
    it('getName returns get_recent_files', () => {
      const tool = new GetRecentFilesTool(app);
      expect(tool.getName()).toBe('get_recent_files');
    });

    it('execute returns recent files JSON', async () => {
      app.workspace.getLastOpenFiles = () => ['file1.md'];
      app.vault.getAbstractFileByPath = (path: string) => mockFile(path);
      const tool = new GetRecentFilesTool(app);
      const result = await tool.execute({});
      const parsed = JSON.parse(result);
      expect(parsed).toHaveLength(1);
    });
  });

  describe('GetBacklinksTool', () => {
    it('getName returns get_backlinks', () => {
      const tool = new GetBacklinksTool(app);
      expect(tool.getName()).toBe('get_backlinks');
    });
  });

  describe('GetDailyNoteTool', () => {
    it('getName returns get_daily_note', () => {
      const tool = new GetDailyNoteTool(app);
      expect(tool.getName()).toBe('get_daily_note');
    });

    it('execute returns null when no daily note', async () => {
      app.vault.getAbstractFileByPath = () => null;
      const tool = new GetDailyNoteTool(app);
      const result = await tool.execute({});
      expect(JSON.parse(result)).toBeNull();
    });
  });

  describe('GetActivePluginsTool', () => {
    it('getName returns get_active_plugins', () => {
      const tool = new GetActivePluginsTool(app);
      expect(tool.getName()).toBe('get_active_plugins');
    });

    it('execute returns enabled plugins JSON', async () => {
      (app as any).plugins = {
        manifests: { 'test-plugin': { name: 'Test' } },
        enabledPlugins: new Set(['test-plugin']),
      };
      const tool = new GetActivePluginsTool(app);
      const result = await tool.execute({});
      const parsed = JSON.parse(result);
      expect(parsed).toHaveLength(1);
      expect(parsed[0].id).toBe('test-plugin');
    });
  });
});
