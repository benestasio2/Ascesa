# Changelog

Versions by component. Same snapshot, catalog and rules give the same result.

## Package 0.9.0 (2026-12-30)
The report in two languages, shorter for who uses the agents for themselves, with the settings to change as text to paste;
and, for who wants it, the real state of the Claude account. On the same computer the level can change, up or down: see
"Changed results". Summary: `RELEASE-NOTES.md`.

Collector 0.15.0, engine 0.21.0, rules 0.19.0, controls 0.6.0, questions 0.3.0, report 0.29.0, file schemas 1.4.0
(assessment 1.8.0, snapshot 0.3.0, catalog entry 0.3.0, rules 0.4.0, cloud 1.0.0). Conformance cases: 183.

### Changed results
- **What only a local file says of the cloud no longer sets the level**: a connector of the account the platform used
  once, a folder given to a session or to a routine. It may be gone, so it is a trace: listed with its level, marked "trace to
  confirm", like an unknown component. Next to the level the report says how many traces there are and the level they
  would give. They count when the questionnaire or the state of the account confirms them. Without any other risk the
  level is "Not assessable", not "No risk".
- **R31, a skill that approves its own commands** (`allowed-tools`). While it is in use the confirmation of the platform
  holds only in part. High when it can run any command, medium otherwise; low where a model still checks the commands.
  A skill only the person starts counts when nothing limits it. A `deny` or `ask` rule comes first.
- **R32, sessions sent to an address of someone else**: the model, a telemetry that holds the text of the prompts, an HTTP
  hook. High when a file of a project or a plugin chose the address, medium when the person did. This computer, the
  local network, the makers of the platforms and the settings of an administrator are not findings.
- **The rules that the auto mode of Claude Code sets aside** (`Bash(*)`, `Bash(python:*)`, `Bash(npm run *)`…) no longer
  count as approved beforehand in that mode.
- **Hooks turned off** in the settings are no longer counted; the commands a skill runs while it loads are (R27).
- **A permission on a single tool of a connector** (`mcp__claude_ai_Gmail__send_message`) is now in the plan, among the
  ones to remove for a confirmation of each action.

### The Claude account, if the person wants
- **`ascesa-cloud`**, a skill for Claude Code (`skills/ascesa-cloud`, and a plugin of the repository): it lists the
  routines and the connectors with the official tools and writes them in `cloud.json`. Only the person can start it, it
  gives itself no permission, it changes nothing. A file with fields that are not in its schema, for example the text of
  a routine, is refused.
- The scan reads `cloud.json` from its folder, or from `--cloud <file>`, offline, for 30 days. The terminal and the report
  say its date and what it covers.
- **A routine is assessed as what it is**: a whole session of Claude Code, with every built-in tool and the tools of its
  connectors, where a model reviews the actions and nobody confirms them. Its list of allowed tools does not limit it. What it reads
  and sends on the web depends on the network of its environment, which is not collected: to be confirmed.
- A repository a routine works on is the same space as its copy on the computer: what one writes, the other reads. The
  `deny` rules kept in that repository hold for the routine when it is its only one.
- A folder given to a routine that is off or gone is a permission left over: low.
- New catalog draft, `claude-routine-tools`: the tools a routine uses to organise its own work.

### Report
- **Italian and English**, chosen with `--lang it|en`; without it, Italian on a computer in Italian and English on every
  other. Every sentence is written in both; findings, identifiers, numbers and fingerprints are the same (tested on the
  examples and on the conformance cases). The terminal stays in English.
- **Shorter for personal use**: the norms, the company controls and the questions that serve only them appear when the
  person says that the use is for work. `assessment.json` always holds them.
- **The plan as text to paste**: one block for each file, and what has to go, by file and key (`analysis.paste`). A test
  writes that text in made-up homes, scans again and finds the situation the plan promised.
- **What already protects the person**, only as read in the configuration (`analysis.defences`), next to the level.
- **What changed since the last scan**: instruction files, skills with their scripts, agents, automatic commands, MCP servers.
  Fingerprints only, salted, in `prev.json` (schema 1.4.0); no effect on the level.
- The summary names the components instead of counting the platforms. In a routine the reason of a lower severity is the
  model that checks the actions, no longer "you approve every action".
- The reasons of each finding, the graph and its labels are in the language of the report.
- A cause of a declared writer looked new in the comparison of a redacted report: fixed.

### Files
- `for-ai-assistant.md` and `for-ai-assistant-anonymous.md` replace `per-assistente-ai…`; the page downloads
  `contribution.json` (it was `contributo.json`). Files of earlier versions are still read.
- The snapshot uses English for the names the scan gives by itself.
- Examples: in `docs/examples/`, in English, one also in Italian; the old addresses lead to the new ones.

## Package 0.8.1 (2026-12-30)
Two corrections. On the same computer the level is the one of 0.8.0, unless you use the Git, Obsidian or Tavily servers.

Report 0.28.1; engine, rules, controls and questions as in 0.8.0.

- **The file formats have a name, not an address** (`urn:ascesa:schema:answers:2`). Up to 0.8.0 the name was written as a
  web address, on a domain that never belonged to the project. ASCESA never contacted it, but some editors look for a schema at
  the address they find in a file, and anybody could have registered it. Files that carry the old name are still read.
- **Catalog: three entries corrected on the code of the packages**, after the review of the person and waiting for their
  confirmation (the note of each entry says so).
  - `mcp-obsidian`: the tools are called `obsidian_…`; with the names of the README a permission or a ban on one of them was
    not recognised. Seven more tools.
  - `tavily-mcp`: names with an underscore; `tavily_map` reads the address it is given, so data can leave in it, like
    `tavily_extract`; `tavily_research` added.
  - `mcp-server-git`: `git_reset` only unstages, so it is not irreversible; `git_diff_summary` added. The draft of the Docker image
    `mcp/git` follows.

## Package 0.8.0 (2026-12-29)
A report that reads at first glance. On the same computer the level is the one of 0.7, unless a server starts from a
Docker image the catalog did not know; the plan and the common controls can change. Summary: `RELEASE-NOTES.md`.

Collector 0.14.1, engine 0.20.0, rules 0.18.1, report 0.28.0, questions 0.2.2, assessment schema 1.7.0. Conformance
cases: 154.

### Changed results
- **The situation after the decisions was too good** when an action closes a cause only together with others: it was
  taken as closed with that action alone (also in 0.7). On the fictional example of an organization, three actions said
  "medium" where the engine, run again with those three changes in place, gives "critical". Now the two always agree
  (new property, checked on every conformance case).
- **The remediation plan aims at the risks that hold the level.** It looked for a combination of changes only for the most
  severe cause, which could belong to a risk that does not set the level. Now it looks for one for each cause that opens
  a risk of that level, first of all the one that sets it.
- **The plan opens with the actions that together lower the level the most**, at most three; at the same result, the ones
  that take away fewer tools. On the fictional personal example 9 actions become 6, and after the first three the level
  goes from high to medium instead of staying high.
- **What counts in the level comes first in the plan.** With a component ASCESA does not know, the first actions were about
  what it could do at worst; now the first one is to find out what it does, by name, and the page says that the level
  depends on it.
- **A row says everything its remedies close**, computed on the copy, and causes closed together no longer have a row
  each: on the largest test 58 rows become 23. A change that lowers a cause without closing it says which one and stands
  where that cause is: the confirmation of each action was at the bottom, as "Info".
- **What the simulation says of a remedy** was wrong in three cases: "already in place" when it left only what an unknown
  component could do, "not enough" when one of the remedies cannot be simulated (R6), and R3 on VS Code did not list the
  setting that asks for confirmation. A folder in read-only for Claude Code now names `denyWrite` also when the sandbox
  is still off: turning it on alone would leave the folder writable by the commands.
- **A deviation on a common control, and a gap on a norm, is only a finding that counts in the level.** What rests on an
  experimental rule, or on what an unknown component could do, is listed as to be verified (`to_verify`); the check of
  that rule is "not evaluated", no longer "failed".
- **Docker images**: 44 images of MCP servers are in the catalog (`catalog/images/`), as drafts. `docker.io/mcp/time` and
  `mcp/time` are the same image.

### Report
- **Sintesi in three steps**: the level with the sentence that explains it and what is at stake; the first three actions,
  with the level if they were all applied (new `analysis.start`, computed on a copy of the configuration); the numbers,
  and for each component its risks by name. Matrix, rules and causes by severity are in their own tabs; which norms are
  touched is said once the use is known.
- **How reliable each risk is** stands beside its level in the register.
- **The method in About** takes the points of each factor from the engine: some of the ones written there were wrong (a
  limited network does not take a point away, a package without a fixed version does not add one to every risk).
- **Previous scans without risks** (files written before 0.5): the comparison says that risks cannot be compared, no
  longer that they are all new.
- Products are called by their name also in the inventory. No table is cut at 1280 pixels; text has the contrast WCAG
  asks for in both themes; on a phone the long tabs open one section at a time; the five colours of the capabilities
  stay apart for colour-blind readers.

### Questionnaire
- **Every answer has an effect, or the page says it is only a note.** Cloud access no longer needed: its revocation opens
  the plan; still needed: marked as wanted. Connector no longer linked: the trace stays, since the computer cannot tell,
  and the plan says to check the account. Repository public or private: a note in the inventory. Provider of AI systems:
  a note on the AI Act.
- The question on personal data of other people is asked only to who uses the agents for work.

### Catalog
- **Reviews due in groups**: the 63 entries reviewed on the same day are due on four dates, from March to June 2027
  (`npm run review-due`, checked twice a month on GitHub; `docs/revisione-catalogo.md`).
- Private packages and images are only counted in the anonymous contribution when the catalog has nothing of who
  publishes them. The draft script asks how data leaves for every E.

### Package, code and checks
- **The npm package holds only what runs**: the tools for who develops ASCESA, two of which download data, and the
  conformance cases are left out. `npm run package-check` runs the program from the package as npm publishes it, on
  Windows, Linux and macOS.
- The same copy of the configuration is analysed once: the plan tries more changes than before, and on the largest test
  the whole scan takes about a tenth less.
- The page is split into one file per tab (`src/report/*-view.ts`); names of products, factors and points are in one
  table each; the compiler reports what is not used.
- Tests compare the numbers, lists and versions written in the documents with the files, and the factors of the risk
  with method and schema. The page check looks at cut tables, contrast and the width on a phone.

## Package 0.7.0 (2026-12-29)
Reliable results: the level follows what the configuration really allows. **Levels can differ from 0.6 on the same
computer**; every difference comes from one of the points below. Summary: `RELEASE-NOTES.md`.

Collector 0.14.0, engine 0.19.0, rules 0.18.0, report 0.27.0, snapshot schema 0.2.0 (0.1.0 still read), result,
history and previous schemas 1.3.0, assessment schema 1.6.0. Conformance cases: 153 (123 in 0.6.1), and 44 reference
levels.

