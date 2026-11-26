# AssetFlow CLI

<p align="center">
  <img src="assets/banner.svg" alt="AssetFlow CLI Banner" width="100%" />
</p>

<p align="center">
  <strong>The one command that does the image chores your team keeps postponing — and the gate that stops new ones.</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/assetflow-cli">
    <img src="https://img.shields.io/npm/v/assetflow-cli?style=flat-square&color=38bdf8" alt="npm version" />
  </a>
  <a href="https://www.npmjs.com/package/assetflow-cli">
    <img src="https://img.shields.io/npm/dm/assetflow-cli?style=flat-square&color=34d399" alt="downloads" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-Community%20v1.0-38bdf8?style=flat-square" alt="AssetFlow Community License v1.0" />
  </a>
  <a href="https://github.com/riishcodes/assetflow-cli/actions/workflows/ci.yml">
    <img src="https://github.com/riishcodes/assetflow-cli/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
</p>

---

## What it does, in 30 seconds

You have a `public/` folder full of hero images nobody optimized. You have three choices:

| Option | What it costs you |
| :--- | :--- |
| Do it by hand in a photo editor | An afternoon you will not get back, and you repeat it next month |
| Adopt a build plugin | A config file, a new output tree, and a lock-in you regret at the next framework upgrade |
| Upload to a CDN | An account, a monthly bill, and your images leave the repo |

AssetFlow is the fourth option: **run one command, get smaller files next to the originals, keep git as the source of truth.**

```bash
npx assetflow-cli@latest doctor     # read the damage: bytes, score, worst offenders
npx assetflow-cli@latest optimize   # write WebP/AVIF next to the originals
```

That is the whole workflow. No config file, no account, no network, no build step. The originals stay where they are unless you explicitly ask for them to be removed — and even then, only after a durable output has been verified.

> **Package name vs command name:** the npm package is `assetflow-cli`; the binary is `assetflow`. `npx assetflow` resolves to an unrelated package with no `bin` and will not work. Always use `npx assetflow-cli@latest <command>` (or install it globally once).

---

## How it makes your day easier

| The chore | What AssetFlow does instead |
| :--- | :--- |
| Dragging files through an encoder, one by one | Scans your project, encodes the whole folder in parallel (4 at a time) |
| Hand-writing `<picture>`/`srcset` dimensions | Generates `-640`, `-1280`, `-1920` variants with correct aspect ratios and no upscaling |
| Guessing a safe quality setting | Uses an adaptive quality curve based on file size and dimensions |
| Accidentally shipping a WebP that is *bigger* than the JPEG | Encodes in memory first and skips the output when it would not be smaller |
| Panicking that the tool ate your originals | `deleteOriginal` only deletes after every requested format exists on disk with a matching byte size |
| Two files named `hero.png` and `hero.jpg` silently overwriting one webp | Detects same-basename siblings and writes `hero-png.webp` / `hero-jpg.webp` |
| Phone photos shipping sideways | Applies EXIF orientation (5–8) before encoding |
| Wondering why changing `quality` in the config did nothing | The cache key includes the tool version, encoder build and encoding policy — a policy change forces a re-encode |
| Writing a "what did we save" summary by hand | `doctor` scores the repo; `report` compares against the last run and writes `assetflow-report.json` |
| Re-optimizing an entire repo on every commit | SHA-256 content hashing skips unchanged files in milliseconds; `--changed` limits a run to Git-modified files |
| A reviewer asking "why is that image 4 MB?" | `doctor` ranks the largest files and the biggest savings opportunities, with folder-level totals |

---

## Install

```bash
# Global install (recommended if you use it in more than one repo)
npm install -g assetflow-cli
assetflow doctor

# Or one-off, no install
npx assetflow-cli@latest doctor
```

Requires Node `>=18.17.0`. No native build step: the encoder ships as prebuilt `sharp` binaries for macOS, Linux and Windows.

---

## Commands

| Command | Writes files? | What it does |
| :--- | :--- | :--- |
| `assetflow optimize` | **yes** | Discover, encode and write WebP/AVIF next to your source images. This is also the default when you pass no command. |
| `assetflow check` | no | The CI gate. Compares the current image weight against the budget frozen by `init`. Exits `1` when a rule fails, `0` when the budget holds. |
| `assetflow init` | writes config | Freezes **today's** weight as the budget: total bytes plus a p95-derived per-file ceiling. Never requires a cleanup project. `--force` re-freezes; `--json` prints the computed numbers. |
| `assetflow doctor` | no | Full audit: image count, total bytes, potential savings, graded health score, largest assets, savings opportunities, folder breakdown and ranked recommendations. |
| `assetflow report` | no | Reads `assetflow-report.json` and compares the last run against the cached previous run. `--json` prints the raw report. |
| `assetflow watch` | **yes** | Watches your image folders and optimizes files as they are added or changed. |

