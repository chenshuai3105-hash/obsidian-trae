/* eslint-disable @typescript-eslint/no-non-null-assertion */

import { SkillManager } from '../src/core/prompt/SkillManager';

describe('SkillManager', () => {
  let manager: SkillManager;

  beforeEach(() => {
    manager = new SkillManager();
  });

  describe('getSkills', () => {
    it('returns all 8 built-in skills', () => {
      const skills = manager.getSkills();
      expect(skills).toHaveLength(8);
    });

    it('returns skills with required fields', () => {
      for (const skill of manager.getSkills()) {
        expect(skill.id).toBeTruthy();
        expect(skill.name).toBeTruthy();
        expect(skill.description).toBeTruthy();
        expect(skill.prefix).toMatch(/^\$/);
        expect(skill.systemPrompt).toBeTruthy();
        expect(skill.icon).toBeTruthy();
        expect(['code', 'writing', 'analysis']).toContain(skill.category);
      }
    });

    it('returns a copy, not the original array', () => {
      const skills = manager.getSkills();
      skills.pop();
      expect(manager.getSkills()).toHaveLength(8);
    });
  });

  describe('findByPrefix', () => {
    it('finds skill by $ prefix', () => {
      const skill = manager.findByPrefix('$review');
      expect(skill).not.toBeNull();
      expect(skill!.id).toBe('review');
    });

    it('finds skill without $ prefix', () => {
      const skill = manager.findByPrefix('review');
      expect(skill).not.toBeNull();
      expect(skill!.id).toBe('review');
    });

    it('is case-insensitive', () => {
      const skill = manager.findByPrefix('$REVIEW');
      expect(skill).not.toBeNull();
      expect(skill!.id).toBe('review');
    });

    it('returns undefined for unknown prefix', () => {
      expect(manager.findByPrefix('$unknown')).toBeUndefined();
    });
  });

  describe('searchSkills', () => {
    it('returns all skills when query is empty', () => {
      expect(manager.searchSkills('')).toHaveLength(8);
    });

    it('finds by id keyword', () => {
      const results = manager.searchSkills('review');
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('review');
    });

    it('finds by name keyword', () => {
      const results = manager.searchSkills('代码审查');
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('review');
    });

    it('finds by description keyword', () => {
      const results = manager.searchSkills('单元测试');
      expect(results.length).toBeGreaterThan(0);
      expect(results.some(s => s.id === 'test')).toBe(true);
    });

    it('finds by $ prefix in query', () => {
      const results = manager.searchSkills('$refactor');
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('refactor');
    });

    it('strips $ from query before searching', () => {
      const results = manager.searchSkills('$translate');
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('translate');
    });

    it('is case-insensitive', () => {
      const results = manager.searchSkills('EXPLAIN');
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('explain');
    });

    it('returns empty array for non-matching query', () => {
      expect(manager.searchSkills('zzzznonexistent')).toHaveLength(0);
    });

    it('finds multiple matching skills', () => {
      const results = manager.searchSkills('代码');
      expect(results.length).toBeGreaterThan(1);
    });
  });

  describe('addSkill', () => {
    it('adds a custom skill', () => {
      const countBefore = manager.getSkills().length;
      manager.addSkill({
        id: 'custom-format',
        name: 'Format Code',
        description: 'Format the selected code',
        prefix: '$format',
        systemPrompt: 'Please format the code according to project standards.',
        icon: '✨',
        category: 'code',
      });
      expect(manager.getSkills()).toHaveLength(countBefore + 1);
      expect(manager.findByPrefix('$format')).not.toBeUndefined();
    });
  });

  describe('removeSkill', () => {
    it('removes a skill by id', () => {
      const countBefore = manager.getSkills().length;
      manager.removeSkill('review');
      expect(manager.getSkills()).toHaveLength(countBefore - 1);
      expect(manager.findByPrefix('$review')).toBeUndefined();
    });

    it('does nothing for non-existent id', () => {
      const countBefore = manager.getSkills().length;
      manager.removeSkill('nonexistent');
      expect(manager.getSkills()).toHaveLength(countBefore);
    });
  });

  describe('built-in skill definitions', () => {
    it('review has analysis category', () => {
      expect(manager.findByPrefix('$review')!.category).toBe('analysis');
    });

    it('test has code category', () => {
      expect(manager.findByPrefix('$test')!.category).toBe('code');
    });

    it('translate has writing category', () => {
      expect(manager.findByPrefix('$translate')!.category).toBe('writing');
    });

    it('all skills have unique prefixes', () => {
      const prefixes = manager.getSkills().map(s => s.prefix.toLowerCase());
      expect(new Set(prefixes).size).toBe(prefixes.length);
    });

    it('all skills have unique ids', () => {
      const ids = manager.getSkills().map(s => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    });
  });
});
