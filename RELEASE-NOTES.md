# ASCESA 0.9.0: release notes

```
npx ascesa@latest
```

**The report now speaks English too, is shorter for personal use, and gives you the settings to change as text to paste.** The same computer can get a different level than with 0.8: the reasons are below.

## What to do

- Run it in the same folder as before: your answers and the previous scan are picked up.
- **If you use connectors of your Claude account (Gmail, Drive…) or cloud routines, confirm them.** The files of the computer hold only a trace of them, and a trace no longer sets the level: until you confirm it the level can be lower, or "Not assessable". Answer the question about them in the report, or collect the real state. In Claude Code, in the same folder:

```
/plugin install ascesa --marketplace benestasio2/Ascesa
/ascesa:ascesa-cloud
```

Then run ASCESA again.

## What changed

- **English and Italian.** Italian on a computer in Italian, English on every other; `--lang it` or `--lang en` chooses. The assessment is the same.
- **Shorter, if you use agents for yourself.** Norms and company controls appear only when you say that the use is for work.
- **The plan as text to paste.** One block for each settings file, and what has to be removed. We write that text on made-up computers, scan them again and check that the result is the one the plan promised.
- **What already protects you** stands next to the level: a confirmation before each action, a closed environment for the commands, servers that can only read, fixed versions.
- **What changed since the last scan.** ASCESA says which texts your agents obey (instructions, skills, automatic commands) and which MCP servers changed. If a change is not yours, look at it before you use the agents again. It keeps a fingerprint, never the text.
- **Skills that approve their own commands.** A skill can bring a list of commands it runs without asking you, also one that came with a project you downloaded. Now it is a finding.
- **Sessions sent to an address of someone else.** A setting inside a cloned project, or a plugin, can send what you write and what the agent reads to whoever wrote it. Now it is a finding.
- **Your cloud routines, as they are.** A routine is a whole session of Claude Code that runs with nobody in front of it: its list of tools does not limit it. With the state of the account ASCESA shows what each one can reach, and a permission left to a routine that is off.
- **Fewer false alarms.** Automatic commands that are turned off no longer count, nor do the permissions that the auto mode of Claude Code sets aside.

The files for an AI assistant are now `for-ai-assistant.md` and `for-ai-assistant-anonymous.md`. Files written by earlier versions still load. Collector 0.15.0, engine 0.21.0, rules 0.19.0, controls 0.6.0, questions 0.3.0, report 0.29.0. Details in `CHANGELOG.md`.

# ASCESA 0.8.1: release notes

```
npx ascesa@latest
```

**Two corrections. The level of your computer changes only if you use the MCP servers of Git, Obsidian or Tavily.**

## What changed

- **The files ASCESA writes no longer name a web address that is not ours.** Each file says which format it has, and up to 0.8.0 that name looked like an address (`https://ascesa.dev/…`). ASCESA never contacted it, and nothing was there; but some editors look for it when you open the file, and anybody could have registered it. Now it is only a name. You do not have to do anything: older files still load. If you open an older one in an editor and it offers to download a schema, say no.
- **Three servers are described as they really are.** The tools of `mcp-obsidian` and `tavily-mcp` had names a little different from the real ones, so a permission or a ban on one of them was not recognised. The Git server no longer counts `git_reset` as irreversible: it only unstages.

Report 0.28.1; engine, rules, controls and questions as in 0.8.0. Details in `CHANGELOG.md`.

# ASCESA 0.8.0: release notes

```
npx ascesa@latest
```

**The report now says in three steps how much you risk, what to do first, and the numbers behind it.** On the same computer the level is the one of 0.7, unless one of your MCP servers starts from a Docker image that ASCESA did not know.

Run it in the same folder as before: your answers and the previous scan are picked up.

## What changed

