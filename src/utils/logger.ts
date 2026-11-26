/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 *
 * Terminal output is deliberately plain: a line per fact, no redraw loop, no
 * gradients, no box art. A CLI that runs in CI should produce the same stable
 * text on every run, and decoration is not worth four dependencies or 400 lines.
 */
import chalk from 'chalk';
import { formatSize, getReductionPercentage, type ReportSummary } from './metrics.js';
import type { OptimizationResult } from '../core/optimizer.js';
import type { FolderBreakdownItem } from '../core/doctor-engine.js';

let animationsEnabled = true;
let spinnerLabel = '';

const RULE = '────────────────────────────';
const LABEL_WIDTH = 16;

function truncate(value: string, max: number, fromEnd = false): string {
  if (value.length <= max) return value;
  return fromEnd ? `...${value.slice(-(max - 3))}` : `${value.slice(0, max - 3)}...`;
}

export function setAnimationsEnabled(enabled: boolean): void {
  animationsEnabled = enabled;
}

export function areAnimationsEnabled(): boolean {
  return animationsEnabled;
}

export function colorizeGradient(text: string): string {
  return chalk.bold.hex('#5E6AD2')(text);
}

/* Spinner API kept for callers; a single line replaces the live widget. */
export function startSpinner(text: string): void {
  spinnerLabel = text;
}

export function updateSpinner(_text: string): void {
  // Intentionally silent: CI logs do not need per-file updates.
}

export function stopSpinner(success = true, text?: string): void {
  const label = text || spinnerLabel;
  spinnerLabel = '';
  if (!label) return;
  console.log(success ? `  ${chalk.green('✓')} ${label}` : `  ${chalk.red('✗')} ${label}`);
}

export function renderBrandingHeader(): void {
  console.log('');
  console.log(`  ${colorizeGradient('AssetFlow')}`);
  console.log(`  ${chalk.gray('Image Performance CLI')}`);
  console.log(`  ${chalk.gray(RULE)}`);
  console.log('');
}

export function renderCompactHeader(version = '1.0.0'): void {
  console.log('');
  console.log(`  ${colorizeGradient(`AssetFlow v${version}`)}  ${chalk.gray('safety-first image optimization')}`);
  console.log(`  ${chalk.gray(RULE)}`);
  console.log('');
}

export function printProjectCard(
  version: string,
  framework: string,
  imageCount: number,
  mode: string,
  generatedCount?: number,
  totalDetectedCount?: number,
  projectSize?: string,
  potentialSavings?: string,
  largestAssetPath?: string,
  largestAssetSize?: string
): void {
  const row = (label: string, value: string) =>
    console.log(`  ${chalk.gray(label.padEnd(LABEL_WIDTH))} ${value}`);

  console.log(`  ${colorizeGradient(`AssetFlow v${version}`)}`);
  row('Project', chalk.white(framework));
  row('Source Images', chalk.white(imageCount.toString()));
  if (generatedCount !== undefined) row('Generated Assets', chalk.white(generatedCount.toString()));
  if (totalDetectedCount !== undefined) row('Files Detected', chalk.white(totalDetectedCount.toString()));
  if (projectSize) row('Project Size', chalk.white(projectSize));
  if (potentialSavings) row('Potential Save', chalk.green(potentialSavings));
  if (largestAssetPath) row('Largest Asset', `${chalk.white(truncate(largestAssetPath, 40))} ${chalk.gray(largestAssetSize ?? '')}`);
  row('Mode', chalk.white(mode));
  console.log(`  ${chalk.gray(RULE)}`);
  console.log('');
}

export async function playThinkingTimeline(data: {
  framework: string;
  imagesCount: number;
  savings: string;
  score: number;
  recsCount: number;
}): Promise<void> {
  console.log(`  ${chalk.gray(`Scanned ${data.imagesCount} image(s) in a ${data.framework} project — ${data.savings} of potential savings, score ${data.score}/100.`)}`);
  console.log('');
}

export function updateProgress(completed: number, total: number, currentFile: string, startTime: number): void {
  if (!animationsEnabled || total === 0) return;

  const percent = Math.round((completed / total) * 100);
  const elapsedMs = Math.max(1, Date.now() - startTime);
  const speed = completed / (elapsedMs / 1000);
  const eta = speed > 0 ? Math.round((total - completed) / speed) : 0;

  console.log(
    `  ${chalk.bold('Optimizing Assets')} ${chalk.gray(`${completed}/${total} (${percent}%)`)} ${chalk.gray(`${speed.toFixed(1)} img/s · ETA ${eta}s`)} ${chalk.gray(truncate(currentFile ? currentFile.split(/[\\/]/).pop() ?? '' : '', 30))}`
  );
}

export function completeProgress(total: number): void {
  if (!animationsEnabled) {
    console.log(`  ${chalk.green('✓')} Optimization complete across ${total} images.`);
    return;
  }
  console.log('');
}

