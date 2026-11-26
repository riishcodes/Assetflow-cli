/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { optimizeImage, type OptimizationResult } from '../core/optimizer.js';
import { logFileOptimization } from '../utils/logger.js';
import { exportReportJson } from '../utils/report-exporter.js';
import { setupTestWorkspace, cleanupTestWorkspace, getWorkspaceRoot } from './helpers.js';
import { getDefaultConfig } from '../config/schema.js';

const exists = async (filePath: string): Promise<boolean> =>
  fs.stat(filePath).then(() => true).catch(() => false);

describe('P0 safety regressions', () => {
  const root = getWorkspaceRoot('safety');
  const safetyDir = path.join(root, 'safety');
  const collisionDir = path.join(root, 'collision');
  const exifDir = path.join(root, 'exif');

  beforeAll(async () => {
    await setupTestWorkspace('safety');
    await fs.mkdir(safetyDir, { recursive: true });
    await fs.mkdir(collisionDir, { recursive: true });
    await fs.mkdir(exifDir, { recursive: true });

    // A 1x1 PNG is ~90 bytes; an AVIF of it is ~300 bytes, so AVIF is always
    // skipped as "larger" and no durable output is produced.
    await sharp({
      create: { width: 1, height: 1, channels: 3, background: { r: 255, g: 0, b: 0 } },
    })
      .png({ compressionLevel: 9 })
      .toFile(path.join(safetyDir, 'tiny.png'));

    // Uncompressed 300x300 PNG, large enough that WebP is always smaller.
    await sharp({
      create: { width: 300, height: 300, channels: 3, background: { r: 200, g: 40, b: 40 } },
    })
      .png({ compressionLevel: 0 })
      .toFile(path.join(safetyDir, 'big.png'));
  });

  afterAll(async () => {
    await cleanupTestWorkspace('safety');
  });

  describe('P0-1 deleteOriginal guard', () => {
    it('keeps the source when no output replaced it (AVIF larger than source)', async () => {
      const file = {
        absolutePath: path.join(safetyDir, 'tiny.png'),
        relativePath: 'safety/tiny.png',
        extension: 'png',
      };

      const config = getDefaultConfig();
      config.format = 'avif';
      config.deleteOriginal = true;

      const result = await optimizeImage(file, config, root);

      expect(result.success).toBe(true);
      expect(result.optimizedFiles.length).toBe(0);
      expect(result.deletedSource).toBeUndefined();
      expect(result.deleteSkippedReason).toBeTruthy();
      expect(await exists(file.absolutePath)).toBe(true);
    });

    it('keeps the source when one of two requested formats was skipped', async () => {
      const file = {
        absolutePath: path.join(safetyDir, 'tiny.png'),
        relativePath: 'safety/tiny.png',
        extension: 'png',
      };

      const config = getDefaultConfig();
      config.format = 'both';
      config.deleteOriginal = true;

      const result = await optimizeImage(file, config, root);

      expect(result.success).toBe(true);
      const written = result.optimizedFiles.map((f) => f.format);
      expect(written).toContain('webp');
      expect(written).not.toContain('avif');
      expect(result.deletedSource).toBeUndefined();
      expect(await exists(file.absolutePath)).toBe(true);
    });

    it('deletes the source only after a durable WebP output exists', async () => {
      const source = path.join(safetyDir, 'big.png');
      const output = path.join(safetyDir, 'big.webp');
      await fs.unlink(output).catch(() => {});

      const file = {
        absolutePath: source,
        relativePath: 'safety/big.png',
        extension: 'png',
      };

      const config = getDefaultConfig();
      config.format = 'webp';
      config.deleteOriginal = true;

      const result = await optimizeImage(file, config, root);

      expect(result.success).toBe(true);
      expect(result.optimizedFiles.length).toBe(1);
      expect(result.deletedSource).toBe(true);
      expect(await exists(output)).toBe(true);
      expect(await exists(source)).toBe(false);
    });

    it('never deletes during a dry run', async () => {
      const source = path.join(safetyDir, 'big.png');
      const file = {
        absolutePath: source,
        relativePath: 'safety/big.png',
        extension: 'png',
      };

      const config = getDefaultConfig();
      config.format = 'webp';
      config.deleteOriginal = true;

      // Re-create the source removed by the previous test.
      await sharp({
        create: { width: 300, height: 300, channels: 3, background: { r: 200, g: 40, b: 40 } },
      })
        .png({ compressionLevel: 0 })
        .toFile(source);

      const result = await optimizeImage(file, config, root, { dryRun: true });

      expect(result.success).toBe(true);
      expect(result.deletedSource).toBeUndefined();
      expect(await exists(source)).toBe(true);
    });
  });

  describe('P0-2 collision-safe output names', () => {
    it('does not overwrite same-basename sources with different extensions', async () => {
      await sharp({
        create: { width: 120, height: 120, channels: 3, background: { r: 255, g: 0, b: 0 } },
      })
        .png({ compressionLevel: 0 })
        .toFile(path.join(collisionDir, 'hero.png'));

      await sharp({
        create: { width: 120, height: 120, channels: 3, background: { r: 0, g: 0, b: 255 } },
      })
        .jpeg({ quality: 100 })
        .toFile(path.join(collisionDir, 'hero.jpg'));

      const config = getDefaultConfig();
      config.format = 'webp';

      const pngResult = await optimizeImage(
        {
          absolutePath: path.join(collisionDir, 'hero.png'),
          relativePath: 'collision/hero.png',
          extension: 'png',
        },
        config,
        root
      );
      const jpgResult = await optimizeImage(
        {
          absolutePath: path.join(collisionDir, 'hero.jpg'),
          relativePath: 'collision/hero.jpg',
          extension: 'jpg',
        },
        config,
        root
      );

      expect(pngResult.success).toBe(true);
      expect(jpgResult.success).toBe(true);
      expect(pngResult.outputSuffix).toBe('-png');
      expect(jpgResult.outputSuffix).toBe('-jpg');

      const pngOut = path.join(collisionDir, 'hero-png.webp');
      const jpgOut = path.join(collisionDir, 'hero-jpg.webp');
      expect(await exists(pngOut)).toBe(true);
      expect(await exists(jpgOut)).toBe(true);
      expect(await exists(path.join(collisionDir, 'hero.webp'))).toBe(false);

      // Different colors prove neither output overwrote the other.
      const pngStats = await sharp(pngOut).stats();
      const jpgStats = await sharp(jpgOut).stats();
      expect(pngStats.channels[0].mean).toBeGreaterThan(200);
      expect(jpgStats.channels[2].mean).toBeGreaterThan(200);
    });

    it('keeps the legacy name for a lone source', async () => {
      const lone = path.join(collisionDir, 'solo.png');
      await sharp({
        create: { width: 80, height: 80, channels: 3, background: { r: 0, g: 200, b: 0 } },
      })
        .png({ compressionLevel: 0 })
        .toFile(lone);

      const config = getDefaultConfig();
      config.format = 'webp';

      const result = await optimizeImage(
        { absolutePath: lone, relativePath: 'collision/solo.png', extension: 'png' },
        config,
        root
      );

      expect(result.success).toBe(true);
      expect(result.outputSuffix).toBe('');
      expect(await exists(path.join(collisionDir, 'solo.webp'))).toBe(true);
    });
  });

  describe('P0-3 EXIF orientation', () => {
    it('rotates a 40x20 orientation-6 JPEG to 20x40', async () => {
      const source = path.join(exifDir, 'portrait.jpg');
      await sharp({
        create: { width: 40, height: 20, channels: 3, background: { r: 255, g: 128, b: 0 } },
      })
        .jpeg({ quality: 90 })
        .withMetadata({ orientation: 6 })
        .toFile(source);

      const config = getDefaultConfig();
      config.format = 'webp';

      const result = await optimizeImage(
        { absolutePath: source, relativePath: 'exif/portrait.jpg', extension: 'jpg' },
        config,
        root
      );

      expect(result.success).toBe(true);
      expect(result.optimizedFiles.length).toBe(1);

      const meta = await sharp(result.optimizedFiles[0].outputPath).metadata();
      expect(meta.width).toBe(20);
      expect(meta.height).toBe(40);
    });

    it('applies orientation to the actual pixels', async () => {
      const source = path.join(exifDir, 'pixels.jpg');
      // 4x1: red on the left half, blue on the right half. Orientation 6
      // rotates 90 degrees clockwise, so red becomes the top row and blue
      // the bottom row.
      const pixels = Buffer.from([
        255, 0, 0, 255, 0, 0, // red
        0, 0, 255, 0, 0, 255, // blue
      ]);
      await sharp(pixels, { raw: { width: 4, height: 1, channels: 3 } })
        .jpeg({ quality: 100, chromaSubsampling: '4:4:4' })
        .withMetadata({ orientation: 6 })
        .toFile(source);

      const config = getDefaultConfig();
      config.format = 'webp';

      const result = await optimizeImage(
        { absolutePath: source, relativePath: 'exif/pixels.jpg', extension: 'jpg' },
        config,
        root
      );

      const output = result.optimizedFiles[0].outputPath;
      const { data, info } = await sharp(output).raw().toBuffer({ resolveWithObject: true });
      expect(info.width).toBe(1);
      expect(info.height).toBe(4);

      // Each output pixel spans one source pixel; JPEG 100/4:4:4 keeps flat
      // colors distinct enough to separate by channel mean.
      const top = [data[0], data[1], data[2]];
      const bottom = [data[9], data[10], data[11]];

      expect(top[0]).toBeGreaterThan(200); // red preserved at top
      expect(top[2]).toBeLessThan(60);
      expect(bottom[2]).toBeGreaterThan(200); // blue preserved at bottom
      expect(bottom[0]).toBeLessThan(60);
    });
  });

  describe('P0-1/P0-2 surfacing (log + report)', () => {
    const sampleResult = (overrides: Partial<OptimizationResult>): OptimizationResult => ({
      originalPath: path.join(safetyDir, 'hero.png'),
      relativePath: 'safety/hero.png',
      originalSize: 1000,
      optimizedFiles: [
        {
          outputPath: path.join(safetyDir, 'hero-png.webp'),
          relativePath: 'safety/hero-png.webp',
          size: 400,
          format: 'webp',
          width: 10,
          height: 10,
        },
      ],
      success: true,
      error: null,
      ...overrides,
    });

    it('logs why a source was kept', () => {
      const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
      logFileOptimization(sampleResult({ deleteSkippedReason: 'no durable output replaced the source' }));
      const printed = spy.mock.calls.map((args) => args.join(' ')).join('\n');
      spy.mockRestore();

      expect(printed).toContain('kept original');
      expect(printed).toContain('no durable output replaced the source');
    });

    it('logs the collision suffix and the removal of the source', () => {
      const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
      logFileOptimization(sampleResult({ outputSuffix: '-png', deletedSource: true }));
      const printed = spy.mock.calls.map((args) => args.join(' ')).join('\n');
      spy.mockRestore();

      expect(printed).toContain('collision');
      expect(printed).toContain('source removed');
    });

    it('explains collisions and kept sources in the report warnings', async () => {
      const reportPath = await exportReportJson(
        root,
        [
          sampleResult({ outputSuffix: '-png' }),
          sampleResult({ deleteSkippedReason: 'no durable output replaced the source' }),
        ],
        getDefaultConfig(),
        90,
        []
      );

      const report = JSON.parse(await fs.readFile(reportPath, 'utf8'));
      const warnings: string[] = report.warnings;
      expect(warnings.some((w) => w.includes('collision'))).toBe(true);
      expect(warnings.some((w) => w.includes('kept its original'))).toBe(true);
    });
  });

  describe('S1 case-insensitive collision', () => {
    it('gives distinct outputs to Hero.png and hero.jpg', async () => {
      const dir = path.join(root, 'case');
      await fs.mkdir(dir, { recursive: true });

      await sharp({
        create: { width: 160, height: 120, channels: 3, background: { r: 230, g: 0, b: 0 } },
      })
        .png({ compressionLevel: 0 })
        .toFile(path.join(dir, 'Hero.png'));
      await sharp({
        create: { width: 160, height: 120, channels: 3, background: { r: 0, g: 0, b: 230 } },
      })
        .jpeg({ quality: 100 })
        .toFile(path.join(dir, 'hero.jpg'));

      const config = getDefaultConfig();
      config.format = 'webp';

      const red = await optimizeImage(
        { absolutePath: path.join(dir, 'Hero.png'), relativePath: 'case/Hero.png', extension: 'png' },
        config,
        root
      );
      const blue = await optimizeImage(
        { absolutePath: path.join(dir, 'hero.jpg'), relativePath: 'case/hero.jpg', extension: 'jpg' },
        config,
        root
      );

      expect(red.success).toBe(true);
      expect(blue.success).toBe(true);

      // Case-insensitive filesystems (NTFS, APFS) treat these as ONE file, so
      // the invariant is about filesystem identity, not string identity.
      expect(red.optimizedFiles[0].outputPath.toLowerCase()).not.toBe(
        blue.optimizedFiles[0].outputPath.toLowerCase()
      );

      // Both colours must survive: proves neither write clobbered the other.
      const redStats = await sharp(red.optimizedFiles[0].outputPath).stats();
      const blueStats = await sharp(blue.optimizedFiles[0].outputPath).stats();
      expect(redStats.channels[0].mean).toBeGreaterThan(150);
      expect(blueStats.channels[2].mean).toBeGreaterThan(150);
    });
  });

  describe('Colour profile policy', () => {
    it('keeps the embedded ICC profile by default', async () => {
      const dir = path.join(root, 'icc');
      await fs.mkdir(dir, { recursive: true });
      const src = path.join(dir, 'wide.png');

      // Noise, not a flat fill: a flat 120x80 PNG is smaller than a WebP carrying
      // a 480-byte ICC profile, and the encoder would (correctly) skip it.
      const noise = Buffer.alloc(600 * 400 * 3);
      for (let i = 0; i < noise.length; i++) noise[i] = (i * 37 + (i >> 3) * 11) % 256;
      await sharp(noise, { raw: { width: 600, height: 400, channels: 3 } })
        .withIccProfile('p3')
        .png({ compressionLevel: 0 })
        .toFile(src);

      const before = await sharp(src).metadata();
      expect(before.icc).toBeTruthy();

      const result = await optimizeImage(
        { absolutePath: src, relativePath: 'icc/wide.png', extension: 'png' },
        getDefaultConfig(),
        root
      );

      expect(result.success).toBe(true);
      const after = await sharp(result.optimizedFiles[0].outputPath).metadata();
      // Stripping a Display-P3 profile silently shifts colour in every browser.
      expect(after.icc).toBeTruthy();
      expect(after.icc.length).toBeGreaterThan(100);
    });

    it('can convert to sRGB when asked', async () => {
      const dir = path.join(root, 'icc-srgb');
      await fs.mkdir(dir, { recursive: true });
      const src = path.join(dir, 'wide.png');

      // Noise, not a flat fill: a flat 120x80 PNG is smaller than a WebP carrying
      // a 480-byte ICC profile, and the encoder would (correctly) skip it.
      const noise = Buffer.alloc(600 * 400 * 3);
      for (let i = 0; i < noise.length; i++) noise[i] = (i * 37 + (i >> 3) * 11) % 256;
      await sharp(noise, { raw: { width: 600, height: 400, channels: 3 } })
        .withIccProfile('p3')
        .png({ compressionLevel: 0 })
        .toFile(src);

      const config = getDefaultConfig();
      config.colorProfile = 'srgb';

      const result = await optimizeImage(
        { absolutePath: src, relativePath: 'icc-srgb/wide.png', extension: 'png' },
        config,
        root
      );

      expect(result.success).toBe(true);
      const after = await sharp(result.optimizedFiles[0].outputPath).metadata();
      expect(after.icc).toBeTruthy();
    });
  });

  describe('S3 cache integrity', () => {
    it('re-encodes when a recorded output was truncated', async () => {
      const dir = path.join(root, 'truncated');
      await fs.mkdir(dir, { recursive: true });
      const src = path.join(dir, 'hero.png');

      await sharp({
        create: { width: 400, height: 300, channels: 3, background: { r: 30, g: 120, b: 200 } },
      })
        .png({ compressionLevel: 0 })
        .toFile(src);

      const file = { absolutePath: src, relativePath: 'truncated/hero.png', extension: 'png' };
      const config = getDefaultConfig();
      config.format = 'webp';

      const first = await optimizeImage(file, config, root);
      expect(first.success).toBe(true);
      const output = first.optimizedFiles[0];
      const goodSize = output.size;

      // Simulate a crash mid-write: the file exists but is not what we encoded.
      await fs.truncate(output.outputPath, 50);
      expect((await fs.stat(output.outputPath)).size).toBe(50);

      const second = await optimizeImage(file, config, root, {
        cachedHash: first.hash,
        cachedOutputs: [
          { path: output.relativePath, size: goodSize, format: 'webp', width: output.width, height: output.height },
        ],
      });

      expect(second.skipped).toBeFalsy();
      expect((await fs.stat(output.outputPath)).size).toBe(goodSize);
    });
  });
});
