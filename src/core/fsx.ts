/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Writes a file such that the target is either the complete new content or
 * unchanged. `fs.writeFile` on the final path leaves a truncated file behind
 * when the process is killed, the disk fills up, or the encoder crashes
 * mid-write - and a truncated output that merely *exists* would then be
 * trusted by the cache.
 *
 * The temporary file lives in the same directory so the final rename stays on
 * one device, where rename is atomic.
 */
export async function writeFileAtomic(target: string, data: Buffer): Promise<void> {
  const tmp = `${target}.assetflow-tmp-${crypto.randomBytes(4).toString('hex')}`;
  const handle = await fs.open(tmp, 'w');
  try {
    await handle.writeFile(data);
    await handle.sync();
  } finally {
    await handle.close();
  }

  try {
    await fs.rename(tmp, target);
  } catch (error) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    throw error;
  }
}

/**
 * True only when `file` resolves to a location inside `realRoot`.
 *
 * `path.relative()` alone is not containment: a symlinked directory inside the
 * project resolves outside it while still producing a relative path that looks
 * internal. Every candidate must be checked against its real path.
 *
 * `realRoot` is expected to be already resolved with `fs.realpath`.
 */
export async function isPhysicallyInside(realRoot: string, file: string): Promise<boolean> {
  try {
    const realFile = await fs.realpath(file);
    const relative = path.relative(realRoot, realFile);
    return (
      relative !== '' &&
      !relative.startsWith(`..${path.sep}`) &&
      relative !== '..' &&
      !path.isAbsolute(relative)
    );
  } catch {
    // Broken link, permission error, or a path that vanished mid-scan.
    return false;
  }
}