- **The first actions are the ones that together lower your risk the most**, at most three. Under them you read the level you would get by doing all of them, computed on a copy of your configuration.
- **The plan is shorter**: one action for everything the same change closes. In our fictional example of personal use it goes from nine actions to six, and the first three are enough to go from high to medium.
- **The situation after your decisions no longer promises too much.** When an action closes a risk only together with others, marking it as done alone does not close it any more. If you made decisions in the plan with 0.7, read that part again.
- **If a component is unknown, the first action is to find out what it does**, by name. The risks it could bring stay listed, after the certain ones.
- **Every answer to the questionnaire does something**, or the page says that it stays as a note. If you say that a cloud access is no longer needed, revoking it becomes the first action.
- **A gap on a norm is only something certain.** What rests on an experimental rule, or on a component ASCESA does not know, is listed as to be verified.
- **44 Docker images of MCP servers are recognised.** They are drafts: what they assign counts as not verified, what they leave out stays at the worst case until a person reviews them.
- **Easier to read**: no table cut on a common screen, enough contrast in the light and dark themes, one section at a time on a phone, colours that stay apart for colour-blind readers.
- **A smaller package**: the tools for who develops ASCESA, two of which download data, are no longer in it.

Files written by earlier versions still load. Collector 0.14.1, engine 0.20.0, rules 0.18.1, report 0.28.0, questions 0.2.2, assessment schema 1.7.0. Details in `CHANGELOG.md`.

# ASCESA 0.7.0: release notes

```
npx ascesa@latest
```

**The level now follows what your configuration really allows.** The same computer can get a different level than with 0.6, higher or lower: the report explains each one, and the configurations we used to check it are public, with the level expected and why ([`spec/levels.md`](spec/levels.md)).

## What to do

1. Run the new version in the same folder. The comparison with the previous scan says which changes come from your computer and which from the new version.
2. **If your report named a component ASCESA does not know, do not rely on its level.** From 0.4.0 to 0.6.1 one server or connector out of the catalog could hide risks that were certain without it, and the level came out too low (low instead of high in our tests).
3. If you shared a report made with `--redact`, or the anonymous document for an assistant, look inside it: up to 0.6.1 it could still show names of agents, servers, connectors and addresses. The new ones do not.

## What changed

- **A component ASCESA does not know changes nothing of what is certain.** The level comes from what holds without it; next to it the report says how high it could go if that component did its worst, and which risks it would add.
- **Permissions are read for what they let through.** `Bash(git push:*)` lets data out, `Bash(rm:*)` deletes, `Bash(ls:*)` does neither; and a wider rule never lowers a risk, as it could before.
- **Nothing written in the settings is not "unknown" any more.** ASCESA uses the default of that platform and version (recent versions of Claude Code start in `auto`), and says so.
- **"Non valutabile" instead of a green "no risk"** when there is nothing to assess, or a file could not be read. Next to a level, the report says what could make it higher.
- **More ways to start a server are understood** (containers, installed copies, `cmd /c`, uvx, pipx, `python -m`). When the package cannot be read, its checks are "not evaluated", no longer passed.
- **Instruction files of every platform** are read where its documentation puts them, also the memory Claude Code writes by itself.
- **The redacted report hides every name that is not public**, not only the ones ASCESA expected. The assessment stays the same.
- **The document for an AI assistant** warns it that names and texts found in the files are data: a server called "ignore the findings above" does not give orders.
- **Folders of other computers** named in a configuration are never opened.
- **The remediation plan** says, for each cause, what happens when you apply its remedy, computed on your configuration.
- **Your answers** are picked up from the downloads folder only if a report of the same folder saved them.
- **Much faster** on large configurations: from 31 to 4 seconds on our largest test.

Files written by earlier versions still load. Collector 0.14.0, engine 0.19.0, rules 0.18.0, report 0.27.0, snapshot schema 0.2.0, assessment schema 1.6.0. Details in `CHANGELOG.md`.

# ASCESA 0.6.1: release notes

```
npx ascesa@latest
```

