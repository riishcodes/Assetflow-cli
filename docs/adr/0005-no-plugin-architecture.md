# 0005 — A file-level CLI, not framework plugins

**Date:** 2026-11-26 · **Status:** accepted · **Code:** the whole project

## Context

Every competitor in this space is a build plugin (`vite-imagetools`,
`astro:assets`, `next/image`) or a CDN. Plugins need a framework-specific
integration, produce output in a framework-specific tree, and inherit that
framework's asset pipeline. A team on static export, a Rails app, a Hugo site and
a monorepo would need four different answers.

## Decision

Operate on **files**, not on a framework API. The tool reads a folder, writes
optimised files next to the source, and knows nothing about the build. Framework
detection exists only to choose defaults and to avoid scanning `.next/` or `dist/`.

## Alternatives rejected

- **Plugins for Next/Vite/Astro/Webpack.** Each is a compatibility contract
  maintained forever, and each one narrows the audience to that framework.
- **A separate output tree** (`.assetflow/out/`). Cleaner in theory; requires every
  user to rewrite their markup, which is exactly the migration cost the product is
  supposed to remove.
- **A hosted transform service.** A bill, a privacy surface, and an offline
  guarantee that cannot be made.

## Consequences

- No framework-specific features (no import rewriting, no LQIP injected into
  components) — accepted deliberately.
- Works on any repository, including ones the authors have never seen, which is
  what makes the CI gate adoptable.
- The budget gate (`check`) is only possible because the tool can see the whole
  repository; a plugin could not enforce it.
