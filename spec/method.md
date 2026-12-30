# Method 1.0: risk, level, knowledge index, remediation plan

Specification of the calculation. The reference code is `src/engine/risk.ts` (risk and level) and `src/engine/analysis.ts` (knowledge); the worked examples are checked by the conformance suite (`conformance/`). License CC BY-SA 4.0.

ASCESA **assesses** risk: it identifies it, analyses it and compares it with a threshold. Of risk treatment it offers only a basic step, in the remediation plan (section 8): for each suggested action the person marks it remediated, accepted or not applicable, and sees the hypothetical situation that follows. No risk owner, review date, reason or transferred risk: whoever uses ASCESA manages the risk; the next scan shows the effect.

Declared references: the ISO 31000 process (context, identification, analysis, evaluation), level labels as in NIST SP 800-30, NIST AI RMF activities GOVERN 1.3, MAP 5.1, MEASURE 2.7. ISO 31000 does not prescribe a method: this one is ours and we say so.

## 1. From finding to risk

A **finding** is a condition that holds on the configuration (see `rules.md`). A **cause** groups the findings with the same thing to fix. A **risk** is a possible scenario (source, event, consequence) with one or more causes: not an incident.

| Scenario (`kind`) | Causes that open it | Subject |
|---|---|---|
| `leak` data leak | R1, R2, R7, R28, R32 | the component |
| `integrity` irreversible action | R3, R17, R22, R27 | the component |
| `instructions` altered instructions | R6, R20, R26 | the component that reads them |
| `cloud` folder open to the cloud | R9 | the folder |
| `credential` credential within reach | R12, R21, R23 | the file (R12), the folder (R23), the component with the credentials it can use (R21) |
| `supply` known malicious package | R25 | the component that starts it |
| `accountability` actions that cannot be attributed | R8 | the identity |
| `unknown` unclassified item | R5 | the component |
| `governance` items without an owner | R15 | single: `owners` |

Setting **weaknesses** (R4, R10, R11, R13, R14, R16, R18, R19, R24, R29, R30, R31) do not open a scenario of their own: they are added as causes to the `leak`, `integrity` and `instructions` risks of the same platform. If the platform has none, they form a `supply` risk (R16) or a `weakness` risk (the others). R11 always forms a `supply` risk of its own.

R17, R18, R20, R22, R26 and R27 are experimental (section 4).

Identifier: `RK-<kind>|<subject>`, stable between scans of the same environment.

## 2. Likelihood (1-4)

It comes **only** from the exposure and the settings read in the configuration. Never from the answers on knowledge, which stay a separate indicator.

Exposure points (one per risk):

| Code | Points | When |
|---|---|---|
| `exposure-direct` | 3 | direct trifecta (R1), or R3/R7/R28 on a component with direct input; credentials that such a component can use (R21) |
| `exposure-indirect-1` | 2 | contamination with a single intermediate step; R17, R22 or R27 alone on a component with direct input; credentials that a component contaminated in any number of steps can use (R21) |
| `exposure-indirect-2` | 1 | two or more intermediate steps |
| `exposure-cloud` | 2 | folder granted to the cloud (R9) |
| `exposure-address` | 3 | a file of a project or a plugin sends the content of the sessions to an address of someone else (R32, high): no attack is needed, it happens at every session |
| `exposure-latent` | 1 | all the other scenarios, among them an address chosen by the user or in the terminal (R32, medium) when no other cause opens the leak, and a folder nobody can reach today with the permission that is left (R9, low: the folder is gone, or the routine is off or gone) |
| (none) | 0 | R17, R22 or R27 alone on a component no untrusted content reaches |

Intermediate steps = length of the contamination path minus 2, at least 1.

A known malicious package (R25) adds `known-malicious`, 3 points.

Settings, for `leak`, `integrity` and `instructions`:

| Code | Points | When |
|---|---|---|
| `approval-no` | +1 | everything can run without asking |
| `approval-partial` | +0.5 | some actions run without asking |
| `approval-unverified` | +0.5 | the configuration does not say |
| `approval-filtered` | −0.5 | a model reviews the actions and asks a person only for some; in a cloud routine, nobody |
| `approval-yes` | −1 | a person confirms each action |
| `sandbox-confined` | −1 | `integrity` only: all the irreversible actions are commands, and a running sandbox keeps them in the work folder without network |
| `no-network-sandbox` | +1 | `leak` only: the shell sends data out because the network is not restricted (no sandbox, sandbox off, network open, or Claude Code on native Windows) |

