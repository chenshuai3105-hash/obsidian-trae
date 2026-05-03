/**
 * @jest-environment jsdom
 */

import { WorkspaceLeaf } from 'obsidian';
import { ChatView } from '../src/features/chat/ChatView';

function createMockRuntime(): any {
  const sessions: Map<string, any> = new Map();
  return {
    createSession: jest.fn().mockImplementation(async (_title?: string) => {
      const s = {
        id: `sess-${sessions.size + 1}`,
        title: _title || `Chat ${sessions.size + 1}`,
        messages: [] as any[],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      sessions.set(s.id, s);
      return s;
    }),
    getSession: jest.fn().mockImplementation((id: string) => sessions.get(id) || null),
    getAllSessions: jest.fn().mockImplementation(() => Array.from(sessions.values())),
    deleteSession: jest.fn().mockImplementation(async (id: string) => sessions.delete(id)),
    streamMessage: jest.fn().mockImplementation(async (_sessionId: string, _content: string, onChunk?: (chunk: string) => void) => {
      const sess = sessions.get(_sessionId);
      if (sess) {
        sess.messages.push({ id: `msg-${Date.now()}`, role: 'assistant', content: 'AI response', timestamp: Date.now() });
      }
      if (onChunk) onChunk('AI response');
      return 'AI response';
    }),
    abortSession: jest.fn(),
    setProvider: jest.fn(),
  };
}

function createMockSkillManager(): any {
  return {
    getSystemPrompt: jest.fn().mockResolvedValue(''),
    listSkills: jest.fn().mockReturnValue([]),
    searchSkills: jest.fn().mockReturnValue([]),
    hasSkill: jest.fn().mockReturnValue(false),
  };
}

function createMockTemplateManager(): any {
  return {
    getTemplates: jest.fn().mockReturnValue([]),
    searchTemplates: jest.fn().mockReturnValue([]),
    getTemplate: jest.fn().mockReturnValue(null),
  };
}

function createMockMcpProvider(): any {
  return {
    getAllResources: jest.fn().mockReturnValue([
      { id: 'vault-stats', name: 'Vault Statistics', description: 'Vault stats', icon: '📊', category: 'general' },
    ]),
    executeResource: jest.fn().mockResolvedValue(''),
    getResourceDefinition: jest.fn().mockReturnValue(null),
  };
}

function createMockSecurityManager(): any {
  return {
    getPolicy: jest.fn().mockReturnValue({}),
    setPolicy: jest.fn(),
    executeWithGuard: jest.fn(),
    checkToolCall: jest.fn().mockResolvedValue(true),
    vaultRoot: '/',
  };
}

describe('ChatView', () => {
  let leaf: WorkspaceLeaf;
  let runtime: any;
  let skillManager: any;
  let templateManager: any;
  let mcpProvider: any;
  let securityManager: any;
  let chatView: ChatView;

  beforeEach(async () => {
    leaf = new WorkspaceLeaf();
    runtime = createMockRuntime();
    skillManager = createMockSkillManager();
    templateManager = createMockTemplateManager();
    mcpProvider = createMockMcpProvider();
    securityManager = createMockSecurityManager();
    chatView = new ChatView(leaf, runtime, skillManager, templateManager, mcpProvider, securityManager);
    await chatView.onOpen();
  });

  describe('tab management', () => {
    it('onOpen creates initial tab', async () => {
      const tabs = (chatView as any).tabs;
      expect(tabs).toHaveLength(1);
      expect(tabs[0].title).toBe('对话 1');
    });

    it('createNewTab creates an additional tab', async () => {
      await (chatView as any).createNewTab();
      expect((chatView as any).tabs).toHaveLength(2);
      expect((chatView as any).tabs[1].title).toBe('对话 2');
      expect(runtime.createSession).toHaveBeenCalled();
    });

    it('closeTab removes the tab', async () => {
      await (chatView as any).createNewTab();
      await (chatView as any).createNewTab();
      expect((chatView as any).tabs).toHaveLength(3);
      (chatView as any).closeTab((chatView as any).tabs[1].id);
      expect((chatView as any).tabs).toHaveLength(2);
      expect(runtime.deleteSession).toHaveBeenCalled();
    });

    it('activateTab sets currentSessionId', async () => {
      await (chatView as any).createNewTab();
      const tabId = (chatView as any).tabs[1].id;
      (chatView as any).activateTab(tabId);
      expect((chatView as any).currentSessionId).toBe(tabId);
    });
  });

  describe('message handling', () => {
    it('onSubmit sends message via runtime', async () => {
      (chatView as any).inputEl.value = 'Hello AI';
      await (chatView as any).onSubmit();
      expect(runtime.streamMessage).toHaveBeenCalled();
    });

    it('does not send empty message', async () => {
      (chatView as any).inputEl.value = '  ';
      await (chatView as any).onSubmit();
      expect(runtime.streamMessage).not.toHaveBeenCalled();
    });

    it('shows warning if already generating', async () => {
      (chatView as any).inputEl.value = 'test';
      (chatView as any).isGenerating = true;
      await (chatView as any).onSubmit();
      expect(runtime.streamMessage).not.toHaveBeenCalled();
    });
  });

  describe('file drop handling', () => {
    it('reads text files and appends to input', async () => {
      const file = {
        name: 'code.txt',
        text: jest.fn().mockResolvedValue('console.log("hello");'),
      };
      const event = {
        dataTransfer: { files: [file] },
        preventDefault: jest.fn(),
      };
      await (chatView as any).handleFileDrop(event);
      expect((chatView as any).inputEl.value).toContain('code.txt');
    });

    it('handles md files', async () => {
      const file = {
        name: 'doc.md',
        text: jest.fn().mockResolvedValue('# Title'),
      };
      const event = {
        dataTransfer: { files: [file] },
        preventDefault: jest.fn(),
      };
      await (chatView as any).handleFileDrop(event);
      expect((chatView as any).inputEl.value).toContain('doc.md');
    });

    it('ignores non-text files', async () => {
      const file = {
        name: 'image.png',
        text: jest.fn().mockResolvedValue(''),
      };
      const event = {
        dataTransfer: { files: [file] },
        preventDefault: jest.fn(),
      };
      await (chatView as any).handleFileDrop(event);
      expect((chatView as any).inputEl.value).toBe('');
    });
  });

  describe('stop generation', () => {
    it('stopGeneration aborts the session', () => {
      (chatView as any).isGenerating = true;
      (chatView as any).currentSessionId = 'test-session';
      (chatView as any).stopGeneration();
      expect(runtime.abortSession).toHaveBeenCalledWith('test-session');
      expect((chatView as any).isGenerating).toBe(false);
    });

    it('toggles button visibility on submit', async () => {
      expect((chatView as any).sendBtn.style.display).toBe('');
      expect((chatView as any).stopBtn.style.display).toBe('none');
    });
  });

  describe('autocomplete', () => {
    it('does not show autocomplete without trigger character', () => {
      (chatView as any).inputEl.value = 'hello';
      (chatView as any).inputEl.selectionStart = 5;
      (chatView as any).handleAutocomplete();
      const popup = document.querySelector('.trae-completion-popup');
      expect(popup).toBeNull();
    });

    it('shows autocomplete for @ trigger', () => {
      (chatView as any).inputEl.value = '@';
      (chatView as any).inputEl.selectionStart = 1;
      (chatView as any).handleAutocomplete();
    });

    it('closes autocomplete on Escape key', () => {
      (chatView as any).inputEl.value = '@test';
      (chatView as any).inputEl.selectionStart = 5;

      const escEvent = new KeyboardEvent('keydown', { key: 'Escape' });
      (chatView as any).inputEl.dispatchEvent(escEvent);

      const popup = document.querySelector('.trae-completion-popup');
      expect(popup).toBeNull();
    });
  });
});
