# Contributing to ASCESA

Thank you for helping. Catalog, rules, controls, questions, schemas and specification are licensed CC BY-SA 4.0; code is Apache 2.0. By contributing you agree that your contribution is released under the license of the part you change.

Ground rules (non-negotiable): deterministic, offline, read-only; never a secret in a file, a test or a log; fictitious data only in fixtures and cases; no rule or heuristic tuned on one person's computer.

## Send an anonymous summary

The easiest way to help, no code needed. After a scan, open the report's **About** tab: the section "Contribuisci a migliorare ASCESA" shows an anonymous summary of the scan (versions, platform kinds, unknown public package names, coverage problems, findings per rule, questionnaire discrepancy counts). It holds no names of folders, files, accounts or projects, no paths, no answers and no secrets: read it before sending. Then copy it, open a prefilled GitHub issue with it, or download it as `contributo.json`. The scan never writes it and ASCESA never sends it.

## Propose a catalog entry

A server, connector or tool that ASCESA reports as **unclassified** (R5) needs an entry.

1. One YAML file in `catalog/<kind>/`, schema `schemas/catalog-entry.schema.json`. Capabilities: U untrusted input, P private data, E egress, W writes a shared place, A irreversible actions; per tool when they differ.
2. `source`: where the capabilities come from (documentation, code, release) and `reviewed`: the date you checked. An entry without a source is shown as *capabilities not verified*.
3. Configuration-dependent capabilities only through the closed list of predicates (`sandbox-network-unrestricted`, `writes-shared-store`, …).
4. `npm run validate` must pass; add a conformance case if the entry changes a known result.

## Propose a rule, or a change to a rule

1. Open an issue with: the condition in one sentence, the evidence it needs in the configuration, severity, reductions, exceptions, rationale and source (as in `spec/rules.md`).
2. Add at least three conformance cases to `src/conformance/cases.ts`: positive, negative and boundary, written as **intent** before running the engine.
3. Implement the check (closed list in `src/engine/engine.ts`), add the rule with its `spec` block to `rules/rules.yaml`, then `npm run spec-doc` and `npm run conformance -- --write`; review the diff of `expected.json`.
4. Changelog and version: a new rule is minor; a changed condition is major (see `spec/README.md`).

## Report a false positive or a false negative

Describe it with a **fictitious** environment that reproduces it (never your real files). It becomes a conformance case and a regression test before it is fixed.

## Checks before a pull request

```
npm run check && npm run validate && npm test && npm run conformance
```

## Sign-off (DCO)

Every commit must carry a `Signed-off-by: Name <email>` line (`git commit -s`): with it you certify the
[Developer Certificate of Origin 1.1](https://developercertificate.org/), that is, that you have the right to submit
the contribution under the license of the part you change. Pull requests without sign-off are not merged.
