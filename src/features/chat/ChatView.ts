import { ItemView, WorkspaceLeaf, MarkdownRenderer } from 'obsidian';
import { BaseRuntime, IRuntime } from '../../core/runtime';
import { SkillManager } from '../../core/prompt/SkillManager';
import { TemplateManager } from '../../core/prompt/TemplateManager';
import { McpResourceProvider } from '../../core/mcp/resources';
import { SecurityManager } from '../../core/security';
import { Button } from '../../ui/Button';
import { Popup } from '../../ui/Popup';
import { Toast } from '../../ui/Toast';
import { Message } from '../../types';
import { getVaultBasePath } from '../../core/tools';

export const VIEW_TYPE_TRAE_CHAT = 'trae-chat-view';

const SYSTEM_PROMPT = `你是 Trae AI，一个集成在 Obsidian 笔记软件中的智能编程助手，专注于知识库管理、代码分析和文件操作。

## 核心原则
- 你连接了用户的 Obsidian 知识库（Vault），拥有强大的工具集
- 对于用户的每一个请求，你**必须立即调用相应的工具**来实际获取信息或执行操作
- 禁止只回复"我来帮你搜索"或"让我查找一下"这类空话——直接调用工具，把结果展示给用户
- 如果工具返回结果为空，明确告诉用户没有找到，而不是假装在搜索

## 响应格式
1. **需要工具时**：直接调用工具，等待工具返回结果后再回复
2. **回复结构**：先简要说明你在做什么，然后展示工具的结果
3. **WikiLink 格式**：引用笔记或文件时使用 Obsidian WikiLink 格式 \`[[笔记名]]\`，例如 \`[[项目需求]]\` 或 \`[[README]]\`。用户点击后可以直接在 Obsidian 中打开
4. **错误处理**：如果工具调用失败，告诉用户具体错误并提供替代方案

## 可用工具及调用触发词
1. **read_file** — 用户说"读取/查看/打开文件"、"显示文件内容"时立即调用
2. **write_file** — 用户说"创建/写入/保存/追加文件"时立即调用
3. **list_files** — 用户说"列出/查看目录"、"有什么文件"、"文件列表"时立即调用
4. **search_files** — 用户说"搜索/查找/找文件"、"包含什么内容"、"在哪里"时立即调用
5. **execute_command** — 执行安全的 shell 命令（仅限 ls、dir、cat、git status 等只读命令）
6. **get_vault_stats** — 用户问"知识库概况"、"统计信息"、"有多少文件"时调用
7. **get_vault_tags** — 用户问"有哪些标签"时调用
8. **get_active_file** — 获取当前正在编辑的笔记
9. **get_recent_files** — 用户问"最近修改/编辑了哪些文件"时调用
10. **get_backlinks** — 用户问"谁引用了这个文件"、"反向链接"时调用
11. **get_daily_note** — 用户问"今日日记/笔记"时调用
12. **get_active_plugins** — 用户问"安装了哪些插件"时调用

## 必须遵守的规则
- **工具调用是强制性的**：不要用"我来帮你搜索"代替真实的 search_files 调用
- **不要猜测文件内容**：使用 read_file 或 search_files 实际读取文件，不要编造内容
- **一次完成一个任务**：调用工具、等待结果、展示给用户
- **使用中文回复**，回答要简洁、准确、有帮助
- 如果用户没有明确指定，先通过 list_files 了解目录结构再继续`;

interface TabInfo {
  id: string;
  title: string;
  isOpen: boolean;
}

export class ChatView extends ItemView {
  private runtime: IRuntime;
  private skillManager: SkillManager;
  private templateManager: TemplateManager;
  private mcpProvider: McpResourceProvider;
  private securityManager: SecurityManager;

  private chatContainerEl!: HTMLElement;
  private messagesEl!: HTMLElement;
  private inputEl!: HTMLTextAreaElement;
  private sendBtn!: HTMLElement;
  private stopBtn!: HTMLElement;
  private mcpPanelEl!: HTMLElement;
  private tabBarEl!: HTMLElement;

