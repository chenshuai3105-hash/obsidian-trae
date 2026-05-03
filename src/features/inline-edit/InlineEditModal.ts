import { Modal, App } from 'obsidian';
import { IRuntime } from '../../core/runtime';
import { computeDiff, DiffLine } from '../../utils/diff';

export class InlineEditModal extends Modal {
  private runtime: IRuntime;
  private originalContent: string;
  private selectionStart: number;
  private selectionEnd: number;
  private filePath: string;
  private onComplete: (result: string) => void;
  private diffLines: DiffLine[] = [];
  private aiResult: string = '';

  constructor(
    app: App,
    runtime: IRuntime,
    content: string,
    selectionStart: number,
    selectionEnd: number,
    filePath: string,
    onComplete: (result: string) => void
  ) {
    super(app);
    this.runtime = runtime;
    this.originalContent = content;
    this.selectionStart = selectionStart;
    this.selectionEnd = selectionEnd;
    this.filePath = filePath;
    this.onComplete = onComplete;
  }

  onOpen(): void {
    this.initUI();
  }

  onClose(): void {
  }

  private initUI(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('trae-inline-edit-modal');

    contentEl.createEl('h2', { text: 'Trae 行内编辑' });

    const selectedText = this.originalContent.slice(
      this.selectionStart,
      this.selectionEnd
    );

    const preview = document.createElement('div');
    preview.addClass('trae-inline-edit-preview');

    const beforeText = document.createElement('span');
    beforeText.textContent = this.originalContent.slice(0, this.selectionStart);
    preview.appendChild(beforeText);

    const selectedSpan = document.createElement('span');
    selectedSpan.addClass('trae-inline-edit-selected');
    selectedSpan.textContent = selectedText;
    preview.appendChild(selectedSpan);

    const afterText = document.createElement('span');
    afterText.textContent = this.originalContent.slice(this.selectionEnd);
    preview.appendChild(afterText);

    contentEl.appendChild(preview);

    const promptInput = document.createElement('textarea');
    promptInput.addClass('trae-inline-edit-prompt');
    promptInput.placeholder = '你想让我对选中内容做什么？';
    promptInput.rows = 3;
    contentEl.appendChild(promptInput);

    promptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this.applyEdit(promptInput.value);
      }
    });

    const buttons = document.createElement('div');
    buttons.addClass('trae-inline-edit-buttons');

    const cancelBtn = document.createElement('button');
    cancelBtn.addClass('trae-button', 'trae-button-cancel');
    cancelBtn.textContent = '取消';
    cancelBtn.onclick = () => this.close();
    buttons.appendChild(cancelBtn);

    const applyBtn = document.createElement('button');
    applyBtn.addClass('trae-button', 'trae-button-apply');
    applyBtn.textContent = '应用';
    applyBtn.onclick = () => this.applyEdit(promptInput.value);
    buttons.appendChild(applyBtn);

    contentEl.appendChild(buttons);
  }

  private async applyEdit(prompt: string): Promise<void> {
    const selectedText = this.originalContent.slice(
      this.selectionStart,
      this.selectionEnd
    );

    const fullPrompt = `
      请编辑以下文本：

      "${selectedText}"

      指令：${prompt}

      文件路径：${this.filePath}

      请只返回编辑后的文本，不要包含完整的文件内容。
    `.trim();

    const thinking = document.createElement('div');
    thinking.addClass('trae-thinking');
    thinking.innerHTML = `
      <span class="trae-thinking-dot"></span>
      <span class="trae-thinking-dot"></span>
      <span class="trae-thinking-dot"></span>
      <span>正在生成编辑...</span>
    `;
    this.contentEl.appendChild(thinking);

    try {
      const session = await this.runtime.createSession('行内编辑');
      const result = await this.runtime.sendMessage(session.id, fullPrompt);

      thinking.remove();

      if (result) {
        this.aiResult = result.trim();
        this.diffLines = computeDiff(selectedText, this.aiResult);
        this.showDiffView();
      } else {
        this.close();
      }
    } catch {
      thinking.remove();
      this.close();
    }
  }

  private showDiffView(): void {
    const contentEl = this.contentEl;
    contentEl.empty();

    contentEl.createEl('h2', { text: '审查更改' });

    const stats = document.createElement('div');
    stats.addClass('trae-diff-line-header');

    const added = this.diffLines.filter(l => l.type === 'add').length;
    const removed = this.diffLines.filter(l => l.type === 'remove').length;
    const unchanged = this.diffLines.filter(l => l.type === 'equal').length;
    stats.textContent = `${added} 处新增, ${removed} 处删除, ${unchanged} 处不变`;
    contentEl.appendChild(stats);

    const diffContainer = document.createElement('div');
    diffContainer.addClass('trae-diff-container');

    for (const line of this.diffLines) {
      const lineEl = document.createElement('div');
      lineEl.addClass('trae-diff-line');

      if (line.type === 'add') {
        lineEl.addClass('trae-diff-line-added');
      } else if (line.type === 'remove') {
        lineEl.addClass('trae-diff-line-removed');
      }

      const lineNum = document.createElement('span');
      lineNum.addClass('trae-diff-line-number');
      if (line.type === 'add') {
        lineNum.textContent = String(line.newLineNum ?? '');
      } else if (line.type === 'remove') {
        lineNum.textContent = String(line.oldLineNum ?? '');
      } else {
        lineNum.textContent = String(line.oldLineNum ?? '');
      }
      lineEl.appendChild(lineNum);

      const prefix = document.createElement('span');
      prefix.addClass('trae-diff-line-prefix');
      prefix.textContent = line.type === 'add' ? '+' : line.type === 'remove' ? '−' : ' ';
      lineEl.appendChild(prefix);

      const content = document.createElement('span');
      content.addClass('trae-diff-line-content');
      content.textContent = line.content;
      lineEl.appendChild(content);

      diffContainer.appendChild(lineEl);
    }

    contentEl.appendChild(diffContainer);

    const buttons = document.createElement('div');
    buttons.addClass('trae-inline-edit-buttons');

    const rejectBtn = document.createElement('button');
    rejectBtn.addClass('trae-button', 'trae-button-reject');
    rejectBtn.textContent = '拒绝';
    rejectBtn.onclick = () => this.close();
    buttons.appendChild(rejectBtn);

    const acceptBtn = document.createElement('button');
    acceptBtn.addClass('trae-button', 'trae-button-accept');
    acceptBtn.textContent = '接受';
    acceptBtn.onclick = () => this.acceptChanges();
    buttons.appendChild(acceptBtn);

    contentEl.appendChild(buttons);
  }

  private acceptChanges(): void {
    const editedContent =
      this.originalContent.slice(0, this.selectionStart) +
      this.aiResult +
      this.originalContent.slice(this.selectionEnd);

    this.onComplete(editedContent);
    this.close();
  }
}
