import { Message, AgentAction, ProviderConfig, ProviderMetadata } from '../../types';

export interface IProvider {
  getMetadata(): ProviderMetadata;
  configure(config: ProviderConfig): void;
  getConfig(): ProviderConfig;
  chat(messages: Message[]): Promise<AgentAction>;
  streamChat(messages: Message[], onChunk: (chunk: string) => void): Promise<void>;
  supportsStreaming(): boolean;
}

export interface ProviderFactory {
  create(): IProvider;
  getMetadata(): ProviderMetadata;
}

const providers: Map<string, ProviderFactory> = new Map();

export function registerProvider(id: string, factory: ProviderFactory): void {
  providers.set(id, factory);
}

export function getProvider(id: string): IProvider | null {
  const factory = providers.get(id);
  return factory ? factory.create() : null;
}

export function getAllProviders(): ProviderMetadata[] {
  return Array.from(providers.values()).map(factory => factory.getMetadata());
}

export function hasProvider(id: string): boolean {
  return providers.has(id);
}