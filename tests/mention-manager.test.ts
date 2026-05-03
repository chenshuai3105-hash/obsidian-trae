/* eslint-disable @typescript-eslint/no-explicit-any */

import { MentionManager, MentionItem } from '../src/core/prompt/MentionManager';

const createMockApp = (files: any[] = []) => ({
  vault: {
    getFiles: () => files,
    getAllFolders: () => [],
    getRoot: () => ({ path: '/' }),
    getAbstractFileByPath: () => null,
    read: async () => '',
  },
  workspace: {
    getLastOpenFiles: () => [],
    getActiveFile: () => null,
  },
} as any);

describe('MentionManager', () => {
  let manager: MentionManager;

  beforeEach(() => {
    manager = new MentionManager(createMockApp());
  });

  describe('searchFiles', () => {
    it('returns empty array when vault is empty', async () => {
      const results = await manager.searchFiles('test');
      expect(results).toEqual([]);
    });

    it('finds files matching by name', async () => {
      const app = createMockApp([
        { name: 'test.md', path: 'test.md', extension: 'md', basename: 'test' },
      ]);
      manager = new MentionManager(app);
      const results = await manager.searchFiles('test');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('test.md');
      expect(results[0].type).toBe('file');
    });

    it('finds files matching by path', async () => {
      const app = createMockApp([
        { name: 'doc.md', path: 'folder/doc.md', extension: 'md', basename: 'doc' },
      ]);
      manager = new MentionManager(app);
      const results = await manager.searchFiles('folder');
      expect(results).toHaveLength(1);
      expect(results[0].path).toBe('folder/doc.md');
    });

    it('is case-insensitive', async () => {
      const app = createMockApp([
        { name: 'README.md', path: 'README.md', extension: 'md', basename: 'README' },
      ]);
      manager = new MentionManager(app);
      const results = await manager.searchFiles('readme');
      expect(results).toHaveLength(1);
    });

    it('limits results to 20', async () => {
      const manyFiles = Array.from({ length: 30 }, (_, i) => ({
        name: `file${i}.md`,
        path: `file${i}.md`,
        extension: 'md',
        basename: `file${i}`,
      }));
      const app = createMockApp(manyFiles);
      manager = new MentionManager(app);
      const results = await manager.searchFiles('file');
      expect(results.length).toBeLessThanOrEqual(20);
    });
  });

  describe('resolvePath', () => {
    it('returns absolute paths as-is', () => {
      expect(manager.resolvePath('/absolute/path.md')).toBe('/absolute/path.md');
    });

    it('returns relative paths unchanged when no active file', () => {
      expect(manager.resolvePath('relative/path.md')).toBe('relative/path.md');
    });

    it('resolves relative path to active file directory', () => {
      const appWithActive = {
        vault: {
          getFiles: () => [],
          getAllFolders: () => [],
          getRoot: () => ({ path: '/' }),
          getAbstractFileByPath: () => null,
          read: async () => '',
        },
        workspace: {
          getLastOpenFiles: () => [],
          getActiveFile: () => ({
            path: 'notes/active.md',
            parent: { path: 'notes' },
          }),
        },
      } as any;
      manager = new MentionManager(appWithActive);
      expect(manager.resolvePath('other.md')).toBe('notes/other.md');
    });
  });

  describe('getVaultRoot', () => {
    it('returns vault root folder item', () => {
      const root = manager.getVaultRoot();
      expect(root.type).toBe('folder');
      expect(root.icon).toBe('🏠');
      expect(root.path).toBe('/');
    });
  });

  describe('MentionItem interface', () => {
    it('constructs a valid MentionItem for file type', () => {
      const item: MentionItem = {
        id: 'test.ts',
        type: 'file',
        name: 'test.ts',
        path: 'src/test.ts',
        icon: '📜',
      };
      expect(item.id).toBe('test.ts');
      expect(item.type).toBe('file');
    });

    it('constructs a valid MentionItem for template type', () => {
      const item: MentionItem = {
        id: 'summarize',
        type: 'template',
        name: 'Summarize',
        path: '',
        icon: '📝',
      };
      expect(item.type).toBe('template');
    });
  });
});
