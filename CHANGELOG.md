# Changelog

All notable changes to this project will be documented in this file.

## [1.3.0] - 2026-11-26

The adoption loop, and the safety release that was planned as `1.2.1`. Those two
got merged because the safety fixes are a prerequisite for the gate, and shipping
them apart would have meant reverting working features to satisfy a release
number. Everything listed under 1.2.1 below is included here.

### Added
- **`assetflow check`** — the CI gate. Rules are data, not branches: `total-budget`, `file-budget`, `missing-modern-format`. Exit `0` within budget, `1` on findings, `2` when the tool cannot run. Supports `--json` (stable envelope) and `--fail-on warning`.
- **`assetflow init` freezes the budget (ratchet).** It scans the repository, sums today's image bytes, derives a per-file ceiling from the p95 file size (minimum 512 KB), and writes both into `budgets`. Adopting the gate no longer requires a cleanup project: existing debt is frozen, new regressions fail. `--force` re-freezes; `--json` prints the computed numbers.
- **Budget config:** `budgets.totalBytes`, `budgets.maxFileBytes`, `budgets.requireModernFormat`, `budgets.ignore`, `check.failOn`, `check.ignore`. Waivers live in the config, so they show up in review.
- **Reproducible benchmark (`npm run bench`):** `bench/run.mjs` generates a deterministic 9-fixture corpus (3 size classes, 3 content types), measures cold encode time (median of 3 runs with outputs deleted between runs), warm cache time, skip rate, output bytes and peak RSS across 3 quality presets and 2 formats, and writes `bench/results/<date>.csv` with the encoder versions. No network, no downloaded dataset. SSIM is deliberately not reported: it is not measured yet.
- **README assets are generated, not drawn, in a flat light theme:** `npm run assets` (`scripts/make-readme-assets.mjs`) runs the real CLI against deterministic fixtures and renders the screenshots as SVG, so they cannot drift from the product. macOS-style window chrome (coloured traffic lights, hairline title bar, soft shadow), a typographic banner, and a benchmark panel drawn **from `bench/results/*.csv`** rather than invented. New light-theme screenshots for `init`, `check` (pass and fail), `optimize`, `doctor` and `report`; the banner and the pipeline diagram are regenerated as flat typographic SVGs (no gradients, no glow); the fabricated benchmark graphic was replaced with a panel that states there is no reproducible benchmark yet. Doctor's savings list no longer renders a `-` prefix, so a zero saving read as `-0 B` before.
- **Pull-request gate:** `action.yml` (composite) and `.github/workflows/assetflow-pr.yml`. Least privilege (`contents: read`, `pull-requests: write`), one comment updated in place by marker, fork PRs skip the comment instead of failing, `fetch-depth: 0` ready for a base comparison.

## [1.2.1] - 2026-11-26 (not published as its own version)

Safety release. Folded into `1.3.0`; the fixes below ship there. `1.2.0` was never
published to npm — the previous public version is `1.0.1`.

This is the first release built from the P0 plan in `TODO.md`. `1.2.0` was never published to npm; the previous public version is `1.0.1`.

### Fixed
- **Colour profiles are no longer stripped by default.** Metadata stripping now separates privacy data (EXIF/GPS) from colour management: an embedded ICC profile (Display-P3, Adobe RGB) is preserved, because dropping it silently shifts colour in every browser. New `colorProfile: "keep" | "srgb"` option (default `keep`); `"srgb"` converts wide-gamut sources to sRGB. Included in the cache policy hash, since it changes output bytes.
- **Collision detection now uses filesystem identity, not string identity.** `Hero.png` + `hero.jpg` were treated as different base names and both wrote one file on NTFS/APFS, silently destroying the first output. Base names are now compared case-folded and NFC-normalized, so the P0-2 guarantee holds on Windows and macOS as well as Linux.
- **Symlinks can no longer escape the project root.** The scanner stops following linked directories and verifies the real path of every candidate; anything resolving outside the repo is refused and reported (`Skipped N path(s) outside the project root`). Previously a junction inside `public/` let the tool write — and with `deleteOriginal`, delete — files outside the project.
- **Outputs are written atomically.** Each output is written to a temporary file in the same directory, fsynced, then renamed into place, so a crash or interruption leaves a complete file or no file. `ASSETFLOW_TEST_FAIL_AFTER` can exercise that window in tests.
- **The cache verifies recorded outputs.** `CacheData` now stores the size of every output it wrote (`outputs`, cache `version: 2`); a cache hit requires the on-disk size to match. A truncated output — the classic crash-mid-write result — is re-encoded instead of being trusted as `skipped (unchanged)`.
- **P0-1 Delete guard:** `deleteOriginal` no longer removes a source unless every requested format has a durable output whose stat size matches; otherwise the source is kept with a `deleteSkippedReason`. `--dry-run` never deletes.
- **P0-2 Collision-safe output names:** same-basename siblings (`hero.png` + `hero.jpg`) no longer overwrite a shared `hero.webp`; colliding outputs get a `-<ext>` suffix (`hero-png.webp`, `hero-jpg.webp`). Lone sources keep legacy names.
- **P0-3 EXIF orientation:** orientations 5–8 swap logical width/height and every encode pipeline starts with `.rotate()` so phone photos ship upright.
- **P0-4 Cache fingerprint:** the cache key now includes the AssetFlow tool version, encoder build (sharp/vips), and encoding policy (format, quality, preset, responsive, sizes, keepMetadata). Changing any of these forces re-encoding; non-encoding options do not.
- **P0-5 `--config <path>` honored:** `loadConfig(projectRoot, configPath?)` resolves relative paths against the project root and throws a clear error for a missing explicit file instead of silently falling back.
- **P0-6 Correct `--version`:** reports AssetFlow's own version instead of the host project's `package.json`. Report JSON now includes both `version` (project) and `toolVersion` (AssetFlow).
- **P0-7 README install commands:** all `npx assetflow` commands corrected to `npx assetflow-cli@latest`; added package-name note; removed "production-grade"; benchmark numbers labelled historical/not reproducible; added Safety section; documented `--config`.

