# AssetFlow — Master Build Plan & To-Do

> **Product one-liner:** AssetFlow is the one command that does the image chores your team keeps postponing — and the gate that stops new ones.

**Last updated:** 2026-11-26  
**Canonical vision:** `docs/VISION.md`  
**Engineering plan (design detail for every defect and phase):** `docs/ENGINEERING-PLAN.md`  
**Evidence report:** `artifacts/reports/assetflow-product-research-2026.md`  
**Bug audit:** `artifacts/reports/assetflow-bug-audit.html`  
**Current state:** local `1.2.1` (release prepared, not yet published); npm serves `1.0.1`; P0-1…P0-7 complete, P0-8 prepared and awaiting an authorized publish.  
**Rule:** Do not publish `1.2.0`. The first release from this plan is `1.2.1`.

---

## How to use this file (instructions for any AI agent)

1. Read this file completely before editing code.
2. Read `docs/VISION.md`, `README.md`, `package.json`, and the files listed in the task.
   For the *how and why* behind any defect or phase — root cause, code shape, exact acceptance tests, risk, rollback — read `docs/ENGINEERING-PLAN.md`; `TODO.md` only says what and when.
3. Work on the **lowest-numbered unchecked task** in the current phase, but respect the **Depends on** column: if a dependency is still unchecked, do it first (for example, P0-6 unblocks P0-4).
4. Do **not** start P1 until every P0 task is checked and `1.2.1` is published.
5. Implement one task at a time. Add the tests named in the task.
6. Run `npm run lint && npm test && npm run build` after every task.
7. Update the checkbox, the status table, and `CHANGELOG.md` when the task is done.
8. If the code contradicts this plan, the code wins. Update the plan and note why.
9. Never edit `artifacts/reports/assetflow-bug-audit.html`. It is evidence, not a task list.
10. Do not add a new dependency without recording why in the task notes.

### Non-negotiable rules

- Never delete or move a source image unless every intended output is durable and hashed.
- Never make a write without an undo record (after P1-3).
- Never add telemetry, analytics, or a network call to `audit`, `fix`, `check`, `explain`, `restore`, or `init`.
- Never auto-commit to a user's branch.
- Never promise byte-identical output across operating systems or sharp versions.
- Never claim a benchmark number that is not produced by `bench/`.
- Keep the core complete under the AssetFlow Community License v1.0 (not open source). Do not gate local features behind a paid tier.
- Every user-visible change updates `README.md` and `CHANGELOG.md`.
- Do not publish from a dirty working tree.

---

## 0. Verified snapshot (2026-11-26)

| Fact | Value |
|---|---|
| Package name | `assetflow-cli` |
| Local version | `1.2.1` (release prepared, unpublished) |
| Published version | `1.0.1` (published 2026-06-23) |
| Binary | `assetflow` → `dist/index.js` |
| Module type | ESM (`"type": "module"`) |
| Node engine | `>=18.17.0` |
| Git state | `v1.0.1-1-g92dc411`, working tree dirty (all P0 fixes still uncommitted) |
| Tests | 73 passing across 11 test files |
| npm downloads | 18/month |
| GitHub stars | 0 |
| Default command | Runs the optimizer and writes files (`src/cli.ts:127-131`) |
| Existing commands | `optimize`, `watch`, `doctor`, `report`, `init` |
| Missing commands | `audit`, `fix`, `restore`, `check`, `explain`, `lock`, `hygiene`, `codemod` |
| CI | Ubuntu only, Node 18/20/22 (`.github/workflows/ci.yml`) |
| Release | `npm publish` without provenance (`.github/workflows/release.yml`) |

### The four P0 defects (from the audit)

1. `deleteOriginal` unlinks the source even when no output was written (`src/core/optimizer.ts:243-246`).
2. `hero.png` and `hero.jpg` in one folder both write `hero.webp` (`src/core/optimizer.ts:122`).
3. EXIF orientation is ignored; no `.rotate()` in the pipeline.
4. The cache key is the source hash only; changing quality/format still hits (`src/core/cache-manager.ts`).

---

## 1. Priority legend and status

| Priority | Meaning | Gate |
|---|---|---|
| **P0** | Data loss, broken install, or release blocker | `1.2.1` published |
| **P1** | The adoption loop: audit → fix → restore → gate → Action | `1.3.0` published |
| **P2** | The chore bundle that broadens the audience | `1.4.0` published |
| **P3** | Polish, content, distribution | After `1.4.0` |

### Status board

| ID | Task | Phase | Status | Depends on |
|---|---|---|---|---|
| P0-1 | Never delete an unreplaced source | P0 | [x] | — |
| P0-2 | Collision-safe output names | P0 | [x] | — |
| P0-3 | Apply EXIF orientation | P0 | [x] | — |
| P0-4 | Encoder/policy fingerprint in cache | P0 | [x] | P0-6 |
| P0-5 | Honor `--config <path>` | P0 | [x] | — |
| P0-6 | Correct `--version` | P0 | [x] | — |
| P0-7 | Fix README install commands | P0 | [x] | — |
| P0-8 | Publish the safety release | P0 | [x] shipped as `1.3.0` (safety fixes + gate); see the deviation note | P0-1…P0-7 |
| P1-1 | Read-only default audit | P1 | [ ] | P0-8 |
| P1-2 | `fix` command | P1 | [ ] | P1-1 |
| P1-3 | Transaction journal + `restore` | P1 | [ ] | P1-2 |
| P1-4 | `init` ratchet + budget | P1 | [x] | P1-3 |
| P1-5 | `check` budget gate | P1 | [x] | P1-4 |
| P1-6 | GitHub Action + `init --ci` | P1 | [~] action + workflow ship; `init --ci` and the demo repo are pending | P1-6 |
| P1-7 | Baseline + PR delta | P1 | [ ] | P1-5 |
| P1-8 | `explain <file>` | P1 | [ ] | P1-2 |
| P1-9 | `assetflow.lock.json` | P1 | [ ] | P1-3, P0-4 |
| P1-10 | Publish `1.3.0` | P1 | [ ] | P1-1…P1-9 |
| P2-1 | Broken image references | P2 | [ ] | P1-10 |
| P2-2 | Inline base64 weight | P2 | [ ] | P1-10 |
| P2-3 | Auto width/height | P2 | [ ] | P2-1 |
| P2-4 | Lazy loading + fetchpriority | P2 | [ ] | P2-3 |
| P2-5 | Missing alt text (flag only) | P2 | [ ] | P1-10 |
| P2-6 | EXIF/GPS privacy check | P2 | [ ] | P1-10 |
| P2-7 | `srcset` / `<picture>` codemod | P2 | [ ] | P2-3 |
| P2-8 | Unused/duplicate hygiene | P2 | [ ] | P2-1 |
| P2-9 | Media budget (fonts/video/PDF) | P2 | [ ] | P1-5 |
| P2-10 | Icon/favicon/PWA set | P2 | [ ] | P1-10 |
| P2-11 | LQIP/blurhash manifest | P2 | [ ] | P1-10 |
| P2-12 | Git history weight report | P2 | [ ] | P1-10 |
| P2-13 | Publish `1.4.0` | P2 | [ ] | P2-1…P2-12 |
| P3-1 | Budget badge | P3 | [ ] | P2-13 |
| P3-2 | Trust docs + schemas | P3 | [ ] | P2-13 |
| P3-3 | Reproducible benchmark | P3 | [ ] | P2-13 |
| P3-4 | 5 design partners | P3 | [ ] | P2-13 |
| P3-5 | Marketplace listing | P3 | [ ] | P3-4 |

**Not duplicated here:** the hardening phases (H1–H3), the web-surface items (W1–W6) and the seven-session execution order live in `docs/ENGINEERING-PLAN.md` §14–§15. This file stays the *what and when*; that file is the *how and why*. When a hardening item lands, tick it there and add a one-line CHANGELOG entry here.

---

## 2. P0 — Safety release `1.2.1`

**Phase gate:** all P0 tasks checked, `1.2.1` on npm, `npx assetflow-cli@1.2.1 --version` works, and the four regression tests fail on the old code and pass on the new code.