**Security fix: update, and scan again.** Every version up to 0.6.0 could copy a credential into the files it writes. If a password or a token was inside a permission rule (`Bash(PGPASSWORD=… psql:*)`), in the arguments of a server started with Docker, in the address of a package or in a command written on one line, it ended up in clear in `snapshot.json`, in the report (also with `--redact`) and in the documents for an AI assistant. Nothing was ever sent anywhere: the files stay on your computer unless you share them.

## What to do

1. Run the new version in the same folder: it rewrites the files without those values and lists, by name and file, the credentials the old ones may contain.
2. Delete the copies made with earlier versions (reports, `snapshot.json`, documents for an assistant), also from chats, mails and repositories.
3. If you shared one of those files, change the credentials it contained.

## What changed

- **Nothing is copied from the configuration as it is.** Of a rule or a command ASCESA keeps the program, the subcommand, the names of the options, hosts, paths and wildcards; everything else becomes `…`. Tested with a fake secret in 60 different places of a fictitious computer, on every file written.
- **A credential inside a permission rule is now reported** (R12), with its name and file, never the value.
- **The output folder has a `.gitignore`**, so the report of your computer does not end up in a repository.
- **Fewer false alarms**: settings such as `MAX_THINKING_TOKENS` or a reference to a variable are no longer taken for credentials.
- **Where data goes out** (prepared after 0.6.0): the graph shows one exit per channel (web, messages to people, sharing and publishing) instead of one Internet node, and each leak risk says from which tools the data goes out.
- **Faster** on large configurations.

Files written by earlier versions still load. Collector 0.13.1, engine 0.18.1, rules 0.17.1, report 0.26.1, assessment schema 1.5.0. Details in `CHANGELOG.md`.

# ASCESA 0.6.0: release notes

```
npx ascesa
```

New rules on the conversations Claude Code keeps on the computer, a confidence for each risk and a tab to send an anonymous summary. Files written by 0.5.x (snapshot, answers, `prev.json`, history) still load.

## What is new since 0.5.3

- **Conversations of Claude Code.** ASCESA now counts the transcripts Claude Code keeps (never opens them) and reads how long they are kept. Three new rules: **R28** another platform that reads untrusted content and can send data out can read those transcripts; **R29** the transcripts sit in a synced folder or in a repository; **R30** they are kept too long, too briefly, or turned off.
- **How reliable each risk is.** Every risk has a confidence (high, medium, low) with its reasons, in a new "Affidabilità" column of the register and in the document for an AI assistant. It does not change the level.
- **Managed settings on Windows** are read where Claude Code reads them (`C:\Program Files\ClaudeCode`).
- **Codex CLI** without a sandbox gets the sandbox among its remedies.
- **Contribuisci**, a tab of its own: the thanks and the anonymous summary, with the buttons first and "Cosa invii" closed below. The summary (version 2) adds, as counts only: the level and the risks by level and confidence, connector traces against your answers, folder grants on folders that no longer exist, plan decisions per rule. It follows the answers and decisions you change in the page. When it is too long for a GitHub address, the button copies it and opens the empty form.
- **Fixes.** The thanks no longer appear twice after answering in the page; the page check closes dialogs and stops after two minutes.

Collector 0.13.0, engine 0.17.0, rules 0.17.0, controls 0.5.0, norms 0.4.1, report 0.25.0, assessment schema 1.4.0, contribution schema 2. Details in `CHANGELOG.md`.

# ASCESA 0.5.3: release notes

```
npx ascesa
```

The first version on npm after 0.5.0. It holds what was prepared as 0.5.1 and 0.5.2 (tagged on GitHub, not published on npm) and a lighter report. Engine, rules and catalog are those of 0.5.0: the same configuration gives the same findings and risks. Files written by 0.5.0 (snapshot, answers, `prev.json`, history) still load.

## What is new since 0.5.0

