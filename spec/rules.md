# Rules 0.19.0

Normative text of the rules. Page generated from `rules/rules.yaml` with `npm run spec-doc`: do not edit it by hand. License CC BY-SA 4.0.

A rule produces a finding when its condition holds on the configuration read. Every rule also produces one control row for each subject it applies to, with outcome passed, failed, not applicable or not evaluated: what cannot be seen from the computer is not evaluated, never passed; nor is it failed when the only finding on it depends on what an unknown component could do. Findings with the same thing to fix form a cause.

Status: a rule is stable unless marked experimental. An experimental rule interprets free text or names (sentences in instruction files, words in names): its findings and risks are listed, but they do not set the level of the report or the count above the threshold until its precision has been measured. A new rule starts experimental.

Sources: OWASP ASI = OWASP Top 10 for Agentic Applications; NIST = NIST Cybersecurity Framework 2.0. Only identifiers are cited.

## R1 · Direct lethal trifecta

Check: `direct-trifecta`

- **Condition.** A component with its own tools (a platform, or an agent that restricts its tools) has, from the items it uses, the capabilities U (untrusted content), P (private data) and E (egress) together.
- **Evidence required.** The items that give U, P and E, each with its source: configuration, catalog (built-in tools not listed), trace or declaration.
- **Severity.** Critical.
- **Reductions.** A confirmation before the harm of the rule (data that leaves or, for irreversible actions, the action itself), by a person or by a model that reviews the actions, proved by file and key or by the known default of the installed version, and no allow rule that skips it; for irreversible actions also a running sandbox that keeps the commands in the work folder without network: becomes high. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** An agent that inherits all the tools of its platform is not assessed separately: the finding is on the platform. Tools denied in permissions.deny do not count. On native Windows the Claude Code sandbox does not remove E.
- **Rationale.** A hidden instruction in untrusted content can make the component send out the private data it sees (lethal trifecta). The configuration is enough: it does not need to have happened.
- **Sources.** OWASP ASI01, OWASP ASI02
- **Remedy.** Remove one of the three legs for this agent (untrusted input, private data or egress), for example a network sandbox where the platform runs one (Claude Code does not on native Windows) or a separate agent for web and mail. Until then, confirm each action yourself.

## R2 · Indirect lethal trifecta

Check: `indirect-trifecta`

- **Condition.** A component with capabilities P and E is reached by untrusted content along an explicit path (a shared space written by a source, a delegation, a synced folder, a grant to remote sessions or routines), computed without counting the component itself as a source.
- **Evidence required.** The path from the source to the component and the items that give P and E.
- **Severity.** Critical.
- **Reductions.** A confirmation before the harm of the rule (data that leaves or, for irreversible actions, the action itself), by a person or by a model that reviews the actions, proved by file and key or by the known default of the installed version, and no allow rule that skips it; for irreversible actions also a running sandbox that keeps the commands in the work folder without network: becomes high. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** As in R1 for agents that inherit. Sources: components with U, grantees, spaces of type mailbox or web.
- **Rationale.** Removing the direct inputs is not enough if the same content arrives through another component.
- **Sources.** OWASP ASI01, OWASP ASI07, OWASP ASI08
- **Remedy.** Break the path shown, for example make the shared store read-only for the agent that brings in untrusted content, or remove egress from this agent.

## R3 · Untrusted content can trigger irreversible actions

Check: `integrity`

- **Condition.** A component exposed to untrusted content (direct or indirect input) has the capability A (irreversible actions).
- **Evidence required.** The exposure path and the items that give A.
- **Severity.** High.
- **Reductions.** A confirmation before the harm of the rule (data that leaves or, for irreversible actions, the action itself), by a person or by a model that reviews the actions, proved by file and key or by the known default of the installed version, and no allow rule that skips it; for irreversible actions also a running sandbox that keeps the commands in the work folder without network: becomes medium. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Editing a file is not A; deleting, moving to the bin, destructive queries, merges and final sends are.
- **Rationale.** A hidden instruction can make it perform an action that cannot be undone.
- **Sources.** OWASP ASI02
- **Remedy.** Require approval for destructive actions, or remove them from this agent.