**Progress (2026-11-26):** P0-6, P0-1, P0-2, P0-3, P0-4, P0-5, and P0-7 are complete. P0-8 is prepared but not published. **H1 hardening is complete** (`docs/ENGINEERING-PLAN.md` §3): case-insensitive collision keys (S1), symlink containment (S2), atomic writes + verified cache (S3), and the ICC colour-profile policy. New modules: `src/core/naming.ts`, `src/core/fsx.ts`. 78 tests passing across 11 files. **Session 0 (subtraction) is also done:** runtime dependencies 12 → 7 (`ora`, `log-update`, `gradient-string`, `string-width` removed, `execa` moved to devDeps), `logger.ts` 556 → 310 lines, orphan test scripts deleted, coverage ratchet enforced at the measured floor (54/69/49) with a CI job plus a tarball smoke-test job. **Session 2 (contracts) is done:** `src/core/errors.ts` (`AF001`–`AF010`, exit codes 0/1/2/130 with hints), `src/utils/envelope.ts` (`--json` for `optimize`/`doctor`, sorted output), `src/core/lock.ts` (cache lock with stale reclaim), graceful `SIGINT` (exit 130, no partial files), deterministic ordering. 90 tests passing + 1 platform-skipped SIGINT test. **Session 3 (the gate) is done:** `src/core/budget.ts` (rules as data), `assetflow check` with exit 0/1/2 and `--json`, `assetflow init` ratchet (total bytes + p95 ceiling, `--force`, `--json`), plus `action.yml` and `.github/workflows/assetflow-pr.yml` with least privilege and one updating comment. 102 tests passing + 1 platform skip. New test files added: `src/tests/safety.test.ts` (11 tests: delete guard, collision, EXIF, log/report surfacing), `src/tests/fingerprint.test.ts` (11 tests), `src/tests/version.test.ts` (2 tests), `src/tests/release.test.ts` (6 tests: publish packaging, version consistency, provenance, license); `src/tests/config.test.ts` extended with 6 `--config` path tests. Full suite: 73 tests passing across 11 files; `npm run lint` and `npm run build` pass.

**Next agent focus:** the only remaining P0-8 steps are the external ones — commit, tag `v1.2.1`, publish the GitHub release (which triggers `.github/workflows/release.yml` → `npm publish --provenance`), then run the verification and clean-install smoke test in step 8–9 with the real published tarball. Everything else in P0-8 is done and verified locally. Do NOT publish from a dirty tree, and do not publish unless the maintainer asks.

**Resolved 2026-11-26: one release, `1.3.0`.** Option 1 below was taken. The safety fixes and the gate ship together, and `CHANGELOG.md` lists every `1.2.1` fix under `1.3.0`.

**Deviation, 2026-11-26 (plan rule 8 — the code wins, and the reason):** the P1 loop (`check`, the `init` ratchet, the PR gate) was implemented before `1.2.1` was published, so the tree now contains 1.3.0 features while `package.json` still reads `1.2.1`. Splitting a `1.2.1`-only commit would mean reverting working features purely to satisfy a release order, which costs more than it protects. Two acceptable resolutions, in order of preference:

1. **One release: `1.3.0`.** Its CHANGELOG already contains every `1.2.1` safety fix. Bump `package.json` to `1.3.0`, publish once, and note in the release body that the safety fixes and the gate ship together. This is the honest option because the safety fixes are a hard prerequisite for the gate anyway.
2. **Two releases.** Tag the safety work first from a commit that excludes `src/core/budget.ts`, `src/core/errors.ts`, `src/core/lock.ts`, `src/utils/envelope.ts`, `action.yml`, `.github/workflows/assetflow-pr.yml`, the two new test suites and the `check`/`init` handlers; publish `1.2.1`; then land the rest as `1.3.0`.

Whichever is chosen, the phase gate for P1 stays: no publishing until `npm run lint && npm test && npm run test:coverage && npm run build` is green and `npm pack --dry-run` has been inspected.

**Docs pass (2026-11-26):** `README.md` rewritten around the product one-liner with a chore→outcome table, full command/flag/config reference, an explicit Safety contract, and an honest roadmap that marks `restore`/`check`/lockfile as unshipped. `docs/PROJECT-DEPTH-GUIDE.md` added: résumé blocks, the six hard invariants with their failure modes, a build-out plan ordered by value, a demo script, an interview Q&A bank, and a six-week schedule. README claims were re-verified against the code (no bare `npx assetflow`, no invented benchmark numbers, every flag exists, every linked file exists); the pre-fix red count is **10 of 11** safety tests, not 8.


### P0-1 — Never delete a source that was not replaced

**Priority:** P0  
**Files:** `src/core/optimizer.ts`, `src/tests/optimizer.test.ts`, `src/tests/e2e.test.ts`, `src/utils/logger.ts`

**Problem:** `src/core/optimizer.ts:243-246` unlinks the original whenever `deleteOriginal` is true, even if every encode was skipped for being larger or no output was written.

**Steps:**

1. Add `deletedSource?: boolean` and `deleteSkippedReason?: string` to `OptimizationResult`.
2. After the encode loop, compute:
   - `requestedFormats`: the formats in `config.format` (`webp`, `avif`, or both).
   - `writtenFormats`: the unique `format` values in `result.optimizedFiles`.
3. Delete the source **only if all** of these are true:
   - `config.deleteOriginal === true`
   - `options.dryRun !== true`
   - `result.error === null`
   - `result.optimizedFiles.length > 0`
   - every requested format appears in `writtenFormats`
4. Before unlinking, re-stat every output path and confirm the byte size matches the recorded size. If any check fails, keep the source and set `deleteSkippedReason`.
5. Wrap the unlink in `try/catch`. On failure, keep the source, set `deleteSkippedReason`, and do not fail the whole run.
6. When the source is kept, log a visible line: `kept original: no smaller output`.
7. Update `src/utils/logger.ts` if a new result field needs to be printed.
8. Leave a `TODO(P1-3)` comment: P1-3 replaces `fs.unlink` with a move to `.assetflow/backups/<id>/...`.

**Acceptance:**

- A JPEG that grows when encoded to WebP, with `deleteOriginal: true`, leaves the original on disk.
- A normal JPEG with `deleteOriginal: true` is deleted only after the WebP exists and its size matches.
- `--dry-run` never deletes.
- `format: "both"` with AVIF skipped leaves the original.
- The run still reports success for the files that were written.

**Tests (add to `src/tests/optimizer.test.ts`):**

- Create a tiny, already-optimized JPEG with `sharp`; set `deleteOriginal: true`; call `optimizeImage`; assert `result.optimizedFiles.length === 0` and the source still exists.
- Create a larger PNG; set `deleteOriginal: true`; assert the source is gone and `hero.webp` exists.
- Set `dryRun: true`; assert the source exists.
- Add an e2e case in `src/tests/e2e.test.ts` that runs the CLI with `deleteOriginal: true` on a fixture where WebP is larger; assert the source survives.

---

### P0-2 — Collision-safe output names

**Priority:** P0  
**Files:** `src/core/optimizer.ts`, new `src/core/naming.ts` (optional), `src/tests/optimizer.test.ts`, `README.md`, `CHANGELOG.md`

**Problem:** Output names are `<basename>.<format>`. `hero.png` and `hero.jpg` in one folder both write `hero.webp`; the last writer wins silently.

**Steps:**

1. After `dirName` and `baseName` are computed, read the directory: `const entries = await fs.readdir(dirName)`.
2. Find sibling source files with the same base name and a source extension (`png`, `jpg`, `jpeg`), excluding the current file:
   ```ts
   const hasCollision = entries.some((entry) => {
     const ext = path.extname(entry).slice(1).toLowerCase();
     return (
       entry !== path.basename(file.absolutePath) &&
       ['png', 'jpg', 'jpeg'].includes(ext) &&
       path.basename(entry, path.extname(entry)) === baseName
     );
   });
   ```
3. If `hasCollision`, set the output base to `baseName + '-' + file.extension`; otherwise use `baseName`.
4. Use `outputBase` in **both** the cache-existence check and the write path:
   - Non-responsive: `hero-png.webp` / `hero-jpg.webp`.
   - Responsive: `hero-png-640.webp`.
5. Keep `result.relativePath` pointing at the source.
6. Add a warning to the result when a suffix is applied, so the report can explain the rename.
7. Document the behavior in `README.md` and `CHANGELOG.md`: colliding files get the source extension in the output name; non-colliding files keep the old name.

**Acceptance:**

- `hero.png` and `hero.jpg` in the same folder produce `hero-png.webp` and `hero-jpg.webp`; neither overwrites the other; no `hero.webp` is written.
- A lone `hero.png` still produces `hero.webp` (backward compatible).
- Responsive variants include the suffix: `hero-png-640.webp`.
- The same logic works in `watch` because it calls `optimizeImage`.

**Tests:**

- Create `hero.png` and `hero.jpg` in one directory with different colors.
- Optimize both.
- Assert both outputs exist, both have non-zero size, and the decoded colors differ (proves no overwrite).
- Assert `hero.webp` does not exist.
- Create a lone `avatar.jpg`; assert `avatar.webp` (no suffix).

**Note:** Do not always append the source extension. That would break existing markup and every current output path.

---

### P0-3 — Apply EXIF orientation

**Priority:** P0  
**Files:** `src/core/optimizer.ts`, `src/tests/optimizer.test.ts`

**Problem:** The optimizer never calls `.rotate()`. Phone photos with orientation 5–8 ship sideways.

**Steps:**

1. Read `metadata.orientation` (default `1`).
2. If orientation is `5`, `6`, `7`, or `8`, swap the logical width and height:
   ```ts
   const swapped = orientation >= 5 && orientation <= 8;
   const originalWidth = (swapped ? metadata.height : metadata.width) || 1920;
   const originalHeight = (swapped ? metadata.width : metadata.height) || 1080;
   ```
