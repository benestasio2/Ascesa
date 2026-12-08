# Conformance suite 1.0

Synthetic environments with their expected result, to check an implementation of ASCESA, including one written by others. Fictitious data. License CC BY-SA 4.0.

## Content

One folder per case in `cases/`:

| File | Content |
|---|---|
| `case.json` | The intent, written by hand: which rules must and must not fire, on which component, with which severity; the outcome of some controls; risks with likelihood, impact and level. Schema: `schemas/conformance-case.schema.json`. |
| `snapshot.json` | The environment. Schema: `schemas/snapshot.schema.json`. |
| `answers.json` | Questionnaire answers, when the case needs them (R4, R15, data of the spaces). |
| `advisories.json` | The vulnerability archive of the case (R16). The other cases are assessed **without** an archive. |
| `expected.json` | The result of the reference implementation: findings (rule, component, severity, base, confidence), causes per rule, outcome of every technical control, risks, level. Schema: `schemas/conformance-expected.schema.json`. |

Every rule has at least one positive case (it fires), one negative (it does not fire) and one borderline case (the condition changes for a detail: approval proved, tool denied, operating system, version equal to the last one affected…). The `rk-*` cases are the worked examples of `spec/method.md`.

## How to use it

1. Read the specification: `spec/rules.md` (conditions), `spec/method.md` (risk), `spec/formats.md` (files).
2. For each case: apply the answers to the snapshot, assess with the catalog (`catalog/`) and the rules (`rules/rules.yaml`, without the vulnerability archive of the package; with `advisories.json` when present).
3. **Conformance to the intent** (required): every requirement of `case.json` holds on your result.
4. **Conformance to the result** (full): your result, reduced to the fields of `expected.json`, matches it. Lists are compared as sets if your order differs.

`expected.json` declares the version of the rules and the fingerprint of the catalog it was computed with: with a different catalog or rules the result may change, the intent does not.

With the reference implementation: `npm run conformance` runs all the cases; `npm run conformance -- --write` rewrites them from `src/conformance/cases.ts` (review the diff before saving).

## Properties

Besides the cases, `src/conformance/properties.test.ts` checks on all the cases and on the public example: determinism (also when the order of the items changes), monotonicity (removing a capability does not increase findings or risks), remedies (every remedy declared as closing closes its cause; no remedy leaves the cause as it was), consistency between the numbers of the report and `assessment.json`, value bounds, "never passed for absence".

## Proposing a case

A new case describes an expected behaviour, not the current one: write `case.json` first, with the intent and the reason in the title, then add it to `src/conformance/cases.ts`. If the reference implementation does not meet it, that is a defect to fix (see `CONTRIBUTING.md`).
