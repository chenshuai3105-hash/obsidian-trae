import { ProviderConfig, ToolDefinition } from '../../types';
import { ProviderMessage, type IProviderAdapter, type ToolCallEvent } from '../../core/runtime';

export interface TraeProviderOptions {
  config: ProviderConfig;
}

interface ToolCallAccumulator {
  index: number;
  id: string;
  name: string;
  arguments: string;
}

export class TraeProvider implements IProviderAdapter {
  private config: ProviderConfig;
  private abortController: AbortController | null = null;
  private STREAM_TIMEOUT_MS = 5 * 60 * 1000;
  private static readonly MAX_TOOL_CALL_DEPTH = 10;

  constructor(options: TraeProviderOptions) {
    this.config = options.config;
  }

  getConfig(): ProviderConfig {
    return { ...this.config };
  }

  private getApiBaseUrl(): string {
    const configuredUrl = this.config.apiUrl || 'https://api.trae.ai/v1';
    return configuredUrl.replace(/\/+$/, '');
  }

  private convertTools(toolDefinitions: ToolDefinition[]): Array<Record<string, unknown>> | undefined {
    if (toolDefinitions.length === 0) return undefined;
    return toolDefinitions.map(td => ({
      type: 'function',
      function: {
        name: td.name,
        description: td.description,
        parameters: {
          type: 'object',
          properties: Object.fromEntries(
            Object.entries(td.parameters).map(([key, param]) => [
              key,
              { type: param.type, description: param.description }
            ])
          ),
          required: Object.entries(td.parameters)
            .filter(([_, param]) => param.required)
            .map(([key]) => key),
        },
      },
    }));
  }

  async sendMessage(
    messages: ProviderMessage[],
    toolDefinitions: ToolDefinition[],
    signal?: AbortSignal
  ): Promise<string> {
    let fullContent = '';
    await this.streamMessage(messages, toolDefinitions, (chunk) => {
      fullContent += chunk;
    }, signal);
    return fullContent;
  }