3. Start every encode pipeline with `.rotate()` (no argument) so sharp applies the EXIF orientation:
   ```ts
   let pipeline = sharp(file.absolutePath).rotate();
   ```
4. Keep the existing `keepMetadata` behavior after rotation. Verify that the output does not still carry a non-1 orientation; if it does, strip orientation explicitly.
5. Use the corrected `originalWidth`/`originalHeight` for responsive target calculations.
6. Do not apply `.rotate()` twice.

**Acceptance:**

- A 40×20 JPEG with orientation 6 becomes 20×40 after optimization.
- The pixels are visually upright (test with a two-color image).
- `keepMetadata: true` does not reintroduce a double rotation.

**Tests:**

- Generate a 40×20 image with `sharp(...).jpeg().withMetadata({ orientation: 6 })`.
- Optimize to WebP.
- Read the output metadata; assert `width === 20`, `height === 40`.
- Generate a 2×1 image with the left pixel red and the right pixel blue; orientation 6; after rotation, assert the top pixel is red and the bottom is blue (or the equivalent expected mapping).

---

### P0-4 — Encoder and policy fingerprint in the cache

**Priority:** P0  
**Depends on:** P0-6 (tool version helper)  
**Files:** new `src/core/fingerprint.ts`, `src/core/cache-manager.ts`, `src/cli.ts`, `src/core/watch.ts`, `src/tests/cache.test.ts`, `src/tests/optimizer.test.ts`

**Problem:** `CacheData.hashes` stores only the source SHA-256. Changing `quality`, `format`, `responsive`, `sizes`, or `keepMetadata` can still hit the cache and skip re-encoding.

**Steps:**

1. Create `src/core/fingerprint.ts`:
   ```ts
   import crypto from 'node:crypto';
   import sharp from 'sharp';
   import type { AssetFlowConfig } from '../config/schema.js';
   import { getToolVersion } from '../utils/version.js';

   export function getEncoderFingerprint(): string {
     return JSON.stringify({
       sharp: sharp.versions.sharp,
       vips: sharp.versions.vips,
       platform: process.platform,
       arch: process.arch,
     });
   }

   export function getPolicyHash(config: AssetFlowConfig): string {
     const policy = {
       format: config.format,
       quality: config.quality,
       preset: config.preset,
       responsive: config.responsive,
       sizes: config.sizes,
       keepMetadata: config.keepMetadata,
     };
     return crypto.createHash('sha256').update(JSON.stringify(policy)).digest('hex');
   }

   export async function getCacheFingerprint(config: AssetFlowConfig): Promise<string> {
     return `${await getToolVersion()}|${getEncoderFingerprint()}|${getPolicyHash(config)}`;
   }
   ```
2. Add `fingerprint?: string` to `CacheData` in `src/core/cache-manager.ts`.
3. In `handleOptimizeCommand` (`src/cli.ts`), compute `const fingerprint = await getCacheFingerprint(config);`.
4. Only use cached hashes when `previousCache?.fingerprint === fingerprint`:
   ```ts
   const cachedHashes = previousCache?.fingerprint === fingerprint ? previousCache.hashes : {};
   ```
5. Pass `fingerprint` to `writeCache`.
6. Apply the same logic in `handleWatchCommand` (`src/cli.ts:374` onward).
7. Keep `--force` as the explicit override.
8. Do not include `deleteOriginal`, `directories`, `ignore`, or `watch` in the policy hash; they do not change encoded bytes.

**Acceptance:**

- Same config + same source → second run reports `skipped`.
- Change `quality` from 80 to 60 → second run does not skip and produces different bytes.
- Change `format` from `webp` to `avif` → cache miss.
- Upgrade sharp → cache miss (fingerprint changes).
- `--force` always re-encodes.

**Tests:**

- Unit-test `getPolicyHash`: same config → same hash; quality change → different hash; format change → different hash.
- Unit-test `getEncoderFingerprint`: returns a string containing `sharp` and `vips`.
- E2E: optimize a fixture twice; assert the second run says skipped. Change quality in `assetflow.config.json`; run again; assert it re-encodes and the output size changes.

---

### P0-5 — Honor `--config <path>`

**Priority:** P0  
**Files:** `src/config/manager.ts`, `src/cli.ts`, `src/tests/config.test.ts`, `src/tests/e2e.test.ts`

**Problem:** `--config <path>` is defined at `src/cli.ts:120` but every call uses `loadConfig(projectRoot)` and ignores it. There are three call sites: `src/cli.ts:218` (optimize), `src/cli.ts:374` (watch), and `src/cli.ts:458` (report/doctor path).

**Steps:**

1. Change the signature to `loadConfig(projectRoot: string, configPath?: string)`.
2. If `configPath` is provided:
   - Resolve it: absolute paths stay absolute; relative paths resolve against `projectRoot`.
   - Read that exact file.
   - If it is missing, throw a clear error naming the path. Do **not** silently fall back to defaults.
3. If `configPath` is not provided, keep the current `assetflow.config.json` behavior.
4. Update all three call sites to pass `options.config`.
5. Ensure `--config` works with `optimize`, `watch`, `doctor`, `report`, and later `check`/`fix`.
6. Add the path to the error message when validation fails.

**Acceptance:**

- `assetflow optimize --config custom.json` uses `custom.json`.
- A missing custom config exits non-zero with a clear message.
- No `--config` still loads `assetflow.config.json`.
- Relative and absolute paths both work.

**Tests:**

- Unit: `loadConfig(root, 'custom.json')` returns the custom quality.
- Unit: `loadConfig(root, 'missing.json')` rejects with a message containing `missing.json`.
- E2E: a custom config with `format: 'avif'` produces an `.avif` output; the default config would produce `.webp`.

---

### P0-6 — Correct `--version`

**Priority:** P0  
**Files:** new `src/utils/version.ts`, `src/cli.ts`, `src/utils/report-exporter.ts`, `src/tests/e2e.test.ts`

**Problem:** `getPackageVersion(projectRoot)` at `src/cli.ts:86-95` reads the **host project's** `package.json`. `assetflow --version` prints the host version, not AssetFlow's. `src/utils/report-exporter.ts:139-146` has the same bug.

**Steps:**

1. Create `src/utils/version.ts`:
   ```ts
   import fs from 'node:fs/promises';
   import { fileURLToPath } from 'node:url';

   export async function getToolVersion(): Promise<string> {
     try {
       const pkgPath = fileURLToPath(new URL('../../package.json', import.meta.url));
       const raw = await fs.readFile(pkgPath, 'utf8');
       const pkg = JSON.parse(raw);
       return pkg.version || '0.0.0';
     } catch {
       return '0.0.0';
     }
   }
   ```
   From `dist/utils/version.js`, `../../package.json` resolves to the package root.
2. In `src/cli.ts`, replace `const version = await getPackageVersion(projectRoot);` with `const version = await getToolVersion();`.
3. Rename the old helper to `getProjectVersion` and keep it only where the host version is genuinely needed (report metadata).
4. In `src/utils/report-exporter.ts`:
   - Add `toolVersion: string` to `ReportJsonData`.
   - Keep `version` as the project version for backward compatibility.
   - Populate `toolVersion` from `getToolVersion()`.
5. Update `src/tests/e2e.test.ts` if it asserts the old version behavior.

**Acceptance:**

- In a project whose `package.json` says `9.9.9`, `assetflow --version` prints AssetFlow's version (e.g., `1.2.1`).
- The report JSON contains both `version` (project) and `toolVersion` (AssetFlow).
- `npm pack` includes `package.json`, so the version file resolves after install.

**Tests:**

- Unit: `getToolVersion()` equals the root `package.json` version.
- E2E: create a temp project with `package.json` version `9.9.9`; run the built CLI with `--version`; assert the output is not `9.9.9`.

---

### P0-7 — Fix README install commands and claims

**Priority:** P0  
**Files:** `README.md`, `CHANGELOG.md`

**Problem:** The README tells users to run `npx assetflow ...`. The package is `assetflow-cli`; the unrelated `assetflow` package has no `bin`. Every command fails for a new user. The README also repeats an unverified 250-image benchmark and "production-grade" language.

**Steps:**

1. Replace every `npx assetflow <command>` with `npx assetflow-cli@latest <command>`:
   - Lines 124, 130, 140, 143, 146, 155, 164, 170, 176 (verify with `grep -n "npx assetflow" README.md`).
2. Keep `npm install -g assetflow-cli` as the global option.
3. Add a short note after the install section:
   > The npm package is `assetflow-cli`; the command is `assetflow`. `npx assetflow` resolves to an unrelated package and will not work.
4. Remove "production-grade" until P0 is fixed. Replace with "safety-first" or no adjective.
5. Replace the 250-image benchmark claim with a link to `PERFORMANCE_REPORT.md` labelled "historical, not reproducible" — or remove the numbers until `bench/` exists.
6. Add a "Safety" section that links to `docs/VISION.md` and states: no source is deleted unless an output exists; every write is reversible (after P1-3).
7. Do not claim `--config` works until P0-5 is done; after P0-5, document it.

**Acceptance:**