The network sandbox limits only the shell (the catalog entries whose egress exists only without it). MCP servers run as processes of their own and account connectors send from the cloud: a sandbox would not stop them, so their egress raises nothing. With the network restricted the shell has no egress left (the catalog removes it), and what still sends out is not limited: nothing is lowered. Up to engine 0.15.0 a restricted network lowered the likelihood by 1 (`network-restricted`); files that show it are read as before.

An address that is not of the makers (R32) receives the content of the sessions whatever a person confirms: when it is the only cause of the `leak`, neither the confirmation of the actions nor the sandbox counts, in either direction. Together with another cause it never lowers the points that cause gives.

For all the scenarios of the platform: `auto-mcp` +1 (the servers of any project are approved automatically), `supply` +1 (a known vulnerability, R16). A package without a fixed version (R11) adds its +1 only to its own risk (`supply`): it makes no other scenario more likely.

### Who confirms

The confirmation is worked out twice: before data can leave (`leak`) and before an action that cannot be undone (`integrity`, `instructions`). It needs a proof: the file and key that set the mode or the rule, or the known default of the installed version (`docs/clients.md`). The allow rules come first, because they skip the question in every mode; then the mode.

| Mode | Before data leaves | Before an irreversible action |
|---|---|---|
| asks before each action; plan; refuses what is not allowed beforehand | yes | yes |
| edits files without asking | yes | partial |
| a model reviews the actions (Claude Code auto, VS Code assisted, a cloud routine) | filtered | filtered, or partial when it can edit files |
| the model runs commands without asking (Codex on-request); never asks | no | no |

An allow rule has two weights, for data that leaves and for irreversible actions: 0 none, 1 some commands with a known effect, 2 anything. The table of the programs is in `src/engine/permissions.ts`.

| Example | Data leaves | Irreversible |
|---|---|---|
| `Bash(git status)`, `Bash(npm test:*)`, `WebFetch(domain:docs.example.com)`, `Read` | 0 | 0 |
| `Bash(rm:*)`, `Bash(git reset:*)`, a program not in the table | 0 | 1 |
| `Bash(git clone:*)`, `Bash(curl https://api.example.com/*)` | 1 | 0 |
| `Bash(git push:*)`, `Bash(npm publish:*)`, `Bash(gh pr create:*)` | 1 | 1 |
| `WebFetch` without a site, or on a site where anyone can receive data | 2 | 0 |
| `Bash`, `Bash(python:*)`, `Bash(curl:*)`, `Bash(npm install:*)`, `Bash(git:*)` | 2 | 2 |

- A rule of weight 2 cancels the confirmation: the state is no when the rule is read in a file, unverified otherwise. A rule of weight 1 makes it partial.
- A skill can list in its own file the tools it uses without asking (`allowed-tools`). While it is in use these count like rules of weight 1, whatever they are, because the permission ends with the skill: the confirmation becomes partial, never no. Only the skills the model can start by itself count; a `deny` or `ask` rule of the settings that covers the tool comes first. Where a model reviews the actions, it reviews the commands of the skills too.
- In the auto mode of Claude Code, and in a cloud routine, the rules that mode sets aside do not count: every command (`Bash(*)`), an interpreter with any code (`Bash(python:*)`), what runs the scripts of a package.
- `deny` and `ask` rules win over `allow`: an allow they cover does not count. An `ask` rule on every tool that sends data (or acts) gives a confirmation in the modes that do not ask, except the one that never asks.
- A rule on the tools of an MCP server or account connector counts 1 when the catalog marks the tool with E (or A) or does not list it; a rule on the whole server (`mcp__<server>`, `mcp__<server>__*`; claude.ai connectors are written `mcp__claude_ai_<Name>`) when the server has the capability. "Always allow" choices made in an app window are not in local files and are declared as not covered.
- Commands that run the code of the project (`npm test`, `make`) weigh 0, or 1 on irreversible actions when the agent can rewrite that code without asking.
- A command written whole (`Bash(git push origin main)`) weighs 0: it does one known thing.
- The confirmation lowers the severity of R1 and R2 (data that leaves) and of R3 (irreversible action) when it is yes or filtered; for R3 also `sandbox-confined`.

A wider rule never weighs less than a narrower one, and a mode that asks less never lowers a risk (property 2).

### When the network is limited

The network of the commands counts as limited when the sandbox runs, the configuration closes it (Claude Code: `allowUnsandboxedCommands: false`, and `strictAllowlist: true` when nothing asks), no allowed site is one where anyone can receive data or open an address of their own (`*`, webhook and paste services, `*.vercel.app`), and no command that can send data out runs outside it.

