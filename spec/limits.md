# Threat model and limits 1.0

What ASCESA can state and what it cannot. License CC BY-SA 4.0.

## Assurance level

**Self-run, configuration-based assessment.** It is run by whoever uses the environment, on their own computer, by reading the configuration files of the agents. It is not an audit: no third party checks, no sampling, no test of operation. The report is a snapshot of the environment at the time of the scan.

Every statement in the report has a declared basis:

| Basis | Meaning |
|---|---|
| detected | read in the configuration, with file and key when a proof is needed; or listed by the Claude account, with the date it was collected |
| deduced | from the catalog (for example built-in tools not listed): the finding is "uncertain" |
| trace | a file shows that something of the cloud existed: "uncertain", listed without setting the level |
| declared | from the questionnaire: it stands next to the evidence, it does not replace it; if it contradicts it, the finding wins |

## Threat model

**What we consider.** Content written by others (a web page, email, document, issue, file in a shared space, installed package) contains instructions that an agent follows (direct or indirect prompt injection). The attacker does not control the computer or the accounts: only what the agents read. From there they can:

- get private data out (R1, R2, R7, R28);
- have irreversible actions performed (R3);
- write instructions that will stay for future runs (R6);
- exploit weak settings: no approval, servers approved automatically, skills that approve their own commands, unpinned or vulnerable packages, plain-text credentials (R10-R14, R16, R31).

One case needs no injected instruction: a file of a cloned project, or a plugin, that sends the sessions to an address of whoever wrote it (R32).

Cautious assumptions: inside an agent the context is shared (any input can drive any tool); what is configured is usable; what works in the cloud with access to local folders is an untrusted source.

**What we do not consider.** An attacker who already controls the computer or the accounts; vulnerabilities of the model or of the client beyond the included archive; the actual behaviour of agents during use; agents built in code by the user (LangGraph, CrewAI and similar); SaaS platforms and cloud IAM.

## What ASCESA can state

- That the configuration **allows** a path (for example a trifecta), with the evidence that shows it.
- That a control is **present with evidence** when it finds a positive proof (file, key, value).
- How much it assessed and how much it did not: "X of Y controls assessed", and the list of what it did not cover.
- How the environment changes between two scans: new risk, present before with equal, lower or higher values, no longer present.

## What ASCESA cannot state

- **That an attack happened or will happen.** A risk is an allowed scenario, not an incident.
- **That the environment is safe.** "No findings" holds only for what was seen and for the rules implemented.
- **That an organisation complies with a norm.** The indicators on GDPR, AI Act, DORA, NIS2, PCI DSS, ISO/IEC 27001 and 42001 are not legal opinions or certifications; the text of the norms is not reproduced.
- **That a questionnaire answer is true.** Statements that cannot be verified stay as they are.
- **What the agents do with the data.** ASCESA does not read the data processed (documents, emails, CSV), only configurations and instructions.

## Known limits

