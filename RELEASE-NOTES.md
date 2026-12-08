# ASCESA 0.1.0: release notes

First public version of ASCESA, an evidence-based exposure self-assessment for AI agents. Draft until the release is tagged.

## What it does

One command reads how the AI agents on your computer are configured, works out what each one can do and writes a single HTML report: where a manipulated web page, email or file could make an agent leak your data, act on your behalf or rewrite the instructions of other agents. Read-only and offline: it starts nothing, changes nothing, sends nothing.

## In this version

- **Clients read**: Claude Code, Claude Desktop, VS Code, Cursor, Codex CLI and others listed in `docs/clients.md`: MCP servers, permissions, sandbox, hooks, plugins, extensions, instruction files, folder grants to cloud sessions.
- **Open catalog** of 61 tools, servers and connectors with their capabilities (untrusted input, private data, egress, shared writes, irreversible actions). A tool not in the catalog is reported as unclassified, never assumed safe.
- **24 rules**, among them the lethal trifecta (direct and through shared folders), instructions a contaminated agent can rewrite, reachable secrets, cloud credentials usable by agents, sandboxes configured but off, unpinned or vulnerable packages.
- **Report** in eight tabs for different readers: summary for whoever decides, current state with the graph of who reads and writes what, findings grouped by cause with evidence and remedy, risk register, controls and norms, knowledge, method and coverage.
- **What every finding rests on**: evidence read in the configuration, inference from the catalog, declared in the questionnaire, or not available from the computer. Severity and certainty are kept apart: a finding that rests on an inference keeps its severity, is marked "to be confirmed", and says what to check to confirm it.
- **Optional questionnaire**, built from what the scan found, at three levels (base, targeted, extended); every answer recomputes the report in the page.
- **Controls and norms**: 24 common controls, ISO/IEC 42001 as reference norm and ISO/IEC 27001 in full with gap analysis, indicators for GDPR, AI Act, DORA, NIS2, PCI DSS, OWASP Top 10 for Agentic Applications. A self-assessment for information only, not a conformity check or legal advice.
- **Plan**: remedies simulated by the same engine that computed the findings, and comparison with the previous scan (present again, new, gone).
- **Other outputs**: `assessment.json` with versions and SHA-256 of every input, SARIF 2.1.0, a redacted Markdown version to give to an AI assistant, optional anonymous summary for aggregation, optional Ed25519 signatures.
- **Specification and conformance**: rules in normative form, method with worked examples, threat model and limits, file formats (`spec/`); 82 synthetic conformance cases (`conformance/`).

## Component versions

| Component | Version |
|---|---|
| Engine | 0.14.1 |
| Rules | 0.12.0 |
| Controls | 0.4.0 |
| Collector | 0.10.0 |
| Report | 0.16.13 |
| Schemas (snapshot, assessment, files) | 1.0.0 |
| Specification | 1.0 |

## Known limits

- Windows is tested; macOS paths are in place but not verified on a real machine; Linux is not supported yet.
- Cloud components (scheduled routines, remote sessions, connectors of the web account) are not visible from the computer: the rules that need them stay "not evaluated" for those components unless the questionnaire declares them.
- It reads configuration, not behaviour: what agents actually do needs red teaming.
- The report is in Italian; data keys, schemas and rule texts are in English.

## Next

- Visibility of cloud components.
- A confidence level for each risk in the risk register.
- Remedies ordered by the number of paths they close.
- Risk acceptance that stays visible in later scans and lapses when the cause changes.

Full history of changes: `CHANGELOG.md`.
