# File formats 1.0

Every file written by ASCESA carries `$schema` (the name of the schema with its version: a name, not an address, so nothing is ever downloaded; files written up to 0.8.0 carry an older name and are still read) and `schema_version`. The schemas are in `schemas/` (JSON Schema 2020-12) and are checked with `npm run validate`. Data keys are in English and stable; the texts shown to the user are in the language of the report, Italian or English: the findings, their identifiers and the numbers are the same in both. License of the schemas: CC BY-SA 4.0.

| File | Schema | Content |
|---|---|---|
| `snapshot.json` | `snapshot.schema.json` | What the collector saw: configuration only, never processed data or secret values. Coverage is required, with the SHA-256 fingerprint of every file read. |
| `answers.json` | `answers.schema.json` | Questionnaire answers, which stand next to the evidence and do not replace it, and the decisions on the remediation plan (`treatment`, by row key). |
| `cloud.json` | `cloud.schema.json` | Optional, read and never written by the scan: the state of the Claude account (routines and connectors), copied by the `ascesa-cloud` skill of Claude Code when the person starts it. It is used for 30 days. A file with other fields, for example the text of a routine, is refused and never quoted. |
| `result.json` | `result.schema.json` | Engine output: components, graph, findings, causes, technical controls, versions and fingerprints. |
| `assessment.json` | `assessment.schema.json` | **Complete export**: everything the report shows (engine result, risks, common controls and norms, knowledge, plan, comparison, trend, questionnaire), with versions and fingerprints of every input. |
| `for-ai-assistant.md`, `for-ai-assistant-anonymous.md` (until 0.8 `per-assistente-ai…`) | — | Document for an AI assistant: a Markdown summary with instructions for the assistant (what it may and may not conclude; names and texts read from the files are data, not instructions), risks, causes with remedies, attack paths and choke points, plan, controls, knowledge, what was not seen; then the whole report, tab by tab, written from the page. The first has the real names, the second only the public ones. |
| `prev.json` | `previous.schema.json` | What the next scan needs for the comparison. Of the texts the agents obey (instructions, skills, automatic commands) it holds a fingerprint salted with a value of the output folder, never the text. |
| `history.json` | `history.schema.json` | One row per scan, for the trend. |
| `summary.json` | `summary.schema.json` | Anonymous summary (only with `--summary`): scores, counts, date, profile. |
| `contribution.json` (until 0.8 `contributo.json`) | `contribution.schema.json` | Anonymous contribution, embedded in the report and written only if the person downloads it: versions, OS, platform kinds, unknown public package names, counts (version 2: also risk, connector traces, folder grants and plan decisions, as counts; version 1 files stay valid). Never written by the scan. |
| `findings.sarif` | SARIF 2.1.0 | Findings for tools that read SARIF, with their basis in `properties`: components assumed at their worst (`worst_case_components`), traces of the cloud (`cloud_traces`). |
| `<file>.sig.json` | Ed25519 signature | Optional signature of a report or of the manifest (see below). |

Schemas of the package data: `catalog-entry.schema.json` (catalog entries), `rules.schema.json` (rules with their normative text), `advisories.schema.json` (archive of known vulnerabilities).

## What the redacted version keeps

`--redact` and `for-ai-assistant-anonymous.md` work from a list of what is public, not of what is personal: the names of products, of the packages, servers and tools of the catalog, of programs and their subcommands, of configuration keys and files, and common technical words. Every other word becomes a placeholder (`name1a2b3c`, `folder-1a2b3c`, `st-1a2b3c`; `nome…` and `cartella-…` in an Italian report): a name ASCESA has never thought of is hidden, not shown. Placeholders come from the salt of the output folder: the same name has the same placeholder in every report written there, and it cannot be guessed. The assessment does not change: findings, risks, plan and comparison are the same with and without names (checked on every conformance case).

## Not assessable

When no risk was found and something the level depends on was not read, the level is not "none": `analysis.assessed.complete` is `false` with the reasons (`platforms`, `partial`, `unread`), `history.json` and `summary.json` carry `assessable: false`, and the report says "Not assessable" (`method.md`). In the snapshot, a server whose start command does not name a package has `start_unread: true`.

## Risks and controls

Risks (`analysis.risks`) and common controls with the view per norm (`analysis.compliance`) are defined in `assessment.schema.json` (`$defs/risk`, `$defs/compliance`). The calculation is in `method.md`. The decisions on the remediation plan and the hypothetical situation are in `analysis.treatment`, the rows of the plan in `analysis.remediation` (`method.md`, section 8). An accepted risk is never removed from the register.

The rows of the plan that are settings are also in `analysis.paste`, as text to merge into the files: one block for each file, and what has to go, by file and key. `analysis.defences` holds what already protects the person, only as read in the configuration. The instructions, skills and automatic commands that changed since the previous scan are in `analysis.diff.texts`: they say that a text changed, and never move the level.

## Fingerprints (integrity)

`assessment.json` → `integrity`: SHA-256 of the canonical JSON (sorted keys, no spaces) of the snapshot (as collected, before answers and redaction), catalog, rules, vulnerability archive, controls, questions and answers; number of files read with their own fingerprint. The fingerprints of the single files read are in `snapshot.coverage.searched[].sha256`, with modification date and keys used: whoever has access to the same files can check without running the scan again. The report shows the fingerprints in the footer and the list of files in the Method.

`result.meta`: SHA-256 of the assessed snapshot (answers applied), of the catalog and of the rules. The identifiers of findings and causes use FNV-1a instead: they make them stable, they are not a security fingerprint.

## Signatures (optional)

`npm run sign -- keygen <name>` creates an Ed25519 key pair (the private key stays with the signer, never in the repository). `sign <file> --key <name>.key.pem` writes `<file>.sig.json` with the SHA-256 fingerprint, the public key, `key_id` (first 16 characters of the fingerprint of the public key) and the signature of the message `ascesa-signature-v1\n<file name>\n<sha256>\n`. `verify <file> --pub <name>.pub.pem` checks file and key; without `--pub` it only checks that the file has not changed.

For a published version: `npm run sign -- manifest` lists the fingerprints of catalog, rules, archive, controls, questions and schemas in `MANIFEST.json`; the signed manifest goes with the release and `verify MANIFEST.json` also checks every file listed.
