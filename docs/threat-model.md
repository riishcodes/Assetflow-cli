# Threat model

AssetFlow runs with the user's full file permissions — there is no sandbox. It
reads images, writes files next to them, and can delete sources when asked. That
makes the filesystem *the* boundary, and every guarantee below is about keeping
writes inside it and reversible.

**Scope:** the CLI (`optimize`, `check`, `init`, `doctor`, `report`, `watch`).
**Out of scope:** the marketing site, npm's own infrastructure, and any future
hosted component (there is none).

## Assets

| Asset | Why it matters |
| :--- | :--- |
| Source images | Unrecoverable if deleted without a verified replacement |
| The git working tree | Stray modifications after a crash are mistaken for the user's work |
| Generated variants | A truncated `.webp` served to users is a silent quality failure |
| CI credentials | The PR gate runs inside a repository with tokens |
| User privacy | EXIF/GPS in published images discloses location |

## Threats and mitigations

| # | Threat | Vector | Mitigation | Status |
| ---: | :--- | :--- | :--- | :--- |
| T1 | Source deleted with no replacement | `deleteOriginal` after a skipped or failed encode | Delete is last, gated on every requested format, re-`stat`-verified, unlink wrapped; `kept original: <reason>` is printed (`ADR 0001`) | done |
| T2 | Silent overwrite of another image's output | Two sources producing one filename, including `Hero.png` vs `hero.jpg` on case-insensitive volumes | Case-folded, NFC-normalised collision key; suffix applied in both the cache check and the write path (`ADR 0002`) | done |
| T3 | Truncated output served as valid | Crash or full disk mid-write; cache trusts existence | Atomic write (tmp + `fsync` + `rename`); cache records output sizes and re-encodes on mismatch (`ADR 0003`) | done |
| T4 | Read/write/delete outside the project | Symlinked directory inside the repo pointing elsewhere | `followSymbolicLinks: false` plus a `realpath` containment check; refusals are reported | done |
| T5 | Stale output shipped after a config change | Cache keyed on source bytes only | Policy + encoder + tool fingerprint; any byte-affecting option invalidates (`ADR 0003`) | done |
| T6 | Colour shift on wide-gamut images | ICC profile stripped as "metadata" | Profile preserved by default; `srgb` conversion is explicit (`ADR 0004`) | done |
| T7 | Decompression bomb exhausts memory | A tiny file decoding to gigapixels | `sharp` pixel limit plus a bounded worker count; documented peak RSS in `bench/results/` | partial — no explicit `AF003` rejection yet |
| T8 | Path traversal via config | `directories: ["../../etc"]` | Scanner rejects paths resolving outside the root; config paths resolve against the project root | partial — a config-supplied root escaping upward is rejected by the scanner, not at parse time |
| T9 | Supply chain compromise | Malicious dependency or tarball | Pinned lockfile, `npm audit` in CI, `--provenance` publish, inspected 28-file tarball, `NOTICE` | done |
| T10 | Privacy leak through the tool itself | Tool uploads images or reports | No network calls in any command; no telemetry; verified by the absence of any HTTP client in `dependencies` | done |
| T11 | Concurrent runs corrupt the cache | Developer and `watch` daemon, or two CI jobs | `.assetflow/cache.lock` with stale reclaim; the second run skips the cache write and says so | done |
| T12 | Fork PR fails on comment permissions | `pull-requests: write` unavailable to forks | Comment step is skipped for forks; the budget check still runs and still fails the job | done |

## Explicit non-goals

- **Multi-tenant isolation.** This is a local CLI. Do not run it against untrusted
  repositories with `deleteOriginal: true` and expect the tool to defend you.
- **Untrusted config files.** `--config` is trusted. In CI, read it from the base
  branch, not from a pull request head.
- **Resource exhaustion by a hostile image.** A deliberately pathological input can
  still make an encode slow; there is no per-file timeout yet (see T7).

## Reporting

See [SECURITY.md](../SECURITY.md). Do not open a public issue for a
data-loss or containment defect.
