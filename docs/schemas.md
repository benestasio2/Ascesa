# Schemas v0 (draft for review)

> **Design notes of November 2026, superseded.** Kept for the reasons behind early choices; some statements are no longer true. The reference is the specification in [`spec/`](../spec/) (method, rules, formats).

Files: `schemas/snapshot.schema.json`, `schemas/catalog-entry.schema.json`, example `examples/mockup.snapshot.json`, catalog entries in `catalog/`. Check with `npm run validate` (schemas, plus references between sections, unique ids, ambiguous catalog matches).

## Snapshot: design choices
1. **Facts only.** The snapshot says what is configured. Trust, capabilities and risk are added by the engine from the catalog and the questionnaire, so the same snapshot can be re-assessed with a newer catalog.
2. **Client = main agent, with sub-agents.** Each client is an agent; agents built inside it (sub-agent files, skills that drive a task, roles defined in instructions) are listed under `agents` as its sub-nodes, with `origin` saying who built them (user, project, plugin, extension, managed). They inherit the client's tools unless their definition restricts them. Decided 2026-11-12.
3. **Privacy by construction.** No host or user name. Arguments of MCP servers are not kept, only their number and the ones that are local paths. Instruction files are not copied, only the folders they mention. Emails and account ids only as a salted sha-256 fingerprint: the salt is random, stays on the user's machine, and the snapshot carries only its `salt_id` (decided 2026-11-12).
4. **Configured is not enabled.** `sandbox.present` and `sandbox.enabled` are separate; `null` means "could not be determined".
5. **Account connectors** carry their evidence: `trace` (a local file shows they were connected once), `declared` (questionnaire), `observed` (seen live).
6. **Grants are first-class**: access a client gives to remote sessions, cloud routines or extensions, with the folders.
7. **Coverage is mandatory**: every place searched with its outcome, and what was not covered and why.
8. **Extensions**: optional plugins (cloud) add their own section under `extensions`.

## Catalog: design choices
1. One YAML file per entry, CC BY-SA 4.0, with a `reviewed` date.
2. Capabilities per entry and, when needed, per tool (reading mail is U+P, sending is E).
3. Configuration-dependent capabilities through a **closed list of predicates** evaluated by the engine (`sandbox-network-unrestricted`, `writes-shared-store`, …): no free expressions, so entries stay reviewable.
4. Fail-closed: no match, no guess; the item is reported as unclassified.
5. A is for irreversible actions (delete, trash, destructive queries, merges); editing a file is not A.

## Decided 2026-11-12
- **Repositories**: writing to GitHub counts as E. The questionnaire asks, for each remote found, whether the repository is public or private. The report keeps the evidence apart: "the agent can write to this repository (found); you told us it is private (declared)". A declared answer is never verified: the finding stays with status *to verify*, and the remediation asks the user to check the visibility on GitHub and mark it confirmed or not.
- **Built-in tools**: listed in the catalog per client kind, with the review date. ASCESA stays read-only and never starts a client to ask it. When the installed version is newer than the catalog review, the report says the list may be incomplete (coverage). Tools denied by the permission rules are removed.
- **Read-only by default.** A more invasive mode (starting clients or MCP servers to list their tools) may come later only as an explicit opt-in chosen by the user, never by default.
