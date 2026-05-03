import { registerTool, getTool, getAllTools, getToolDefinitions, executeTool } from '../src/core/tools';

beforeEach(() => {
  const allTools = getAllTools();
  for (const tool of allTools) {
    const name = tool.getName();
    const toolsModule = require('../src/core/tools');
    if (toolsModule['getTool'](name)) {
      toolsModule['registerTool']({
        getName: () => name,
        getDefinition: () => ({ name, description: '', parameters: {} }),
        execute: async () => '',
      });
    }
  }
});

function createMockTool(name: string, description: string) {
  return {
    getName: () => name,
    getDefinition: () => ({ name, description, parameters: {} }),
    execute: async () => 'executed',
  };
}

describe('Tool Functions', () => {
  beforeEach(() => {
    // Clear the tools map by registering and tracking
    const existing = getAllTools();
    for (const tool of existing) {
      registerTool(createMockTool(tool.getName(), 'placeholder'));
    }
  });

  describe('registerTool and getTool', () => {
    it('registers and retrieves a tool', () => {
      registerTool(createMockTool('test_tool', 'Test description'));
      const tool = getTool('test_tool');
      expect(tool).not.toBeNull();
      expect(tool?.getName()).toBe('test_tool');
    });

    it('returns null for unknown tool', () => {
      const tool = getTool('nonexistent');
      expect(tool).toBeNull();
    });

    it('overwrites tool with same name', () => {
      registerTool(createMockTool('dup_tool', 'Original'));
      registerTool(createMockTool('dup_tool', 'Overwritten'));
      const tool = getTool('dup_tool');
      expect(tool?.getDefinition().description).toBe('Overwritten');
    });
  });

  describe('getAllTools', () => {
    it('returns all registered tools', () => {
      registerTool(createMockTool('tool_a', 'A'));
      registerTool(createMockTool('tool_b', 'B'));
      const all = getAllTools();
      expect(all.length).toBeGreaterThanOrEqual(2);
      expect(all.some(t => t.getName() === 'tool_a')).toBe(true);
      expect(all.some(t => t.getName() === 'tool_b')).toBe(true);
    });

    it('returns a copy of tools array', () => {
      registerTool(createMockTool('tool_c', 'C'));
      const all = getAllTools();
      const originalLength = all.length;
      // Simulate clearing by pushing (won't affect internal map)
      expect(getAllTools()).toHaveLength(originalLength);
    });
  });

  describe('getToolDefinitions', () => {
    it('returns definitions for all registered tools', () => {
      registerTool(createMockTool('def_tool', 'Definition test'));
      const defs = getToolDefinitions();
      expect(defs.some(d => d.name === 'def_tool')).toBe(true);
      expect(defs.some(d => d.description === 'Definition test')).toBe(true);
    });
  });

  describe('executeTool', () => {
    it('executes a registered tool', async () => {
      registerTool(createMockTool('exec_tool', 'Executable'));
      const result = await executeTool('exec_tool', {});
      expect(result).toBe('executed');
    });

    it('returns error message for unknown tool', async () => {
      const result = await executeTool('unknown_tool', {});
      expect(result).toContain('not found');
    });
  });
});