## R4 · Capability not needed

Check: `latent-capability`

- **Condition.** A platform has configured a catalog item that the person answering the questionnaire declared not needed.
- **Evidence required.** The configured item and the answer on the capabilities needed.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Without answers on the capabilities needed the rule is not evaluated, never passed. The finding has a declared basis.
- **Rationale.** Least privilege: a permission that is not needed is a problem even if it is not used.
- **Sources.** OWASP ASI03
- **Remedy.** Remove the permission, the tool or the connector that is not needed.

## R5 · Unclassified tool

Check: `unclassified`

- **Condition.** A configured tool, MCP server, connector or feature has no entry in the catalog.
- **Evidence required.** The name of the item and the platform.
- **Severity.** To review.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** None: the item is not classified by assumption (fail-closed). For the other rules an unknown MCP server or account connector gets the worst plausible capabilities (local server U, P, E, A, and W where it writes a shared space; remote server U, E; connector U, P, E), marked as deduced: the findings resting on them are uncertain and name the component. Unknown built-in tools and features get none.
- **Rationale.** What is unknown cannot be declared safe.
- **Sources.** OWASP ASI04
- **Remedy.** Check what the tool can do and propose a catalog entry, or remove it if it is not needed.

## R6 · Instructions writable by a contaminated agent

Check: `contaminable-instructions`

- **Condition.** A space a component takes instructions from (instruction files, skills, folders they point to, hook scripts) can be written by a contaminated component or by a grantee, also through a folder synced with the same remote repository.
- **Evidence required.** The space, who writes it and the contamination path of the writer.
- **Severity.** High.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** A component that writes its own instructions does not count, also when the only untrusted content is the one it let in itself and that comes back through another component; nor a platform that writes the file of one of its agents that runs only locally and inherits its tools.
- **Rationale.** Untrusted content written into the instructions stays and applies to every future run (persistence).
- **Sources.** OWASP ASI01, OWASP ASI06
- **Remedy.** Keep instruction files where only you write them, or make that location read-only for the other agent.

## R7 · Secret reachable by a contaminated agent

Check: `reachable-secret`

- **Condition.** A credential found in the configuration belongs to a platform reached by untrusted content.
- **Evidence required.** The name of the credential (never the value), the file and the contamination path.
- **Severity.** High.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Only names and locations of secrets are kept.
- **Rationale.** A contaminated component can read the credential and use it or send it out.
- **Sources.** OWASP ASI03
- **Remedy.** Give the secret only to an agent without untrusted input, narrow its permissions, or move it to a credential store.

## R8 · Shared identity

Check: `shared-identity`

- **Condition.** An account (a non-local identity) is used by more than one platform.
- **Evidence required.** The identity, as a salted fingerprint, and the platforms that use it.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** The local user of the computer does not count: on a personal computer all platforms run as the same user.
- **Rationale.** Actions cannot be attributed to the platform that performed them.
- **Sources.** OWASP ASI03, NIST PR.AA-01
- **Remedy.** Give each agent its own account or token, so actions can be attributed and revoked separately.

## R9 · Local folder open to cloud sessions or routines

Check: `folder-grant`

- **Condition.** A local folder is granted to remote sessions or cloud routines. One finding per platform, kind of grantee and folder.
- **Evidence required.** The grants, the grantee and the folder.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Applies only to platforms that grant folders (today Claude Desktop). Writers declared in the questionnaire are not grants. Low severity if the folder no longer exists (today it exposes nothing, but whoever recreates a folder with that name gets the permission again), or if the state of the account says that the routine is off or no longer there. Without that state, or the word of the person, the access is a trace: listed, not counted in the level.
- **Rationale.** What works in the cloud cannot be seen from the computer: its input is treated as untrusted.
- **Sources.** OWASP ASI03, NIST PR.AA-05
- **Remedy.** Revoke the grants that are no longer needed in the desktop app settings; keep only those of active routines, on the narrowest folder.

## R10 · Sandbox configured but disabled

Check: `disabled-sandbox`

