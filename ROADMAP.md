# Roadmap

No dates: ASCESA is a personal open source project. This is a direction, not a promise. What is covered today is in the [README](README.md#scope); what stays out is in [`spec/out-of-scope-1.0.md`](spec/out-of-scope-1.0.md). Proposals are welcome as issues ([`CONTRIBUTING.md`](CONTRIBUTING.md)).

## Plan: catalog and coverage

The catalog is where ASCESA's knowledge lives: the more reliable, fresh, complete and precise it is, the more the report
is worth. Decisions taken on 2026-12-11:

- **Language models may help write the catalog, never judge.** A developer script drafts an entry from the documentation
  or the tool list of a package; a person reviews it before it becomes `reviewed`. The scan uses only the YAML files.
- **Unknown components: worst case, said so.** A component not in the catalog gets the worst plausible capabilities,
  marked as deduced, and the report says that the risk shown is the worst case: a local server runs with the user's
  permissions (U, P, E, W, A); a remote server is at least U and E. Revised the same day: these risks are listed with
  their level and the label "componente sconosciuto", but do not set the level of the report; next to the level the
  report says how many components are unknown and what the level would be in the worst case. No false alarm in the
  level, no unknown left unseen.
- **Separate catalog after 1.0.** Versioned on its own, updated with an explicit command, published as a dataset.

Phases, in order:

| Phase | Content | Status |
|---|---|---|
| A. Foundations | catalog entries with status, source, version examined and review expiry; rules stable or experimental (experimental ones do not set the level) | done (unreleased); all 63 entries reviewed (`docs/revisione-catalogo.md`) |
| B. Unknown components | worst case deduced for components not in the catalog; known malicious packages and vulnerabilities checked for every package in the configuration, not only those in the catalog | done (unreleased): worst case, known malicious packages for every package; vulnerabilities stay limited to the catalog packages (offline) |
| C. Transparency | coverage of the ten OWASP Agentic categories with the basis of each (detected, deduced, declared, not covered); changes between scans split between "your environment changed" and "the catalog changed" | |
| D. New checks | hidden characters and text in instruction files and skills; shell commands in hooks and in fields that run commands; component changes between scans (package, version, command, address). All start experimental; only the outcome is kept, never the text | |
| In parallel | draft script with a language model; growth towards the 100-150 most used servers, from anonymous contributions and the pilot; share of classified servers in the pilot as the measure | |

## Next

- Severity of a finding and level of its risk side by side: the list of findings shows the severity of the rule (the direct trifecta stays "alta" with approval of every action) while the risk, which sets the level of the report, can be medium. Show them so that a reader who is not technical does not take them for a contradiction, for example the risk level next to the finding and the severity explained as "how serious the combination is in itself".
- Network sandbox and local MCP servers: the Claude Code sandbox restricts the shell, not the MCP servers, which run as their own processes. Check whether the "restricted network" point should still lower the likelihood when the egress comes from a local server.
- Permission settings of Codex and VS Code: `approval_policy` untrusted is retired and on-failure deprecated in Codex; VS Code has new permission levels (Allow all, `chat.defaultConfiguration`) and terminal sandbox settings (`chat.agent.sandbox.enabled`, network allowed by default). Align the collector.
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
- Known read-only and scope flags of MCP servers (for example `--read-only` and `--toolsets` of the GitHub server, `read_only=true` of Supabase, the Read only option of Azure, the `/mcp/readonly` address of Linear): keep only that the flag is there, never the other arguments, and let a catalog condition remove the capabilities it turns off.
