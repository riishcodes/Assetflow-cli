# AssetFlow — Engineering Plan (the depth work)

> **Audience:** whoever continues this repo — most likely me, six months from now, having forgotten why anything is the way it is.
> **Companion docs:** [README](../README.md) (what it does) · [VISION](VISION.md) (why it exists) · [TODO](../TODO.md) (task IDs and checkboxes) · [PROJECT-DEPTH-GUIDE](PROJECT-DEPTH-GUIDE.md) (how to present it) · [../artifacts/reports/assetflow-bug-audit.html](../artifacts/reports/assetflow-bug-audit.html) (original evidence, never edited).
>
> **What this file is:** the engineering backlog with *design detail* — root causes, code shapes, exact acceptance tests, exit gates, risks and rollback. It is deliberately more technical than `TODO.md`: `TODO.md` says *what* and *when*, this says *how* and *why this way*, and it is the only place where a defect is considered understood.

**Status legend:** `[ ]` not started · `[~]` in progress · `[x]` done and verified · `[!]` blocked (reason recorded)

**Baseline this plan was written against:** local `1.2.1` (unpublished), commit `92dc411` + uncommitted P0 work, 73 tests across 11 suites, `src/` = 4,545 lines.

---

## 1. Where the project actually is

### 1.1 Inventory (measured, not estimated)

| Area | Files | Lines | State |
| :--- | :--- | ---: | :--- |
| CLI + command wiring | `src/cli.ts`, `src/index.ts` | 670 + 5 | Works; 5 `process.exit` sites, no exit-code contract |
| Terminal UI | `src/utils/logger.ts` | 556 | Works; largest file in the repo; 4 `: any` |
| Encoder | `src/core/optimizer.ts` | 327 | Holds every safety invariant; 2 non-atomic writes |
| Doctor | `src/core/doctor-engine.ts` | 311 | Works; 3 silent `catch` fallbacks |
| Report | `src/utils/report-exporter.ts` | 184 | Works; no encoder fingerprint recorded |
| Cache | `src/core/cache-manager.ts` | 105 | Fingerprint-aware; trusts output *existence* only |
| Scanner | `src/core/scanner.ts` | 92 | Follows symlinks; no containment check |
| Watch | `src/core/watch.ts` | 98 | Has `SIGINT`; `optimize` has none |
| Tests | 11 `.test.ts` + 2 orphan scripts | 1,400 | 73 passing; 2 scripts never run |

### 1.2 Honest assessment

**Solid (real engineering, keep it):**
- The delete guard is ordered and *re-verified with `stat`* before unlinking — this is the one thing in the repo that is unambiguously senior work.
- The cache fingerprint is correctly scoped: encoder identity + policy that changes bytes, and deliberately excludes options that do not.
- Encoding happens in memory before writing, so "output larger than source" is a skip and never a write.
- The four P0 data-loss paths have regression tests that fail on the pre-fix commit (10 of 11 fail there, verified).
- Release mechanics: `prepublishOnly` gate, provenance publish, 20-file tarball, version read from the tool's own manifest.

**Decorative (claims stronger than the code):**
- `vitest.config.ts` declares 95% coverage thresholds on lines/functions/branches/statements. `npm test` never passes `--coverage`, and `@vitest/coverage-v8` is **not installed** — running it errors out. The threshold is a promise the CI does not keep.
- `src/tests/run-stress-tests.ts` (167 lines) and `src/tests/run-fixtures.ts` (140) are neither `*.test.ts` nor referenced by any script or workflow. Dead weight in the test tree.
- CI is Ubuntu-only, while the tool's most fragile logic (path separators, case-insensitive filesystems, junctions) is platform-specific.
- README says "safety-first"; three verified paths still lose or corrupt a user's file (§3).

**Verdict:** the *core* is intermediate-plus. The *guarantees* are claimed at a level the code has not reached, and there is no written record of decisions. Closing that gap — not adding commands — is the work.

---

## 2. The invariants

These are the properties the tool must never violate. Anything that can break one of them is a P0-class defect regardless of priority label.

| ID | Invariant | Enforced in | Verified by |
| :--- | :--- | :--- | :--- |
| **I1** | A source is deleted only after every requested output exists and its on-disk size equals the encoded size. | `optimizer.ts:280-320` | `safety.test.ts` P0-1 (3 tests) |
| **I2** | No two sources may target the same output path. | `core/naming.ts` (`collisionKey`) | `safety.test.ts` S1 (case-folded) |
| **I3** | Cached results are used only when the fingerprint (tool + encoder + policy) matches. | `cache-manager.ts:14-20`, `fingerprint.ts` | `fingerprint.test.ts` (11), `safety.test.ts` |
| **I4** | Logical width/height are EXIF-corrected before any arithmetic. | `optimizer.ts:126-133` | `safety.test.ts` P0-3 (2, incl. pixel assertions) |
| **I5** | A written file is either complete or absent. | `core/fsx.ts` (`writeFileAtomic`) | `safety.test.ts` S3 (truncated output) |
| **I6** | No read or write escapes the project root. | `scanner.ts` (`followSymbolicLinks: false` + `isPhysicallyInside`) | `scanner.test.ts` root containment (S2) |

The remaining phases exist to move I2, I5 and I6 from "usually true" to "true by construction, tested on both filesystem classes".

---

## 3. Verified defects

Each entry: reproduction (copy-pasteable), root cause, fix design with the code shape, test design, and the risk of getting it wrong. Ordered by severity.

### S1 — Collision detection ignores filesystem case semantics `[x]` (fixed 2026-11-26) (severity: data loss, silent)

**Repro**
```bash
mkdir -p public && cd public
# Hero.png (red, compressionLevel 0) + hero.jpg (blue, q100), 200x200
npx assetflow-cli@latest optimize
ls            # → Hero.png  hero.jpg  Hero.webp   (one webp, not two)
# decoded mean rgb of Hero.webp = 0,1,221  → the .jpg output; the .png output is gone
```