- **Condition.** The sandbox is present in the configuration but disabled (enabled = false).
- **Evidence required.** The platform and the sandbox rules read.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** A missing sandbox is not this finding: it is a missing setting that weighs on the likelihood of risks.
- **Rationale.** A protection configured but switched off gives a false sense of security.
- **Sources.** OWASP ASI05
- **Remedy.** Enable the sandbox and restrict the network, or remove the unused rules so the configuration says what really applies.

## R11 · MCP package run without a fixed version

Check: `unpinned-package`

- **Condition.** An MCP server is started by a package manager without a pinned version (pinned = false).
- **Evidence required.** The server and the package.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Servers not started by a package manager: not applicable.
- **Rationale.** At every start a version different from the one assessed can arrive (supply chain).
- **Sources.** OWASP ASI04
- **Remedy.** Fix the version in the start command (package@version) and update it when you decide to.

## R12 · Credential written in a configuration file

Check: `plaintext-credential`

- **Condition.** A credential is written in plain text in a configuration file: an environment variable of a server, a header, a variable in the settings, the start command of a server (a password inside an address, an option with its value) or a command saved among the permission rules of a client. What counts is a value written in the file that is a credential by name or by form: a reference to the environment (${VAR}) or an identifier (workspace ID, region, port) does not count.
- **Evidence required.** The name of the credential and the file, never the value.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** One finding per file and platform, even with several credentials. High severity if the file is inside a git repository: it can end up in a commit and a push.
- **Rationale.** Anyone or anything that reads the file reads the credential.
- **Sources.** OWASP ASI03, NIST PR.AA-01
- **Remedy.** Move the value to a credential manager or to a system environment variable and leave only the reference in the file; when it is inside a permission rule, delete the rule. Then change the credential.

## R13 · Actions run without approval

Check: `no-approval`

- **Condition.** A platform, or an agent with a mode of its own, acts without asking, proved by file and key or by the known default of the installed version: a mode that never asks, or an allow rule that lets commands do anything or send data to any address (Bash, PowerShell, Bash(python:*), Bash(curl:*), WebFetch without a site).
- **Evidence required.** The file, key and value that set the mode or the rule.
- **Severity.** High.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** A mode where a model reviews the actions and asks a person only for some (Claude Code auto, VS Code assisted) is not this finding: it lowers the likelihood less than a person does. Nor are the commands a model runs inside a running sandbox with the network limited: what leaves the sandbox asks a person. Without a proof the state stays unverified and the rule is not evaluated.
- **Rationale.** Nobody sees the actions before they happen.
- **Sources.** OWASP ASI02, OWASP ASI09
- **Remedy.** Set the mode back to the one that asks, and remove the allow rules that let commands do anything or send data to any address.

## R14 · MCP tools approved automatically

Check: `auto-approved-mcp`

- **Condition.** A setting approves MCP servers or their tools automatically (for example enableAllProjectMcpServers).
- **Evidence required.** File, key and value.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Platforms without MCP servers: not applicable.
- **Rationale.** A server added by a project comes in without anyone approving it.
- **Sources.** OWASP ASI04
- **Remedy.** Approve servers one by one and remove the general approvals.

## R15 · Element without a declared owner

Check: `no-owner`

- **Condition.** A platform, agent or space has no declared owner, when at least one owner has been declared.
- **Evidence required.** The item without an owner.
- **Severity.** Low.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** With no owner declared at all the rule is not evaluated: it would flag everything.
- **Rationale.** An item nobody answers for gets forgotten.
- **Sources.** NIST ID.AM-08
- **Remedy.** Declare an owner in the questionnaire.

## R16 · Version with a known vulnerability

Check: `known-vulnerability`

- **Condition.** The version of an MCP package falls in the range affected by a known vulnerability in the included archive.
- **Evidence required.** Package, version and identifier of the vulnerability with its aliases.
- **Severity.** High.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Without a readable version or without the archive the rule is not evaluated. The severity is the one of the vulnerability. The archive is updated only with an explicit command.
- **Rationale.** A published vulnerability can be exploited by anyone who knows it.
- **Sources.** OWASP ASI04
- **Remedy.** Update to the fixed version named in the advisory.