### Global flags

| Flag | Effect |
| :--- | :--- |
| `--dry-run` | Scan and encode in memory to estimate savings. Nothing is written, nothing is deleted. |
| `--changed` | Only process files that are modified, staged or untracked in Git. |
| `--force` | Ignore cached hashes and re-encode everything. |
| `--config <path>` | Use a specific config file (relative to the project root, or absolute). A missing file is an error — never a silent fallback to defaults. |
| `-f, --format <webp\|avif\|both>` | Override the output format for this run. |
| `-q, --quality <1-100>` | Override the compression quality for this run. |
| `-p, --preset <balanced\|quality\|compression>` | Encoding preset. |
| `--no-animations` | Disable the animated header and live progress bar. Animations are already off under `CI`, `NO_COLOR` or `TERM=dumb`. |

```bash
# Audit first, write second
assetflow doctor
assetflow optimize --dry-run
assetflow optimize --format both --quality 60 --changed
```

### Automation: exit codes and `--json`

AssetFlow is meant to run in CI, so both its exit status and its machine-readable
output are a contract.

| Exit | Meaning |
| ---: | :--- |
| `0` | Success, nothing to report |
| `1` | Findings: budget or quality violations at or above `--fail-on` (used by `check`, not yet shipped) |
| `2` | Tool error: invalid or missing config, unreadable input, unsupported environment |
| `130` | Interrupted by `Ctrl-C`: in-flight files finish, the cache is flushed, nothing partial is left behind |

Failures carry a stable code a CI log can grep, followed by an actionable hint:

```
AF002 CONFIG_NOT_FOUND — Configuration file not found: /repo/custom.json
  hint: Check the --config path, or run `assetflow init` to create assetflow.config.json.
```

| Code | Meaning |
| :--- | :--- |
| `AF001` | Invalid config (schema violation) |
| `AF002` | Explicit `--config` file not found |
| `AF003` | Input too large (pixel limit) |
| `AF004` | Input unreadable (or report missing) |
| `AF005` | Output not durable (post-write verification failed) |
| `AF006` | Path resolves outside the project root |
| `AF007` | No disk space |
| `AF008` | Git unavailable for `--changed` / `--base` |
| `AF009` | Encoder mismatch with a frozen lock |
| `AF010` | Interrupted |

`--json` prints one stable envelope instead of prose — `schemaVersion`, tool and
encoder identity, `ok`, `exitCode`, a `summary`, sorted `results` and `warnings`:

```bash
assetflow optimize --json | jq -r '.summary.bytesSaved'
assetflow doctor --json   | jq -e '.ok'
```

Two runs over the same tree produce the same ordering, so the output diffs
cleanly. `report --json` still prints the raw report file for backward
compatibility.

---

## Configuration

Everything is optional. Without a config file AssetFlow uses the defaults below.

```json
{
  "quality": 80,
  "format": "webp",
  "preset": "balanced",
  "responsive": false,
  "sizes": [640, 1280, 1920],
  "deleteOriginal": false,
  "keepMetadata": false,
  "colorProfile": "keep",
  "directories": ["src", "public", "assets", "images"],
  "ignore": ["node_modules", ".next", "dist", "build", "coverage", ".git"]
}
```

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `quality` | `number` | `80` | Target quality (1–100). The adaptive curve adjusts it per file. |
| `format` | `"webp" \| "avif" \| "both"` | `"webp"` | Output format(s). `both` writes two files per variant. |
| `preset` | `"balanced" \| "quality" \| "compression"` | `"balanced"` | Coarse quality profile. |
| `responsive` | `boolean` | `false` | Generate width variants (`hero-640.webp`, …). |
| `sizes` | `number[]` | `[640, 1280, 1920]` | Target widths. Widths larger than the source are never upscaled. |
| `deleteOriginal` | `boolean` | `false` | Remove the source **after** a durable output is verified (see Safety). |
| `keepMetadata` | `boolean` | `false` | Keep EXIF/ICC/IPTC. Off means privacy metadata is stripped on re-encode; the colour profile is still preserved unless you ask otherwise. |
| `colorProfile` | `"keep" \| "srgb"` | `"keep"` | `keep` preserves the embedded ICC profile; `srgb` converts wide-gamut images to sRGB. |
| `directories` | `string[]` | `["src","public","assets","images"]` | Folders to scan recursively. |
| `ignore` | `string[]` | `["node_modules",".next","dist","build","coverage",".git"]` | Folders to skip. |
| `budgets.totalBytes` | `number` | unset | Total image weight allowed for the repository. `init` freezes today's number here. |
| `budgets.maxFileBytes` | `number` | unset | Per-file ceiling. `init` derives it from the p95 file size (minimum 512 KB). |
| `budgets.requireModernFormat` | `boolean` | `false` | Warn when a PNG/JPEG has no WebP or AVIF sibling. |
| `budgets.ignore` | `string[]` | `[]` | Paths exempt from every budget rule — for third-party assets you cannot change. Waivers are visible in the config diff. |
| `check.failOn` | `"error" \| "warning"` | `"error"` | Lowest severity that makes `check` exit 1. |
| `check.ignore` | `string[]` | `[]` | Additional path waivers, checked in addition to `budgets.ignore`. |

