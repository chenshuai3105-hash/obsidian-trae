import { ToolDefinition } from '../../types';
import { SecurityManager } from '../security';
import path from 'path';

export interface ITool {
  getName(): string;
  getDefinition(): ToolDefinition;
  execute(args: Record<string, unknown>, securityManager?: SecurityManager): Promise<string>;
}

// ─── Tool Name Constants ────────────────────────────────────────────
export const TOOL_READ_FILE = 'read_file';
export const TOOL_WRITE_FILE = 'write_file';
export const TOOL_LIST_FILES = 'list_files';
export const TOOL_EXECUTE_COMMAND = 'execute_command';
export const TOOL_SEARCH_FILES = 'search_files';
export const TOOL_VAULT_STATS = 'get_vault_stats';
export const TOOL_VAULT_TAGS = 'get_vault_tags';
export const TOOL_ACTIVE_FILE = 'get_active_file';
export const TOOL_RECENT_FILES = 'get_recent_files';
export const TOOL_BACKLINKS = 'get_backlinks';
export const TOOL_DAILY_NOTE = 'get_daily_note';
export const TOOL_ACTIVE_PLUGINS = 'get_active_plugins';

export type ToolCategory = 'read' | 'write' | 'command' | 'query';

// ─── Tool Classification Arrays ─────────────────────────────────────
const READ_ONLY_TOOLS: ReadonlySet<string> = new Set([
  TOOL_READ_FILE, TOOL_LIST_FILES, TOOL_SEARCH_FILES,
  TOOL_VAULT_STATS, TOOL_VAULT_TAGS, TOOL_ACTIVE_FILE,
  TOOL_RECENT_FILES, TOOL_BACKLINKS, TOOL_DAILY_NOTE, TOOL_ACTIVE_PLUGINS,
]);

const WRITE_TOOLS: ReadonlySet<string> = new Set([
  TOOL_WRITE_FILE,
]);

const COMMAND_TOOLS: ReadonlySet<string> = new Set([
  TOOL_EXECUTE_COMMAND,
]);

const DANGEROUS_TOOLS: ReadonlySet<string> = new Set([
  TOOL_EXECUTE_COMMAND, TOOL_WRITE_FILE,
]);

// ─── Tool Classification Functions ──────────────────────────────────
export function isReadOnlyTool(name: string): boolean {
  return READ_ONLY_TOOLS.has(name);
}

export function isWriteTool(name: string): boolean {
  return WRITE_TOOLS.has(name);
}

export function isCommandTool(name: string): boolean {
  return COMMAND_TOOLS.has(name);
}

export function isDangerousTool(name: string): boolean {
  return DANGEROUS_TOOLS.has(name);
}

export function getToolCategory(name: string): ToolCategory {
  if (isReadOnlyTool(name)) return 'read';
  if (isWriteTool(name)) return 'write';
  if (isCommandTool(name)) return 'command';
  return 'query';
}

// ─── Icon Map (for UI consistency) ──────────────────────────────────
export function getToolIcon(name: string): string {
  const iconMap: Record<string, string> = {
    [TOOL_READ_FILE]: '📖',
    [TOOL_WRITE_FILE]: '✏️',
    [TOOL_LIST_FILES]: '📁',
    [TOOL_EXECUTE_COMMAND]: '💻',
    [TOOL_SEARCH_FILES]: '🔍',
    [TOOL_VAULT_STATS]: '📊',
    [TOOL_VAULT_TAGS]: '🏷️',
    [TOOL_ACTIVE_FILE]: '📄',
    [TOOL_RECENT_FILES]: '🕐',
    [TOOL_BACKLINKS]: '🔗',
    [TOOL_DAILY_NOTE]: '📅',
    [TOOL_ACTIVE_PLUGINS]: '🧩',
  };
  return iconMap[name] || '🔧';
}

const tools: Map<string, ITool> = new Map();
let securityManager: SecurityManager | null = null;
let vaultBasePath: string = '';

export function setSecurityManager(manager: SecurityManager): void {
  securityManager = manager;
}

export function getSecurityManager(): SecurityManager | null {
  return securityManager;
}

export function setVaultBasePath(basePath: string): void {
  vaultBasePath = basePath;
}

export function getVaultBasePath(): string {
  return vaultBasePath;
}

export function resolveVaultPath(inputPath: string): string {
  if (!inputPath) return vaultBasePath;
  if (path.isAbsolute(inputPath)) return inputPath;
  if (vaultBasePath) {
    return path.join(vaultBasePath, inputPath);
  }
  return path.resolve(inputPath);
}

export function registerTool(tool: ITool): void {
  tools.set(tool.getName(), tool);
}

export function getTool(name: string): ITool | null {
  return tools.get(name) || null;
}

export function getAllTools(): ITool[] {
  return Array.from(tools.values());
}

export function getToolDefinitions(): ToolDefinition[] {
  return Array.from(tools.values()).map(tool => tool.getDefinition());
}

export async function executeTool(name: string, args: Record<string, unknown>): Promise<string> {
  const tool = getTool(name);
  if (!tool) {
    return `Error: Tool "${name}" not found`;
  }
  return tool.execute(args, securityManager || undefined);
}