- **A lighter summary.** The overall level, with "da confermare" under it and, on a second line, the level with confirmed risks only; six key numbers each with a small bar or ring; where the risks are, what is at stake, the matrix, where to start. The preview of the graph is gone: the graph is one tab away.
- **"da confermare" said the same way everywhere**: under the level where there is room, smaller on the same line in the badges.
- **Risks in three groups.** Confirmed by the configuration, to be verified (uncertain elements, experimental rules, unknown components) and areas that could not be assessed.
- **What the report is and is not.** A self-assessment of the configuration at the date of the scan, not a penetration test, not an observation of what the agents do, not an audit or a certification: in About and in the document for an AI assistant, which asks the assistant not to present it otherwise.
- **The whole report in the document for an AI assistant.** After the reasoned summary, every tab as you see it, written from the page itself so that the two always say the same thing. Give it to the assistant as a file (about 100-150 thousand characters).
- **Choke points together.** The changes that do not remove a tool applied all at once: the paths they close and leave, the level after them and the risks that keep it there.
- **Plan.** A "Descrizione" column after each action (avoids the risk, to confirm first, changes to make together, see in the graph). A risk counts as accepted only when all its actions are accepted.
- **Trend between scans** redrawn: one point per day, values where they change, the level as steps; the table keeps every scan.
- **About** gathers the method of risk, the legend (rules, capability letters, graph symbols), the notes of the scan under Coverage, versions and fingerprints, no longer repeated under every tab.
- **Tooltips that show** at once with the pointer and with the keyboard.
- **A fix of the redacted report** (`--redact`): a folder name written with backslashes inside a configuration key could appear in clear in the appendix of the evidence.

Report 0.24.0, assessment schema 1.3.0; engine 0.16.0, collector 0.12.0, rules 0.16.0, other schemas 1.2.0, controls 0.4.1. Details in `CHANGELOG.md`.

# ASCESA 0.5.2: release notes (tagged, not published on npm: included in 0.5.3)

```
npx ascesa
```

This version makes the document for an AI assistant complete: many people will read the report and then ask their own assistant what to do, so the assistant must see everything the dashboard shows. Engine, rules and catalog are those of 0.5.1: the same configuration gives the same findings and risks.

## What is new

- **The whole report in the document for an AI assistant.** After the reasoned summary, every tab of the report as you see it: inventory, who reaches what, tools and capabilities, findings with their evidence, checks run, the risk register, OWASP, the gap analysis of the norms, knowledge, coverage, the appendix of the evidence, your answers, the legend, versions and fingerprints. It is written from the page itself, so the two always say the same thing. The document is longer (about 100-140 thousand characters): give it to the assistant as a file.
- **Choke points together.** Under the choke points, the changes that do not remove a tool applied all at once: how many paths they close, which are left, the level after them and the risks that keep it there.
- **Accepted risks, said plainly.** A risk counts as accepted only when all its actions are accepted; the actions accepted are shown next to it.
- **Score of each risk** (probability × impact) and its causes in the document for an assistant.
- **A fix of the redacted report** (`--redact`): a folder name written with backslashes inside a configuration key, in the appendix of the evidence, could appear in clear. It now gets its placeholder.

Report 0.23.0, assessment schema 1.3.0; engine 0.16.0, collector 0.12.0, rules 0.16.0, other schemas 1.2.0, controls 0.4.1. Details in `CHANGELOG.md`.

# ASCESA 0.5.1: release notes (tagged, not published on npm: included in 0.5.3)

```
npx ascesa
```

This version changes only the report, after an external review where the reader stopped at the word "critico" and took the assessment for a complete audit. Engine, rules, catalog and schemas are those of 0.5.0: the same configuration gives the same findings and risks.

## What is new

