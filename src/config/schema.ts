/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import { z } from 'zod';

export const ConfigSchema = z.object({
  quality: z.number().int().min(1).max(100).default(80),
  format: z.enum(['webp', 'avif', 'both']).default('webp'),
  deleteOriginal: z.boolean().default(false),
  watch: z.boolean().default(false),
  directories: z.array(z.string()).default(['src', 'public', 'assets', 'images']),
  ignore: z.array(z.string()).default([
    'node_modules',
    '.next',
    'dist',
    'build',
    'coverage',
    '.git'
  ]),
  preset: z.enum(['balanced', 'quality', 'compression']).default('balanced'),
  keepMetadata: z.boolean().default(false),
  /**
   * Colour management is not privacy metadata. Stripping an embedded ICC
   * profile (for example Display-P3) silently shifts colour in browsers, so
   * the default preserves it. `srgb` converts wide-gamut sources to sRGB.
   */
  colorProfile: z.enum(['keep', 'srgb']).default('keep'),
  responsive: z.boolean().default(false),
  sizes: z.array(z.number().int().positive()).default([640, 1280, 1920]),
  force: z.boolean().default(false),
  /**
   * Budgets are frozen from the current tree by `init`, so a team can adopt the
   * gate without a cleanup project: today's weight passes, tomorrow's regression
   * does not.
   */
  budgets: z
    .object({
      totalBytes: z.number().int().nonnegative().optional(),
      maxFileBytes: z.number().int().positive().optional(),
      requireModernFormat: z.boolean().default(false),
      /** Paths exempt from every rule, for third-party assets you cannot change. */
      ignore: z.array(z.string()).default([]),
    })
    .default({}),
  check: z
    .object({
      failOn: z.enum(['error', 'warning']).default('error'),
      ignore: z.array(z.string()).default([]),
    })
    .default({}),
});

export type AssetFlowConfig = z.infer<typeof ConfigSchema>;

// Returns default configuration values
export function getDefaultConfig(): AssetFlowConfig {
  return ConfigSchema.parse({});
}
