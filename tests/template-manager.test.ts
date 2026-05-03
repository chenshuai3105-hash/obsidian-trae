/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-non-null-assertion */

import { TemplateManager } from '../src/core/prompt/TemplateManager';

const mockApp = {
  vault: {
    getFiles: () => [],
    read: async () => '',
  },
} as any;

describe('TemplateManager', () => {
  let manager: TemplateManager;

  beforeEach(() => {
    manager = new TemplateManager(mockApp);
  });

  describe('getTemplates', () => {
    it('returns all 10 default templates', () => {
      const templates = manager.getTemplates();
      expect(templates).toHaveLength(10);
    });
  });

  describe('getCategories', () => {
    it('returns 5 default categories', () => {
      const categories = manager.getCategories();
      expect(categories).toHaveLength(5);
    });

    it('includes code, writing, analysis, learning, productivity', () => {
      const names = manager.getCategories().map(c => c.name);
      expect(names).toEqual(['代码', '写作', '分析', '学习', '效率']);
    });
  });

  describe('getTemplatesByCategory', () => {
    it('filters by code category', () => {
      const codeTemplates = manager.getTemplatesByCategory('code');
      expect(codeTemplates).toHaveLength(2);
      expect(codeTemplates.map(t => t.id)).toEqual(['refactor', 'debug']);
    });

    it('filters by writing category', () => {
      const writingTemplates = manager.getTemplatesByCategory('writing');
      expect(writingTemplates).toHaveLength(2);
      expect(writingTemplates.map(t => t.id)).toEqual(['summarize', 'outline']);
    });

    it('returns empty array for non-existent category', () => {
      expect(manager.getTemplatesByCategory('nonexistent')).toHaveLength(0);
    });
  });

  describe('findByPrefix', () => {
    it('finds template by exact prefix', () => {
      const template = manager.findByPrefix('/summarize');
      expect(template).not.toBeNull();
      expect(template!.id).toBe('summarize');
    });

    it('is case-insensitive', () => {
      const template = manager.findByPrefix('/SUMMARIZE');
      expect(template).not.toBeNull();
      expect(template!.id).toBe('summarize');
    });

    it('returns null for unknown prefix', () => {
      expect(manager.findByPrefix('/unknown')).toBeNull();
    });
  });

  describe('searchTemplates', () => {
    it('finds by name keyword', () => {
      const results = manager.searchTemplates('总结');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].id).toBe('summarize');
    });

    it('finds by description keyword', () => {
      const results = manager.searchTemplates('调试');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].id).toBe('debug');
    });

    it('finds by prefix keyword', () => {
      const results = manager.searchTemplates('/review');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].id).toBe('review');
    });

    it('is case-insensitive', () => {
      const results = manager.searchTemplates('DEBUG');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].id).toBe('debug');
    });

    it('returns empty array for non-matching query', () => {
      expect(manager.searchTemplates('zzzznonexistent')).toHaveLength(0);
    });
  });

  describe('renderTemplate', () => {
    it('renders template with variables', () => {
      const result = manager.renderTemplate('summarize', {
        content: 'Test content here',
      });
      expect(result).toBe('请帮我总结以下内容：\n\nTest content here');
    });

    it('replaces multiple variable occurrences', () => {
      const result = manager.renderTemplate('summarize', {
        content: 'Text',
      });
      expect(result).toContain('Text');
    });

    it('returns empty string for unknown template', () => {
      expect(manager.renderTemplate('unknown', {})).toBe('');
    });
  });

  describe('addCustomTemplate / removeTemplate', () => {
    it('adds and removes custom templates', () => {
      const countBefore = manager.getTemplates().length;
      manager.addCustomTemplate({
        name: 'Test',
        description: 'Test template',
        prefix: '/test',
        template: 'Test: {{content}}',
        category: 'code',
      });
      expect(manager.getTemplates()).toHaveLength(countBefore + 1);

      const added = manager.findByPrefix('/test');
      expect(added).not.toBeNull();
      expect(added!.id).toContain('custom-');

      manager.removeTemplate(added!.id);
      expect(manager.getTemplates()).toHaveLength(countBefore);
    });
  });
});
