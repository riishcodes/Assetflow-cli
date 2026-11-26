# Troubleshooting

The ten failures people actually hit, in the order they hit them. Every entry
names the exit code and the fix.

---

## 1. `AF002 CONFIG_NOT_FOUND` — `--config` path does not exist

```
AF002 CONFIG_NOT_FOUND — Configuration file not found: /repo/custom.json
  hint: Check the --config path, or run `assetflow init` to create assetflow.config.json.
```

Relative paths resolve against the project root, not your shell's cwd. Confirm with
`ls <project>/custom.json`. A missing explicit file is never silently replaced by
defaults — that is deliberate.

---

## 2. `AF001 CONFIG_INVALID` — a key is wrong

The message names the resolved file; the hint points at the schema. The usual
culprits: `quality: 500` (max 100), `format: "jpg"` (only `webp`, `avif`, `both`),
`budgets.maxFileBytes: 0` (must be positive).

---

## 3. `check` exits 1 with "over the budget"

That is the gate working. Two legitimate responses:

```bash
npx assetflow-cli@latest optimize          # make it smaller
```

or waive it, visibly, in the config:

```json
{ "budgets": { "ignore": ["public/vendor/"] } }
```

Do not raise `budgets.totalBytes` to make a single PR pass — that silently
loosens the gate for everyone else. Re-freeze only when the repository genuinely
changed size on purpose: `assetflow init --force`.

---

## 4. "Skipped N path(s) outside the project root"

A symlink inside the scanned folders resolves outside the repository. It is
refused on purpose (`ADR 0002`-adjacent containment rule). Either move the assets
inside the repository, or point `directories` at the real location.

Note that symlinked **directories** are not traversed at all, so they produce no
message — the refusal only shows up for a linked file.

---

## 5. A `.webp` is served but looks broken

Symptom of the old failure mode: a truncated output from a crash. Fixed in 1.3.0 —
the cache now records the size it wrote and re-encodes when the file on disk does
not match. If you still see it, delete `.assetflow/cache.json` and re-run; if it
returns, the disk is failing.

---

## 6. "skipped (unchanged)" but the file is not what you expected

Same policy + same source + same encoder + verified outputs = skip. If you *know*
the config changed, check that the option you changed affects bytes: `quality`,
`format`, `preset`, `responsive`, `sizes`, `keepMetadata` and `colorProfile` do;
`deleteOriginal`, `directories`, `ignore` and `watch` do not, and are deliberately
excluded from the policy hash (`ADR 0003`). `--force` bypasses the cache entirely.

---

## 7. Colours look different after optimizing

An embedded ICC profile was stripped by an older version. From 1.3.0 the profile
is preserved by default; `builds` with `colorProfile: "srgb"` convert wide-gamut
images to sRGB explicitly (`ADR 0004`). Re-run with `--force` to rewrite existing
outputs.

---

## 8. `hero.webp` overwrote another image

That was the pre-1.3.0 collision bug, including the case-insensitive variant
(`Hero.png` + `hero.jpg`). Current versions write `hero-png.webp` and
`hero-jpg.webp` and print the rename. Lone sources keep the legacy name, so old
markup still works.

---

## 9. `npm test` fails with "Cannot find module ... dist/index.js"

The end-to-end suites spawn the built CLI. Run `npm run build` first — or just
`npm test`, which now builds via `pretest`. If you are wiring your own CI, build
before testing.

---

## 10. The PR gate comment never appears

- **Fork pull request?** Commenting needs `pull-requests: write`, which forks do
  not get. The budget check still runs and still fails the job.
- **Missing permissions?** The workflow needs `contents: read` and
  `pull-requests: write`; check the workflow file was not edited.
- **Never ran?** The job only triggers on `pull_request` against `main`.
- **Published version missing?** `npx assetflow-cli@latest` must exist on npm; the
  action does not read your working tree.

---

## Still stuck

Open an issue with four things: `assetflow doctor --json`, your
`assetflow.config.json`, `node --version`, and your OS. For a data-loss or
containment defect, follow [SECURITY.md](../SECURITY.md) instead of opening a
public issue.
