import { App, TFile } from 'obsidian';

export interface MentionItem {
  id: string;
  type: 'file' | 'folder' | 'command' | 'template';
  name: string;
  path: string;
  icon: string;
}

export class MentionManager {
  private app: App;

  constructor(app: App) {
    this.app = app;
  }

  async searchFiles(query: string): Promise<MentionItem[]> {
    const results: MentionItem[] = [];
    const lowerQuery = query.toLowerCase();

    const files = this.app.vault.getFiles();
    for (const file of files) {
      if (
        file.name.toLowerCase().includes(lowerQuery) ||
        file.path.toLowerCase().includes(lowerQuery)
      ) {
        results.push({
          id: file.path,
          type: 'file',
          name: file.name,
          path: file.path,
          icon: this.getFileIcon(file),
        });
      }
    }

    const folders = this.app.vault.getAllFolders();
    for (const folder of folders) {
      if (
        folder.name.toLowerCase().includes(lowerQuery) ||
        folder.path.toLowerCase().includes(lowerQuery)
      ) {
        results.push({
          id: folder.path,
          type: 'folder',
          name: folder.name,
          path: folder.path,
          icon: '📁',
        });
      }
    }

    return results.slice(0, 20);
  }

  private getFileIcon(file: TFile): string {
    const ext = file.extension.toLowerCase();
    const icons: Record<string, string> = {
      md: '📝',
      txt: '📄',
      js: '📜',
      ts: '📜',
      py: '🐍',
      json: '📋',
      yaml: '📋',
      yml: '📋',
      css: '🎨',
      html: '🌐',
      pdf: '📕',
      docx: '📘',
      xlsx: '📗',
      pptx: '📙',
      zip: '📦',
      git: '📦',
    };
    return icons[ext] || '📄';
  }

  async getRecentFiles(): Promise<MentionItem[]> {
    const recentPaths = this.app.workspace.getLastOpenFiles();
    const results: MentionItem[] = [];
    for (const path of recentPaths.slice(0, 10)) {
      const abstractFile = this.app.vault.getAbstractFileByPath(path);
      if (abstractFile instanceof TFile) {
        results.push({
          id: abstractFile.path,
          type: 'file',
          name: abstractFile.name,
          path: abstractFile.path,
          icon: this.getFileIcon(abstractFile),
        });
      }
    }
    return results;
  }

  async getCurrentFile(): Promise<MentionItem | null> {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) return null;
    return {
      id: activeFile.path,
      type: 'file',
      name: activeFile.name,
      path: activeFile.path,
      icon: this.getFileIcon(activeFile),
    };
  }

  getVaultRoot(): MentionItem {
    const root = this.app.vault.getRoot();
    return {
      id: root.path,
      type: 'folder',
      name: 'Vault Root',
      path: root.path,
      icon: '🏠',
    };
  }

  async getFileContent(path: string): Promise<string> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) {
      throw new Error('File not found');
    }
    return this.app.vault.read(file);
  }

  resolvePath(inputPath: string): string {
    if (inputPath.startsWith('/')) {
      return inputPath;
    }
    const activeFile = this.app.workspace.getActiveFile();
    if (activeFile) {
      const dir = activeFile.parent?.path || '/';
      return `${dir}/${inputPath}`;
    }
    return inputPath;
  }
}