import { type Session, type ToolDefinition, type ProviderConfig } from '../../types';
import { SecurityManager } from '../security';
import { getTool, getToolDefinitions } from '../tools';
import { withRetry } from '../../utils/retry';
import { trimMessagesToLimit, countMessages } from '../../utils/tokens';

export interface ToolCallEvent {
  name: string;
  args: Record<string, unknown>;
  status: 'started' | 'completed' | 'error';
  result?: string;
  error?: string;
}

export interface IRuntime {
  createSession(title?: string): Promise<Session>;
  getSession(id: string): Session | undefined;
  getAllSessions(): Session[];
  deleteSession(id: string): void;
  sendMessage(sessionId: string, content: string, onChunk?: (chunk: string) => void, onToolCall?: (event: ToolCallEvent) => void): Promise<string>;
  streamMessage(sessionId: string, content: string, onChunk?: (chunk: string) => void, signal?: AbortSignal, onToolCall?: (event: ToolCallEvent) => void): Promise<string>;
  executeTool(toolName: string, args: Record<string, unknown>, onProgress?: (msg: string) => void): Promise<string>;
  updateSessionTitle(sessionId: string, title: string): void;
  addSystemMessage(sessionId: string, content: string): void;
  setProvider(provider: IProviderAdapter): void;
  abortSession(sessionId: string): void;
}

export type ProviderMessage = {
  role: string;
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: string;
    function: {
      name: string;
      arguments: string;
    };
  }>;
  tool_call_id?: string;
};

export interface IProviderAdapter {
  sendMessage(
    messages: Array<{ role: string; content: string }>,
    toolDefinitions: ToolDefinition[],
    signal?: AbortSignal
  ): Promise<string>;
  streamMessage(
    messages: ProviderMessage[],
    toolDefinitions: ToolDefinition[],
    onChunk: (chunk: string) => void,
    signal?: AbortSignal,
    executeTool?: (name: string, args: Record<string, unknown>) => Promise<string>,
    onToolCall?: (event: ToolCallEvent) => void,
    depth?: number
  ): Promise<string>;
  sendMessageNonStreaming(
    messages: ProviderMessage[],
    toolDefinitions: ToolDefinition[],
    signal?: AbortSignal,
    executeTool?: (name: string, args: Record<string, unknown>) => Promise<string>,
    onToolCall?: (event: ToolCallEvent) => void,
    depth?: number
  ): Promise<string>;
  abort(): void;
  getConfig(): ProviderConfig;
}

const MAX_CONTEXT_TOKENS = 32000;
const WARN_TOKEN_THRESHOLD = 24000;

export class BaseRuntime implements IRuntime {
  protected sessions: Map<string, Session> = new Map();
  private securityManager: SecurityManager;
  private provider: IProviderAdapter | null = null;
  private abortControllers: Map<string, AbortController> = new Map();

  constructor(securityManager: SecurityManager) {
    this.securityManager = securityManager;
  }

  setProvider(provider: IProviderAdapter): void {
    this.provider = provider;
  }

  createSession(title?: string): Promise<Session> {
    const session: Session = {
      id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: title || 'New Chat',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this.sessions.set(session.id, session);
    return Promise.resolve(session);
  }

  getSession(id: string): Session | undefined {
    return this.sessions.get(id);
  }

  getAllSessions(): Session[] {
    return Array.from(this.sessions.values());
  }

  deleteSession(id: string): void {
    this.abortSession(id);
    this.sessions.delete(id);
  }

  abortSession(sessionId: string): void {
    const controller = this.abortControllers.get(sessionId);
    if (controller) {
      controller.abort();
      this.abortControllers.delete(sessionId);
    }
  }

  updateSessionTitle(sessionId: string, title: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.title = title;
      session.updatedAt = Date.now();
    }
  }

