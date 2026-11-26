import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { scanDirectories, scanProject } from '../core/scanner.js';
import { isPhysicallyInside } from '../core/fsx.js';
import { setupTestWorkspace, cleanupTestWorkspace, getWorkspaceRoot } from './helpers.js';

describe('Recursive Image Scanner', () => {
  const root = getWorkspaceRoot('scanner');

  beforeAll(async () => {
    await setupTestWorkspace('scanner');
  });

  afterAll(async () => {
    await cleanupTestWorkspace('scanner');
  });

  it('should find candidate source images in configured folders', async () => {
    const files = await scanDirectories(root);

    // Should find src/avatar.jpg and public/images/hero.png
    expect(files.length).toBeGreaterThanOrEqual(2);

    const relativePaths = files.map((f) => f.relativePath);
    expect(relativePaths).toContain('public/images/hero.png');
    expect(relativePaths).toContain('src/avatar.jpg');
  });

  it('should strictly ignore files inside node_modules directory', async () => {
    const files = await scanDirectories(root);
    const relativePaths = files.map((f) => f.relativePath);

    // Verify node_modules file is excluded
    const hasIgnoredDep = relativePaths.some(p => p.includes('node_modules'));
    expect(hasIgnoredDep).toBe(false);
  });

  it('should respect custom directories list', async () => {
    const files = await scanDirectories(root, {
      directories: ['src'],
    });

    const relativePaths = files.map((f) => f.relativePath);
    expect(relativePaths).toContain('src/avatar.jpg');
    expect(relativePaths).not.toContain('public/images/hero.png');
  });

  it('should respect custom ignore patterns', async () => {
    const files = await scanDirectories(root, {
      ignore: ['src'],
    });

    const relativePaths = files.map((f) => f.relativePath);
    expect(relativePaths).not.toContain('src/avatar.jpg');
    expect(relativePaths).toContain('public/images/hero.png');
  });

  describe('root containment (S2)', () => {
    const outside = path.resolve(process.cwd(), 'test-workspace-scanner-outside');
    const linkDir = path.join(root, 'public', 'linked');
    let linked = false;

    beforeAll(async () => {
      await fs.rm(outside, { recursive: true, force: true });
      await fs.mkdir(outside, { recursive: true });
      await fs.writeFile(path.join(outside, 'secret.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      try {
        await fs.symlink(outside, linkDir, 'dir');
        linked = true;
      } catch {
        // Windows without the symlink privilege: a junction needs no elevation.
        try {
          execFileSync('cmd', ['/c', 'mklink', '/J', linkDir, outside], { stdio: 'ignore' });
          linked = true;
        } catch {
          linked = false;
        }
      }
    });

    afterAll(async () => {
      await fs.rm(linkDir, { recursive: true, force: true }).catch(() => {});
      await fs.rm(outside, { recursive: true, force: true });
    });

    it('never returns a file that resolves outside the project root', async () => {
      if (!linked) {
        console.warn('skipped: cannot create a symlink in this environment');
        return;
      }

      const { files, skippedOutsideRoot } = await scanProject(root, { directories: ['public'] });
      const relativePaths = files.map((f) => f.relativePath);

      expect(relativePaths.some((p) => p.includes('linked'))).toBe(false);

      // Two independent layers: the walker does not descend into links, and the
      // authoritative realpath check refuses the resolved target even if it did.
      const realRoot = await fs.realpath(root);
      expect(await isPhysicallyInside(realRoot, path.join(linkDir, 'secret.png'))).toBe(false);
      expect(skippedOutsideRoot.length + relativePaths.length).toBeGreaterThan(0);
    });
  });
});
