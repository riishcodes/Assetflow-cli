# 0006 — Exit 0/1/2/130 with greppable error codes

**Date:** 2026-11-26 · **Status:** accepted · **Code:** `src/core/errors.ts`, `src/cli.ts`

## Context

Five call sites did `process.exit(1)` for everything, and errors were prose. A CI
job could not distinguish "the budget was exceeded" (a result) from "the config
was invalid" (a failure), and could not match on anything stable.

## Decision

| Exit | Meaning |
| ---: | :--- |
| 0 | success, nothing to report |
| 1 | findings at or above `--fail-on` |
| 2 | tool error: bad config, unreadable input, unsupported environment |
| 130 | interrupted (SIGINT) after a graceful stop |

Known failures throw `AssetFlowError` with a code (`AF001`–`AF010`), a message
naming the file, and a one-line **hint**. Unknown exceptions exit 2 with the stack
suppressed. `--json` carries the same information as `ok` / `exitCode`.

## Alternatives rejected

- **Exit 1 for everything.** Forces CI to parse stdout text to tell a real
  over-budget failure from a typo in a config file.
- **An exit code per rule** (`10` = total budget, `11` = file budget). Turns the
  exit status into an enum that grows with every rule; the JSON envelope already
  identifies the rule.
- **Throw for findings too.** Findings are not errors; they are the product
  working.

## Consequences

- Adding a rule means adding an error code, not a new exit status.
- The four codes are asserted end-to-end with `execa`; the SIGINT path is covered
  on Linux/macOS CI because Windows cannot deliver signals to a native child.
