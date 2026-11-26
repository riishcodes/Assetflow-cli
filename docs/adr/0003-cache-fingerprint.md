# 0003 — Cache on tool + encoder + policy, and verify recorded output sizes

**Date:** 2026-11-26 · **Status:** accepted · **Code:** `src/core/fingerprint.ts`, `src/core/cache-manager.ts`

## Context

The cache key was the SHA-256 of the source file. Changing `quality` 80 → 60,
switching `format` to `avif`, or upgrading `sharp` all still produced
`skipped (unchanged)` — the tool confidently reported work it had not done.
Separately, the cache treated *existence* of an output as proof of validity, so a
file truncated by a crash was trusted forever.

## Decision

**Trust** a cache entry only when all three hold:

1. the stored fingerprint equals the current one —
   `toolVersion | sharp+vips+platform+arch | sha256(format, quality, preset, responsive, sizes, keepMetadata, colorProfile)`
2. the source hash is unchanged
3. the on-disk size of every output matches the size recorded when it was written

Options that cannot change encoded bytes — `deleteOriginal`, `directories`,
`ignore`, `watch` — are deliberately **excluded** from the policy hash. Including
them would throw away valid cache entries for no benefit.

## Alternatives rejected

- **Source hash only.** The original bug.
- **Hash every output on every run.** Correct but reads every generated file on
  every invocation; catastrophic on large trees, and no better than comparing
  sizes for detecting a partial write.
- **Include every config key in the fingerprint.** Cheap to implement, but any
  cosmetic config edit would force a full re-encode.
- **No cache.** Wasteful: the warm path is ~18× faster than cold in
  `bench/results/2026-11-26.csv`.

## Consequences

- The cache shape is versioned (`version: 2`); older caches are treated as a miss,
  so upgrading costs one full re-encode. That is derived state, so it is safe.
- A truncated output is re-encoded instead of trusted — verified by a test that
  truncates a `.webp` and asserts it is rewritten.
- Adding a new byte-affecting option **must** be added to `getPolicyHash`.
