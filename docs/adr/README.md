# Decision records

Short, dated notes on decisions that are expensive to reverse. Each one records
what was chosen, **what was rejected and why**, and what the choice costs. The
rejected alternatives are the point: they are the part a future reader cannot
reconstruct from the code.

| # | Decision |
| :--- | :--- |
| [0001](0001-delete-guard-ordering.md) | Delete the source only after a verified, durable output |
| [0002](0002-collision-naming.md) | Suffix output names on collision, comparing filesystem identity |
| [0003](0003-cache-fingerprint.md) | Cache on tool + encoder + policy, and verify recorded output sizes |
| [0004](0004-colour-profile-policy.md) | Strip privacy metadata, keep the colour profile |
| [0005](0005-no-plugin-architecture.md) | A file-level CLI, not framework plugins |
| [0006](0006-exit-code-contract.md) | Exit 0/1/2/130 with greppable error codes |
| [0007](0007-license-stance.md) | Source-available under the Community License, not open source |
