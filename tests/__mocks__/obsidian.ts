/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */

function extendElement(el: HTMLElement): void {
  (el as any).addClass = function (...classes: string[]): HTMLElement {
    for (const cls of classes) {
      for (const c of cls.split(' ')) {
        if (c) this.classList.add(c);
      }
    }
    return this;
  };
  (el as any).removeClass = function (...classes: string[]): HTMLElement {
    for (const cls of classes) {
      for (const c of cls.split(' ')) {
        if (c) this.classList.remove(c);
      }
    }
    return this;
  };
  (el as any).empty = function (): void {
    this.innerHTML = '';
  };
  (el as any).scrollTo = function (x?: number, y?: number): void {
    // jsdom stub
  };
  (el as any).createDiv = function (cls?: string): HTMLElement {
    const child = document.createElement('div');
    if (cls) child.className = cls;
    extendElement(child);
    this.appendChild(child);
    return child;
  };
  (el as any).createSpan = function (cls?: string): HTMLElement {
    const child = document.createElement('span');
    if (cls) child.className = cls;
    extendElement(child);
    this.appendChild(child);
    return child;
  };
  (el as any).createEl = function (tag: string, attrs?: any): HTMLElement {
    const child = document.createElement(tag);
    if (attrs?.cls) child.className = attrs.cls;
    if (attrs?.type) (child as any).type = attrs.type;
    extendElement(child);
    this.appendChild(child);
    return child;
  };
}

if (typeof document !== 'undefined') {
  const origCreateElement = document.createElement.bind(document) as typeof document.createElement;
  document.createElement = function (tagName: string, options?: ElementCreationOptions): HTMLElement {
    const el = origCreateElement(tagName, options);
    extendElement(el);
    return el;
  } as unknown as typeof document.createElement;
}

if (typeof globalThis !== 'undefined') {
  (globalThis as any).createDiv = function (cls?: string): HTMLElement {
    const el = document.createElement('div');
    if (cls) el.className = cls;
    return el;
  };

  (globalThis as any).createSpan = function (cls?: string): HTMLElement {
    const el = document.createElement('span');
    if (cls) el.className = cls;
    return el;
  };
}

export class App {
  vault: any;
  workspace: any;
  metadataCache: any;
  constructor() {
    this.vault = {
      getFiles: () => [],
      getAllFolders: () => [],
      getRoot: () => ({ path: '/' }),
      getAbstractFileByPath: (path: string) => { const f = Object.create(TFile.prototype); f.path = path; return f; },
      read: async () => '',
      create: async () => null,
      delete: async () => {},
    };
    this.workspace = {
      getLastOpenFiles: () => [],
      getActiveFile: () => null,
      getLeaf: () => null,
      on: () => ({ unsubscribe: () => {} }),
    };
    this.metadataCache = {
      getFileCache: () => null,
      resolvedLinks: {},
    };
  }
}

export class TFile {
  name: string;
  path: string;
  extension: string;
  basename: string;
  parent: { path: string } | null;
  stat: any;
  constructor(name: string, path: string) {
    this.name = name;
    this.path = path;
    this.extension = path.split('.').pop() || '';
    this.basename = name.replace(/\.[^.]+$/, '');
    this.parent = null;
    this.stat = { size: 0, ctime: 0, mtime: 0 };
  }
}

export class Modal {
  app: App;
  contentEl: HTMLElement;
  constructor(app: App) {
    this.app = app;
    this.contentEl = document.createElement('div');
  }
  open() {}
  close() {}
  onOpen() {}
  onClose() {}
}

export class ItemView {
  app: App;
  contentEl: HTMLElement;
  containerEl: HTMLElement;
  constructor(leaf: any) {
    this.app = new App();
    this.contentEl = document.createElement('div');
    this.containerEl = document.createElement('div');
  }
  getViewType(): string { return ''; }
  getDisplayText(): string { return ''; }
  getIcon(): string { return ''; }
  registerEvent(_: any) {}
  async onOpen() {}
  async onClose() {}
}

export class WorkspaceLeaf {
  view: any;
  constructor() {
    this.view = null;
  }
}

export class MarkdownRenderer {
  static async render(app: App, content: string, el: HTMLElement, path: string) {}
  static async renderMarkdown(content: string, el: HTMLElement, path: string, component: any) {}
}

export class Setting {
  constructor(containerEl: HTMLElement) {}
  setName(name: string): this { return this; }
  setDesc(desc: string): this { return this; }
  addText(callback: (text: any) => void): this { return this; }
  addButton(callback: (button: any) => void): this { return this; }
  addToggle(callback: (toggle: any) => void): this { return this; }
  addDropdown(callback: (dropdown: any) => void): this { return this; }
}

export class Plugin {
  app: App;
  constructor() {
    this.app = new App();
  }
  registerView() {}
  registerEvent() {}
  addCommand() {}
  addSettingTab() {}
  loadData() { return {}; }
  saveData() {}
}

export class PluginSettingTab {
  app: App;
  plugin: Plugin;
  containerEl: HTMLElement;
  constructor(app: App, plugin: Plugin) {
    this.app = app;
    this.plugin = plugin;
    this.containerEl = document.createElement('div');
  }
  display() {}
}