**Root cause.** `optimizer.ts:76-95` compares base names with `===`. `Hero` ≠ `hero` as strings, so no collision is detected and both sources compute `outputBase = Hero`/`hero`. On NTFS and APFS (default) those are the *same file*; the second write wins. Both encodes report `✓`. I2 is only true on case-sensitive filesystems.

**Fix design.** Compare a *collision key* rather than the raw name, and make the key filesystem-agnostic:

```ts
// src/core/naming.ts (new)
export function collisionKey(baseName: string): string {
  // NFC first: macOS hands back NFD from readdir; without this, café.png and café.png differ.
  // toLowerCase: NTFS/APFS default volumes are case-insensitive.
  return baseName.normalize('NFC').toLowerCase();
}
```

`getOutputSuffix` then builds a `Set<string>` of collision keys for sibling source files (excluding the current file by *resolved path*, not by name) and returns `-<ext>` when the current key is present.

**Documented trade-off (goes in the ADR).** On a case-sensitive Linux volume, `Hero.png` and `hero.png` are distinct files that could legitimately produce `Hero.webp` and `hero.webp`. Case-folding suffixes *both* — slightly conservative, always correct. Correctness over name aesthetics; the alternative (probe the filesystem at runtime for case sensitivity) adds platform-dependent behaviour for a case nobody ships.

**Tests.** In `safety.test.ts`: create `Hero.png` + `hero.jpg`, optimize both, assert two distinct output files exist, both non-zero, and decoded colours differ (this assertion is what catches a silent overwrite). Second test: a lone `Hero.png` still yields `Hero.webp` (no suffix).

**Risk.** Reading the directory while another process writes can produce a stale list; acceptable — the suffix decision only affects naming, and a re-run converges.

---

### S2 — Symlinks let the tool read, write and delete outside the repo `[x]` (fixed 2026-11-26) (severity: data loss outside the project, security)

**Repro**
```bash
mkdir -p /tmp/proj/public /tmp/outside
# secret.png (300x300, compressionLevel 0) placed in /tmp/outside
cd /tmp/proj
ln -s /tmp/outside public/linked          # Windows: mklink /J
npx assetflow-cli@latest doctor           # lists public/linked/secret.png
npx assetflow-cli@latest optimize         # writes /tmp/outside/secret.webp
# with {"deleteOriginal": true} it would unlink /tmp/outside/secret.png
```

**Root cause.** Two independent gaps: `scanner.ts:66` calls `fast-glob` without `followSymbolicLinks: false` (default is `true`), and the containment guard at `scanner.ts:85-90` tests `path.relative(root, abs)`, which returns `public/linked/secret.png` — *inside* — for a path that resolves *outside*. String containment is not filesystem containment.

**Fix design.** Defence in depth; either layer alone is insufficient because `realpath` alone still lets malformed input through and `followSymbolicLinks: false` alone still returns symlinked *files*:

```ts
// scanner.ts — stop descending into linked directories
const files = await fg(globPatterns, { cwd: projectRoot, absolute: true, ignore: processedIgnore,
  onlyFiles: true, stats: false, followSymbolicLinks: false });

// scanner.ts — then verify physical containment for every candidate
async function isPhysicallyInside(realRoot: string, file: string): Promise<boolean> {
  try {
    const realFile = await fs.realpath(file);
    const rel = path.relative(realRoot, realFile);
    return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
  } catch { return false; }          // broken link / permission → treat as outside
}
```

`scanDirectories` resolves `realRoot = await fs.realpath(projectRoot)` once, filters with `isPhysicallyInside`, and returns a new `skippedOutsideRoot: string[]` list. `optimize` prints one line — `skipped 2 path(s) outside the project root` — and records them in the report `warnings`. Silent skipping is not acceptable: a user who symlinked a shared assets folder needs to be told, not left wondering.

**Tests.** `scanner.test.ts`: create `outside/secret.png`, link it into `public/`, assert `scanDirectories` does not return it and `skippedOutsideRoot` names it. Guard with `if (process.platform === 'win32')` junction vs `fs.symlink` on POSIX, and `test.skip` when the link cannot be created (some CI sandboxes). `optimizer.test.ts`: assert no output appears in the outside directory.

**Risk.** Users who *intentionally* symlink an assets directory out of the repo lose functionality. Mitigation: document it, and (future) `--allow-outside-root <path>` with an explicit opt-in — never a default.

---

### S3 — Non-atomic writes plus a cache that trusts existence `[x]` (fixed 2026-11-26) (severity: silent corruption, permanently cached)

**Repro**
```bash
# optimize a PNG, then truncate its output and run again
node -e "require('fs').truncateSync('public/hero.webp', 100)"
npx assetflow-cli@latest optimize     # → "skipped (unchanged)"
file public/hero.webp                 # truncated forever
```

**Root cause.** Two halves of the same failure window. `optimizer.ts:268` writes the buffer directly to the final path, so a crash, `SIGINT`, ENOSPC or a full disk leaves a partial file that looks like a success. `optimizer.ts:179-193` then treats *existence* as proof of validity — `outStats.size` is read for display only, never compared to anything, because the cache stores no expected size (`CacheData.hashes` is `Record<relPath, sha256>`).

**Fix design.**

1. Atomic write helper (tmp in the *same directory* so `rename` is same-device and atomic):

```ts
// src/core/fsx.ts (new)
export async function writeFileAtomic(target: string, data: Buffer): Promise<void> {
  const tmp = `${target}.assetflow-tmp-${randomBytes(4).toString('hex')}`;
  const handle = await fs.open(tmp, 'w');
  try { await handle.writeFile(data); await handle.sync(); } finally { await handle.close(); }
  try { await fs.rename(tmp, target); } catch (e) { await fs.rm(tmp, { force: true }); throw e; }
}
```

2. Record what was promised, not just what was read:

```ts
export interface CachedOutput { path: string; size: number; format: 'webp' | 'avif'; width: number | null; height: number | null; }
export interface CacheData {
  // ...existing fields
  outputs?: Record<string, CachedOutput[]>;   // keyed by source relative path
}
```

3. On a cache hit, require `stat.size === recorded.size` **and** recorded format/width to match the current plan. Anything else is a miss → re-encode. When `outputs` is absent (cache written by `1.2.x`), treat as a miss — a one-time re-encode is cheaper than trusting an unverifiable claim.

**Tests.** (a) Truncate an output by 10 bytes → re-run must re-encode and restore the correct size. (b) Write a cache file with a matching fingerprint but a wrong recorded size → must re-encode. (c) Failure injection: `ASSETFLOW_TEST_FAIL_AFTER=1` in the write loop (guarded by `process.env.ASSETFLOW_TEST === '1'`) → assert no partial file exists at the final path and no `.assetflow-tmp-*` remains.

**Risk.** Doubles `stat` calls on large trees (negligible: ~0.02 ms each) and changes cache semantics — a stale cache now costs a re-encode instead of a wrong answer, which is the correct direction.

### S4 — Coverage thresholds declared and never enforced `[x]` (fixed 2026-11-26: measured floor 54/69/49, CI job added)

**Evidence.** `vitest.config.ts` sets `lines/functions/branches/statements: 95`. `npm test` runs `vitest run` with no `--coverage`. `@vitest/coverage-v8` is not in `devDependencies`; `npx vitest run --coverage` fails with `MISSING DEPENDENCY Cannot find dependency '@vitest/coverage-v8'`.

**Why it matters more than it looks.** A reviewer who opens `vitest.config.ts` and then the CI file discovers that the project's quality claim is unenforced. That single inconsistency discounts every other claim in the README.

**Fix design.** Install the provider, add `"test:coverage": "vitest run --coverage"`, enforce in CI, and set the threshold to the **measured** number rounded down, then ratchet upward in the same commit that adds tests:

1. Measure: `npm run test:coverage` → record actual lines/branches/functions.
2. Set thresholds to `max(80, measured - 2)` so CI is green on the first run.
3. Every phase in this plan that adds tests raises the floor by the measured delta. The threshold is a ratchet, not an aspiration.

**Acceptance.** CI fails when a PR drops coverage ≥1 percentage point below `main`; the number appears in the job summary.

---

### S5 — Two orphaned harness scripts `[x]` (deleted 2026-11-26)

**Evidence.** `src/tests/run-stress-tests.ts` (167 lines) and `src/tests/run-fixtures.ts` (140) are not `*.test.ts` (vitest include is `src/tests/**/*.test.ts`) and are referenced by no npm script or workflow. They cannot run accidentally — and nobody has run them deliberately in a long time.

**Fix design.** Decide per file, in the commit, and record the choice:
- If the stress harness has value (it does: concurrency + many-file behaviour is not covered by the suite), promote it: `"test:stress": "node --import tsx src/tests/run-stress-tests.ts"` behind a `nightly` workflow with a 20-minute timeout and a documented fixture generator.
- Otherwise delete it. A 167-line file that never runs is worse than no file: it implies coverage that does not exist.

**Acceptance.** `grep -r "run-stress-tests" .` returns either a script definition + a workflow, or nothing.

---

### S6 — No exit-code or error contract `[x]` (fixed 2026-11-26: `core/errors.ts`, envelope, lock, SIGINT)

**Evidence.** `cli.ts` has five bare `process.exit(1)` sites (349, 435, 511, 668) and one `process.exit(0)` inside the watch `SIGINT` handler (390). Errors are printed as prose by `logger.printError`. There is no distinction between "the audit found problems" (a *result*) and "the tool could not run" (a *failure*), and no machine-readable code a CI job can match on.

**Fix design.** Two tables, both documented in `docs/exit-codes.md` and enforced by tests:

| Exit | Meaning | Produced by |
| ---: | :--- | :--- |
| `0` | Success, nothing to report | all commands |
| `1` | Findings: budget/quality violations at or above `--fail-on` | `check`, future `doctor --strict` |
| `2` | Tool error: bad config, missing file, unreadable input, unsupported environment | any command |
| `130` | Interrupted (SIGINT) after graceful flush | `optimize`, `watch` |

| Code | Name | When | User action |
| :--- | :--- | :--- | :--- |
| `AF001` | `CONFIG_INVALID` | Zod validation of an explicit config | fix the named key |
| `AF002` | `CONFIG_NOT_FOUND` | `--config` path missing | correct the path |
| `AF003` | `INPUT_TOO_LARGE` | pixels > limit (decompression bomb guard) | resize or exclude |
| `AF004` | `INPUT_UNREADABLE` | sharp cannot decode (truncated/CMYK/animated) | re-export the file |
| `AF005` | `OUTPUT_NOT_DURABLE` | post-write verification failed | re-run; report kept source |
| `AF006` | `OUTSIDE_PROJECT_ROOT` | symlink containment rejection | move the asset inside |
| `AF007` | `NO_DISK_SPACE` | ENOSPC during write | free space, re-run |
| `AF008` | `GIT_UNAVAILABLE` | `--changed`/`--base` outside a repo | run in a repo |
| `AF009` | `ENCODER_MISMATCH` | fingerprint drift with a frozen lock (future) | re-run `fix` |
| `AF010` | `INTERRUPTED` | SIGINT during a write batch | `restore last` |

Shape: a single `AssetFlowError extends Error { code: ErrorCode; hint: string; exitCode: 1 | 2 }`, thrown from `core/`, caught once in `runCli`, rendered as `AF003 INPUT_TOO_LARGE — public/huge.png is 214 MP (limit 100 MP). Resize it or add it to ignore.` `--json` gets `{ ok: false, error: { code, message, hint } }`.

---

## 4. Phases

