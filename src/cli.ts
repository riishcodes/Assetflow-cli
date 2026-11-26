/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import { Command } from 'commander';
import path from 'node:path';
import fs from 'node:fs/promises';
import { loadConfig, mergeConfig } from './config/manager.js';
import { getDefaultConfig } from './config/schema.js';
import { scanDirectories, scanProject, type ScannedFile } from './core/scanner.js';
import { optimizeImage, type OptimizationResult } from './core/optimizer.js';
import { runDoctorAudit } from './core/doctor-engine.js';
import { readCache, writeCache, compareCache, type CachedOutput } from './core/cache-manager.js';
import { getChangedFiles } from './core/changed.js';
import { getCacheFingerprint } from './core/fingerprint.js';
import { AssetFlowError, isAssetFlowError } from './core/errors.js';
import { acquireCacheLock } from './core/lock.js';
import { buildEnvelope, sortRows } from './utils/envelope.js';
import { evaluateBudgets, shouldFailCheck, formatBytes, type SizedFile } from './core/budget.js';
import { startWatcher } from './core/watch.js';
import { exportReportJson } from './utils/report-exporter.js';
import { compileSummary, formatSize } from './utils/metrics.js';
import { getToolVersion } from './utils/version.js';
import * as logger from './utils/logger.js';
import chalk from 'chalk';

/**
 * Automatically detects framework type in the project root.
 */
async function detectProjectType(projectRoot: string): Promise<string> {
  try {
    const files = await fs.readdir(projectRoot);
    if (files.includes('next.config.ts') || files.includes('next.config.js') || files.includes('next.config.mjs')) {
      return 'Next.js';
    }
    if (files.includes('vite.config.ts') || files.includes('vite.config.js') || files.includes('vite.config.mjs')) {
      return 'Vite';
    }
    if (files.includes('astro.config.mjs') || files.includes('astro.config.ts')) {
      return 'Astro';
    }
    try {
      const pkgPath = path.join(projectRoot, 'package.json');
      const raw = await fs.readFile(pkgPath, 'utf8');
      const pkg = JSON.parse(raw);
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps['next']) return 'Next.js';
      if (deps['astro']) return 'Astro';
      if (deps['vite']) return 'Vite';
      if (deps['react']) return 'React';
      if (deps['vue']) return 'Vue';
    } catch {
      // Ignore package.json read failures
    }
    return 'Unknown Project';
  } catch {
    return 'Unknown Project';
  }
}



// Helper for parallel task limiting
async function processInParallel<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const executing: Promise<any>[] = [];

  for (let i = 0; i < items.length; i++) {
    const p = Promise.resolve()
      .then(() => fn(items[i]))
      .then(res => {
        results[i] = res;
        executing.splice(executing.indexOf(p), 1);
      });
    executing.push(p);

    if (executing.length >= limit) {
      await Promise.race(executing);
    }
  }

  await Promise.all(executing);
  return results;
}