### Changed results
- **A component ASCESA does not know no longer hides the certain risks** (0.4.0 to 0.6.1). One unknown server or
  connector was enough to turn into a guess every finding that named it in the evidence, also when the other tools were
  enough on their own: those risks were left out and the level could go from high to low. The result is now computed
  without the unknown components and with them at their worst: what holds without them keeps its values and counts; what
  only they could do is listed apart, also where it was counted by mistake (R6, R7, R13, R28). The register says the
  level a risk would reach at worst and why. New `known` on the agents, `worst_path` on the findings,
  `worst_case_level` and `worst_case_causes` on the risks.
- **Allow rules are read for what they let through**, not for how they are written (`src/engine/permissions.ts`): send
  data out, act without return, both or neither. A wider rule never weighs less than a narrow one (checked on more than
  a thousand pairs). `deny` and `ask` win over `allow`; a rule for one tool of a server counts for that tool.
- **Two confirmations instead of one**: before data can leave and before something that cannot be undone. The likelihood
  of a risk uses the one that concerns it.
- **When no mode is written** the level is the one of the default of that platform and version, with its source
  (`docs/clients.md`): `auto` for recent versions of Claude Code, manual for VS Code, `on-request` inside the sandbox
  for Codex CLI.
- **A model that reviews the actions** (Claude Code `auto`, VS Code `assisted`) is a state of its own: less than a person
  who confirms, more than nothing.
- **A sandbox closes the network only when it does**: sites anyone can receive data on, commands left out of the sandbox
  and native Windows for Claude Code are taken into account. Codex CLI closed in its sandbox is no longer an R13.
- **Not assessable.** With no risk found and something not read (no platform, a platform of which only the servers are
  visible, a file that cannot be read) the level is «Non valutabile», no longer "no risk"; next to a level the report
  says what could make it higher. New `analysis.assessed`, `assessable: false` in history and summary.
- **R11** (package without a fixed version) is a risk of its own and no longer raises the other risks of the platform.
- **Sub-agents** get their own mode and lose the tools of `disallowedTools`.
- **A weakness of a platform counts also when its only scenario comes from an experimental rule**: it was left out with it.
- The number of risks from experimental rules no longer includes the ones from unknown components.

### Collector
- **Start commands** (`src/collect/launcher.ts`): npx, pnpm and yarn dlx, npm exec, bunx, uvx, `uv run --with`, pipx,
  `python -m`, deno, installed copies (with their version), docker and podman, also behind `cmd /c`, a shell or a
  program that adds variables. A start that does not name a package is marked and its controls are not evaluated, no
  longer passed or not applicable.
- **Folders of a server** come only from its own arguments; of a container, from the folders it mounts.
- **Instruction files** of every platform, as its documentation names them, with the automatic memory of Claude Code.
- **Folders outside the home folder**: the folders the agents reach are looked into wherever they are (credential files,
  MCP files of projects), and the folders moved with `CLAUDE_CONFIG_DIR` and `CODEX_HOME` are followed.
- **Network folders are never opened** (`\\server\share` in a configuration would make the computer connect there).
- VS Code and Codex CLI: modes, approved commands and addresses, `prefix_rule`, trusted projects, servers and
  connectors turned off.
- **Names are data.** The names of servers, agents, skills and connectors stay on one line, without characters a person
  does not see (Unicode tags, marks of direction, control codes), no longer than 80 characters.

### Report
- **`--redact` and the document to share keep only what is public**: products, catalog packages and tools, programs,
  configuration keys. Every other word becomes a placeholder. Before, the list was of what to hide, and names of
  agents, servers, connectors, hosts and rules stayed. The assessment is the same with and without names.
- **The document for an assistant** says that names, paths and rules are data, not instructions, and quotes a sentence
  written in the place of a name.
- **Remediation plan**: the rows that point to a cause say what happens when their remedy is applied, computed on the
  configuration; the plan names the rules, sites and commands to remove; a remedy already in place is said so; after
  the decisions the plan shows what is left.
- **Answers are taken from the downloads folder only when a report of the same output folder saved them.**
- About eight times faster on a large configuration (10 projects, 30 servers, 15 agents: from 31 to 4 seconds).

### Checks
- GitHub runs types, data, tests and conformance on Windows, Linux and macOS for every push and pull request, and the
  report page in a real browser. Tests check that the sources never call the network and open files only to read.

## Package 0.6.1 (2026-12-29)
Security fix: credentials written in permission rules, start commands and other free text were copied into the files
ASCESA writes. Summary and what to do: `RELEASE-NOTES.md`.

Collector 0.13.1, engine 0.18.1, rules 0.17.1, report 0.26.1, assessment schema 1.5.0, catalog entry schema 0.3.0. The
snapshot schema stays 0.1.0 (one more kind of credential). Findings, risks and levels of the conformance cases do not
change.

### Fixed
- **Credentials in clear in the output (all versions up to 0.6.0).** The collector copied some texts as they were in the
  files, so a password written inside them ended up in `snapshot.json`, in the report, also with `--redact`, in the
  documents for an AI assistant and in the other exports: permission rules (`Bash(PGPASSWORD=… psql:*)`), tools of a
  sub-agent, the argument after the image of a `docker run` read as the name of the package, the token in the address of
  `uvx --from git+https://…`, a whole command line written in `command`, a variable before the program of a hook or of
  the status line, hook matchers, git remotes with an `@` in the password, the name of the device in Claude Desktop, the
  appendix of the keys read. Now nothing is copied: a text keeps only the parts with a known harmless shape (program,
  subcommand, option names, host, path, wildcard) and the rest becomes `…` (`src/collect/safe.ts`). A last pass on the
  whole snapshot removes known credential shapes and the values met in the files.
- **A report built from a saved snapshot** (`ascesa report`) applies the same forms, so an old `snapshot.json` no longer
  brings its credentials into a new page.
- **The scan warns once**, by name and file, about the credentials that files written by an earlier version may contain.
- **The output folder has a `.gitignore`**, so that it does not enter a repository.
- **R12** also reports a credential inside a permission rule, with the name of the variable or option and the file.
- **Package of a start command** read by position (`src/collect/launcher.ts`): the arguments of the server are no longer
  taken for the package or its version.
- **Names of credentials** are recognised by words: `MAX_THINKING_TOKENS`, `GIT_AUTHOR_NAME` or `Bearer ${TOKEN}` are no
  longer reported as credentials; `MYSQL_PWD` is.
- **Project `settings.local.json`** is cited as such, no longer as `settings.json`.

### Changed
- The analysis is about three times faster on large configurations: catalog, rules and paths are read once.

### Added
Engine 0.18.0, report 0.26.0. Rules, findings, risks and levels unchanged.
- **Exit channels.** Every tool that can send data out says how, in the catalog: web (requests to any address),
  messages to people (email, chat, comments, invitations), sharing and publishing (permissions, public links, sites and
  repositories). 34 entries, every E covered; `npm run validate` fails on an E without channels. Unknown components
  stay "Internet", never guessed.
- **Graph.** "Dove esce" shows one exit per channel instead of one Internet node; paths, scenarios and Play light the
  exits of the component they pass through. The legend in About explains them.
- **Risks and plan.** A leak risk says "Da dove escono i dati"; a step of the plan that removes a tool says which exit
  it closes ("Chiude l'uscita"), the network sandbox closes the web. The list of dangerous paths names the exits.
- `channels` on the items of `result.json` and on the leak risks of `assessment.json` (1.5.0, optional).

## Package 0.6.0 (2026-12-13)
Sessions of Claude Code (R28-R30), the confidence of each risk, the Contribuisci tab and the anonymous contribution
version 2. Summary: `RELEASE-NOTES.md`.

Collector 0.13.0, engine 0.17.0, rules 0.17.0, controls 0.5.0, norms 0.4.1, report 0.25.0, assessment schema 1.4.0.
The snapshot schema stays 0.1.0 (one optional field added).
- **Sessions of Claude Code (collector).** The client gets `session_data`: retention (`cleanupPeriodDays` from managed,
  local or user settings, 30 days by default, with file and key), whether transcripts are turned off
  (`CLAUDE_CODE_SKIP_PROMPT_HISTORY` in the env of the settings), how many transcripts there are in `~/.claude/projects`
  and their size, the prompt history, file snapshots and pasted content (counts only), and whether the folder sits in a
  folder synced by a cloud drive app or in a git repository. Transcripts are counted, never opened.
- **Managed settings on Windows** are read from `C:\Program Files\ClaudeCode\managed-settings.json`, the path Claude
  Code reads; the old `C:\ProgramData\ClaudeCode` path is logged in the coverage as not read by Claude Code.
- **R28** (high, medium with approval of each action): another platform that reads untrusted content and can send data
  out can read the transcripts of Claude Code (it runs commands, unless its sandbox denies reading the folder, or one
  of its tools reaches it). Joins the leak risk of that platform.
- **R29** (medium): the transcripts sit in a synced folder or in a repository. **R30** (low): retention over 90 days,
  under 7 days, or transcripts turned off. Both are weaknesses: they join the risks of the platform.
- **Controls.** R28 and R29 on CC-07 (data leak), R30 on CC-24 (logging), which now also maps GDPR Art. 5(1)(e)
  (storage limitation, added to the norms).
- **Remedies.** Codex CLI without a sandbox gets the sandbox among the remedies of R1 and R3 (`sandbox_mode =
  "workspace-write"` without network): before, those causes had no remedy that changed anything.
- **Confidence of each risk** (`confidence` in `assessment.json`, schema 1.4.0): high, medium or low with its reasons.
  The register has an "Affidabilità" column (reasons in the tooltip and under "Perché"), the method in About explains
  it, the document for an AI assistant has it in the risk table. It does not change the level.
- **Contribuisci**, a tab of its own before About: the thanks and the anonymous summary of the scan. It appears only
  when the scan gave a summary; otherwise the thanks stay in About. About keeps everything else.
- **Anonymous contribution, version 2** (`contribution/2`; version 1 files stay valid and are still joined). Still no
  question and no name: the level and the level from confirmed risks, risks by level and by confidence; connector
  traces against the answers (confirmed, denied, not known, connectors said active with no trace); folder grants by
  kind and how many name a folder that no longer exists; plan decisions per rule (many "not applicable" on one rule
  point to a false alarm). The page makes it again when answers or plan decisions change, so what is sent matches what
  is shown. Layout: the buttons first, "Cosa invii" closed below. When the summary is too long for a GitHub address,
  the button copies it and opens the empty form. `npm run aggregate` joins the new parts.
- **Session state of Claude Desktop** is not on the computer (the files list sessions and folders, not whether a
  session is closed): the contribution does not try to count closed sessions.

## Package 0.5.3 (2026-12-12)
The first package on npm after 0.5.0: it holds the changes tagged as 0.5.1 and 0.5.2, which were not published on npm,
and a lighter report (report 0.24.0, assessment schema 1.3.0). Engine, rules, catalog and the other schemas are those of
0.5.0: the same snapshot gives the same findings and risks. Files written by 0.5.0 still load. Summary:
`RELEASE-NOTES.md`.

