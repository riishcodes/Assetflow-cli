# 0001 — Delete the source only after a verified, durable output

**Date:** 2026-11-26 · **Status:** accepted · **Code:** `src/core/optimizer.ts`

## Context

`deleteOriginal` removes files from a user's repository. The original
implementation unlinked the source whenever the option was set, after the encode
loop — including when every encode had been skipped because the output would be
larger than the source. A tool that deletes an image and writes nothing in its
place is a data-loss incident, not a bug report.

## Decision

The unlink is the **last** step and is gated on all of:

- `deleteOriginal === true` and not `--dry-run`
- no error for this file
- at least one output was written
- **every requested format** appears in the written outputs
- a re-`stat` of each output matches the byte length we encoded, before the unlink
- the unlink itself is wrapped, so a failure degrades to "kept the original with a
  reason" instead of failing the run

When the guard refuses, the run prints `kept original: <reason>` and the report
records it as a warning.

## Alternatives rejected

- **Trust the encoder callback.** It reports success for a buffer, not for bytes
  on disk. A full disk or a crash between write and callback is invisible to it.
- **Delete first, write after.** Faster, and unrecoverable.
- **Never offer deletion.** The safest option, but teams that actually want
  `.webp`-only folders would keep a second tool just for `rm`. The guard makes
  the feature defensible instead of removing it.

## Consequences

- Each deleted source costs one extra `stat` per output (negligible).
- A skipped encode leaves the source in place, which is the correct outcome but
  means `format: "both"` sometimes keeps files a user expected to disappear.
- `OptimizationResult` carries `deletedSource` and `deleteSkippedReason`, so the
  decision is visible in both the terminal and `assetflow-report.json`.
- The next step is journalling: replacing `unlink` with a move into
  `.assetflow/backups/<txn>/` makes the write *reversible* rather than merely
  *safe* (TODO P1-3).
