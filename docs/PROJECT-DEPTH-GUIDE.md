# AssetFlow — How to Present and Deepen This Project

> Companion to [README.md](../README.md) and [VISION.md](VISION.md).
> Purpose: (1) describe the project credibly on a résumé, (2) know exactly what to build next so it reads as *intermediate-to-complex* rather than *a CLI wrapper around sharp*.

## TL;DR — the answer in five lines

1. The project is already fine at "does real work safely". What it lacks is **one finished loop**, not more features.
2. Build exactly three things: **undo (`restore`)**, **a CI gate (`check` + Action + PR comment)**, **a reproducible benchmark** (§6, Tier A).
3. Skip the clever stuff — lockfile, SARIF, codemods, icon generators, LQIP (§6, Tier C). Each is a day of work that dilutes the story.
4. Three weekends, with a hard exit criterion per weekend (§11).
5. Then stop, write the story up, and ship `1.3.0`. Depth is what you can demo, not what you can list.

---

## 1. The honest positioning

AssetFlow is a **developer tool with a safety contract**. The interesting engineering is not "call sharp and write a file" — it is everything that has to be true *around* that call:

- a content-addressed cache that cannot silently serve stale results,
- file-name derivation that cannot lose data when two sources collide,
- a delete path that is provably ordered after a verified durable write,
- release engineering that is reproducible (provenance, prepublish gates, tarball hygiene).

That framing is what makes it résumé-worthy. "Image optimizer" sounds like a weekend script; "a CLI that writes to users' repos and therefore has to make data loss impossible" sounds like engineering.

**Never claim:** production users at scale, benchmark numbers, or features that are on the roadmap (restore, check, GitHub Action). Each of those is one question away from collapsing in an interview. Claim the test count, the invariants, and the release mechanics — those you can prove live.

---

## 2. Copy-paste résumé blocks

### One line (CV header / GitHub description)

> **AssetFlow** — source-available CLI (Community License) that audits and optimizes a repo's images in place (`npx assetflow-cli`), with a safety contract that makes deletion impossible without a verified durable output. [github.com/riishcodes/assetflow-cli](https://github.com/riishcodes/assetflow-cli)

### Three bullets (project section)