  addSystemMessage(sessionId: string, content: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.messages.push({ id: `msg-${Date.now()}`, role: 'system', content, timestamp: Date.now() });
      session.updatedAt = Date.now();
    }
  }

  private prepareMessages(session: Session): Array<{ role: string; content: string }> {
    const rawMsgs = session.messages.map(m => ({ role: m.role, content: m.content }));
    const totalTokens = countMessages(rawMsgs);
    if (totalTokens > WARN_TOKEN_THRESHOLD) {
      const trimmed = trimMessagesToLimit(rawMsgs, MAX_CONTEXT_TOKENS);
      return trimmed;
    }
    return rawMsgs;
  }

  async sendMessage(
    sessionId: string,
    content: string,
    onChunk?: (chunk: string) => void
  ): Promise<string> {
    return this.streamMessage(sessionId, content, onChunk);
  }

  async streamMessage(
    sessionId: string,
    content: string,
    onChunk?: (chunk: string) => void,
    signal?: AbortSignal,
    onToolCall?: (event: ToolCallEvent) => void
  ): Promise<string> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const provider = this.provider;
    if (!provider) {
      throw new Error('No AI provider configured');
    }

    if (!signal) {
      const controller = new AbortController();
      this.abortControllers.set(sessionId, controller);
      signal = controller.signal;
    }

    session.messages.push({ id: `msg-${Date.now()}`, role: 'user', content, timestamp: Date.now() });
    session.updatedAt = Date.now();

    const messages = this.prepareMessages(session);
    const toolDefs = getToolDefinitions();
    let responseContent = '';
    let streamCompleted = false;

    const safetyTimeout = setTimeout(() => {
      if (!streamCompleted) {
        const ctrl = this.abortControllers.get(sessionId);
        if (ctrl && signal && !signal.aborted) {
          (ctrl as AbortController).abort();
        }
      }
    }, 120000);

    try {
      if (signal.aborted) {
        throw new Error('Request aborted');
      }

      const innerSignal = signal;

      try {
        await withRetry(
          async (retrySignal) => {
            const combinedCtrl = new AbortController();
            const abortHandler = () => combinedCtrl.abort();
            innerSignal.addEventListener('abort', abortHandler, { once: true });
            retrySignal.addEventListener('abort', () => combinedCtrl.abort(), { once: true });

            try {
              return await provider.streamMessage(
                messages,
                toolDefs,
                (chunk: string) => {
                  responseContent += chunk;
                  if (onChunk) onChunk(chunk);
                },
                combinedCtrl.signal,
                this.executeTool.bind(this),
                onToolCall
              );
            } finally {
              innerSignal.removeEventListener('abort', abortHandler);
            }
          },
          {
            maxRetries: 1,
            baseDelayMs: 1000,
            onRetry: (attempt, error) => {
              if (onChunk) onChunk(`\n\n[重试 ${attempt}，错误：${error.message}]\n\n`);
            },
          }
        );
      } catch (streamError) {
        const se = streamError instanceof Error ? streamError : new Error(String(streamError));

        if (se.message === 'Request aborted') {
          throw se;
        }

        if (onChunk) {
          if (se.message.includes('Stream read timeout') || se.message.includes('Stream timeout')) {
            onChunk(`\n\n[流式响应等待超时，正在切换到非流式模式...]\n\n`);
          } else {
            onChunk(`\n\n[流式请求失败 (${se.message})，正在切换到非流式模式...]\n\n`);
          }
        }

        try {
          const result = await provider.sendMessageNonStreaming(messages, toolDefs, innerSignal, this.executeTool.bind(this), onToolCall);

          if (result) {
            const words = result.split(/(?<=\S)/);
            for (let i = 0; i < words.length; i += 3) {
              const chunk = words.slice(i, i + 3).join('');
              responseContent += chunk;
              if (onChunk) onChunk(chunk);
              await new Promise(r => setTimeout(r, 30));
            }
          }
        } catch (fallbackError) {
          const fe = fallbackError instanceof Error ? fallbackError : new Error(String(fallbackError));
          if (fe.message === 'Request aborted') {
            throw fe;
          }
          if (responseContent.trim() && onChunk) {
            onChunk(`\n\n[非流式模式也失败：${fe.message}]\n\n`);
          } else {
            throw fe;
          }
        }
      }

      streamCompleted = true;

      if (responseContent.trim()) {
        session.messages.push({
          id: `msg-${Date.now()}`,
          role: 'assistant',
          content: responseContent,
          timestamp: Date.now(),
        });
        session.updatedAt = Date.now();
      }

      return responseContent;
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));

      if (error.message === 'Request aborted') {
        if (responseContent.trim()) {
          session.messages.push({
            id: `msg-${Date.now()}`,
            role: 'assistant',
            content: responseContent + '\n\n*[生成已停止]*',
            timestamp: Date.now(),
          });
        }
        return responseContent || '*[生成已取消]*';
      }

      const errorMsg = `*错误：${error.message}*`;
      session.messages.push({
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: errorMsg,
        timestamp: Date.now(),
      });
      session.updatedAt = Date.now();

      throw error;
    } finally {
      clearTimeout(safetyTimeout);
      this.abortControllers.delete(sessionId);
    }
  }

  async executeTool(
    toolName: string,
    args: Record<string, unknown>,
    onProgress?: (msg: string) => void
  ): Promise<string> {
    const tool = getTool(toolName);
    if (!tool) {
      throw new Error(`Tool "${toolName}" not found`);
    }

    if (onProgress) onProgress(`Executing ${toolName}...`);
    const result = await tool.execute(args, this.securityManager);
    if (onProgress) onProgress(`${toolName} completed`);

    return result;
  }
}
