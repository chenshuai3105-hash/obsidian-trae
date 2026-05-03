import { type ProviderConfig, type ProviderMetadata } from '../types';
import type { IProviderAdapter } from '../core/runtime';
import { TraeProvider } from './trae';

export interface ProviderInfo {
  id: string;
  metadata: ProviderMetadata;
  create: (config: ProviderConfig) => IProviderAdapter;
}

const registry = new Map<string, ProviderInfo>();

export function registerProvider(info: ProviderInfo): void {
  registry.set(info.id, info);
}

export function getProvider(id: string): ProviderInfo | undefined {
  return registry.get(id);
}

export function getProviderIds(): string[] {
  return Array.from(registry.keys());
}

export function getAllProviderMetadata(): ProviderMetadata[] {
  return Array.from(registry.values()).map(info => info.metadata);
}

export function createProvider(id: string, config: ProviderConfig): IProviderAdapter {
  const info = registry.get(id);
  if (!info) {
    throw new Error(
      `Provider "${id}" not found. Available providers: ${getProviderIds().join(', ')}`
    );
  }
  return info.create(config);
}

registerProvider({
  id: 'trae',
  metadata: {
    id: 'trae',
    name: 'Trae AI',
    description: 'Trae AI provider with tool calling support',
    icon: '🤖',
  },
  create: (config: ProviderConfig) => new TraeProvider({ config }),
});

export { TraeProvider } from './trae';
