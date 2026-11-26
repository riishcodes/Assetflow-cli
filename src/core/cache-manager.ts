/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { formatSize } from '../utils/metrics.js';

/** Bumped when the cache shape changes. Old caches are ignored, not migrated. */
export const CACHE_VERSION = 2;

export interface CachedOutput {
  path: string;
  size: number;
  format: 'webp' | 'avif';
  width: number | null;
  height: number | null;
}

export interface CacheData {
  /** Cache shape version. Older caches are treated as a miss, never trusted. */
  version?: number;
  images: number;
  totalSize: string;
  totalSizeBytes?: number;
  healthScore: number;
  timestamp: string;
  hashes: Record<string, string>;
  /**
   * Tool + encoder + policy fingerprint. When this differs from the current
   * run, cached source hashes must not be trusted.
   */
  fingerprint?: string;
  /**
   * What we promised to write, per source. A cache hit is only valid when the
   * file on disk still has the recorded size - otherwise a truncated output
   * (crash, full disk) would be trusted forever.
   */
  outputs?: Record<string, CachedOutput[]>;
}

/**
 * Loads cached fingerprint details if available.
 * @param projectRoot Root directory of the project
 * @returns Cached data or null if not present/corrupt
 */
export async function readCache(projectRoot: string): Promise<CacheData | null> {
  const cachePath = path.join(projectRoot, '.assetflow', 'cache.json');
  try {
    const raw = await fs.readFile(cachePath, 'utf8');
    const parsed = JSON.parse(raw) as CacheData;
    // Enforce fallback value for hashes dictionary
    if (!parsed.hashes) {
      parsed.hashes = {};
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Writes or updates the cache fingerprint in .assetflow/cache.json.
 * @param projectRoot Root directory of the project
 * @param data Metrics to cache
 */
export async function writeCache(projectRoot: string, data: Omit<CacheData, 'timestamp'>): Promise<void> {
  const cacheDir = path.join(projectRoot, '.assetflow');
  const cachePath = path.join(cacheDir, 'cache.json');

  try {
    // Ensure cache directory exists
    await fs.mkdir(cacheDir, { recursive: true });

    const fullData: CacheData = {
      ...data,
      version: CACHE_VERSION,
      timestamp: new Date().toISOString(),
    };

    await fs.writeFile(cachePath, JSON.stringify(fullData, null, 2), 'utf8');
  } catch (error) {
    // Ignore cache writing errors during normal operations to avoid halting execution
  }
}

/**
 * Helper to compute cache delta comparison between current run and historical cache.
 */
export interface CacheComparison {
  previousScore: number | null;
  currentScore: number;
  scoreImprovement: number | null;
  sizeSavedBytes: number | null;
  imageCountDelta: number | null;
}

export function compareCache(currentScore: number, currentSize: number, currentImages: number, previous: CacheData | null): CacheComparison {
  if (!previous) {
    return {
      previousScore: null,
      currentScore,
      scoreImprovement: null,
      sizeSavedBytes: null,
      imageCountDelta: null,
    };
  }

  const scoreImprovement = currentScore - previous.healthScore;

  // Compute size saved using raw bytes if available, or fall back to 0
  const prevBytes = previous.totalSizeBytes !== undefined ? previous.totalSizeBytes : 0;
  const sizeSavedBytes = prevBytes > 0 ? Math.max(0, prevBytes - currentSize) : null;
  const imageCountDelta = currentImages - previous.images;

  return {
    previousScore: previous.healthScore,
    currentScore,
    scoreImprovement,
    sizeSavedBytes,
    imageCountDelta,
  };
}