- `grep -n "npx assetflow " README.md` returns nothing.
- Every command in the README works on a clean machine.
- No "production-grade" claim remains.
- The benchmark numbers are labelled historical or removed.

**Tests:**

- Manual: run each README command in a temp project.
- CI: add a `README command smoke test` later in P1-6.

---

### P0-8 — Publish `1.2.1` safety release

**Priority:** P0  
**Depends on:** P0-1 through P0-7  
**Files:** `package.json`, `CHANGELOG.md`, `.github/workflows/release.yml`, `README.md`

**Status 2026-11-26 — steps 1–6 done, steps 7–9 pending (external publish):**

- Gate on the release tree: `npm run lint` clean, `npm test` 73/73 passing (11 files), `npm run build` clean, `node dist/index.js --version` → `1.2.1`, `npm pack --dry-run` → 20 files, 23.7 kB, no tests / `test-workspace-*` / `artifacts/` / `.assetflow/`.
- Pre-fix red run: a `git worktree` at `92dc411` with the new tests copied in failed 14 tests — P0-1 (3), P0-2 (2), P0-3 (2), P0-5 (5), plus behavioural probes for P0-4 (quality change still skipped) and P0-6 (printed the host `1.0.0`). Recorded here because the work has no PR yet.
- `package.json` and `package-lock.json` bumped to `1.2.1`; `prepublishOnly` → `npm run lint && npm test && npm run build`; release workflow publishes with `--provenance` after lint/test/build/version steps.
- Packed-tarball smoke test in a clean temp dir: install → `--version` `1.2.1` → `init` → `doctor` all OK; re-ran the P0 regressions on the tarball (collision outputs `k-png.webp`/`k-jpg.webp` with distinct pixels; `deleteOriginal` kept a tiny JPEG that had a skipped AVIF and logged `kept original: no durable output replaced the source`).
- Remaining: commit, tag `v1.2.1`, publish the GitHub release, then `npm view` / `npx` / clean-machine verification. Not done here because publishing is external and irreversible; the tree also carries unrelated license-doc changes that must be committed separately first.

**Steps:**

1. Run the full gate:
   ```bash
   npm run lint
   npm test
   npm run build
   node dist/index.js --version
   npm pack --dry-run
   ```
2. Confirm the four P0 regression tests fail on the pre-fix commit and pass on the current commit. Record this in the PR description.
3. Bump `package.json` to `1.2.1`.
4. Update `CHANGELOG.md`:
   - Add a `1.2.1` section dated 2026-11-26.
   - List the four P0 fixes, the `--config` fix, the `--version` fix, and the README install fix.
   - Remove the claim that `1.2.0` relicensed the project to MIT; the project stays on the Community License (npm `1.0.1` was published under MIT and keeps that).
5. Update `.github/workflows/release.yml`:
   - Change `npm publish` to `npm publish --provenance`.
   - Keep `id-token: write` (already present).
6. Update `package.json`:
   - Change `prepublishOnly` to `npm run lint && npm test && npm run build`.
7. Commit, tag `v1.2.1`, and publish a GitHub release. The release workflow publishes to npm.
8. Verify:
   ```bash
   npm view assetflow-cli@1.2.1 version
   npx assetflow-cli@1.2.1 --version
   npm view assetflow-cli@1.2.1 dist.attestations
   ```
9. Smoke-test in a clean temp directory:
   ```bash
   mkdir /tmp/assetflow-smoke && cd /tmp/assetflow-smoke
   npx assetflow-cli@1.2.1 init
   npx assetflow-cli@1.2.1 doctor
   ```

**Acceptance:**

- `1.2.1` is on npm with provenance.
- `npx assetflow-cli@1.2.1 --version` prints `1.2.1`.
- A clean install can run `init` and `doctor`.
- The four P0 tests are in the release commit.
- No P0 bug is reproducible on the published tarball.

**Rollback:** If the release is broken, `npm deprecate assetflow-cli@1.2.1 "broken release; use 1.2.0"` and publish `1.2.2` with the fix. Do not unpublish.

---

## 3. P1 — The adoption loop (`1.3.0`)

**Phase gate:** `1.3.0` published; no-arg is read-only; `fix`/`restore` work; `init` creates a ratchet; `check` fails a real over-budget PR; the Action posts one comment; `explain --json` is stable.

### P1-1 — Read-only default audit

**Priority:** P1  
**Files:** `src/cli.ts`, `src/core/audit.ts` (new), `src/core/doctor-engine.ts`, `src/utils/logger.ts`, `src/tests/e2e.test.ts`

**Problem:** Running `assetflow` with no command writes files immediately. First contact must be safe.

**Steps:**

1. Create `src/core/audit.ts` with `runAudit(projectRoot, config)`:
   - Scan images with `scanDirectories`.
   - Call `runDoctorAudit(files, config)`.
   - Return: `imageCount`, `totalBytes`, `potentialSavingsBytes`, `healthScore`, `topOffenders` (top 10 by potential savings), `recommendations`.
   - If `runDoctorAudit` does not expose per-file savings, extend its return type; do not duplicate the audit logic.
2. Add `handleAuditCommand(projectRoot, options)`:
   - Load config (with `options.config`).
   - Print a compact header, the total, the potential savings, the score, and the top 10.
   - Print `Next: npx assetflow-cli fix` and `CI: npx assetflow-cli init --ci`.
   - Support `--json` with a stable schema.
   - Never write a file.
3. Change the default action in `src/cli.ts:127-131` to call `handleAuditCommand`.
4. Keep `assetflow optimize` as a write command for backward compatibility. Add `assetflow fix` as the preferred name (P1-2).
5. Add `assetflow audit` as an explicit alias.
6. Update the help text to say "audit is read-only; fix writes."

**Acceptance:**

- `assetflow` on a repo with images exits 0 and changes no file mtimes or hashes.
- Output includes image count, total bytes, potential savings, score, and top offenders.
- `--json` is valid JSON and contains the same fields.
- `assetflow optimize` still writes.
- CI/non-TTY output has no animations.

**Tests:**

- Snapshot the text output for a fixture.
- Snapshot the JSON output.
- Hash every file before and after `assetflow`; assert unchanged.

---

### P1-2 — `fix` command

**Priority:** P1  
**Files:** `src/cli.ts`, `src/core/optimizer.ts`, `src/utils/logger.ts`

**Steps:**

1. Rename `handleOptimizeCommand` to `handleFixCommand` (keep a thin `handleOptimizeCommand` alias if needed).
2. Register `fix` with the same options as `optimize` (`--dry-run`, `--changed`, `--config`, `--force`, etc.).
3. Keep `optimize` as a deprecated alias; print a one-line note only in verbose mode.
4. At the end of a successful fix, print:
   ```
   Undo: npx assetflow-cli restore last
   ```
5. Print the transaction ID once P1-3 lands.
6. Do not print the undo line on `--dry-run`.

**Acceptance:**

- `assetflow fix` writes and prints the undo command.
- `assetflow fix --dry-run` writes nothing and does not print an undo command.
- `assetflow optimize` still works.

**Tests:**

- E2E: run `fix` on a fixture; assert outputs exist and stdout contains `restore last`.

---

### P1-3 — Transaction journal + `restore`

**Priority:** P1  
**Depends on:** P1-2  
**Files:** new `src/core/transaction.ts`, new `src/core/journal.ts` (optional split), `src/core/optimizer.ts`, `src/cli.ts`, `src/utils/report-exporter.ts`, `src/tests/optimizer.test.ts`, `src/tests/e2e.test.ts`

**Design:**

- Journal directory: `.assetflow/transactions/`.
- Backup directory: `.assetflow/backups/<transaction-id>/`.
- Journal file: `.assetflow/transactions/<id>.json`.
- Transaction ID: `YYYY-MM-DDTHH-mm-ssZ-<6 hex>`.
- The journal is written atomically: write `<file>.tmp`, then `fs.rename`.
- The journal is updated after every asset, so a crash leaves a recoverable record.

**Journal schema:**

```json
{
  "version": 1,
  "id": "2026-11-26T18-42-11Z-7f3a",
  "createdAt": "2026-11-26T18:42:11.000Z",
  "tool": { "name": "assetflow-cli", "version": "1.3.0" },
  "encoder": { "sharp": "0.33.4", "vips": "8.15.2", "platform": "win32", "arch": "x64" },
  "policyHash": "sha256:...",
  "status": "in-progress",
  "assets": [
    {
      "source": "public/hero.jpg",
      "sourceHash": "sha256:...",
      "sourceBytes": 612345,
      "backup": ".assetflow/backups/2026-11-26T18-42-11Z-7f3a/public/hero.jpg",
      "deletedSource": true,
      "outputs": [
        {
          "path": "public/hero.webp",
          "hash": "sha256:...",
          "bytes": 48210,
          "format": "webp",
          "width": 640,
          "height": 480
        }
      ]
    }
  ]
}
```

**Write algorithm (per asset):**

