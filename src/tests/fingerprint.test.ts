/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { getEncoderFingerprint, getPolicyHash, getCacheFingerprint } from '../core/fingerprint.js';
import type { AssetFlowConfig } from '../config/schema.js';
import { getDefaultConfig } from '../config/schema.js';

function cloneConfig(config: AssetFlowConfig): AssetFlowConfig {
  return JSON.parse(JSON.stringify(config)) as AssetFlowConfig;
}

describe('Cache fingerprint', () => {
  const base = getDefaultConfig();

  it('getPolicyHash is deterministic', () => {
    expect(getPolicyHash(base)).toBe(getPolicyHash(cloneConfig(base)));
  });

  it('changing quality changes the hash', () => {
    const a = cloneConfig(base);
    const b = cloneConfig(base);
    b.quality = 60;
    expect(getPolicyHash(a)).not.toBe(getPolicyHash(b));
  });

  it('changing format changes the hash', () => {
    const a = cloneConfig(base);
    const b = cloneConfig(base);
    b.format = 'avif';
    expect(getPolicyHash(a)).not.toBe(getPolicyHash(b));
  });

  it('changing keepMetadata changes the hash', () => {
    const a = cloneConfig(base);
    const b = cloneConfig(base);
    b.keepMetadata = true;
    expect(getPolicyHash(a)).not.toBe(getPolicyHash(b));
  });

  it('changing responsive changes the hash', () => {
    const a = cloneConfig(base);
    const b = cloneConfig(base);
    b.responsive = true;
    expect(getPolicyHash(a)).not.toBe(getPolicyHash(b));
  });

  it('changing sizes changes the hash', () => {
    const a = cloneConfig(base);
    const b = cloneConfig(base);
    b.sizes = [1280];
    expect(getPolicyHash(a)).not.toBe(getPolicyHash(b));
  });

  it('encoding-only options that change bytes invalidate the hash', () => {
    const presets = ['balanced', 'quality', 'compression'] as const;
    const hashes = presets.map((preset) => {
      const c = cloneConfig(base);
      c.preset = preset;
      return getPolicyHash(c);
    });
    expect(new Set(hashes).size).toBe(presets.length);
  });

  it('non-encoding options do NOT change the hash', () => {
    const variants: Record<string, AssetFlowConfig> = {
      deleteOriginal: { ...base, deleteOriginal: true },
      directories: { ...base, directories: ['public'] },
      ignore: { ...base, ignore: ['vendor'] },
      watch: { ...base, watch: true },
      preset: { ...base, preset: 'balanced' },
    };
    const baseHash = getPolicyHash(base);
    for (const cfg of Object.values(variants)) {
      expect(getPolicyHash(cfg)).toBe(baseHash);
    }
  });

  it('getEncoderFingerprint contains sharp and vips versions', () => {
    const fp = getEncoderFingerprint();
    expect(typeof fp).toBe('string');
    expect(fp).toContain(sharp.versions.sharp);
    expect(fp).toContain(sharp.versions.vips);
    expect(getEncoderFingerprint()).toBe(fp); // stable
  });

  it('getCacheFingerprint contains the policy hash', async () => {
    const fp = await getCacheFingerprint(base);
    expect(fp).toContain(getPolicyHash(base));
    expect(fp.length).toBeGreaterThan(0);
  });

  it('getCacheFingerprint changes when quality changes', async () => {
    const a = cloneConfig(base);
    const b = cloneConfig(base);
    b.quality = 60;
    expect(await getCacheFingerprint(a)).not.toBe(await getCacheFingerprint(b));
  });
});
