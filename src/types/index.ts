export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  toolCalls?: ToolCall[];
  toolResults?: ToolResult[];
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ToolResult {
  toolCallId: string;
  success: boolean;
  content: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  lastModifiedAt: number;
}

export interface Session {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface ProviderConfig {
  apiUrl: string;
  apiKey: string;
  model: string;
  maxTokens: number;
  temperature: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  timeout?: number;
  apiVersion?: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, ToolParameter>;
}

export interface ToolParameter {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;
  required?: boolean;
}

export interface AgentAction {
  type: 'message' | 'tool_call';
  content?: string;
  toolCall?: ToolCall;
}

export interface ApprovalRequest {
  id: string;
  type: 'file_write' | 'file_read' | 'command_exec' | 'tool_call';
  description: string;
  details: Record<string, unknown>;
  timestamp: number;
}

export interface VaultFile {
  path: string;
  name: string;
  type: 'file' | 'folder';
  size?: number;
  mtime?: number;
}

export interface InlineEditRequest {
  content: string;
  selectionStart: number;
  selectionEnd: number;
  filePath: string;
}

export interface InlineEditResult {
  success: boolean;
  newContent: string;
  newSelectionStart: number;
  newSelectionEnd: number;
}

export type ProviderType = 'trae';

export interface ProviderMetadata {
  id: string;
  name: string;
  description: string;
  icon: string;
}

export interface TraeApiResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: {
    index: number;
    message: {
      role: string;
      content: string | null;
      tool_calls?: Array<{
        id: string;
        type: string;
        function: {
          name: string;
          arguments: Record<string, unknown>;
        };
      }>;
    };
    finish_reason: string;
  }[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  error?: {
    code: string;
    message: string;
    type: string;
  };
}

export interface TraeApiStreamResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: {
    index: number;
    delta: {
      role?: string;
      content?: string;
      tool_calls?: Array<{
        id: string;
        type: string;
        function: {
          name: string;
          arguments: Record<string, unknown>;
        };
      }>;
    };
    finish_reason: string | null;
  }[];
}

export interface TraeToolFunction {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface TraeToolCall {
  id: string;
  type: string;
  function: {
    name: string;
    arguments: Record<string, unknown>;
  };
}