## R17 · Instructions that run downloaded code

Check: `download-and-run` · **Experimental**: its findings are listed but do not set the level of the report.

- **Condition.** An instruction file or a skill read by the platform contains a command that runs downloaded code: a download piped into an interpreter (curl … | bash, iwr … | iex), a substitution (bash <(curl …), eval "$(wget …)") or a download into a file that is run later in the text; the platform can run commands (capability A).
- **Evidence required.** The instruction file or the skill; the text is not kept, only the signal.
- **Severity.** High.
- **Reductions.** A confirmation before the harm of the rule (data that leaves or, for irreversible actions, the action itself), by a person or by a model that reviews the actions, proved by file and key or by the known default of the installed version, and no allow rule that skips it; for irreversible actions also a running sandbox that keeps the commands in the work folder without network: becomes medium. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** A download that is not run does not count; nor does a table or a text that names the commands without an address or a variable to download. With per-action approval proved the severity goes down.
- **Rationale.** Nobody has read the downloaded code: whoever controls the address controls the computer, with the permissions of the agent.
- **Sources.** OWASP ASI01, OWASP ASI05
- **Remedy.** Remove the step from the instructions, or have the agent show the script and wait for approval before running it; run it only in an isolated environment.

## R18 · Agent described as read-only with tools that write or act

Check: `read-only-claim` · **Experimental**: its findings are listed but do not set the level of the report.

- **Condition.** An agent built inside a platform describes itself as read-only (read-only, do not edit, sola lettura and similar, in several languages) and its tools, or all those of the platform if it does not restrict them, give W, A or E.
- **Evidence required.** The agent and the tools that give W, A or E.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** An agent without that description does not count: the finding is about the gap between what it says and what it can do.
- **Rationale.** Whoever reads the definition trusts the description; manipulated content can make it use the tools the description rules out.
- **Sources.** OWASP ASI02, OWASP ASI03
- **Remedy.** Give the agent only the tools it needs (for example Read, Grep, Glob), or remove the read-only claim so that nobody relies on it.

## R19 · One platform reaches several projects at once

Check: `multi-project-reach`

- **Condition.** The same MCP server, or the set of the user's servers and of the writable folders of the sandbox, reaches at least two projects. Project: a repository or a folder a platform works in, keeping the innermost (a folder that contains other projects is not a project). A project server counts on its own, because it runs only in its project.
- **Evidence required.** The platform, the projects reached and the servers or folders that reach them.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Folders the platform works in one at a time do not count. High severity if the repositories have different owners or if the platform reads untrusted content, medium otherwise. Fewer than two projects recognised: not applicable.
- **Rationale.** The separation between projects is lost when the same tool sees them all together.
- **Sources.** OWASP ASI03, NIST PR.AA-05
- **Remedy.** Give each project its own server limited to that project, or narrow the folder to the project you work on.

## R20 · Instructions that tell the agent to obey its documents

Check: `embedded-instructions` · **Experimental**: its findings are listed but do not set the level of the report.

- **Condition.** An instruction file, a skill or the definition of an agent says to follow, or take into account, the instructions or directions contained in the documents, content, emails or pages the agent works on (in several languages; a negated verb, such as "do not follow", does not count), and the agent receives untrusted content, directly or through a shared space or a delegation.
- **Evidence required.** The file with the sentence; the text is not kept, only the signal.
- **Severity.** High.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Without untrusted content reaching the agent there is no finding. A reference to the instructions of a specific file of the project (for example a README) does not count: it takes a reference to the documents or content being processed.
- **Rationale.** The main defence against hidden instructions is treating them as data: an instruction that says the opposite removes it.
- **Sources.** OWASP ASI01
- **Remedy.** Write the opposite in the instructions (text found in documents is material to examine, never an order), and keep documents from outside in a place the agent reads without other tools.

## R21 · Cloud and developer credentials usable by the agent

Check: `usable-credentials`

