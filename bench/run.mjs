#!/usr/bin/env node
/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * Reproducible benchmark. No network, no downloaded corpus: the fixtures are
 * generated deterministically, so anyone with this repo gets the same inputs.
 *
 *   npm run bench
 *
 * What it measures
 *   - output bytes and reduction vs source, per preset and format
 *   - cold encode time (median of 3 runs, outputs deleted between runs)
 *   - warm time + skip rate (the cache path, one run against a primed cache)
 *   - peak RSS of the process doing the encoding
 *
 * What it does not measure (yet): SSIM / perceptual quality. Reporting a
 * quality number we do not compute would be worse than reporting none.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { optimizeImage } from '../dist/core/optimizer.js';
import { getDefaultConfig } from '../dist/config/schema.js';

const ROOT = path.resolve(process.cwd());
const WORK = path.join(ROOT, 'bench', '.work');
const RESULTS = path.join(ROOT, 'bench', 'results');
const RUNS = 3;

const SIZES = [
  { label: 'small', width: 400, height: 300 },
  { label: 'medium', width: 1200, height: 800 },
  { label: 'large', width: 2000, height: 1500 },
];

const PRESETS = [60, 80, 95];
const FORMATS = ['webp', 'avif'];

function noise(width, height, seed) {
  const buffer = Buffer.alloc(width * height * 3);
  for (let index = 0; index < buffer.length; index++) {
    buffer[index] = (index * 53 + (index >> 3) * 17 + seed) % 256;
  }
  return buffer;
}

function gradient(width, height) {
  const buffer = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 3;
      buffer[offset] = Math.round((x / width) * 255);
      buffer[offset + 1] = Math.round((y / height) * 255);
      buffer[offset + 2] = Math.round(((x + y) / (width + height)) * 255);
    }
  }
  return buffer;
}

async function buildCorpus() {
  await fs.rm(WORK, { recursive: true, force: true });
  await fs.mkdir(WORK, { recursive: true });

  const files = [];
  for (const size of SIZES) {
    const variants = [
      { kind: 'photo', raw: () => noise(size.width, size.height, 11), ext: 'png' },
      { kind: 'gradient', raw: () => gradient(size.width, size.height), ext: 'png' },
      { kind: 'flat', raw: null, ext: 'png' },
    ];

    for (const variant of variants) {
      const name = `${variant.kind}-${size.label}.${variant.ext}`;
      const target = path.join(WORK, name);

      if (variant.raw) {
        await sharp(variant.raw(), { raw: { width: size.width, height: size.height, channels: 3 } })
          .png({ compressionLevel: 0 })
          .toFile(target);
      } else {
        await sharp({
          create: { width: size.width, height: size.height, channels: 3, background: { r: 32, g: 96, b: 176 } },
        })
          .png({ compressionLevel: 0 })
          .toFile(target);
      }

      const stats = await fs.stat(target);
      files.push({ name, absolutePath: target, relativePath: name, extension: variant.ext, bytes: stats.size });
    }
  }

  return files;
}

