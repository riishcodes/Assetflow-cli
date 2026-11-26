/*
 * Copyright (c) 2026 AssetFlow.
 * SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0
 *
 * https://flow.riish.in
 */

/**
 * Exit-code contract (documented in README and enforced by tests):
 *   0   success, nothing to report
 *   1   findings (budget/quality violations at or above --fail-on)
 *   2   tool error: bad config, unreadable input, unsupported environment
 *   130 interrupted (SIGINT) after a graceful stop
 */
export type ExitCode = 0 | 1 | 2 | 130;

export type ErrorCode =
  | 'AF001' // CONFIG_INVALID
  | 'AF002' // CONFIG_NOT_FOUND
  | 'AF003' // INPUT_TOO_LARGE
  | 'AF004' // INPUT_UNREADABLE
  | 'AF005' // OUTPUT_NOT_DURABLE
  | 'AF006' // OUTSIDE_PROJECT_ROOT
  | 'AF007' // NO_DISK_SPACE
  | 'AF008' // GIT_UNAVAILABLE
  | 'AF009' // ENCODER_MISMATCH
  | 'AF010'; // INTERRUPTED

const MESSAGES: Record<ErrorCode, string> = {
  AF001: 'CONFIG_INVALID',
  AF002: 'CONFIG_NOT_FOUND',
  AF003: 'INPUT_TOO_LARGE',
  AF004: 'INPUT_UNREADABLE',
  AF005: 'OUTPUT_NOT_DURABLE',
  AF006: 'OUTSIDE_PROJECT_ROOT',
  AF007: 'NO_DISK_SPACE',
  AF008: 'GIT_UNAVAILABLE',
  AF009: 'ENCODER_MISMATCH',
  AF010: 'INTERRUPTED',
};

export interface AssetFlowErrorOptions {
  /** What the user should do next. Required: an error without a next step is a bug report. */
  hint: string;
  exitCode?: ExitCode;
  cause?: unknown;
}

/**
 * The only error type the CLI is allowed to render as a known failure.
 * Anything else is an unexpected crash and exits 2 with the stack suppressed.
 */
export class AssetFlowError extends Error {
  readonly code: ErrorCode;
  readonly hint: string;
  readonly exitCode: ExitCode;

  constructor(code: ErrorCode, message: string, options: AssetFlowErrorOptions) {
    super(message);
    this.name = 'AssetFlowError';
    this.code = code;
    this.hint = options.hint;
    this.exitCode = options.exitCode ?? 2;
    if (options.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }

  /** One line, stable enough for a CI log to grep. */
  format(): string {
    return `${this.code} ${MESSAGES[this.code]} — ${this.message}`;
  }
}

export function isAssetFlowError(error: unknown): error is AssetFlowError {
  return error instanceof AssetFlowError;
}

export function errorNameFor(code: ErrorCode): string {
  return MESSAGES[code];
}

/** Maps Node filesystem error codes onto the taxonomy. */
export function codeForFsError(error: unknown): ErrorCode {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'ENOSPC') return 'AF007';
  if (code === 'EACCES' || code === 'EPERM' || code === 'EISDIR' || code === 'ENOENT') return 'AF004';
  return 'AF005';
}