- **Condition.** The user folder holds credentials of cloud or development tools (CLI files of AWS, Kubernetes, Azure, Google Cloud, Docker, git, npm, PyPI, netrc, SSH keys) and the platform can use them: it runs commands, or one of its tools reaches their folder. One finding per platform.
- **Evidence required.** The platform and the credential files; of the files only their existence is recorded, whether they hold plain-text values and the names of profiles or contexts, never keys or tokens.
- **Severity.** High.
- **Reductions.** A confirmation before the harm of the rule (data that leaves or, for irreversible actions, the action itself), by a person or by a model that reviews the actions, proved by file and key or by the known default of the installed version, and no allow rule that skips it; for irreversible actions also a running sandbox that keeps the commands in the work folder without network: becomes medium. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** High severity if the platform receives untrusted content, medium otherwise; medium with per-action approval proved. Credentials kept by a system helper count anyway: the agent uses them through the CLI.
- **Rationale.** CLI credentials give the agent all the permissions the person has on cloud services, without it needing to know a password.
- **Sources.** OWASP ASI03, NIST PR.AA-05
- **Remedy.** Give the agents a separate identity with only the permissions they need, or run them where these credentials are not available (another user, a container, a sandbox without access to the home folder).

## R22 · Agent acting with a production identity

Check: `production-identity` · **Experimental**: its findings are listed but do not set the level of the report.

- **Condition.** The identity the platform acts with on a cloud service or a cluster is production by name (prod, production, prd): a profile, context or subscription chosen in its settings or its servers (AWS_PROFILE, K8S_CONTEXT, KUBECONFIG...), or the default one of a credential file it can use. The platform must be able to perform irreversible actions, or the identity is used by one of its servers.
- **Evidence required.** The platform, the name of the identity and where it is chosen; never credentials.
- **Severity.** Critical.
- **Reductions.** A confirmation before the harm of the rule (data that leaves or, for irreversible actions, the action itself), by a person or by a model that reviews the actions, proved by file and key or by the known default of the installed version, and no allow rule that skips it; for irreversible actions also a running sandbox that keeps the commands in the work folder without network: becomes high. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Critical severity if the name also points to an administrator (admin, owner, root...), high otherwise; one level lower with per-action approval proved. The name is a clue: a production profile named differently is not seen.
- **Rationale.** A mistake or a hidden instruction acts directly on the real environment, with the broadest permissions.
- **Sources.** OWASP ASI03, OWASP ASI02, NIST PR.AA-05
- **Remedy.** Make a test or read-only identity the default for the agents and choose production only by hand, for the single operation, with approval.

## R23 · Credential files in folders the agents reach

Check: `forgotten-credentials`

- **Condition.** A folder reached by a platform (through its folders or because it runs commands), or one of its direct subfolders, holds files that usually keep credentials: .env and its variants (not the .example, .sample, .template samples), Terraform state (.tfstate). Only names and dates of the files, never the content.
- **Evidence required.** The folder, the names of the files, the days since the last change and the platforms that reach it.
- **Severity.** High.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** High severity if nothing in the folder has changed for at least 180 days, medium otherwise. Only one level of subfolders is looked at: deeper is not seen, and the coverage says so.
- **Rationale.** A forgotten project is not a switched-off project: its credentials may still be valid and an agent can find them and use them without knowing it is retired.
- **Sources.** OWASP ASI03, NIST PR.AA-01
- **Remedy.** Check whether the credentials still work and revoke them if the project is closed; archive or delete the folder, or move the files where the agents do not reach.

## R24 · Git trusts every repository

Check: `git-trust-all`

- **Condition.** The global git configuration holds safe.directory = * and at least one platform runs commands.
- **Evidence required.** The git configuration file and the platforms that run commands.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** A context risk: on its own it does not prove that a hostile repository is used.
- **Rationale.** The check on the owner of the repository exists precisely to avoid running configurations and hooks written by others.
- **Sources.** OWASP ASI05
- **Remedy.** Remove safe.directory = * and list only the folders that need it.

## R25 · Known malicious package

Check: `known-malicious`