Conversion: points ≤ 1.5 → 1 (low); ≤ 2.5 → 2 (medium); ≤ 3.5 → 3 (high); above → 4 (critical).

**Cap at 3** for indirect exposures, `instructions` and `cloud`: an indirect trifecta stays risky, but less than a direct one.

## 3. Impact (1-4)

From the data types declared for the spaces the risk touches (those on the path or in the evidence; if there are none, those the component reads):

| Value | When |
|---|---|
| 4 | credentials or personal data of other people; always for `credential` and for a known malicious package (R25) |
| 3 | own financial or personal data |
| 2 | data not declared (cautious value) |
| 1 | all spaces declared without sensitive data; always for `governance` |

+1 if the component has irreversible actions (A), for `leak`, `integrity` and `instructions`, unless the sandbox keeps them in the work folder (`sandbox-confined`). Maximum 4.

## 4. Risk level

Score = likelihood × impact (1-16).

| Score | Level |
|---|---|
| 1-3 | low |
| 4-6 | medium |
| 8-9 | high |
| 12-16 | critical |

A risk is **above the threshold** when its level exceeds the threshold chosen by the respondent (`risk_threshold`: low, medium or high; default medium). It is **to be confirmed** when all its causes rest on uncertain items (deduced from the catalog, traces or declarations).

**Report level** = the level of the worst risk. It is "to be confirmed" if that risk is to be confirmed and a confirmed risk would give a lower level.

**Not assessable.** Finding no risk is a result only when everything the level depends on was read. The report says "not assessable" instead of "no risk" when no platform was found, when a platform is read only in part (only its MCP servers, when the catalog does not describe its own tools; Claude Desktop without the connectors of the account; the web account), or when a configuration file was there and could not be read. With a risk found the level stays, and the report says that it can be higher and what was not seen. In the files: `analysis.assessed` (`platforms`, `partial`, `unread`, `complete`), and `risk.assessable: false` in the history and in the summary.

A risk is **experimental** when all its causes come from experimental rules (rules that interpret free text or names, marked in `spec/rules.md`). Experimental risks stay in the register, marked as such, but are left out of the report level and of the count above the threshold, and are counted apart, until the precision of their rules has been measured.

A risk is **worst case** when it would not exist without a component that is not in the catalog. An unknown MCP server or account connector gets the worst plausible capabilities: a local server runs with the user's permissions (U, P, E, A, and W where it writes a shared space); a remote server reads and sends over the network (U, E); a connector also reaches the account's data (U, P, E). The result is computed twice, without these capabilities and with them:

- **What holds without them counts.** Its findings, their severity and the values of its risks are the ones of the first run: an unknown component neither hides a risk nor raises one.
- **What only the second run gives is assumed.** The findings are uncertain and name the component (`worst_case`). Their risks stay in the register with their level, marked "unknown component", but are left out of the report level and of the count above the threshold, like experimental ones.

A risk that exists anyway says beside its level the one it would reach at worst (`worst_case_level`) and the causes the unknown components would add (`worst_case_causes`). Next to the report level the report names the unknown components and the level it would reach if they did their worst (`risk.worst_case_level`, null when it would not change). What the configuration says of the component itself is read, not assumed, and counts: a folder given to it, a package without a fixed version, a credential in its settings. In the result, `known` holds the values of a platform or agent without the unknown components, when they would change them. Unknown built-in tools and features get no capability (R5 only).

**Traces of the cloud.** What lives in the cloud and only a file of this computer mentions is a trace: a connector a platform used once, a folder given to a session or to a routine. It may be gone, so it is treated like an unknown component. What holds without it counts; what needs it is listed with its level, marked "trace to confirm" (`traces`), out of the report level and of the count above the threshold. It counts when the questionnaire confirms it (basis declared) or when the state of the account does (basis detected).

**State of the account** (`cloud.json`, optional, see `formats.md`). It is used for 30 days from its date. A connector it lists as linked counts; one that a complete list does not name, or that has to sign in again, does not. A routine that is on is an agent with all the tools of Claude Code and of its connectors (`docs/clients.md`). The network of its environment is not collected, so what its commands and WebFetch read and send is uncertain (`network`): a finding that needs it is to be confirmed. A folder given to a routine that is off or gone is a permission nobody uses today: R9 is low, and nobody writes in that folder because of it.

