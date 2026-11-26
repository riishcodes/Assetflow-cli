/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execa } from 'execa';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { evaluateBudgets, shouldFailCheck, type SizedFile } from '../core/budget.js';
import { getDefaultConfig, type AssetFlowConfig } from '../config/schema.js';
import { setupTestWorkspace, cleanupTestWorkspace, getWorkspaceRoot } from './helpers.js';

function configWithBudget(overrides: Partial<AssetFlowConfig['budgets']>): AssetFlowConfig {
  const config = getDefaultConfig();
  config.budgets = { totalBytes: undefined, maxFileBytes: undefined, requireModernFormat: false, ignore: [], ...overrides };
  return config;
}

const file = (relativePath: string, bytes: number, extension: string): SizedFile => ({
  relativePath,
  bytes,
  extension,
});

describe('Budget rules', () => {
  it('passes when the total is at or under budget', () => {
    const report = evaluateBudgets(
      [file('public/a.png', 1000, 'png'), file('public/b.png', 500, 'png')],
      configWithBudget({ totalBytes: 1500 })
    );

    expect(report.totalBytes).toBe(1500);
    expect(report.violations).toEqual([]);
    expect(shouldFailCheck(report)).toBe(false);
  });

  it('names the overage when the total exceeds budget', () => {
    const report = evaluateBudgets(
      [file('public/a.png', 2000, 'png')],
      configWithBudget({ totalBytes: 1000 })
    );

    expect(report.violations).toHaveLength(1);
    expect(report.violations[0].rule).toBe('total-budget');
    expect(report.violations[0].severity).toBe('error');
    expect(report.violations[0].message).toContain('over the');
    expect(report.violations[0].actual).toBe(2000);
    expect(report.violations[0].limit).toBe(1000);
    expect(shouldFailCheck(report)).toBe(true);
  });

  it('flags a file over the per-file ceiling, by name', () => {
    const report = evaluateBudgets(
      [file('public/huge.png', 2_000_000, 'png'), file('public/ok.png', 100, 'png')],
      configWithBudget({ maxFileBytes: 1_000_000 })
    );

    expect(report.violations).toHaveLength(1);
    expect(report.violations[0].rule).toBe('file-budget');
    expect(report.violations[0].file).toBe('public/huge.png');
    expect(report.violations[0].message).toContain('public/huge.png');
  });

  it('only reports missing modern formats when the rule is enabled', () => {
    const files = [file('public/a.png', 100, 'png')];

    expect(evaluateBudgets(files, configWithBudget({})).violations).toEqual([]);

    const withRule = evaluateBudgets(files, configWithBudget({ requireModernFormat: true }));
    expect(withRule.violations).toHaveLength(1);
    expect(withRule.violations[0].rule).toBe('missing-modern-format');
    // A warning alone must not fail a default check.
    expect(withRule.violations[0].severity).toBe('warning');
    expect(shouldFailCheck(withRule)).toBe(false);
    expect(shouldFailCheck(withRule, 'warning')).toBe(true);
  });

  it('does not report a missing modern format when a sibling exists', () => {
    const report = evaluateBudgets(
      [file('public/a.png', 100, 'png'), file('public/a.webp', 50, 'webp')],
      configWithBudget({ requireModernFormat: true })
    );

    expect(report.violations).toEqual([]);
  });

  it('honours waivers from budgets.ignore and check.ignore', () => {
    const config = configWithBudget({ totalBytes: 10, ignore: ['public/vendor/'] });
    const report = evaluateBudgets([file('public/vendor/x.png', 5000, 'png')], config);

    expect(report.images).toBe(0);
    expect(report.violations).toEqual([]);
  });

  it('reports per-directory totals in a stable order', () => {
    const report = evaluateBudgets(
      [file('b/one.png', 10, 'png'), file('a/two.png', 20, 'png'), file('root.png', 5, 'png')],
      configWithBudget({})
    );

    expect(Object.keys(report.perDirectory)).toEqual(['.', 'a', 'b']);
    expect(report.totalBytes).toBe(35);
  });
});

describe('The gate end to end', () => {
  const root = getWorkspaceRoot('gate');
  const cliBinary = path.resolve(process.cwd(), 'dist', 'index.js');
  const run = (args: string[]) => execa('node', [cliBinary, ...args], { cwd: root, reject: false });

  beforeAll(async () => {
    await setupTestWorkspace('gate');
    await fs.rm(path.join(root, 'assetflow.config.json'), { force: true });
  });

  afterAll(async () => {
    await cleanupTestWorkspace('gate');
  });

  it('freezes the current weight and then passes', async () => {
    const init = await run(['init']);
    expect(init.exitCode).toBe(0);

    const config = JSON.parse(await fs.readFile(path.join(root, 'assetflow.config.json'), 'utf8'));
    expect(config.budgets.totalBytes).toBeGreaterThan(0);
    expect(config.budgets.maxFileBytes).toBeGreaterThanOrEqual(512 * 1024);

    const check = await run(['check']);
    expect(check.exitCode).toBe(0);
    expect(check.stdout).toContain('Within budget');
  });

  it('does not overwrite an existing config without --force', async () => {
    const before = await fs.readFile(path.join(root, 'assetflow.config.json'), 'utf8');
    const again = await run(['init']);

    expect(again.exitCode).toBe(0);
    expect(again.stdout).toContain('already exists');
    expect(await fs.readFile(path.join(root, 'assetflow.config.json'), 'utf8')).toBe(before);
  });

  it('fails with exit 1 once a pull request adds weight', async () => {
    await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 10, g: 200, b: 10 } },
    })
      .png({ compressionLevel: 0 })
      .toFile(path.join(root, 'public', 'added-by-pr.png'));

    const check = await run(['check']);
    expect(check.exitCode).toBe(1);
    expect(check.stdout).toContain('over the');

    const json = await run(['check', '--json']);
    const envelope = JSON.parse(json.stdout.slice(json.stdout.indexOf('{')));
    expect(json.exitCode).toBe(1);
    expect(envelope.command).toBe('check');
    expect(envelope.ok).toBe(false);
    expect(envelope.exitCode).toBe(1);
    expect(envelope.summary.failed).toBe(true);
    expect(envelope.results[0].rule).toBe('total-budget');
    expect(envelope.summary.budget).toBeGreaterThan(0);
  });

  it('can be waived without touching the budget', async () => {
    const configPath = path.join(root, 'assetflow.config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
    config.budgets.ignore = ['public/added-by-pr.png'];
    await fs.writeFile(configPath, JSON.stringify(config, null, 2), 'utf8');

    const check = await run(['check']);
    expect(check.exitCode).toBe(0);
    expect(check.stdout).toContain('Within budget');
  });
});

describe('Gate wiring', () => {
  it('ships a composite action and a PR workflow with least privilege', async () => {
    const action = await fs.readFile(path.resolve('action.yml'), 'utf8');
    const workflow = await fs.readFile(path.resolve('.github/workflows/assetflow-pr.yml'), 'utf8');

    expect(action).toContain('using: composite');
    expect(action).toContain('assetflow-cli@latest');

    expect(workflow).toContain('contents: read');
    expect(workflow).toContain('pull-requests: write');
    expect(workflow).not.toContain('write-all');
    expect(workflow).toContain('<!-- assetflow -->');
    expect(workflow).toContain('fetch-depth: 0');
  });
});
