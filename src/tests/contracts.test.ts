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
import { AssetFlowError, codeForFsError, errorNameFor } from '../core/errors.js';
import { acquireCacheLock } from '../core/lock.js';
import { ENVELOPE_SCHEMA_VERSION } from '../utils/envelope.js';
import { setupTestWorkspace, cleanupTestWorkspace, getWorkspaceRoot } from './helpers.js';

const cliBinary = path.resolve(process.cwd(), 'dist', 'index.js');

describe('Error contract', () => {
  it('renders a greppable code, the message and a hint', () => {
    const error = new AssetFlowError('AF002', 'Configuration file not found: /x/y.json', {
      hint: 'Check the --config path.',
    });

    expect(error.exitCode).toBe(2);
    expect(error.format()).toBe('AF002 CONFIG_NOT_FOUND — Configuration file not found: /x/y.json');
    expect(error.format()).toMatch(/^AF\d{3} [A-Z_]+ — /);
  });

  it('maps filesystem errors onto the taxonomy', () => {
    expect(codeForFsError({ code: 'ENOSPC' })).toBe('AF007');
    expect(codeForFsError({ code: 'EACCES' })).toBe('AF004');
    expect(codeForFsError(new Error('boom'))).toBe('AF005');
  });

  it('has a stable name for every code', () => {
    for (let index = 1; index <= 10; index++) {
      const code = `AF${String(index).padStart(3, '0')}` as const;
      expect(errorNameFor(code)).toMatch(/^[A-Z_]+$/);
    }
  });
});