function getHealthGrade(score: number): { grade: string; color: (s: string) => string; desc: string } {
  if (score >= 95) return { grade: 'A+', color: chalk.green.bold, desc: 'Excellent optimization hygiene' };
  if (score >= 90) return { grade: 'A', color: chalk.green.bold, desc: 'Great optimization' };
  if (score >= 80) return { grade: 'B', color: chalk.cyan.bold, desc: 'Good, with room to improve' };
  if (score >= 70) return { grade: 'C', color: chalk.yellow.bold, desc: 'Needs work' };
  if (score >= 60) return { grade: 'D', color: chalk.yellow.bold, desc: 'Heavy assets' };
  return { grade: 'F', color: chalk.red.bold, desc: 'Significant unoptimized weight' };
}

export function printPremiumHealthScore(score: number, breakdown?: any): void {
  const { grade, color, desc } = getHealthGrade(score);

  console.log(`  ${chalk.bold('Health Score')}  ${color(`${score}/100`)} ${chalk.gray(`(${grade}) ${desc}`)}`);
  console.log('');

  if (breakdown) {
    console.log(`  ${chalk.bold('Breakdown')}`);
    console.log(`  ${chalk.gray('Size Efficiency     ')} ${chalk.white(breakdown.sizeEfficiency + '/100')}`);
    console.log(`  ${chalk.gray('Modern Formats      ')} ${chalk.white(breakdown.modernFormats + '/100')}`);
    console.log(`  ${chalk.gray('Metadata Hygiene    ')} ${chalk.white(breakdown.metadataHygiene + '/100')}`);
    console.log(`  ${chalk.gray('Asset Optimization  ')} ${chalk.white(breakdown.assetOptimization + '/100')}`);
    console.log('');
  }
}

export function printSizeComparison(original: number, optimized: number): void {
  const spaceSaved = Math.max(0, original - optimized);
  const reduction = original > 0 ? Math.round((spaceSaved / original) * 100) : 0;

  console.log(`  ${chalk.bold('Before / After Size Comparison')}`);
  console.log(`  ${chalk.gray('Before  ')} ${chalk.red(formatSize(original).padStart(9))}`);
  console.log(`  ${chalk.gray('After   ')} ${chalk.green(formatSize(optimized).padStart(9))}`);
  console.log(`  ${chalk.gray('Saved   ')} ${chalk.bold.green(formatSize(spaceSaved))} ${chalk.gray(`(${reduction}% reduction)`)}`);
  console.log('');
}

export function printLargestAssetsVisual(assets: { path: string; size: number }[]): void {
  console.log(`  ${chalk.bold('Largest Assets')}`);
  if (assets.length === 0) {
    console.log(`    ${chalk.gray('No source PNG, JPG, or JPEG files found.')}`);
    console.log('');
    return;
  }
  for (const asset of assets.slice(0, 5)) {
    console.log(`  ${chalk.white(truncate(asset.path, 44).padEnd(44))} ${chalk.gray(formatSize(asset.size).padStart(9))}`);
  }
  console.log('');
}

export function printSavingsOpportunitiesVisual(opportunities: { path: string; size: number; savings: number }[]): void {
  console.log(`  ${chalk.bold('Top Savings Opportunities')}`);
  const candidates = opportunities.filter((opportunity) => opportunity.savings > 0).slice(0, 5);

  if (candidates.length === 0) {
    console.log(`    ${chalk.gray('No savings opportunities detected.')}`);
    console.log('');
    return;
  }

  for (const opportunity of candidates) {
    // No leading minus: the heading already says these are savings, and "-0 B"
    // reads like a negative value rather than "nothing to save here".
    console.log(`  ${chalk.white(truncate(opportunity.path, 44).padEnd(44))} ${chalk.green(`save ${formatSize(opportunity.savings)}`)}`);
  }
  console.log('');
}

export function printFolderBreakdownTable(folders: FolderBreakdownItem[]): void {
  console.log(`  ${chalk.bold('Folder Performance Breakdown')}`);
  if (folders.length === 0) {
    console.log(`    ${chalk.gray('No folder breakdown data available.')}`);
    console.log('');
    return;
  }
  console.log(`  ${chalk.gray('Folder'.padEnd(22))}${chalk.gray('Files'.padStart(7))}${chalk.gray('Size'.padStart(11))}${chalk.gray('Savings'.padStart(11))}`);
  for (const item of folders) {
    console.log(
      `  ${chalk.white(truncate(item.folder, 22).padEnd(22))}${chalk.white(item.fileCount.toString().padStart(7))}${chalk.white(formatSize(item.totalSize).padStart(11))}${chalk.green(formatSize(item.estimatedSavings).padStart(11))}`
    );
  }
  console.log('');
}

