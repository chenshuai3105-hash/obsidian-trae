import { App, TFile } from 'obsidian';

export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  prefix: string;
  template: string;
  category: string;
}

export interface TemplateCategory {
  id: string;
  name: string;
  icon: string;
}

export class TemplateManager {
  private app: App;
  private templates: PromptTemplate[] = [];
  private categories: TemplateCategory[] = [];

  constructor(app: App) {
    this.app = app;
    this.loadDefaultTemplates();
  }

  private loadDefaultTemplates(): void {
    this.categories = [
      { id: 'code', name: '代码', icon: '</>' },
      { id: 'writing', name: '写作', icon: '✍️' },
      { id: 'analysis', name: '分析', icon: '📊' },
      { id: 'learning', name: '学习', icon: '📚' },
      { id: 'productivity', name: '效率', icon: '⚡' },
    ];

    this.templates = [
      {
        id: 'summarize',
        name: '总结',
        description: '总结当前笔记内容',
        prefix: '/summarize',
        template: '请帮我总结以下内容：\n\n{{content}}',
        category: 'writing',
      },
      {
        id: 'explain',
        name: '解释',
        description: '解释代码或概念',
        prefix: '/explain',
        template: '请详细解释以下内容：\n\n{{content}}',
        category: 'learning',
      },
      {
        id: 'refactor',
        name: '重构',
        description: '优化代码质量',
        prefix: '/refactor',
        template: '请帮我重构以下代码，使其更简洁、更易维护：\n\n{{content}}',
        category: 'code',
      },
      {
        id: 'debug',
        name: '调试',
        description: '帮助调试代码问题',
        prefix: '/debug',
        template: '我遇到了一个代码问题，请帮我分析并修复：\n\n{{content}}',
        category: 'code',
      },
      {
        id: 'todo',
        name: '待办',
        description: '生成待办事项列表',
        prefix: '/todo',
        template: '请根据以下内容生成待办事项列表：\n\n{{content}}',
        category: 'productivity',
      },
      {
        id: 'outline',
        name: '大纲',
        description: '生成文章大纲',
        prefix: '/outline',
        template: '请帮我为以下主题生成详细的文章大纲：\n\n{{content}}',
        category: 'writing',
      },
      {
        id: 'translate',
        name: '翻译',
        description: '翻译文本内容',
        prefix: '/translate',
        template: '请将以下内容翻译成中文：\n\n{{content}}',
        category: 'learning',
      },
      {
        id: 'analyze',
        name: '分析',
        description: '深度分析文本',
        prefix: '/analyze',
        template: '请对以下内容进行深度分析：\n\n{{content}}',
        category: 'analysis',
      },
      {
        id: 'review',
        name: '审阅',
        description: '审阅文档或代码',
        prefix: '/review',
        template: '请审阅以下内容并提供改进建议：\n\n{{content}}',
        category: 'analysis',
      },
      {
        id: 'brainstorm',
        name: '头脑风暴',
        description: '针对主题进行头脑风暴',
        prefix: '/brainstorm',
        template: '请围绕以下主题进行头脑风暴，提供创意和想法：\n\n{{content}}',
        category: 'productivity',
      },
    ];
  }

  getTemplates(): PromptTemplate[] {
    return this.templates;
  }

  getCategories(): TemplateCategory[] {
    return this.categories;
  }

  getTemplatesByCategory(categoryId: string): PromptTemplate[] {
    return this.templates.filter(t => t.category === categoryId);
  }

  findByPrefix(prefix: string): PromptTemplate | null {
    return this.templates.find(t => t.prefix.toLowerCase() === prefix.toLowerCase()) || null;
  }

  searchTemplates(query: string): PromptTemplate[] {
    const lowerQuery = query.toLowerCase();
    return this.templates.filter(t =>
      t.name.toLowerCase().includes(lowerQuery) ||
      t.description.toLowerCase().includes(lowerQuery) ||
      t.prefix.toLowerCase().includes(lowerQuery)
    );
  }

  renderTemplate(templateId: string, variables: Record<string, string>): string {
    const template = this.templates.find(t => t.id === templateId);
    if (!template) return '';

    let result = template.template;
    for (const [key, value] of Object.entries(variables)) {
      result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
    }
    return result;
  }

  async addCustomTemplate(template: Omit<PromptTemplate, 'id'>): Promise<void> {
    const newTemplate: PromptTemplate = {
      ...template,
      id: `custom-${Date.now()}`,
    };
    this.templates.push(newTemplate);
  }

  removeTemplate(id: string): void {
    this.templates = this.templates.filter(t => t.id !== id);
  }

  async loadFromVault(): Promise<void> {
    const files = this.app.vault.getFiles();
    for (const file of files) {
      if (file.path.endsWith('.trae-template.md')) {
        try {
          const content = await this.app.vault.read(file);
          this.parseTemplateFromFile(file, content);
        } catch {
          // Silent fail on load error
        }
      }
    }
  }

  private parseTemplateFromFile(file: TFile, content: string): void {
    const lines = content.split('\n');
    const template: Partial<PromptTemplate> = {
      id: file.basename.replace('.trae-template', ''),
      name: file.basename.replace('.trae-template', ''),
      description: '',
      prefix: '',
      template: '',
      category: 'writing',
    };

    let inTemplate = false;
    for (const line of lines) {
      if (line.startsWith('---')) {
        inTemplate = !inTemplate;
        continue;
      }
      if (!inTemplate) {
        if (line.startsWith('name:')) {
          template.name = line.slice(5).trim();
        } else if (line.startsWith('description:')) {
          template.description = line.slice(12).trim();
        } else if (line.startsWith('prefix:')) {
          template.prefix = line.slice(7).trim();
        } else if (line.startsWith('category:')) {
          template.category = line.slice(10).trim();
        }
      } else {
        template.template += line + '\n';
      }
    }

    if (template.name && template.prefix && template.template) {
      this.templates.push(template as PromptTemplate);
    }
  }
}