## Report 0.24.0
Released in package 0.5.3. A lighter page: each piece of information in one place.
- **Summary.** The level alone, with the level from confirmed risks only and the note on unknown components; what is at
  stake stays in "Cosa si rischia". The six tiles have a label, the number and a small drawing (bars for risks,
  platforms and controls, chips for the norms touched, a ring for knowledge). The box on what the report is and is not
  leaves the summary: About says what it is not, the document for an AI assistant keeps the whole box. The preview of
  the graph ("Come si muove un attacco") is gone: the graph is one tab away.
- **"da confermare"** goes under the level, on a line of its own and lighter (summary, risk that would remain,
  situation after the decisions); in the badges (header, graph) it stays on the same line, smaller. The summary tile
  has "Rischio generale" as its heading and the level with confirmed risks only in bold, in the colour of that level.
- **Plan.** A "Descrizione" column after the action (avoids the risk, to confirm first, changes to make together, see
  in the graph); the action column holds the title only; the decision column is narrower.
- **Method of risk** moved from Risks to About, after the severity scale, in place of the shorter rule of the level
  that repeated it; the Risks tab links to it.
- **Notes of the scan** moved from Findings to About, under Coverage.
- **Trend between scans** redrawn in the style of the graph: one point per day (the last scan of the day), values
  written where they change, a light grid, the level of risk as steps with its scale on the axis. The table keeps
  every scan.

## Package 0.5.2 (2026-12-12, tagged, not published on npm: included in 0.5.3)
The document for an AI assistant holds the whole report; choke points applied together; accepted risks and the score
of each risk said plainly; a fix of the redacted page (report 0.23.0, assessment schema 1.3.0). Engine, rules, catalog
and the other schemas are those of 0.5.1: the same snapshot gives the same findings and risks. Files written by 0.5.1
still load. Summary: `RELEASE-NOTES.md`.

## Report 0.23.0, assessment schema 1.3.0
Released in package 0.5.2. After a second external review, made by giving the document for an AI assistant to a chat assistant.
- **The document for an AI assistant has the whole report.** After the reasoned summary, every tab of the page as the
  person sees it (inventory, who reaches what, tools and capabilities, findings with evidence, checks run, register,
  OWASP, gap analysis of the norms, knowledge, coverage, appendix of the evidence, answers, legend, versions and
  fingerprints), written from the page itself so that the two cannot drift apart. The questionnaire is in the annex;
  controls, the graph drawing and the anonymous contribution are left out. The assistant is told that both parts hold
  the same data.
- **Choke points together.** Under the choke points, the mitigations among them (not the removal of a tool) applied at
  once: the paths they close and leave, the level after them and the risks that keep it there
  (`analysis.chokes_all`, assessment schema 1.3.0; earlier files stay valid).
- **Accepted risks, said plainly.** "Rischi accettati per intero" counts the risks whose actions are all accepted; the
  actions accepted are counted next to it. A risk with one action accepted and others open is not accepted.
- **Score of each risk** (probability × impact) and its causes in the risk table of the document for an assistant.
- **Redaction**: a configuration key that names a folder with backslashes (`projects.~\Folder…`, in the appendix of
  the evidence) now gets the placeholder too; before, the shared page could show the folder name there.

## Package 0.5.1 (2026-12-12, tagged, not published on npm: included in 0.5.3)
Report only (report 0.22.0): what the report is and is not, risks in three groups, the scoring in sight, tooltips that
show, a legend in About, versions and fingerprints only in About. Engine, rules, catalog and schemas are those of 0.5.0:
the same snapshot gives the same findings and risks. Summary: `RELEASE-NOTES.md`.

## Report 0.22.0
Released in package 0.5.1. After an external review of a report, where the reader stopped at the word "critico" and took the
assessment for a complete audit.
- **What the report is and is not**, in Sintesi under the numbers: a self-assessment of the local configuration at the
  date of the scan; not a penetration test, not an observation of what agents do, not an audit or a certification; the
  perimeter (platforms, positions read, what was not seen) and how the norms are to be read. The same text is in the
  document for an assistant, with an instruction not to present it as a pentest or an audit.
- **Risks in three groups**: confirmed by the configuration, to be verified (uncertain elements, experimental rules,
  unknown components) and areas that could not be assessed; the level with confirmed risks only is said next to the
  overall level when it differs, and always in the document for an assistant.
- **Scoring in sight**: the risk method is open in Rischi and also says how uncertainty is treated; About and the
  document for an assistant give the thresholds of the levels.
- **Applicability of the norms** says it comes from the answers about context ("Dichiarato uso solo personale"), and the
  document for an assistant gives the reason next to each norm.

## Report 0.21.1
Released in package 0.5.1.
- **Tooltips that show.** Names of rules, cells of the map and other hints appear at once in a box of the page when
  the pointer is on them, and on keyboard focus; the browser's own tooltip came late or not at all in some viewers. The
  rule codes of the map in Sintesi can be reached with the keyboard.
- **Legend in About**: every rule with its code (experimental ones marked), the letters of the capabilities and the
  symbols of the graph.
- **Versions, fingerprints and note only in About**, at the end, instead of under every tab.

## Package 0.5.0 (2026-12-12)
Releases the attack paths and choke points, the new graph of the report, credentials and shared accounts in the graph,
the more precise risk calculation (network sandbox only for the shell, read-only flags of MCP servers, pre-approved
tools that send data out) and catalog drafts (engine 0.16.0, collector 0.12.0, rules 0.16.0, report 0.21.0, schemas
1.2.0, controls 0.4.1). Files written by 0.4.0 still load: the new fields are optional. Summary: `RELEASE-NOTES.md`.

## Graph in the report (engine 0.16.0, report 0.21.0, schemas 1.2.0)
Released in package 0.5.0.
- **Credentials and shared accounts (engine)**: the graph has a node for each credential an agent can read, with an edge
  `reaches`, and one for each account two or more agents act as, with an edge `acts-as`. They are drawn only, added
  after the rules: findings do not change. A reachable-secret cause (R7) of an exposed component becomes a path.
  Schemas of result, previous scan and history 1.2.0 (new node kinds and edge types); earlier files stay valid.
- **Nobody in front of the screen**: agents that run as cloud routines, and routines with cloud access, carry a
  "da solo" tag in the graph and in its text version.
- **New graph panel** in Stato attuale, following the theme (light panel with darker hues, night panel in the dark theme, light in print): five columns from where untrusted content enters
  (outside content, cloud access) through platforms, spaces and agents to where data goes out; capabilities of each
  platform and agent as letters on the node. Views, relation chips and Play stay.
- **Paths and choke points under the graph**, from the analysis: clicking a path lights it in the graph (dashed when it
  does not count in the level); "Simula nel grafo" lights the paths a change closes or lowers, marks with a red cross
  the connections it removes and shows the level after it. Clicking a space or a cloud access shows where things come
  from and where they can go.
- **Preview in Sintesi**: the components of the paths that count, the change that closes the most, a link to the graph.
- **Linked views**: each plan row, risk and cause with a path has "Vedi nel grafo", which opens the graph on its paths
  (a change that is a choke point is simulated); each path leads back to its cause, each choke point to its row in the plan.
- **Document for an AI assistant**: it lists the attack paths (with the ones that do not count in the level) and the
  choke points with the paths each closes and the level after it, as under the graph.
- **Accessibility and print of the graph**: lines that jump over columns run through the free space between nodes, so
  they touch only their two ends; each kind of relation has its own stroke (dots, dashes, dash-dot, thickness) besides
  its hue; every node is reachable with the keyboard and has a spoken name; the graph is also written out in words for
  screen readers; in print the panel is light, fits the page and shows no controls; on narrow screens it scrolls inside
  its box and the lists stack.

## Attack paths and choke points (engine 0.16.0, assessment schema 1.2.0)
Released in package 0.5.0.
- **Paths as data.** The analysis lists the attack paths (R1, R2, R6 always; R3 and R7 when they are a chain), with
  their components, the edges between them, the sources at the start and the ways out at the end. Paths of
  experimental rules or resting on a worst case are marked and not counted (`spec/method.md`, section 10).
- **Choke points.** Each change the plan can simulate is applied on its own and the engine runs again: the view says
  which paths it closes or lowers, which edges it cuts and the level afterwards. Two new changes: unlink a copy that
  shares a git remote with a store on a path, and make an instruction store read-only for a Claude Code agent.
- **Write limits (engine).** Deny rules `Edit(~/…)` / `Write(~/…)` stop the file tools of Claude Code from writing a
  store; the shell is limited only by the sandbox `denyWrite`, where the sandbox runs (not on native Windows).
- **Assessment schema 1.2.0** adds the optional `analysis.paths` and `analysis.chokes`; earlier files stay valid.

## Catalog drafts (developer tool)
Released in package 0.5.0.
- **`npm run catalog-draft`** prepares a catalog entry with the help of a language model, offline: `prompt` writes the
  request from a local copy of the documentation (capabilities, closed list of predicates, reviewed examples); the
  developer gives it to a model of their choice and saves the answer; `import` turns the answer into an entry with
  `status: draft` only if every capability rests on a quote found word for word in the documentation, tool names
  exist in the tool list, the schema passes and nothing in the catalog matches the same thing. It prints a review
  sheet that also lists the capabilities left out, since a missing capability lowers the risk. The scan never runs it.
- **Draft entries (engine).** For an MCP server or connector whose entry is a draft, the capabilities the draft assigns
  count (not verified), and the ones it leaves out are assumed at the worst case, as for an unknown component: they
  are listed and do not set the level, and the report says what the level would be. Reviewing the entry removes them.

## Precision of the risk calculation (engine 0.16.0, collector 0.12.0)
Released in package 0.5.0.
- **The network sandbox counts only for the shell.** It limits the commands of the shell, not MCP servers (processes
  of their own) nor account connectors (they send from the cloud). The "network not restricted" point (+1) now applies
  only when the shell can send data out; egress from WebFetch, servers or connectors raises nothing, since a sandbox
  would not stop it. The "restricted network" point (−1) is gone: with the network restricted the shell already has no
  egress, and what still sends out is not limited by the sandbox. Some risks go one level down where the egress came
  only from servers or web tools (for example R1 on a platform with WebFetch and no shell: high → medium).
- **Read-only flags of MCP servers.** The collector keeps only that a server is in read-only mode, from a closed list:
  `--read-only`, a `*_READ_ONLY` variable set to 1 or true, the `X-MCP-Readonly` header, or an address ending in
  `/readonly` or asking `read_only=true`; never the other arguments or values. A new catalog condition
  (`read-only-flag`) removes what that mode turns off: E, W and A for the GitHub servers (local and remote), W and A for
  Supabase.
