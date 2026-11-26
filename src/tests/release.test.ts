/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: MIT
 *
 * https://flow.riish.in
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getToolVersion } from '../utils/version.js';

const root = path.resolve(process.cwd());

async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await fs.readFile(path.join(root, file), 'utf8')) as T;
}

interface PackageJson {
  version: string;
  files: string[];
  scripts: Record<string, string>;
  license: string;
}

describe('Release packaging (P0-8)', () => {
  it('reports the same version that package.json declares', async () => {
    const pkg = await readJson<PackageJson>('package.json');
    await expect(getToolVersion()).resolves.toBe(pkg.version);
  });

  it('declares a plain semver version', async () => {
    const pkg = await readJson<PackageJson>('package.json');
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('publishes only runtime files: no tests, workspaces, artifacts or .assetflow', async () => {
    const pkg = await readJson<PackageJson>('package.json');
    const forbidden = ['src', 'src/tests', 'test-workspace-e2e', 'test-workspace-safety', 'artifacts', '.assetflow'];

    expect(pkg.files.length).toBeGreaterThan(0);
    for (const entry of pkg.files) {
      expect(forbidden).not.toContain(entry);
    }
  });

  it('gates a publish on lint, tests and build', async () => {
    const pkg = await readJson<PackageJson>('package.json');
    const gate = pkg.scripts['prepublishOnly'] ?? '';

    expect(gate).toContain('npm run lint');
    expect(gate).toContain('npm test');
    expect(gate).toContain('npm run build');
  });

  it('publishes with npm provenance', async () => {
    const workflow = await fs.readFile(path.join(root, '.github', 'workflows', 'release.yml'), 'utf8');

    expect(workflow).toContain('npm publish --provenance');
    expect(workflow).toContain('id-token: write');
    // Never publish to npm without a provenance-capable token scope.
    expect(workflow).not.toMatch(/run:\s*npm publish\s*$/m);
  });

  it('stays MIT', async () => {
    const pkg = await readJson<PackageJson>('package.json');
    expect(pkg.license).toBe('MIT');
  });
});
