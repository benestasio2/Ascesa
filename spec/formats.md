# File formats 1.0

Every file written by ASCESA carries `$schema` (the address of the schema with its version) and `schema_version`. The schemas are in `schemas/` (JSON Schema 2020-12) and are checked with `npm run validate`. Data keys are in English and stable; the texts shown to the user are in Italian. License of the schemas: CC BY-SA 4.0.

| File | Schema | Content |
|---|---|---|
| `snapshot.json` | `snapshot.schema.json` | What the collector saw: configuration only, never processed data or secret values. Coverage is required, with the SHA-256 fingerprint of every file read. |
| `answers.json` | `answers.schema.json` | Questionnaire answers, which stand next to the evidence and do not replace it, and the decisions on the remediation plan (`treatment`, by row key). |
| `result.json` | `result.schema.json` | Engine output: components, graph, findings, causes, technical controls, versions and fingerprints. |
| `assessment.json` | `assessment.schema.json` | **Complete export**: everything the report shows (engine result, risks, common controls and norms, knowledge, plan, comparison, trend, questionnaire), with versions and fingerprints of every input. |
| `per-assistente-ai.md` | — | Document for an AI assistant: a Markdown summary, always redacted, with instructions for the assistant (what it may and may not conclude), risks, causes with remedies, attack paths and choke points, plan, controls, knowledge, what was not seen; then the whole report, tab by tab, written from the page. |
| `prev.json` | `previous.schema.json` | What the next scan needs for the comparison. |
| `history.json` | `history.schema.json` | One row per scan, for the trend. |
| `summary.json` | `summary.schema.json` | Anonymous summary (only with `--summary`): scores, counts, date, profile. |
| `contributo.json` | `contribution.schema.json` | Anonymous contribution, embedded in the report and written only if the person downloads it: versions, OS, platform kinds, unknown public package names, counts (version 2: also risk, connector traces, folder grants and plan decisions, as counts; version 1 files stay valid). Never written by the scan. |
| `findings.sarif` | SARIF 2.1.0 | Findings for tools that read SARIF. |
| `<file>.sig.json` | Ed25519 signature | Optional signature of a report or of the manifest (see below). |

Schemas of the package data: `catalog-entry.schema.json` (catalog entries), `rules.schema.json` (rules with their normative text), `advisories.schema.json` (archive of known vulnerabilities).

## Risks and controls

Risks (`analysis.risks`) and common controls with the view per norm (`analysis.compliance`) are defined in `assessment.schema.json` (`$defs/risk`, `$defs/compliance`). The calculation is in `method.md`. The decisions on the remediation plan and the hypothetical situation are in `analysis.treatment`, the rows of the plan in `analysis.remediation` (`method.md`, section 8). An accepted risk is never removed from the register.

## Fingerprints (integrity)

`assessment.json` → `integrity`: SHA-256 of the canonical JSON (sorted keys, no spaces) of the snapshot (as collected, before answers and redaction), catalog, rules, vulnerability archive, controls, questions and answers; number of files read with their own fingerprint. The fingerprints of the single files read are in `snapshot.coverage.searched[].sha256`, with modification date and keys used: whoever has access to the same files can check without running the scan again. The report shows the fingerprints in the footer and the list of files in the Method.

`result.meta`: SHA-256 of the assessed snapshot (answers applied), of the catalog and of the rules. The identifiers of findings and causes use FNV-1a instead: they make them stable, they are not a security fingerprint.

## Signatures (optional)

`npm run sign -- keygen <name>` creates an Ed25519 key pair (the private key stays with the signer, never in the repository). `sign <file> --key <name>.key.pem` writes `<file>.sig.json` with the SHA-256 fingerprint, the public key, `key_id` (first 16 characters of the fingerprint of the public key) and the signature of the message `ascesa-signature-v1\n<file name>\n<sha256>\n`. `verify <file> --pub <name>.pub.pem` checks file and key; without `--pub` it only checks that the file has not changed.

For a published version: `npm run sign -- manifest` lists the fingerprints of catalog, rules, archive, controls, questions and schemas in `MANIFEST.json`; the signed manifest goes with the release and `verify MANIFEST.json` also checks every file listed.