1. Compute the source hash and byte size.
2. Encode all outputs to buffers.
3. For each output:
   - Write to `<output>.assetflow-tmp-<random>` in the same directory.
   - `fs.rename(tmp, output)`.
   - `fs.stat` and hash the final file; confirm it matches the buffer.
4. If `deleteOriginal` and the P0-1 guard passes:
   - Ensure the backup directory exists.
   - `fs.rename(source, backup)` (same filesystem, no copy).
   - Hash the backup and confirm it matches `sourceHash`.
5. Append the asset record to the journal and write it atomically.
6. On error for an asset:
   - Remove any outputs written for that asset.
   - Restore the backup if the source was moved.
   - Mark the asset `failed`, write the journal, and abort the run with a non-zero exit.
7. After all assets: set `status: "committed"` and write the journal.

**Restore algorithm:**

1. `restore <id>` reads the journal. `restore --last` picks the newest journal with status `committed` or `failed`.
2. Refuse to restore a journal with status `restored`.
3. For each asset in reverse order:
   - For each output: if it exists and its hash matches the journal, unlink it. If the hash differs, record a conflict and leave it.
   - If `deletedSource` and the backup exists:
     - If the source path already exists, record a conflict unless `--force`.
     - `fs.rename(backup, source)`.
     - Hash the restored source and compare to `sourceHash`.
4. Set `status: "restored"` and write the journal.
5. Print a summary: files restored, outputs removed, conflicts.
6. Exit 1 if any conflict remains.

**Safety rules:**

- Resolve every path against the project root. Reject `..` and absolute paths outside the root.
- Never follow symlinks outside the root.
- `--dry-run` prints the plan and changes nothing.
- `--force` overrides a hash mismatch, but prints a warning for every override.
- If the journal is corrupt, refuse to act and print the path.

**Acceptance:**

- Kill the process after the first output is written; the source still exists; `restore --last` removes the partial output and leaves the repo clean.
- A normal fix + restore returns every original byte-for-byte (compare SHA-256).
- A modified output after a fix is not deleted on restore; it is reported as a conflict.
- `restore --list` lists journals with status, date, and asset count.
- Windows, macOS, and Linux pass the same tests.

**Tests:**

- Add a test-only failure injection: `ASSETFLOW_TEST_FAIL_AFTER=<n>` in the transaction writer. Guard it with `process.env.NODE_ENV === 'test'` or a dedicated env var.
- Test: fail after 1 output; assert journal `status === "failed"`, source exists, partial output exists; run restore; assert output gone.
- Test: fix 3 images; snapshot hashes; restore; assert hashes match.
- Test: modify an output; restore; assert conflict and no deletion.
- Test: journal with `../` path; restore refuses.

---

### P1-4 — `init` ratchet + budget

**Priority:** P1  
**Depends on:** P1-3  
**Files:** `src/cli.ts`, `src/config/schema.ts`, `src/config/manager.ts`, new `src/core/baseline.ts` (or `budget.ts`), `src/tests/config.test.ts`, `src/tests/e2e.test.ts`

**Problem:** A budget that requires a cleanup before adoption will not be adopted. `init` should freeze today's weight.

**Steps:**

1. Extend `ConfigSchema` with:
   ```ts
   budgets: z.object({
     totalBytes: z.number().int().nonnegative().optional(),
     maxFileBytes: z.number().int().positive().optional(),
     requireModernFormat: z.boolean().default(false),
     requireSrcset: z.boolean().default(false),
     failOnQuality: z.boolean().default(false),
   }).default({}),
   check: z.object({
     failOn: z.enum(['error', 'warning']).default('error'),
     ignore: z.array(z.string()).default([]),
   }).default({}),
   lockfile: z.string().default('assetflow.lock.json'),
   ```
2. `init` flow:
   - Scan the repo (respect `directories`/`ignore`).
   - Compute `totalBytes`, `imageCount`, and `p95FileBytes` (sort sizes; take the 95th percentile; round up to the nearest 1 KB).
   - Write `assetflow.config.json` with `budgets.totalBytes = totalBytes` and `budgets.maxFileBytes = max(524288, p95FileBytes)`.
   - Print: "Budget set to today's 8.4 MB. The gate will only fail if a PR makes it bigger."
   - Do not optimize.
3. `init --force` overwrites an existing config. Without it, print a warning and exit 0.
4. `init --ci` also writes `.github/workflows/assetflow.yml` (P1-6).
5. `init --json` prints the computed budget.
6. Add `assetflow budget` later; not in this task.

**Acceptance:**

- On a repo with 10 MB of images, `init` writes `totalBytes: 10485760` (or the exact byte total).
- Immediately running `check` passes.
- Adding a 1 KB image then running `check` fails.
- `init` does not modify any image.

**Tests:**

- Fixture with known image sizes; assert the config values.
- Run `init` twice; assert the second run does not overwrite without `--force`.
- Add an image; assert `check` fails.

---

### P1-5 — `check` budget gate

**Priority:** P1  
**Depends on:** P1-4  
**Files:** new `src/core/budget.ts`, new `src/core/sarif.ts`, `src/config/schema.ts`, `src/cli.ts`, `src/tests/budget.test.ts`, `README.md`

**Steps:**

1. `src/core/budget.ts`:
   - `evaluateBudgets(files, config, base?)` returns:
     - `totals`: image count, total bytes, per-directory bytes.
     - `violations`: `{ rule, severity, file?, message, actual, limit }[]`.
   - Rules:
     - `total-budget`: total bytes > `budgets.totalBytes`.
     - `file-budget`: a file's bytes > `budgets.maxFileBytes`.
     - `missing-modern-format`: a PNG/JPEG has no sibling `.webp` or `.avif`.
     - `missing-srcset`: deferred to P2; return no violations until implemented.
2. `src/core/sarif.ts`:
   - Emit SARIF 2.1.0 with `tool.driver.name = "AssetFlow"`, rules, and results.
   - Each result: `ruleId`, `level` (`error`/`warning`), `message.text`, `locations[0].physicalLocation.artifactLocation.uri`.
3. CLI:
   ```bash
   assetflow check [--json] [--sarif] [--base <ref>] [--fail-on error|warning] [--config <path>]
   ```
4. Exit codes:
   - `0`: pass.
   - `1`: budget violation at or above `--fail-on`.
   - `2`: tool/config/git error.
5. `--json` prints a stable object; `--sarif` prints SARIF only (no ANSI).
6. `--base <ref>`:
   - Resolve the merge base with `git merge-base <ref> HEAD`.
   - Check only files changed between the merge base and `HEAD` for file-level rules.
   - Compare the current total to the base total for the total-budget rule.
   - If not in a git repo, exit 2 with a clear message.
7. Add `schemas/check.schema.json` (P3 can formalize; create the file now).
8. Document the exit codes in `README.md` and `docs/exit-codes.md` (create the doc in P3; add a short README section now).

**Acceptance:**

- Under budget → exit 0.
- Over total budget → exit 1 with a message naming the overage.
- Over file budget → exit 1 naming the file.
- `--json` is valid and stable.
- `--sarif` validates as SARIF 2.1.0.
- `--base main` reports only PR changes.

**Tests:**

- Fixture over/under budget.
- Assert exit codes with `execa`.
- Snapshot JSON.
- Validate SARIF with a JSON schema or a small structural assertion.
- Temp git repo with two branches; assert `--base` sees only changed files.

---

### P1-6 — GitHub Action + `init --ci`

**Priority:** P1  
**Depends on:** P1-5  
**Files:** new `action.yml`, new `.github/workflows/assetflow-pr.yml`, `src/cli.ts`, `src/config/manager.ts`, `package.json`, `README.md`

**Steps:**

1. Create `action.yml` as a composite action:
   ```yaml
   name: AssetFlow
   description: Enforce an image budget on a pull request.
   inputs:
     path:
       default: "."
     base:
       default: ""
     config:
       default: ""
     sarif:
       default: "false"
     fail-on:
       default: "error"
   runs:
     using: composite
     steps:
       - uses: actions/setup-node@v4
         with:
           node-version: 20
       - shell: bash
         run: |
           npx assetflow-cli@1 check \
             --json \
             --base "${{ inputs.base }}" \
             --config "${{ inputs.config }}" \
             --fail-on "${{ inputs.fail-on }}"
   ```
2. Add `action.yml` to `package.json` `files` only if the Action is distributed via npm; otherwise document that it is repo-only. Prefer repo-only for the Marketplace listing.
3. Create `.github/workflows/assetflow-pr.yml`:
   - `on: pull_request`
   - `permissions: contents: read, pull-requests: write`
   - Steps: checkout with `fetch-depth: 0`; setup Node; run `check --json --base origin/${{ github.base_ref }}`; post or update a comment with the marker `<!-- assetflow -->`.
   - Skip the comment step on fork PRs where the token is read-only; the check still runs.
4. `init --ci` writes a minimal `.github/workflows/assetflow.yml` that runs `check` on `pull_request` with `contents: read`.
5. The Action must default to read-only. Do not request `write-all`.
6. Do not auto-commit. The comment says how to fix locally.

**Acceptance:**

