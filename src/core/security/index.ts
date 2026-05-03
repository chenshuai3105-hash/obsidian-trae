import { ApprovalRequest } from '../../types';

export type ApprovalType = 'file_write' | 'file_read' | 'command_exec' | 'tool_call';

export interface SecurityPolicy {
  requireApprovalForFileWrite: boolean;
  requireApprovalForFileRead: boolean;
  requireApprovalForCommand: boolean;
  allowedDirectories: string[];
  blockedDirectories: string[];
  vaultRoot: string;
  restrictToVault: boolean;
}

export class SecurityManager {
  private policy: SecurityPolicy;
  private pendingApprovals: Map<string, ApprovalRequest>;

  constructor(policy: SecurityPolicy) {
    this.policy = policy;
    this.pendingApprovals = new Map();
  }

  setPolicy(policy: SecurityPolicy): void {
    this.policy = policy;
  }

  getPolicy(): SecurityPolicy {
    return { ...this.policy };
  }

  async checkFileRead(path: string): Promise<boolean> {
    if (!this.isPathAllowed(path)) {
      return false;
    }
    if (this.policy.requireApprovalForFileRead) {
      return this.requestApproval({
        id: `read-${Date.now()}`,
        type: 'file_read',
        description: `Read file: ${path}`,
        details: { path },
        timestamp: Date.now(),
      });
    }
    return true;
  }

  async checkFileWrite(path: string): Promise<boolean> {
    if (!this.isPathAllowed(path)) {
      return false;
    }
    if (this.policy.requireApprovalForFileWrite) {
      return this.requestApproval({
        id: `write-${Date.now()}`,
        type: 'file_write',
        description: `Write file: ${path}`,
        details: { path },
        timestamp: Date.now(),
      });
    }
    return true;
  }

  async checkCommandExec(command: string): Promise<boolean> {
    if (this.policy.requireApprovalForCommand) {
      return this.requestApproval({
        id: `cmd-${Date.now()}`,
        type: 'command_exec',
        description: `Execute command: ${command}`,
        details: { command },
        timestamp: Date.now(),
      });
    }
    return true;
  }

  async checkToolCall(toolName: string, args: Record<string, unknown>): Promise<boolean> {
    return this.requestApproval({
      id: `tool-${Date.now()}`,
      type: 'tool_call',
      description: `Call tool: ${toolName}`,
      details: { toolName, args },
      timestamp: Date.now(),
    });
  }

  private isPathAllowed(path: string): boolean {
    const normalizedPath = this.normalizePath(path);
    
    if (this.policy.restrictToVault && this.policy.vaultRoot) {
      const normalizedVaultRoot = this.normalizePath(this.policy.vaultRoot);
      if (!normalizedPath.startsWith(normalizedVaultRoot)) {
        return false;
      }
    }
    
    for (const blocked of this.policy.blockedDirectories) {
      if (normalizedPath.startsWith(this.normalizePath(blocked))) {
        return false;
      }
    }
    
    if (this.policy.allowedDirectories.length > 0) {
      for (const allowed of this.policy.allowedDirectories) {
        if (normalizedPath.startsWith(this.normalizePath(allowed))) {
          return true;
        }
      }
      return false;
    }
    
    return true;
  }

  private normalizePath(path: string): string {
    let normalized = path.toLowerCase();

    if (!normalized) return '';

    if (process.platform === 'win32') {
      normalized = normalized.replace(/\\/g, '/');
    }

    normalized = this.resolvePathSegments(normalized);

    if (!normalized.endsWith('/')) {
      normalized += '/';
    }

    return normalized;
  }

  private resolvePathSegments(p: string): string {
    const segments = p.split('/').filter(Boolean);
    const resolved: string[] = [];
    let isAbsolute = p.startsWith('/');

    if (segments.length > 0 && /^[a-z]:$/.test(segments[0])) {
      resolved.push(segments[0]);
      segments.shift();
      isAbsolute = true;
    }

    for (const seg of segments) {
      if (seg === '..') {
        resolved.pop();
      } else if (seg !== '.') {
        resolved.push(seg);
      }
    }

    return (isAbsolute ? '/' : '') + resolved.join('/');
  }

  private async requestApproval(request: ApprovalRequest): Promise<boolean> {
    this.pendingApprovals.set(request.id, request);
    
    return new Promise(resolve => {
      const modal = document.createElement('div');
      modal.className = 'trae-approval-modal';
      modal.innerHTML = `
        <div style="position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: var(--background-primary); border: 1px solid var(--background-modifier-border); border-radius: 8px; padding: 20px; z-index: 9999; box-shadow: 0 10px 40px rgba(0,0,0,0.3); min-width: 300px;">
          <h3 style="margin-bottom: 12px;">Action Requires Approval</h3>
          <p style="margin-bottom: 16px; color: var(--text-muted);">${request.description}</p>
          <div style="display: flex; gap: 8px; justify-content: flex-end;">
            <button id="trae-deny" style="padding: 8px 16px; background: var(--background-modifier-hover); color: var(--text-normal); border: none; border-radius: 4px; cursor: pointer;">Deny</button>
            <button id="trae-approve" style="padding: 8px 16px; background: var(--accent); color: white; border: none; border-radius: 4px; cursor: pointer;">Approve</button>
          </div>
        </div>
      `;
      
      document.body.appendChild(modal);
      
      document.getElementById('trae-approve')?.addEventListener('click', () => {
        document.body.removeChild(modal);
        this.pendingApprovals.delete(request.id);
        resolve(true);
      });
      
      document.getElementById('trae-deny')?.addEventListener('click', () => {
        document.body.removeChild(modal);
        this.pendingApprovals.delete(request.id);
        resolve(false);
      });
    });
  }

  getPendingApprovals(): ApprovalRequest[] {
    return Array.from(this.pendingApprovals.values());
  }

  clearPendingApproval(id: string): void {
    this.pendingApprovals.delete(id);
  }
}

export const DEFAULT_POLICY: SecurityPolicy = {
  requireApprovalForFileWrite: true,
  requireApprovalForFileRead: false,
  requireApprovalForCommand: true,
  allowedDirectories: [],
  blockedDirectories: [],
  vaultRoot: '',
  restrictToVault: true,
};