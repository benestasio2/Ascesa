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
- **Remediation plan: only changes the engine can simulate** (2026-12-12). No suggested mitigations with an effect not
  computed: where the only measurable change is removing a tool, the plan says so. Mitigations become plan steps only
  once they can be simulated and read back by the next scan.
- **Decided on 2026-12-12.** Codex `on-request` (and `granular`) stays "no approval of each action", also with the
  sandbox on: commands in the sandbox run without asking. The always-on protections of the Claude Desktop browser
  (confirmation before downloads, password and card fields left out of screenshots) do not lower the risk: the app
  version is not known. The site lists of the Claude Desktop browser are deferred (backlog). Published examples are
  regenerated at the release.
- **Draft entries** (2026-12-12): what a draft assigns counts, since it rests on quotes checked word for word; what it
  leaves out is not believed until a person reviews the entry, so for a server or connector those capabilities stay at
  the worst case.
- **Separate catalog after 1.0.** Versioned on its own, updated with an explicit command, published as a dataset.

Phases, in order:

| Phase | Content | Status |
|---|---|---|
| A. Foundations | catalog entries with status, source, version examined and review expiry; rules stable or experimental (experimental ones do not set the level) | done in 0.4.0; all 63 entries reviewed (`docs/revisione-catalogo.md`) |
| B. Unknown components | worst case deduced for components not in the catalog; known malicious packages and vulnerabilities checked for every package in the configuration, not only those in the catalog | done in 0.4.0: worst case, known malicious packages for every package; vulnerabilities stay limited to the catalog packages (offline) |
| C. Transparency | coverage of the ten OWASP Agentic categories with the basis of each (detected, deduced, declared, not covered); changes between scans split between "your environment changed" and "the catalog changed" | done in 0.4.0: basis under each category, origin of each change (`spec/method.md`, section 9) |
| D. New checks | hidden characters and text in instruction files and skills; shell commands in hooks and in fields that run commands; component changes between scans (package, version, command, address). All start experimental; only the outcome is kept, never the text | done in 0.4.0: R26 hidden text, R27 automatic commands that reach the network, servers changed between scans |
| In parallel | draft script with a language model; growth towards the 100-150 most used servers, from anonymous contributions and the pilot; share of classified servers in the pilot as the measure | draft script done in 0.5.0 (`npm run catalog-draft`, offline, quotes checked word for word); growth to do |

## Next

- **0.7, reliable results** (decided 2026-12-29): a level that never goes down when a permission is widened, checked on a table of reference configurations; "not assessable" instead of green when nothing or too little was read; every common way of starting a server understood, or declared as not evaluated; the instruction files not read today; names of people, servers and companies replaced in the redacted report; checks on every push; a faster scan.
- **0.8, a report that reads at first glance**: level, three actions, then the numbers; one wording for approval; every question with an effect on the result; documents and numbers aligned.
- **`ascesa-cloud` skill** (after 0.7, decided 2026-12-14, replaces the guided import of exported files): a Claude Code skill, published in this repository, that collects the cloud state with the official tools of Claude (routines with `RemoteTrigger`, the account connectors active in the session, cloud sessions with `ListAgents` when available) and writes their output, unjudged, to a `cloud.json` of fixed format. The engine reads it offline: what the cloud confirms is certain, what only local files show is a dated trace, what disappears from the cloud is remediated at the next scan. Without `cloud.json`, cloud items seen in local files are traces (to be confirmed, not setting the level) with the date of the file. Known gap: no official tool says whether a remote session with access to local folders is still active; the report says it cannot be verified from the computer.
- Graph in the report, phase 7: pilot validation. Phases 1-6 done in 0.5.0 (paths and choke points as data; graph panel with paths and simulated choke points (the preview in Sintesi was removed in 0.5.3); plan, risks and causes linked to the graph; accessibility, print, routing of long lines; credentials, shared accounts and unattended agents in the graph).
- VS Code: the names of the other permission levels in `chat.defaultConfiguration` (only `assisted` is documented by name) and the agent sandbox settings (`chat.agent.sandbox.enabled`, network allowed by default): read them once documented. Codex approval and VS Code `assisted` are aligned (collector 0.10.5).
- Deprecated tools and packages in the remediation plan.
- Guided sessions with beta testers; unknown configuration keys in the anonymous contribution.
- Report in English.

## Backlog (later)

- Scope flags of MCP servers beyond read-only (`--toolsets` of the GitHub server, the Read only option of Azure, the `/mcp/readonly` address of Linear): keep only the flag, and let catalog conditions remove what it turns off.

- Site lists of the Claude Desktop built-in browser (`builtinBrowserDefaultDomainPolicy`, `builtinBrowserAllowedDomains`,
  `builtinBrowserBlockedDomains`, `coworkEgressAllowedHosts`): set only in managed installations (policy, registry or
  `Claude-3p` configuration), so deferred until the audience includes them.
- Linux, and macOS verified on real machines.
- Fixes from simulated pilot scenario 08: MCP files of projects without the app installed, broad command lists, credentials two levels deep.
- A plan aware of dependencies between changes.
- `audit.jsonl` of Claude Desktop agent sessions as a compensating control: set aside on 2026-12-14. Its format is not
  documented by Anthropic, its integrity (an HMAC chain) is not confirmed by any source, and the session folders were
  moved and changed in 2026. ASCESA reads only official formats: resume when the format is documented.

Done in 0.6.1: no text of the configuration copied as it is (credentials inside rules and commands); separate exits in the
graph (web, messages to people, sharing and publishing), from a `channels` field of the catalog.

Done in 0.6.0 (removed from Next): a confidence level for each risk in the register; Claude Code transcripts reachable
by other agents or in synced folders, and their retention (R28-R30).