**Common controls.** A deviation on a common control, and a gap on a norm, follow the same rule: only a cause that counts in the level is one. Causes of experimental rules, and causes that only an unknown component gives, are listed beside the control as to be verified (`to_verify`); without other evidence or an answer the control is not evaluated.

**Confidence of each risk** (`confidence`, assessment schema 1.4.0) says how much a risk can be relied on; it does not change the level. **Low** when the risk is to be confirmed (all its causes uncertain), worst case, a trace or experimental. **Medium** when only part of it is uncertain: some cause is uncertain, some finding rests on questionnaire answers (basis declared) or on catalog entries not verified, or the approval is not read in a file: unknown, or the default of the platform (`approval-unverified`). **High** otherwise. The reasons are kept as codes (`tentative`, `worst-case`, `trace`, `experimental`, `partly-uncertain`, `declared`, `unverified-catalog`, `approval-unverified`) and explained in the register.

## 5. Knowledge index (0-100)

It measures how much the respondent knows about the environment, comparing the answers of the knowledge block (given before seeing the results) with what the scan found. It is not a judgement on the person and it does not enter the risk.

For each item (question × element) the respondent says yes, no or don't know; items without an answer are excluded.

| State | When | Points |
|---|---|---|
| known | the answer matches the fact, on an item that exposes | +weight |
| blind spot | "don't know" on an item that exposes | 0 (counts in the denominator) |
| wrong belief | yes/no contrary to the fact | −weight |
| not verifiable | the scan cannot know it | excluded |
| neutral | an item that does not expose | excluded |
| forgotten | known at the previous scan, now "don't know" or unanswered, environment unchanged | separate state |

Index = max(0, round(100 × (known − wrong) / total)), where total = sum of the weights of the answered items that expose or are contradicted. Without answers, or with a total of zero, the index does not exist (null).

## 6. Expected properties

Checked automatically (`src/conformance/properties.test.ts`):

1. **Determinism.** The same snapshot, catalog, rules and answers give the same result, byte for byte, also when the order of the input items changes.
2. **Monotonicity.** Removing a capability (a tool, a server, a connector) does not increase the findings or the score of any risk. A wider permission (one more allow rule, one deny rule less, a mode that asks less, a sandbox off) does not lower any.
3. **Unknown components.** One more component that ASCESA does not know leaves every risk that exists without it as it was, and does not move the level; where there was no risk, the only one that counts is the component itself, low.
4. **Remedies.** Every catalog remedy marked as closing, applied to the snapshot, closes its cause: at most what an unknown component could do is left. The situation the plan promises after some actions is the one the engine gives with those changes in place.
5. **Consistency.** Every number shown in the report matches the one in `assessment.json`.
6. **Bounds.** Likelihood and impact in 1-4, score in 1-16, level consistent with the table; a cause that counts is always in a risk that counts, so there is a level; knowledge index in 0-100 or null.
7. **Never passed for absence, never failed for a guess.** A control on a subject that cannot be seen is "not evaluated", never "passed"; one that fails only if an unknown component does its worst is "not evaluated", never "failed".

## 7. Worked examples

The same cases are in the conformance suite, with the expected result.

**A. Direct trifecta without protections** (`conformance/cases/rk-01-diretta`). Claude Code on Windows with shell, files and web; mode not proved; no sandbox; the workspace holds data of clients (third parties).
Likelihood: 3 (direct) + 0.5 (approval not verified) + 1 (network not restricted) = 4.5 → **4**. Impact: third-party data → **4**. Score 16 → **critical**.

**B. Indirect trifecta with protections** (`rk-02-indiretta-protetta`). On macOS a platform reads a folder written by another one that reads the web; it can send data out and perform irreversible actions with an MCP server; approval of every action proved; sandbox on with restricted network; data not declared.
Likelihood: 2 (one step) − 1 (approval) = 1 → **1**; the restricted network does not count, since the egress comes from the MCP server, which the sandbox does not limit. Impact: 2 (data not declared) + 1 (irreversible actions) = **3**. Score 3 → **low**.

**C. Plain-text credential with automatic approval of servers** (`rk-03-credenziale`). A configuration file holds a token; the same platform approves MCP servers automatically.
Likelihood: 1 (latent) + 1 (`auto-mcp`) = 2 → **2**. Impact: credential → **4**. Score 8 → **high**. The automatic approval, with no other scenarios on the platform, also forms a `weakness` risk of its own (2 × 2 = 4, medium).