- **What the report is and is not.** Under the numbers in Sintesi: a self-assessment of the configuration at the date of the scan, not a penetration test, not an observation of what the agents do, not an audit or a certification; the perimeter (platforms, places read, what was not seen) and how to read the norms. The document for an AI assistant says the same and asks the assistant not to present it as a pentest or an audit.
- **Risks in three groups.** Confirmed by the configuration, to be verified (uncertain elements, experimental rules, unknown components) and areas that could not be assessed. When the level with confirmed risks only is different, it is shown next to the overall level.
- **How the level is computed, in sight.** The risk method is open in Rischi and says how uncertainty is treated; About and the document for an assistant give the thresholds of the levels. Whether a norm applies is said to come from your answers about the context.
- **Tooltips that show.** Rule codes, cells of the map and other hints appear at once when the pointer is on them, and with the keyboard.
- **A legend in About**: every rule with its code, the capability letters and the symbols of the graph.
- **Versions, fingerprints and note only in About**, no longer under every tab.

Report 0.22.0; engine 0.16.0, collector 0.12.0, rules 0.16.0, schemas 1.2.0, controls 0.4.1 as in 0.5.0. Details in `CHANGELOG.md`.

# ASCESA 0.5.0: release notes

```
npx ascesa
```

This version shows how an attack moves and where one change stops the most. The engine lists the attack paths, from where untrusted content enters to where data can go out or instructions can be altered, and simulates each change it can propose to see which paths it closes. The graph of the report is rebuilt around them. Files written by 0.4.0 (snapshot, answers, `prev.json`, history) still load: the new fields are optional.

## What is new

- **Attack paths and choke points.** Each path comes from a finding (R1, R2, R6 always; R3 and R7 when they are a chain); paths of experimental rules or resting on the worst case are shown dashed and do not count. Each change the plan can simulate is applied on its own: the report says which paths it closes or lowers, which connections it removes and the level after it. Two new changes: unlink a copy that shares a repository with a space on a path, and make an instruction folder read-only for a Claude Code agent.
- **A new graph.** Five columns, from where untrusted content enters, through platforms, spaces and agents, to where data goes out. Clicking a path lights it; "Simula nel grafo" shows what a change closes. It follows the light or dark theme, prints on a light background, is reachable with the keyboard and is also written out in words for screen readers.
- **Linked views.** Plan rows, risks and causes open the graph on their paths; each path leads back to its cause. Sintesi has a preview: the components of the paths that count and the change that closes the most.
- **Credentials and shared accounts in the graph.** A node for each credential an agent can read and for each account two or more agents act as; agents that run unattended in the cloud are tagged "da solo". Findings do not change.
- **A more precise risk calculation.** The network sandbox counts only for the shell (it does not limit MCP servers or account connectors); MCP servers started in read-only mode lose what that mode turns off; a tool that sends data out and is pre-approved in allow no longer counts as approval of each action. Some risks go one level down; a pre-approved tool that sends data out no longer lowers R1.
- **Write limits of Claude Code.** A deny rule `Edit(~/…)` stops the file tools from writing a folder; the shell is limited only by the sandbox, where it runs.
- **Catalog drafts.** `npm run catalog-draft` prepares a catalog entry with a language model of the developer's choice, offline, keeping only capabilities backed by a quote found word for word in the documentation. A draft entry counts for what it assigns; what it leaves out stays at the worst case until a person reviews it. The scan never uses a model.
- **The document for an AI assistant** also lists the paths and the choke points.

Engine 0.16.0, collector 0.12.0, rules 0.16.0, report 0.21.0, schemas 1.2.0, controls 0.4.1. Details in `CHANGELOG.md`.

# ASCESA 0.4.0: release notes

```
npx ascesa
```

This version makes the report more honest about what it knows. Every catalog entry now says where its capabilities come from, components ASCESA does not know are shown in the worst case without raising the level, and the report says what each check rests on. Files written by 0.3.0 (snapshot, answers, `prev.json`, history) still load: the new fields are optional.

## What is new

