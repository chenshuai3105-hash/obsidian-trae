import { App, TFile } from 'obsidian';
import { McpResource, McpResourceData } from '../../types/mcp';

export const BUILTIN_RESOURCES: McpResource[] = [
  {
    id: 'vault-stats',
    name: '仓库统计',
    description: '仓库中的文件、文件夹和文件类型统计',
    icon: '📊',
    category: 'vault',
  },
  {
    id: 'vault-tags',
    name: '仓库标签',
    description: '仓库中使用的所有标签',
    icon: '🏷️',
    category: 'vault',
  },
  {
    id: 'active-file',
    name: '当前文件信息',
    description: '当前打开的文件路径、类型和内容预览',
    icon: '📄',
    category: 'notes',
  },
  {
    id: 'recent-files',
    name: '最近文件',
    description: '最近打开的文件列表',
    icon: '🕐',
    category: 'notes',
  },
  {
    id: 'backlinks',
    name: '反向链接',
    description: '链接到当前文件的文件',
    icon: '🔗',
    category: 'graph',
  },
  {
    id: 'daily-note',
    name: '日记',
    description: '今日日记内容',
    icon: '📅',
    category: 'notes',
  },
  {
    id: 'active-plugins',
    name: '已启用插件',
    description: '已启用的插件列表',
    icon: '🔌',
    category: 'plugins',
  },
];

export class McpResourceProvider {
  private app: App;

  constructor(app: App) {
    this.app = app;
  }

  getAllResources(): McpResource[] {
    return BUILTIN_RESOURCES;
  }

  getResourcesByCategory(category: string): McpResource[] {
    return BUILTIN_RESOURCES.filter(r => r.category === category);
  }

  getResource(id: string): McpResource | undefined {
    return BUILTIN_RESOURCES.find(r => r.id === id);
  }

  async fetchResourceData(resourceId: string): Promise<McpResourceData> {
    const resource = this.getResource(resourceId);
    if (!resource) {
      throw new Error(`Unknown MCP resource: ${resourceId}`);
    }

    switch (resourceId) {
      case 'vault-stats':
        return { resourceId, data: await this.getVaultStats(), timestamp: Date.now() };
      case 'vault-tags':
        return { resourceId, data: await this.getVaultTags(), timestamp: Date.now() };
      case 'active-file':
        return { resourceId, data: this.getActiveFileInfo(), timestamp: Date.now() };
      case 'recent-files':
        return { resourceId, data: this.getRecentFiles(), timestamp: Date.now() };
      case 'backlinks':
        return { resourceId, data: this.getBacklinks(), timestamp: Date.now() };
      case 'daily-note':
        return { resourceId, data: await this.getDailyNote(), timestamp: Date.now() };
      case 'active-plugins':
        return { resourceId, data: this.getActivePlugins(), timestamp: Date.now() };
      default:
        return { resourceId, data: null, timestamp: Date.now() };
    }
  }

  private async getVaultStats() {
    const files = this.app.vault.getFiles();
    const folders = new Set<string>();
    const extensions = new Set<string>();
    const typeCount: Record<string, number> = {};

    for (const file of files) {
      folders.add(file.parent?.path || '/');
      extensions.add(file.extension);
      typeCount[file.extension] = (typeCount[file.extension] || 0) + 1;
    }

    return {
      totalFiles: files.length,
      totalFolders: folders.size,
      totalExtensions: extensions.size,
      fileTypeBreakdown: typeCount,
    };
  }

  private async getVaultTags() {
    const metadataCache = this.app.metadataCache;
    const allTags = new Map<string, number>();

    for (const file of this.app.vault.getFiles()) {
      const metadata = metadataCache.getFileCache(file);
      if (metadata?.tags) {
        for (const tag of metadata.tags) {
          allTags.set(tag.tag, (allTags.get(tag.tag) || 0) + 1);
        }
      }
    }

    return Array.from(allTags.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
  }

  private getActiveFileInfo() {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) return null;

    return {
      path: activeFile.path,
      name: activeFile.name,
      extension: activeFile.extension,
      size: activeFile.stat.size,
      created: activeFile.stat.ctime,
      modified: activeFile.stat.mtime,
    };
  }

  private getRecentFiles() {
    const lastOpenFiles = this.app.workspace.getLastOpenFiles();
    return lastOpenFiles.slice(0, 20).map(path => {
      const file = this.app.vault.getAbstractFileByPath(path);
      return {
        path,
        name: file instanceof TFile ? file.name : path.split('/').pop(),
      };
    });
  }

  private getBacklinks() {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) return [];

    const resolvedLinks = this.app.metadataCache.resolvedLinks;
    const linkingFiles: { path: string; linkCount: number }[] = [];

    for (const [sourcePath, links] of Object.entries(resolvedLinks)) {
      if (activeFile.path in links) {
        linkingFiles.push({
          path: sourcePath,
          linkCount: links[activeFile.path],
        });
      }
    }

    return linkingFiles.sort((a, b) => b.linkCount - a.linkCount);
  }

  private async getDailyNote() {
    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const possibleNames = [
      `${dateStr}.md`,
      `Daily/${dateStr}.md`,
      `daily/${dateStr}.md`,
      `Journal/${dateStr}.md`,
      `journal/${dateStr}.md`,
    ];

    for (const name of possibleNames) {
      const file = this.app.vault.getAbstractFileByPath(name);
      if (file instanceof TFile) {
        const content = await this.app.vault.read(file);
        return {
          path: name,
          content: content.slice(0, 2000),
          wordCount: content.split(/\s+/).length,
        };
      }
    }

    return null;
  }

  private getActivePlugins() {
    const appAny = this.app as unknown as Record<string, unknown>;
    const plugins = appAny.plugins as {
      manifests: Record<string, { name?: string; version?: string }>;
      enabledPlugins: Set<string>;
    } | undefined;

    if (!plugins) {
      return [];
    }

    const enabled: { id: string; name: string; version?: string }[] = [];

    for (const [id, manifest] of Object.entries(plugins.manifests)) {
      if (plugins.enabledPlugins.has(id)) {
        enabled.push({
          id,
          name: manifest.name || id,
          version: manifest.version,
        });
      }
    }

    return enabled;
  }
}