export function printFolderSavingsTable(folders: { folder: string; count: number; original: number; optimized: number }[]): void {
  console.log(`  ${chalk.bold('Folder-Level Savings Breakdown')}`);
  if (folders.length === 0) {
    console.log(`    ${chalk.gray('No folder breakdown data available.')}`);
    console.log('');
    return;
  }
  console.log(`  ${chalk.gray('Folder'.padEnd(22))}${chalk.gray('Files'.padStart(7))}${chalk.gray('Before'.padStart(11))}${chalk.gray('After'.padStart(11))}${chalk.gray('Saved'.padStart(11))}`);
  for (const item of folders) {
    const saved = Math.max(0, item.original - item.optimized);
    console.log(
      `  ${chalk.white(truncate(item.folder, 22).padEnd(22))}${chalk.white(item.count.toString().padStart(7))}${chalk.white(formatSize(item.original).padStart(11))}${chalk.white(formatSize(item.optimized).padStart(11))}${chalk.green(formatSize(saved).padStart(11))}`
    );
  }
  console.log('');
}

export function logWatchOptimization(res: OptimizationResult): void {
  if (!res.success) {
    console.log(`  ${chalk.red('✗')} ${chalk.gray(res.relativePath)} — ${chalk.red(res.error || 'Failed')}`);
    return;
  }
  if (res.skipped) {
    console.log(`  ${chalk.cyan('✓')} ${chalk.gray(res.relativePath)} optimized`);
    return;
  }
  if (res.optimizedFiles.length === 0) {
    return;
  }
  const formats = res.optimizedFiles.map((output) => output.format.toUpperCase()).join('/');
  console.log(`  ${chalk.green('✓')} ${chalk.white(res.relativePath)} optimized to ${chalk.green(formats)}`);
}

export function printRankedRecommendations(recommendations: string[], audit: any): void {
  console.log(`  ${chalk.bold('Recommendations')}`);
  console.log('');

  if (recommendations.length === 0 && audit.healthScore === 100) {
    console.log(`  ${chalk.green('✓')} All images fully optimized! Keep up the good work.`);
    console.log('');
    return;
  }

  recommendations.forEach((recommendation, index) => {
    console.log(`  ${chalk.gray(`${index + 1}.`)} ${recommendation}`);
  });
  console.log('');
}

export function printCompletionCard(summary: ReportSummary, healthBefore: number, healthAfter: number): void {
  console.log(`  ${chalk.bold('Optimization Complete')}`);
  console.log('');
  const row = (label: string, value: string) => console.log(`  ${chalk.gray(label.padEnd(20))} ${value}`);
  row('Source Images', chalk.white(summary.sourceImages.toString()));
  row('Files Optimized', chalk.white(summary.optimizedCount.toString()));
  row('Skipped (cached)', chalk.white(summary.cacheSkippedCount.toString()));
  row('Skipped (larger)', chalk.white(summary.largerOutputSkippedCount.toString()));
  if (summary.errorCount > 0) row('Errors', chalk.red(summary.errorCount.toString()));
  row('Original Size', chalk.white(formatSize(summary.originalSize)));
  row('Optimized Size', chalk.white(formatSize(summary.optimizedSize)));
  row('Space Saved', chalk.green.bold(formatSize(summary.spaceSaved)));
  row('Health Score', `${chalk.white(healthBefore.toString())} → ${chalk.green.bold(healthAfter.toString())}`);
  console.log('');
}

export function logFileOptimization(res: OptimizationResult): void {
  if (!res.success) {
    console.log(`  ${chalk.red('✗')} ${chalk.gray(res.relativePath)} — ${chalk.red(res.error || 'Failed')}`);
    return;
  }
  if (res.skipped) {
    console.log(`  ${chalk.cyan('✓')} ${chalk.gray(res.relativePath)} — skipped (unchanged)`);
    return;
  }
  for (const output of res.optimizedFiles) {
    const sizeLabel = output.width ? ` (${output.width}px)` : '';
    const reduction = getReductionPercentage(res.originalSize, output.size);
    const reductionText = reduction > 0 ? ` (${reduction}% reduction)` : '';
    console.log(
      `  ${chalk.green('✓')} ${chalk.white(res.relativePath)}${chalk.cyan(sizeLabel)} → ${chalk.green(output.format.toUpperCase())} ${chalk.gray(formatSize(res.originalSize))} → ${chalk.white(formatSize(output.size))}${chalk.green(reductionText)}`
    );
  }
  if (res.outputSuffix) {
    console.log(`    ${chalk.gray(`renamed with the "${res.outputSuffix}" suffix to avoid a collision`)}`);
  }
  if (res.deleteSkippedReason) {
    console.log(`    ${chalk.yellow('kept original:')} ${chalk.gray(res.deleteSkippedReason)}`);
  } else if (res.deletedSource) {
    console.log(`    ${chalk.gray('source removed after a durable output was verified')}`);
  }
}

export function printSuccess(text: string): void {
  console.log(`  ${chalk.green.bold('✓')} ${text}`);
}

export function printWarning(text: string): void {
  console.log(`  ${chalk.yellow.bold('!')} ${chalk.yellow(text)}`);
}

export function printError(text: string): void {
  console.log(`  ${chalk.red.bold('Error:')} ${chalk.red(text)}`);
}