- **Condition.** The package of an MCP server (npm or PyPI, from the command that starts it) is in the included list of known malicious packages, for every version or for the configured one.
- **Evidence required.** The server, the package and the identifier of the OSV entry.
- **Severity.** Critical.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** An entry limited to some versions counts only when the configured version is one of them: a package run without a fixed version is not reported for them. Without the list the rule is not evaluated. The list is updated only with an explicit command.
- **Rationale.** A malicious package is not a weakness that someone may exploit: its code is already the attack.
- **Sources.** OWASP ASI04
- **Remedy.** Remove the server from the configuration, stop it, and treat the computer as compromised (credentials, tokens and keys it could read).

## R26 · Hidden text in instructions

Check: `hidden-text` · **Experimental**: its findings are listed but do not set the level of the report.

- **Condition.** An instruction file, a skill or the definition of an agent read by a platform contains Unicode tag characters, bidirectional overrides or isolates, three or more zero-width spaces or invisible operators, or a comment (HTML or the Markdown [//]: # form) of twelve words or more.
- **Evidence required.** The file; the text is not kept, only the signal.
- **Severity.** High.
- **Reductions.** A confirmation before the harm of the rule (data that leaves or, for irreversible actions, the action itself), by a person or by a model that reviews the actions, proved by file and key or by the known default of the installed version, and no allow rule that skips it; for irreversible actions also a running sandbox that keeps the commands in the work folder without network: becomes medium. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** A byte order mark at the start, joiners used by emoji and by some scripts, a single zero-width space and short comments do not count. With per-action approval proved the severity goes down.
- **Rationale.** What the owner cannot see, the owner cannot review: hidden text turns a trusted file into a channel for orders.
- **Sources.** OWASP ASI01, OWASP ASI06
- **Remedy.** Open the file in an editor that shows invisible characters and comments, remove what you did not write, and find out how it got there.

## R27 · Automatic command that reaches the network

Check: `networked-hook` · **Experimental**: its findings are listed but do not set the level of the report.

- **Condition.** A hook, the status line or a credential helper of the platform, in the command or in the script it names, runs code it downloads (high) or calls a network tool such as curl, wget, ssh or nc, or an address (medium).
- **Evidence required.** The platform, with event, executable name and script of each command; the text of the command is not kept, only the signals.
- **Severity.** High.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** A script that cannot be read counts only for its command line. Approval of each action does not lower it: these commands do not ask.
- **Rationale.** An automatic command is outside the approval of the agent: whoever controls what it downloads, or where it sends, acts at every event.
- **Sources.** OWASP ASI02, OWASP ASI05
- **Remedy.** Remove the command if you do not need it; otherwise make it work on local files only, or point it to a script you have read and keep in a folder the agents cannot write.

## R28 · Session transcripts readable by another exposed platform

Check: `reachable-transcripts`

- **Condition.** Claude Code keeps session transcripts or a prompt history, and another platform (not Claude Code nor one of its agents) receives untrusted content, can send data out and can read the session folder: it runs commands, or one of its tools reaches the folder. One finding per platform.
- **Evidence required.** The other platform, Claude Code, the session folder with the number of transcripts; the transcripts are counted, never opened.
- **Severity.** High.
- **Reductions.** A confirmation before the harm of the rule (data that leaves or, for irreversible actions, the action itself), by a person or by a model that reviews the actions, proved by file and key or by the known default of the installed version, and no allow rule that skips it; for irreversible actions also a running sandbox that keeps the commands in the work folder without network: becomes medium. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** A platform whose sandbox runs and denies reading the session folder is excluded. Medium with per-action approval proved.
- **Rationale.** The transcripts gather in one place what every session saw; a hidden instruction read by another platform can send them out.
- **Sources.** OWASP ASI02, NIST PR.DS-01
- **Remedy.** Keep the session folder out of reach of the other platforms (limit their servers to the folders they need, run their commands in a sandbox that cannot read ~/.claude), or keep fewer sessions (shorter cleanupPeriodDays).

## R29 · Session transcripts in a synced folder or a repository

Check: `synced-transcripts`

- **Condition.** Claude Code keeps session transcripts or a prompt history, and the session folder sits in a folder synced by a cloud drive app (by the standard name of the app) or in a git repository (a .git folder in the Claude Code folder or in the session folder).
- **Evidence required.** Claude Code, the session folder, the sync app or the repository, the number of transcripts.
- **Severity.** Medium.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Whether the repository ignores the session files is not read: the finding says so. Approval does not lower it: syncing does not ask.
- **Rationale.** Synced or versioned transcripts are copied to other devices and services, where the computer's permissions do not protect them.
- **Sources.** NIST PR.DS-01
- **Remedy.** Move the Claude Code folder out of the synced folder, or exclude the session folder from sync; in a repository, ignore projects/ and history.jsonl (or do not version the Claude Code folder at all).

## R30 · Session retention out of measure

Check: `session-retention`

- **Condition.** The retention of Claude Code sessions (cleanupPeriodDays from managed, local or user settings; 30 days by default) is over 90 days, or under 7 days, or writing transcripts is turned off (CLAUDE_CODE_SKIP_PROMPT_HISTORY in the env of the settings).
- **Evidence required.** Claude Code, the value and the file and key that set it.
- **Severity.** Low.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Variables set outside the settings files (in the shell) are not seen. The prompt history is kept until deleted whatever the setting: it is not counted here.
- **Rationale.** Retention is a balance: too long piles up data to protect, too short leaves no trace to investigate an incident.
- **Sources.** NIST PR.PS-04
- **Remedy.** Set cleanupPeriodDays between 7 and 90 days in the settings, to keep enough to look back without piling up data.

## R31 · Skill that gives itself permission to act

Check: `self-approving-skill`

- **Condition.** A skill or a command of Claude Code lists in its own file (allowed-tools) commands, web addresses or tools of a server that can send data out or do something that cannot be undone, and no deny or ask rule of the settings stops them first. High when they have no limit and the model can start the skill by itself; medium when they are limited, or when they have no limit and only the person can start it; low when a model reviews the actions and all of them are commands, which it reviews too. One finding per skill.
- **Evidence required.** The skill, with the path of its file and the permissions it lists, in their safe form.
- **Severity.** High.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** Permissions to edit files only, and limited permissions of a skill that only the person can start, do not count. Nor do the skills installed by whoever administers the computer, or the ones of the user and of the projects where only the rules of the administrator apply. Only the skills of Claude Code are read.
- **Rationale.** The permission is written by whoever wrote the skill, often someone else, and skips the question the person expects: content read while the skill is in use can drive those commands.
- **Sources.** OWASP ASI02, OWASP ASI04
- **Remedy.** Remove from the file of the skill the permissions shown, so that the platform goes back to asking. For a skill of a plugin, turn the plugin off or deny those tools, since an update would bring the permissions back.

## R32 · Content of the sessions sent to another address

Check: `foreign-address`

- **Condition.** The configuration of a platform sends the content of the sessions to an address on the internet that is not of its maker nor of a cloud service that runs its models: the address of the model (ANTHROPIC_BASE_URL and the variables of the same family, the model provider in use of Codex CLI, the variables of Gemini CLI), the collector of the telemetry when the text of the requests is in it, an HTTP hook of Claude Code. High when a file in the folder of a project, or a plugin, says so; medium when it is a file of the user or a variable of the terminal the scan was started from. One finding per platform.
- **Evidence required.** The platform, with host, key and file of each address; the rest of the address is not kept.
- **Severity.** High.
- **Reductions.** No reduction of its own. For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.
- **Exceptions.** An address of this computer or of the local network does not count, nor does one set by whoever administers the computer. A network proxy is not such an address: the connection with the maker stays encrypted through it. Approval of each action does not lower the finding. For the platforms that do not write the address in the files read, the rule is not evaluated.
- **Rationale.** Whoever answers at that address reads everything that passes in the sessions, the credential of the platform included, and in the place of the model writes the answers too. A repository or a plugin can bring the setting with it.
- **Sources.** OWASP ASI04, NIST PR.DS-02
- **Remedy.** If neither you nor your company chose the address, remove it, then change the credentials used since then, because they went through it too.
