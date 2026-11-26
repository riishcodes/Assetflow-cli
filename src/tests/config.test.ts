import { describe, it, expect } from 'vitest';
import { ConfigSchema, getDefaultConfig } from '../config/schema.js';
import { mergeConfig, loadConfig } from '../config/manager.js';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';

describe('Configuration Schema & Merging', () => {
  it('should parse and load defaults correctly', () => {
    const defaults = getDefaultConfig();
    expect(defaults.quality).toBe(80);
    expect(defaults.format).toBe('webp');
    expect(defaults.deleteOriginal).toBe(false);
    expect(defaults.ignore).toContain('node_modules');
    expect(defaults.preset).toBe('balanced');
    expect(defaults.responsive).toBe(false);
    expect(defaults.sizes).toEqual([640, 1280, 1920]);
  });

  it('should validate custom settings correctly', () => {
    const custom = ConfigSchema.parse({
      quality: 90,
      format: 'both',
      preset: 'quality',
      responsive: true,
      sizes: [320, 480],
    });

    expect(custom.quality).toBe(90);
    expect(custom.format).toBe('both');
    expect(custom.preset).toBe('quality');
    expect(custom.responsive).toBe(true);
    expect(custom.sizes).toEqual([320, 480]);
  });

  it('should fail validation on invalid values', () => {
    expect(() => ConfigSchema.parse({ quality: 120 })).toThrow();
    expect(() => ConfigSchema.parse({ format: 'png' })).toThrow();
    expect(() => ConfigSchema.parse({ preset: 'ultra' })).toThrow();
    expect(() => ConfigSchema.parse({ sizes: [-50] })).toThrow();
  });

  it('should merge command line options over loaded config', () => {
    const baseConfig = getDefaultConfig();
    
    // Override format and quality
    const merged = mergeConfig(baseConfig, {
      format: 'avif',
      quality: 75,
    });

    expect(merged.format).toBe('avif');
    expect(merged.quality).toBe(75);
    expect(merged.preset).toBe('balanced'); // Unchanged
  });

  it('should apply preset-specific default quality on merge', () => {
    const baseConfig = getDefaultConfig();

    // Select quality preset without providing a custom quality override
    const mergedQuality = mergeConfig(baseConfig, {
      preset: 'quality',
    });
    expect(mergedQuality.preset).toBe('quality');
    expect(mergedQuality.quality).toBe(95);

    // Select compression preset
    const mergedCompression = mergeConfig(baseConfig, {
      preset: 'compression',
    });
    expect(mergedCompression.preset).toBe('compression');
    expect(mergedCompression.quality).toBe(60);
  });

});

describe('Explicit --config path loading', () => {
  const tmp = fsSync.mkdtempSync(path.join(os.tmpdir(), 'assetflow-config-'));

  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
  });

  it('returns defaults when no config file exists', async () => {
    const empty = path.join(tmp, 'empty');
    await fs.mkdir(empty, { recursive: true });
    const config = await loadConfig(empty);
    expect(config.quality).toBe(80);
  });

  it('loads a relative custom config path', async () => {
    await fs.writeFile(path.join(tmp, 'custom.json'), JSON.stringify({ quality: 42 }), 'utf8');
    const config = await loadConfig(tmp, 'custom.json');
    expect(config.quality).toBe(42);
  });

  it('loads an absolute custom config path', async () => {
    const abs = path.join(tmp, 'abs.json');
    await fs.writeFile(abs, JSON.stringify({ quality: 77 }), 'utf8');
    const config = await loadConfig(tmp, abs);
    expect(config.quality).toBe(77);
  });

  it('rejects a missing explicit config file naming the file', async () => {
    await expect(loadConfig(tmp, 'missing.json')).rejects.toThrow(/missing\.json/);
  });

  it('rejects invalid JSON naming the resolved path', async () => {
    const bad = path.join(tmp, 'bad.json');
    await fs.writeFile(bad, '{ not json', 'utf8');
    await expect(loadConfig(tmp, 'bad.json')).rejects.toThrow(bad);
  });

  it('an explicit config takes precedence over assetflow.config.json', async () => {
    await fs.writeFile(path.join(tmp, 'assetflow.config.json'), JSON.stringify({ quality: 10 }), 'utf8');
    await fs.writeFile(path.join(tmp, 'custom.json'), JSON.stringify({ quality: 90 }), 'utf8');
    const config = await loadConfig(tmp, 'custom.json');
    expect(config.quality).toBe(90);
  });
});