Each phase is independently shippable and ends with a gate that must be green before the next begins. Effort assumes one focused session of ~3 hours; "evenings" in the depth guide map 1:1.

### H1 — Hardening: close the data-loss paths `[x]` (done 2026-11-26, S1–S3 + ICC)

**Goal.** I2, I5, I6 become true by construction; I1 gains crash-safety.
**Why now.** Everything else is polish on a tool that can lose a file. A publish before this phase is a publish of known defects.

**Tasks**
1. `src/core/naming.ts` — `collisionKey()` + `getOutputSuffix()` moved out of the optimizer (§3 S1). Optimizer imports it; the function takes `(file, dirEntries)` so it is pure and unit-testable without a filesystem.
2. `src/core/fsx.ts` — `writeFileAtomic()`, `removeQuietly()`, `isPhysicallyInside()` (§3 S2, S3). One small module, no dependencies.
3. `src/core/scanner.ts` — `followSymbolicLinks: false`, `realpath` containment, `skippedOutsideRoot: string[]` in the return type.
4. `src/core/optimizer.ts` — atomic write, recorded `CachedOutput[]`, verified cache hit, `OUTSIDE_PROJECT_ROOT` rejection.
5. `src/core/cache-manager.ts` — `outputs` field, version bump of the cache shape (`version: 2`), read-old-as-miss.
6. `src/utils/report-exporter.ts` — record `encoder` (sharp/vips/platform/arch) and `skippedOutsideRoot` warnings.

**Acceptance (exact tests)**
- `safety.test.ts`: `Hero.png` + `hero.jpg` → two outputs, both non-empty, decoded colours differ; lone `Hero.png` → `Hero.webp`.
- `scanner.test.ts`: junction/symlink to an outside dir is excluded and named in `skippedOutsideRoot`.
- `optimizer.test.ts`: truncated output → re-encode (size restored); cache with wrong recorded size → re-encode; `ASSETFLOW_TEST_FAIL_AFTER=1` leaves no final partial file and no `.assetflow-tmp-*`.
- `npm run lint && npm test && npm run build` green; all four suites pass on Windows **and** Linux (local + CI).

**Exit gate.** Manual repro of S1/S2/S3 from §3 now fails to reproduce; the new tests fail if the fixes are reverted (verified by worktree, not by trust).

**Risk/rollback.** Cache `version: 2` means every existing user re-encodes once. Acceptable and self-healing. Rollback = revert the commit; no user data is at risk either way because the cache is derived state.

**What it proves.** You closed a class of bug (filesystem identity + crash windows), not a symptom.

---

### H2 — Contracts: make the tool automatable `[ ]` (1–2 sessions)

**Goal.** A CI pipeline can consume AssetFlow without parsing prose.
**Depends on:** H1 (an error contract is meaningless while writes are unsafe).

**Tasks**
1. `src/core/errors.ts` — `AssetFlowError`, `ErrorCode` union, `exitCodeFor(code)`; replace the five `process.exit(1)` sites with `throw`/single handler in `runCli`.
2. `--json` envelope on **every** command: `{ schemaVersion: 1, tool: { name, version }, encoder: {...}, command, ok, exitCode, summary, results[], warnings[] }`. Stable key order, sorted `results` by `relativePath` (`toSorted`), so diffs are reviewable.
3. `SIGINT` handling for `optimize` (currently only `watch` has it, `cli.ts:390`): set a flag, stop dispatching new files, let in-flight encodes finish, flush cache/report, `exitCode = 130`. Never leave a `.assetflow-tmp-*` behind (H1 guarantees this).
4. Resource ceilings: `--concurrency <n>` (default `min(4, cpus)`), a pixel guard (`limitInputPixels`, default 100 MP → `AF003` with the actual MP in the message), and a documented peak-RSS target for the bench.
5. Deterministic output: sort cache keys, report `files`, and warnings before writing; `JSON.stringify(x, null, 2)` everywhere.
6. Audit all 15 silent `catch {}` sites (`grep -rn "catch {" src/core src/utils src/cli.ts`). Each becomes one of: *documented degrade* (comment + reason), *warn once* under `--verbose`, or *throw typed error*. `writeCache` currently swallows everything — it must at least warn.
7. `--verbose` / `--debug` decision trace: `skip reason`, `cache hit + fingerprint prefix`, `targets chosen`, `encoder versions`. One line per file, no formatting.

**Acceptance**
- Exit codes 0/1/2/130 asserted by `execa` in `e2e.test.ts`.
- Every command's `--json` output validates against `schemas/output.schema.json` (`additionalProperties: false`, `schemaVersion` required).
- SIGINT test: spawn `optimize` over 40 fixtures, send SIGINT after the first write, assert exit code 130, no tmp files, and a cache that does not claim the unfinished files.
- `--concurrency 1` vs `4` produces byte-identical outputs (determinism check).
- A 120 MP input yields `AF003`, exit 2, and no writes.

**Exit gate.** `assetflow optimize --json | jq -e '.ok'` works in a clean clone; a CI job consumes the JSON.

**Risk/rollback.** `--json` must not change human output. Keep one function that returns data and let the renderer decide — this also removes part of the 11 `: any` in `cli.ts`.

**What it proves.** Contract thinking: versioned, machine-readable, stable, documented.

---

### H3 — Evidence and judgment `[ ]` (1 session)

**Goal.** A stranger can verify the claims and see the reasoning.
**Depends on:** H1, H2 (the docs must describe what the code now does).

