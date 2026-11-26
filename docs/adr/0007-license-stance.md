# 0007 — Source-available under the Community License, not open source

**Date:** 2026-11-26 · **Status:** accepted · **Files:** `LICENSE`, `COMMERCIAL_LICENSE.md`, `package.json`

## Context

The repository briefly described itself as MIT (commit `3c4b2f9`), which was
wrong: no relicensing ever happened, and it contradicted the terms the project
actually ships. Meanwhile `package.json` must carry a truthful licence field, the
SPDX headers must not claim a licence the project does not use, and the README
must not invite commercial use that the licence forbids.

## Decision

- Code and docs are under the **AssetFlow Community License v1.0**: personal and
  non-commercial use, commercial use by separate agreement.
- `package.json` declares `SEE LICENSE IN LICENSE`; the tarball ships `LICENSE`,
  `COMMERCIAL_LICENSE.md`, `NOTICE` and `SUPPORT.md`, so the terms travel with
  the code.
- Source headers use `SPDX-License-Identifier: LicenseRef-AssetFlow-Community-1.0`
  — a custom SPDX reference, because no standard identifier describes this licence.
- npm `1.0.1` was published under MIT and keeps that licence permanently; the
  change of terms applies from the next published version.

## Alternatives rejected

- **Stay MIT.** Simplest and most popular, but it is a permanent grant of
  commercial rights that cannot be withdrawn for versions already published.
- **Delete the licence files.** Leaves users with no terms at all, which is worse
  than restrictive terms — `SEE LICENSE IN LICENSE` would point nowhere.
- **Rewrite history to remove the MIT commit.** That commit is public; rewriting
  it damages trust and breaks anyone who has fetched it. A revert documents the
  mistake instead.

## Consequences

- The project cannot be described as open source, and the README says so explicitly.
- A regression test fails if `LICENSE` ever reads as MIT again.
- Commercial adoption now requires a conversation, which is a deliberate — and
  potentially costly — trade.
