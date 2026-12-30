# ASCESA specification 1.0

ASCESA is a self-run, configuration-based assessment of the exposure of the AI agents on a computer: inventory, technical findings, deviations on common controls (with the ISO/IEC 42001 gap analysis), risks assessed following the ISO 31000 process, indicators on the norms, and the comparison between what the respondent knows and what the scan sees. This folder is the specification: whoever follows it can write a different implementation and check it with the conformance suite.

| Document | Content |
|---|---|
| [rules.md](rules.md) | Normative text of the rules: condition, evidence required, severity, reductions, exceptions, rationale, sources. Generated from `rules/rules.yaml`. |
| [method.md](method.md) | Risk (likelihood, impact, level, threshold), report level, knowledge index, remediation plan: formulas, expected properties, worked examples. |
| [levels.md](levels.md) | Reference levels: known configurations with the level the report must give, and why. Generated from `spec/levels.yaml`, checked from the file to the level. |
| [formats.md](formats.md) | The files and their schemas, the complete export, fingerprints and signatures. |
| [limits.md](limits.md) | Threat model, assurance level, what the tool can and cannot state. |
| [out-of-scope-1.0.md](out-of-scope-1.0.md) | What stays out of 1.0, and why. |
| [../conformance/](../conformance/README.md) | Conformance suite: synthetic cases with their intent and expected result. |

Terms: the single glossary is in `src/report/glossary.ts` and appears in the report. The keywords "must", "must not" and "may" have their usual meaning in specifications.

## Components and versions

Each component has its own version, written in the report and in `assessment.json`:

| Component | Where | Current version |
|---|---|---|
| Specification | `spec/` | 1.0 |
| Engine | `src/engine/engine.ts` (`ENGINE_VERSION`) | 0.21.0 |
| Rules | `rules/rules.yaml` | 0.19.0 |
| Catalog | `catalog/` (one entry per file, with status, source and review date) | per entry |
| Common controls and norms | `controls/` | 0.6.0 |
| Questions | `questions/triggers.yaml` | 0.3.0 |
| Report | `src/report/render.ts` (`REPORT_VERSION`) | 0.29.0 |
| File schemas | `schemas/` | 1.4.0 (assessment 1.8.0, snapshot 0.3.0, catalog entry 0.3.0, rules 0.4.0, cloud 1.0.0) |

### Versioning policy

Semantic versioning for each component:

- **Major**: a different result for the same inputs because of a choice of method (a rule that changes its condition, a risk weight, a formula), or a file field removed or changed in meaning. It requires a changelog entry with the reason and an update of the conformance suite.
- **Minor**: something added that does not change existing results (a new rule, a new optional field, a catalog entry).
- **Patch**: a defect fixed. If it changes a result, the case that shows it enters the conformance suite as a regression test.

Versions 0.x may still change at every minor; version 1.0 of each component fixes compatibility. Files written by earlier versions of the schemas stay readable until the major version changes.

## How to cite

> Polizzi, A. ASCESA: an evidence-based exposure self-assessment for AI agents. Version 0.9.0, specification 1.0. https://github.com/benestasio2/Ascesa

For a result, also cite the SHA-256 fingerprints in `assessment.json` (`integrity`): they identify exactly the snapshot, catalog, rules and answers used. Data for reference managers in `CITATION.cff`.

## Contributing

Rules, catalog entries and conformance cases are proposed as described in `CONTRIBUTING.md`. Catalog, rules, controls, questions, schemas and specification are under the CC BY-SA 4.0 license; the code under Apache 2.0.
