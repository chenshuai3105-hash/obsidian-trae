import { Session, ProviderConfig } from '../../types';

import fs from 'fs/promises';
import pathModule from 'path';

const SESSIONS_KEY = 'trae_sessions';
const CONFIG_KEY = 'trae_config';

export interface StorageProvider {
  saveSessions(sessions: Session[]): Promise<void>;
  loadSessions(): Promise<Session[]>;
  saveConfig(config: ProviderConfig): Promise<void>;
  loadConfig(): Promise<ProviderConfig | null>;
  clear(): Promise<void>;
}

export class LocalStorageProvider implements StorageProvider {
  async saveSessions(sessions: Session[]): Promise<void> {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    } catch {
      // Silent fail
    }
  }

  async loadSessions(): Promise<Session[]> {
    try {
      const data = localStorage.getItem(SESSIONS_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  async saveConfig(config: ProviderConfig): Promise<void> {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Silent fail
    }
  }

  async loadConfig(): Promise<ProviderConfig | null> {
    try {
      const data = localStorage.getItem(CONFIG_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  async clear(): Promise<void> {
    try {
      localStorage.removeItem(SESSIONS_KEY);
      localStorage.removeItem(CONFIG_KEY);
    } catch {
      // Silent fail
    }
  }
}

export class FileStorageProvider implements StorageProvider {
  private basePath: string;

  constructor(basePath: string) {
    this.basePath = basePath;
  }

  private async ensureDirectory(): Promise<void> {
    await fs.mkdir(this.basePath, { recursive: true });
  }

  async saveSessions(sessions: Session[]): Promise<void> {
    await this.ensureDirectory();
    await fs.writeFile(
      pathModule.join(this.basePath, 'sessions.json'),
      JSON.stringify(sessions, null, 2)
    );
  }

  async loadSessions(): Promise<Session[]> {
    try {
      const data = await fs.readFile(
        pathModule.join(this.basePath, 'sessions.json'),
        'utf-8'
      );
      return JSON.parse(data);
    } catch {
      return [];
    }
  }

  async saveConfig(config: ProviderConfig): Promise<void> {
    await this.ensureDirectory();
    await fs.writeFile(
      pathModule.join(this.basePath, 'config.json'),
      JSON.stringify(config, null, 2)
    );
  }

  async loadConfig(): Promise<ProviderConfig | null> {
    try {
      const data = await fs.readFile(
        pathModule.join(this.basePath, 'config.json'),
        'utf-8'
      );
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  async clear(): Promise<void> {
    await fs.unlink(pathModule.join(this.basePath, 'sessions.json')).catch(() => {});
    await fs.unlink(pathModule.join(this.basePath, 'config.json')).catch(() => {});
  }
}