import { Plugin, MarkdownView } from 'obsidian';
import { ChatView, VIEW_TYPE_TRAE_CHAT } from './features/chat';
import { SettingsTab } from './features/settings/SettingsTab';
import { InlineEditModal } from './features/inline-edit';
import { createProvider } from './providers';
import { BaseRuntime, type IProviderAdapter } from './core/runtime';
import { LocalStorageProvider } from './core/storage';
import { SecurityManager, DEFAULT_POLICY } from './core/security';
import { registerTool, setSecurityManager, setVaultBasePath } from './core/tools';
import { ReadFileTool, WriteFileTool, ListFilesTool } from './core/tools/file';
import { CommandTool } from './core/tools/command';
import { SearchFilesTool } from './core/tools/search';
import { SkillManager } from './core/prompt/SkillManager';
import { TemplateManager } from './core/prompt/TemplateManager';
import { McpResourceProvider } from './core/mcp/resources';
import {
  GetVaultStatsTool,
  GetVaultTagsTool,
  GetActiveFileTool,
  GetRecentFilesTool,
  GetBacklinksTool,
  GetDailyNoteTool,
  GetActivePluginsTool,
} from './core/mcp';
import { Session } from './types';

export interface TraeSettings {
  apiUrl: string;
  apiKey: string;
  model: string;
  maxTokens: number;
  temperature: number;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  timeout: number;
  requireApprovalForWrite: boolean;
  requireApprovalForCommand: boolean;
}

const DEFAULT_SETTINGS: TraeSettings = {
  apiUrl: 'https://api.deepseek.com',
  apiKey: '',
  model: 'deepseek-chat',
  maxTokens: 4096,
  temperature: 0.7,
  topP: 1.0,
  frequencyPenalty: 0.0,
  presencePenalty: 0.0,
  timeout: 60000,
  requireApprovalForWrite: true,
  requireApprovalForCommand: true,
};

class TraeRuntime extends BaseRuntime {
  private storage: LocalStorageProvider;

  constructor(securityManager: SecurityManager, storage: LocalStorageProvider) {
    super(securityManager);
    this.storage = storage;
  }

  async initialize(): Promise<void> {
    const sessions = await this.storage.loadSessions();
    for (const session of sessions) {
      const s: Session = {
        id: session.id,
        title: session.title,
        messages: session.messages,
        createdAt: session.createdAt,
        updatedAt: ((session as unknown) as Record<string, unknown>).updatedAt as number ||
          ((session as unknown) as Record<string, unknown>).lastModifiedAt as number || Date.now(),
      };
      this.sessions.set(s.id, s);
    }
  }

  async createSession(title?: string): Promise<Session> {
    const session = await super.createSession(title);
    this.storage.saveSessions(this.getAllSessions());
    return session;
  }

  deleteSession(id: string): void {
    super.deleteSession(id);
    this.storage.saveSessions(this.getAllSessions());
  }

  updateSessionTitle(sessionId: string, title: string): void {
    super.updateSessionTitle(sessionId, title);
    this.storage.saveSessions(this.getAllSessions());
  }

  addSystemMessage(sessionId: string, content: string): void {
    super.addSystemMessage(sessionId, content);
    this.storage.saveSessions(this.getAllSessions());
  }

  async streamMessage(
    sessionId: string,
    content: string,
    onChunk?: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<string> {
    const result = await super.streamMessage(sessionId, content, onChunk, signal);
    this.storage.saveSessions(this.getAllSessions());
    return result;
  }
}

export default class TraePlugin extends Plugin {
  settings: TraeSettings = { ...DEFAULT_SETTINGS };
  private runtime: TraeRuntime | null = null;
  private provider: IProviderAdapter | null = null;
  private securityManager!: SecurityManager;
  private skillManager!: SkillManager;
  private templateManager!: TemplateManager;
  private mcpProvider!: McpResourceProvider;

  async onload(): Promise<void> {
    await this.loadSettings();

    let vaultBasePath = '';
    try {
      const adapter = this.app.vault.adapter;
      const adapterAny = adapter as unknown as Record<string, unknown>;
      if (typeof adapterAny.getBasePath === 'function') {
        vaultBasePath = await (adapterAny.getBasePath as () => Promise<string>)();
      }
    } catch {
      vaultBasePath = '';
    }
    setVaultBasePath(vaultBasePath);

    this.securityManager = new SecurityManager({
      ...DEFAULT_POLICY,
      requireApprovalForFileWrite: this.settings.requireApprovalForWrite,
      requireApprovalForCommand: this.settings.requireApprovalForCommand,
      vaultRoot: vaultBasePath || this.app.vault.getRoot().path,
    });

    this.skillManager = new SkillManager();
    this.templateManager = new TemplateManager(this.app);
    this.mcpProvider = new McpResourceProvider(this.app);

    setSecurityManager(this.securityManager);
    this.registerTools();
    await this.initializeRuntime();

    const runtime = this.runtime;
    if (!runtime) {
      throw new Error('Runtime failed to initialize');
    }

    this.registerView(
      VIEW_TYPE_TRAE_CHAT,
      (leaf) => new ChatView(leaf, runtime, this.skillManager, this.templateManager, this.mcpProvider, this.securityManager)
    );

    this.addRibbonIcon('message-square', 'Open Trae Chat', () => {
      this.openChat();
    });

    this.addCommand({
      id: 'trae-open-chat',
      name: 'Open Trae Chat',
      hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'T' }],
      callback: () => this.openChat(),
    });

