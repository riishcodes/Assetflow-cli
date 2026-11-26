/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { AssetFlowConfig } from '../config/schema.js';
import type { CachedOutput } from './cache-manager.js';
import { writeFileAtomic } from './fsx.js';
import { getOutputSuffix } from './naming.js';
import type { ScannedFile } from './scanner.js';
import { getFileHash } from './hash.js';

export interface OptimizedFileResult {
  outputPath: string;
  relativePath: string;
  size: number;
  format: 'webp' | 'avif';
  width: number | null;
  height: number | null;
}

export interface OptimizationResult {
  originalPath: string;
  relativePath: string;
  originalSize: number;
  optimizedFiles: OptimizedFileResult[];
  success: boolean;
  error: string | null;
  hash?: string;
  skipped?: boolean;
  skippedLargerFiles?: { format: 'webp' | 'avif'; size: number }[];
  /** True only when the source was actually removed after durable outputs existed. */
  deletedSource?: boolean;
  /** Human-readable reason the source was kept even though deleteOriginal was true. */
  deleteSkippedReason?: string;
  /** Suffix applied to output names to avoid a same-basename collision. */
  outputSuffix?: string;
}

/**
 * Calculates adaptive quality based on original file size and dimensions.
 */
function getAdaptiveQuality(
  originalSize: number,
  width: number,
  baseQuality: number
): number {
  let quality = baseQuality;

  // Reduce quality slightly for very large files/dimensions (unnoticeable visually, huge savings)
  if (originalSize > 2 * 1024 * 1024 || width > 3000) {
    quality = Math.max(50, quality - 8);
  } else if (originalSize > 1024 * 1024 || width > 2000) {
    quality = Math.max(60, quality - 4);
  }

  // Preserve details in tiny images by keeping quality high
  if (originalSize < 50 * 1024) {
    quality = Math.min(98, quality + 5);
  }

  return Math.round(quality);
}

/**
 * Returns a suffix when another source image in the same directory shares the
 * same filesystem identity (for example hero.png and hero.jpg, or Hero.png and
 * hero.jpg on a case-insensitive volume). Without it both would write one
 * output file and silently overwrite each other.
 */
async function resolveOutputSuffix(
  file: ScannedFile,
  dirName: string,
  baseName: string
): Promise<string> {
  let entries: string[] = [];
  try {
    entries = await fs.readdir(dirName);
  } catch {
    return '';
  }
  return getOutputSuffix(entries, path.basename(file.absolutePath), baseName, file.extension);
}

/**
 * Optimizes a single image file, creating WebP, AVIF, or both formats,
 * including optional responsive variants.
 * 
 * @param file Scanned image file details
 * @param config Configuration options
 * @param projectRoot Root directory of the project
 * @param options Mode settings (e.g. dryRun, cachedHash)
 */