**Tasks**
1. CI matrix: `os: [ubuntu, macos, windows] × node: [18, 20, 22]`, plus a Linux/20 job that runs `npm pack`, installs the tarball into a temp dir, and asserts `--version` + `doctor`. Add `npm audit --audit-level=high` on ubuntu/20 only (avoid noise on the matrix).
2. Coverage ratchet (S4) enforced in CI, value printed in the job summary.
3. `docs/adr/0001…0009.md` (index in §8): one page each, ≤300 words, **Decision / Context / Alternatives rejected / Consequences**.
4. `docs/threat-model.md` (§9), `docs/troubleshooting.md` (ten real failures → exact fix), `docs/exit-codes.md` (from H2), `docs/compatibility.md` (Node/sharp/OS matrix + explicit non-guarantees: no byte-identical output across encoder versions).
5. Two committed SVGs: the delete-guard decision tree and the cache trust boundary (what is inside the fingerprint, what is deliberately outside).

**Acceptance.** A cold reader can answer "why not a plugin?", "why does changing quality re-encode?", "what happens if I Ctrl-C?" from the docs alone. CI matrix green on all nine combinations.

**What it proves.** Judgment made legible — the part interviewers weigh most and can least easily fake.

---

### H4 — The depth features `[ ]` (4–6 sessions)

Mapped to `TODO.md` P1 tasks; this order exists because each step is useless without the previous one. That dependency chain *is* the product story.

| Order | Task | Depth content | Gate |
| ---: | :--- | :--- | :--- |
| 4.1 | **P1-2 `fix`** | Rename `optimize` → `fix`; `optimize` becomes a deprecated alias — first exercise of the deprecation policy | `fix` writes and prints `Undo: assetflow restore last`; `--dry-run` prints nothing about undo |
| 4.2 | **P1-3 journal + `restore`** | Write-ahead journal (tmp + rename per asset), backup by `fs.rename` instead of `unlink`, reverse-order rollback, hash-conflict detection, `restore --list` | kill-mid-write test green; restore returns byte-identical files (SHA-256 compared); a modified output is reported as a conflict, never deleted |
| 4.3 | **P1-4 ratchet** | `init` freezes today's bytes (`totalBytes`, p95 → `maxFileBytes`), refuses to overwrite without `--force` | adding a 1 KB image makes `check` fail; a fresh `init` makes it pass |
| 4.4 | **P1-5 `check`** | `evaluateBudgets` with rules as data, exit codes from H2, `--json`, optional SARIF last | over/under fixtures assert exit 1/0; JSON snapshot is stable |
| 4.5 | **P1-7 `--base` delta** | `git merge-base`, `git ls-tree -r -l`, `--diff-filter=ACMR` so a rename does not fake a byte change | "this PR adds +1.8 MB"; rename reports 0 |
| 4.6 | **P1-6 Action + PR comment** | Composite action, `contents: read` + `pull-requests: write`, one comment by marker, fork-PR safe | demo PR fails with exactly one updating comment |
| 4.7 | **bench harness** | 200–300 CC0 images, 3 runs, cold/warm, bytes + SSIM + peak RSS, CSV committed under `bench/results/`, `npm run bench` | README numbers regenerate locally on a clean machine |

**Journal write algorithm (the part worth designing before coding).**

```
for each asset:                        # sequential per asset, parallel per format
  hash source → sourceHash, sourceBytes
  encode all outputs to buffers        # no writes yet
  for each output:
    write <output>.assetflow-tmp-<rand>; fsync; rename → output
    stat + hash final file; assert size === buffer.length   # I5
  if deleteOriginal and delete guard passes (I1):
    fs.mkdir(.assetflow/backups/<txn>/<dirname>, {recursive:true})
    fs.rename(source, backup)          # same filesystem, atomic, no copy
    hash backup === sourceHash  else rollback this asset and abort
  append asset record to journal; write journal atomically; fsync
on error:                               # per asset
  unlink that asset's outputs (only if hash matches what we wrote)
  rename backup back if the source moved
  mark asset failed; write journal; abort run with exit 2
after all assets: journal.status = 'committed'; write journal; print tx id
```

`restore` is the same algorithm read backwards: outputs unlinked only when their hash still matches the journal, backups renamed back only when the target is absent (or `--force` prints a warning per override), then `status = 'restored'`. Refuse a corrupt journal by printing its path — never "repair" it.

**Exit gate.** On a demo repo: `init` → `check` passes → add image → `check` fails → `fix` → `check` passes → `restore last` → image returns and `check` fails again. All of it in CI.

**Risk/rollback.** The journal is additive; `.assetflow/transactions/` and `backups/` are already gitignored. If `restore` misbehaves in the wild, `git checkout` remains the fallback — document that, and never delete a backup automatically.

---

### H5 — Release and narrative `[ ]` (1 session)

1. Publish `1.2.1` (the remaining external P0-8 steps), then `1.3.0` after H1–H4.
2. CHANGELOG entries that say *why*, linking ADRs.
3. 700–900 word write-up: "Four ways an image optimizer can destroy your repo, and the invariants that stop it." S1/S2/S3 are the spine; the red-then-green test is the proof.
4. README refresh: exit-code table, `--json` envelope, compatibility matrix, `restore` section, and the "not guaranteed" list.
5. `bench/results/<date>.csv` committed with the release; README numbers cite the file.

---

## 5. Testing strategy

The suite is the product's credibility. Rules, in priority order:

1. **Red first.** Any fix lands with a test that fails on the previous commit. Prove it with a throwaway worktree, not with memory:
   `git worktree add -f ../pre HEAD && ln/symlink node_modules && cp src/tests/x.test.ts ../pre/src/tests/ && (cd ../pre && npx vitest run src/tests/x.test.ts)`