export async function runCli(argv: string[], projectRoot: string): Promise<void> {
  const program = new Command();
  const version = await getToolVersion();
  program
    .name('assetflow')
    .description('Install once. Never think about image optimization again.')
    .version(version);

  program.addHelpText('before', () => {
    const hasNoAnims = argv.includes('--no-animations') ||
      process.env.NO_COLOR !== undefined ||
      process.env.TERM === 'dumb' ||
      process.env.CI !== undefined;
    logger.setAnimationsEnabled(!hasNoAnims);
    logger.renderBrandingHeader();
    return '';
  });

  // Global command configuration options
  program
    .option('-d, --dry-run', 'Scan and estimate savings without modifying files')
    .option('-c, --changed', 'Optimize only files modified/staged/untracked in Git')
    .option('--config <path>', 'Specify custom path to config file')
    .option('-f, --format <webp|avif|both>', 'Output formats WebP, AVIF or both')
    .option('-q, --quality <number>', 'Override target compression quality (1-100)', (val) => parseInt(val, 10))
    .option('-p, --preset <balanced|quality|compression>', 'Compression presets')
    .option('--force', 'Force reprocessing of all files, ignoring cached checksum hashes')
    .option('--json', 'Print a stable machine-readable envelope to stdout')
    .option('--no-animations', 'Disable startup animations and live progress bars');

  // Default optimize action
  program
    .action(async (options) => {
      await handleOptimizeCommand(projectRoot, options);
    });

  // Optimize command (alias to default command)
  program
    .command('optimize')
    .description('Discover and optimize image assets in the project')
    .action(async () => {
      await handleOptimizeCommand(projectRoot, program.opts());
    });

  // Watch command
  program
    .command('watch')
    .description('Watch image folders and auto-optimize files as they change')
    .action(async () => {
      await handleWatchCommand(projectRoot, program.opts());
    });

  // Doctor command
  program
    .command('doctor')
    .description('Audit project image assets for optimization opportunities and calculate score')
    .action(async () => {
      await handleDoctorCommand(projectRoot, program.opts());
    });

  // Report command
  program
    .command('report')
    .description('Display summary metrics and historical improvement comparison details')
    .option('--json', 'Output raw JSON report metrics to stdout')
    .action(async (cmdOptions) => {
      await handleReportCommand(projectRoot, { ...program.opts(), ...cmdOptions });
    });

  // Check command (CI gate)
  program
    .command('check')
    .description('Fail when image weight exceeds the frozen budget')
    .option('--json', 'Print a stable machine-readable envelope to stdout')
    .option('--fail-on <severity>', 'Lowest severity that fails the check (error|warning)')
    .action(async (cmdOptions) => {
      await handleCheckCommand(projectRoot, { ...program.opts(), ...cmdOptions });
    });

  // Init command
  program
    .command('init')
    .description("Freeze today's image budget into assetflow.config.json")
    .option('--force', 'Overwrite an existing assetflow.config.json')
    .option('--json', 'Print the computed budget to stdout')
    .action(async (cmdOptions) => {
      await handleInitCommand(projectRoot, { ...program.opts(), ...cmdOptions });
    });

  try {
    await program.parseAsync(argv);
  } catch (error: unknown) {
    if (isAssetFlowError(error)) {
      logger.printError(error.format());
      console.log(`  ${chalk.gray(`hint: ${error.hint}`)}`);
      process.exitCode = error.exitCode;
      return;
    }
    logger.printError(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}

/**
 * Handles the "init" command flow.
 */
async function handleInitCommand(projectRoot: string, options: any = {}): Promise<void> {
  if (!options.json) logger.renderBrandingHeader();

  const configPath = path.join(projectRoot, 'assetflow.config.json');
  const exists = await fs.access(configPath).then(() => true).catch(() => false);

  if (exists && !options.force) {
    if (options.json) {
      console.log(JSON.stringify({ ok: false, wrote: false, reason: 'exists', configPath }, null, 2));
    } else {
      logger.printWarning('assetflow.config.json already exists; re-run with --force to freeze a new budget.');
    }
    return;
  }

  // The ratchet: today's tree becomes the ceiling, so adopting the gate never
  // requires a cleanup project. Existing debt is frozen, not dumped on the team.
  const defaults = getDefaultConfig();
  const scan = await scanProject(projectRoot, defaults);

  let totalBytes = 0;
  const sizes: number[] = [];
  for (const file of scan.files) {
    try {
      const stats = await fs.stat(file.absolutePath);
      if (!stats.isFile()) continue;
      totalBytes += stats.size;
      sizes.push(stats.size);
    } catch {
      // A file that vanished mid-scan does not belong in the baseline.
    }
  }

  sizes.sort((a, b) => a - b);
  const p95 = sizes.length > 0
    ? sizes[Math.max(0, Math.ceil(sizes.length * 0.95) - 1)]
    : 0;
  const maxFileBytes = Math.max(512 * 1024, Math.ceil(p95 / 1024) * 1024);

  const config = {
    format: defaults.format,
    quality: defaults.quality,
    preset: defaults.preset,
    responsive: defaults.responsive,
    deleteOriginal: defaults.deleteOriginal,
    keepMetadata: defaults.keepMetadata,
    colorProfile: defaults.colorProfile,
    budgets: { totalBytes, maxFileBytes, requireModernFormat: false, ignore: [] },
    check: { failOn: 'error', ignore: [] },
  };

  await fs.writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');

  if (options.json) {
    console.log(JSON.stringify({
      ok: true,
      wrote: true,
      configPath,
      images: sizes.length,
      totalBytes,
      maxFileBytes,
      skippedOutsideRoot: scan.skippedOutsideRoot,
    }, null, 2));
    return;
  }

  logger.printSuccess('Created assetflow.config.json with a frozen budget.');
  console.log(`  ${chalk.gray("Budget set to today's")} ${chalk.white(formatBytes(totalBytes))} ${chalk.gray('across')} ${chalk.white(String(sizes.length))} ${chalk.gray('image(s).')}`);
  console.log(`  ${chalk.gray('The gate only fails if a pull request makes it bigger.')}`);
  console.log(`  ${chalk.gray('Per-file ceiling:')} ${chalk.white(formatBytes(maxFileBytes))}`);
  console.log('');
  console.log(`  ${chalk.gray('Next:')} ${chalk.white('npx assetflow-cli@latest check')}`);
  console.log('');
}

/**
 * Handles the "check" command: the CI gate. Exit 1 means findings, 2 means the
 * tool could not run, 0 means the budget holds.
 */
async function handleCheckCommand(projectRoot: string, options: any): Promise<void> {
  const config = await loadConfig(projectRoot, options.config);
  const scan = await scanProject(projectRoot, config);

  const files: SizedFile[] = [];
  for (const file of scan.files) {
    try {
      const stats = await fs.stat(file.absolutePath);
      if (!stats.isFile()) continue;
      files.push({ relativePath: file.relativePath, bytes: stats.size, extension: file.extension });
    } catch {
      // Unreadable entries are reported by the scanner, not counted in the budget.
    }
  }

  const report = evaluateBudgets(files, config);
  const failOn = options.failOn === 'warning' ? 'warning' : config.check.failOn;
  const failed = shouldFailCheck(report, failOn);
  const exitCode = failed ? 1 : 0;

  if (options.json) {
    const envelope = await buildEnvelope({
      command: 'check',
      exitCode,
      summary: {
        images: report.images,
        totalBytes: report.totalBytes,
        budget: config.budgets.totalBytes ?? null,
        maxFileBytes: config.budgets.maxFileBytes ?? null,
        failOn,
        failed,
        perDirectory: report.perDirectory,
        skippedOutsideRoot: scan.skippedOutsideRoot,
      },
      results: report.violations.map((violation) => ({
        rule: violation.rule,
        severity: violation.severity,
        file: violation.file ?? null,
        message: violation.message,
        actual: violation.actual,
        limit: violation.limit ?? null,
      })),
      warnings: report.violations
        .filter((violation) => violation.severity === 'warning')
        .map((violation) => violation.message),
    });
    console.log(JSON.stringify(envelope, null, 2));
    process.exitCode = exitCode;
    return;
  }

  logger.renderCompactHeader(await getToolVersion());
  console.log(`  ${chalk.bold('Image Budget Check')}`);
  console.log('');
  const budget = config.budgets.totalBytes;
  console.log(
    `  ${chalk.gray('Total'.padEnd(16))} ${chalk.white(formatBytes(report.totalBytes))}` +
    (budget !== undefined ? ` ${chalk.gray(`/ ${formatBytes(budget)} budget`)}` : ` ${chalk.gray('(no budget set)')}`)
  );
  console.log(`  ${chalk.gray('Images'.padEnd(16))} ${chalk.white(String(report.images))}`);
  console.log(`  ${chalk.gray('Fail on'.padEnd(16))} ${chalk.white(failOn)}`);
  console.log('');

  if (scan.skippedOutsideRoot.length > 0) {
    logger.printWarning(`Skipped ${scan.skippedOutsideRoot.length} path(s) outside the project root.`);
    console.log('');
  }

  if (report.violations.length === 0) {
    logger.printSuccess('Within budget.');
    console.log('');
    return;
  }

  for (const violation of report.violations) {
    const marker = violation.severity === 'error' ? chalk.red('✗') : chalk.yellow('!');
    console.log(`  ${marker} ${violation.message}`);
  }
  console.log('');
  console.log(`  ${chalk.gray('Fix:')} ${chalk.white('npx assetflow-cli@latest optimize')}  ${chalk.gray('(or add a waiver to budgets.ignore)')}`);
  console.log('');

  process.exitCode = exitCode;
}

/**
 * Handles the "optimize" command flow.
 */
async function handleOptimizeCommand(projectRoot: string, options: any): Promise<void> {
  const startTime = Date.now();

  // Graceful stop: finish the encodes already in flight, do not start new ones,
  // flush the cache, then exit 130. Never leave a temporary file behind.
  let interrupted = false;
  const onSigint = () => {
    if (interrupted) return;
    interrupted = true;
    console.log(`
  ${chalk.yellow('!')} ${chalk.yellow('Interrupted — finishing in-flight files, then exiting.')}`);
  };
  process.once('SIGINT', onSigint);
  const version = await getToolVersion();
  const framework = await detectProjectType(projectRoot);

  // Configure animations based on flag and environment variables
  const disableAnimations = options.animations === false ||
    process.env.NO_COLOR !== undefined ||
    process.env.TERM === 'dumb' ||
    process.env.CI !== undefined;
  logger.setAnimationsEnabled(!disableAnimations);
  
  try {
    logger.renderCompactHeader(version);

    const fileConfig = await loadConfig(projectRoot, options.config);
    const config = mergeConfig(fileConfig, options);
    const cacheFingerprint = await getCacheFingerprint(config);

    let files: ScannedFile[] = [];
    const scan = await scanProject(projectRoot, config);
    if (scan.skippedOutsideRoot.length > 0) {
      logger.printWarning(
        `Skipped ${scan.skippedOutsideRoot.length} path(s) outside the project root (symlinks are not followed): ${scan.skippedOutsideRoot.slice(0, 3).join(', ')}`
      );
    }

    if (options.changed) {
      const changedFilesList = await getChangedFiles(projectRoot);
      if (changedFilesList === null) {
        files = scan.files;
      } else {
        files = scan.files.filter(f => changedFilesList.includes(f.relativePath));
      }
    } else {
      files = scan.files;
    }

    const sourceImages = files.filter(f => ['png', 'jpg', 'jpeg'].includes(f.extension));
    const generatedAssetsCount = files.length - sourceImages.length;

    // Health score audit before optimizations
    const auditBefore = await runDoctorAudit(files, config);

    // Play Claude-Style Thinking Timeline
    await logger.playThinkingTimeline({
      framework,
      imagesCount: sourceImages.length,
      savings: formatSize(auditBefore.potentialSavingsBytes),
      score: auditBefore.healthScore,
      recsCount: auditBefore.recommendations.length
    });

    // Project detection card representation
    logger.printProjectCard(
      version,
      framework,
      sourceImages.length,
      options.dryRun ? 'Dry Run' : 'Optimize',
      generatedAssetsCount,
      files.length,
      formatSize(auditBefore.totalSize),
      formatSize(auditBefore.potentialSavingsBytes)
    );

    if (sourceImages.length === 0) {
      logger.printWarning('No unoptimized PNG, JPG, or JPEG images found to process.');
      return;
    }

    const previousCache = await readCache(projectRoot);
    const cacheTrusted = previousCache?.fingerprint === cacheFingerprint;
    const cachedHashes = cacheTrusted ? previousCache!.hashes : {};
    const cachedOutputs = cacheTrusted ? (previousCache!.outputs ?? {}) : {};

    let completed = 0;
    const progressStartTime = Date.now();
    
    if (logger.areAnimationsEnabled()) {
      logger.updateProgress(completed, sourceImages.length, '', progressStartTime);
    } else {
      logger.startSpinner(`Optimizing ${completed}/${sourceImages.length} images...`);
    }

    const processedResults = await processInParallel(sourceImages, 4, async (file) => {
      if (interrupted) {
        return {
          originalPath: file.absolutePath,
          relativePath: file.relativePath,
          originalSize: 0,
          optimizedFiles: [],
          success: true,
          error: null,
          skipped: true,
        } as OptimizationResult;
      }
      const result = await optimizeImage(file, config, projectRoot, {
        dryRun: !!options.dryRun,
        cachedHash: cachedHashes[file.relativePath],
        cachedOutputs: cachedOutputs[file.relativePath]
      });
      completed++;
      if (logger.areAnimationsEnabled()) {
        logger.updateProgress(completed, sourceImages.length, file.relativePath, progressStartTime);
      } else {
        logger.updateSpinner(`Optimizing ${completed}/${sourceImages.length} images...`);
      }
      return result;
    });

    if (logger.areAnimationsEnabled()) {
      logger.completeProgress(sourceImages.length);
    } else {
      logger.stopSpinner(true, 'Optimization finished');
    }

    // Stable order: a report or cache written twice from the same tree must diff cleanly.
    const orderedResults = sortRows(processedResults, (result) => result.relativePath);

    let skippedCount = 0;
    for (const result of orderedResults) {
      if (result.skipped) {
        skippedCount++;
        console.log(`  ${chalk.cyan('✓')} ${chalk.gray(result.relativePath)} — ${chalk.cyan('skipped (unchanged)')}`);
      } else {
        logger.logFileOptimization(result);
      }
    }

    if (skippedCount > 0) {
      console.log(`\n  ${chalk.cyan('i')} Skipped ${skippedCount} file(s) because they were already optimized (hashes matched).`);
    }

    const executionTimeMs = Date.now() - startTime;
    const summary = compileSummary(orderedResults, executionTimeMs);

    // Audit after to compile new score
    const finalScan = options.dryRun ? files : await scanDirectories(projectRoot, config);
    const auditAfter = await runDoctorAudit(finalScan, config);

    // Rewards Dashboard Card
    logger.printCompletionCard(summary, auditBefore.healthScore, auditAfter.healthScore);
    
    // Impact chart
    logger.printSizeComparison(summary.originalSize, summary.optimizedSize);

    // Save report if not dry run
    if (!options.dryRun) {
      const reportPath = await exportReportJson(
        projectRoot,
        orderedResults,
        config,
        auditAfter.healthScore,
        auditAfter.recommendations,
        auditAfter.breakdown
      );
      logger.printSuccess(`Report saved to: ${chalk.gray(path.basename(reportPath))}`);

      const newHashes: Record<string, string> = { ...cachedHashes };
      const newOutputs: Record<string, CachedOutput[]> = { ...cachedOutputs };
      for (const res of orderedResults) {
        if (res.success && res.hash) {
          newHashes[res.relativePath] = res.hash;
        }
        if (res.success && res.optimizedFiles.length > 0) {
          newOutputs[res.relativePath] = res.optimizedFiles.map((output) => ({
            path: output.relativePath,
            size: output.size,
            format: output.format,
            width: output.width,
            height: output.height,
          }));
        }
      }

      const cacheLock = await acquireCacheLock(projectRoot);
      if (!cacheLock) {
        logger.printWarning('Another AssetFlow run holds the cache lock; skipping the cache write for this run.');
      }

      if (cacheLock) {
        await writeCache(projectRoot, {
        images: auditAfter.totalImages,
        totalSize: formatSize(auditAfter.totalSize),
        totalSizeBytes: auditAfter.totalSize,
        healthScore: auditAfter.healthScore,
        hashes: Object.fromEntries(Object.entries(newHashes).sort(([a], [b]) => a.localeCompare(b))),
        outputs: Object.fromEntries(Object.entries(newOutputs).sort(([a], [b]) => a.localeCompare(b))),
          fingerprint: cacheFingerprint,
        });
        await cacheLock.release();
      }
    }

    // Machine-readable result for automation (CI consumes this, not the prose).
    if (options.json) {
      const envelope = await buildEnvelope({
        command: 'optimize',
        exitCode: interrupted ? 130 : 0,
        summary: {
          sources: sourceImages.length,
          optimized: summary.optimizedCount,
          skipped: summary.cacheSkippedCount,
          largerSkipped: summary.largerOutputSkippedCount,
          errors: summary.errorCount,
          bytesBefore: summary.originalSize,
          bytesAfter: summary.optimizedSize,
          bytesSaved: summary.spaceSaved,
          healthBefore: auditBefore.healthScore,
          healthAfter: auditAfter.healthScore,
          skippedOutsideRoot: scan.skippedOutsideRoot,
        },
        results: orderedResults.map((result) => ({
          source: result.relativePath,
          success: result.success,
          error: result.error,
          skipped: !!result.skipped,
          keptOriginal: result.deleteSkippedReason ?? null,
          outputSuffix: result.outputSuffix ?? '',
          outputs: result.optimizedFiles.map((output) => ({
            path: output.relativePath,
            bytes: output.size,
            format: output.format,
            width: output.width,
            height: output.height,
          })),
        })),
        warnings: orderedResults
          .filter((result) => result.deleteSkippedReason || result.outputSuffix)
          .map((result) =>
            result.deleteSkippedReason
              ? `${result.relativePath} kept its original: ${result.deleteSkippedReason}.`
              : `${result.relativePath} output name got the "${result.outputSuffix}" suffix to avoid a collision.`
          ),
      });
      console.log(JSON.stringify(envelope, null, 2));
    }

    process.removeListener('SIGINT', onSigint);
    if (interrupted) process.exitCode = 130;
  } catch (error: any) {
    process.removeListener('SIGINT', onSigint);
    throw error;
  }
}

/**
 * Handles the "watch" command flow.
 */
async function handleWatchCommand(projectRoot: string, options: any): Promise<void> {
  const version = await getToolVersion();
  const framework = await detectProjectType(projectRoot);

  const disableAnimations = options.animations === false ||
    process.env.NO_COLOR !== undefined ||
    process.env.TERM === 'dumb' ||
    process.env.CI !== undefined;
  logger.setAnimationsEnabled(!disableAnimations);

  try {
    const fileConfig = await loadConfig(projectRoot, options.config);
    const config = mergeConfig(fileConfig, options);
    const cacheFingerprint = await getCacheFingerprint(config);

    logger.renderCompactHeader(version);
    console.log(`  Watching: ${chalk.gray(config.directories?.join(', ') || 'src, public, assets, images')}`);
    console.log(`  Output Formats: ${chalk.white(config.format.toUpperCase())}`);
    console.log(`  Target Quality: ${chalk.white(config.quality.toString())}`);
    console.log(`  Press ${chalk.bold('Ctrl+C')} to exit.\n`);

    let watchOptimizedCount = 0;
    let watchSavedBytes = 0;
    
    // Periodically show watch summaries every 30 seconds
    const interval = setInterval(() => {
      if (watchOptimizedCount > 0) {
        console.log(`\n  ${chalk.cyan('i')} ${chalk.bold('Watch Summary (Last 30s):')} Optimized ${chalk.green(watchOptimizedCount)} files, saved ${chalk.green(formatSize(watchSavedBytes))}.`);
        watchOptimizedCount = 0;
        watchSavedBytes = 0;
      }
    }, 30000);

    // Bind cleanup
    process.on('SIGINT', () => {
      clearInterval(interval);
      process.exit(0);
    });

    startWatcher(projectRoot, config, async (result) => {
      logger.logWatchOptimization(result);

      if (result.success && !result.skipped) {
        watchOptimizedCount++;
        let saved = result.originalSize;
        result.optimizedFiles.forEach(opt => {
          saved -= opt.size;
        });
        watchSavedBytes += Math.max(0, saved);
      }

      // Re-run report compilation in background on change
      try {
        const finalScan = await scanDirectories(projectRoot, config);
        const audit = await runDoctorAudit(finalScan, config);
        await exportReportJson(projectRoot, [result], config, audit.healthScore, audit.recommendations, audit.breakdown);

        const previousCache = await readCache(projectRoot);
        const cacheTrusted = previousCache?.fingerprint === cacheFingerprint;
        const newHashes = cacheTrusted
          ? { ...previousCache!.hashes }
          : {};
        const newOutputs: Record<string, CachedOutput[]> = cacheTrusted
          ? { ...(previousCache!.outputs ?? {}) }
          : {};
        if (result.success && result.hash) {
          newHashes[result.relativePath] = result.hash;
        }
        if (result.success && result.optimizedFiles.length > 0) {
          newOutputs[result.relativePath] = result.optimizedFiles.map((output) => ({
            path: output.relativePath,
            size: output.size,
            format: output.format,
            width: output.width,
            height: output.height,
          }));
        }

        await writeCache(projectRoot, {
          images: audit.totalImages,
          totalSize: formatSize(audit.totalSize),
          totalSizeBytes: audit.totalSize,
          healthScore: audit.healthScore,
          hashes: newHashes,
          outputs: newOutputs,
          fingerprint: cacheFingerprint,
        });
      } catch {
        // Ignore background reporting errors
      }
    });
  } catch (error: any) {
    throw error;
  }
}

/**
 * Handles the "doctor" command flow.
 */
async function handleDoctorCommand(projectRoot: string, options: any): Promise<void> {
  const version = await getToolVersion();
  const framework = await detectProjectType(projectRoot);

  const disableAnimations = options.animations === false ||
    process.env.NO_COLOR !== undefined ||
    process.env.TERM === 'dumb' ||
    process.env.CI !== undefined;
  logger.setAnimationsEnabled(!disableAnimations);

  try {
    logger.renderBrandingHeader();

    const config = await loadConfig(projectRoot, options.config);
    const files = await scanDirectories(projectRoot, config);
    const audit = await runDoctorAudit(files, config);
    const previousCache = await readCache(projectRoot);

    // Play Claude-Style Thinking Timeline
    await logger.playThinkingTimeline({
      framework,
      imagesCount: audit.totalImages,
      savings: formatSize(audit.potentialSavingsBytes),
      score: audit.healthScore,
      recsCount: audit.recommendations.length
    });

    // 1. Project Card
    logger.printProjectCard(
      version,
      framework,
      audit.totalImages,
      'Doctor Audit',
      audit.generatedAssets,
      audit.totalFilesDetected,
      formatSize(audit.totalSize),
      formatSize(audit.potentialSavingsBytes)
    );

    // 2. Graded Health Score gauge
    logger.printPremiumHealthScore(audit.healthScore, audit.breakdown);

    if (previousCache) {
      const delta = compareCache(audit.healthScore, audit.totalSize, audit.totalImages, previousCache);
      if (delta.scoreImprovement !== null) {
        const sign = delta.scoreImprovement >= 0 ? '+' : '';
        const impColor = delta.scoreImprovement >= 0 ? chalk.green : chalk.red;
        console.log(`  ${chalk.gray(`(Previous Score: ${delta.previousScore} | Improvement: ${impColor(sign + delta.scoreImprovement)})`)}\n`);
      }
    }

    console.log(`  ${chalk.gray('Total File Size:')}         ${chalk.white(formatSize(audit.totalSize))}`);
    console.log(`  ${chalk.gray('Potential Savings:')}       ${chalk.green.bold(formatSize(audit.potentialSavingsBytes))}\n`);

    // 3. Top 5 Largest Assets visual bars
    logger.printLargestAssetsVisual(audit.largestAssets);

    // 4. Top 5 Savings Opportunities visual bars
    logger.printSavingsOpportunitiesVisual(audit.savingsOpportunities);

    // 5. Folder performance breakdown table
    logger.printFolderBreakdownTable(audit.folderBreakdown);

    // 6. Smart ranked recommendations
    logger.printRankedRecommendations(audit.recommendations, audit);

    if (options.json) {
      const envelope = await buildEnvelope({
        command: 'doctor',
        exitCode: 0,
        summary: {
          images: audit.totalImages,
          bytes: audit.totalSize,
          potentialSavings: audit.potentialSavingsBytes,
          healthScore: audit.healthScore,
          breakdown: audit.breakdown,
        },
        results: sortRows(audit.largestAssets, (asset) => asset.path),
        warnings: audit.recommendations,
      });
      console.log(JSON.stringify(envelope, null, 2));
    }

    console.log('');
  } catch (error: any) {
    throw error;
  }
}

/**
 * Handles the "report" command flow.
 */
async function handleReportCommand(projectRoot: string, options: any): Promise<void> {
  const reportPath = path.join(projectRoot, 'assetflow-report.json');
  const version = await getToolVersion();
  const framework = await detectProjectType(projectRoot);

  const disableAnimations = options.animations === false ||
    process.env.NO_COLOR !== undefined ||
    process.env.TERM === 'dumb' ||
    process.env.CI !== undefined;
  logger.setAnimationsEnabled(!disableAnimations);

  try {
    const rawReport = await fs.readFile(reportPath, 'utf8');
    const reportData = JSON.parse(rawReport);

    if (options.json) {
      console.log(rawReport);
      return;
    }

    const previousCache = await readCache(projectRoot);

    logger.renderCompactHeader(version);
    console.log(`  Last Optimization Report`);
    console.log(`  Generated at: ${chalk.gray(new Date(reportData.timestamp).toLocaleString())}`);
    console.log(`  ────────────────────────────────────────────────────────\n`);

    // Standardize counts
    const sourceImagesCount = reportData.summary.sourceImages ?? reportData.summary.totalOriginalImages ?? 0;
    const generatedAssetsCount = reportData.summary.generatedAssets ?? 0;
    const totalFilesCount = reportData.summary.totalFilesDetected ?? (sourceImagesCount + generatedAssetsCount);

    // Find largest file in reportData
    let largestFile: any = null;
    let maxOriginalSize = -1;
    if (reportData.files && reportData.files.length > 0) {
      for (const file of reportData.files) {
        if (file.originalSize > maxOriginalSize) {
          maxOriginalSize = file.originalSize;
          largestFile = file;
        }
      }
    }

    // Overview Card representation
    logger.printProjectCard(
      version,
      framework,
      sourceImagesCount,
      'Report Review',
      generatedAssetsCount,
      totalFilesCount,
      formatSize(reportData.summary.totalOriginalSize),
      formatSize(reportData.summary.spaceSaved),
      largestFile?.filePath,
      largestFile ? formatSize(largestFile.originalSize) : undefined
    );

    // Health Score visual bar
    if (reportData.healthScore !== null) {
      logger.printPremiumHealthScore(reportData.healthScore, reportData.breakdown);
    }

    if (previousCache) {
      const prevScore = previousCache.healthScore !== undefined ? previousCache.healthScore : 100;
      const currentScore = reportData.healthScore !== undefined && reportData.healthScore !== null ? reportData.healthScore : 100;
      const delta = compareCache(
        currentScore,
        reportData.summary.totalOptimizedSize,
        sourceImagesCount,
        previousCache
      );
      
      console.log(`  ${chalk.cyan.bold('Historical Progress Delta:')}`);
      if (delta.scoreImprovement !== null) {
        const sign = delta.scoreImprovement >= 0 ? '+' : '';
        console.log(`    • Score Improvement:  ${chalk.bold(sign + delta.scoreImprovement)} points`);
      }
      if (delta.sizeSavedBytes !== null && delta.sizeSavedBytes > 0) {
        console.log(`    • Saved Size Delta:   ${chalk.green.bold(formatSize(delta.sizeSavedBytes))}`);
      }
      if (delta.imageCountDelta !== null && delta.imageCountDelta !== 0) {
        const sign = delta.imageCountDelta > 0 ? '+' : '';
        console.log(`    • Scanned Files Delta: ${chalk.white(sign + delta.imageCountDelta)} images`);
      }
      console.log('');
    }

    // Impact charts
    logger.printSizeComparison(reportData.summary.totalOriginalSize, reportData.summary.totalOptimizedSize);

    // 1. Largest Saving Asset detail
    let largestSavingFile: any = null;
    let maxSavings = -1;
    if (reportData.files && reportData.files.length > 0) {
      for (const file of reportData.files) {
        const savings = file.originalSize - file.optimizedSize;
        if (savings > maxSavings && file.success) {
          maxSavings = savings;
          largestSavingFile = file;
        }
      }
    }

    console.log(`  ${chalk.bold('Largest Saving Asset:')}`);
    if (largestSavingFile && maxSavings > 0) {
      console.log(`    ${chalk.white(largestSavingFile.filePath)}`);
      console.log(`    ${chalk.gray(formatSize(largestSavingFile.originalSize))} → ${chalk.white(formatSize(largestSavingFile.optimizedSize))}`);
      console.log(`    Saved: ${chalk.green.bold(formatSize(maxSavings))}\n`);
    } else {
      console.log(`    ${chalk.gray('No savings detected.')}\n`);
    }

    // 2. Average savings
    const filesWithSavings = reportData.files ? reportData.files.filter((f: any) => f.success && f.originalSize > f.optimizedSize).length : 0;
    const avgSavings = filesWithSavings > 0 ? reportData.summary.spaceSaved / filesWithSavings : 0;
    console.log(`  ${chalk.bold('Average Savings Per File:')}  ${chalk.green.bold(formatSize(avgSavings))}\n`);

    // 3. Folder-Level breakdown
    const folderBreakdownMap = new Map<string, { count: number; original: number; optimized: number }>();
    if (reportData.files) {
      for (const file of reportData.files) {
        const relativeFolder = path.dirname(file.filePath).replace(/\\/g, '/');
        const folderKey = relativeFolder === '.' ? 'root' : relativeFolder;
        
        const existing = folderBreakdownMap.get(folderKey) || { count: 0, original: 0, optimized: 0 };
        folderBreakdownMap.set(folderKey, {
          count: existing.count + 1,
          original: existing.original + file.originalSize,
          optimized: existing.optimized + file.optimizedSize,
        });
      }
    }

    const folderSavingsList = Array.from(folderBreakdownMap.entries()).map(([folder, info]) => ({
      folder,
      count: info.count,
      original: info.original,
      optimized: info.optimized,
    })).sort((a, b) => (b.original - b.optimized) - (a.original - a.optimized));

    logger.printFolderSavingsTable(folderSavingsList);

    console.log('');
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      throw new AssetFlowError('AF004', `No report file found at ${path.basename(reportPath)}.`, {
        hint: 'Run `assetflow optimize` first to generate assetflow-report.json.',
      });
    }
    throw error;
  }
}