async function removeOutputs(files) {
  for (const file of files) {
    for (const format of FORMATS) {
      await fs.rm(path.join(WORK, file.name.replace(/\.[^.]+$/, `.${format}`)), { force: true });
    }
  }
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

async function measure(files, preset, format) {
  const config = { ...getDefaultConfig(), quality: preset, format, force: true };

  const coldTimes = [];
  let bytesAfter = 0;
  let failures = 0;

  for (let run = 0; run < RUNS; run++) {
    await removeOutputs(files);

    const started = process.hrtime.bigint();
    let runBytes = 0;
    for (const file of files) {
      const result = await optimizeImage(file, { ...config, force: true }, WORK);
      if (!result.success) failures++;
      for (const output of result.optimizedFiles) runBytes += output.size;
    }
    coldTimes.push(Number(process.hrtime.bigint() - started) / 1e6);
    bytesAfter = runBytes;
  }

  // Warm pass: the second call per file gets the source hash and recorded
  // outputs, so it should be a cache hit and skip all encoding.
  const cachedOutputs = new Map();
  for (const file of files) {
    const result = await optimizeImage(file, { ...config, force: false }, WORK, {});
    if (result.success) cachedOutputs.set(file.name, { hash: result.hash, outputs: result.optimizedFiles.map((output) => ({
      path: output.relativePath, size: output.size, format: output.format, width: output.width, height: output.height,
    })) });
  }

  const warmStarted = process.hrtime.bigint();
  let skipped = 0;
  for (const file of files) {
    const cached = cachedOutputs.get(file.name);
    const result = await optimizeImage(file, { ...config, force: false }, WORK, {
      cachedHash: cached?.hash,
      cachedOutputs: cached?.outputs,
    });
    if (result.skipped) skipped++;
  }
  const warmMs = Number(process.hrtime.bigint() - warmStarted) / 1e6;

  const bytesBefore = files.reduce((sum, file) => sum + file.bytes, 0);
  const reductionPct = bytesBefore > 0 ? ((bytesBefore - bytesAfter) / bytesBefore) * 100 : 0;

  return {
    preset,
    format,
    images: files.length,
    bytesBefore,
    bytesAfter,
    reductionPct: Number(reductionPct.toFixed(1)),
    coldMs: median(coldTimes),
    warmMs: Math.round(warmMs),
    skipped,
    peakRssMb: Math.round(process.resourceUsage().maxRSS / 1024),
    failures,
  };
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(0)} KB`;
}

async function main() {
  await fs.mkdir(RESULTS, { recursive: true });
  console.log('Building deterministic corpus…');
  const files = await buildCorpus();
  const bytesBefore = files.reduce((sum, file) => sum + file.bytes, 0);
  console.log(`${files.length} fixtures, ${kb(bytesBefore)} of source images (${SIZES.map((s) => `${s.width}x${s.height}`).join(', ')})\n`);

  const rows = [];
  console.log('preset  format  before     after      reduction  cold(median)  warm     skipped  RSS     failures');
  for (const preset of PRESETS) {
    for (const format of FORMATS) {
      const row = await measure(files, preset, format);
      rows.push(row);
      console.log(
        `${String(preset).padEnd(7)} ${format.padEnd(7)} ${kb(row.bytesBefore).padEnd(10)} ${kb(row.bytesAfter).padEnd(10)} ` +
        `${`${row.reductionPct}%`.padEnd(10)} ${`${row.coldMs.toFixed(0)} ms`.padEnd(13)} ${`${row.warmMs} ms`.padEnd(8)} ` +
        `${`${row.skipped}/${row.images}`.padEnd(8)} ${`${row.peakRssMb} MB`.padEnd(7)} ${row.failures}`
      );
    }
  }

  const date = new Date().toISOString().slice(0, 10);
  const csvPath = path.join(RESULTS, `${date}.csv`);
  const header = 'date,preset,format,images,bytesBefore,bytesAfter,reductionPct,coldMsMedian,warmMs,skipped,peakRssMb,failures,sharp,vips,platform,arch';
  const lines = rows.map((row) =>
    [date, row.preset, row.format, row.images, row.bytesBefore, row.bytesAfter, row.reductionPct,
      row.coldMs.toFixed(0), row.warmMs, row.skipped, row.peakRssMb, row.failures,
      sharp.versions.sharp, sharp.versions.vips, process.platform, process.arch].join(',')
  );
  await fs.writeFile(csvPath, `${header}\n${lines.join('\n')}\n`, 'utf8');

  await fs.rm(WORK, { recursive: true, force: true });
  console.log(`\nwrote ${path.relative(ROOT, csvPath)}`);
  console.log(`encoder: sharp ${sharp.versions.sharp} / libvips ${sharp.versions.vips} on ${process.platform}/${process.arch}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
