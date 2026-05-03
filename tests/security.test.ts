import { SecurityManager, DEFAULT_POLICY, SecurityPolicy } from '../src/core/security';

function createPolicy(overrides: Partial<SecurityPolicy> = {}): SecurityPolicy {
  return { ...DEFAULT_POLICY, ...overrides };
}

describe('SecurityManager', () => {
  describe('constructor with default policy', () => {
    it('creates a valid instance', () => {
      const sm = new SecurityManager(createPolicy());
      expect(sm).toBeInstanceOf(SecurityManager);
    });
  });

  describe('getPolicy', () => {
    it('returns the current policy', () => {
      const policy = createPolicy({ restrictToVault: true, vaultRoot: '/vault/' });
      const sm = new SecurityManager(policy);
      const retrieved = sm.getPolicy();
      expect(retrieved.restrictToVault).toBe(true);
      expect(retrieved.vaultRoot).toBe('/vault/');
    });

    it('returns a copy, not the original', () => {
      const policy = createPolicy();
      const sm = new SecurityManager(policy);
      const retrieved = sm.getPolicy();
      retrieved.vaultRoot = '/modified/';
      expect(policy.vaultRoot).toBe('');
    });
  });

  describe('setPolicy', () => {
    it('updates the policy', () => {
      const sm = new SecurityManager(createPolicy({ restrictToVault: false }));
      sm.setPolicy(createPolicy({ restrictToVault: true, vaultRoot: '/new/' }));
      const policy = sm.getPolicy();
      expect(policy.restrictToVault).toBe(true);
      expect(policy.vaultRoot).toBe('/new/');
    });
  });

  describe('checkFileRead', () => {
    it('allows read when path is allowed and approval not required', async () => {
      const sm = new SecurityManager(createPolicy({
        allowedDirectories: ['/'],
        requireApprovalForFileRead: false,
      }));
      await expect(sm.checkFileRead('/test.md')).resolves.toBe(true);
    });

    it('denies read when path is not allowed', async () => {
      const sm = new SecurityManager(createPolicy({
        allowedDirectories: ['/safe/'],
        requireApprovalForFileRead: false,
      }));
      await expect(sm.checkFileRead('/unsafe/file.md')).resolves.toBe(false);
    });
  });

  describe('checkFileWrite', () => {
    it('allows write when path is allowed and approval not required', async () => {
      const sm = new SecurityManager(createPolicy({
        allowedDirectories: ['/'],
        requireApprovalForFileWrite: false,
      }));
      await expect(sm.checkFileWrite('/test.md')).resolves.toBe(true);
    });

    it('denies write when path is not allowed', async () => {
      const sm = new SecurityManager(createPolicy({
        allowedDirectories: ['/safe/'],
        requireApprovalForFileWrite: false,
      }));
      await expect(sm.checkFileWrite('/unsafe/file.md')).resolves.toBe(false);
    });
  });

  describe('checkCommandExec', () => {
    it('allows command when approval not required', async () => {
      const sm = new SecurityManager(createPolicy({
        requireApprovalForCommand: false,
      }));
      await expect(sm.checkCommandExec('ls -la')).resolves.toBe(true);
    });
  });

  describe('vault root restriction', () => {
    it('allows access within vault root', async () => {
      const sm = new SecurityManager(createPolicy({
        restrictToVault: true,
        vaultRoot: '/my-vault/',
        requireApprovalForFileWrite: false,
      }));
      await expect(sm.checkFileWrite('/my-vault/file.md')).resolves.toBe(true);
    });

    it('denies access outside vault root', async () => {
      const sm = new SecurityManager(createPolicy({
        restrictToVault: true,
        vaultRoot: '/my-vault/',
        requireApprovalForFileWrite: false,
      }));
      await expect(sm.checkFileWrite('/outside/file.md')).resolves.toBe(false);
    });
  });

  describe('blocked directories', () => {
    it('denies access to blocked directories even when allowed', async () => {
      const sm = new SecurityManager(createPolicy({
        allowedDirectories: ['/'],
        blockedDirectories: ['/secret/'],
        requireApprovalForFileWrite: false,
      }));
      await expect(sm.checkFileWrite('/secret/file.md')).resolves.toBe(false);
    });

    it('blocks path traversal attempts', async () => {
      const sm = new SecurityManager(createPolicy({
        allowedDirectories: ['/safe/'],
        blockedDirectories: ['/etc/'],
        requireApprovalForFileWrite: false,
      }));
      await expect(sm.checkFileWrite('/safe/../../etc/passwd')).resolves.toBe(false);
    });
  });

  describe('empty path handling', () => {
    it('rejects empty path with restricted directories', async () => {
      const sm = new SecurityManager(createPolicy({
        allowedDirectories: ['/safe/'],
        requireApprovalForFileWrite: false,
      }));
      await expect(sm.checkFileWrite('')).resolves.toBe(false);
    });
  });

  describe('getPendingApprovals', () => {
    it('returns empty array initially', () => {
      const sm = new SecurityManager(createPolicy());
      expect(sm.getPendingApprovals()).toEqual([]);
    });
  });

  describe('DEFAULT_POLICY', () => {
    it('has all required fields', () => {
      expect(DEFAULT_POLICY.requireApprovalForFileWrite).toBe(true);
      expect(DEFAULT_POLICY.requireApprovalForFileRead).toBe(false);
      expect(DEFAULT_POLICY.requireApprovalForCommand).toBe(true);
      expect(DEFAULT_POLICY.allowedDirectories).toEqual([]);
      expect(DEFAULT_POLICY.blockedDirectories).toEqual([]);
      expect(DEFAULT_POLICY.restrictToVault).toBe(true);
    });
  });
});
