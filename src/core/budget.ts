/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import type { AssetFlowConfig } from '../config/schema.js';

export interface SizedFile {
  relativePath: string;
  bytes: number;
  extension: string;
}

export type Severity = 'error' | 'warning';

export interface BudgetViolation {
  rule: string;
  severity: Severity;
  /** The offending file, when the rule is file-scoped. */
  file?: string;
  message: string;
  actual: number | boolean;
  limit?: number | boolean;
}

export interface BudgetReport {
  images: number;
  totalBytes: number;
  perDirectory: Record<string, number>;
  violations: BudgetViolation[];
}

interface RuleContext {
  files: SizedFile[];
  config: AssetFlowConfig;
  totalBytes: number;
  formattedTotal: string;
}

interface Rule {
  id: string;
  evaluate(context: RuleContext): BudgetViolation[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function matchesAnyPath(file: string, patterns: string[]): boolean {
  return patterns.some((pattern) => {
    const clean = pattern.replace(/\\/g, '/').replace(/^\.\//, '');
    return file === clean || file.startsWith(`${clean.replace(/\/$/, '')}/`) || file.includes(clean);
  });
}

/**
 * Rules are data, not branches: adding a rule means adding an object here, and
 * every rule reports the same shape so the CLI, the JSON envelope and the PR
 * comment render it identically.
 */
const RULES: Rule[] = [
  {
    id: 'total-budget',
    evaluate({ config, totalBytes }) {
      const limit = config.budgets.totalBytes;
      if (limit === undefined) return [];
      if (totalBytes <= limit) return [];

      const overage = totalBytes - limit;
      return [
        {
          rule: 'total-budget',
          severity: 'error',
          message: `Total image weight is ${formatBytes(totalBytes)}, over the ${formatBytes(limit)} budget by ${formatBytes(overage)}.`,
          actual: totalBytes,
          limit,
        },
      ];
    },
  },
  {
    id: 'file-budget',
    evaluate({ files, config }) {
      const limit = config.budgets.maxFileBytes;
      if (limit === undefined) return [];

      return files
        .filter((file) => file.bytes > limit)
        .map((file) => ({
          rule: 'file-budget',
          severity: 'error' as const,
          file: file.relativePath,
          message: `${file.relativePath} is ${formatBytes(file.bytes)}, over the ${formatBytes(limit)} per-file budget.`,
          actual: file.bytes,
          limit,
        }));
    },
  },
  {
    id: 'missing-modern-format',
    evaluate({ files, config }) {
      if (!config.budgets.requireModernFormat) return [];

      const modern = new Set(
        files
          .filter((file) => ['webp', 'avif'].includes(file.extension))
          .map((file) => file.relativePath.replace(/\.(webp|avif)$/i, ''))
      );

      return files
        .filter((file) => ['png', 'jpg', 'jpeg'].includes(file.extension))
        .filter((file) => !modern.has(file.relativePath.replace(/\.[^.]+$/, '')))
        .map((file) => ({
          rule: 'missing-modern-format',
          severity: 'warning' as const,
          file: file.relativePath,
          message: `${file.relativePath} has no WebP or AVIF sibling.`,
          actual: false,
          limit: true,
        }));
    },
  },
];

/**
 * Evaluates the configured budgets. Pure: takes sizes, returns findings.
 */
export function evaluateBudgets(files: SizedFile[], config: AssetFlowConfig): BudgetReport {
  const ignore = [...config.budgets.ignore, ...config.check.ignore];
  const counted = ignore.length > 0
    ? files.filter((file) => !matchesAnyPath(file.relativePath, ignore))
    : files;

  const perDirectory: Record<string, number> = {};
  let totalBytes = 0;
  for (const file of counted) {
    totalBytes += file.bytes;
    const directory = file.relativePath.includes('/')
      ? file.relativePath.slice(0, file.relativePath.lastIndexOf('/'))
      : '.';
    perDirectory[directory] = (perDirectory[directory] ?? 0) + file.bytes;
  }

  const context: RuleContext = {
    files: counted,
    config,
    totalBytes,
    formattedTotal: formatBytes(totalBytes),
  };

  const violations = RULES.flatMap((rule) => rule.evaluate(context));

  return {
    images: counted.length,
    totalBytes,
    perDirectory: Object.fromEntries(
      Object.entries(perDirectory).sort(([a], [b]) => a.localeCompare(b))
    ),
    violations,
  };
}

/** Exit 1 when any violation is at or above the configured failing severity. */
export function shouldFailCheck(report: BudgetReport, failOn: Severity = 'error'): boolean {
  return report.violations.some((violation) =>
    failOn === 'warning' ? true : violation.severity === 'error'
  );
}

export { formatBytes };
