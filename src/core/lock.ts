/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import fs from 'node:fs/promises';
import path from 'node:path';

/** A lock older than this is assumed to belong to a run that died. */
const STALE_MS = 10 * 60 * 1000;

export interface CacheLock {
  path: string;
  release: () => Promise<void>;
}

interface LockPayload {
  pid: number;
  startedAt: string;
}

function lockPath(projectRoot: string): string {
  return path.join(projectRoot, '.assetflow', 'cache.lock');
}

async function isStale(file: string): Promise<boolean> {
  try {
    const raw = await fs.readFile(file, 'utf8');
    const payload = JSON.parse(raw) as LockPayload;
    const started = Date.parse(payload.startedAt);
    if (Number.isNaN(started)) return true;
    return Date.now() - started > STALE_MS;
  } catch {
    // Unreadable or corrupt lock: treat as stale rather than deadlocking.
    return true;
  }
}

/**
 * Serialises cache writes between runs.
 *
 * The cache is a single JSON file that is read, merged and written back. Two
 * runs in the same repository (a developer and a watch daemon, or two CI jobs)
 * would otherwise interleave and silently drop each other's entries.
 *
 * Returns null when another live run holds the lock; the caller must then skip
 * the cache write rather than corrupt it.
 */
export async function acquireCacheLock(projectRoot: string): Promise<CacheLock | null> {
  const dir = path.join(projectRoot, '.assetflow');
  const file = lockPath(projectRoot);
  await fs.mkdir(dir, { recursive: true });

  if (await isStale(file)) {
    await fs.rm(file, { force: true }).catch(() => {});
  }

  try {
    const handle = await fs.open(file, 'wx');
    const payload: LockPayload = { pid: process.pid, startedAt: new Date().toISOString() };
    await handle.writeFile(JSON.stringify(payload));
    await handle.close();
  } catch {
    return null;
  }

  return {
    path: file,
    release: async () => {
      await fs.rm(file, { force: true }).catch(() => {});
    },
  };
}