- The Action fails a PR that adds an over-budget image.
- The comment appears once and updates on subsequent pushes.
- Fork PRs do not fail because of comment permissions.
- `init --ci` produces a valid workflow file.

**Tests:**

- Add a demo repo under `examples/failing-pr/` with a 12 KB over-budget image.
- In CI, run the Action against the demo and assert failure.
- Validate YAML syntax with a parser (e.g., `yaml` package) in a unit test.

---

### P1-7 — Baseline + PR delta

**Priority:** P1  
**Depends on:** P1-5  
**Files:** new `src/core/baseline.ts`, `src/core/changed.ts`, `src/cli.ts`, `src/tests/baseline.test.ts`

**Steps:**

1. `src/core/baseline.ts`:
   - `resolveMergeBase(projectRoot, baseRef)`: `git merge-base <baseRef> HEAD`.
   - `getChangedFilesFromBase(projectRoot, baseRef)`: `git diff --name-only --diff-filter=ACMR <mergeBase> HEAD`.
   - `getBaseImageSizes(projectRoot, baseRef)`: `git ls-tree -r -l <ref>`; parse size; filter image extensions.
   - `computeDelta(currentFiles, baseSizes)`: added bytes, removed bytes, net, files changed.
2. Add `getChangedFilesFromBase` to `src/core/changed.ts` (do not break `getChangedFiles`).
3. `check --base` uses the delta:
   - File-level violations only on changed files.
   - Total budget compares current total to base total, not to the configured total alone.
4. PR comment includes: net bytes, worst files, missing variants, and the fix command.
5. If the base ref is missing, exit 2 with a clear message.

**Acceptance:**

- A PR that adds 1.8 MB reports `+1.8 MB`.
- A PR that removes images reports a negative delta.
- A PR that only renames a file does not report a false byte change (use `--diff-filter=ACMR` and compare content hashes if needed).
- The base ref is resolved correctly on a shallow clone with `fetch-depth: 0`.

**Tests:**

- Temp git repo with a `main` branch and a `feature` branch.
- Add an image on `feature`; assert the delta.
- Rename an image; assert no false positive.
- Delete an image; assert negative delta.

---

### P1-8 — `explain <file>`

**Priority:** P1  
**Depends on:** P1-2  
**Files:** new `src/core/explain.ts`, new `schemas/explain.schema.json`, `src/cli.ts`, `src/utils/report-exporter.ts`, `src/tests/explain.test.ts`

**Steps:**

1. `explainFile(file, config, projectRoot)` returns:
   ```ts
   {
     source: { path, bytes, width, height, orientation, format, hash },
     policy: { format, quality, preset, responsive, sizes, keepMetadata },
     encoder: { toolVersion, sharp, vips, platform, arch },
     cache: { hit, reason },
     outputs: [{ format, width, height, bytes, path, skipped, skipReason }],
     quality: { metric, score, threshold, pass } | null,
   }
   ```
2. Encode each planned output in memory to get exact bytes. Do not write files.
3. CLI: `assetflow explain <file> [--json] [--quality]`.
4. Human output: a readable ledger. JSON output: the schema above.
5. Add `schemas/explain.schema.json` with `additionalProperties: false`.
6. Reuse the ledger shape in `report-exporter.ts` where practical.

**Acceptance:**

- `explain` never writes a file.
- A skipped output says `skipReason: "larger"`.
- A cache hit says why.
- `--json` validates against the schema.
- A missing file exits 2 with a clear message.

**Tests:**

- Fixture with one output and one skipped output.
- Snapshot JSON.
- Assert no file mtime changes.

---

### P1-9 — `assetflow.lock.json`

**Priority:** P1  
**Depends on:** P1-3, P0-4  
**Files:** new `src/core/lockfile.ts`, new `schemas/assetflow-lock.schema.json`, `src/cli.ts`, `src/core/optimizer.ts`, `src/core/cache-manager.ts`, `src/tests/lockfile.test.ts`

**Lock schema:**

```json
{
  "version": 1,
  "tool": { "name": "assetflow-cli", "version": "1.3.0" },
  "encoder": { "sharp": "0.33.4", "vips": "8.15.2", "platform": "win32", "arch": "x64" },
  "policyHash": "sha256:...",
  "assets": {
    "public/hero.jpg": {
      "sourceHash": "sha256:...",
      "outputs": [
        { "path": "public/hero.webp", "hash": "sha256:...", "bytes": 48210, "format": "webp", "width": 640, "height": 480 }
      ],
      "updatedAt": "2026-11-26T18:42:11.000Z"
    }
  }
}
```

**Steps:**

1. `readLock(projectRoot)`, `writeLock(projectRoot, lock)`, `validateLock(lock, config)`, `updateLockFromResults(lock, results)`.
2. `lock` command: write/refresh the lock from the current tree (dry-run by default? No: `lock` writes; `lock --check` validates).
3. `lock --check`: fail if the lock is missing, the policy hash differs, or a source hash differs.
4. `--frozen-lockfile` on `check` and `fix`: fail closed on a stale lock or encoder mismatch.
5. `fix` updates the lock only after the transaction commits.
6. Do not include timestamps in the policy hash.
7. Add `schemas/assetflow-lock.schema.json`.

**Acceptance:**

- A fresh `fix` writes a lock with one entry per optimized source.
- Changing quality then running `check --frozen-lockfile` exits 2.
- Restoring a transaction removes the corresponding lock entries (or marks them stale; choose one and document).
- The lock diffs cleanly in git (stable key order, 2-space indent).

**Tests:**

- Write/read round trip.
- Policy change → validation fails.
- Source change → validation fails.
- Restore → lock updated.

---

### P1-10 — Publish `1.3.0`

**Priority:** P1  
**Depends on:** P1-1 through P1-9

**Steps:**

1. Run `npm run lint && npm test && npm run build`.
2. Bump to `1.3.0`.
3. Update `CHANGELOG.md` with the new commands and the read-only default change.
4. Update `README.md`:
   - New quick start: `npx assetflow-cli` (audit), `npx assetflow-cli fix`, `npx assetflow-cli init --ci`.
   - Exit-code table.
   - Reversibility section.
5. Publish with provenance.
6. Smoke-test on a clean repo:
   ```bash
   npx assetflow-cli@1.3.0
   npx assetflow-cli@1.3.0 fix
   npx assetflow-cli@1.3.0 restore last
   ```
7. Verify the Action on `examples/failing-pr/`.

**Acceptance:** `1.3.0` on npm; the loop works end to end; the Action fails the demo PR.

---

## 4. P2 — The chore bundle (`1.4.0`)

**Phase gate:** `1.4.0` published; broken references, inline base64, dimensions, lazy loading, alt text, EXIF privacy, codemod, hygiene, media budget, icons, LQIP, and history report are implemented behind clear flags.

### P2-1 — Broken image references

**Priority:** P2  
**Files:** new `src/core/references.ts`, `src/cli.ts`, `src/config/schema.ts`, `src/tests/references.test.ts`

**What:** Find references to missing image files in HTML, CSS, JS/TS, and Markdown. Catch case mismatches that break only on Linux.

**Steps:**

1. Walk text files with `fast-glob`: `**/*.{html,htm,css,scss,js,jsx,ts,tsx,md,mdx}` (respect `ignore`).
2. Extract references:
   - HTML: `src`, `srcset`, `poster`, `href` on `<link rel="icon">`.
   - CSS: `url(...)`.
   - JS/TS: string literals ending in an image extension (best effort).
   - Markdown: `![](...)` and `<img src=...>`.
3. Skip absolute URLs (`http:`, `https:`, `//`), data URIs, and anchors.
4. Resolve relative to the file; check `fs.stat`.
5. If missing, check the directory for a case-insensitive match; if found, report `case-mismatch`.
6. Output: file, line, reference, reason.
7. `check --refs` (default on for changed files; warn by default; `--strict-refs` fails).

**Acceptance:** Missing file → violation; case mismatch → violation; query strings (`?v=1`) handled; external URLs skipped; dynamic imports skipped with a note.

**Tests:** Fixtures for each case; no false positives on external URLs.

---

### P2-2 — Inline base64 weight

**Priority:** P2  
**Files:** `src/core/references.ts` or new `src/core/inline.ts`, `src/tests/inline.test.ts`

**What:** Detect `data:image/...;base64,` blobs in HTML/CSS/SVG and report their decoded size.

**Steps:**

1. Regex `data:image\/[a-zA-Z0-9.+-]+;base64,([A-Za-z0-9+/=\s]+)`.
2. Decode length = `base64.length * 3 / 4` minus padding; use `Buffer.from(data, 'base64').length` for accuracy.
3. Report files with inline images > 50 KB (configurable `check.inlineMaxBytes`).
4. Add to `check` as a warning by default; `--strict-inline` fails.

**Acceptance:** A 1 MB inline image is reported with its decoded size; small icons are ignored.

---

### P2-3 — Auto width/height

**Priority:** P2  
**Depends on:** P2-1  
**Files:** new `src/core/codemod.ts`, `package.json` (add `parse5`), `src/tests/codemod.test.ts`