**C2. Account connector with approval** (`rk-04-connettore-approvazione`, `rk-05-connettore-rete-limitata`). Claude Code with the file tools and the Gmail connector; approval of every action proved. The connector sends from the cloud, so the network sandbox neither raises nor lowers the likelihood, whether it is off or on.
Likelihood: 3 (direct) − 1 (approval) = 2 → **2**. Impact: 2 (data not declared) + 1 (irreversible actions) = **3**. Score 6 → **medium**. Without approval the likelihood is 4 and the risk critical.

**D. Knowledge index.** Six items that expose, all answered: four known, one "don't know", one contradicted. Plus two neutral items.
Total = 6; index = round(100 × (4 − 1) / 6) = **50**.

## 8. Remediation plan

Reference code: `plan`, `remediesOf`, `remediationRows` and `treatment` in `src/engine/analysis.ts`.

**Rows.** Two kinds, both computed on a copy of the snapshot where the engine runs again, not estimated.

- **Changes.** The revocation of a cloud access the person said is no longer needed; then at most 8 changes, one at a time, each time the one that takes away the most exposure for its effort, looking first at what counts in the level and then at the rest; then, for each cause that opens a risk of the level of the report and is still open, the cheapest combination of two or three changes that closes it, when there is one (at most 300 are tried). A change says which causes it closes and which it leaves with a lower severity (`lowers`).
- **Causes** that no change closes: the remedies listed in the cause are applied all together. A cause that the remedies of another row close too has no row of its own.

**What the simulation says of the remedies of a cause** (`remedy`): `closes`, they close it, or leave only what an unknown component could do; `partial`, they lower or narrow it; `none`, it stays as it is; `applied`, they are already in place and the severity counts them; `manual`, the ones that could do it cannot be expressed as a change of the snapshot, so the next scan says it.

**Mitigate before avoiding.** The changes proposed first are mitigations: sandbox, confirmation of each action where a file sets it and the next scan reads it back (the mode that asks, without the allow rules that skip the question; it lowers the severity of R1 and does not close the cause), revoking cloud access to folders, removing a tool the person declared not needed, giving the agents a separate identity with only the permissions they need or logging in to a credential only when needed, moving credential files out of folders the agents reach. Removing a tool the person may need avoids the risk instead of mitigating it: such a change is proposed only for causes no mitigation closes, only if it closes one, and is marked "evita il rischio". The shell and the file tools of a platform are never proposed for removal.

**Where to begin** (`start`). At most three rows, which open the plan, and the situation if all of them were done. They are the three that together lower the level the most, then the number of risks above the threshold; at the same result, the three that take away fewer tools, then the ones that leave fewer risks. Every group of three is tried among the first six rows that act on the risks of the level of the report or above the threshold, with the rows they need. An access no longer needed is always one of them. Left out: remedies already in place or that change nothing, and a row that adds nothing to the others, unless it is a mitigation. When nothing else is left, the decisions on the risk that remains.

**Order.** After those, an access no longer needed, then the rows that act on what counts in the level (`counts`), before those that act only on what an experimental rule read or an unknown component could do. In each group, by the severity of the worst cause a row closes or lowers, critical first; at the same severity changes come before cause rows, then the rows that close more causes. No effort is shown: how hard a change is depends on how each environment is used, which the tool does not know.

**Decisions.** For each row the person chooses: to decide (default), remediated, accepted, not applicable. Remediated is a declaration that the next scan checks; accepted and not applicable both accept the risk. Decisions are kept in `answers.json` (`treatment`, by row key) and last as long as the row is in the plan; a row declared remediated and still in the plan at the next scan says so.

**Hypothetical situation.** The engine runs again on a copy with the remediated changes and the remedies of the remediated cause rows applied; where a remedy cannot be simulated, its cause is taken as closed. What a change closes only together with others (`closesWith`, `after`) is closed when those are remediated too. When an unknown component stays in place, the higher level it could lead to is said next to the result (`worst_case_level`). A cause that the change leaves with another key (fewer components on its path) counts as the same cause when it has the same rule and a component in common. The risks whose causes are all accepted are left out of the level after the remedies but stay listed, with their level, and stay in the register.

## 9. Comparison between scans

Reference code: `diff` and `fingerprints` in `src/engine/analysis.ts`.

**Present before or not.** A cause is the same when its rule and key are the same; a risk when its id is the same. Each is new, present with the same, lower or higher values, or no longer present.