### The budget gate

```bash
npx assetflow-cli@latest init     # freeze today's weight, no cleanup required
npx assetflow-cli@latest check    # exit 0 within budget, 1 when a PR makes it heavier
```

`init` writes a config like this, so the gate can be adopted on a repository that is
currently too heavy — today's debt is frozen, tomorrow's regression is not:

```json
{
  "budgets": { "totalBytes": 8388608, "maxFileBytes": 1048576, "requireModernFormat": false, "ignore": [] },
  "check": { "failOn": "error", "ignore": [] }
}
```

For pull requests, use the bundled action (`.github/workflows/assetflow-pr.yml`) — it
runs `check`, posts one comment that updates in place (fork PRs still fail, they just
cannot be commented on), and requests only `contents: read` plus
`pull-requests: write`. It never writes to your repository and never auto-commits.

Column names map to the file names you get: a lone `hero.png` becomes `hero.webp`; two sources sharing a basename become `hero-png.webp` and `hero-jpg.webp`.

---

## Safety

AssetFlow touches real files, so the rules are enforced in code and covered by regression tests, not just documented:

- **No source is deleted without a durable output.** With `deleteOriginal: true`, the source is removed only when *every* requested format was written and each output's on-disk byte size matches what was encoded. If an encode was skipped for being larger, or an output vanished, the source is kept and the run tells you why: `kept original: no durable output replaced the source`.
- **`--dry-run` never deletes.** Ever.
- **Same-basename siblings cannot overwrite each other.** `hero.png` + `hero.jpg` produce `hero-png.webp` + `hero-jpg.webp` — and the comparison is case-insensitive, so `Hero.png` + `hero.jpg` are treated as the same output on Windows and macOS too. A lone source keeps the legacy name, so existing markup keeps working.
- **Symlinks are never followed.** Linked directories are not descended into at all, and a linked file that resolves outside the repository is refused and reported. Nothing outside the project root is ever read, written or deleted — even when the link lives inside `public/`.
- **Writes are atomic.** Each output goes to a temporary file in the same directory and is renamed into place, so a crash or `Ctrl-C` leaves either the complete file or no file — never a truncated one.
- **The cache verifies what it promises.** A skipped file must still have the exact output sizes recorded on the previous run; a truncated or tampered output is re-encoded instead of trusted.
- **Colour profiles are kept.** Metadata stripping removes privacy data (EXIF/GPS) but not colour management: an embedded ICC profile (Display-P3, Adobe RGB) is preserved by default, because dropping it silently shifts colour in browsers. Set `"colorProfile": "srgb"` to convert wide-gamut sources to sRGB instead.
- **EXIF orientation is applied, not dropped.** A 40×20 photo with orientation 6 becomes a 20×40 upright WebP.
- **The cache cannot lie about the policy.** The cache key is `tool version + encoder build (sharp/vips/platform/arch) + policy hash (format, quality, preset, responsive, sizes, keepMetadata)`. Changing any of those re-encodes; changing `deleteOriginal`, `directories`, `ignore` does not.
- **Every decision is visible.** Renames and kept sources are printed in the run output and recorded as warnings in `assetflow-report.json`.
- **Nothing leaves your machine.** No telemetry, no analytics, no network call in `optimize`, `watch`, `doctor`, `report` or `init`. No auto-commit. The core is complete; the source is source-available under the [AssetFlow Community License](LICENSE), not open source.