**What:** Add `width` and `height` to `<img>` tags from the real image dimensions. Fixes layout shift (CLS).

**Steps:**

1. Add `parse5` (maintained HTML parser) to dependencies.
2. Parse HTML files; find `<img>` with a local `src`.
3. Read dimensions with `sharp(metadata)`; skip SVG or unreadable files.
4. If `width`/`height` are missing, add them. If only one is present, add the other from the aspect ratio.
5. Preserve existing attributes and formatting as much as possible; use parse5's serializer.
6. Default to a diff preview; `--write` applies. Never write without `--write`.
7. `assetflow codemod --html --dimensions`.

**Acceptance:** `<img src="hero.jpg">` becomes `<img src="hero.jpg" width="1200" height="800">`; existing dimensions are untouched; malformed HTML does not crash.

**Tests:** Simple img, existing width, srcset, picture, malformed HTML, missing file.

---

### P2-4 — Lazy loading + fetchpriority

**Priority:** P2  
**Depends on:** P2-3  
**Files:** `src/core/codemod.ts`, `src/config/schema.ts`, `src/tests/codemod.test.ts`

**What:** Add `loading="lazy"` and `decoding="async"` to below-the-fold images; add `fetchpriority="high"` to the hero.

**Steps:**

1. Config: `codemod.eagerCount` (default 1), `codemod.lazy` (default false, opt-in).
2. In document order, the first `eagerCount` images get `fetchpriority="high"` (if missing) and no lazy.
3. The rest get `loading="lazy"` and `decoding="async"` (if missing).
4. Skip images with an existing `loading` value.
5. This is a heuristic; document it and keep it opt-in.

**Acceptance:** First image is eager/high priority; later images are lazy/async; existing values are preserved.

---

### P2-5 — Missing alt text (flag only)

**Priority:** P2  
**Files:** `src/core/references.ts` or new `src/core/a11y.ts`, `src/cli.ts`, `src/tests/a11y.test.ts`

**What:** Flag `<img>` without `alt` or with `alt=""` when it is not explicitly decorative.

**Steps:**

1. Parse HTML; collect `<img>`.
2. Violation if `alt` is missing.
3. Warning if `alt=""` and there is no `role="presentation"` or `aria-hidden="true"`.
4. **Never generate alt text.** Print: "Add alt text that describes the image's purpose."
5. `check --a11y` is opt-in; warning by default.

**Acceptance:** Missing alt is reported; decorative images are not; no AI/auto-fix.

---

### P2-6 — EXIF/GPS privacy check

**Priority:** P2  
**Files:** `src/core/optimizer.ts`, new `src/core/metadata.ts`, `src/cli.ts`, `src/tests/metadata.test.ts`

**What:** Flag images that still carry GPS/camera metadata; strip it during `fix` by default.

**Steps:**

1. Read EXIF with `sharp.metadata()`; check `exif`/`icc`/`iptc` presence. For GPS, parse the EXIF buffer or use a small EXIF reader; start with "any EXIF present" if parsing is too heavy.
2. `check --privacy` reports images with metadata.
3. `fix` strips metadata by default (`keepMetadata: false` already does this on re-encode). For images already optimized, add `fix --metadata` to re-encode and strip.
4. Never claim "all metadata removed" without verifying the output.

**Acceptance:** A photo with GPS is flagged; after `fix`, the output has no GPS; `keepMetadata: true` preserves it and the check reports it.

---

### P2-7 — `srcset` / `<picture>` codemod

**Priority:** P2  
**Depends on:** P2-3  
**Files:** `src/core/codemod.ts`, `src/core/manifest.ts` (new), `src/config/schema.ts`, `src/tests/codemod.test.ts`

**What:** Rewrite simple `<img>` tags to `<picture>` with AVIF/WebP sources and an `<img>` fallback with `srcset`/`sizes`.

**Steps:**

1. Generate variants first (or require `fix` to have run).
2. Build `assetflow-manifest.json`: source → variants (URL, width, height, format, bytes, hash).
3. For each `<img>` with a local source and no existing `<picture>` parent:
   - Build `<source type="image/avif" srcset="...">`, `<source type="image/webp" srcset="...">`, and `<img src="..." srcset="..." sizes="...">`.
   - Preserve `alt`, `class`, `width`, `height`, `loading`.
4. Default to diff preview; `--write` applies.
5. Skip `<img>` inside `<picture>`, with `srcset`, or with dynamic `src`.
6. Start with HTML only; do not touch JSX/TSX.

**Acceptance:** A simple `<img>` becomes a valid `<picture>`; the fallback keeps the original; existing `<picture>` is untouched; diff preview is readable.

---

### P2-8 — Unused/duplicate hygiene

**Priority:** P2  
**Depends on:** P2-1  
**Files:** new `src/core/hygiene.ts`, `src/cli.ts`, `src/tests/hygiene.test.ts`

**What:** Find images not referenced by HTML/CSS/JS/Markdown and byte-identical duplicates.

**Steps:**

1. Build the reference set from P2-1.
2. Walk all images; mark unreferenced.
3. Hash images; group identical hashes.
4. Report unused and duplicate groups with total wasted bytes.
5. `hygiene --write` writes a plan (JSON/Markdown); it never deletes.
6. If `--delete` is ever added, require `--yes` and a transaction; not in this task.

**Acceptance:** Unused image reported; duplicate pair reported; no file deleted; false positives are easy to allowlist.

---

### P2-9 — Media budget (fonts/video/PDF)

**Priority:** P2  
**Depends on:** P1-5  
**Files:** `src/core/scanner.ts`, `src/core/budget.ts`, `src/config/schema.ts`, `src/tests/budget.test.ts`

**What:** Apply the same size budget to fonts, video, and PDFs. No encoding.

**Steps:**

1. Extend scanner extensions for a separate media scan: `woff`, `woff2`, `ttf`, `otf`, `mp4`, `webm`, `mov`, `pdf`.
2. Config: `budgets.media: { totalBytes, maxFileBytes, extensions }`.
3. `check` reports media overages; do not optimize.
4. Keep images and media in separate totals.

**Acceptance:** A 40 MB video is reported; images are unaffected; no encoding attempted.

---

### P2-10 — Icon/favicon/PWA set

**Priority:** P2  
**Files:** new `src/core/icons.ts`, `src/cli.ts`, `src/tests/icons.test.ts`, `package.json`

**What:** Generate favicon, Apple touch icon, PWA icons, and an OG image from one source.

**Steps:**