- **Tools that send out, pre-approved in allow.** A rule that pre-approves a tool sending data out (for example
  `mcp__claude_ai_Gmail__send_message`, or a whole server or connector with egress) makes the approval of each action
  partial, as irreversible actions already did: data can leave without asking, so R1 is not lowered. A tool the
  catalog lists without E (a search) does not count.

## Package 0.4.0 (2026-12-12)
Releases the verifiable catalog, the experimental rules, the worst case for unknown components, known malicious
packages, the transparency of phase C and the new checks of phase D (engine 0.15.0, collector 0.11.0, rules 0.16.0,
report 0.20.0, schemas 1.1.0, controls 0.4.1). Files written by 0.3.0 still load: the new fields are optional.
Summary: `RELEASE-NOTES.md`.

## Verifiable catalog and experimental rules (engine 0.15.0, collector 0.11.0, rules 0.16.0, report 0.20.0, schemas 1.1.0, catalog entry 0.2.0)
Released in package 0.4.0. Phases A-D of the plan in `ROADMAP.md`.
- **Catalog entries have a status.** `draft`: capabilities proposed, not checked on a source; `reviewed`: checked by a
  person, with `source` (document or code and the version examined) and `reviewer`, both required. An entry is verified
  only when reviewed within the 183 days before the scan (date of the snapshot, so the result stays deterministic);
  drafts, entries without a source and expired reviews are not verified, and the findings that rest on them say so.
  All 61 entries are `draft`. A first pass on the sources (`docs/revisione-catalogo.md`) added a source to 36 of
  them and corrected 9 from their documentation: new write tools of filesystem, git and the GitHub server; E for
  the URL readers of Exa, Tavily and the Everything test server; `delete_file` of Obsidian as irreversible; tool
  names of SQLite; `Monitor` of Claude Code as a shell. Deprecated packages are noted. The other 25 entries have no
  usable source yet. They become `reviewed` only after a person checks them.
- Review with the maintainer: 34 of 62 entries are `reviewed`. Supabase gains U (rows written by the users of the
  application). Playwright is split: `@playwright/mcp` reviewed (its `browser_run_code_unsafe` is as powerful as a
  shell), `@executeautomation/playwright-mcp-server` in a new draft entry. Azure and Sentry stay draft until their
  full tool lists are checked.
- Second pass: 46 of 63 entries reviewed. Azure gains E (SMS and email); Sentry gets per-tool capabilities (W, and A
  for deletions, resolving issues and changing alerts); the Atlassian remote server gains E (public links, sharing)
  and A (deletions, merges, permission changes); the Figma remote server gains U, W and A. New entry for the Stripe
  remote server. The R3 conformance cases use Redis instead of Azure, so that R1 does not mix in.
- Third pass: 52 of 63 entries reviewed (Codex CLI, VS Code agent mode, Claude Desktop browser, web search,
  scheduled tasks and remote access). Claude Desktop remote access gains A: remote sessions can run commands on the
  computer. The note on scheduled tasks is corrected: a run waits on a permission prompt, the risk is a task in Auto or
  Bypass mode.
- Fourth pass: 58 of 63 entries reviewed. Account connectors of Gmail, Google Drive and Claude Docs get per-tool
  capabilities from the tool list of a claude.ai chat: Gmail `forward` is P and E; Google Drive reading is always U
  (files shared with the user), so the connector alone has U, P and E; Claude Docs reading is U and P, delete A. The
  GitHub, Atlassian and Linear connectors are aligned to their remote MCP servers (GitHub and Atlassian gain E, W, A).
- Fifth pass: all 63 entries reviewed. The connectors of Asana, Google Calendar and Notion get per-tool capabilities
  from the official MCP documentation (U, P, E, W, A); Canva U, P, E, W; Slack gains W. Commenting in a work tool
  counts as E: the text reaches other people. Creating a calendar event sends email to any address.
- **Network sandbox and account connectors.** The network sandbox acts only on what runs on the computer; an account
  connector sends from the cloud. Its egress no longer adds the "no network sandbox" point to the likelihood of a
  leak, nor takes the "restricted network" point away. Method change: a connector with approval of every action gives
  a medium leak risk instead of high (new risk cases `rk-04` and `rk-05`); with its tools pre-approved, high instead
  of critical (three R3 connector cases).
- **Codex web search seen by default.** Codex turns web search on by default (cached mode); the collector listed it
  only when turned on explicitly, so untrusted input (U) could be missing. Now it is off only with
  `web_search = "disabled"` or, without that key, an older flag set to false.
- **Unknown components: worst case, said so** (phase B). An MCP server or account connector not in the catalog gets
  the worst plausible capabilities instead of none: a local server U, P, E, A (and W where it writes a shared space),
  a remote server U and E, a connector U, P and E. They are deduced: the findings are uncertain, name the component
  (`worst_case`) and explain the assumption. The risks and causes resting only on them are listed with their level
  and the label "componente sconosciuto", but do not set the level of the report nor the count above the threshold:
  under the overall risk and in the explanation of the level the report names the unknown components and the level it
  would reach in the worst case (`worst_case_level`). So an unknown component neither raises the level on a guess nor
  goes unseen. The remedy of such a cause is to check the component (manual). Unknown built-in tools and features get
  no capability. Method change: three conformance cases gain R1 and R3 from an unknown server, three new cases cover
  local, remote and connector; the level of the cases with unknown servers now comes from the known risks. Result and
  assessment schemas 1.1.0 gain the optional `worst_case` and `worst_case_level` fields.
- **Known malicious packages, for every package** (phase B, rule R25, rules 0.14.0). The package of every MCP server, in
  the catalog or not, is checked against the OSV list of known malicious packages of npm and PyPI (OpenSSF Malicious
  Packages, about 238,000 entries), shipped compressed as `advisories/malicious.txt.gz` (2.3 MB) and updated only with
  `npm run malicious:update`. Critical, its own supply risk (likelihood and impact 4). An entry limited to some versions
  counts only for a fixed version among them; the ecosystem comes from the command (npx: npm, uvx: PyPI). The page
  carries only the entries of the packages in the snapshot; the rules hash names the list by its digest. Known
  vulnerabilities stay limited to the packages of the catalog. Four conformance cases with a fictitious list.
- **Approval of each action as a plan step.** Removing a tool was the only change the plan could propose for some
  risks (a connector that sends out, web search next to it). The plan now proposes first "Conferma di ogni azione su
  <platform>" where a file sets it and the next scan reads it back: Claude Code (`permissions.defaultMode = default`).
  Not Codex CLI yet: `untrusted` is retired, the collector is aligned first. Its effect is measured as for the other changes: R1 goes from critical
  to high, the risk factor of the approval drops. Not proposed for clients whose approval no file sets (Claude Desktop,
  VS Code): the plan proposes only changes the engine can simulate and the next scan can check. A step that lowers the
  severity without closing a cause says so.
- **Permission settings of Codex and VS Code aligned.** Codex retired `approval_policy = "untrusted"` (0.149: Codex
  does not start with it): it was read as approval of each action, now it is logged and the approval is not assessed.
  The `granular` table is read like `on-request` (commands in the sandbox run without asking). No current Codex value
  asks before every command, so the plan does not propose one. VS Code: the starting level `assisted` of
  `chat.defaultConfiguration` is read as an auto mode; other levels are logged, not assessed (collector 0.10.5).
- **Severity and risk level side by side.** In the list of findings, under the severity of the rule, the report
  shows the level of the risk the cause leads to when it differs (for example a direct trifecta "alta" with approval
  of each action, whose risk is medium), with a short explanation: severity is how serious the combination is in
  itself, the risk level is how likely and harmful it is here, and is what sets the level of the report.
- **Coverage: approvals given in the apps.** The coverage now also names the "always ask" choices of Claude Desktop and
  claude.ai: they are kept by the app or the account, so whether a connector asks before each send is not seen, and
  for those connectors the plan can only propose to disconnect them.
- **OWASP Agentic coverage with its basis** (phase C). Under each of the ten categories the report names the rules that
  check it from the configuration, or says it rests only on experimental rules, or that no rule checks it: ASI10
  is "non coperta", with the reason, and their empty bar reads "non controllata" instead of "nessuna
  causa". Causes deduced from an unknown component or resting only on the answers are counted under each category.
- **Environment or ASCESA: where a change comes from** (phase C). Each scan keeps a short fingerprint of the
  configuration of every component (`prev.json`, `fingerprints`). At the next scan each new, changed or resolved
  cause says whether it comes from the environment (a component it involves changed), from an update of ASCESA
  (catalog, rules or engine, with the components unchanged) or from neither, for example the answers
  (`analysis.diff.origin`). The report and the document for an AI assistant show the split; with a previous scan
  without fingerprints the general note stays. `spec/method.md`, section 9.
- **ASI08 and ASI09 rest on existing rules** (rules 0.15.0). R2 (contamination reaching an agent through a shared
  space or a delegation, the path of a cascade) also refers to ASI08; R13 (a platform acting without approval)
  to ASI09, as the condition for the person to notice what an agent asks. Partial coverage: ASCESA sees the paths
  and the approval setting, not the behaviour.
- **Phase D: new checks, all experimental** (rules 0.16.0, collector 0.11.0). They are listed and do not set the level
  until the pilot measures them; only the outcome is kept, never the text.
  - **R26 Hidden text in instructions.** An instruction file, a skill or an agent definition with Unicode tag
    characters, bidirectional overrides, three or more zero-width characters, or a comment of twelve words or more
    (signal `hidden-text`). High, medium with approval of each action.
  - **R27 Automatic command that reaches the network.** Hooks, and now also the status line and the credential helpers
    of Claude Code (`statusLine`, `apiKeyHelper`, `awsAuthRefresh`, `awsCredentialExport`, `otelHeadersHelper`), are
    read for signals in the command and in the script it names: `download-run` (high) or `network` (medium). Approval
    does not lower it: these commands do not ask.
  - **Components changed between scans.** Each scan keeps short fingerprints of package, version, command and address of
    every MCP server; the next one lists the servers with the same name whose fields changed, by field only
    (`analysis.diff.components`).
- **Rules have a status.** R17, R18, R20 and R22 interpret free text or names and are `experimental`: their findings and
  risks are listed and marked, but they do not set the report level or the count above the threshold, and are counted
  apart, until the pilot study measures their precision. A new rule of that kind starts experimental. Method change:
  for the same inputs the level can be lower when it came only from these rules (one conformance case changes:
  `r17-limite-approvazione`, level from low to none).
- Result, assessment, previous scan and history schemas 1.1.0 add the optional fields `experimental` (finding, cause,
  risk) and the count of experimental risks next to the level; files written as 1.0.0 stay valid. SARIF carries the
  rule status and the unverified catalog entries as properties.

## Package 0.3.0 (2026-12-10)
Releases the dashboard (report 0.19.0) and the questionnaire levels without estimated time (engine 0.14.4, questions
0.2.1). Snapshot, assessment and answers formats are unchanged. Summary: `RELEASE-NOTES.md`.

