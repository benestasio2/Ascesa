# Contributing to ASCESA

Thank you for helping. Catalog, rules, controls, questions, schemas and specification are licensed CC BY-SA 4.0; code is Apache 2.0. By contributing you agree that your contribution is released under the license of the part you change.

Ground rules (non-negotiable): deterministic, offline, read-only; never a secret in a file, a test or a log; fictitious data only in fixtures and cases; no rule or heuristic tuned on one person's computer.

## Say that a result is wrong

A wrong finding, a missing one, a level that does not fit: open an [issue](https://github.com/benestasio2/Ascesa/issues/new/choose) with the form "Wrong or missing result". Issues are public: use made-up names, never a real report or a password. Each error confirmed becomes a fictitious case of the test suite. A security problem of ASCESA itself goes through [`SECURITY.md`](SECURITY.md) instead.

## Send an anonymous summary

The easiest way to help, no code needed. After a scan, open the report's **Contribute** tab: it shows an anonymous summary of the scan (versions, platform kinds, unknown public package names, coverage problems, findings per rule, questionnaire discrepancy counts, risks by level and confidence, connector traces against the answers, folder grants on missing folders, plan decisions per rule). It holds no names of folders, files, accounts, connectors or projects, no paths, no answers and no secrets: read it before sending. Then copy it, open a prefilled GitHub issue with it, or download it as `contributo.json`. The scan never writes it and ASCESA never sends it.

## Propose a catalog entry

A server, connector or tool that ASCESA reports as **unclassified** (R5) needs an entry.

1. One YAML file in `catalog/<kind>/`, schema `schemas/catalog-entry.schema.json`. Capabilities: U untrusted input, P private data, E egress, W writes a shared place, A irreversible actions; per tool when they differ.
2. `status`: `draft` when the capabilities are proposed and not yet checked on a source (a draft may be prepared with the help of a language model; the capabilities it assigns are used and their findings shown as not verified, while for a server or connector the capabilities it leaves out stay at the worst case until the entry is reviewed); `reviewed` when a person checked them: then `source` (document or code, with the version examined) and `reviewer` are required. `reviewed` is the date of the check: after 183 days the entry counts as not verified again until someone reviews it.
3. Configuration-dependent capabilities only through the closed list of predicates (`sandbox-network-unrestricted`, `writes-shared-store`, …).
   Every E says how data leaves, from the same source: `channels` on each tool group with E, and on the entry for the E of the entry level and of the conditions. `web` requests to any address (browsers, fetch, shell), `message` content delivered to people (email, SMS, chat, comments, invitations), `share` content made readable by others (permissions, public links, publishing). `npm run validate` fails on an E without channels.
4. `npm run validate` must pass; add a conformance case if the entry changes a known result.

To prepare a draft with a language model: save the documentation of the tool in a local file (and, if you have it, the list of its tools, one name per line), then

```
npm run catalog-draft -- prompt --package <name> --doc README.md [--tools tools.txt] --out prompt.md
npm run catalog-draft -- import --package <name> --doc README.md [--tools tools.txt] --answer answer.json --source-name "README of <name>" --source-version <version> [--write]
```

Give `prompt.md` to the model you use and save its answer in `answer.json`. `import` accepts the draft only if every capability rests on a quote found word for word in the documentation; it prints a review sheet, and with `--write` creates the file with `status: draft`. The model writes, it never decides: a person checks every capability, and every capability left out, before the entry becomes `reviewed`.

## Propose a rule, or a change to a rule

1. Open an issue with: the condition in one sentence, the evidence it needs in the configuration, severity, reductions, exceptions, rationale and source (as in `spec/rules.md`).
2. A new rule starts with `status: experimental` when its condition interprets free text or names: its findings are listed but do not set the level until the pilot study measures its precision.
3. Add at least three conformance cases to `src/conformance/cases.ts`: positive, negative and boundary, written as **intent** before running the engine.
4. Implement the check (closed list in `src/engine/engine.ts`), add the rule with its `spec` block to `rules/rules.yaml`, then `npm run spec-doc` and `npm run conformance -- --write`; review the diff of `expected.json`.
5. Changelog and version: a new rule is minor; a changed condition is major (see `spec/README.md`).

## Report a false positive or a false negative

Describe it with a **fictitious** environment that reproduces it (never your real files). It becomes a conformance case and a regression test before it is fixed.

## Checks before a pull request

```
npm run check && npm run validate && npm test && npm run conformance
```

If you add a folder or a file the program reads, also `npm run package-check`: it runs the program from the package as npm publishes it.

GitHub runs the same checks for every pull request on Windows, Linux and macOS, and opens the report page in a real browser (`.github/workflows/checks.yml`).

## Sign-off (DCO)

Every commit must carry a `Signed-off-by: Name <email>` line (`git commit -s`): with it you certify the
[Developer Certificate of Origin 1.1](https://developercertificate.org/), that is, that you have the right to submit
the contribution under the license of the part you change. Pull requests without sign-off are not merged.
