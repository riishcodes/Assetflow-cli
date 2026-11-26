# 0002 — Suffix output names on collision, comparing filesystem identity

**Date:** 2026-11-26 · **Status:** accepted · **Code:** `src/core/naming.ts`

## Context

Output names were `<basename>.<format>`, so `hero.png` and `hero.jpg` in one
folder both wrote `hero.webp` and the last writer silently won. A second, worse
case surfaced in review: `Hero.png` and `hero.jpg` compare as *different* strings
but are the **same file** on NTFS and on default APFS volumes. The first fix
(string equality) therefore remained broken on Windows and macOS.

## Decision

Compare a **collision key** — NFC-normalised, lower-cased base name — and append
`-<sourceExt>` to the output base only when another source image in that directory
shares the key:

- `hero.png` + `hero.jpg` → `hero-png.webp`, `hero-jpg.webp`
- `Hero.png` + `hero.jpg` → `Hero-png.webp`, `hero-jpg.webp` (distinct files)
- a lone `hero.png` → `hero.webp` (unchanged)

The suffixed base is used in the **cache check** as well as the write path;
otherwise a cached run looks for the wrong filename.

## Alternatives rejected

- **Always suffix.** Simple and consistent, but it renames every existing output
  and breaks every user's markup on upgrade. Backward compatibility is a feature.
- **Content-hash suffixes** (`hero.a1b2c3.webp`). Guarantees uniqueness, produces
  filenames nobody can review or type in a diff.
- **Probe the filesystem for case sensitivity at runtime.** Correct per-volume,
  but adds a platform-dependent branch for a case nobody actually ships (Linux
  repos with two same-named images differing only by case). Case-folding
  everywhere is conservative: it may over-suffix on Linux, never under-suffix.

## Consequences

- On a case-sensitive volume, two legitimately distinct sources get suffixed that
  could have shared a base — harmless, slightly less pretty.
- `OptimizationResult.outputSuffix` exposes the decision; the report explains the
  rename instead of leaving a reviewer to guess.