## Dashboard (report 0.19.0)
The report keeps its content and becomes a dashboard, still one offline HTML file. Navigation moves to a sidebar
grouped by Valutazione, Ambiente and Conformità; the header stays in view with date, overall risk (hidden until the
questionnaire is done or skipped), theme and print buttons. Sections are cards. Sintesi: a row of key figures, what is at
stake, the matrix, the causes of each platform and agent by severity, what to do. "Controlli e norme" is now
Compliance: key figures, one card per norm with the gaps found (norms that do not apply are shown too, read on all
their references), all ten OWASP Agentic categories with a bar per severity, squares per reference in each norm. Rilievi
can be filtered by severity; the graph has a Reset button; About explains what each part of the anonymous summary says
and what it is used for. Print and the questionnaire gate work as before.

Every tab follows the same look: neutral surfaces, solid status badges with a shape, KPI tiles, lists as tables.
- Header: the tab shown, the scan, theme, print and "Report per AI" (highlighted; hidden while the questionnaire is
  required). Under ASCESA: "Agent Security & Compliance: Exposure Self-Assessment".
- Piano di rimedio: a table with the decision chosen from a menu in every row, a filter (all, to decide, decided) and
  "Salva decisioni" next to it, the only place where decisions are saved.
- Rischi: a probability × impact matrix with the risks as numbered dots, linked to the register beside it.
- Rilievi: one row per cause (severity, finding, component, why, certainty), filters by severity and by component.
- Stato attuale: key figures, the graph in columns (cloud and external content, folders, platforms and Internet, agents)
  with coloured relations that can be switched off, who reaches which folder (read, write, instructions), every tool
  with its five capabilities.
- Conoscenza: the index as a ring, the answers by outcome, where the scan contradicts you, the answers per question and
  component.
- Questionario: progress per level and the level of every question. Compliance: the disclaimer first. About: thanks,
  contribution, what was not seen, method and coverage.
- Low and review causes count as one "Info" segment; dark text on the light status colours; capability colours chosen
  to stay apart for colour-blind readers; narrow screens and print reviewed.

## Questionnaire levels without estimated time (engine 0.14.4, questions 0.2.1, report 0.18.6)
The level choice shows only the number of questions ("Mirato: 20 domande"), no longer "about Y minutes": the estimate
came from fixed seconds per question and per row, not from measured times. The `seconds` table is gone from
`questions/triggers.yaml` and `size` in the questionnaire keeps only `questions`. The pilot still measures the real
time of each tester.

## Package 0.2.2 (2026-12-09)
The `publish.yml` workflow stages the package (`npm stage publish`, with provenance) instead of publishing it: the version goes public only when the maintainer approves it on npm with 2FA. The trusted publisher allows staging only, the npm default.

## Package 0.2.1 (2026-12-09)
On npm: `npx ascesa`. Meant to be published from GitHub by the `publish.yml` workflow (tests on Windows, then npm with provenance, no stored token). README and landing page use `npx ascesa`. The tag exists, but npm refused the direct publish (the trusted publisher allows staging only), so 0.2.1 is not on npm. No change to engine, rules, collector or report.

## Package 0.2.0 (2026-12-09)
Releases every entry from here down to "Specification in English" included (0.1.0 was released on 2026-12-08). Summary: `RELEASE-NOTES.md`.

## Account connectors pre-approved in allow; one tool at a time (engine 0.14.3, collector 0.10.3, rules 0.12.4)
An allow rule for a claude.ai connector with irreversible actions (`mcp__claude_ai_Gmail`, `mcp__claude_ai_Gmail__trash_message`)
let those actions run without asking, but it was not recognised: the approval counted as complete and R3 went down to
medium. Connectors are now treated like MCP servers. A rule on one tool now counts only when the catalog marks that tool
as irreversible or does not list it: an allow on a read-only tool (`mcp__github__get_issue`) no longer makes the approval
partial. The remedy removes exactly the rules that count. When Claude Desktop or account connectors are present, the
coverage says that "always allow" choices made in the app windows are not in local files. Four new conformance cases
(89); the results of the existing ones do not change.

## No effort in the cause cards; About tab (report 0.18.5)
The cause cards no longer show the effort, as the remediation plan already does not: how hard a change is depends on
how each environment is used, which the tool does not know. The rules keep the field.
The Metodo tab is now About (the tab id stays `metodo`, so links keep working): it opens with a thanks and the
anonymous contribution, then method, what was not seen, coverage and the files read.

## Irreversible actions pre-approved in allow (engine 0.14.2, collector 0.10.2, rules 0.12.3, report 0.18.4)
With the mode that asks before each action, an allow rule for a destructive command with a wildcard (`Bash(rm:*)`,
`Bash(git push *)`) or for the tools of an MCP server with irreversible actions (`mcp__<server>`) let those actions run
without asking, yet the approval counted as complete and lowered R3 to medium. The approval is now partial: R3 is not
reduced and the likelihood counts it as not verified. The collector keeps those allow rules as evidence; the remedy
removes them in the simulation. Three new conformance cases (85); existing results do not change. The R3 remedy for
Claude Code says which allow rules skip the confirmation and that confirming is a mitigation, not a barrier.

The situation after the decisions is "to be confirmed" when it rests on an action to be confirmed, and speaks only of
the risks assessed: "Nessuno" instead of "Nessun rischio", with what the scan did not see left out; the text for an AI
assistant says the same and tells it not to call the environment safe. The action on credentials the agents can use
proposes first a separate identity with only the permissions needed, then logging in only when needed.

## Consistency check before 0.2.0 (report 0.18.3)
The text for an AI assistant had the old plan ("Piano per effetto": up to 5 changes ordered by effect, with the
effort). It now has the same rows as the report's remediation plan, in the same order, with what each one closes, what
the person gives up, the decision taken on it and the hypothetical situation; the assistant is told to start from the
first rows of the plan. The specification describes the remediation plan (`method.md`, section 8) and no longer says
that accepted risks do not exist; `answers.json` holds the plan decisions too. The extended example has three decisions
(two remediated, one accepted). README and landing page describe the plan as it is now. The report header says "ASCESA,
motore 0.14.1": the number is the engine version, not the version of the package.

## Situation after the decisions (report 0.18.2)
A change can leave a cause with another key (fewer components on its path): the copy of the configuration then showed
it as a new cause, left open even when every row was marked remediated. A cause with the same rule and a component in
common with one the person dealt with now counts as that cause.

## Every cause in the plan, by severity (report 0.18.1)
The remediation plan has a row for every open cause: the simulated changes (up to 8), then one row for each cause no
change closes, pointing to the remedies in the cause. Rows go from the most severe cause; the effort is no longer shown
(the internal dynamics of each environment are not known). "Cosa chiude" lists rule and component, the full title on
hover. Decisions on cause rows count in the hypothetical situation too. Sentences about how the plan is built are gone
from the page.

## Mitigate before avoiding (report 0.18.0)
The remediation plan proposes mitigations first: sandbox, revoking cloud access to folders, removing a tool the person
declared not needed, and two new actions on credentials. For credentials the agents can use (R21, R22): log in only
when needed and revoke after, never keep them in a file in clear (remove them if unused). For credential files in a
folder the agents reach (R23): move them out. Removing a tool the person may need avoids the risk instead of mitigating
it: such a step comes only for causes no mitigation closes, only if it closes one, and is marked "evita il rischio".
The shell and the file tools of a platform are never proposed for removal: taking them away means not using it.

## Remediation plan (report 0.17.0)
A new tab, "Piano di rimedio", right after the summary: the actions of the plan by effect (moved from the Rilievi
tab), presented as suggestions, each with what the person gives up ("Cosa perdi"). For each action the person chooses a
basic treatment of the risk: to decide (default), remediated, accepted, not applicable; accepted and not applicable
both accept the risk. The end of the list shows the hypothetical situation: the risk level after the actions marked
remediated, recomputed in the page on a copy of the configuration, without the accepted risks, which are listed apart
with their level and stay in the register. Decisions are saved in `answers.json` (`treatment`, by step key) and last as
long as the action is in the plan. An action declared remediated and still in the plan at the next scan shows "Dichiarato
rimediato nello scan precedente ma ancora presente". The summary says what the first actions close and links to the
plan. In a redacted report the folders in the decision keys are placeholders, as are those of `grants_needed`.

## Anonymous contribution (report 0.16.14)
The report's Metodo tab has a "Contribuisci" section: an anonymous summary of the scan, shown in full, that the person
can copy, send as a prefilled GitHub issue (form `contributo.yml`) or download as `contributo.json`. The scan writes no
contribution file and ASCESA sends nothing. The summary is built by listing what goes in: versions, operating system,
platform kinds and versions, unknown packages started by a package manager (public names only; private images,
local commands and remote servers are only counted), coverage statuses, uncertain items by source, findings per rule,
questionnaire discrepancy counts per question (never the answers) and an anonymous computer id derived from the local
salt. Schema: `schemas/contribution.schema.json`. `npm run aggregate` joins contributions into `contributi.md`, one
computer counted once.

## Specification in English (rules 0.12.2)
The specification (`spec/`) and the conformance suite README are in English. The pages are renamed: `rules.md`,
`method.md`, `formats.md`, `limits.md`, `out-of-scope-1.0.md`. The normative text of the rules (`spec` in
`rules/rules.yaml`) is in English; findings, severities and remedies do not change. The examples page on GitHub Pages
is a table in English.

## Wording (rules 0.12.1)
Small wording changes in rule and catalog texts. No change to findings, severities or remedies.

## Inferences are not presented as proven vulnerabilities (report 0.16.13)
A cause that rests on uncertain elements opens with "Da confermare": it is not a demonstrated vulnerability but what
the configuration would allow if the uncertain elements were true, and it lists what to check (tools deduced from the
catalog, items seen only as a trace, questionnaire answers, what cannot be seen from the computer). The severity is
not lowered. With an uncertain worst cause the level reads "perché, se gli elementi incerti sono veri, …". The text for
an AI assistant tells it to present such causes as hypotheses and carries the same checks; in SARIF an uncertain
finding's message starts with "Da confermare".