Not shipped yet — and deliberately not claimed above: a transaction journal with `restore` (so writes become undoable with one command) and a lockfile. See [Roadmap](#roadmap).

The product position behind these rules is in [docs/VISION.md](docs/VISION.md).

---

## What it looks like

Every screenshot below is rendered from a real CLI run by `npm run assets` —
they cannot drift from the product.

**`assetflow init`** — freeze today's weight so the gate can be adopted without a cleanup:

<p align="center">
  <img src="assets/screenshots/init.svg" alt="init freezes the current image budget" width="80%" />
</p>

**`assetflow check`** — the CI gate. Exit `0` within budget:

<p align="center">
  <img src="assets/screenshots/check-pass.svg" alt="check passes within budget" width="80%" />
</p>

…and exit `1` the moment a pull request adds weight:

<p align="center">
  <img src="assets/screenshots/check.svg" alt="check fails when a pull request exceeds the budget" width="80%" />
</p>

**`assetflow optimize`** — the run that writes the files:

<p align="center">
  <img src="assets/screenshots/optimize.svg" alt="Optimize command output" width="80%" />
</p>

**`assetflow doctor`** — audit before you touch anything:

<p align="center">
  <img src="assets/screenshots/doctor.svg" alt="Doctor command output" width="80%" />
</p>

**`assetflow report`** — what changed since last time:

<p align="center">
  <img src="assets/screenshots/report.svg" alt="Report command output" width="80%" />
</p>

---

## How it works

<p align="center">
  <img src="assets/workflow.svg" alt="AssetFlow pipeline" width="100%" />
</p>

1. **Scan** — `fast-glob` walks the configured folders, ignores build output, and normalizes relative paths across Windows/macOS/Linux.
2. **Fingerprint** — each source gets a SHA-256 content hash. The cache is only trusted when the stored encoder+policy fingerprint matches the current one.
3. **Encode** — `sharp` applies EXIF rotation, resizes (no upscaling), then encodes each format to an in-memory buffer. Outputs that are not smaller are skipped.
4. **Write** — buffers are written next to the source with collision-safe names. `deleteOriginal` runs only after output sizes are re-verified with `stat`.
5. **Report** — metrics, remaining opportunities and warnings go to `assetflow-report.json` and `.assetflow/cache.json`; the graded health score is computed from the remaining potential savings.

<p align="center">
  <img src="assets/benchmark.svg" alt="Cold encode vs warm cache, generated from bench/results" width="85%" />
</p>

From `bench/results/2026-11-26.csv` — 9 synthetic fixtures (400×300, 1200×800, 2000×1500),
35 MB of source PNG, median of 3 cold runs, `sharp 0.33.5 / libvips 8.15.3` on win32/x64:

| Preset | Format | Reduction | Cold (median) | Warm (cached) | Skips | Peak RSS |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| 60 | webp | 96.5% | 1,190 ms | 65 ms | 9/9 | 159 MB |
| 60 | avif | 92.5% | 4,880 ms | 71 ms | 9/9 | 273 MB |
| 80 | webp | 96.0% | 1,230 ms | 66 ms | 9/9 | 273 MB |
| 80 | avif | 89.6% | 6,051 ms | 66 ms | 9/9 | 273 MB |
| 95 | webp | 94.7% | 1,222 ms | 63 ms | 9/9 | 273 MB |
| 95 | avif | 89.4% | 8,017 ms | 66 ms | 9/9 | 274 MB |

**Read the numbers for what they are.** The corpus is synthetic (noise, gradients, flats), which
is why 96% reduction looks spectacular — real photography lands far lower. Two findings do carry
over: **AVIF costs 4–6× more cold encode time than WebP for 2–4 fewer points of size**, and the
**warm path is ~18× faster than cold** because the cache verifies and skips instead of re-encoding.

Reproduce it in one command; anything not in that CSV does not belong in this README:

```bash
npm run bench     # writes bench/results/<date>.csv
npm run assets    # redraws the panel above from that CSV
```

The older figures in [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) (251 images, one machine,
one morning) remain **historical and not reproducible** — do not size decisions on them.

---

## Framework support

AssetFlow works on files, not on a framework API, so it supports any repo layout. It additionally detects **Next.js**, **Vite**, **Astro**, **React** and **Vue** to pick sensible defaults and to keep build output (`.next/`, `dist/`, `build/`) out of the scan. There are no plugins, loaders or config contracts to maintain.

---

## Development

```bash
git clone https://github.com/riishcodes/assetflow-cli.git
cd assetflow-cli
npm ci
npm run lint     # tsc --noEmit
npm test         # vitest: 78 tests across 11 suites
npm run test:coverage   # enforced ratchet (coverage floor lives in vitest.config.ts)
npm run assets          # regenerate the README screenshots from real CLI runs
npm run build    # tsc → dist/
node dist/index.js doctor
```

Layout: `src/cli.ts` (command wiring) · `src/core/` (scanner, naming, fsx, optimizer, cache, fingerprint, doctor engine, watcher, git diff) · `src/config/` (zod schema + loader) · `src/utils/` (logger, metrics, report exporter, version). 7 runtime dependencies; the terminal renderer is plain text so CI logs stay stable. The safety invariants live in `src/core/optimizer.ts` and are pinned by `src/tests/safety.test.ts`; the release contract is pinned by `src/tests/release.test.ts`.

---

## Roadmap

Shipped in `1.2.1` and before: safe deletes, collision-safe names, EXIF rotation, policy-aware cache, `--config`, correct `--version`, provenance releases.

Planned, in priority order (none of it is available yet — the README will change when it lands):

| Next | Why it matters |
| :--- | :--- |
| Read-only default (`audit`) + `fix` | First contact must not write files; `fix` is the explicit write command |
| Transaction journal + `restore` | Makes every write undoable with one command — the trust feature |
| `init` ratchet + `check` budget gate | Freeze today's weight, fail a PR that makes it bigger, no cleanup project required |
| GitHub Action + PR comment + baseline delta | The gate is seen by people who never run a CLI |
| `explain <file>` | A per-image ledger: policy, encoder, cache decision, outputs, quality |
| `assetflow.lock.json` | Deterministic, reviewable record of what was encoded and with which encoder |
| Chore bundle (references, dimensions, `srcset`, LQIP, hygiene, media budgets) | The rest of the image chores, check-only or opt-in |

---

## FAQ

**Does it modify my originals?**
Not unless you set `"deleteOriginal": true`, and even then only after a verified output exists. The default keeps `hero.png` and adds `hero.webp`.

**How does caching work?**
A SHA-256 of each source plus a fingerprint of the tool version, encoder build and encoding policy. Matching hash *and* matching fingerprint *and* existing outputs means `skipped (unchanged)`.

**Will it ever make an image bigger?**
No. Each encode happens in memory first; if the result is not smaller than the source, the output is skipped.

**Can I keep EXIF/GPS data?**
Yes, with `"keepMetadata": true`. The default strips it, which is both smaller and safer for photos taken on phones.

**Does it work in CI?**
Yes. Animations disable automatically under `CI`, `NO_COLOR` or `TERM=dumb`, and `--dry-run` gives you a savings estimate without touching the tree. A dedicated PR gate is on the roadmap.

**Why not just use a build plugin or a CDN?**
Because your images live in git. A plugin adds a config contract and an output tree per framework; a CDN adds an account and a bill. AssetFlow's output is a file your existing markup already points at, and the undo is a `git checkout`.

**Is it stable?**
It is pre-1.3 with a small test suite that specifically pins the data-loss paths. Read [CHANGELOG.md](CHANGELOG.md) before upgrading, and pin a version in CI.

---

## Contributing

Issues and PRs welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md); every change must keep `npm run lint && npm test && npm run build` green, and any change to file-writing behaviour needs a regression test.