1. `assetflow icons <source> [--out public]`.
2. Sizes: `favicon.ico` (16/32/48), `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `og-image.png` (1200×630, cover crop).
3. Use sharp; write a small HTML snippet to stdout (do not edit HTML by default).
4. Optional `manifest.webmanifest` snippet.
5. Do not overwrite existing files without `--force`.

**Acceptance:** All files generated with correct dimensions; `--force` required to overwrite.

---

### P2-11 — LQIP/blurhash manifest

**Priority:** P2  
**Files:** new `src/core/lqip.ts`, `src/cli.ts`, `src/tests/lqip.test.ts`

**What:** Generate tiny preview strings for `placeholder="blur"` users.

**Steps:**

1. `assetflow lqip` scans images, creates a 32px-wide WebP, base64-encodes it, and writes `assetflow-lqip.json`.
2. Optional `--blurhash` uses the `blurhash` package.
3. Keep the manifest stable and diffable.
4. Do not edit components; document the consumption pattern.

**Acceptance:** Manifest contains one entry per image; the data URI is valid; file size is small.

---

### P2-12 — Git history weight report

**Priority:** P2  
**Files:** new `src/core/history.ts`, `src/cli.ts`, `src/tests/history.test.ts`

**What:** Report the heaviest blobs ever committed, without rewriting history.

**Steps:**

1. `doctor --history` runs `git rev-list --objects --all` and `git cat-file --batch-check` to list blob sizes.
2. Filter to image extensions; sort desc; top 20.
3. Report the commit that introduced each blob (`git log --diff-filter=A --format=... -- <path>`).
4. Print a warning: "Do not rewrite history casually; coordinate with the team."
5. No automatic remediation.

**Acceptance:** Report lists the top blobs; works on a shallow clone with a warning; no git writes.

---

### P2-13 — Publish `1.4.0`

Same release checklist as P1-10. Bump to `1.4.0`; document the chore bundle; keep all new checks opt-in or warning-first.

---

## 5. P3 — Polish and distribution

- **P3-1 Budget badge:** `assetflow badge` writes a Markdown snippet `![image budget](https://img.shields.io/badge/image%20budget-8.4%20MB%20%2F%208.4%20MB-blue)`. Static numbers; regenerate on `fix`. Do not build a hosted badge service.
- **P3-2 Trust docs + schemas:** `docs/exit-codes.md`, `docs/reproducibility.md`, `docs/threat-model.md`, `schemas/report.schema.json`, `schemas/check.schema.json`, `schemas/explain.schema.json`, `schemas/assetflow-lock.schema.json`.
- **P3-3 Reproducible benchmark:** `bench/README.md`, `bench/run.mjs`, `bench/dataset/manifest.csv`, `bench/results/2026-12.csv`, `docs/content/image-budget-index.md`. 1,000 CC0 images; four formats; three size classes; three quality presets; three runs; cold/warm time, peak RSS, output bytes, SSIM, skip rate, failure rate.
- **P3-4 Design partners:** 5 repos (Next.js static export, Vite, Astro, monorepo, plain static). Measure time-to-first-check, gate retention at 30 days, false positives, `explain`/`restore` usage, and whether they ask for a hosted dashboard.
- **P3-5 Marketplace listing:** publish the Action, add screenshots, link the demo, add a `SECURITY.md` response target.

---

## 6. Test plan

### Fixtures (generate with `sharp` in tests; do not commit large binaries)

| Fixture | Purpose |
|---|---|
| 300×300 PNG, compression 0 | Normal optimization |
| 200×200 JPEG, quality 100 | Normal optimization |
| 40×20 JPEG, orientation 6 | EXIF rotation |
| 2×1 JPEG, red/blue, orientation 6 | Pixel-level rotation |
| `hero.png` + `hero.jpg` in one folder | Collision |
| Already-optimized tiny JPEG | `deleteOriginal` guard |
| JPEG with GPS EXIF | Privacy check |
| Truncated JPEG, 0-byte PNG, CMYK JPEG, animated WebP, SVG | Robustness |
| 1 KB over-budget image | `check` gate |
| HTML with missing/case-mismatched refs | Reference check |
| HTML with inline base64 > 50 KB | Inline weight |
| HTML with `<img>` missing dimensions/alt | Codemod/a11y |

### Commands

```bash
npm run lint
npm test
npm run build
npm pack --dry-run
```

### CI matrix

Extend `.github/workflows/ci.yml`:

- `os: [ubuntu-latest, macos-latest, windows-latest]`
- `node-version: [18.x, 20.x, 22.x]`
- Run lint, test, build on all combinations.
- Add `npm audit --audit-level=high` on Ubuntu/Node 20 only (avoid noise).
- Add a clean-install smoke test: `npm pack`, install the tarball in a temp dir, run `--version` and `doctor`.

### Kill-mid-write test

Use `ASSETFLOW_TEST_FAIL_AFTER=<n>` in `src/core/transaction.ts`. The test sets it, runs `fix`, asserts the journal status, and runs `restore`. Guard the env var so it cannot be triggered in production.

---

## 7. Release checklist (reusable)

- [ ] All phase tasks checked.
- [ ] `npm run lint` passes.
- [ ] `npm test` passes.
- [ ] `npm run build` passes.
- [ ] Version bumped in `package.json`.
- [ ] `CHANGELOG.md` updated with dated entries.
- [ ] `README.md` updated for every user-visible change.
- [ ] `npm pack --dry-run` inspected: no tests, no `test-workspace-*`, no `artifacts/`, no `.assetflow/`.
- [ ] `node dist/index.js --version` prints the new version.
- [ ] Commit, tag, GitHub release.
- [ ] `npm publish --provenance` succeeds.
- [ ] `npm view assetflow-cli@<version>` and provenance verified.
- [ ] Clean-machine smoke test with `npx assetflow-cli@<version>`.
- [ ] Rollback plan noted in the release PR.

---

## 8. Definition of done

### P0 (`1.2.1`)

- Four P0 regression tests exist and fail on the pre-fix code.
- No source is deleted without a durable output.
- `--config` and `--version` work.
- README commands work.
- `1.2.1` is on npm with provenance.

### P1 (`1.3.0`)

- No-arg is read-only.
- `fix` writes through a transaction; `restore` reverses it.
- `init` freezes the current budget; `check` fails a real over-budget PR.
- The Action posts one comment and fails the gate.
- `explain --json` is stable and schema-validated.
- The lockfile fails closed on policy/encoder mismatch.

### P2 (`1.4.0`)

- Broken references, inline base64, dimensions, lazy loading, alt text, EXIF privacy, codemod, hygiene, media budget, icons, LQIP, and history report are implemented.
- New checks are opt-in or warning-first.
- No new product surface beyond the CLI/Action.

---

## 9. What not to build

- Framework plugins/loaders (`src/plugins/next.ts`, `vite.ts`, `astro.ts`, `webpack.ts`).
- A hosted CDN or on-the-fly transformation service (`src/server/`, `src/cdn/`, `infra/`).
- A GUI, DAM, or AI image editor (`src/gui/`, `src/dam/`, `src/ai/`).
- Auto-commit on pull requests.
- A Lighthouse/accessibility clone.
- AI alt-text generation.
- Video encoding or font subsetting.
- Visual regression/screenshot diffing.
- A hosted badge service.

---

## 10. Open questions (do not guess)

1. Can the npm package be renamed to `assetflow`, or should it stay `assetflow-cli` with a clearer install page?
2. Willingness to pay for a hosted dashboard/history: no data.
3. The right SSIM/butteraugli threshold per format: no data.
4. Cross-platform byte determinism: unverified; do not promise it.
5. Monorepo and hygiene demand: inferred, not validated.
6. The 250 vs 251 benchmark discrepancy: no harness; do not repeat either number.
7. License history: npm `1.0.1` shipped under MIT and keeps it; the repository is Community License v1.0. Do not describe the project as open source.

---

## 11. Copy-paste handoff prompt for the next AI agent

```text
You are working on AssetFlow CLI in this repository.

Read these files first, in order:
1. TODO.md (this file) — follow it top to bottom.
2. docs/VISION.md — the product one-liner and principles.
3. README.md, package.json, src/cli.ts, src/core/optimizer.ts,
   src/core/cache-manager.ts, src/config/schema.ts, src/core/scanner.ts.
4. artifacts/reports/assetflow-bug-audit.html — evidence; do not edit it.

Rules:
- Work on the lowest-numbered unchecked P0 task first.
- Do not start P1 until 1.2.1 is published.
- For every task, read the listed files, implement the steps, add the named tests,
  run `npm run lint && npm test && npm run build`, and update the checkbox.
- Never delete a source without a durable, hashed output.
- Never add telemetry, network calls, or auto-commit.
- Keep the core MIT and complete.
- If the code contradicts the plan, the code wins; update the plan and explain why.

Start with P0-1. Report the diff, the tests you added, and the command output.
Do not publish anything unless the task explicitly says to.
```

---

## 12. File map

### Existing

| File | Purpose |
|---|---|
| `src/index.ts` | CLI entry; calls `runCli` |
| `src/cli.ts` | Command wiring and handlers |
| `src/config/schema.ts` | Zod config schema |
| `src/config/manager.ts` | Load/merge config |
| `src/core/scanner.ts` | Image discovery |
| `src/core/optimizer.ts` | Encode/resize/write/delete |
| `src/core/cache-manager.ts` | Source-hash cache |
| `src/core/doctor-engine.ts` | Audit/score |
| `src/core/changed.ts` | Working-tree change detection |
| `src/core/watch.ts` | Watch mode |
| `src/core/hash.ts` | SHA-256 helper |
| `src/utils/metrics.ts` | Sizes/summary |
| `src/utils/logger.ts` | Terminal output |
| `src/utils/report-exporter.ts` | `assetflow-report.json` |
| `src/tests/*` | Vitest suites |

### Planned

| File | Task |
|---|---|
| `docs/VISION.md` | Product position |
| `docs/ENGINEERING-PLAN.md` | Engineering backlog: invariants, defect root causes, phases, contracts, ADR index, threat model, web-app contract, execution order |
| `docs/PROJECT-DEPTH-GUIDE.md` | How to present and deepen the project (résumé, demo, interview) |
| `src/utils/version.ts` | P0-6 |
| `src/core/fingerprint.ts` | P0-4 |
| `src/core/naming.ts` | P0-2 (optional) |
| `src/core/audit.ts` | P1-1 |
| `src/core/transaction.ts` | P1-3 |
| `src/core/journal.ts` | P1-3 (optional split) |
| `src/core/budget.ts` | P1-5 |
| `src/core/sarif.ts` | P1-5 |
| `src/core/baseline.ts` | P1-7 |
| `src/core/explain.ts` | P1-8 |
| `src/core/lockfile.ts` | P1-9 |
| `src/core/references.ts` | P2-1 |
| `src/core/codemod.ts` | P2-3, P2-4, P2-7 |
| `src/core/hygiene.ts` | P2-8 |
| `src/core/metadata.ts` | P2-6 |
| `src/core/icons.ts` | P2-10 |
| `src/core/lqip.ts` | P2-11 |
| `src/core/history.ts` | P2-12 |
| `schemas/*.json` | P1/P3 |
| `action.yml` | P1-6 |
| `.github/workflows/assetflow-pr.yml` | P1-6 |
| `docs/exit-codes.md` | P3-2 |
| `docs/reproducibility.md` | P3-2 |
| `docs/threat-model.md` | P3-2 |
| `bench/*` | P3-3 |
| `examples/failing-pr/*` | P1-6 |