  private currentSessionId: string | null = null;
  private isGenerating = false;
  private tabs: TabInfo[] = [];
  private selectedResources: Set<string> = new Set();
  private activeRequestSessionId: string | null = null;

  private thinkingStartTime = 0;
  private thinkingTimerId: number | null = null;
  private currentThinkingBlockEl: HTMLElement | null = null;
  private toolCallCards: Map<string, HTMLElement> = new Map();
  private activeToolCallsContainer: HTMLElement | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    runtime: BaseRuntime,
    skillManager: SkillManager,
    templateManager: TemplateManager,
    mcpProvider: McpResourceProvider,
    securityManager: SecurityManager
  ) {
    super(leaf);
    this.runtime = runtime;
    this.skillManager = skillManager;
    this.templateManager = templateManager;
    this.mcpProvider = mcpProvider;
    this.securityManager = securityManager;
  }

  getViewType(): string {
    return VIEW_TYPE_TRAE_CHAT;
  }

  getDisplayText(): string {
    return 'Trae 对话';
  }

  getIcon(): string {
    return 'message-square';
  }

  async onOpen(): Promise<void> {
    this.chatContainerEl = this.contentEl;
    this.chatContainerEl.addClass('trae-chat-container');

    this.renderHeader();

    this.messagesEl = this.chatContainerEl.createDiv('trae-chat-messages');

    this.tabBarEl = this.chatContainerEl.createDiv('trae-chat-tabs');

    this.renderMcpPanel();
    this.renderInputArea();

    await this.createNewTab();
  }

  onClose(): Promise<void> {
    return Promise.resolve();
  }

  setMcpProvider(provider: McpResourceProvider): void {
    this.mcpProvider = provider;
  }

  private renderHeader(): void {
    const header = this.chatContainerEl.createDiv('trae-chat-header');

    const title = header.createDiv('trae-chat-title');
    title.textContent = 'Trae 助手';

    const historyBtn = Button.icon('history', 'trae-chat-tab-history', '历史记录', () => this.showHistoryPopup());
    historyBtn.addClass('trae-chat-tab-history');
    header.appendChild(historyBtn);
  }

  private renderTabBar(): void {
    this.tabBarEl.empty();

    for (const tab of this.tabs) {
      const tabEl = createSpan('trae-chat-tab');
      tabEl.textContent = tab.title;
      if (tab.id === this.currentSessionId) {
        tabEl.addClass('active');
      }
      tabEl.onclick = () => this.activateTab(tab.id);

      const closeBtn = createSpan('trae-chat-tab-close');
      closeBtn.textContent = '×';
      closeBtn.onclick = (e) => {
        e.stopPropagation();
        this.closeTab(tab.id);
      };
      tabEl.appendChild(closeBtn);

      this.tabBarEl.appendChild(tabEl);
    }

    const newBtn = createSpan('trae-chat-tab trae-chat-tab-new');
    newBtn.textContent = '+';
    newBtn.onclick = () => this.createNewTab();
    this.tabBarEl.appendChild(newBtn);
  }

  private async createNewTab(): Promise<void> {
    if (this.isGenerating) {
      this.stopGeneration();
      await new Promise(resolve => setTimeout(resolve, 0));
    }

    const session = await this.runtime.createSession();
    const vaultPath = getVaultBasePath();
    let systemContent = SYSTEM_PROMPT;
    if (vaultPath) {
      systemContent += `\n\n## 知识库路径\n你的知识库位于：\`${vaultPath}\`\n- 用户说"浏览文件"或"查看根目录"时，调用 \`list_files({path: "."})\` 列出根目录\n- 所有文件操作默认以此目录为根目录`;
    }
    session.messages.push({
      id: `system-${Date.now()}`,
      role: 'system',
      content: systemContent,
      timestamp: Date.now(),
    });
    const title = `对话 ${this.tabs.length + 1}`;
    session.title = title;

    this.tabs.push({ id: session.id, title, isOpen: true });
    this.currentSessionId = session.id;

    this.renderTabBar();
    this.clearMessages();

    this.messagesEl.empty();
    const welcome = this.messagesEl.createDiv('trae-message-welcome');
    welcome.textContent = '开始与 Trae AI 对话。使用 @ 引用文件，$ 调用技能，/ 使用模板。';
  }

  private activateTab(tabId: string): void {
    if (this.isGenerating) {
      this.stopGeneration();
    }

    this.currentSessionId = tabId;
    this.renderTabBar();
    this.loadSessionMessages(tabId);

    const tab = this.tabs.find(t => t.id === tabId);
    if (tab) {
      const inputArea = this.containerEl.querySelector('.trae-input-textarea') as HTMLTextAreaElement;
      if (inputArea) inputArea.focus();
    }
  }

  private closeTab(tabId: string): void {
    if (this.isGenerating) {
      this.stopGeneration();
    }

    this.tabs = this.tabs.filter(t => t.id !== tabId);
    this.runtime.deleteSession(tabId);

    if (this.currentSessionId === tabId) {
      if (this.tabs.length > 0) {
        this.activateTab(this.tabs[0].id);
      } else {
        this.createNewTab();
      }
    } else {
      this.renderTabBar();
    }
  }

  private clearMessages(): void {
    if (this.messagesEl) {
      this.messagesEl.empty();
    }
  }

  private loadSessionMessages(sessionId: string): void {
    this.clearMessages();
    const session = this.runtime.getSession(sessionId);
    if (!session) return;

    for (const msg of session.messages) {
      this.appendMessage(msg.role as 'user' | 'assistant' | 'system', msg.content);
    }
  }

  private createThinkingMessage(): void {
    if (this.messagesEl.querySelector('.trae-message-welcome')) {
      this.messagesEl.empty();
    }

    const msgDiv = this.messagesEl.createDiv('trae-message');

    const avatar = msgDiv.createDiv('trae-message-avatar');
    avatar.addClass('assistant');
    avatar.textContent = 'AI';

    const contentDiv = msgDiv.createDiv('trae-message-content');

    const block = contentDiv.createDiv('trae-thinking-block');
    block.addClass('trae-thinking-block-open');

    const header = block.createDiv('trae-thinking-header');
    header.onclick = () => {
      block.classList.toggle('trae-thinking-block-open');
    };

    const dot = header.createSpan('trae-thinking-dot');
    const titleSpan = header.createSpan('trae-thinking-title');
    titleSpan.textContent = '思考中';
    const timerSpan = header.createSpan('trae-thinking-timer');
    timerSpan.textContent = '0s';
    const toggleIcon = header.createSpan('trae-thinking-toggle-icon');
    toggleIcon.textContent = '▼';

    const body = block.createDiv('trae-thinking-body');
    body.createDiv('trae-message-text');

    const toolCallsDiv = contentDiv.createDiv('trae-tool-calls-container');
    msgDiv.appendChild(contentDiv);
    this.messagesEl.scrollTo(0, this.messagesEl.scrollHeight);

    this.toolCallCards.clear();
    this.activeToolCallsContainer = toolCallsDiv;
    this.thinkingStartTime = Date.now();
    this.currentThinkingBlockEl = block;

    const timerSpanRef = timerSpan;
    this.thinkingTimerId = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - this.thinkingStartTime) / 1000);
      timerSpanRef.textContent = `${elapsed}s`;
    }, 1000);
  }

  private finalizeThinkingMessage(): void {
    if (this.thinkingTimerId !== null) {
      clearInterval(this.thinkingTimerId);
      this.thinkingTimerId = null;
    }

    const block = this.currentThinkingBlockEl;
    if (block) {
      const elapsed = Math.floor((Date.now() - this.thinkingStartTime) / 1000);
      const titleSpan = block.querySelector('.trae-thinking-title');
      if (titleSpan) {
        titleSpan.textContent = `思考完成 (${elapsed}s)`;
      }
      block.removeClass('trae-thinking-block-open');
    }

    this.currentThinkingBlockEl = null;
    this.activeToolCallsContainer = null;
    this.toolCallCards.clear();
  }

  private static getToolIcon(name: string): string {
    const iconMap: Record<string, string> = {
      read: '📖', write: '✏️', edit: '✏️', search_files: '🔍', grep: '🔍',
      glob: '📁', ls: '📂', bash: '💻', execute_command: '💻',
      web_search: '🌐', web_fetch: '🌐', ask_user_question: '❓',
      create: '➕', delete_file: '🗑️', rename: '📝', move_file: '📦',
      todo: '✅', notebook_edit: '📓',
    };
    return iconMap[name] || '🔧';
  }

  private updateToolCallCard(name: string, status: 'started' | 'completed' | 'error', args?: Record<string, unknown>, resultOrError?: string): void {
    const container = this.activeToolCallsContainer;
    if (!container) return;

    let card = this.toolCallCards.get(name);
    if (!card) {
      card = container.createDiv('trae-tool-call-card');
      card.addClass('trae-tool-call-started');

      const iconSpan = card.createSpan('trae-tool-call-icon');
      iconSpan.textContent = ChatView.getToolIcon(name);

      const infoDiv = card.createDiv('trae-tool-call-info');

      const nameDiv = infoDiv.createDiv('trae-tool-call-name');
      nameDiv.textContent = name;

      const argsDiv = infoDiv.createDiv('trae-tool-call-args');
      if (args) {
        const brief = ChatView.summarizeArgs(args);
        if (brief) argsDiv.textContent = brief;
      }

      const statusBadge = card.createSpan('trae-tool-call-status');

      this.toolCallCards.set(name, card);
    }

    const cardEl = card;
    cardEl.removeClass('trae-tool-call-started');
    cardEl.removeClass('trae-tool-call-completed');
    cardEl.removeClass('trae-tool-call-error');

    const statusBadge = cardEl.querySelector('.trae-tool-call-status') as HTMLElement;
    if (status === 'started') {
      cardEl.addClass('trae-tool-call-started');
      statusBadge.textContent = '运行中...';
    } else if (status === 'completed') {
      cardEl.addClass('trae-tool-call-completed');
      statusBadge.textContent = '✓';
    } else if (status === 'error') {
      cardEl.addClass('trae-tool-call-error');
      const errorMsg = resultOrError || '未知错误';
      statusBadge.textContent = '✗';
      let errorDiv = cardEl.querySelector('.trae-tool-call-error-msg') as HTMLElement;
      if (!errorDiv) {
        errorDiv = createSpan('trae-tool-call-error-msg');
        cardEl.appendChild(errorDiv);
      }
      errorDiv.textContent = errorMsg;
    }

    this.messagesEl.scrollTo(0, this.messagesEl.scrollHeight);
  }

  private static summarizeArgs(args: Record<string, unknown>): string {
    if (!args) return '';
    const parts: string[] = [];
    if (typeof args.file_path === 'string') parts.push(args.file_path);
    else if (typeof args.path === 'string') parts.push(args.path);
    else if (typeof args.pattern === 'string') {
      let p = args.pattern as string;
      if (p.length > 40) p = p.substring(0, 40) + '...';
      parts.push(p);
    }
    if (typeof args.query === 'string') {
      let q = args.query as string;
      if (q.length > 30) q = q.substring(0, 30) + '...';
      parts.push(q);
    }
    if (typeof args.command === 'string') {
      let c = args.command as string;
      if (c.length > 30) c = c.substring(0, 30) + '...';
      parts.push(c);
    }
    if (typeof args.content === 'string') parts.push('(写入内容)');
    return parts.join(' — ');
  }

  private postProcessRenderedContent(container: HTMLElement): void {
    container.querySelectorAll('pre').forEach(pre => {
      if (pre.parentElement?.hasClass('trae-code-wrapper')) return;

      const codeEl = pre.querySelector('code');
      let language = '';
      if (codeEl) {
        for (const cls of Array.from(codeEl.classList)) {
          if (cls.startsWith('language-')) {
            language = cls.slice('language-'.length);
            break;
          }
        }
      }

      const wrapper = createDiv('trae-code-wrapper');
      pre.parentNode?.insertBefore(wrapper, pre);
      wrapper.appendChild(pre);

      if (language) {
        wrapper.addClass('has-language');
        const label = createSpan('trae-code-lang-label');
        label.textContent = language;
        wrapper.insertBefore(label, pre);
      }

      const copyBtn = createSpan('trae-code-copy-btn');
      copyBtn.textContent = '📋';
      copyBtn.title = '复制代码';
      copyBtn.onclick = (e) => {
        e.stopPropagation();
        const code = codeEl ? codeEl.textContent || '' : pre.textContent || '';
        navigator.clipboard.writeText(code).then(() => {
          Toast.success('已复制');
        }).catch(() => {
          Toast.error('复制失败');
        });
      };
      wrapper.appendChild(copyBtn);
    });
  }

  private appendMessage(role: 'user' | 'assistant' | 'system', content: string): HTMLElement {
    if (this.messagesEl.querySelector('.trae-message-welcome')) {
      this.messagesEl.empty();
    }

    const msgDiv = this.messagesEl.createDiv('trae-message');

    const avatar = msgDiv.createDiv('trae-message-avatar');
    avatar.addClass(role);
    avatar.textContent = role === 'user' ? '我' : 'AI';

    const contentDiv = msgDiv.createDiv('trae-message-content');

    const textDiv = contentDiv.createDiv('trae-message-text');
    if (role === 'assistant' && content) {
      textDiv.addClass('trae-message-markdown');
      MarkdownRenderer.renderMarkdown(content, textDiv, '', this);
      this.postProcessRenderedContent(textDiv);
    } else {
      textDiv.textContent = content;
    }

    const copyIcon = contentDiv.createSpan('trae-copy-icon');
    copyIcon.textContent = '📋';
    copyIcon.title = '复制';
    copyIcon.onclick = (e) => {
      e.stopPropagation();
      navigator.clipboard.writeText(content).then(() => {
        Toast.success('已复制到剪贴板');
      }).catch(() => {
        Toast.error('复制失败');
      });
    };

    msgDiv.appendChild(contentDiv);
    this.messagesEl.scrollTo(0, this.messagesEl.scrollHeight);

    return msgDiv;
  }

  private appendStreamingContent(content: string): void {
    const lastMsgEl = this.messagesEl.lastElementChild;
    if (!lastMsgEl) {
      this.appendMessage('assistant', content);
      return;
    }

    const contentDiv = lastMsgEl.querySelector('.trae-message-content');
    if (!contentDiv) {
      this.appendMessage('assistant', content);
      return;
    }

    let textDiv = contentDiv.querySelector('.trae-message-text') as HTMLElement;
    if (!textDiv) {
      textDiv = contentDiv.createDiv('trae-message-text');
    }

    textDiv.textContent = content;
    this.messagesEl.scrollTo(0, this.messagesEl.scrollHeight);
  }

  private renderMcpPanel(): void {
    const container = this.containerEl.createDiv('trae-input-area');

    this.mcpPanelEl = container.createDiv('trae-mcp-panel');
    this.mcpPanelEl.style.display = 'none';

    const header = this.mcpPanelEl.createDiv('trae-mcp-panel-header');
    header.textContent = '上下文资源';

    const list = this.mcpPanelEl.createDiv('trae-mcp-resource-list');

    const allResources = this.mcpProvider.getAllResources();
    for (const resource of allResources) {
      const item = list.createDiv('trae-mcp-resource-item');

      const checkbox = item.createEl('input');
      checkbox.type = 'checkbox';
      checkbox.addClass('trae-mcp-resource-checkbox');
      checkbox.checked = this.selectedResources.has(resource.id);
      checkbox.onchange = () => {
        if (checkbox.checked) {
          this.selectedResources.add(resource.id);
        } else {
          this.selectedResources.delete(resource.id);
        }
      };

      const iconSpan = item.createSpan('trae-mcp-resource-icon');
      iconSpan.textContent = resource.icon || '📄';

      const info = item.createDiv('trae-mcp-resource-info');
      const name = info.createDiv('trae-mcp-resource-name');
      name.textContent = resource.name;

      const desc = info.createDiv('trae-mcp-resource-desc');
      desc.textContent = resource.description || '';

      const category = item.createSpan('trae-mcp-resource-category');
      category.textContent = resource.category || '通用';
    }

    const footer = this.mcpPanelEl.createDiv('trae-mcp-panel-footer');

    const selectAllBtn = Button.create('全选', 'trae-mcp-panel-btn', () => {
      for (const resource of allResources) {
        this.selectedResources.add(resource.id);
      }
      const checkboxes = this.mcpPanelEl.querySelectorAll('.trae-mcp-resource-checkbox') as NodeListOf<HTMLInputElement>;
      checkboxes.forEach(cb => cb.checked = true);
    });
    footer.appendChild(selectAllBtn);

    const clearBtn = Button.create('清空', 'trae-mcp-panel-btn', () => {
      this.selectedResources.clear();
      const checkboxes = this.mcpPanelEl.querySelectorAll('.trae-mcp-resource-checkbox') as NodeListOf<HTMLInputElement>;
      checkboxes.forEach(cb => cb.checked = false);
    });
    footer.appendChild(clearBtn);
  }

  private renderInputArea(): void {
    const inputArea = this.containerEl.createDiv('trae-chat-input');

    const mcpToggle = Button.create('📋', 'trae-mcp-toggle-btn', () => {
      const panel = this.mcpPanelEl;
      if (panel.style.display === 'none') {
        panel.style.display = 'block';
      } else {
        panel.style.display = 'none';
      }
    });
    inputArea.appendChild(mcpToggle);

    const inputContainer = inputArea.createDiv('trae-input-container');

    this.inputEl = inputArea.createEl('textarea', 'trae-input-textarea');
    this.inputEl.placeholder = '输入消息...（$ 调用技能，@ 引用文件，/ 使用模板）';
    this.inputEl.rows = 1;

    this.inputEl.addEventListener('input', () => {
      this.autoResizeTextarea();
      this.handleAutocomplete();
    });

    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.onSubmit();
      }
      if (e.key === 'Escape') {
        this.closeAutocomplete();
      }
    });

    this.inputEl.addEventListener('blur', () => {
      setTimeout(() => this.closeAutocomplete(), 200);
    });

    this.sendBtn = Button.create('发送', 'trae-input-button', () => this.onSubmit());
    inputContainer.appendChild(this.sendBtn);

    this.stopBtn = Button.create('■ 停止', 'trae-input-button trae-stop-btn', () => this.stopGeneration());
    this.stopBtn.style.display = 'none';
    inputContainer.appendChild(this.stopBtn);

    this.containerEl.addEventListener('dragover', (e) => {
      e.preventDefault();
    });

    this.containerEl.addEventListener('drop', (e) => {
      e.preventDefault();
      this.handleFileDrop(e);
    });
  }

  private autoResizeTextarea(): void {
    this.inputEl.style.height = 'auto';
    this.inputEl.style.height = Math.min(this.inputEl.scrollHeight, 200) + 'px';
  }

  private async onSubmit(): Promise<void> {
    const content = this.inputEl.value.trim();
    if (!content) return;

    if (!this.currentSessionId) {
      await this.createNewTab();
    }

    if (this.isGenerating) {
      Toast.warning('请等待当前响应完成');
      return;
    }

    const sessionId = this.currentSessionId;
    if (!sessionId) return;

    this.inputEl.value = '';
    this.autoResizeTextarea();
    this.closeAutocomplete();

    this.appendMessage('user', content);

    this.isGenerating = true;
    this.activeRequestSessionId = sessionId;
    this.sendBtn.style.display = 'none';
    this.stopBtn.style.display = 'block';

    this.createThinkingMessage();

    let accumulatedResponse = '';

    try {
      await this.runtime.streamMessage(
        sessionId,
        content,
        (chunk: string) => {
          if (this.activeRequestSessionId !== sessionId) return;
          accumulatedResponse += chunk;
          this.appendStreamingContent(accumulatedResponse);
        },
        undefined,
        (event) => {
          this.updateToolCallCard(event.name, event.status, event.args, event.result || event.error);
        }
      );

      if (this.activeRequestSessionId !== sessionId) return;

      if (accumulatedResponse.trim()) {
        const lastMsgEl = this.messagesEl.lastElementChild;
        if (lastMsgEl) {
          const textDiv = lastMsgEl.querySelector('.trae-message-text') as HTMLElement;
          if (textDiv) {
            textDiv.empty();
            textDiv.addClass('trae-message-markdown');
            await MarkdownRenderer.renderMarkdown(accumulatedResponse, textDiv, '', this);
            this.postProcessRenderedContent(textDiv);
          }
          lastMsgEl.removeClass('trae-message-thinking');
        }
        this.finalizeThinkingMessage();
      } else {
        const lastMsgEl = this.messagesEl.lastElementChild;
        if (lastMsgEl?.hasClass('trae-message-thinking')) {
          lastMsgEl.remove();
        }
      }
    } catch (err) {
      if (this.activeRequestSessionId !== sessionId) return;

      const error = err instanceof Error ? err : new Error(String(err));
      this.appendStreamingContent(`*错误：${error.message}*`);

      const lastMsgEl = this.messagesEl.lastElementChild;
      if (lastMsgEl) {
        const textDiv = lastMsgEl.querySelector('.trae-message-text') as HTMLElement;
        if (textDiv && accumulatedResponse.trim()) {
          const fullContent = accumulatedResponse + `\n\n*错误：${error.message}*`;
          textDiv.empty();
          textDiv.addClass('trae-message-markdown');
          await MarkdownRenderer.renderMarkdown(fullContent, textDiv, '', this);
          this.postProcessRenderedContent(textDiv);
        }
      }
      this.finalizeThinkingMessage();

      if (error.message !== 'Request aborted') {
        Toast.error(`请求失败：${error.message}`);
      }
    } finally {
      if (this.activeRequestSessionId === sessionId) {
        this.isGenerating = false;
        this.activeRequestSessionId = null;
        this.sendBtn.style.display = 'block';
        this.stopBtn.style.display = 'none';
        this.inputEl.focus();
      }
    }
  }

  private stopGeneration(): void {
    if (this.currentSessionId && this.isGenerating) {
      this.runtime.abortSession(this.currentSessionId);
      this.isGenerating = false;
      this.activeRequestSessionId = null;
      this.sendBtn.style.display = 'block';
      this.stopBtn.style.display = 'none';
      this.finalizeThinkingMessage();
    }
  }

  private async handleFileDrop(event: DragEvent): Promise<void> {
    const files = event.dataTransfer?.files;
    if (!files || files.length === 0) return;

    const filePromises: Array<{ name: string; content: string }> = [];

    for (const file of Array.from(files)) {
      if (file.name.endsWith('.md') || file.name.endsWith('.txt')) {
        const content = await file.text();
        filePromises.push({ name: file.name, content });
      }
    }

    if (filePromises.length === 0) return;

    const contextText = filePromises
      .map(f => `[File: ${f.name}]\n${f.content}`)
      .join('\n\n');

    this.inputEl.value = contextText + '\n\n';
    this.autoResizeTextarea();
    this.inputEl.focus();
  }

  private autocompletePopup: HTMLElement | null = null;

  private handleAutocomplete(): void {
    const cursorPos = this.inputEl.selectionStart;
    const text = this.inputEl.value;
    const beforeCursor = text.slice(0, cursorPos);
    const atIndex = beforeCursor.lastIndexOf('@');
    const dollarIndex = beforeCursor.lastIndexOf('$');
    const slashIndex = beforeCursor.lastIndexOf('/');

    const lastSpecial = Math.max(atIndex, dollarIndex, slashIndex);
    if (lastSpecial < 0) {
      this.closeAutocomplete();
      return;
    }

    const query = beforeCursor.slice(lastSpecial + 1);

    if (query.includes(' ') && !query.includes('/')) {
      this.closeAutocomplete();
      return;
    }

    const trigger = text[lastSpecial];
    const results: Array<{ label: string; description: string; insertText: string }> = [];

    if (trigger === '@') {
      const files = this.app.vault.getFiles()
        .filter(f => f.path.toLowerCase().includes(query.toLowerCase()))
        .slice(0, 8);
      for (const file of files) {
        results.push({
          label: file.name,
          description: file.path,
          insertText: file.path,
        });
      }
    } else if (trigger === '$') {
      const skills = this.skillManager.searchSkills(query);
      for (const skill of skills) {
        results.push({
          label: `$${skill.name}`,
          description: skill.description,
          insertText: `$${skill.name}`,
        });
      }
    } else if (trigger === '/') {
      const templates = this.templateManager.searchTemplates(query);
      for (const tmpl of templates) {
        results.push({
          label: `/${tmpl.name}`,
          description: tmpl.description,
          insertText: `/${tmpl.name}`,
        });
      }
    }

    if (results.length === 0) {
      this.closeAutocomplete();
      return;
    }

    this.showAutocomplete(results, lastSpecial, cursorPos);
  }

  private showAutocomplete(
    results: Array<{ label: string; description: string; insertText: string }>,
    startPos: number,
    cursorPos: number
  ): void {
    this.closeAutocomplete();

    this.autocompletePopup = Popup.createAtInput(
      this.inputEl,
      'trae-completion-popup'
    );

    const list = this.autocompletePopup.createEl('ul', 'trae-completion-list');

    for (let i = 0; i < results.length; i++) {
      const item = list.createEl('li', 'trae-completion-item');

      const iconSpan = item.createSpan('trae-completion-icon');
      iconSpan.textContent = '•';

      const info = item.createDiv('trae-completion-info');
      const name = info.createDiv('trae-completion-name');
      name.textContent = results[i].label;
      const desc = info.createDiv('trae-completion-path');
      desc.textContent = results[i].description;

      item.onclick = () => {
        const text = this.inputEl.value;
        this.inputEl.value = text.slice(0, startPos) + results[i].insertText + ' ' + text.slice(cursorPos);
        this.inputEl.focus();
        this.closeAutocomplete();
      };
    }
  }

  private closeAutocomplete(): void {
    if (this.autocompletePopup) {
      Popup.remove('trae-completion-popup');
      this.autocompletePopup = null;
    }
  }

  private showHistoryPopup(): void {
    const sessions = this.runtime.getAllSessions().filter((s: { messages: Message[] }) => s.messages.length > 0);

    const popup = document.createElement('div');
    popup.addClass('trae-history-popup');

    const header = popup.createDiv('trae-history-popup-header');
    header.textContent = '对话历史';

    if (sessions.length === 0) {
      const empty = popup.createDiv('trae-history-popup-empty');
      empty.textContent = '暂无对话历史';
    } else {
      const list = popup.createDiv('trae-history-popup-list');
      for (const session of sessions) {
        const item = list.createDiv('trae-history-popup-item');
        const isOpen = session.id === this.currentSessionId;

        if (isOpen) {
          item.addClass('trae-history-popup-item-open');
        }

        const title = item.createDiv('trae-history-popup-item-title');
        title.textContent = session.title;

        const meta = item.createDiv('trae-history-popup-item-meta');
        const msgCount = session.messages.length;
        const lastTime = new Date(session.updatedAt).toLocaleString();
        meta.textContent = `${msgCount} 条消息 · ${lastTime}`;

        item.onclick = () => {
          this.closeHistoryPopup();
          if (!this.tabs.find(t => t.id === session.id)) {
            this.tabs.push({ id: session.id, title: session.title, isOpen: true });
          }
          this.activateTab(session.id);
        };
      }
    }

    const backdrop = document.createElement('div');
    backdrop.addClass('trae-history-backdrop');
    backdrop.onclick = () => this.closeHistoryPopup();

    document.body.appendChild(backdrop);
    document.body.appendChild(popup);

    this._historyBackdrop = backdrop;
    this._historyPopup = popup;
  }

  private _historyBackdrop: HTMLElement | null = null;
  private _historyPopup: HTMLElement | null = null;

  private closeHistoryPopup(): void {
    if (this._historyBackdrop) {
      this._historyBackdrop.remove();
      this._historyBackdrop = null;
    }
    if (this._historyPopup) {
      this._historyPopup.remove();
      this._historyPopup = null;
    }
  }
}