### Added
- **Exit-code contract:** `0` success · `1` findings · `2` tool error · `130` interrupted. Every known failure is an `AssetFlowError` with a stable code (`AF001`–`AF010`), a message naming the file, and a one-line hint. Unknown crashes exit 2 instead of 1.
- **`--json` envelope** for `optimize` and `doctor`: `schemaVersion`, tool/encoder identity, `ok`, `exitCode`, `summary`, sorted `results`, `warnings`. Sorted output means two runs over the same tree diff cleanly.
- **Graceful `Ctrl-C`:** `optimize` stops dispatching new files, finishes the encodes in flight, flushes the cache and exits `130` — with no temporary file left behind.
- **Cache lock** (`.assetflow/cache.lock`): concurrent runs no longer interleave read-modify-write on `cache.json`; a second run skips the cache write and says so. A lock older than 10 minutes is reclaimed.

### Changed
- **Dependency diet:** `ora`, `log-update`, `gradient-string`, `string-width` and `@types/gradient-string` removed (36 transitive packages), and `execa` moved to `devDependencies` — the four `git` calls now use `node:child_process`. Runtime dependencies: 12 → **7**.
- **Terminal output is plain:** `logger.ts` 556 → 310 lines. No redraw loop, no gradients, no box art — one line per fact, stable across runs and readable in CI logs. All exported renderer functions kept, so nothing else changed.
- **Coverage is a real ratchet now.** `@vitest/coverage-v8` added, `npm run test:coverage` script added, thresholds set to the measured floor (54% lines/statements, 69% branches, 49% functions) instead of an unenforced 95%. CI gains a `coverage` job and a `package-smoke` job that installs the packed tarball in a temp directory and runs `--version`, `init`, `doctor`.
- **Orphaned test scripts removed:** `src/tests/run-stress-tests.ts` and `src/tests/run-fixtures.ts` were neither run by vitest nor referenced by any script or workflow.
- `OptimizationResult` gains `deletedSource`, `deleteSkippedReason`, and `outputSuffix` fields.
- `CacheData` gains optional `fingerprint`.
- `getToolVersion()` added in `src/utils/version.ts`; `getPackageVersion()` removed.
- The optimizer now explains itself in the run output and in `assetflow-report.json`: a kept source prints `kept original: <reason>`, a collision-suffixed output prints the rename, and both become report warnings.

### Release engineering
- `npm publish` now runs with `--provenance`, so the tarball is signed and linked to its GitHub Actions run on npmjs.com.
- `prepublishOnly` now gates a publish on `npm run lint && npm test && npm run build`, not just the build.
- The release workflow runs lint, the test suite, the build, and `node dist/index.js --version` before publishing.

## [1.2.0] - 2026-11-26

### Changed
- The repository is **not** open source. It stays under the AssetFlow Community License v1.0 (personal and non-commercial use), with commercial terms in `COMMERCIAL_LICENSE.md`.
- Removed `COMMERCIAL_LICENSE.md` and the paid-tier licensing plan document; optional commercial support now lives in `SUPPORT.md`.
- Rewrote the README license section, `SECURITY.md`, `NOTICE` and `TRADEMARK.md` to match the Community License.
- `engines` field declaring Node `>=18.17.0` so unsupported versions warn on install instead of failing at runtime.

## [1.1.0] - 2026-06-23

### Added
- Premium startup sequence with quick progress transitions and automatic framework detection (Next.js, Vite, React, Vue, Astro).
- Project Overview Card with Unicode borders representing framework, source image count, target format, and execution mode.
- Graded Health Score system with character bar visual gauges, letter grades (A+ to D), and status summaries.
- Side-by-side Before/After optimization size reduction charts.
- Detailed Folder Breakdown ASCII tables showing estimated savings per directory.
- Ranked recommendations engine categorized by High, Medium, and Low impact.
- Live progress updates with in-place overwrites (Speed, ETA, percent bars, and current file).
- Support for `--json` on the `report` command to fetch raw metrics in scripted and automated CI environments.
- Native accessibility fallback configurations (under NO_COLOR, TERM=dumb, CI environment variables, or --no-animations flags).
- Custom 80/100/120 column terminal responsive alignment.

## [1.0.0] - 2026-06-23

Initial production-ready release of AssetFlow CLI.

### Added
- Recursive glob-based image file discovery.
- In-place compression and conversion to WebP and AVIF.
- Concurrent WebP + AVIF output generation (via `format: "both"`).
- Aspect-ratio preserving responsive variants generator.
- EXIF, GPS, and color profile metadata stripping by default.
- Caching and historical fingerprinting to track health improvements.
- Deterministic doctor audit reports with project health scoring.
- Background watcher utilizing Chokidar for real-time local optimizations.
- Git diff filters to optimize changed and untracked files only.
- Zod schema validations for `assetflow.config.json`.
- Complete Vitest unit and integration test suites.
- GitHub Actions CI/CD workflows.