export async function optimizeImage(
  file: ScannedFile,
  config: AssetFlowConfig,
  projectRoot: string,
  options: { dryRun?: boolean; cachedHash?: string; cachedOutputs?: CachedOutput[] } = {}
): Promise<OptimizationResult> {
  const result: OptimizationResult = {
    originalPath: file.absolutePath,
    relativePath: file.relativePath,
    originalSize: 0,
    optimizedFiles: [],
    success: false,
    error: null,
  };

  try {
    const stats = await fs.stat(file.absolutePath);
    result.originalSize = stats.size;

    // Load image into sharp metadata inspector
    const sharpInstance = sharp(file.absolutePath);
    const metadata = await sharpInstance.metadata();

    // EXIF orientations 5-8 rotate the image by 90 degrees, so the logical
    // width and height are swapped relative to the stored dimensions.
    const orientation = metadata.orientation ?? 1;
    const swapDimensions = orientation >= 5 && orientation <= 8;
    const originalWidth = (swapDimensions ? metadata.height : metadata.width) || 1920;
    const originalHeight = (swapDimensions ? metadata.width : metadata.height) || 1080;

    // Determine formats to output
    const formats: ('webp' | 'avif')[] = [];
    if (config.format === 'both') {
      formats.push('webp', 'avif');
    } else {
      formats.push(config.format);
    }

    // Determine target widths (sizes) to generate
    const targets: { width: number | null; label: string }[] = [];

    if (config.responsive && config.sizes && config.sizes.length > 0) {
      for (const size of config.sizes) {
        // Only generate widths less than or equal to original width (no upscaling)
        if (size <= originalWidth) {
          targets.push({ width: size, label: `-${size}` });
        }
      }
      // If all configured sizes are larger than the original image, output at original size
      if (targets.length === 0) {
        targets.push({ width: null, label: '' });
      }
    } else {
      targets.push({ width: null, label: '' });
    }

    const dirName = path.dirname(file.absolutePath);
    const baseName = path.basename(file.absolutePath, path.extname(file.absolutePath));
    const outputSuffix = await resolveOutputSuffix(file, dirName, baseName);
    const outputBase = `${baseName}${outputSuffix}`;
    result.outputSuffix = outputSuffix;

    // Caching/Skip Check Hashing
    const currentHash = await getFileHash(file.absolutePath);
    result.hash = currentHash;

    if (!config.force && options.cachedHash === currentHash) {
      // A cache hit requires more than an existing file: it must be the file we
      // recorded (same path, same size). Otherwise a truncated output left by a
      // crash would be trusted forever.
      const recorded = new Map((options.cachedOutputs ?? []).map((output) => [output.path, output]));
      let allExist = true;
      const cachedFiles: OptimizedFileResult[] = [];
      for (const format of formats) {
        for (const target of targets) {
          const outputExt = `.${format}`;
          const outputFilename = `${outputBase}${target.label}${outputExt}`;
          const outputPath = path.join(dirName, outputFilename);
          const relativeOutputPath = path.relative(projectRoot, outputPath).replace(/\\/g, '/');

          try {
            const outStats = await fs.stat(outputPath);
            const expected = recorded.get(relativeOutputPath);
            if (!expected || expected.size !== outStats.size || expected.format !== format) {
              allExist = false;
              break;
            }

            const targetWidth = target.width || originalWidth;
            const targetHeight = target.width
              ? Math.round((originalHeight / originalWidth) * target.width)
              : originalHeight;

            cachedFiles.push({
              outputPath,
              relativePath: relativeOutputPath,
              size: outStats.size,
              format,
              width: targetWidth,
              height: targetHeight,
            });
          } catch {
            allExist = false;
            break;
          }
        }
        if (!allExist) break;
      }

      if (allExist) {
        result.optimizedFiles = cachedFiles;
        result.success = true;
        result.skipped = true;
        return result;
      }
    }

    // Process formats and targets combinations
    for (const format of formats) {
      for (const target of targets) {
        let pipeline = sharp(file.absolutePath).rotate();

        // Keep everything when the user asked for it. Otherwise strip privacy
        // metadata (EXIF/GPS) but treat colour management separately: an
        // embedded ICC profile is part of how the image is meant to render, so
        // dropping it shifts colours on wide-gamut sources.
        if (config.keepMetadata) {
          pipeline = pipeline.keepMetadata();
        } else if (config.colorProfile === 'srgb') {
          pipeline = pipeline.withIccProfile('srgb');
        } else {
          pipeline = pipeline.keepIccProfile();
        }

        // Apply aspect-ratio preserving resizing
        let targetWidth: number | null = null;
        let targetHeight: number | null = null;

        if (target.width) {
          targetWidth = target.width;
          // Calculate proportional height to log accurately
          targetHeight = Math.round((originalHeight / originalWidth) * target.width);
          pipeline = pipeline.resize({
            width: targetWidth,
            withoutEnlargement: true,
          });
        } else {
          targetWidth = originalWidth;
          targetHeight = originalHeight;
        }

        // Calculate adaptive quality for this specific output format and size
        const adaptiveQuality = getAdaptiveQuality(
          result.originalSize,
          targetWidth,
          config.quality
        );

        // Apply format-specific encoding settings
        if (format === 'webp') {
          pipeline = pipeline.webp({ quality: adaptiveQuality });
        } else {
          pipeline = pipeline.avif({ quality: adaptiveQuality });
        }

        // Output destination path
        const outputExt = `.${format}`;
        const outputFilename = `${outputBase}${target.label}${outputExt}`;
        const outputPath = path.join(dirName, outputFilename);
        const relativeOutputPath = path.relative(projectRoot, outputPath).replace(/\\/g, '/');

        // Process in-memory first for size comparison
        const buffer = await pipeline.toBuffer();
        const outputSize = buffer.length;

        if (outputSize >= result.originalSize) {
          if (!result.skippedLargerFiles) {
            result.skippedLargerFiles = [];
          }
          result.skippedLargerFiles.push({ format, size: outputSize });
        } else {
          if (!options.dryRun) {
            // Atomic: the target is either the complete output or untouched.
            await writeFileAtomic(outputPath, buffer);
          }

          result.optimizedFiles.push({
            outputPath,
            relativePath: relativeOutputPath,
            size: outputSize,
            format,
            width: targetWidth,
            height: targetHeight,
          });
        }
      }
    }

    // Delete the original only when every requested format has a durable
    // output. Otherwise a skipped (larger) encode would destroy the source.
    if (config.deleteOriginal && !options.dryRun) {
      const requestedFormats = formats;
      const writtenFormats = new Set(result.optimizedFiles.map((f) => f.format));
      const hasEveryFormat = requestedFormats.every((format) => writtenFormats.has(format));
      let canDelete = result.optimizedFiles.length > 0 && hasEveryFormat;

      if (canDelete) {
        for (const output of result.optimizedFiles) {
          try {
            const outputStats = await fs.stat(output.outputPath);
            if (outputStats.size !== output.size) {
              canDelete = false;
              result.deleteSkippedReason = `output size mismatch: ${output.relativePath}`;
              break;
            }
          } catch {
            canDelete = false;
            result.deleteSkippedReason = `output missing: ${output.relativePath}`;
            break;
          }
        }
      } else {
        result.deleteSkippedReason = 'no durable output replaced the source';
      }

      if (canDelete) {
        try {
          await fs.unlink(file.absolutePath);
          result.deletedSource = true;
        } catch (deleteError: any) {
          result.deleteSkippedReason = `failed to delete source: ${deleteError?.message || String(deleteError)}`;
        }
      }
    }

    result.success = true;
  } catch (err: any) {
    result.success = false;
    result.error = err.message || String(err);
  }

  return result;
}
