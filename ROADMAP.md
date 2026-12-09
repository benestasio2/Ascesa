# Roadmap

No dates: ASCESA is a personal open source project. This is a direction, not a promise. What is covered today is in the [README](README.md#scope); what stays out is in [`spec/out-of-scope-1.0.md`](spec/out-of-scope-1.0.md). Proposals are welcome as issues ([`CONTRIBUTING.md`](CONTRIBUTING.md)).

## Next

- Deprecated tools and packages in the remediation plan.
- A confidence level for each risk in the risk register.
- New automatic checks: plain-text session transcripts under `~/.claude` reachable by other agents or synced folders, log retention (`cleanupPeriodDays`), the tamper-evident `audit.jsonl` of Claude Desktop agent sessions.
- Guided sessions with beta testers; unknown configuration keys in the anonymous contribution.
- Report in English.

## Backlog (later)

- Cloud components, by guided import (files the user exports, read offline): scheduled routines, connectors active in the account, sharing of Drive folders, visibility and collaborators of GitHub repositories.
- Linux, and macOS verified on real machines.
- Fixes from simulated pilot scenario 08: MCP files of projects without the app installed, broad command lists, credentials two levels deep.
- A plan aware of dependencies between changes.
- Tools that send data out, pre-approved in allow (for example `send_message`), assessed on their own.
