/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import fg from 'fast-glob';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isPhysicallyInside } from './fsx.js';

export interface ScannedFile {
  absolutePath: string;
  relativePath: string;
  extension: string;
}

export interface ScannerOptions {
  directories?: string[];
  ignore?: string[];
  extensions?: string[];
}

export interface ScanResult {
  files: ScannedFile[];
  /**
   * Candidates that resolved outside the project root (for example through a
   * symlinked directory) and were therefore refused. Surfaced to the user
   * instead of being skipped silently.
   */
  skippedOutsideRoot: string[];
}

/**
 * Scans directories recursively for target image formats, respecting ignore
 * rules, and refuses anything that resolves outside the project root.
 *
 * @param projectRoot Absolute path to the project root directory
 * @param options Scanner custom configuration
 */
export async function scanProject(
  projectRoot: string,
  options: ScannerOptions = {}
): Promise<ScanResult> {
  const dirs = options.directories && options.directories.length > 0
    ? options.directories
    : ['src', 'public', 'assets', 'images'];

  const ignorePatterns = options.ignore && options.ignore.length > 0
    ? options.ignore
    : ['node_modules', '.next', 'dist', 'build', 'coverage', '.git'];

  const exts = options.extensions && options.extensions.length > 0
    ? options.extensions
    : ['png', 'jpg', 'jpeg', 'webp', 'avif', 'svg']; // Scans all input & future-ready formats

  // Fast-glob expects forward slashes for glob patterns on all operating systems.
  const globPatterns: string[] = [];
  for (const dir of dirs) {
    const cleanDir = dir.replace(/\\/g, '/');
    const extPattern = exts.length === 1 ? exts[0] : `{${exts.join(',')}}`;
    globPatterns.push(`${cleanDir}/**/*.${extPattern}`);
    // Support case-insensitive extensions by matching both lowercase and uppercase variations.
    globPatterns.push(`${cleanDir}/**/*.${extPattern.toUpperCase()}`);
  }

  // Format ignore patterns to match fast-glob's folder structure checks.
  const processedIgnore = ignorePatterns.flatMap(pattern => {
    const clean = pattern.replace(/\\/g, '/');
    return [
      clean,
      `**/${clean}/**`,
      `${clean}/**`
    ];
  });

  const files = await fg(globPatterns, {
    cwd: projectRoot,
    absolute: true,
    ignore: processedIgnore,
    onlyFiles: true,
    stats: false,
    // Never descend into linked directories: their contents are not part of
    // this repository and must not be optimized (or deleted) from here.
    followSymbolicLinks: false,
  });

  // De-duplicate absolute paths to avoid overlap matches
  const uniqueFiles = Array.from(new Set(files));
  const realRoot = await fs.realpath(projectRoot);

  const accepted: ScannedFile[] = [];
  const skippedOutsideRoot: string[] = [];

  for (const absPath of uniqueFiles) {
    const relativePath = path.relative(projectRoot, absPath);

    // String containment first (cheap), then physical containment (authoritative).
    if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
      skippedOutsideRoot.push(relativePath.replace(/\\/g, '/'));
      continue;
    }
    if (!(await isPhysicallyInside(realRoot, path.resolve(absPath)))) {
      skippedOutsideRoot.push(relativePath.replace(/\\/g, '/'));
      continue;
    }

    accepted.push({
      absolutePath: path.resolve(absPath),
      relativePath: relativePath.replace(/\\/g, '/'), // uniform forward slashes
      extension: path.extname(absPath).slice(1).toLowerCase(),
    });
  }

  return { files: accepted, skippedOutsideRoot };
}

/**
 * Backwards-compatible entry point: returns only the accepted files.
 * Use `scanProject` when the skipped-outside-root list is needed.
 */
export async function scanDirectories(
  projectRoot: string,
  options: ScannerOptions = {}
): Promise<ScannedFile[]> {
  const { files } = await scanProject(projectRoot, options);
  return files;
}
