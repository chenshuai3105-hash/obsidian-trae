import { ToolParameter } from '../../types';
import { ITool, getVaultBasePath } from './index';
import { SecurityManager } from '../security';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

const ALLOWED_COMMANDS = [
  'ls', 'dir', 'cat', 'type', 'head', 'tail', 'more', 'echo', 'pwd', 'cd', 'date', 'whoami',
  'git status', 'git log', 'git diff', 'git show', 'git branch',
  'find', 'findstr', 'grep', 'sort', 'wc', 'uniq', 'cut', 'tr',
  'npm ls', 'npm list', 'npx --yes prettier', 'npx eslint',
];

const BLOCKED_PATTERNS = [
  /rm\s+-rf/i,
  /del\s+\/f\s+\/s/i,
  /rmdir\s+\/s/i,
  /rd\s+\/s/i,
  /format\s+/i,
  /mkfs/i,
  /dd\s+if=/i,
  /:(){ :\|:& };:/i,
  /diskpart/i,
  /chmod\s+777/i,
  /chown/i,
  /attrib\s+-/i,
  /takeown/i,
  /icacls\s+/i,
  /wget\s+http.*\||curl\s+http.*\|/i,
  /sudo/i,
  /su\s+/i,
  /passwd/i,
  /killall/i,
  /pkill/i,
  /taskkill\s+\/f/i,
  /shutdown/i,
  /reboot/i,
  /init/i,
  /systemctl/i,
  /docker/i,
  /reg\s+delete/i,
  /reg\s+add/i,
];

export interface CommandSecurityConfig {
  commandTimeoutMs: number;
  maxOutputLength: number;
  requireConfirmation: boolean;
  allowedCommands: string[];
  blockedPatterns: RegExp[];
}

const DEFAULT_SECURITY_CONFIG: CommandSecurityConfig = {
  commandTimeoutMs: 30000,
  maxOutputLength: 50000,
  requireConfirmation: true,
  allowedCommands: ALLOWED_COMMANDS,
  blockedPatterns: BLOCKED_PATTERNS,
};

export class CommandTool implements ITool {
  private securityConfig: CommandSecurityConfig;
  private securityManager: SecurityManager;

  constructor(securityManager: SecurityManager, config?: Partial<CommandSecurityConfig>) {
    this.securityManager = securityManager;
    this.securityConfig = { ...DEFAULT_SECURITY_CONFIG, ...config };
  }

  getName(): string {
    return 'execute_command';
  }

  getDefinition(): { name: string; description: string; parameters: Record<string, ToolParameter> } {
    return {
      name: 'execute_command',
      description: '执行 shell 命令。只允许安全的只读命令。用于文件操作、git 状态查看、搜索等。',
      parameters: {
        command: {
          type: 'string',
          description: '要执行的 shell 命令',
          required: true,
        },
        cwd: {
          type: 'string',
          description: '工作目录（默认为仓库根目录）',
          required: false,
        },
      },
    };
  }

  async execute(args: Record<string, unknown>, _securityManager?: SecurityManager): Promise<string> {
    const command = String(args.command || '');
    const cwd = args.cwd ? String(args.cwd) : (getVaultBasePath() || undefined);

    if (!command.trim()) {
      return JSON.stringify({ error: '命令为空' });
    }

    const validationError = this.validateCommand(command);
    if (validationError) {
      return JSON.stringify({ error: validationError });
    }

    if (this.securityConfig.requireConfirmation) {
      const confirmed = await ConfirmDialog.show({
        title: '执行命令',
        message: `是否允许执行以下命令？\n\n\`${command}\``,
        confirmText: '允许',
        cancelText: '拒绝',
        confirmClass: 'trae-confirm-warn-btn',
      });
      if (!confirmed) {
        return JSON.stringify({ error: '用户已拒绝执行命令' });
      }
    }

    const timeoutMs = this.securityConfig.commandTimeoutMs;
    const maxOutput = this.securityConfig.maxOutputLength;

    try {
      const execOptions: import('child_process').ExecOptions = {
        cwd,
        timeout: timeoutMs,
        maxBuffer: maxOutput,
        windowsHide: true,
      };
      if (process.platform === 'win32') {
        execOptions.shell = process.env.COMSPEC || 'cmd.exe';
      }
      const execResult = await execAsync(command, execOptions) as { stdout: string; stderr: string };
      const { stdout, stderr } = execResult;

      let output = stdout;
      if (stderr) {
        output += '\n--- stderr ---\n' + stderr;
      }

      if (output.length > maxOutput) {
        output = output.slice(0, maxOutput) + '\n... [输出已截断]';
      }

      return output || '（输出为空）';
    } catch (err: unknown) {
      const error = err as { killed?: boolean; message?: string; stderr?: string };
      if (error.killed) {
        return JSON.stringify({ error: `命令执行超时（${timeoutMs}毫秒）` });
      }
      return JSON.stringify({ error: error.message || '命令执行失败', stderr: error.stderr || '' });
    }
  }

  private validateCommand(command: string): string | null {
    const trimmed = command.trim();

    for (const pattern of this.securityConfig.blockedPatterns) {
      if (pattern.test(trimmed)) {
        return `命令被阻止：匹配禁止模式 /${pattern.source}/`;
      }
    }

    const isAllowed = this.securityConfig.allowedCommands.some(allowed => {
      return trimmed.startsWith(allowed);
    });

    if (!isAllowed) {
      return `命令不在允许列表中。允许的命令：${this.securityConfig.allowedCommands.join(', ')}`;
    }

    return null;
  }

  updateSecurityConfig(config: Partial<CommandSecurityConfig>): void {
    this.securityConfig = { ...this.securityConfig, ...config };
  }
}
