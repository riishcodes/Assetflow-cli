# 0004 — Strip privacy metadata, keep the colour profile

**Date:** 2026-11-26 · **Status:** accepted · **Code:** `src/core/optimizer.ts`, `src/config/schema.ts`

## Context

`keepMetadata: false` stripped *everything* embedded in the file. That bundled
three unrelated concerns: privacy data (EXIF, GPS, camera serial), colour
management (ICC profile) and orientation. Stripping a Display-P3 profile leaves an
untagged WebP, which browsers interpret as sRGB — colours shift, silently, with a
✓ next to the file. Verified on a real fixture: a 480-byte P3 profile disappeared.

## Decision

The default is `colorProfile: "keep"`: privacy metadata is dropped,
`.keepIccProfile()` preserves colour management. `colorProfile: "srgb"` converts
wide-gamut sources to sRGB explicitly (`.withIccProfile('srgb')`).
`keepMetadata: true` still keeps everything. The option is part of the cache
policy hash because it changes output bytes.

## Alternatives rejected

- **Strip everything (status quo).** Smallest files, wrong colours on wide-gamut
  images, no way for the user to know.
- **Keep everything by default.** Preserves EXIF/GPS location data in published
  images — a privacy defect in a tool whose output goes on the public web.
- **Convert everything to sRGB.** Predictable colours, but discards gamut the
  author chose, and degrades P3 photography for no size benefit.

## Consequences

- WebP/AVIF outputs are ~480 bytes larger when the source carries a profile.
- `optimize` may skip an encode for a small flat image whose profile pushes the
  output above the source size (correct behaviour, occasionally surprising).
- Anyone whose pipeline assumed "no metadata at all" must now set
  `colorProfile: "srgb"` or post-process.
