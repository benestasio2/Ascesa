# Engine v0.1

> **Design notes of November 2026, superseded.** Kept for the reasons behind early choices; some statements are no longer true. The reference is the specification in [`spec/`](../spec/) (method, rules, formats).

`src/engine/engine.ts`: snapshot + catalog + rules -> items -> capabilities -> agents and sub-agents -> graph -> taint -> findings. Pure and deterministic (no I/O, no clock), so the report can run the same code. Run: `npm run assess -- examples/mockup.snapshot.json [--json]`. Tests: `npm test` (golden file `tests/golden/mockup.result.json`, plus targeted cases).

Rules are in `rules/rules.yaml` (schema `schemas/rules.schema.json`); each names a check from a closed list in code. Finding ids: rule + hash of agent and path, stable across runs.

## Choices to review
1. **Configured counts as used.** The snapshot cannot tell what a task uses, so every configured tool counts. For this reason R4 (latent capability) is reported as not evaluated: it needs the questionnaire or the instructions.
2. **R2 is computed apart from R1.** An agent with its own untrusted input can also be reached through a shared store; both are reported, because removing the direct input leaves the indirect path open. In the mockup the ticket database contaminates Claude Desktop and Cursor in both directions.
3. **Grantees are untrusted.** A remote session or cloud routine with a grant on a folder is treated as a source of untrusted content: what it reads is not visible from the machine.
4. **Sub-agents** inherit the parent's tools unless their definition lists them, and receive the parent's contamination through delegation.
5. **R6 excludes the agent itself**: an agent writing its own instruction file is not reported (it would fire on any coding agent). A sub-agent whose file the parent can write is reported.
6. **R8 ignores the local user**: on a personal computer every client runs as the same user; the rule looks at web and service accounts.
7. **Per-action approval** = permission mode `ask` or `plan`, and no broad shell allow (`Bash`, `Bash(*)`). It lowers R1, R2 and R3 by one level; it never removes them.
8. **Hash for ids and repeatability**: FNV-1a 64, not a security hash; enough to make ids stable and detect a changed input.

## Not done yet
- Questionnaire answers (identities, repository visibility, connectors) are not read by the engine yet.
- The Acme fixture of the PoC is in the old inventory format; it becomes a snapshot fixture together with the collector.
- Compliance indicators and the report move over from the PoC (`engine/compliance.js`, `web/`) in the next steps.