## Claude Desktop Store build: the configuration the app reads (collector 0.10.1)
With the Store (MSIX) build Claude Desktop reads only the configuration in
`%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude\`. When a `%APPDATA%\Claude\claude_desktop_config.json`
was there too, the collector read that one, so servers, preferences and folder grants could be those of a file the app
does not use. The Store folder now comes first; the other file is listed in the coverage as "skipped" (not read by the
app). VS Code discovery from Claude Desktop uses the same file.

## OWASP references open their causes (report 0.16.12)
In the OWASP table a click on a reference opens, below its row, the list of its causes with severity, each a link to
its card.

## Clearer label for remedies that cannot be simulated (report 0.16.11)
"non simulabile: lo verifica la prossima scansione" becomes "effetto non calcolabile in anticipo: applica il rimedio e
rilancia la scansione per verificarlo".

## OWASP references in Controlli e norme (report 0.16.10)
A table "OWASP Top 10 for Agentic Applications" after the table of the norms: only the references cited by the rules
of the causes found, with title, a description of our own and the number of unique causes (one cause counts once per
reference).

## Evidence, inference, declared, not available (report 0.16.9)
Every cause card has one line "Su cosa poggia" that replaces "Incerto": what was read in the configuration
(Evidenza), what is deduced from the catalog or seen only as a trace (Inferenza), what comes from the questionnaire
and is not verified (Dichiarato), and what cannot be seen from the computer (Non disponibile). Empty kinds are left
out; the same line for a later cause becomes "gli stessi elementi della causa sopra". Declared items moved there
from "Dalle tue risposte". The text for an AI assistant says the same for each cause. One function
(`src/report/basis.ts`) for both.

## Controls counted per control, uncertainty spelled out (report 0.16.8)
From an assistant reading the report: "36 of 64 controls" counted elements, not controls, and "incerta" was read as
doubt on what had been found.
- A control is a rule and counts once: "17 controlli applicabili: 11 valutati per intero, 4 in parte, 2 non
  valutati", with where the evaluation is missing and why (not visible from the computer, no answer, no setting).
  Summary: "15 su 17 controlli tecnici valutati".
- An uncertain cause says what it rests on: which elements come from the catalog or are only a trace; the rest is
  read in the configuration. In the cause cards (once, then "gli stessi elementi indicati sopra") and in the text for
  the assistant ("incerta solo per: ...").

## Stato attuale, cleaner (report 0.16.7)
- Approval without a forced confirmation is a plain line inside each platform ("Conferma di ogni azione: nessuna
  impostazione la rende obbligatoria..."), no longer a label on every row; agents follow their platform.
- Legend of the capabilities (U, P, E, W, A) above the tools of each component.
- Text uses the full width of the page, like tables and boxes.
- Removed "E se... prova una modifica" and "I collegamenti in forma di testo" (the actions stay in the recommendations).

## Clearer approval, inventory without framework codes (report 0.16.6)
- "Approvazione non verificata" is now "nessuna conferma obbligatoria per ogni azione", explained once above the tools
  of each component: no setting forces a confirmation before each action, so the mode can change between sessions;
  it is a fact of the configuration, not a limit of the assessment, and until it is there severities are not lowered.
- Inventory: no NIST CSF categories and codes in the text and the headings.

## Controls and norms, leaner (report 0.16.5)
- The note and the explanation are one block across the full width. Standards are not explained: no "volontaria",
  no edition, no "vincolante solo se..."; whether a norm applies is shown only for laws and contracts, where it is a
  real question. "Obblighi toccati" is now "Riferimenti con scostamento".

## Self-assessment, for information only (report 0.16.4)
- Controls and norms: one note says that this is a self-assessment for information only, not a conformity check or a
  legal opinion, and that an official assessment needs a qualified auditor. The "mappatura non validata" labels and
  the review details on every norm are gone, from the page and from the text for the assistant.

## ISO/IEC 27001 in full (engine 0.14.1, controls 0.4.0, report 0.16.3)
- ISO/IEC 27001 is used in full, like ISO/IEC 42001: clauses 4-10 one by one and the 93 controls of Annex A, titles
  reformulated in Italian, numbering taken from the licensed copy (07/12/2026). Gap analysis for both norms: targeted
  until the extended level is answered, full after. This replaces the 27001 limited to the controls the agents touch.
- Mappings: the ranges A.5.19-A.5.22 and A.5.24-A.5.26 and the block "Clausole 4-10" are split into single references.

## ISO/IEC 42001 as the reference norm (engine 0.14.0, controls 0.3.0, report 0.16.2)
- ISO/IEC 42001 applies in every profile, personal included, and comes first in the report, in the summary and in
  assessment.json. Its declaration-only questions (extended level) are asked in every profile.
- ISO/IEC 27001 enters only where the accesses of the agents fall in its perimeter: the references whose controls
  are seen in the configuration (with evidence, partial or absent). Otherwise it does not apply. A control lists only
  the references in the scope of their norm.

## One home for each piece of information (report 0.16.0)
From the first real report: the same facts were written up to six times. Now each one is said once, elsewhere a pointer.
- Cause cards: one explanation. The short story ("Come potrebbe succedere", with the button to play it on the graph)
  replaces "Perché" in the card of its cause, no longer a section of its own; the scan evidence is not repeated when
  it says the same; the engine detail in English is gone (it stays in assessment.json).
- A list of tools is spelled out once; later sentences say "(strumenti elencati sopra)". A second cause of the same
  rule points to the first for its meaning, general remedy and closing condition. A fix with a file, key or block
  already shown points to the cause that shows it.
- Uncertain elements, catalog entries without a source and how declarations count: said once above the causes, in a
  closed block. The documentation check of a key in short, with the source on hover.
- Controls run: the outcomes grouped (one line per outcome and reason) and closed by default; the failed ones are the
  causes above.
- Tools of each component moved to Stato attuale; an agent that uses the tools of its platform says so in one line.
- Inventory: sessions and routines with the same reach are one row. Risks: only the ones that changed since the
  previous scan are labelled. Method: what was not seen is listed once; the annex of the answers is printed only.
- Rilievi of the first real report: from about 52,000 to 28,000 characters, with nothing lost.

## One download for the assistant (report 0.15.5)
- The report has one visible button, "Scarica il report ottimizzato per AI", with a short note (report 0.16.1: shorter): plain text written
  for an assistant, about 15 KB instead of the 700 KB page. A page built with --redact embeds the anonymous text;
  per-assistente-ai-anonimo.md is still written by the scan, for sharing.
- The version table of the specification was out of date (engine, rules, report) and its test matched anything:
  fixed both.

## Norms verified on the official texts (controls 0.2.1)
- GDPR, AI Act, DORA and NIS2: every reference checked on the Italian text from EUR-Lex (28/11/2026); all found with
  consistent titles. The AI Act is checked on the published text, not on a consolidated version. Every norm is now
  verified on its official text; none is left on a secondary source.

## Simulated pilot, scenario 07: credentials around the agents (engine 0.13.0, rules 0.12.0, report 0.15.4, collector 0.10.0)
A fictitious DevOps engineer with production access; each fix is reproduced on fictitious home folders in
`src/collect/pilot-sim-2.test.ts`, organised differently from the scenario.
- Collector: credentials of cloud and developer tools in the home folder (AWS, Kubernetes, Azure, Google Cloud, Docker,
  git, netrc, npm, PyPI, SSH): whether they exist, whether values are written in the file or kept by a helper, names
  of profiles, contexts and subscriptions and the default one. Never keys, tokens or fingerprints of those files.
  Variables that choose an identity (AWS_PROFILE, KUBECONFIG, K8S_CONTEXT...) in settings and servers are kept by name
  and value (a name, not a credential).
- R21 "Cloud and developer credentials usable by the agent": the platform runs commands or reaches their folder. High
  with untrusted input, medium otherwise or with approval of each action.
- R22 "Agent acting with a production identity": the identity chosen in settings or servers, or the default of a
  reachable store, is a production one by its name; critical when the name also says administrator.
- R23 "Credential files in folders the agents reach": one level of subfolders of the reached folders, by file name
  (.env, Terraform state; examples excluded) and age; high when nothing changed for 180 days. MCP files of projects no
  platform lists are read as configured but not running, so their credentials count (R12).
- R24 "Git trusts every repository": safe.directory = * with a platform that runs commands.
- Knowledge: a component with a tool the catalog does not classify has no verifiable "no" for its capabilities.

## Reading the first real report (engine 0.12.2, report 0.15.3)
- Grants question: it asks about the permission in the app settings. A "yes" on a folder the cloud reaches another
  way (a repository with a remote, a synced drive, or a space declared written by the cloud) is not verifiable, no
  longer a wrong belief.
- Comparison with the previous scan: prev.json records engine, rules and catalog; when they changed, or are unknown,
  the report says that part of the differences may come from the update and not from the configuration.
- Text for the assistant: grantees in plain words ("6 sessioni remote", "scrittori dichiarati nel questionario"), not
  covered areas in Italian, "X uses the tools of Y" notes grouped (also in the report).
- Two folders of the same remote repository on a path: the finding says they are copies of one repository and how
  one reaches the other.

## Fix (report 0.15.2)
- One click on the AI buttons saved one file per redraw of the page (85 after a questionnaire): the page listeners are
  now added once. page-check counts the files saved by one click.

## Report for an AI assistant, with names or anonymous (report 0.15.1)
- Two downloads: "Scarica report ottimizzato per AI" with the real names of folders, projects and accounts, for the
  person's own assistant (per-assistente-ai.md), and "Scarica versione anonima" with placeholders, to share
  (per-assistente-ai-anonimo.md). Both say that no password or token value is in them: ASCESA never keeps them.
  A report made with --redact carries only the anonymous one.

## First real use after the pilot (engine 0.12.1, rules 0.11.1, report 0.15.0, collector 0.9.1)
- A folder named by a configuration but no longer on disk is marked `missing`. A cloud grant left on such a folder
  (R9) is low and explains why it still counts: nothing is exposed today, but whoever recreates the folder gets the
  grant back. The questionnaire keeps the plain folder name: the person may not remember deleting it. Notes on a
  finding are shown as "Da sapere".
- "Stampa la sintesi per chi decide" replaced by "Scarica report ottimizzato per AI": the page embeds the redacted
  document for an AI assistant (the same as per-assistente-ai.md) and saves it as a Markdown file.
- Controls and norms: by default only the deviations; "Tutto" adds the controls not evaluated and the norms that do
  not apply. A link to something hidden by the filter shows everything. page-check tests the filter and the button.

## Simulated pilot, scenarios 04-06 (engine 0.12.0, rules 0.11.0, report 0.14.5, collector 0.9.0)
Three fictitious users (a vibecoder and an AI engineer on Windows, a legal consultant on macOS); each fix is reproduced
on a fictitious home folder in `src/collect/pilot-sim-2.test.ts`.
- Perimeter: a path reaches the stores at or under it, no longer the folder around it. A server limited to a database
  or a sub-folder does not write the rest of the folder nor the instructions kept there (false R6 and R3 before).
  An instruction, skill or agent file is also guarded by the deepest store holding it: a server on the home folder
  can rewrite `~/.claude/CLAUDE.md`.
- A folder the instructions call untrusted (several languages) stays a space but is no longer a source of instructions.
- Folders synced by a cloud drive app (iCloud Drive, OneDrive, Dropbox, Google Drive, Box), when an agent reaches
  them, become stores of kind `cloud-drive`: content written by others, as an uncertain element with the assumption
  stated in the finding.
- Questionnaire: new question on MCP proxies or gateways, verified against how the servers are started (a policy file
  no server goes through filters nothing; an unknown server makes it not verifiable).
- Connector answers match in any spelling (Google Drive / google-drive). A "no" against a trace no longer removes the
  connector: it stays as an uncertain element, to check in the web account.
- R20 "Instructions that tell the agent to obey its documents": an instruction file, a skill or an agent definition
  says to follow the instructions found in the documents it works on (several languages, negations excluded), and
  untrusted content reaches the agent. High. Agent definitions now carry signals too.
- Personal data named in the instructions (dati anagrafici, personal data, copied from real documents) against a
  "no personal data" answer: shown as something to check, not as a wrong belief.
- R12 is high when the file with the credential is inside a git repository. Catalog: Qdrant MCP server.

## Simulated pilot, scenario 03 (engine 0.11.0, rules 0.10.0, report 0.14.4, collector 0.8.0)
A fictitious developer on Windows with five platforms; each fix is reproduced in `src/collect/pilot-sim.test.ts`.
- R19 "One platform reaches several projects at once": a server, or the servers of the user with the sandbox writable
  roots, reach two or more projects (repositories and folders a platform works in, the innermost kept). High with
  repositories of different owners or untrusted input, medium otherwise. Detected from the configuration, no
  questionnaire answer needed.
- The native-Windows sandbox exception applies to Claude Code only; Codex CLI on Windows has its own sandbox, which
  counts when `[windows] sandbox` names one.
- Servers configured but not approved (project `.mcp.json`) are kept as `pending_mcp`: not assessed as active, but
  their credentials written in the file count (R12) and the report says what approving them would add.
- VS Code reads `.vscode/mcp.json` also in the project folders the other platforms list, when the list of the
  folders opened in VS Code is missing.
- A browser profile given to a server (Chrome, Edge, Brave, Firefox) is a credential store: R7 when the platform
  reads untrusted content.
- "Not covered" says that the effective permissions of credentials are not in any file.
- R18 no longer fires on "do not modify production databases": the verbs count only with files, code or the
  repository as object. R6 no longer counts a sub-agent of the same platform as an outside writer.

## Simulated pilot, scenario 02: instructions and permissions (engine 0.10.0, rules 0.9.0, report 0.14.3, collector 0.7.0)
Compared with the expected results of scenario 02; each fix is reproduced in `src/collect/pilot-sim.test.ts`.
- R17 "Instructions that run downloaded code": an instruction file or a skill tells the agent to download code and run
  it (piped to an interpreter, by substitution, or saved and then run), on a platform that can run commands. High,
  medium with approval of each action. The collector now reads skill texts too, in memory only, and keeps a signal.
  Commands, not words: a table naming curl and python is not a command.
- R18 "Agent described as read-only with tools that write or act": the definition says read-only (several
  languages) while its tools give W, A or E. Medium.
- A shell allow for a network command with any argument (`Bash(curl *)`, `Bash(wget:*)`) cancels the approval:
  data can leave without asking.
- Sub-agent files: tool lists in YAML block form (`tools:` then `- Read`) and in brackets are read; before, such an
  agent was taken as having every tool of its platform.
- Document for an AI assistant: the credential risks name the file; plan steps that close no cause say what they do
  instead of "closes 0 causes". Redaction keeps standard configuration file names (`config.toml`, `.mcp.json`).

## Simulated pilot, scenario 02 (collector 0.6.0)
A fictitious developer on macOS with Claude Code, Cursor and Codex CLI.
- Codex CLI is read (it was only "found, not read"): approval policy (`on-request`, `on-failure` = no approval of each
  action, `never` = none, `untrusted` = asks), sandbox mode with network access and writable roots, trusted projects,
  MCP servers with their credentials. New catalog entry for its tools. Small TOML reader without dependencies; a
  malformed file is unparsable, not half read.
- A client installed but not read (Continue) is listed under "not covered" in the report, not only in the places checked.

## Fixes from the simulated pilot, scenario 01 (engine 0.9.2, rules 0.8.1, report 0.14.2, collector 0.6.0)
A fictitious freelance consultant on Windows, written blind by another model with its own expected results
(`pilota-simulato/`); each fix is reproduced on a fictitious home folder in `src/collect/pilot-sim.test.ts`.
- Credentials in the start command of a server: a password inside an address (`postgresql://user:password@host`), a
  credential option with its value (`--api-key …`), `NAME=value` pairs and well-known token shapes, also in the query
  of a server address. New secret kind `arg`; R12 counts it. Names only, never values.