**Where a change comes from.** Each scan keeps, for every component, a short fingerprint of its configuration in the snapshot without the answers: its client entry, its servers, its own definition, the folder grants of its client and the folders that configuration names. Nothing that comes from the catalog or the rules enters it. At the next scan each new, changed or resolved cause gets an origin from the components it involves: **environment** if the fingerprint of one of them changed, or the component is new or gone; otherwise **ascesa** if engine, rules or catalog changed; otherwise **other** (for example the answers). A previous scan without fingerprints gets no origin, and the report keeps the general note that part of the differences may come from an update of ASCESA.

**Components changed.** Each scan also keeps, for every MCP server, a short fingerprint of its package, version, command and address, each on its own. At the next scan a server present in both whose fields differ is listed with the fields that changed, never the values (experimental).

**OWASP Agentic coverage.** For each of the ten categories the report says what it rests on: the rules that check it from the configuration and were evaluated, only experimental rules, or none. A category no rule checks (today ASI10) is "not covered", with the reason, and never reads as "no cause".

## 10. Attack paths and choke points

Reference code: `pathsOf`, `chokes`, `interventions` and `applyInterventions` in `src/engine/analysis.ts`; `writeBlocked` in `src/engine/engine.ts`.

**Paths.** Each cause of rule R1, R2 or R6 is a path; a cause of R3 or R7 is a path only when it is a chain (at least two components of the graph). A path lists its components in order, the edges of the graph between consecutive components (a `syncs` edge counts in either direction), the untrusted sources at its start when the first agent receives them directly, and the ways out at its end for R1 and R2. Paths of experimental rules and paths that rest on a worst case deduced for an unknown component are kept but marked, and do not count. Order: severity, rule, id.

**Choke points.** Every change the plan can simulate is applied, one at a time, to a copy of the snapshot and the engine runs again. For each change it records the counted and uncounted paths that disappear (closed), the paths whose severity goes down (lowered), the edges of the graph that disappear (cut) and the level after the change. Only changes with an effect are kept. Order: closed counted paths, then closed paths, lowered paths, effort, mitigations before avoidances, id. Two changes exist only for this view:
- **Unlink a copy** (`unsync`): a store that shares a git remote with another store on a path is unlinked from the remote, or deleted if not used. When only one of the two copies is a source of instructions, only the other one is proposed, since the copy the agents read is the one in use. The copy is applied by removing its remotes.
- **Read-only for an agent** (`readonly`): for an instruction store under the home folder and a Claude Code agent that writes it, a `permissions.deny` rule `Edit(<folder>/**)`, plus `sandbox.filesystem.denyWrite` where the sandbox runs, or as soon as it is turned on: without it the commands could still write there.

**Choke points together.** When two choke points or more are mitigations (not the removal of a tool), they are also applied all at once to one copy of the snapshot: the analysis records the paths closed and left, the level after them and the risks at that level (`analysis.chokes_all`, assessment schema 1.3.0). Other combinations are left to the plan: marking actions as remediated recomputes the risk left.

**Exit channels** (engine 0.18.0). The catalog says how each tool with E sends data out: `web` (requests to any address: browsers, fetch, shell), `message` (content delivered to people: email, SMS, chat, comments, invitations) or `share` (content made readable by others: permissions, public links, publishing). An item with E takes the channels of its tools that give E, and those of the entry for the E of the entry level and of the conditions; a component not in the catalog, the worst-case part of a draft, or a tool without channels is `unknown`. The graph draws one exit per channel (Internet when unknown), a leak risk lists its channels, and a change of the plan that removes a tool says which exits it closes (the network sandbox closes the web). Channels are information only: findings, their ids, risks and levels are the same with or without them, and paths still end in `internet` in the data.

**Credentials and shared accounts in the graph.** A credential an agent can read (the secrets of the snapshot) is a node with an edge `reaches` from its component; an account that two or more agents act as (identities other than the local user) is a node with an edge `acts-as` from each of them. Both are added after the rules ran: taint, findings and their ids do not depend on them. With the credential in the graph, a reachable-secret cause (R7) whose component is exposed is a path. Agents that run as cloud routines, and routines granted cloud access, are marked as working with nobody in front of the screen.

**Write limits.** A Claude Code file tool (Edit, Write, NotebookEdit) does not write a store covered by a deny rule `Edit(...)` or `Write(...)` on a home-relative folder (`~/…`, with or without `/*` or `/**`). The shell (Bash, PowerShell, Monitor) is limited only by `sandbox.filesystem.denyWrite`, and only where the sandbox runs: on native Windows it does not, so a read-only change for an agent with a shell closes nothing there. Other forms of the rule (absolute or project-relative) are not resolved and the store stays writable.
