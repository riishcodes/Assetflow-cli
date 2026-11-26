/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Runs git in the project root. `node:child_process` instead of a process
 * abstraction library: four commands do not justify a runtime dependency.
 */
async function git(projectRoot: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd: projectRoot,
    maxBuffer: 16 * 1024 * 1024,
  });
  return stdout;
}

/**
 * Detects new, modified, or staged files tracked by git.
 * Falls back gracefully to returning null if directory is not a git repository.
 * 
 * @param projectRoot Base directory of the project
 * @returns Array of relative file paths, or null if Git is not available
 */
export async function getChangedFiles(projectRoot: string): Promise<string[] | null> {
  try {
    // Verify if directory is in a git repository
    await git(projectRoot, ['rev-parse', '--is-inside-work-tree']);

    // 1. Get unstaged modifications
    const unstaged = await git(projectRoot, ['diff', '--name-only']);

    // 2. Get staged modifications
    const staged = await git(projectRoot, ['diff', '--cached', '--name-only']);

    // 3. Get untracked new files
    const untracked = await git(projectRoot, ['ls-files', '--others', '--exclude-standard']);

    // Combine all list outputs, split by line, clean whitespace, and deduplicate
    const combinedList = new Set<string>();

    const parseAndAdd = (output: string) => {
      output
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0)
        .forEach(line => combinedList.add(line));
    };

    parseAndAdd(unstaged);
    parseAndAdd(staged);
    parseAndAdd(untracked);

    const resultPaths: string[] = [];

    // Filter to ensure target files exist on the filesystem and do not escape root
    for (const relPath of combinedList) {
      const absPath = path.resolve(projectRoot, relPath);
      const normalizedRel = path.relative(projectRoot, absPath).replace(/\\/g, '/');
      
      if (normalizedRel.startsWith('..') || path.isAbsolute(normalizedRel)) {
        continue; // Skip any path traversal attempt
      }

      try {
        const stats = await fs.stat(absPath);
        if (stats.isFile()) {
          resultPaths.push(normalizedRel);
        }
      } catch {
        // File does not exist, was likely deleted
      }
    }

    return resultPaths;
  } catch (error) {
    // Return null to signify that Git environment checks failed (e.g. git command missing or non-git repo)
    return null;
  }
}