  async streamMessage(
    messages: ProviderMessage[],
    toolDefinitions: ToolDefinition[],
    onChunk: (chunk: string) => void,
    signal?: AbortSignal,
    executeTool?: (name: string, args: Record<string, unknown>) => Promise<string>,
    onToolCall?: (event: ToolCallEvent) => void,
    depth: number = 0
  ): Promise<string> {
    if (depth > TraeProvider.MAX_TOOL_CALL_DEPTH) {
      throw new Error(`工具调用超过最大深度限制 (${TraeProvider.MAX_TOOL_CALL_DEPTH})，已自动停止，请简化问题或分步操作`);
    }

    const ctrl = new AbortController();
    this.abortController = ctrl;

    const combinedSignal = signal
      ? combineAbortSignals(signal, ctrl.signal)
      : ctrl.signal;

    const timeoutId = setTimeout(() => {
      ctrl.abort();
    }, this.STREAM_TIMEOUT_MS);

    try {
      const baseUrl = this.getApiBaseUrl();
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model || 'deepseek-chat',
          messages,
          tools: this.convertTools(toolDefinitions),
          stream: true,
          max_tokens: this.config.maxTokens || 4096,
          temperature: this.config.temperature ?? 0.7,
        }),
        signal: combinedSignal,
      });

      if (!response.ok) {
        let errorMsg = `HTTP ${response.status}`;
        try {
          const errBody = await response.text();
          if (errBody) errorMsg += `: ${errBody}`;
        } catch { /* ignore parse error */ }
        throw new Error(`API error: ${errorMsg}`);
      }

      const toolCallAcc = new Map<number, ToolCallAccumulator>();
      const { finishReason, reasoningContent } = await this.readResponseStream(response, onChunk, combinedSignal, toolCallAcc);

      if (finishReason === 'tool_calls' && toolCallAcc.size > 0 && executeTool) {
        onChunk('\n\n--- 正在使用工具... ---\n\n');

        const toolCalls: Array<{
          id: string; type: string;
          function: { name: string; arguments: string }
        }> = [];
        const toolResults: Array<{ role: string; tool_call_id: string; content: string }> = [];

        for (const tc of toolCallAcc.values()) {
          toolCalls.push({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: tc.arguments },
          });
          try {
            const args = JSON.parse(tc.arguments);
            if (onToolCall) onToolCall({ name: tc.name, args, status: 'started' });
            const result = await executeTool(tc.name, args);
            if (onToolCall) onToolCall({ name: tc.name, args, status: 'completed', result });
            toolResults.push({ role: 'tool', tool_call_id: tc.id, content: result });
          } catch (err) {
            const errorMsg = err instanceof Error ? err.message : String(err);
            if (onToolCall) {
              try {
                onToolCall({ name: tc.name, args: JSON.parse(tc.arguments), status: 'error', error: errorMsg });
              } catch { /* ignore parse error */ }
            }
            toolResults.push({
              role: 'tool', tool_call_id: tc.id,
              content: `Error: ${errorMsg}`,
            });
          }
        }

        const assistantMsg: Record<string, unknown> = {
          role: 'assistant',
          content: null,
          tool_calls: toolCalls,
        };
        if (reasoningContent) {
          assistantMsg.reasoning_content = reasoningContent;
        }

        const nextMessages = [
          ...messages,
          assistantMsg as ProviderMessage,
          ...toolResults,
        ];

        return this.streamMessage(nextMessages, toolDefinitions, onChunk, signal, executeTool, onToolCall, depth + 1);
      }

      return '';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        const domErr = err as DOMException & { type?: string };
        if (domErr.type === 'timeout') {
          throw new Error('Request timeout');
        }
        throw new Error('Request aborted');
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
      this.abortController = null;
    }
  }

  async sendMessageNonStreaming(
    messages: ProviderMessage[],
    toolDefinitions: ToolDefinition[],
    signal?: AbortSignal,
    executeTool?: (name: string, args: Record<string, unknown>) => Promise<string>,
    onToolCall?: (event: ToolCallEvent) => void,
    depth: number = 0
  ): Promise<string> {
    if (depth > TraeProvider.MAX_TOOL_CALL_DEPTH) {
      throw new Error(`工具调用超过最大深度限制 (${TraeProvider.MAX_TOOL_CALL_DEPTH})，已自动停止，请简化问题或分步操作`);
    }

    const ctrl = new AbortController();
    this.abortController = ctrl;

    const combinedSignal = signal
      ? combineAbortSignals(signal, ctrl.signal)
      : ctrl.signal;

    try {
      const baseUrl = this.getApiBaseUrl();
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model || 'deepseek-chat',
          messages,
          tools: this.convertTools(toolDefinitions),
          stream: false,
          max_tokens: this.config.maxTokens || 4096,
          temperature: this.config.temperature ?? 0.7,
        }),
        signal: combinedSignal,
      });

      if (!response.ok) {
        let errorMsg = `HTTP ${response.status}`;
        try {
          const errBody = await response.text();
          if (errBody) errorMsg += `: ${errBody}`;
        } catch { /* ignore parse error */ }
        throw new Error(`API error: ${errorMsg}`);
      }

      const json = await response.json();
      const msg = json.choices?.[0]?.message;
      const reasoningContent = msg?.reasoning_content || '';
      if (msg?.content) return msg.content;

      if (msg?.tool_calls && executeTool) {
        const toolCalls: Array<{
          id: string; type: string;
          function: { name: string; arguments: string }
        }> = [];
        const toolResults: Array<{ role: string; tool_call_id: string; content: string }> = [];

        for (const tc of msg.tool_calls) {
          const toolCall = {
            id: tc.id || '',
            type: 'function' as const,
            function: {
              name: tc.function?.name || '',
              arguments: typeof tc.function?.arguments === 'string' ? tc.function.arguments : JSON.stringify(tc.function?.arguments || {}),
            },
          };
          toolCalls.push(toolCall);
          try {
            const args = JSON.parse(toolCall.function.arguments);
            if (onToolCall) onToolCall({ name: toolCall.function.name, args, status: 'started' });
            const result = await executeTool(toolCall.function.name, args);
            if (onToolCall) onToolCall({ name: toolCall.function.name, args, status: 'completed', result });
            toolResults.push({ role: 'tool', tool_call_id: toolCall.id, content: result });
          } catch (err) {
            const errorMsg = err instanceof Error ? err.message : String(err);
            if (onToolCall) {
              try {
                onToolCall({ name: toolCall.function.name, args: JSON.parse(toolCall.function.arguments), status: 'error', error: errorMsg });
              } catch { /* ignore parse error */ }
            }
            toolResults.push({
              role: 'tool', tool_call_id: toolCall.id,
              content: `Error: ${errorMsg}`,
            });
          }
        }

        const assistantMsg: Record<string, unknown> = {
          role: 'assistant',
          content: null,
          tool_calls: toolCalls,
        };
        if (reasoningContent) {
          assistantMsg.reasoning_content = reasoningContent;
        }

        const nextMessages = [
          ...messages,
          assistantMsg as ProviderMessage,
          ...toolResults,
        ];

        return this.sendMessageNonStreaming(nextMessages, toolDefinitions, signal, executeTool, onToolCall, depth + 1);
      }

      return '';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Request aborted');
      }
      throw err;
    } finally {
      this.abortController = null;
    }
  }

  private async readResponseStream(
    response: Response,
    onChunk: (chunk: string) => void,
    abortSignal: AbortSignal,
    toolCallAcc: Map<number, ToolCallAccumulator>
  ): Promise<{ finishReason: string | null; reasoningContent: string }> {
    let lastFinishReason: string | null = null;
    let reasoningContent = '';
    const reasoningContentAcc = { value: '' };
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Response body is not readable');

    const decoder = new TextDecoder();
    let buffer = '';

    let firstChunk: { done: boolean; value?: Uint8Array };
    try {
      firstChunk = await this.readWithSignal(reader, abortSignal, 30000);
    } catch {
      throw new Error('Stream timeout: no data received for 30 seconds');
    }
    if (firstChunk.done) {
      throw new Error('Stream ended before any data received');
    }

    const firstText = decoder.decode(firstChunk.value, { stream: true });
    const trimmedFirst = firstText.trimStart();

    if (trimmedFirst.startsWith('{')) {
      let jsonText = firstText;
      let readerDone = false;
      while (!readerDone) {
        if (abortSignal.aborted) throw new Error('Request aborted');
        const result = await this.readWithSignal(reader, abortSignal, 30000);
        if (result.done) {
          readerDone = true;
        } else {
          jsonText += decoder.decode(result.value, { stream: true });
        }
      }
      jsonText += decoder.decode();
      try {
        const json = JSON.parse(jsonText);
        const msg = json.choices?.[0]?.message;
        if (msg?.reasoning_content) {
          reasoningContent = msg.reasoning_content;
        }
        if (msg?.content) onChunk(msg.content);
        if (msg?.tool_calls) {
          for (const tc of msg.tool_calls) {
            toolCallAcc.set(tc.index || 0, {
              index: tc.index || 0,
              id: tc.id || '',
              name: tc.function?.name || '',
              arguments: typeof tc.function?.arguments === 'string' ? tc.function.arguments : JSON.stringify(tc.function?.arguments || {}),
            });
          }
          lastFinishReason = 'tool_calls';
        }
      } catch {
        throw new Error('Failed to parse JSON response');
      }
    } else {
      buffer = firstText;
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const fr = this.processSSELine(line, onChunk, toolCallAcc, reasoningContentAcc);
        if (fr) lastFinishReason = fr;
      }

      let readerDone = false;
      while (!readerDone) {
        if (abortSignal.aborted) throw new Error('Request aborted');
        const result = await this.readWithSignal(reader, abortSignal, 30000);
        if (result.done) {
          readerDone = true;
        } else {
          buffer += decoder.decode(result.value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const fr = this.processSSELine(line, onChunk, toolCallAcc, reasoningContentAcc);
            if (fr) lastFinishReason = fr;
          }
        }
      }
    }

    reasoningContent = reasoningContentAcc.value;
    return { finishReason: lastFinishReason, reasoningContent };
  }

  private processSSELine(
    line: string,
    onChunk: (chunk: string) => void,
    toolCallAcc: Map<number, ToolCallAccumulator>,
    reasoningContentAcc: { value: string }
  ): string | null {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.startsWith('data: ')) return null;

    const data = trimmed.slice(6);
    if (data === '[DONE]') return null;

    try {
      const parsed = JSON.parse(data);
      const choice = parsed.choices?.[0];
      if (!choice) return null;
      const delta = choice.delta;
      if (delta?.reasoning_content) {
        reasoningContentAcc.value += delta.reasoning_content;
      }
      if (delta?.content) {
        onChunk(delta.content);
      }
      if (delta?.tool_calls) {
        for (const tc of delta.tool_calls) {
          if (!toolCallAcc.has(tc.index)) {
            toolCallAcc.set(tc.index, { index: tc.index, id: '', name: '', arguments: '' });
          }
          const acc = toolCallAcc.get(tc.index) as ToolCallAccumulator;
          if (tc.id) acc.id = tc.id;
          if (tc.function?.name) acc.name += tc.function.name;
          if (tc.function?.arguments) acc.arguments += tc.function.arguments;
        }
      }
      return choice.finish_reason || null;
    } catch {
      return null;
    }
  }

  private async readWithSignal(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    abortSignal: AbortSignal,
    timeoutMs?: number
  ): Promise<{ done: boolean; value?: Uint8Array }> {
    if (abortSignal.aborted) {
      throw new Error('Request aborted');
    }

    const readPromise = reader.read();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    return new Promise((resolve, reject) => {
      const onAbort = () => {
        if (timeoutId) clearTimeout(timeoutId);
        reject(new Error('Request aborted'));
      };
      abortSignal.addEventListener('abort', onAbort, { once: true });

      if (timeoutMs && timeoutMs > 0) {
        timeoutId = setTimeout(() => {
          abortSignal.removeEventListener('abort', onAbort);
          reject(new Error('Stream read timeout'));
        }, timeoutMs);
      }

      readPromise.then(
        (result) => {
          if (timeoutId) clearTimeout(timeoutId);
          abortSignal.removeEventListener('abort', onAbort);
          resolve(result);
        },
        (err) => {
          if (timeoutId) clearTimeout(timeoutId);
          abortSignal.removeEventListener('abort', onAbort);
          reject(err);
        }
      );
    });
  }

  abort(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }
}

function combineAbortSignals(...signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort();
      return controller.signal;
    }
    signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  return controller.signal;
}