> **AssetFlow CLI — TypeScript, Node 18+, sharp, Zod, Vitest** · [repo](https://github.com/riishcodes/assetflow-cli) · npm `assetflow-cli`
>
> - Built a zero-config image optimization CLI (WebP/AVIF, responsive variants, in-memory encode-before-write) that runs read-only by default and never deletes a source without a stat-verified output — the four data-loss paths found in a self-audit are now pinned by regression tests that fail on the previous commit.
> - Designed a cache keyed on `tool version + encoder build (sharp/vips/platform/arch) + policy hash`, so policy changes (quality, format, responsive, metadata) always invalidate while non-encoding options never do; measured the failure mode it removes (stale skip after a config change).
> - Shipped through a gated release process: 73 tests across 11 suites, `prepublishOnly` running lint + tests + build, and an npm publish step using `--provenance` with an inspected 20-file tarball.

### LinkedIn / portfolio blurb

> I built AssetFlow, a CLI for the chore every frontend team postpones: making the image folder smaller without breaking anything. It scans a repo, encodes WebP/AVIF next to the originals with collision-safe names and EXIF-correct orientation, and refuses to delete an original unless a byte-verified replacement exists. The hardest part was not the encoder — it was designing the invariants (cache fingerprinting, output naming, delete ordering) so that a tool which edits users' files can be trusted, then proving them with regression tests that fail on the old code.

---

## 3. What is genuinely hard in here (interview material)

For each: the naive version, why it breaks, and the invariant you actually shipped.

### 3.1 Deleting a source only after a durable output

- **Naive:** `if (config.deleteOriginal) await fs.unlink(source)` after the encode loop.
- **Breaks:** the loop can skip an encode (output would be larger), fail mid-way, or produce a truncated file. The source is gone and the replacement was never written.
- **Shipped invariant:** delete only if `deleteOriginal && !dryRun && !error && outputs.length > 0 && every requested format present`, then **re-`stat` every output and compare byte size** to the encoded buffer length, and wrap the unlink in try/catch so a failure degrades to "kept the original with a reason" instead of a failed run.
- **Test:** `src/tests/safety.test.ts` — tiny already-optimized JPEG + `format: "both"` + `deleteOriginal: true` must leave the source on disk.

### 3.2 Deterministic output naming under collision

- **Naive:** `hero.png` → `hero.webp`; so does `hero.jpg`. Last writer wins, silently.
- **Shipped:** read the directory, detect same-basename source siblings, and suffix the output base with the source extension **only when a collision exists** — so legacy paths keep working, which matters because existing markup points at them.
- **Second-order thinking:** the suffix must be applied in the *cache-existence check* too, or a cached run would look for the wrong file. That is the bug you find in review, not in the happy path.

### 3.3 Cache invalidation that respects policy

- **Naive:** key = SHA-256 of the source. Change `quality` 80 → 60, still "skipped (unchanged)".
- **Shipped:** `fingerprint = toolVersion | sharp+vips+platform+arch | sha256(format, quality, preset, responsive, sizes, keepMetadata)`. Cached hashes are used only when the stored fingerprint equals the current one.
- **The subtlety that reads well in an interview:** you must *exclude* `deleteOriginal`, `directories`, `ignore` and `watch` from the policy hash. They do not change encoded bytes, so including them would throw away a valid cache.

### 3.4 EXIF orientation is a coordinate-system problem, not a flag

- `.rotate()` fixes pixels; it does not fix the *arithmetic* you already did on `metadata.width/height`.
- Orientation 5–8 means the stored dimensions are transposed, so responsive target widths and logged dimensions must swap before you compute anything. Get this wrong and you silently produce a 640-wide variant of what is logically a 480-wide image.

### 3.5 Never write a bigger file

- Encode to a buffer, compare against the source size, skip if not smaller. Cheap, and it turns "optimizer made my site slower" into an impossible outcome.
- It is also the reason 3.1 exists: skipping is a normal, expected outcome — and it used to trigger the delete.

### 3.6 Release engineering as a feature

- `prepublishOnly` runs lint + tests + build; the publish step uses `npm publish --provenance` with `id-token: write`; the tarball is inspected for tests, workspaces and `.assetflow/` before shipping; `--version` reads the tool's own `package.json`, not the host project's (that one shipped as a real bug).
- Résumé line: *"release is a gate, not a command you remember to run."*

---

## 4. Architecture, in the shape you would whiteboard it

```
src/index.ts            entry: resolve project root, call runCli
  └─ src/cli.ts         commander wiring, handlers (optimize/watch/doctor/report/init)
       ├─ config/manager.ts   load assetflow.config.json (+ --config), merge CLI overrides, preset→quality
       ├─ config/schema.ts    Zod schema, defaults, type export
       ├─ core/scanner.ts     fast-glob walk → ScannedFile[] (relative-path normalisation, root escape guard)
       ├─ core/changed.ts     git diff filter for --changed
       ├─ core/fingerprint.ts tool+encoder+policy hash
       ├─ core/cache-manager.ts read/write .assetflow/cache.json, compare deltas
       ├─ core/optimizer.ts   ← the whole safety contract lives here
       │    metadata → orientation swap → targets → per-format encode → compare → write → verify → maybe delete
       ├─ core/watch.ts       chokidar add/change → optimizeImage
       ├─ core/doctor-engine.ts scoring, largest assets, savings opportunities, folder breakdown
       └─ utils/{logger,metrics,report-exporter,version}.ts
```

Data flow for one file: `ScannedFile` → `metadata` → `(width,height,orientation)` → `targets[]` → `formats[]` → `Buffer[]` → `write` → `OptimizationResult` → report + cache.

**Two diagrams worth making** (portfolio artifacts, not code):
1. Decision tree of the delete guard (all the `&&`s and the re-stat loop).
2. Cache trust boundary: what is inside the fingerprint and what is deliberately outside.

---

## 5. Numbers you can defend

| Claim | How to prove it live |
| :--- | :--- |
| 73 tests, 11 suites | `npm test` |
| Four data-loss paths pinned by regression tests | `git worktree add ../old HEAD~1 && cp src/tests/safety.test.ts ../old/src/tests/ && cd ../old && npx vitest run src/tests/safety.test.ts` → **10 of 11 fail** on the pre-fix code (verified) |
| Clean 20-file tarball | `npm pack --dry-run` |
| Publish gate | `node -e "console.log(require('./package.json').scripts.prepublishOnly)"` |
| Provenance | `npm view assetflow-cli dist.attestations` (after 1.2.1 is published) |
| Deterministic naming | run optimize on `hero.png` + `hero.jpg` → `hero-png.webp`, `hero-jpg.webp` |

Do **not** quote the 251-image performance report unless you rebuild it; it predates the harness and is labelled historical in the README for that reason.

---

## 6. How to give it real depth (without turning it into a nerd project)

**The rule: depth comes from one finished loop, not from twelve features.** Nobody can tell from a repo whether you could write a codemod in three days — but anyone can tell in thirty seconds whether the tool has an undo, runs in CI, and shows numbers a stranger could reproduce.

Your project is already at "junior with good instincts": it does real file work and the risky paths are tested. What it is missing is not *more code*, it is **one complete story**: audit → fix → undo → gate in CI. That is the difference between "I wrote a CLI" and "I shipped a tool a team could adopt."

### Tier A — the three things that actually add depth

Do these in order. If you do only these three, the project is a legitimate intermediate/complex portfolio piece.

| # | Build | What it proves | Effort | What a reviewer sees |
| :-- | :--- | :--- | :--- | :--- |
| **A1** | **Undo: transaction journal + `restore last`** — write `.assetflow/transactions/<id>.json` (tmp file + rename), move the source into `.assetflow/backups/<id>/` instead of unlinking, mark `committed`, and make `restore` put everything back | You can design a write path that is reversible, not just "careful". This is the single most impressive thing in the repo. | ~4 evenings | "Every write is reversible with one command" — and you can demo it by killing the process mid-run |
| **A2** | **Gate: `check` + `init` ratchet + GitHub Action with a PR comment** — `init` freezes today's total bytes as the budget; `check` exits 1 when a PR exceeds it; a composite action posts one updating comment | You can ship to CI, not just to a terminal. Budgets, exit codes, GitHub permissions, PR UX. | ~5 evenings | A real failing PR with a comment a non-CLI person can read |
| **A3** | **Evidence: `bench/` harness** — 100–300 images, 3 runs, cold/warm, output bytes + encode time, CSV in the repo, `npm run bench` regenerates it | You can produce numbers other people can verify, instead of quoting numbers they cannot | ~3 evenings | "8.4 MB → 5.1 MB across 240 images, reproduce it yourself" |

After A1–A3 the résumé line becomes: *"Image optimization CLI with reversible writes (transaction journal + `restore`), a CI budget gate, and a reproducible benchmark."* Every word of that is demonstrable in a five-minute call.

### Tier B — cheap credibility, pick two

| Build | Proves | Effort |
| :--- | :--- | :--- |
| `explain <file>` — one image's policy/encoder/cache decision/outputs, text + JSON | You can design a stable output contract others build on | ~2 evenings |
| CI matrix (ubuntu/macos/windows × node 18/20/22) + install-the-tarball smoke test | You take portability and packaging seriously | ~1 evening |
| `check --base main` — PR delta via `git merge-base` + `git ls-tree -r -l` | Real git plumbing; makes the PR comment say "+1.8 MB" | ~2 evenings |

### Tier C — skip these (this is the "nerd project" trap)

Each of these is real engineering and *each one dilutes the story*, because it is another half-feature a reviewer has to evaluate instead of the one loop that matters.

| Skip | Why |
| :--- | :--- |
| `assetflow.lock.json` + `--frozen-lockfile` | Reproducibility theatre at this stage; A3's benchmark already covers "same input, same output" |
| SARIF / code-scanning upload | One more output format nobody will look at until the gate has real users |
| `srcset`/`<picture>` rewriting, HTML codemods, alt-text checks | A different product. Your one-liner says *fix the images*, not *rewrite my markup* |
| Icon/favicon/PWA generation, LQIP/blurhash, git-history weight report | Feature fan-out: each is a day of work and adds no depth to the core loop |
| Monorepo support, plugin system, presets v2, watch-mode UI | Scope creep with no user asking for it |
| Anything hosted: dashboard, badge service, CDN, accounts | Turns a portfolio project into an ongoing bill and a privacy surface |

### Depth is not these things

- **Not** more flags (13 options already).
- **Not** more formats or a prettier terminal (the UI is done; it is not what people evaluate).
- **Not** a bigger dependency list or a clever architecture diagram.
- **Not** "supports 12 frameworks" — it works on files, which is the whole point.

### Definition of done ("this is intermediate-complex now")

- [ ] A write can be undone with one command, and a mid-run crash leaves the repo recoverable
- [ ] A pull request that grows the image budget fails CI and explains itself in a comment
- [ ] The README's numbers come from a script anyone can run
- [ ] The README claims nothing that is not shipped
- [ ] Three bullets on your résumé, each backed by a demo you can perform live

That is it. Four checkboxes, not forty features.

---

## 7. Deliberate non-goals (say these out loud — they show judgment)

- No CDN or hosted transform service: images belong in git; a server is a bill and a privacy surface.
- No framework plugins (`next.ts`, `vite.ts`): every plugin is a compatibility contract to maintain forever.
- No auto-commit to a user's branch: a tool that commits is a tool people disable.
- No telemetry: a tool that edits files must be auditable offline.
- No AI alt-text generation: an accessibility feature you cannot verify is worse than a flag that says "add alt text".
- No GUI/DAM/editor: the PR is the interface.

---

## 8. Five-minute live demo script

1. `npx assetflow-cli@latest doctor` on a small repo — read the score and the largest asset aloud.
2. `npx assetflow-cli@latest optimize --dry-run` — "nothing written; here is the estimate."
3. `npx assetflow-cli@latest optimize` — show `hero.webp` appearing next to `hero.png`.
4. Drop `hero.jpg` next to `hero.png`, re-run — show `hero-png.webp` / `hero-jpg.webp` and explain the collision.
5. Set `deleteOriginal: true` and optimize a photo that would get *bigger* — show `kept original: no durable output replaced the source`.
6. `npx assetflow-cli@latest report` — show the delta card and `assetflow-report.json`.
7. Close with the test that proves #5: run `npx vitest run src/tests/safety.test.ts` (11 green), then check the same file out into a worktree at the previous commit and run it there — 10 of the 11 fail. Showing the red run *then* the green one is what people remember: it proves you can reproduce a bug, not just fix one.

That last move — showing the red test *then* the green one — is what people remember. It demonstrates you can reproduce a bug, not just fix one.

---

## 9. Interview Q&A bank

**"Why is this a CLI and not a build plugin?"** Plugins tie you to a framework's asset pipeline and output tree; a CLI works on files, in any repo, and CI can run it without a framework. It also keeps the source of truth as the file in git.

**"How do you guarantee you never lose a user's image?"** Ordering plus verification: delete is last, gated on `!dryRun && !error && every requested format written`, and before unlinking I re-`stat` each output and compare its byte length to the encoded buffer. Any mismatch keeps the source and reports the reason. The next release turns that unlink into a move into `.assetflow/backups/<txn>/` with a journal, so it becomes reversible rather than merely safe.

**"What is in your cache key and what is not?"** Tool version, encoder build (sharp/vips/platform/arch), and a policy hash of format, quality, preset, responsive, sizes, keepMetadata. Not: deleteOriginal, directories, ignore, watch — they do not change encoded bytes, so including them would waste valid cache entries.

**"How do you handle the same basename twice?"** Directory scan for same-basename source siblings; suffix the output with the source extension when (and only when) a collision exists, and use the same suffixed base in the cache check.

**"Why not always suffix?"** Existing markup points at `hero.webp`. Changing every output name would break every user's HTML. Backward compatibility is a feature, not politeness.

**"What was the ugliest bug you found?"** `--version` read the *host* project's `package.json`, so it printed the user's version instead of the tool's. It is the classic "works in my repo" bug: the tool's own repo has the right version number, so it passes by accident. Fix: resolve `../../package.json` relative to `import.meta.url` and keep the host version only where it is genuinely needed (report metadata, as `toolVersion` vs `version`).

**"How do you test filesystem safety?"** Real files in a temp workspace, generated with sharp (no large binaries in the repo), asserting on-disk state and decoded pixels — e.g. a 4×1 red/blue JPEG with orientation 6 must come out 1×4 with red on top. Plus a red-on-old-commit check, because a test that never failed proves nothing.

**"What is your release process?"** `prepublishOnly` = lint + tests + build; the workflow re-runs them, verifies `--version`, then publishes with `--provenance` under `id-token: write`; the tarball is inspected to confirm it contains only `dist`, docs and licenses. Rollback is `npm deprecate` + patch release, never unpublish.

**"What would you do with two more weeks?"** Transaction journal + `restore`, the budget ratchet + `check`, the GitHub Action with a single updating PR comment, and a reproducible benchmark harness. That turns a fixer into an adoption loop: audit → fix → undo → gate.

**"What is not done?"** Say it plainly: no `restore` yet, no PR gate, one CI platform, and the performance numbers are historical. Then say what each would cost — that answer is what separates a hobby project from someone who ships.

---

## 10. Portfolio artifacts checklist

- [ ] Repo README with the one-liner, the safety section and honest roadmap (done)
- [ ] `docs/VISION.md` (done) and this guide
- [ ] Two diagrams: delete-guard decision tree, cache trust boundary (SVG, committed)
- [ ] `bench/` harness with a CSV and a chart — reproducible numbers or none
- [ ] One screenshot of the GitHub Action failing a demo PR, with the PR comment visible
- [ ] A 600–900 word write-up: "Four ways an image optimizer can destroy your repo, and the invariants that stop it" — publish on your blog/dev.to and link it from the README
- [ ] `npm view assetflow-cli dist.attestations` output saved as proof of a signed release
- [ ] CHANGELOG that reads like a real release history (already does)

The write-up is the highest-leverage item on that list. A blog post explaining the delete-guard and the cache fingerprint is more persuasive to a reviewer than a feature list, because it shows you can articulate a failure mode and its fix.

---

## 11. Three-weekend schedule (the realistic version)

Each weekend is roughly two 3-hour sessions. If a weekend slips, ship nothing rather than half of a tier — a half-built `restore` is worse than none.

| Weekend | Do | Exit criterion (do not move on without it) |
| :--- | :--- | :--- |
| **1** | A1: journal writes, backup-instead-of-unlink, `restore last`, `restore --list`, failure injection test | Kill the run mid-write, `restore last`, and `git status` is clean again. A normal fix → restore returns byte-identical files (SHA-256 compared in a test). |
| **2** | A2 part 1: `init` freezes the budget, `check` with exit codes 0/1/2 and `--json` | A 1 KB image added to a passing repo makes `check` exit 1 with the overage named. `init` twice does not overwrite without `--force`. |
| **3** | A2 part 2 (action + PR comment) and A3 (bench harness) | A demo PR fails with one readable comment that updates on the next push; `npm run bench` regenerates the README numbers on your machine. |

Then stop, write the 600–900 word post ("Four ways an image optimizer can destroy your repo, and the invariants that stop it"), refresh the README, and release `1.3.0`.

**If you only have one weekend:** do A1 only. Reversible writes are the one thing that makes the project feel like a product instead of a script, and it is the story you will actually tell in an interview. The benchmark can wait; a broken trust story cannot be undone later.

**If you have zero weekends:** don't add features. Instead, take the two diagrams in §4, the red-then-green test demo in §8, and the write-up. Presenting the *existing* invariants well beats presenting a half-finished A2.

---

## 12. The senior pass — what 25 years actually changes

A senior engineer looking at this repo would not add features. They would find the three places where the tool can still eat a user's file, then make the tool's *contracts* explicit. That is the whole difference: juniors ship behaviour, seniors ship behaviour plus the conditions under which it is guaranteed.

### 12.1 Three open data-loss paths (verified on the built CLI, 2026-11-26)

These are real, reproducible today, and each one is a better interview story than any new feature.

| # | Finding | Evidence | What the fix proves |
| :-- | :--- | :--- | :--- |
| **S1** | **Collision detection is case-sensitive, so it fails on the two most common developer filesystems.** `Hero.png` + `hero.jpg` are "different base names" to the string comparison, so both target `Hero.webp`/`hero.webp` — the *same* file on Windows and macOS. | Reproduced: both encodes reported ✓, one file on disk, and it contained only the blue (`.jpg`) output. The red PNG's output was silently destroyed. **P0-2 is complete on Linux only.** | You think in filesystem identity (case-folding, normalization), not string equality. |
| **S2** | **Symlinks escape the project root.** The scanner calls `fast-glob` without `followSymbolicLinks: false`, and the root guard only checks `path.relative(...)` — which looks *inside* for a followed link. Outputs are then written outside the repo, and with `deleteOriginal: true` a source outside the repo is deleted. | Reproduced: a directory junction `public/linked → /tmp/outside` caused `secret.webp` to be written into `/tmp/outside`. | You think in trust boundaries (`realpath` containment), not path strings. |
| **S3** | **Outputs are written non-atomically and the cache trusts existence only.** `fs.writeFile(outputPath, buffer)` can leave a truncated `.webp` after a crash/SIGINT, and the cache-hit path only `stat`s the file (size is used for display, never compared), so the corrupt output is accepted forever. | Code: `src/core/optimizer.ts:268`, `src/core/optimizer.ts:179-193`. | You think about crash windows and what your cache is *allowed* to believe. |

Fix shape (each is small):

- **S1** — compare case-folded base names (`localeCompare` with sensitivity, or `toLowerCase()` on both sides) when detecting collisions, and record the suffix decision in the report. Add a regression test that creates `Hero.png` + `hero.jpg` and asserts two distinct non-empty outputs.
- **S2** — scan with `followSymbolicLinks: false`, and for any file that *is* reached, verify `fs.realpath(file) === fs.realpath(projectRoot) + relative`; reject and warn otherwise (`skipped: outside project root`). Test with a junction/symlink fixture, skipping on platforms where it cannot be created.
- **S3** — write each output to `<name>.assetflow-tmp-<rand>` in the same directory, `fs.rename` into place, then `stat` and compare bytes to the buffer length. Store the expected output `size` (and format) in `.assetflow/cache.json` per source, and on a cache hit require `stat.size === recorded.size`; otherwise re-encode. Test: truncate the `.webp` by 10 bytes, re-run, assert it is rewritten.

### 12.2 The five lenses that separate 3 years from 25

Apply these to a project and it reads senior without a single new command.

**L1 — Failure semantics ("it is 3am and my CI is red")**
- Every mutation is atomic (tmp + rename) or journaled — never a half-written file.
- Cancellation is a design input: on `SIGINT`, finish the current file, do not start the next, flush the cache, exit 130. Today `optimize` has no handler at all.
- Timeouts and resource ceilings: a bounded concurrency *and* a memory budget (4 × 100 MP buffers × 2 formats is an OOM on a CI runner); reject absurd inputs with a clear message instead of a stack trace (`limitInputPixels`).
- A stable **error taxonomy**: `AF001 ... AF010`, each with one documentation anchor, so CI can `grep` a code instead of prose.
- A documented **exit contract**: `0` clean, `1` findings/violations, `2` tool or config error, `130` interrupted. Right now everything is `0` or `1`.

**L2 — Filesystem reality**
- Case-insensitive filesystems (S1), symlink containment (S2), hardlinks, long paths on Windows (>260 chars), network drives (slow `stat`, no `rename` guarantees across devices), CRLF in generated text files, Unicode normalization in file names.
- The rule: *any* logic that compares, derives or writes a path must be tested on at least one case-insensitive and one case-sensitive platform.

**L3 — Contracts and compatibility**
- A deprecation policy in one paragraph: how a command is renamed (e.g. `optimize` → `fix`), how long an alias lives, what a major bump means.
- `--json` output with a `schemaVersion`, treated as a public API. CI consumes it; breaking it is a major release.
- A compatibility matrix: Node versions, sharp/vips versions, OSes — plus a plain statement of what is **not** guaranteed (byte-identical output across encoder versions).
- No surprise writes: a read-only path by default; a write command that says what it will do before doing it.

**L4 — Operability and evidence**
- `--json` on *every* command, not just `report`, so the tool is usable in automation.
- `--verbose` / `--debug` for the decision trace ("why was this file skipped"), and no `catch {}` that swallows a real failure (see `writeCache`).
- The report records the **encoder fingerprint** (sharp/vips/platform/arch), so "why did the bytes change after an upgrade" is answerable a year later.
- Deterministic ordering in every generated file (sort before writing) so diffs are reviewable.
- Benchmarks with a stated method and a stated limitation, not a marketing table.

**L5 — Judgment made visible**
- `docs/adr/` with 6–8 short decision records: what was decided, what was rejected, why. Nothing signals experience faster than a written *rejection* list.
- `docs/threat-model.md`: untrusted images (decompression bombs), path traversal, symlink escape, supply chain (`npm audit`, provenance, `--ignore-scripts`), what the tool will not do.
- `docs/troubleshooting.md`: the ten failures users actually hit, each with the exact fix.
- Issue/PR templates, a security response target, and release notes that explain *why*, not just *what*.

### 12.3 What a 25-year engineer would refuse to do

- Add a fourteenth config option without a migration story for the other thirteen.
- Invent a plugin API to look extensible.
- Chase terminal prettiness while a symlink can delete a file outside the repo.
- Swallow errors to keep output clean.
- Ship numbers they cannot regenerate.
- Claim "production-ready" in a README whose own cache can serve a truncated file.
- Rewrite the architecture for elegance when three targeted fixes remove the actual risk.

### 12.4 The next three sessions, in order

| Session | Do | Why first |
| :--- | :--- | :--- |
| 1 | **S1 + S2 + S3** with failing tests first | They are data-loss paths in a tool that writes to user repos. Nothing else matters until they are closed. |
| 2 | **Contracts:** exit-code doc + error codes, `--json` for `optimize`, encoder recorded in the report, deterministic ordering, `SIGINT` handling | Turns the tool into something CI can depend on. |
| 3 | **Docs that show judgment:** 6 ADRs, threat model, troubleshooting | Cheap to write, disproportionate effect on how the repo is read. |

After that the résumé line is no longer "built an image CLI". It is: *"hardened a file-mutating CLI against filesystem and crash semantics — case-folding collisions, symlink containment, atomic writes with a verified cache — and made its CI contract explicit."* That reads like someone who has been paged at 3am, because it is written by someone who has.