- Security policy: [SECURITY.md](SECURITY.md) · [threat model](docs/threat-model.md)
- Troubleshooting: [docs/troubleshooting.md](docs/troubleshooting.md)
- Why the code looks like this: [decision records](docs/adr/README.md)
- Support and commercial help: [SUPPORT.md](SUPPORT.md)
- Trademark and branding: [TRADEMARK.md](TRADEMARK.md)
- Third-party licenses: [NOTICE](NOTICE) (sharp is Apache-2.0)

---

## License

[AssetFlow Community License v1.0](LICENSE) © AssetFlow. All rights reserved.

- **Personal and non-commercial use** — permitted, free, no account and no seat limit.
- **Commercial use** (company or for-profit work, agency client work, paid products,
  build pipelines for a business) — requires a separate agreement, described in
  [COMMERCIAL_LICENSE.md](COMMERCIAL_LICENSE.md).
- **Modification and redistribution** — as permitted by the license text; a fork must
  keep the license and must not use the AssetFlow name or branding (see
  [TRADEMARK.md](TRADEMARK.md)).
- **Third-party components** — [NOTICE](NOTICE) lists every dependency and its license
  (sharp is Apache-2.0, which is unaffected by the license of this project).
- **History** — version `1.0.1` on npm was published under MIT on 2026-06-23. Published
  versions keep the license they shipped with; from `1.3.0` onward the package ships
  the Community License.
- **Support** — optional and separate from the license: [SUPPORT.md](SUPPORT.md).
- **Security policy** — [SECURITY.md](SECURITY.md).

Contributions are accepted on the terms in [CONTRIBUTING.md](CONTRIBUTING.md).