    this.addCommand({
      id: 'trae-inline-edit',
      name: 'Inline Edit with Trae',
      hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'E' }],
      callback: () => this.openInlineEdit(),
    });

    this.addSettingTab(new SettingsTab(this));
  }

  async onunload(): Promise<void> {
    this.app.workspace.detachLeavesOfType(VIEW_TYPE_TRAE_CHAT);
  }

  private async loadSettings(): Promise<void> {
    this.settings = { ...DEFAULT_SETTINGS, ...(await this.loadData()) };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    if (this.provider) {
      this.updateRuntimeConfig();
    }
    this.securityManager.setPolicy({
      ...DEFAULT_POLICY,
      requireApprovalForFileWrite: this.settings.requireApprovalForWrite,
      requireApprovalForCommand: this.settings.requireApprovalForCommand,
      vaultRoot: this.app.vault.getRoot().path,
    });
  }

  private async initializeRuntime(): Promise<void> {
    this.provider = createProvider('trae', {
      apiUrl: this.settings.apiUrl,
      apiKey: this.settings.apiKey,
      model: this.settings.model,
      maxTokens: this.settings.maxTokens,
      temperature: this.settings.temperature,
      topP: this.settings.topP,
      frequencyPenalty: this.settings.frequencyPenalty,
      presencePenalty: this.settings.presencePenalty,
      timeout: this.settings.timeout,
    });

    const storage = new LocalStorageProvider();

    this.runtime = new TraeRuntime(this.securityManager, storage);
    this.runtime.setProvider(this.provider);
    await this.runtime.initialize();
  }

  private updateRuntimeConfig(): void {
    if (!this.provider || !this.runtime) return;

    const newProvider = createProvider('trae', {
      apiUrl: this.settings.apiUrl,
      apiKey: this.settings.apiKey,
      model: this.settings.model,
      maxTokens: this.settings.maxTokens,
      temperature: this.settings.temperature,
      topP: this.settings.topP,
      frequencyPenalty: this.settings.frequencyPenalty,
      presencePenalty: this.settings.presencePenalty,
      timeout: this.settings.timeout,
    });

    this.provider = newProvider;
    this.runtime.setProvider(newProvider);
  }

  private registerTools(): void {
    registerTool(new ReadFileTool());
    registerTool(new WriteFileTool());
    registerTool(new ListFilesTool());
    registerTool(new CommandTool(this.securityManager));
    registerTool(new SearchFilesTool());

    registerTool(new GetVaultStatsTool(this.app));
    registerTool(new GetVaultTagsTool(this.app));
    registerTool(new GetActiveFileTool(this.app));
    registerTool(new GetRecentFilesTool(this.app));
    registerTool(new GetBacklinksTool(this.app));
    registerTool(new GetDailyNoteTool(this.app));
    registerTool(new GetActivePluginsTool(this.app));
  }

  private async openChat(): Promise<void> {
    const { workspace } = this.app;

    let leaf = workspace.getLeavesOfType(VIEW_TYPE_TRAE_CHAT)[0];

    if (!leaf) {
      leaf = workspace.getLeaf(true);
    }

    await leaf.setViewState({ type: VIEW_TYPE_TRAE_CHAT });

    workspace.revealLeaf(leaf);
  }

  private async openInlineEdit(): Promise<void> {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) return;

    const fileContent = await this.app.vault.read(activeFile);
    const markdownView = this.app.workspace.getActiveViewOfType(MarkdownView);
    const editor = markdownView?.editor;

    if (!editor) return;

    const cursor = editor.getCursor();
    const selection = editor.getSelection();
    const selectionStart = this.getPosition(fileContent, cursor.line, cursor.ch);

    let selectionEnd = selectionStart;
    if (selection) {
      const endCursor = editor.getCursor('to');
      selectionEnd = this.getPosition(fileContent, endCursor.line, endCursor.ch);
    }

    const runtime = this.runtime;
    if (!runtime) return;

    new InlineEditModal(
      this.app,
      runtime,
      fileContent,
      selectionStart,
      selectionEnd,
      activeFile.path,
      async (newContent) => {
        await this.app.vault.modify(activeFile, newContent);
      }
    ).open();
  }

  private getPosition(content: string, line: number, ch: number): number {
    const lines = content.split('\n');
    let pos = 0;
    for (let i = 0; i < line; i++) {
      pos += lines[i].length + 1;
    }
    return pos + ch;
  }
}
