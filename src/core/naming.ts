/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import path from 'node:path';

const SOURCE_EXTENSIONS = ['png', 'jpg', 'jpeg'];

/**
 * Filesystem identity for a base name.
 *
 * Comparing base names with `===` is a string comparison; the filesystem
 * compares case-insensitively on NTFS and on default APFS volumes. `Hero` and
 * `hero` are therefore the SAME output file there, and the second write
 * silently destroys the first. NFC normalization matters too: macOS returns
 * decomposed (NFD) file names from readdir, so "café" can look different from
 * "café" to a naive comparison.
 */
export function collisionKey(baseName: string): string {
  return baseName.normalize('NFC').toLowerCase();
}

/**
 * Returns the suffix to append to an output base name, or an empty string.
 *
 * The suffix is applied only when another source image in the same directory
 * shares this one's collision key, so existing output paths keep working for
 * the (overwhelmingly common) non-colliding case.
 */
export function getOutputSuffix(
  entries: string[],
  currentFile: string,
  baseName: string,
  extension: string
): string {
  const key = collisionKey(baseName);
  const current = collisionKey(currentFile);

  const hasCollision = entries.some((entry) => {
    if (collisionKey(entry) === current) return false;
    const ext = path.extname(entry).slice(1).toLowerCase();
    if (!SOURCE_EXTENSIONS.includes(ext)) return false;
    return collisionKey(path.basename(entry, path.extname(entry))) === key;
  });

  return hasCollision ? `-${extension}` : '';
}