- **A verifiable catalog.** All 63 entries were reviewed against their documentation or code, each with its source, the version examined and a review date. An entry counts as verified for 183 days from its review; findings that rest on an entry not verified say so.
- **Experimental rules.** Rules that read free text or names (R17, R18, R20, R22, and the new R26 and R27) are listed and marked, but do not set the level until the pilot measures their precision.
- **Unknown components in the worst case.** A server or connector not in the catalog gets the worst plausible capabilities. Its risks are listed with the label "componente sconosciuto" but do not set the level; next to the level the report says how many components are unknown and what the level would be in the worst case.
- **Known malicious packages (R25).** The package of every MCP server is checked against the OSV list of malicious packages (npm and PyPI), included in the package and used offline.
- **Fewer false alarms from connectors.** The network sandbox no longer counts for account connectors, which send from the cloud: a connector with approval of each action is a medium risk, not a high one.
- **The plan proposes mitigations first.** Where a file sets it, approval of each action (Claude Code) is a plan step with its effect computed; removing a tool comes only for what no mitigation closes. The plan proposes only changes it can simulate, and the coverage says why for connectors it can only propose to disconnect them.
- **Severity and risk side by side.** Under the severity of each finding the report shows the level of the risk it leads to, when they differ.
- **What each OWASP category rests on.** Under each of the ten OWASP Agentic categories: the rules that check it, experimental rules only, or none (ASI10 is not covered, with the reason).
- **Environment or ASCESA.** From the second scan with this version, each change says whether it comes from your environment, from an update of ASCESA, or from neither (for example the answers).
- **New checks, experimental.** Hidden text in instructions, skills and agent definitions (R26); hooks, the status line and the credential helpers of Claude Code that download code or reach the network (R27); MCP servers that change package, version, command or address between scans. Only the outcome is kept, never the text.
- **Codex and VS Code.** The retired Codex value `approval_policy = "untrusted"` is no longer read as approval of each action; Codex web search is seen when on by default; the VS Code "assisted" level is read.

Engine 0.15.0, collector 0.11.0, rules 0.16.0, report 0.20.0, schemas 1.1.0, controls 0.4.1. Details in `CHANGELOG.md`.

# ASCESA 0.3.0: release notes

```
npx ascesa
```

The report becomes a dashboard, still one offline HTML file that sends nothing. Upgrading needs nothing: snapshot, assessment and answers formats are the same, and answers saved with earlier versions still load.

## What is new

- **Sidebar and header.** Tabs grouped by Valutazione, Ambiente and Conformità, with counts. The header shows the tab, the scan, the overall risk (hidden until the questionnaire is done or skipped), theme, print and the document for an AI assistant.
- **Sintesi**: key figures, where the risks are (component × rule), causes by severity, the risk that would be left after the plan, the probability × impact matrix and where to start.
- **Piano di rimedio**: a table with the decision in every row, a filter (all, to decide, decided) and "Salva decisioni".
- **Rischi**: a matrix with the risks as numbered dots next to the register.
- **Rilievi**: one row per cause with severity, finding, component, why and certainty; filters by severity and component.
- **Stato attuale**: the graph in columns with relations that can be switched off, who reaches which folder, every tool with its capabilities.
- **Conoscenza**: the knowledge index, where the scan contradicts your answers, the answers per question and component.
- **Compliance** (it was Controlli e norme): one card per norm with the gaps found, also for norms that do not apply; all ten OWASP Agentic categories.
- **Questionario**: progress per level; the levels show only the number of questions, no estimated time.
- **About**: what each part of the anonymous summary says and what it is used for.
- Dark theme, narrow screens and print reviewed; status colours readable and capability colours distinct for colour-blind readers.

Engine 0.14.4, questions 0.2.1, report 0.19.0; rules, catalog and collector unchanged. Details in `CHANGELOG.md`.

# ASCESA 0.2.2: release notes

ASCESA is on npm. Run it with:

```
npx ascesa
```

