/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import crypto from 'node:crypto';
import sharp from 'sharp';
import type { AssetFlowConfig } from '../config/schema.js';
import { getToolVersion } from '../utils/version.js';

/**
 * Identifies the encoder build. A sharp/libvips upgrade can change output
 * bytes, so a cache entry from a different build must not be reused.
 */
export function getEncoderFingerprint(): string {
  return JSON.stringify({
    sharp: sharp.versions.sharp,
    vips: sharp.versions.vips,
    platform: process.platform,
    arch: process.arch,
  });
}

/**
 * Hashes only the settings that can change the encoded bytes.
 * Options such as directories, ignore, watch, and deleteOriginal do not.
 */
export function getPolicyHash(config: AssetFlowConfig): string {
  const policy = {
    format: config.format,
    quality: config.quality,
    preset: config.preset,
    responsive: config.responsive,
    sizes: config.sizes,
    keepMetadata: config.keepMetadata,
    // Colour handling changes the output bytes (an embedded ICC profile is
    // part of the file), so it belongs to the policy that invalidates cache.
    colorProfile: config.colorProfile,
  };
  return crypto.createHash('sha256').update(JSON.stringify(policy)).digest('hex');
}

/**
 * The cache key for a whole run: tool version + encoder build + policy.
 */
export async function getCacheFingerprint(config: AssetFlowConfig): Promise<string> {
  return `${await getToolVersion()}|${getEncoderFingerprint()}|${getPolicyHash(config)}`;
}
