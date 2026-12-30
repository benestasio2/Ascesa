# ASCESA

**A**gent **S**ecurity & **C**ompliance: **E**xposure **S**elf-**A**ssessment

An evidence-based exposure self-assessment for AI agents. ASCESA reads how the AI agents on your computer are configured (Claude Code, Claude Desktop, VS Code, Cursor and others), works out what each one can do, and shows where a manipulated web page, email or file could make an agent leak your data or act on your behalf.

It is read-only and offline: it starts nothing, changes nothing, sends nothing.

> Version 0.9 ([npm](https://www.npmjs.com/package/ascesa)). Windows is tested on a real computer; on macOS and Linux the tests run on GitHub with simulated homes, not yet on the computer of a person. Release notes: [`RELEASE-NOTES.md`](RELEASE-NOTES.md); full history: [`CHANGELOG.md`](CHANGELOG.md).

## What you get

A single HTML report, opened in your browser:

| Tab | For whom | What |
|---|---|---|
| Questionnaire | you | optional questions, built from what the scan found (base, targeted, extended level); every answer recomputes the report |
| Summary | whoever decides | three steps, without codes: how high the risk is, why, what is at stake and what already protects you; the first three things to do and the level after them; the numbers, with where the risks are and what changed since the last scan |
| Remediation plan | you, whoever decides | the actions, opening with the ones that together lower the risk the most: changes simulated by the engine (mitigations first; removing a tool only when nothing else closes the cause) and the remedies of the other causes, each with what it closes and what you give up; for each one you mark remediated, accepted or not applicable, and see the risk left after your decisions (accepted risks stay listed). The changes that are settings are also there as text to paste, one block for each file |
| Current state | anyone | platforms and agents, the graph from where untrusted content enters to where data goes out (**Play** follows one agent), the attack paths and the choke points (one change, simulated, that closes several paths), the inventory |
| Findings | whoever fixes things | findings grouped by cause with path, evidence and remedy; every check run |
| Risks | risk, GRC | the register: scenarios with likelihood, impact, level and how reliable it is, above or below your threshold; comparison with the previous scan (the method is in About) |
| Compliance | compliance | only when you say that the use is for work: 24 common controls (deviations found, declarations), ISO/IEC 42001 (reference norm) and ISO/IEC 27001 in full, each with its gap analysis, indicators for GDPR, AI Act, DORA, NIS2, PCI DSS (not legal advice) |
| Knowledge | you | what you knew against what the scan saw, and the trend |
| Contribute | anyone | thanks and the anonymous summary of the scan you can send to improve ASCESA (only in reports of a real scan) |
| About | anyone | method, what the report is not, the method of risk, the legend of rules, capabilities and graph symbols, what was not seen, coverage with the notes of the scan, the files read with their SHA-256, versions and fingerprints of the inputs |

The report is in Italian on a computer in Italian, in English on every other; `--lang it` or `--lang en` chooses. The assessment is the same in both. What the command prints, the data keys and the schemas are in English.

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer (`node -v` shows the version). In a terminal (PowerShell on Windows, Terminal on macOS):

```
npx ascesa
```

The report opens in your browser after a few seconds. Nothing is installed permanently and nothing on the computer is changed: to run it again, use the same command.

`npx` downloads the [npm package](https://www.npmjs.com/package/ascesa) and runs it; `npx ascesa@0.9.0` runs a given version. From 0.2.2 every version is built from this repository by a GitHub workflow, with a provenance statement that says so (`npm audit signatures` checks it), and goes public only after the maintainer approves it with two-factor authentication. From a clone: `npm install`, then `npm run scan`.

Files are written to `./ascesa-report`:

| File | What |
|---|---|
| `report.html` | the report; a local file, it loads nothing from the network |
| `snapshot.json` | what was read, in a documented format (`schemas/snapshot.schema.json`); open it to see exactly what ASCESA kept |
| `for-ai-assistant.md` | the assessment in Markdown, written to be given to an AI assistant ("is this fine? what do I do first?"): it tells the assistant what it may and may not conclude, summarises, then holds the whole report tab by tab. It has the real names of folders and projects; `for-ai-assistant-anonymous.md` replaces them with placeholders |
| `assessment.json` | everything the report shows, with versions and SHA-256 fingerprints of every input (`schemas/assessment.schema.json`) |
| `result.json` | the result of the engine (`schemas/result.schema.json`) |
| `findings.sarif` | the findings in SARIF 2.1.0, for other tools |
| `summary.json` | only with `--summary`: an anonymous summary (scores, counts, dates, profile; no names or paths) that `ascesa aggregate` joins with others |
| `answers.json` | your questionnaire answers and your decisions on the remediation plan: download them from the report and run the scan again, it takes the newest `answers.json` that a report of this folder saved in your downloads folder and copies it here (or pass `--answers <file>`) |
| `cloud.json` | only if you want it: the state of your Claude account, written by a skill of Claude Code (see [below](#your-claude-account)) |
| `prev.json`, `history.json` | causes, risks and knowledge of the last scan, and one line per scan: the next report shows what is present again, new or gone, which of the texts your agents obey have changed, and the trend |

These files describe your computer: which agents you use, with which permissions, on which folders. The folder has a `.gitignore` so that it stays out of repositories; look inside a file before you share it.

Options: `--out <folder>`, `--lang it|en`, `--no-open`, `--cloud <file>`, `--redact` (in `report.html`, `assessment.json` and `findings.sarif` every name chosen by you or by your company, such as folders, repositories, accounts, agents, servers and addresses, becomes a stable placeholder; only the names that are the same for everybody stay. The other files of the folder keep the real names). `npx ascesa report <snapshot.json> [<out.html>]` builds a report from a saved snapshot, with `--answers`, `--prev`, `--history` and `--redact`. `--help` for the rest.

## Your Claude account

The files on the computer do not say which routines of your Claude account are on, nor which connectors (Gmail, Drive and so on) are linked. ASCESA lists the traces it finds, to be confirmed: they do not count in the level. To give it the real state, type this in Claude Code, in the folder where you run ASCESA:

```
/plugin install ascesa --marketplace benestasio2/Ascesa
/ascesa:ascesa-cloud
```

Then run `npx ascesa` again. With Claude Code older than 2.1.275 the first line becomes two: `/plugin marketplace add benestasio2/Ascesa` and `/plugin install ascesa@ascesa`. Or copy the folder [`skills/ascesa-cloud`](skills/ascesa-cloud) into `~/.claude/skills/`: the command is then `/ascesa-cloud`.

The skill starts only when you type it, and it only lists. Of each routine it copies the name, whether it is on, its allowed tools, its connectors and its repositories; of each connector, the name and whether it is linked. It writes them in `ascesa-report/cloud.json`, which you can open and read. Never the text of a routine, a variable or an address of a connector: ASCESA refuses a file that holds anything else. The analysis stays offline, and uses the file for 30 days.

## What it reads, and what it never keeps

It reads the configuration files of the agent clients it knows (MCP servers, permissions, sandbox, hooks, plugins, extensions, instruction files such as `CLAUDE.md`, folder grants to cloud sessions) and the project folders those clients list. It never walks the whole disk.

| Never kept | Kept instead |
|---|---|
| values of tokens, keys, passwords | their names and where they are |
| arguments of commands | the program name and the script it runs |
| text of permission rules | the program, its subcommand, the names of the options, hosts, paths and wildcards; the rest is `…` |
| contents of files and instructions | the folders they point to, and a fingerprint to tell at the next scan that a text changed |
| email addresses, account ids | a fingerprint salted with a random value kept in the output folder (`.salt`) |
| your user name, computer name | paths start with `~` |

ASCESA writes only in its output folder; the rest of the computer is only read. The report page stores nothing in the browser: questionnaire answers are kept only if you download them.

## How it decides

- **Capabilities** of every tool come from an open catalog (`catalog/`, one YAML file per tool): untrusted input (U), private data (P), egress (E), writes to a shared place (W), irreversible actions (A). Anything not in the catalog is reported as unclassified, never assumed safe.
- **Rules** (`rules/rules.yaml`) look for the lethal trifecta (U + P + E on one agent, directly or through a shared folder), instructions that a contaminated agent can rewrite, reachable secrets, folders open to cloud sessions, skills that approve their own commands, sessions sent to an address of someone else, sandboxes configured but disabled, and more.
- **Deterministic**: the same snapshot with the same catalog and rules always gives the same result. No AI is used to detect or judge.
- **Coverage is explicit**: the report lists every place checked and what was not covered. When nothing was found but something the level depends on was not read, the report says "Not assessable", not "No risk".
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
- **What it reads**: MCP servers, permissions, sandbox, hooks, plugins and extensions, instruction files and skills, sub-agents, the addresses the sessions are sent to, folders granted to cloud sessions and routines, credentials by name and place, git repositories and their remotes, traces of account connectors; with the skill above, the routines and the connectors of the Claude account.
- **What it gives**: 32 rules (6 experimental), a risk register, a remediation plan with your decisions, ISO/IEC 27001 and 42001, GDPR and AI Act as indicators, a document for an AI assistant, an anonymous contribution.
- **Limits**:
  - it reads configuration, not behaviour: what agents actually do needs red teaming;
  - of what runs in the cloud it sees the routines and the connectors of the Claude account, if you collect them, and what the local configuration mentions; not the cloud sessions, the web chat or other services. The questionnaire can add the rest, marked as declared;
  - "always allow" choices made in the windows of the apps are not in local files;
  - folders synced with the same remote repository are assumed to be in sync.

### Next

What comes next and what is in the backlog: [`ROADMAP.md`](ROADMAP.md).

### Out of scope

Behaviour at runtime, agents written in code, features for organisations, legal opinions and more: [`spec/out-of-scope-1.0.md`](spec/out-of-scope-1.0.md).

## Specification, conformance, signatures

- `spec/`: the rules in normative form, the method (risk, level, knowledge index) with worked examples, the threat model and limits, the file formats, what is out of 1.0, version policy and how to cite.
- `conformance/`: 183 synthetic cases with intent and expected result, to check this or another implementation (`npm run conformance`).
- `ascesa sign keygen|manifest|sign|verify`: optional Ed25519 signatures of a report or of the release manifest.

## Examples

Complete reports built from fictitious environments, no real data: see them online at [https://benestasio2.github.io/Ascesa/](https://benestasio2.github.io/Ascesa/), or open `docs/examples/index.html` after downloading the repository. Each report is a single file that loads nothing from the network.

| Report | Profile | Questionnaire |
|---|---|---|
| [`personal-base.html`](https://benestasio2.github.io/Ascesa/examples/personal-base.html) | personal use | base |
| [`personal-targeted.html`](https://benestasio2.github.io/Ascesa/examples/personal-targeted.html) | personal use | targeted |
| [`organisation-targeted.html`](https://benestasio2.github.io/Ascesa/examples/organisation-targeted.html) (also [in Italian](https://benestasio2.github.io/Ascesa/examples/organisation-targeted-it.html)) | organisation | targeted |
| [`organisation-extended.html`](https://benestasio2.github.io/Ascesa/examples/organisation-extended.html) | organisation | extended |

Next to each report: its `assessment.json` and the short version for an AI assistant (`.ai.md`). Regenerate them with `npm run examples -- --out docs/examples`.

## Contributing

Is something wrong or missing in your report? [Say it here](https://github.com/benestasio2/Ascesa/issues/new/choose), with made-up names: it is what helps most. For a security problem of ASCESA itself: [`SECURITY.md`](SECURITY.md).

The catalog is the part that benefits most from contributions: a server or connector that ASCESA reports as unclassified is a missing YAML file in `catalog/`. How to propose entries, rules and cases: `CONTRIBUTING.md`.

You can also help without writing anything: the report's **Contribute** tab shows an anonymous summary of
your scan (versions, platform kinds, unknown public package names, coverage problems, findings per rule, questionnaire
discrepancy counts, risks by level and confidence, connector traces against your answers, folder grants left on
missing folders, plan decisions per rule; no names of folders, files, accounts, connectors or projects, no paths, no
answers, no secrets). Read it, then copy it, open a prefilled GitHub issue with it, or download it as `contribution.json`. The scan never writes it and ASCESA
never sends it.

## License

Code: Apache License 2.0 (`LICENSE`). Catalog, rules, controls, questions, schemas, specification and conformance cases: CC BY-SA 4.0 (`LICENSE-CATALOG.md`).