2. **Fixtures are generated, never committed.** Every image is built with `sharp` in `beforeAll` (colours encode intent: red vs blue proves "no overwrite"). No binary blobs in git except the two diagram SVGs.
3. **Assert observable state, not implementation.** On-disk existence, byte size, decoded pixels, exit code, stdout markers. Never `toHaveBeenCalledWith` on internal helpers.
4. **Platform-class tests.** Any path/naming/cache logic runs on one case-insensitive (Windows or macOS) and one case-sensitive (Linux) filesystem before the phase gate closes. `test.skip` only with a printed reason.
5. **Failure injection is a first-class fixture.** `ASSETFLOW_TEST_FAIL_AFTER=<n>` (guarded by `ASSETFLOW_TEST=1`, ignored in production builds) exercises the crash window. This is the only way to test I5 honestly.
6. **No flake tolerance.** No `setTimeout` in assertions; no dependence on glob order (that is why H2 sorts output); timeouts only on `execa` spawns with explicit budgets.
7. **Snapshot discipline.** JSON snapshots are sorted and key-stable so a diff is readable in review — an unreadable snapshot is a deleted test waiting to happen.
8. **Coverage is a ratchet, not a number** (S4). It goes up in the commit that adds tests, never down.

**What the suite deliberately does not test:** `sharp`'s own encoding correctness, terminal colours (assert on text, not ANSI), and absolute performance numbers (that is `bench/`'s job — a slow CI runner must not fail a build).

---

## 6. Measurement plan

Alpha and beta numbers are worthless; only reproducible ones count.