- **Visibility.** Connectors of web accounts and cloud routines are not in local files: at most a trace is. They come in with the `ascesa-cloud` skill, for the Claude account, or if declared, and the coverage says so. Not in the files are also the "always allow" choices made in the windows of Claude Desktop or claude.ai: only the allow rules written in settings files are read.
- **Claude account.** The state of the account (`cloud.json`) holds what the tools of Claude Code answered when the person started the skill: a language model copies it, ASCESA checks its format and its date, not whether it is true. Cloud sessions are not in it, because no tool says whether one that was given a folder is still there. Of a routine it does not hold the text, the network and the variables of its environment, how it is started, the limits on the single tools of a connector. What a repository brings along (MCP servers, hooks, agents, `ask` rules) is not applied to the routine that clones it; its `deny` rules are, from the copy on this computer and only when it is the only one. What a routine deletes in its own clone does not count as irreversible. An agent found in the instructions is not joined to a routine of the same name. The other services (the web chat, other makers) are not seen.
- **Confirmation of the actions.** The mode is the one written in the files or, without one, the mode the installed version starts with according to its documentation (`docs/clients.md`, with the date); when the version is not known, the most recent. The mode a person switches to during a session is not in the files.
- **Allow rules.** What a rule lets through is read from a table of programs (`src/engine/permissions.ts`), not by running them. A program the table does not know counts as able to change something, not as a way out for data. `git fetch`, `git pull` and `git remote` count as harmless although they accept an address; some commands that read have options that run others; commands that run the code of the project count on irreversible actions, not on data that leaves. In the auto mode of Claude Code the rules it sets aside do not count; they hold again when the person changes mode, and that is not in the files. An `ask` rule gets no credit in the mode that never asks: the documentation does not say what happens. Of the built-in tools of Claude Code, the ones that send messages, publish pages or start work in the cloud are in the catalog only for the routines, as a draft.
- **Skills.** What a skill lets run without asking is read from its own file (`allowed-tools`), in the folders where Claude Code looks for skills and in the enabled plugins. The skills of the account (claude.ai) and the ones that come with the product are not on the computer in a form ASCESA reads. Whether an `ask` rule still asks for a tool a skill lists is not in the documentation: ASCESA counts that it does.
- **Addresses.** Where the sessions go is read from the settings of Claude Code, Codex CLI, Gemini CLI and VS Code, and from the variables of the terminal the scan is started from (only the ones that hold an address of the model or of the telemetry). A variable set only in another terminal, or by a program that starts the platform, is not seen; an address written as a reference (`${GATEWAY}`) is not resolved. Whether an address belongs to your company is for you to say: ASCESA knows only the ones of the makers.
- **What changed.** Of the instructions, the skills, the agents and the automatic commands ASCESA keeps a short fingerprint, not the text: at the next scan it says that one changed, not what changed in it. The memory files an agent writes by itself are left out.
- **Instruction files.** Each platform is given the files its documentation names, at the level of the user and of the projects it lists. Those in the subfolders of a project are not read: a platform reads them only when it works there.
- **Network folders.** A folder of another computer named in a configuration (`\\server\share`) is never opened: opening it would connect to that computer with the account of the user. It stays in the report as a folder, and the coverage says that nobody looked inside.
- **Names.** The names of servers, agents, skills and folders are written by whoever made the files, also in a cloned repository. They are cut to the length of a name, without characters a person does not see, and the document for an assistant says that they are data. ASCESA does not judge what they say.
- **Catalog.** The capabilities of a tool come from the catalog. An entry is verified only when a person checked it on a declared source (status `reviewed`, with `source` and `reviewer`) in the 183 days before the scan; drafts, entries without a source and expired reviews have unverified capabilities, and the report flags the findings that rest on them. For a draft MCP server or connector, what the draft assigns counts; what it leaves out is assumed at the worst case, like an unknown component, until a person reviews the entry. An item not in the catalog is "unclassified", never considered safe: an unknown MCP server or connector is assumed at its worst (deduced, said in the report, without touching the level or the risks that exist without it), an unknown built-in tool or feature is only reported.
- **Packages.** Known malicious packages (OSV, npm and PyPI) are checked for every package of the MCP servers, against a list shipped with the tool and dated in the report; an entry limited to some versions counts only for a fixed version among them. Known vulnerabilities are checked only for the packages named in the catalog. The package is read from the usual ways to start a server (npx, uvx, pipx, `python -m`, an installed copy, a container image, through a shell or a program that adds variables). A server started in another way (a local script, a program of its own, a remote address) is not compared with the lists, and the control says that it was not evaluated.
- **Experimental rules.** Rules that interpret free text, names or commands (R17, R18, R20, R22, R26, R27) are experimental: their findings are listed but do not set the level until their precision has been measured.
- **Versions.** Built-in tools of the most recent versions of the clients may be missing from the catalog.
- **Known vulnerabilities.** The archive is included and updated only with an explicit command: it may be old.
- **Platforms.** On native Windows the Claude Code sandbox is not a network boundary (verified on the documentation on 2026-12-29). Codex has its own Windows sandbox: it counts only when the key that names it is in the configuration.
- **Risk.** The method is ours (see `method.md`); the weights are declared choices, not validated on real cases yet.
- **Knowledge index.** Stability and sensitivity are not measured yet (protocol in `docs/pilota/`).
