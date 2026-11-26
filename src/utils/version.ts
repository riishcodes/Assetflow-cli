/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

/**
 * Reads AssetFlow's own version from the package root.
 *
 * This must not read the host project's package.json. From the compiled
 * `dist/utils/version.js`, `../../package.json` resolves to the package root.
 */
export async function getToolVersion(): Promise<string> {
  try {
    const pkgPath = fileURLToPath(new URL('../../package.json', import.meta.url));
    const raw = await fs.readFile(pkgPath, 'utf8');
    const pkg = JSON.parse(raw);
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}
