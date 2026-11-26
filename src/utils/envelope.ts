/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */
import sharp from 'sharp';
import { getToolVersion } from './version.js';
import type { ExitCode } from '../core/errors.js';

/** Bumped only for a breaking change to the envelope. See ADR 0008. */
export const ENVELOPE_SCHEMA_VERSION = 1;

export interface Envelope<TSummary, TResult> {
  schemaVersion: number;
  tool: { name: string; version: string };
  encoder: { sharp: string; vips: string; platform: NodeJS.Platform | string; arch: string };
  command: string;
  ok: boolean;
  exitCode: ExitCode;
  summary: TSummary;
  results: TResult[];
  warnings: string[];
}

export interface EnvelopeInput<TSummary, TResult> {
  command: string;
  exitCode: ExitCode;
  summary: TSummary;
  results: TResult[];
  warnings?: string[];
}

/** Sorts rows so a diff between two runs is reviewable. */
export function sortRows<TResult>(results: TResult[], key: (row: TResult) => string): TResult[] {
  return [...results].sort((a, b) => key(a).localeCompare(key(b)));
}

/**
 * Builds the machine-readable output shared by every command that supports
 * `--json`. Output is sorted and key order is fixed, so two runs of the same
 * tree produce identical bytes apart from timestamps in the payload data.
 */
export async function buildEnvelope<TSummary, TResult>(
  input: EnvelopeInput<TSummary, TResult>
): Promise<Envelope<TSummary, TResult>> {
  return {
    schemaVersion: ENVELOPE_SCHEMA_VERSION,
    tool: { name: 'assetflow-cli', version: await getToolVersion() },
    encoder: {
      sharp: sharp.versions.sharp ?? 'unknown',
      vips: sharp.versions.vips ?? 'unknown',
      platform: process.platform,
      arch: process.arch,
    },
    command: input.command,
    ok: input.exitCode === 0,
    exitCode: input.exitCode,
    summary: input.summary,
    results: input.results,
    warnings: input.warnings ?? [],
  };
}
