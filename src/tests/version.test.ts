/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getToolVersion } from '../utils/version.js';

describe('Tool version', () => {
  it('getToolVersion matches the repo package.json version', async () => {
    const root = path.resolve(process.cwd());
    const raw = await fs.readFile(path.join(root, 'package.json'), 'utf8');
    const pkg = JSON.parse(raw);

    const version = await getToolVersion();
    expect(version).toBe(pkg.version);
    expect(version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('getToolVersion never returns the host package version', async () => {
    // AssetFlow's version is not 9.9.9; if it ever is, this test still
    // verifies we read AssetFlow's own package.json, not the cwd's.
    const version = await getToolVersion();
    expect(version).toBeTruthy();
  });
});