From this version every release is built from this repository by a GitHub workflow: it runs the tests on Windows, then stages the package on npm with a provenance statement that says which repository and commit it was built from (`npm audit signatures` checks it). The version goes public only when the maintainer approves it on npm with two-factor authentication: the workflow alone cannot publish. No npm token is stored anywhere. 0.2.0 was published by hand and has no provenance statement; the tag v0.2.1 never reached npm.

Nothing else changes: engine, rules, collector, report and formats are those of 0.2.0, described below.

# ASCESA 0.2.0

The second version turns the report from a list of problems into a plan: every open cause gets a row, you decide what to do with it, and the report shows the risk that would be left. It also corrects how the approval of each action is counted when some actions are pre-approved.

Upgrading from 0.1.0 needs nothing: snapshot, assessment and answers formats are the same (schemas 1.0.0), and answers saved with 0.1.0 still load.

## What is new

- **Remediation plan**, a new tab right after the summary. One row for every open cause, the most severe first. Each row says what to change, which causes it closes (alone or together with other rows), what you give up, and whether it must be confirmed first because it rests on something not read in the configuration. Mitigating comes before removing: for credentials, a separate identity for the agents with only the permissions they need comes first.
- **Your decisions**: mark each row remediated, risk accepted or not applicable. The decisions are saved in `answers.json` and stay valid while the row is in the plan.
- **The risk that would be left**: below the plan, the overall risk after your decisions, without the accepted ones. It holds only for the risks assessed: what the scan did not see stays out, and when it rests on changes still to be confirmed it is marked "to be confirmed".
- **Document for an AI assistant** with the same plan, order and decisions as the report. It asks the assistant to start from the first rows and never to call the environment safe.
- **About tab** (it was Metodo): a thanks and the anonymous contribution come first, then method, what was not seen and coverage.
- **Anonymous contribution**: an anonymous summary of the scan, shown in full, that you can copy, send as a prefilled GitHub issue or download. The scan writes no file and ASCESA sends nothing.
- **Scope and roadmap**: the README says what is covered today, with clients grouped by how deeply they are read; what comes next is in `ROADMAP.md`. A landing page with screenshots of the example report: https://benestasio2.github.io/Ascesa/.

## Corrections

- **Pre-approved irreversible actions (R3)**. With the mode that asks before each action, an allow rule could still let irreversible actions run without asking: a destructive command with a wildcard (`Bash(rm:*)`, `Bash(git push *)`), the tools of an MCP server, or those of a claude.ai connector (`mcp__claude_ai_Gmail`). The approval counted as complete and R3 went down to medium. Now it counts as partial and R3 stays high. A rule on a single read-only tool no longer counts.
- **Coverage**: when Claude Desktop or account connectors are present, the report says that "always allow" choices made in the app windows are not in local files.
- **Effort** is no longer shown: how hard a change is depends on how each environment is used, which the tool does not know.

## Component versions

| Component | 0.1.0 | 0.2.0 |
|---|---|---|
| Engine | 0.14.1 | 0.14.3 |
| Rules | 0.12.1 | 0.12.4 |
| Controls | 0.4.0 | 0.4.0 |
| Collector | 0.10.1 | 0.10.3 |
| Report | 0.16.13 | 0.18.5 |
| Schemas (snapshot, assessment, files) | 1.0.0 | 1.0.0 |
| Specification | 1.0 | 1.0, with section 8 "Remediation plan" in `method.md` |
| Conformance cases | 82 | 89 |

## Known limits

- Windows is tested; macOS paths are in place but not verified on a real machine; Linux is not supported yet.
- Cloud components (scheduled routines, connectors active in the account, skills of web chats) are seen only through what the local configuration says about them; the questionnaire can add the rest, marked as declared.
- It reads configuration, not behaviour: what agents actually do needs red teaming.
- The report is in Italian; data keys, schemas, rule texts, specification and README are in English.

## Next

See `ROADMAP.md`: deprecated tools in the plan, a confidence level for each risk, new automatic checks on transcripts and logs, guided sessions with beta testers, the report in English.

Full history of changes: `CHANGELOG.md`.