- A server variable, header or settings variable counts as a credential only when its value is written in the file and
  its name or shape says so: references (`${VAR}`) and identifiers (`SLACK_TEAM_ID`, regions, ports) no longer do.
  `KEY` and `PAT` count as whole words (`PATH`, `KEYBOARD` no longer match).
- VS Code: agent mode (`chat.agent.enabled`) is a platform with its own tools (terminal, fetch, files; new catalog
  entry); the folders VS Code lists in `workspaceStorage` are its projects, with their `.vscode/mcp.json` servers;
  `chat.mcp.discovery.enabled` adds the servers of Claude Desktop, Cursor and Windsurf; `chat.tools.global.autoApprove`
  = true is "no approval". Without the folder list the coverage says the project servers were not seen.
- Claude Code: deny and ask rules of one project no longer count for the whole platform; only the ones every listed
  project has (allows and modes still count everywhere, conservatively). The others are logged in the coverage.
- Connectors: names in other spellings (`google-drive`, `claude.ai Google Drive`) match the catalog; new GitHub
  connector entry. The questionnaire offers one option per connector.
- Questionnaire: the sandbox counts as active only where it runs (not on native Windows), so "yes, it is in a sandbox"
  is a wrong belief there; a "no" against a connector with a local trace is shown as "to check", not as a wrong belief
  (the trace does not prove the present). The document for an AI assistant lists the wrong beliefs and what to check.

## Fixes from the first real use (engine 0.9.1, report 0.14.1, collector 0.5.1)
- The questions and the knowledge block come from the scan without the answers: answering a question (a connector,
  the writers of a space, what a cloud agent writes) no longer makes it disappear or changes the other questions, and
  a declaration can no longer confirm itself as knowledge. Only the context answers switch norms, and their questions,
  on or off.
- Summary: answers without the knowledge block say so, instead of "questionario non compilato". The page and the scan
  say where answers.json goes (the browser saves it in the downloads folder).
- The scan picks up answers.json from the downloads folder (the newest one, when newer than the one in the output
  folder) and copies it into the output folder; `--answers <file>` names it explicitly. No more moving it by hand.
- The same file read twice counts as one place checked.
- Document for an AI assistant: parallel grants and shared accounts are listed, not shown as a chain.
- `npm run page-check -- <report.html>`: the questionnaire answered from start to end in headless Chrome, checking
  script errors, answers kept and questions stable.

## Document for an AI assistant (report 0.14.0)
- `per-assistente-ai.md` written by every scan (`<name>.ai.md` by `report`, and with each public example): the
  assessment in about 15 KB of Markdown instead of the 676 KB page, always redacted, with instructions for the assistant
  (what the findings mean, what it must not conclude), overall risk, risks, causes grouped by rule with the remedies
  for the platforms involved, plan, controls and norms, knowledge, comparison, what was not seen.

## References of the norms checked on public sources (controls 0.2.0)
- Numbering and titles of the references checked on 2026-11-18 (field `check` in `controls/norms.yaml`): GDPR, AI Act,
  DORA and NIS2 on secondary sources that reproduce the final text (EUR-Lex cannot be read automatically), all
  consistent; NIS2 transposition (d.lgs. 138/2024) on the Gazzetta Ufficiale; ISO/IEC 27001:2022 (with Amd 1:2024)
  and ISO/IEC 42001 Annex A on secondary lists, consistent; ISO/IEC 42001 clauses 4-10 and PCI DSS not checked (no
  public source readable). The report and `docs/riferimenti-da-verificare.md` say so; nothing counts as verified on
  the official text, and the mappings stay "not validated" until a review sheet is filled.
- Then verified on copies of the official texts provided by the user (2026-11-18): ISO/IEC 27001:2022, ISO/IEC 42001:2023
  (clauses 4-10 and the whole Annex A) and PCI DSS v4.0.1, all references found; title of PCI DSS 8.2.1 corrected (it
  concerns users). EU acts remain checked on secondary sources only.
- Author in CITATION.cff; DCO sign-off required; example reports published in `docs/esempi`.

## Tappa 7: specification, validation, publication (spec 1.0, engine 0.9.0, rules 0.8.0, report 0.13.0, schemas 1.0.0)
- Specification in `spec/`: rules (generated from the new `spec` block of each rule: condition, evidence, exceptions,
  rationale), method (risk, level, knowledge index with properties and worked examples), threat model and limits with
  the assurance level, file formats, what stays out of 1.0, version policy and how to cite.
- Schemas for every file: answers, complete export, previous scan, history, anonymous summary, conformance case and
  expected result, pilot results. Every file written carries `$schema` and `schema_version`; `history.json` is now an
  object (plain lists still read).
- Complete export `assessment.json`: everything the report shows (result, risks, controls and norms, knowledge, plan,
  comparison, history, questionnaire) with versions and SHA-256 fingerprints of snapshot, catalog, rules, archive of
  known vulnerabilities, controls, questions and answers. The engine fingerprints are SHA-256 now (finding ids stay
  FNV-1a). The report footer shows the fingerprints; the example lists the files read with theirs.
- Optional Ed25519 signatures (`ascesa sign keygen|manifest|sign|verify`) of a report or of the release manifest.
- Conformance suite in `conformance/` (56 synthetic cases: positive, negative and boundary for every rule, worked
  examples of the method), with intent written by hand and expected results; `npm run conformance`.
- Property tests: determinism (also with elements in another order), monotonicity, remedies, report numbers against
  `assessment.json`, bounds, never passed by absence.
- Pilot study kit in `docs/pilota/`: protocol, expected-result and review forms, knowledge index stability and
  sensitivity, results format.
- Public examples in the three levels and the two profiles (`npm run examples`); `CONTRIBUTING.md`, `CITATION.cff`.
- Fixes: text decoded twice in two notes of the engine; the remedy of R9 did nothing on a folder without a store;
  on native Windows the remedies of R1 and R2 did not close a trifecta through the shell (now: deny the shell, or
  WSL2); the remedy of R3 did not remove a broad shell allow that cancels the approval; the version of the controls
  was shown as "controls 24 · 7 norme".

## Tappa 6: structure of the report and trend (report 0.12.0)
- Tabs: Questionario, Sintesi, Stato attuale (platforms and agents, graph, inventory), Rilievi (findings,
  recommendations by effect, scenarios, checks run, components), Rischi, Controlli e norme, Conoscenza (index, trend,
  comparison with the previous scan), Metodo (method, what was not seen, coverage, appendix, annex).