| Metric | Method | Where it lands |
| :--- | :--- | :--- |
| Output bytes per file/format | `stat` after encode, summed by format | `bench/results/<date>.csv` |
| Reduction vs source | `1 - out/in`, per file and aggregate | CSV + README table |
| Quality proxy | SSIM vs source (or `sharp`'s own metric if SSIM is too slow) | CSV |
| Cold time | fresh cache, single process, wall clock | CSV |
| Warm time | second run, cache hit path only | CSV |
| Peak RSS | `process.resourceUsage().maxRSS` / `--max-old-space` probe | CSV (this is what justifies the memory ceiling in H2) |
| Skip rate | share of sources where the encode was larger | CSV |
| Failure rate | unreadable/corrupt fixtures | CSV |

**Rules:** 3 runs, report the median; state the machine (`os.cpus()[0].model`, `os.totalmem()`) in the README; never compare across machines; never publish a number that `npm run bench` cannot regenerate. The existing `PERFORMANCE_REPORT.md` stays labelled *historical, not reproducible* until the harness supersedes it.

---

## 7. Contracts reference

### 7.1 JSON envelope (`--json`, every command, `schemaVersion: 1`)

```json
{
  "schemaVersion": 1,
  "tool": { "name": "assetflow-cli", "version": "1.3.0" },
  "encoder": { "sharp": "0.33.4", "vips": "8.15.2", "platform": "win32", "arch": "x64" },
  "command": "optimize",
  "ok": true,
  "exitCode": 0,
  "summary": { "sources": 12, "written": 18, "skipped": 2, "bytesBefore": 0, "bytesAfter": 0 },
  "results": [ { "source": "public/hero.png", "outputs": [ { "path": "public/hero.webp", "bytes": 48210, "format": "webp", "width": 640, "height": 480 } ], "keptOriginal": null } ],
  "warnings": []
}
```

Breaking this shape is a **major** version. Adding an optional field is **minor**. `results` and `warnings` are sorted; `ok` mirrors `exitCode === 0`.

### 7.2 Deprecation policy (one paragraph, enforced socially)

> A command or flag is deprecated by printing one line to **stderr** (never stdout), keeping the old behaviour for at least one minor release, and documenting the replacement in `CHANGELOG.md` and the README. Removal happens only in a major release. Renames keep a working alias for a minimum of two minors. No silent behaviour changes: anything that alters output bytes must bump the cache fingerprint.

### 7.3 Compatibility and non-guarantees

| Guaranteed | Not guaranteed |
| :--- | :--- |
| Same tool + encoder + policy + input → same decision (write/skip) | Byte-identical output across sharp/vips versions or platforms |
| No source deleted without a verified output | Identical file *timestamps* |
| Cache never serves a result from a different policy | Stable terminal layout (it is decoration) |
| `--json` envelope stability within a major | Order of *unrelated* files in human output |

---

## 8. ADR index (write these; the rejected alternatives are the point)

| # | Title | Decision recorded | Alternatives rejected (say why) |
| ---: | :--- | :--- | :--- |
| [0001](../docs/adr/0001-delete-guard-ordering.md) | Delete guard ordering | Verify-then-unlink, with re-`stat` | "Trust the encoder callback" (no evidence on disk); "delete before writing" (data loss) |
| 0002 | Output naming | Suffix only on collision, case-folded key | Always suffix (breaks every existing path); hash suffix (unreviewable in diffs) |
| 0003 | Cache fingerprint contents | tool + encoder + policy; exclude non-encoding options | Source hash only (the original bug); include everything (invalidates valid caches) |
| 0004 | EXIF orientation | `.rotate()` + logical dimension swap before arithmetic | Strip orientation and let the browser fix it (browsers disagree, and the resize math is wrong) |
| 0005 | No plugin architecture | File-level CLI | Per-framework plugins (compatibility contract forever, no user asked) |
| 0006 | No hosted service | Local-only, git as source of truth | CDN transform (bill, privacy, offline); badge service (ops burden for zero depth) |
| 0007 | Atomic writes + verified cache | tmp+rename, recorded output sizes | `writeFile` direct (S3); hash every output on every hit (too slow on large trees) |
| 0008 | Exit-code contract | 0/1/2/130 with error codes | Prose errors only (unusable in CI) |
| 0009 | Semver and deprecation | Aliases for two minors, majors for removals | Aggressive renames (breaks CI silently) |

---

## 9. Threat model outline

**Assets:** the user's image files, their git working tree, their CI credentials, their privacy (EXIF/GPS).

**Boundaries:** the CLI process runs with the user's full file permissions — there is no sandbox. Therefore every path the tool touches must be *proven* to be inside the project root, and every write must be reversible.

| Threat | Vector | Mitigation | Status |
| :--- | :--- | :--- | :--- |
| Data loss outside the repo | Symlinked directory (S2) | `followSymbolicLinks: false` + `realpath` containment + visible skip | `[ ]` H1 |
| Silent overwrite | Same basename, different case (S1) | Case-folded collision key | `[ ]` H1 |
| Silent corruption | Crash mid-write (S3) | Atomic write + verified cache | `[ ]` H1 |
| Decompression bomb | A 500 MP PNG in a PR | `limitInputPixels` + `AF003` + memory ceiling | `[ ]` H2 |
| Path traversal | Crafted config `directories: ["../../etc"]` | Resolve and clamp every configured root inside the project | `[ ]` H2 |
| Privacy leak | Tool uploads images | No network calls anywhere in `optimize/fix/watch/doctor/report/init`; enforced by a test that greps for `fetch`/`http` | `[~]` (test to add) |
| Supply chain | Compromised dependency / tarball | Pinned lockfile, `npm audit` in CI, provenance publish, 20-file tarball, `NOTICE` | `[x]` |
| Arbitrary code | `sharp` native bindings | Prebuilt binaries only, no postinstall scripts from us, document the trust boundary | `[x]` |

**Non-goals:** multi-tenant isolation, running untrusted *configs* from a PR of a repo whose owner you do not trust (document that CI should use `--config` from the base branch, or `init`-generated config only).

---

## 10. Risk register

| Risk | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| Cache `version: 2` forces a full re-encode for existing users | High | Low | Document in CHANGELOG; it is derived state |
| Symlink containment breaks an intentional monorepo symlink | Medium | Medium | Visible skip message + future `--allow-outside-root` |
| Journal/restore adds a second write path that can drift from the first | Medium | High | `optimize` must delegate to the same transactional writer; a test asserts both produce identical results |
| CI matrix cost (9 combinations) | High | Low | `fail-fast: false`, cache npm, run the tarball smoke only on Linux/20 |
| Coverage ratchet blocks unrelated PRs | Medium | Low | Ratchet only on `main` deltas, not absolute |
| `--json` becomes a second implementation of the output | Medium | Medium | One data function, two renderers — never two code paths |
| Bench harness drifts from real usage | Medium | Medium | Datasets from real sites (CC0), document the method, regenerate on release |

---

## 11. Definition of done — the senior bar

A reviewer with ten minutes should be able to confirm every line below:

- [ ] No path in the codebase can be written or deleted outside the project root, by construction, with a test on each filesystem class.
- [ ] Every write is atomic; every crash window is covered by a failure-injection test.
- [ ] The cache can never serve a result it cannot verify (size + policy + encoder).
- [ ] Every command has a documented exit code and a machine-readable `--json` envelope with a schema version.
- [ ] Errors carry a stable code and a hint that names the file and the fix.
- [ ] `SIGINT` is graceful and leaves nothing partial behind.
- [ ] Mutating runs are reversible with one command (journal + `restore`).
- [ ] A PR that grows the image budget fails CI and explains itself in one comment.
- [ ] Every performance number in the README is regenerable with `npm run bench`.
- [ ] Nine CI combinations green; a tarball install is smoke-tested on a clean runner.
- [ ] Nine ADRs, a threat model, a troubleshooting page, an exit-code page, a compatibility page.
- [ ] The README claims nothing that is not shipped, and the roadmap marks what is not.

That list is the difference between "a CLI I wrote" and "a tool I would let near a production repo".

---

## 12. Rejected work (recorded so it is not re-litigated)

| Rejected | Why |
| :--- | :--- |
| Lockfile + `--frozen-lockfile` | Reproducibility theatre until the cache is verified (H1); re-evaluate after H4. |
| SARIF upload | Nobody consumes it before the gate has users; costs a day and a dependency. |
| HTML rewriting (`srcset`, `<picture>`, dimensions, alt text) | A different product. The one-liner says *fix the images*, not *edit my markup*. Would double the surface and halve the depth. |
| Icon/favicon/PWA generator, LQIP/blurhash | Feature fan-out; each is a day and adds nothing to the core loop. |
| Git-history weight report | Interesting once, actionable never; `git-sizer` exists. |
| Plugin API, framework loaders | Compatibility contract forever; the file-level CLI is the feature. |
| Hosted dashboard / badge service / CDN | A bill, a privacy surface, and an ops burden. Kills the offline guarantee. |
| AI alt-text generation | Cannot be verified, so it cannot be trusted; a flag that asks the human to write alt text is honest. |
| Rewriting the terminal UI | It is already good and it is not what people evaluate. |
| Migrating off `sharp` | The encoder is not the problem; the guarantees around it are. |

---

## 13. Schedule, mapping and handoff

| Phase | Sessions | Maps to | Unlocks |
| :--- | :--- | :--- | :--- |
| H1 Hardening | 1–2 | new (S1–S3) | Safe publish of `1.2.1` |
| H2 Contracts | 1–2 | new (S4–S6) | Anything CI-facing: `check`, Action, bench |
| H3 Evidence | 1 | CI matrix, ADRs, threat model, troubleshooting | Interview-ready repo |
| H4 Depth features | 4–6 | P1-2, P1-3, P1-4, P1-5, P1-7, P1-6, bench | `1.3.0` |
| H5 Release + narrative | 1 | P1-10 + write-up | A story worth telling |

**Handoff rules for the next session (including future me)**
1. Read `TODO.md` for the checkbox, this file for the design, and the relevant source file before writing anything.
2. Pick the lowest open item; do not start an H-phase while a previous gate is red.
3. Every change: red test first → fix → `npm run lint && npm test && npm run build` → update the checkbox here **and** in `TODO.md` → one CHANGELOG line that says why.
4. If the code contradicts this plan, the code wins: change the plan in the same commit and write the reason underneath the affected item.
5. Never publish from a dirty tree, never unpublish, never auto-commit, never add telemetry, never delete a source without a verified output.

**Session-start checklist (copy into the PR body):**
```
Phase: H_   Item: S_/P_-
Red test: (name + command + the failure it shows)
Fix: (files + one-line design)
Gate: lint / test / build / version / pack  → paste output
Checkboxes: TODO.md [x]  ENGINEERING-PLAN.md [x]  CHANGELOG entry [x]
Risk acknowledged: (one line)
```

---

## 14. The marketing site (flow.riish.in) — separate product, one set of claims

The site is **not** a second optimizer and not a second codebase to align. It exists to make someone type `npx assetflow-cli`. That reduces the work to four things, all of them about **truth**, not features.

### 14.1 What is wrong today (fetched 2026-11-26)

| Problem | Evidence | Why it costs adoptions |
| :--- | :--- | :--- |
| **Claims contradict the README** | Site: *"Verified Benchmarks … no synthetic numbers"* with **250 images / 47% / 57× faster**. README: those numbers are *"historical and not yet reproducible."* | Anyone who checks both concludes the numbers are invented — and stops trusting the rest. |
| **Version drift** | Site: `v1.0.0 "Production-ready"`. npm: `1.0.1`. Repo: `1.2.1` (unpublished). | A visitor installs and gets a different version than the page promised. |
| **"Production-ready"** | The CLI's cache can still serve a truncated file (§3 S3) and three data-loss paths are open. | The first real bug disproves the front page. |
| **Demo implies the wrong product** | The drop-zone converts PNG→WebP client-side via Canvas: no quality control, no AVIF, metadata always stripped, no reversible writes. | People conclude AssetFlow is a browser tool. The CLI — the only surface with the gate and the undo — never gets installed. |

### 14.2 The four fixes (marketing only, no shared code)

| ID | Fix | Acceptance |
| :--- | :--- | :--- |
| **M1** | **One source of truth for numbers.** A generated `claims.json` (from `bench/results/<date>.csv` once the harness exists; from the labelled *historical* figures until then) that both README and the site render. No number may appear in HTML that is not in that file. | grep the site source for `250`, `47%`, `57×` → they come only from `claims.json` |
| **M2** | **Version sync.** The site reads the published version at build time (`npm view assetflow-cli version`) or one pinned constant the release workflow bumps. "Production-ready" stays removed until H1–H3 are green; use the honest line instead: *"safety-first, pre-1.3"*. | Site footer, npm and `assetflow --version` agree in one screenshot |
| **M3** | **Label the demo as a preview.** One sentence above the drop-zone: *"Browser preview: WebP only, fixed quality, metadata removed. The CLI adds AVIF, real quality control, and reversible writes."* CTA directly under it. | A first-time visitor can state the difference between the demo and the CLI |
| **M4** | **Every command on the site is real.** Each `npx` line is copy-pasteable and works on a clean machine; a smoke test in the CLI repo greps the site build for commands and runs them. | The site contains zero commands that the CLI does not implement |

### 14.3 What the site must never say

Reversibility (`restore`), PR gating, per-package budgets, lockfiles — all CLI-only, and unshipped. The site may list them as **roadmap**, never as features. Anything that is not in `README.md`'s shipped list does not belong on the page.

**Ownership rule:** the site is a separate repo. The only contract between them is `claims.json` + the command list in M4. No shared code, no WASM encoding work, no cross-surface output tests — that was over-engineering for a marketing page.

---

## 15. Execution order — the next six sessions

Each session is independently shippable. "Gate" = what must be true before the next one starts.

| # | Session | Work | Gate |
| :--- | :--- | :--- | :--- |
| **0** | Subtraction (~3h) `[x]` | Dependency diet (6 UI deps → plain renderer, `execa` → `child_process`, `pretty-bytes` inlined), `logger.ts` 556 → ≈150, split `cli.ts` into `commands/*` + `core/index.ts`, delete orphan harness scripts (S5), install + enforce the coverage ratchet (S4) | 73/73 green, ~1,200 lines and 6 deps gone, **no behaviour change** |
| **1** | Correctness (~4h) | **ICC policy** (drop EXIF/GPS, keep or convert ICC), case-folded collision keys (S1), `realpath` containment + `skippedOutsideRoot` (S2), `writeFileAtomic` + verified cache entries (S3). Test first, each failing on `HEAD` | 4 new red→green tests; P3 fixture keeps its profile; S1/S2/S3 repros stop reproducing |
| **2** | Contracts (~4h) `[x]` | `AssetFlowError` + `AF001…AF010`, exit codes 0/1/2/130, `--json` envelope with `schemaVersion`, SIGINT graceful stop, cache lock, deterministic ordering | `execa` asserts all four exit codes; concurrent runs stop losing cache entries |
| **3** | The gate (~5h) [x] | `init` ratchet (total + p95), `check` with rules-as-data, per-path waivers, one idempotent PR comment via a composite Action, fork-safe permissions | A demo PR fails with a readable comment naming the file and the fix |
| **4** | Proof (~4h) | `bench/` harness (200–300 CC0 images, 3 runs, cold/warm, bytes + SSIM + peak RSS, CSV committed); `npm run bench` regenerates the README table **and** `claims.json` | Numbers reproducible on a clean machine; README and site cite the CSV |
| **5** | Judgment + release (~4h) [~] docs done, release blocked on an npm token | 3–5 ADRs (ICC policy, collision case-folding, no-plugin, atomic writes, exit codes), threat model, troubleshooting page, CHANGELOG with reasons, M1–M4 on the site, publish `1.2.1` then `1.3.0`, write-up | Nine-way CI green; tarball smoke test in CI; site and npm agree on version and numbers |

**Rules for every session:** red test before fix · `npm run lint && npm test && npm run build` · one CHANGELOG line that says *why* · tick the checkbox in `TODO.md` and here · **commit within the session** (nothing sits uncommitted overnight) · no new dependency without a recorded reason.

**End state:** a CLI that is provably safe on both filesystem classes, reversible, machine-readable and gates pull requests — and a marketing site whose every number and command is generated from that CLI's own repository. The site's only job is to make the install happen; the CLI's only job is to deserve it.
