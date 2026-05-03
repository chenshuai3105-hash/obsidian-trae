import { LocalStorageProvider } from '../src/core/storage';

declare global {
  // eslint-disable-next-line no-var
  var localStorage: Storage;
}

class MockStorage implements Storage {
  private store: Map<string, string> = new Map();
  get length(): number { return this.store.size; }
  clear(): void { this.store.clear(); }
  getItem(key: string): string | null { return this.store.get(key) ?? null; }
  key(index: number): string | null { return Array.from(this.store.keys())[index] ?? null; }
  removeItem(key: string): void { this.store.delete(key); }
  setItem(key: string, value: string): void { this.store.set(key, value); }
}

describe('LocalStorageProvider', () => {
  let provider: LocalStorageProvider;

  beforeAll(() => {
    global.localStorage = new MockStorage();
  });

  beforeEach(() => {
    global.localStorage.clear();
    provider = new LocalStorageProvider();
  });

  describe('saveSessions and loadSessions', () => {
    it('saves and loads sessions', async () => {
      const sessions = [{ id: '1', title: 'Test', messages: [], createdAt: 100, updatedAt: 100 }];
      await provider.saveSessions(sessions);
      const loaded = await provider.loadSessions();
      expect(loaded).toHaveLength(1);
      expect(loaded[0].id).toBe('1');
    });

    it('returns empty array when no sessions saved', async () => {
      const loaded = await provider.loadSessions();
      expect(loaded).toEqual([]);
    });

    it('overwrites existing sessions', async () => {
      await provider.saveSessions([{ id: '1', title: 'First', messages: [], createdAt: 100, updatedAt: 100 }]);
      await provider.saveSessions([{ id: '2', title: 'Second', messages: [], createdAt: 200, updatedAt: 200 }]);
      const loaded = await provider.loadSessions();
      expect(loaded).toHaveLength(1);
      expect(loaded[0].id).toBe('2');
    });
  });

  describe('saveConfig and loadConfig', () => {
    it('saves and loads config', async () => {
      await provider.saveConfig({ apiUrl: 'https://api.test.com', apiKey: 'test-key', model: 'gpt-4', maxTokens: 2048, temperature: 0.7 });
      const loaded = await provider.loadConfig();
      expect(loaded).not.toBeNull();
      expect(loaded?.apiKey).toBe('test-key');
    });

    it('returns null when no config saved', async () => {
      const loaded = await provider.loadConfig();
      expect(loaded).toBeNull();
    });
  });

  describe('clear', () => {
    it('removes all stored data', async () => {
      await provider.saveSessions([{ id: '1', title: 'T', messages: [], createdAt: 0, updatedAt: 0 }]);
      await provider.saveConfig({ apiUrl: 'https://api.test.com', apiKey: 'k', model: 'default', maxTokens: 1024, temperature: 0.5 });
      await provider.clear();
      expect(await provider.loadSessions()).toEqual([]);
      expect(await provider.loadConfig()).toBeNull();
    });
  });
});