describe('Cache lock', () => {
  const root = getWorkspaceRoot('lock');
  beforeAll(async () => {
    await fs.rm(root, { recursive: true, force: true });
    await fs.mkdir(root, { recursive: true });
  });
  afterAll(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it('lets exactly one run hold the lock', async () => {
    const first = await acquireCacheLock(root);
    expect(first).not.toBeNull();

    const second = await acquireCacheLock(root);
    expect(second).toBeNull();

    await first!.release();
    const third = await acquireCacheLock(root);
    expect(third).not.toBeNull();
    await third!.release();
  });

  it('steals a stale lock instead of deadlocking forever', async () => {
    const lockPath = path.join(root, '.assetflow', 'cache.lock');
    await fs.mkdir(path.dirname(lockPath), { recursive: true });
    await fs.writeFile(lockPath, JSON.stringify({ pid: 1, startedAt: '2020-01-01T00:00:00.000Z' }));

    const lock = await acquireCacheLock(root);
    expect(lock).not.toBeNull();
    await lock!.release();
  });
});

describe('CLI exit-code contract (E2E)', () => {
  const root = getWorkspaceRoot('contracts');
  const run = (args: string[]) =>
    execa('node', [cliBinary, ...args], { cwd: root, reject: false });

  beforeAll(async () => {
    await setupTestWorkspace('contracts');
  });

  afterAll(async () => {
    await cleanupTestWorkspace('contracts');
  });

  it('exits 0 on a successful run', async () => {
    const result = await run(['optimize']);
    expect(result.exitCode).toBe(0);
  });

  it('exits 2 and names the file when --config is missing', async () => {
    const result = await run(['optimize', '--config', 'nope.json']);
    const output = `${result.stdout}${result.stderr}`;

    expect(result.exitCode).toBe(2);
    expect(output).toContain('AF002');
    expect(output).toContain('CONFIG_NOT_FOUND');
    expect(output).toContain('nope.json');
    expect(output).toContain('hint:');
  });

  it('exits 2 on an invalid config', async () => {
    await fs.writeFile(path.join(root, 'bad.json'), JSON.stringify({ quality: 500 }), 'utf8');
    const result = await run(['optimize', '--config', 'bad.json']);

    expect(result.exitCode).toBe(2);
    expect(`${result.stdout}${result.stderr}`).toContain('AF001');
  });

  it('exits 2 when the report does not exist yet', async () => {
    await fs.rm(path.join(root, 'assetflow-report.json'), { force: true });
    const result = await run(['report']);

    expect(result.exitCode).toBe(2);
    expect(`${result.stdout}${result.stderr}`).toContain('AF004');
  });
});

describe('JSON envelope (E2E)', () => {
  const root = getWorkspaceRoot('envelope');

  beforeAll(async () => {
    await setupTestWorkspace('envelope');
    // Non-alphabetical creation order to prove the results are sorted, not incidental.
    await sharp({ create: { width: 300, height: 200, channels: 3, background: { r: 20, g: 90, b: 200 } } })
      .png({ compressionLevel: 0 })
      .toFile(path.join(root, 'public', 'zebra.png'));
    await sharp({ create: { width: 300, height: 200, channels: 3, background: { r: 200, g: 90, b: 20 } } })
      .png({ compressionLevel: 0 })
      .toFile(path.join(root, 'public', 'alpha.png'));
  });

  afterAll(async () => {
    await cleanupTestWorkspace('envelope');
  });

  it('is valid JSON with a schema version and a matching exit code', async () => {
    const { stdout, exitCode } = await execa('node', [cliBinary, 'optimize', '--json'], { cwd: root });
    const envelope = JSON.parse(stdout.slice(stdout.indexOf('{')));

    expect(exitCode).toBe(0);
    expect(envelope.schemaVersion).toBe(ENVELOPE_SCHEMA_VERSION);
    expect(envelope.command).toBe('optimize');
    expect(envelope.ok).toBe(true);
    expect(envelope.exitCode).toBe(0);
    expect(envelope.tool.name).toBe('assetflow-cli');
    expect(envelope.encoder.sharp).toBeTruthy();
    expect(envelope.summary.sources).toBeGreaterThan(0);
  });

  it('sorts results so two runs diff cleanly', async () => {
    const { stdout } = await execa('node', [cliBinary, 'optimize', '--json'], { cwd: root });
    const envelope = JSON.parse(stdout.slice(stdout.indexOf('{')));
    const sources = envelope.results.map((row: { source: string }) => row.source);

    expect(sources).toEqual([...sources].sort((a: string, b: string) => a.localeCompare(b)));
    expect(sources).toContain('public/alpha.png');
    expect(sources.indexOf('public/alpha.png')).toBeLessThan(sources.indexOf('public/zebra.png'));
  });

  it('reports doctor as JSON too', async () => {
    const { stdout } = await execa('node', [cliBinary, 'doctor', '--json'], { cwd: root });
    const envelope = JSON.parse(stdout.slice(stdout.indexOf('{')));

    expect(envelope.command).toBe('doctor');
    expect(envelope.summary.images).toBeGreaterThan(0);
    expect(typeof envelope.summary.healthScore).toBe('number');
  });
});

// Windows has no POSIX signal delivery to a native child (Git Bash's `kill -INT`
// cannot reach it), so this contract is verified on Linux/macOS CI only.
const sigint = process.platform === 'win32' ? it.skip : it;

describe('Interruption contract (E2E)', () => {
  const root = getWorkspaceRoot('sigint');

  beforeAll(async () => {
    await setupTestWorkspace('sigint');
    const noise = Buffer.alloc(1200 * 900 * 3);
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 53 + (i >> 2) * 7) % 256;
    for (let index = 0; index < 40; index++) {
      await sharp(noise, { raw: { width: 1200, height: 900, channels: 3 } })
        .png({ compressionLevel: 0 })
        .toFile(path.join(root, 'public', `burst-${String(index).padStart(2, '0')}.png`));
    }
  }, 60_000);

  afterAll(async () => {
    await cleanupTestWorkspace('sigint');
  });

  sigint('exits 130 and leaves no partial file behind', async () => {
    const child = execa('node', [cliBinary, 'optimize'], { cwd: root, reject: false });
    await new Promise((resolve) => setTimeout(resolve, 900));
    child.kill('SIGINT');
    const result = await child;

    expect(result.exitCode).toBe(130);

    const entries = await fs.readdir(path.join(root, 'public'));
    expect(entries.filter((name) => name.includes('.assetflow-tmp-'))).toEqual([]);
    expect(`${result.stdout}${result.stderr}`).toMatch(/Interrupted/);
  }, 30_000);
});