- Summary for whoever decides: overall risk, one sentence on what is at stake with the current configuration, six key
  numbers, what is at stake by kind of risk without details, the probability x impact matrix. No list of actions.
- Matrix and register speak of impact, not consequence; probability and impact in words (bassa, media, alta, critica;
  basso, medio, alto, critico); cells show the level of risk and how many risks of this assessment fall in them.
- Trend as small multiples (risk level, risks above the threshold, open causes, knowledge index), one chart per measure.
- `--summary`: anonymous summary of an assessment; `ascesa aggregate`: first session against latest for several
  environments, with distribution and median.
- The bundle refuses imports with an alias, which would break the page.

## Tappa 5: common controls, gap analysis ISO/IEC 42001, impact on the norms (controls 0.1.0, report 0.11.0)
- One set of 24 common controls (`controls/controls.yaml`), each mapped once on GDPR, AI Act, DORA, NIS2, PCI DSS,
  ISO/IEC 27001 and ISO/IEC 42001 (`controls/norms.yaml`), with a reason for every mapping. Replaces `rules/compliance.yaml`.
- States: implemented with evidence (only with a positive proof read in the configuration), implemented by
  declaration, partial, absent, not applicable, not evaluated. Findings on a control are a deviation ("scostamento
  rilevato"); a declaration contradicted by a finding is shown, and the finding wins.
- Controls that the configuration cannot show are evaluated only by declaration: one question each in the extended
  level, by area, for the norms not switched off and in the organisation profile only.
- ISO/IEC 42001: whole Annex A and clauses 4-10 (titles reformulated, edition presumed 2023), every reference covered
  by a control (checked by the validator). "Targeted gap analysis" until the extended level is answered.
- Norms: applicability from the gates (sector and size for DORA and NIS2; AI Act deployer obligations only for
  high-risk uses), edition and date of verification of the references. Per norm, the obligations with a deviation.
- Review sheets in `controls/reviews/` (reviewer, qualification, scheme, date, outcome, author of the tool, second
  signature); without a filled sheet a mapping is "not validated". `npm run refs-doc` writes the list of references
  to check on a licensed copy of each norm (`docs/riferimenti-da-verificare.md`).

## Tappa 4, second correction: an assessment is a picture (report 0.10.0)
- Accepted risks removed (`accepted.json`, the form in the report, the chips, the effect on level, counts and
  knowledge): ASCESA does not manage risk. Whoever uses it does.
- Comparison between scans only: each risk is new, or present in the previous scan too with the same, lower or higher
  values; risks no longer present are listed. Previous causes: no longer present, present with lower values, present
  as before. `prev.json` now keeps the risks of the scan.

## Tappa 4, correction (report 0.9.0)
- ASCESA assesses risk, it does not manage it: treatment, risk owner, review date and residual removed from the
  register; identification, analysis and evaluation against the threshold remain. The next scan shows the effect.
- One disclaimer only, in the method and in the footer; the repeated ones in the tabs removed.

## Tappa 4: risk following the ISO 31000 process (engine 0.8.0, report 0.8.0)
- Risks are possible scenarios (source, event, consequence), not incidents, with one or more findings as causes. One
  risk per scenario and subject (data leak, irreversible actions, altered instructions, cloud access, readable
  credential...); weaknesses of a platform's settings are contributing causes of its risks.
- Likelihood (1-4) only from exposure and settings read in the configuration: direct trifecta 3 points, indirect 2
  or 1 by number of steps (likelihood at most 3), approval proved / unverified / absent, network sandbox, automatic MCP
  approvals, unpinned or vulnerable packages. Knowledge of the user is a separate indicator shown next to the risk,
  never part of the likelihood (decision A).
- Consequence (1-4) from the kinds of data declared for the spaces touched (not declared = 2) and irreversible
  actions: it now discriminates.
- Level = likelihood x consequence on a 4x4 matrix, labels modelled on NIST SP 800-30. Acceptance threshold set in the
  questionnaire, default medium; the level of the report now comes from the risks.
- Register: description, causes, assets, likelihood and consequence with their factors, level, owner, treatment
  (reduce above the threshold, accept within it), actions of the plan, residual risk computed by applying the remedies
  of all the causes to a copy of the snapshot, review date. Method declared in the report, with NIST AI RMF
  GOVERN 1.3, MAP 5.1, MEASURE 2.7, MANAGE 1.2.
- Trend: level from the risks and number of risks above the threshold.

## Tappa 3: questionnaire driven by the scan (engine 0.7.0, rules 0.7.0, report 0.7.0, questions 0.1.0)
- Declarative table `questions/triggers.yaml`: trigger -> question -> controls. Every question has a trigger found in
  the scan (finding, uncertainty, asset, gate, novelty) recorded in the data, says why it is asked and what it changes.
- Three levels: base (gates and knowledge), targeted (default, at most 15 questions ordered by risk), extended (the
  rest by area, skippable by block). The page shows "X questions, about Y minutes" for each level.
- Gates and profiles: use, sector, size, personal data, card data, AI role, high-risk area. A norm switched off by a
  gate asks nothing; the personal profile has no questions on ISO/IEC 42001, DORA, NIS2.
- Knowledge block from the inventory, present with no findings too: an explicit yes / no / don't know per item; items
  left empty do not enter the index; "don't know" never subtracts. New elements since the previous scan come first
  ("did you know?"). The block precedes the targeted questions and is locked once closed.
- Over time: environment changed and knowledge changed are told apart; states known, blind spot, wrong belief,
  forgotten, new and not known. Answers older than 90 days are reported and not reused.
- Owners (3.6): asked per platform, agent and space, with responder and date; R15 evaluated once owners are declared.
- R4 (least privilege) now evaluated from the answers: a capability declared not needed is a finding, with a remedy
  checked by the engine; declared needed passes by declaration; no answer is "not evaluated".
- Answers file version 2; version 1 files are still read.

## Tappa 2: complete vulnerability assessment (engine 0.6.0, rules 0.6.0, collector 0.5.0, report 0.6.0)
- Controls run: the result lists every rule on every subject with its outcome (passed, failed, not applicable, not
  evaluated); the report shows the list and declares "evaluated X checks out of Y applicable". A component not
  visible from the machine is never "passed".
- Versions: the collector reads the version fixed in the start command of MCP packages and whether it is pinned.
- Known vulnerabilities: archive from OSV in `advisories/advisories.yaml`, updated only by `npm run
  advisories:update` (the only command that uses the network); the report declares source and date.
- New rules: R11 unpinned MCP package, R12 credential written in a configuration file, R13 actions without approval,
  R14 MCP tools approved automatically, R15 element without a declared owner (evaluated once owners are declared),
  R16 version with a known vulnerability. The mockup gains one finding (R12): 13 in all.
- Catalog provenance: optional source, version examined, reviewer and criteria per capability; an entry without a
  source is "not verified" and the findings resting on it say so. All 57 entries start as not verified.
- Remedies: Claude Code keys checked on the current documentation (2026-11-14) and marked as such; keys of other
  products marked as not checked. Bash rule syntax aligned with the documentation.
- Correction: on native Windows the Claude Code sandbox does not run. The engine no longer counts it as a network
  boundary there, the what-if does not offer it, and the remedies for Windows say what to do instead.

## Tappa 1: internal consistency (engine 0.5.0, rules 0.5.0, collector 0.4.0, report 0.5.0)
- Plan by effect: combinations of two or three changes when no single one closes the cause that sets the level; the
  plan says when none exists; each step tells what it closes alone and what only with the steps before; changes on
  elements not read in the configuration are marked "to confirm first" and never precede confirmed ones of the same
  severity.
- Remedies checked by the engine: each remedy carries a `patch` applied to a copy of the snapshot; the report says
  whether it closes the cause, narrows it, or cannot be simulated. R2 and R3 remedies completed.
- Approval: no state without file, key and value; an agent with its own tool list takes only the state that concerns
  its tools.
- Accepted risks: one rule for level, bar, counts and outcomes; outcomes are closed, partly closed, accepted, still
  open ("not applied" removed: the scan cannot see an attempt).
- Trend: always includes the current scan, with the same counts as the level.
- Platforms show product and version (collector reads the installed version where available).
- Scenarios: one per kind of cause, citing only the inputs the component has.
- Italian of generated texts (dell'11, ad Assistente, kind of space, feminine agreement for causes).
- Annex with questionnaire answers and accepted risks, printed with the report.
- Graph: legend limited to the kinds of line drawn; parallel edges spread evenly in their corridor.

## Engine 0.4.0 (from 0.2.0)
- 0.3.0: uncertain elements limited to those in the evidence (or that make a component a source or a writer); R6
  confidence judged per instruction store; notes and "not evaluated" reasons in Italian.
- 0.4.0: a space declared "only I write here" lowers a finding by one level only when no exposed writer was found
  there; otherwise the finding records the contradiction and keeps its severity. Declarations never raise confidence.
- New `analysis` module: calibration questions and knowledge index (M1), interventions, what-if and plan by effect
  (M3), comparison with the previous scan and remedy outcomes (M4, M5), accepted risks valid at the scan date, weight
  of the data per space (M6), level over open causes.

## Rules 0.4.0 (from 0.2.0)
- Explanations limited to what the configuration shows (R1, R3, R8).
- Concrete remedies per platform: file, key, value, block to copy, space involved, effort (F1).
- `check`: what the next scan verifies to call a remedy applied (M5). Schema updated.

## Compliance 0.4.0 (from 0.2.0)
- A requirement is met only with a positive proof in the configuration; otherwise "not assessable". Components not
  visible from the machine are never counted. No percentages: "N of M checks verifiable from the configuration".
- No score while applicability is "to be determined".
- A reason for every mapping. PCI DSS 6.5.1 removed; GDPR Art. 5(2), ISO 42001 A.10.3 and the requirements without
  rules moved to "to verify outside the configuration".
- GDPR judged on the spaces declared to hold personal data of other people (M6).

## Collector 0.3.0 (from 0.2.0)
- For each file read: SHA-256 fingerprint, last modification and the keys used with their value (M7). Values of keys
  that may hold a secret, an address, a command, arguments or a URL are not kept.
- The home folder is written as `~` in every text of the snapshot, including permission rules and encoded project
  folder names: no user name in the snapshot.

## Report 0.4.0 (new component)
- 0.3.0 (phase 1): method and scope, severity scale and level formula, print and "expand all", evidence in Italian
  from structured fields, reasoning line, parallel accesses as lists, coverage aligned with "what we did not see",
  compliance without percentages, graph with wrapped labels, edges in free corridors, line styles, text list,
  `--redact`.
- 0.4.0 (phase 2): calibration questions and knowledge against evidence in the summary; data kinds per space;
  observed against declared in each cause; plan of actions by effect; what-if toggles under the graph; scenarios
  played on the graph; "what changed", remedy outcomes and trend; accepted risks (`accepted.json`); one-page summary
  for decision makers; appendix of evidence; exports `result.json` with schema and `findings.sarif`.
