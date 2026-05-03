/* eslint-disable @typescript-eslint/no-explicit-any */
import { McpResourceProvider, BUILTIN_RESOURCES } from '../src/core/mcp/resources';
import { App, TFile } from 'obsidian';

function mockFile(path: string): TFile {
  const parts = path.split('/');
  const fileName = parts.pop() || '';
  const dotIdx = fileName.lastIndexOf('.');
  const basename = dotIdx >= 0 ? fileName.slice(0, dotIdx) : fileName;
  const ext = dotIdx >= 0 ? fileName.slice(dotIdx + 1) : '';
  return { path, name: fileName, basename, extension: ext, vault: null, stat: { size: 100, ctime: 1000, mtime: 2000 } } as unknown as TFile;
}

describe('BUILTIN_RESOURCES', () => {
  it('contains 7 built-in resources', () => {
    expect(BUILTIN_RESOURCES).toHaveLength(7);
  });

  it('each resource has required fields', () => {
    for (const r of BUILTIN_RESOURCES) {
      expect(r.id).toBeTruthy();
      expect(r.name).toBeTruthy();
      expect(r.description).toBeTruthy();
      expect(r.icon).toBeTruthy();
      expect(['vault', 'notes', 'plugins', 'graph']).toContain(r.category);
    }
  });

  it('has unique ids', () => {
    const ids = BUILTIN_RESOURCES.map(r => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('McpResourceProvider', () => {
  let app: App;
  let provider: McpResourceProvider;

  beforeEach(() => {
    app = new App();
    provider = new McpResourceProvider(app);
  });

  describe('getAllResources', () => {
    it('returns all builtin resources', () => {
      const resources = provider.getAllResources();
      expect(resources).toEqual(BUILTIN_RESOURCES);
    });

    it('contains all 7 resources', () => {
      expect(provider.getAllResources()).toHaveLength(7);
    });
  });

  describe('getResourcesByCategory', () => {
    it('returns vault resources', () => {
      const vaultResources = provider.getResourcesByCategory('vault');
      expect(vaultResources.every(r => r.category === 'vault')).toBe(true);
    });

    it('returns notes resources', () => {
      const notesResources = provider.getResourcesByCategory('notes');
      expect(notesResources.every(r => r.category === 'notes')).toBe(true);
    });

    it('returns empty array for unknown category', () => {
      const result = provider.getResourcesByCategory('unknown');
      expect(result).toHaveLength(0);
    });
  });

  describe('getResource', () => {
    it('returns resource by id', () => {
      const resource = provider.getResource('vault-stats');
      expect(resource).toBeDefined();
      expect(resource?.name).toBe('仓库统计');
    });

    it('returns undefined for unknown id', () => {
      const resource = provider.getResource('unknown');
      expect(resource).toBeUndefined();
    });
  });

  describe('fetchResourceData - vault-stats', () => {
    it('returns vault statistics with files', async () => {
      const mockFiles = [
        mockFile('note1.md'),
        mockFile('sub/note2.md'),
        mockFile('doc.pdf'),
      ];
      app.vault.getFiles = () => mockFiles;

      const result = await provider.fetchResourceData('vault-stats') as any;
      expect(result.resourceId).toBe('vault-stats');
      expect(result.timestamp).toBeGreaterThan(0);
      expect(result.data.totalFiles).toBe(3);
      expect(result.data.totalExtensions).toBe(2);
      expect(result.data.fileTypeBreakdown).toEqual({ md: 2, pdf: 1 });
    });

    it('returns zero counts for empty vault', async () => {
      app.vault.getFiles = () => [];

      const result = await provider.fetchResourceData('vault-stats') as any;
      expect(result.data.totalFiles).toBe(0);
      expect(result.data.totalFolders).toBe(0);
      expect(result.data.totalExtensions).toBe(0);
    });
  });

  describe('fetchResourceData - vault-tags', () => {
    it('returns sorted tags from metadata', async () => {
      const mockFiles = [mockFile('note.md')];
      app.vault.getFiles = () => mockFiles;
      app.metadataCache.getFileCache = () => ({
        tags: [{ tag: '#typescript', position: {} } as any, { tag: '#obsidian', position: {} } as any, { tag: '#typescript', position: {} } as any],
      });

      const result = await provider.fetchResourceData('vault-tags') as any;
      expect(result.data).toHaveLength(2);
      expect(result.data[0].tag).toBe('#typescript');
      expect(result.data[0].count).toBe(2);
    });

    it('returns empty array when no tags exist', async () => {
      app.vault.getFiles = () => [mockFile('note.md')];
      app.metadataCache.getFileCache = () => null;

      const result = await provider.fetchResourceData('vault-tags') as any;
      expect(result.data).toEqual([]);
    });
  });

  describe('fetchResourceData - active-file', () => {
    it('returns active file info', async () => {
      const activeFile = mockFile('folder/test.md');
      (activeFile as any).stat = { size: 100, ctime: 1000, mtime: 2000 };
      app.workspace.getActiveFile = () => activeFile;

      const result = await provider.fetchResourceData('active-file') as any;
      expect(result.data.path).toBe('folder/test.md');
      expect(result.data.name).toBe('test.md');
      expect(result.data.extension).toBe('md');
    });

    it('returns null when no active file', async () => {
      app.workspace.getActiveFile = () => null;

      const result = await provider.fetchResourceData('active-file');
      expect(result.data).toBeNull();
    });
  });

  describe('fetchResourceData - recent-files', () => {
    it('returns recent files list', async () => {
      app.workspace.getLastOpenFiles = () => ['file1.md', 'file2.md'];
      app.vault.getAbstractFileByPath = (path: string) => mockFile(path);

      const result = await provider.fetchResourceData('recent-files') as any;
      expect(result.data).toHaveLength(2);
      expect(result.data[0].path).toBe('file1.md');
    });

    it('returns empty array when no recent files', async () => {
      app.workspace.getLastOpenFiles = () => [];

      const result = await provider.fetchResourceData('recent-files');
      expect(result.data).toEqual([]);
    });
  });

  describe('fetchResourceData - backlinks', () => {
    it('returns files linking to active file', async () => {
      const activeFile = mockFile('active.md');
      app.workspace.getActiveFile = () => activeFile;
      app.metadataCache.resolvedLinks = {
        'source1.md': { 'active.md': 2 },
        'source2.md': { 'other.md': 1 },
      };

      const result = await provider.fetchResourceData('backlinks') as any;
      expect(result.data).toHaveLength(1);
      expect(result.data[0].path).toBe('source1.md');
      expect(result.data[0].linkCount).toBe(2);
    });

    it('returns empty array when no active file', async () => {
      app.workspace.getActiveFile = () => null;

      const result = await provider.fetchResourceData('backlinks');
      expect(result.data).toEqual([]);
    });
  });

  describe('fetchResourceData - daily-note', () => {
    it('returns today\'s daily note content', async () => {
      const today = new Date();
      const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const path = `${dateStr}.md`;
      const file = new (TFile as any)(`${dateStr}.md`, path);
      file.stat = { size: 100, ctime: 1000, mtime: 2000 };
      app.vault.getAbstractFileByPath = () => file;
      app.vault.read = async () => '# Hello World\n\nThis is my daily note.';

      const result = await provider.fetchResourceData('daily-note') as any;
      expect(result.data.path).toBe(path);
      expect(result.data.content).toContain('Hello World');
      expect(result.data.wordCount).toBeGreaterThan(0);
    });

    it('returns null when no daily note exists', async () => {
      app.vault.getAbstractFileByPath = () => null;

      const result = await provider.fetchResourceData('daily-note');
      expect(result.data).toBeNull();
    });
  });

  describe('fetchResourceData - active-plugins', () => {
    it('returns enabled plugins list', async () => {
      (app as any).plugins = {
        manifests: {
          'obsidian-tasks': { name: 'Tasks', version: '1.0.0' },
          'obsidian-kanban': { name: 'Kanban', version: '2.0.0' },
        },
        enabledPlugins: new Set(['obsidian-tasks']),
      };

      const result = await provider.fetchResourceData('active-plugins') as any;
      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe('obsidian-tasks');
      expect(result.data[0].name).toBe('Tasks');
    });

    it('returns empty array when plugins API unavailable', async () => {
      (app as any).plugins = undefined;

      const result = await provider.fetchResourceData('active-plugins');
      expect(result.data).toEqual([]);
    });
  });

  describe('fetchResourceData - unknown resource', () => {
    it('throws error for unknown resource id', async () => {
      await expect(provider.fetchResourceData('unknown')).rejects.toThrow('Unknown MCP resource');
    });
  });
});
