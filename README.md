# ASCESA

**A**gent **S**ecurity & **C**ompliance: **E**xposure **S**elf-**A**ssessment

An evidence-based exposure self-assessment for AI agents. ASCESA reads how the AI agents on your computer are configured (Claude Code, Claude Desktop, VS Code, Cursor and others), works out what each one can do, and shows where a manipulated web page, email or file could make an agent leak your data or act on your behalf.

It is read-only and offline: it starts nothing, changes nothing, sends nothing.

> Version 0.8 ([npm](https://www.npmjs.com/package/ascesa)). Windows is tested on a real computer; on macOS and Linux the tests run on GitHub with simulated homes, not yet on the computer of a person. Release notes: [`RELEASE-NOTES.md`](RELEASE-NOTES.md); full history: [`CHANGELOG.md`](CHANGELOG.md).

## What you get

A single HTML report, opened in your browser:

| Tab | For whom | What |
|---|---|---|
| Questionario | you | optional questions, built from what the scan found (base, targeted, extended level); every answer recomputes the report |
| Sintesi | whoever decides | three steps, without codes: how high the risk is, why and what is at stake; the first three things to do and the level after them; the numbers, with where the risks are |
| Piano di rimedio | you, whoever decides | the actions, opening with the ones that together lower the risk the most: changes simulated by the engine (mitigations first; removing a tool only when nothing else closes the cause) and the remedies of the other causes, each with what it closes and what you give up; for each one you mark remediated, accepted or not applicable, and see the risk left after your decisions (accepted risks stay listed) |
| Stato attuale | anyone | platforms and agents, the graph from where untrusted content enters to where data goes out (**Play** follows one agent), the attack paths and the choke points (one change, simulated, that closes several paths), the inventory |
| Rilievi | whoever fixes things | findings grouped by cause with path, evidence and remedy; every check run |
| Rischi | risk, GRC | the register: scenarios with likelihood, impact, level and how reliable it is, above or below your threshold; comparison with the previous scan (the method is in About) |
| Compliance | compliance | 24 common controls (deviations found, declarations), ISO/IEC 42001 (reference norm) and ISO/IEC 27001 in full, each with its gap analysis, indicators for GDPR, AI Act, DORA, NIS2, PCI DSS (not legal advice) |
| Conoscenza | you | what you knew against what the scan saw, and the trend |
| Contribuisci | anyone | thanks and the anonymous summary of the scan you can send to improve ASCESA (only in reports of a real scan) |
| About | anyone | method, what the report is not, the method of risk, the legend of rules, capabilities and graph symbols, what was not seen, coverage with the notes of the scan, the files read with their SHA-256, versions and fingerprints of the inputs |

The report is in Italian; data keys, schemas and rule texts are in English.

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer (`node -v` shows the version). In a terminal (PowerShell on Windows, Terminal on macOS):

```
npx ascesa
```

The report opens in your browser after a few seconds. Nothing is installed permanently and nothing on the computer is changed: to run it again, use the same command.

`npx` downloads the [npm package](https://www.npmjs.com/package/ascesa) and runs it; `npx ascesa@0.8.1` runs a given version. From 0.2.2 every version is built from this repository by a GitHub workflow, with a provenance statement that says so (`npm audit signatures` checks it), and goes public only after the maintainer approves it with two-factor authentication. From a clone: `npm install`, then `npm run scan`.

The report opens in your browser. Files are written to `./ascesa-report`:

| File | What |
|---|---|
| `report.html` | the report; a local file, it loads nothing from the network |
| `snapshot.json` | what was read, in a documented format (`schemas/snapshot.schema.json`); open it to see exactly what ASCESA kept |
| `per-assistente-ai.md` | the assessment in Markdown, written to be given to an AI assistant ("is this fine? what do I do first?"): it tells the assistant what it may and may not conclude, summarises, then holds the whole report tab by tab. It has the real names of folders and projects; `per-assistente-ai-anonimo.md` replaces them with placeholders |
| `assessment.json` | everything the report shows, with versions and SHA-256 fingerprints of every input (`schemas/assessment.schema.json`) |
| `result.json` | the result of the engine (`schemas/result.schema.json`) |
| `findings.sarif` | the findings in SARIF 2.1.0, for other tools |
| `summary.json` | only with `--summary`: an anonymous summary (scores, counts, dates, profile; no names or paths) that `ascesa aggregate` joins with others |
| `answers.json` | your questionnaire answers and your decisions on the remediation plan: download them from the report and run the scan again, it takes the newest `answers.json` that a report of this folder saved in your downloads folder and copies it here (or pass `--answers <file>`) |
| `prev.json`, `history.json` | causes, risks and knowledge of the last scan, and one line per scan: the next report shows what is present again, new or gone, and the trend |

These files describe your computer: which agents you use, with which permissions, on which folders. The folder has a `.gitignore` so that it stays out of repositories; look inside a file before you share it.

Options: `--out <folder>`, `--no-open`, `--redact` (in `report.html`, `assessment.json` and `findings.sarif` every name chosen by you or by your company, such as folders, repositories, accounts, agents, servers and addresses, becomes a stable placeholder; only the names that are the same for everybody stay. The other files of the folder keep the real names). `npx ascesa report <snapshot.json> [<out.html>]` builds a report from a saved snapshot, with `--answers`, `--prev`, `--history` and `--redact`. `--help` for the rest.

## What it reads, and what it never keeps

It reads the configuration files of the agent clients it knows (MCP servers, permissions, sandbox, hooks, plugins, extensions, instruction files such as `CLAUDE.md`, folder grants to cloud sessions) and the project folders those clients list. It never walks the whole disk.

| Never kept | Kept instead |
|---|---|
| values of tokens, keys, passwords | their names and where they are |
| arguments of commands | the program name and the script it runs |
| text of permission rules | the program, its subcommand, the names of the options, hosts, paths and wildcards; the rest is `…` |
| contents of files and instructions | the folders they point to |
| email addresses, account ids | a fingerprint salted with a random value kept in the output folder (`.salt`) |
| your user name, computer name | paths start with `~` |

ASCESA writes only in its output folder; the rest of the computer is only read. The report page stores nothing in the browser: questionnaire answers are kept only if you download them.

## How it decides

- **Capabilities** of every tool come from an open catalog (`catalog/`, one YAML file per tool): untrusted input (U), private data (P), egress (E), writes to a shared place (W), irreversible actions (A). Anything not in the catalog is reported as unclassified, never assumed safe.
- **Rules** (`rules/rules.yaml`) look for the lethal trifecta (U + P + E on one agent, directly or through a shared folder), instructions that a contaminated agent can rewrite, reachable secrets, folders open to cloud sessions, sandboxes configured but disabled, and more.
- **Deterministic**: the same snapshot with the same catalog and rules always gives the same result. No AI is used to detect or judge.
- **Coverage is explicit**: the report lists every place checked and what was not covered. When nothing was found but something the level depends on was not read, the report says «Non valutabile», not «no risk».
- **Reference levels**: known configurations with the level the report must give, and why ([`spec/levels.md`](spec/levels.md)); widening a permission never lowers a risk.

## Scope

### Covered today

- **Systems**: Windows, tested. macOS and Linux: the tests run on both, on simulated homes; not yet tried on a person's own computer.
- **Clients**, by depth of reading (details in [`docs/clients.md`](docs/clients.md)):
  - permissions, sandbox and MCP servers: Claude Code (user, project and managed settings), Codex CLI;
  - MCP servers and app settings: Claude Desktop (also the Microsoft Store build), VS Code (user and project folders);
  - MCP servers and instruction files: Cursor, Windsurf, Gemini CLI;
  - MCP servers only: LM Studio;
  - recognised but not read: Continue, and agent extensions of VS Code (Cline, Roo Code and others), reported as such.
- **What it reads**: MCP servers, permissions, sandbox, hooks, plugins and extensions, instruction files and skills, sub-agents, folders granted to cloud sessions and routines, credentials by name and place, git repositories and their remotes, traces of account connectors.
- **What it gives**: 30 rules (6 experimental), a risk register, a remediation plan with your decisions, ISO/IEC 27001 and 42001, GDPR and AI Act as indicators, a document for an AI assistant, an anonymous contribution.
- **Limits**:
  - it reads configuration, not behaviour: what agents actually do needs red teaming;
  - agents running in the cloud (scheduled routines, skills of web chats, connectors of the account) are seen only through what the local configuration says about them; the questionnaire can add the rest, marked as declared;
  - "always allow" choices made in the windows of the apps are not in local files;
  - folders synced with the same remote repository are assumed to be in sync.

### Next

What comes next and what is in the backlog: [`ROADMAP.md`](ROADMAP.md).

### Out of scope

Behaviour at runtime, agents written in code, features for organisations, legal opinions and more: [`spec/out-of-scope-1.0.md`](spec/out-of-scope-1.0.md).

## Specification, conformance, signatures

- `spec/`: the rules in normative form, the method (risk, level, knowledge index) with worked examples, the threat model and limits, the file formats, what is out of 1.0, version policy and how to cite.
- `conformance/`: 154 synthetic cases with intent and expected result, to check this or another implementation (`npm run conformance`).
- `ascesa sign keygen|manifest|sign|verify`: optional Ed25519 signatures of a report or of the release manifest.

## Examples

Four complete reports built from fictitious environments, no real data: see them online at [https://benestasio2.github.io/Ascesa/](https://benestasio2.github.io/Ascesa/), or open `docs/esempi/index.html` after downloading the repository. Each report is a single file that loads nothing from the network.

| Report | Profile | Questionnaire |
|---|---|---|
| [`personale-base.html`](https://benestasio2.github.io/Ascesa/esempi/personale-base.html) | personal use | base |
| [`personale-mirato.html`](https://benestasio2.github.io/Ascesa/esempi/personale-mirato.html) | personal use | targeted |
| [`organizzazione-mirato.html`](https://benestasio2.github.io/Ascesa/esempi/organizzazione-mirato.html) | organisation | targeted |
| [`organizzazione-esteso.html`](https://benestasio2.github.io/Ascesa/esempi/organizzazione-esteso.html) | organisation | extended |

Next to each report: its `assessment.json` and the short version for an AI assistant (`.ai.md`). Regenerate them with `npm run examples -- --out docs/esempi`.

## Contributing

The catalog is the part that benefits most from contributions: a server or connector that ASCESA reports as unclassified is a missing YAML file in `catalog/`. How to propose entries, rules and cases: `CONTRIBUTING.md`.

You can also help without writing anything: the report's **Contribuisci** tab shows an anonymous summary of
your scan (versions, platform kinds, unknown public package names, coverage problems, findings per rule, questionnaire
discrepancy counts, risks by level and confidence, connector traces against your answers, folder grants left on
missing folders, plan decisions per rule; no names of folders, files, accounts, connectors or projects, no paths, no
answers, no secrets). Read it, then copy it, open a prefilled GitHub issue with it, or download it as `contributo.json`. The scan never writes it and ASCESA
never sends it.

## License

Code: Apache License 2.0 (`LICENSE`). Catalog, rules, controls, questions, schemas, specification and conformance cases: CC BY-SA 4.0 (`LICENSE-CATALOG.md`).
