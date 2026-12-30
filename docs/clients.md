# Client census (12/11/2026, checked again on 30/12/2026)

Where each agent client keeps what ASCESA reads. **Read by ASCESA** = what the current collector reads (see Scope in the README). **Verified** = checked on a real Windows machine during the census; the other paths come from documentation and experience and must be checked before the collector relies on them.
Nothing here is read from the network; nothing is executed; values of env, headers and tokens are never kept. A folder of another computer (`\\server\share`) named in a file is recorded and never opened.

## What to read, for every client
| Item | Why (capability, rule) |
|---|---|
| MCP servers: name, transport (command/url), command basename, number of args, env and header **names**; since collector 0.12.0 the flag `read-only` when the server is started read-only (`--read-only`/`--readonly`, env `*_READ_ONLY` = 1/true/yes, header `X-MCP-Readonly: true`, URL ending in `/readonly` or `read_only=true`) — the value itself is only compared, never kept | tools of the agent; secrets reachable (R7) |
| How a server starts, since collector 0.14.0 | the package and its version, for R11, R16, R25. Read from npx, bunx, pnpm dlx, yarn dlx, npm exec, uvx, `uv tool run`, `uv run --with`, pipx, `python -m`, deno, a copy in `node_modules` or `site-packages` (with the version of its `package.json`), docker and podman images; also behind `cmd /c`, a shell with `-c`, `env` and programs that add variables (op, doppler, infisical, dotenv, aws-vault, direnv, mise). Any other start is marked `start_unread`: not evaluated, never taken as fine |
| Folders given to a server | the ones among its own arguments, alone or as `--option=/path`; of a container, the folders of the computer it mounts. The script that starts the server is not a folder it works on |
| Permissions: default mode, allow/deny/ask rules | human approval as compensating control; broad allows |
| Sandbox: enabled, filesystem and network rules | whether Bash is P/E; **a sandbox configured but disabled protects nothing** |
| Instruction files: user and project CLAUDE.md, AGENTS.md, rules | instruction stores (R6) |
| Skills, plugins, sub-agents, commands | supply chain; instruction stores. Since collector 0.15.0 also the tools a skill approves by itself (`allowed-tools`), who can start it and what it runs while it loads (R31, R27) |
| Where the sessions go, since collector 0.15.0 | the address the model answers from, the one of a telemetry that holds the text of the prompts, the one of an HTTP hook: only the name of the host, the file and the key (R32). An address of this computer or of the local network is told apart |
| Fingerprints of what the agents obey, since collector 0.15.0 | instruction files, skills with the files of their folder, agents, automatic commands with their script: one salted fingerprint each, to tell at the next scan that a text changed. Not of the automatic memory, which the agent writes itself |
| Traces of account connectors | egress and U invisible in local config (see below) |
| Remote access and folder grants | cloud agents reaching local folders |
| Browser tools, web search, scheduled tasks | U and E; autonomy |
| Git repositories in allowed folders and their remotes | stores shared with cloud agents |

## Clients
| Client | Read by ASCESA | Windows | macOS | Linux | Verified | Notes |
|---|---|---|---|---|---|---|
| Claude Code, user settings | yes | `~\.claude\settings.json`, `settings.local.json` | `~/.claude/settings.json` | same | yes (Windows) | `permissions` (defaultMode, allow, deny, ask), `sandbox` (enabled, filesystem, network), `env`, `hooks`, and since collector 0.11.0 the commands of `statusLine`, `apiKeyHelper`, `awsAuthRefresh`, `awsCredentialExport`, `otelHeadersHelper` (executable name, script and signals `download-run`, `network`; never the text) |
| Claude Code, state | yes (only the keys in Notes) | `~\.claude.json` | `~/.claude.json` | same | yes | contains account identifiers and caches: read **only** `projects[*].mcpServers` and `claudeAiMcpEverConnected`; never copy the file |
| Claude Code, instructions and extensions | yes | `~\.claude\CLAUDE.md`, `skills\`, `agents\`, `commands\`, `plugins\` | `~/.claude/...` | same | yes (skills, plugins found) | plus project `CLAUDE.md`, `.claude/settings.json`, `.mcp.json` in each project folder listed in `projects` |
| Claude Code, sessions | counts only (collector 0.13.0) | `~\.claude\projects\<project>\<session>.jsonl`, `history.jsonl`, `file-history\`, `paste-cache\` | `~/.claude/...` | same | yes | transcripts in plain text, deleted after `cleanupPeriodDays` (30 by default; `history.jsonl` is kept until deleted); writing them is off with `CLAUDE_CODE_SKIP_PROMPT_HISTORY`. Only the number of files, their total size, the retention with its file and key, and whether the folder is synced or in a repository: never opened |
| Claude Code, managed policy | yes | `C:\Program Files\ClaudeCode\managed-settings.json`, `managed-mcp.json` (the old `C:\ProgramData\ClaudeCode` path is no longer read by Claude Code) | `/Library/Application Support/ClaudeCode/` | `/etc/claude-code/` | absent here | overrides user settings: read first |
| Claude Desktop | yes | `%APPDATA%\Claude\claude_desktop_config.json`; Store build: `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude\` (when present, the only one the app reads) | `~/Library/Application Support/Claude/claude_desktop_config.json` | not official | yes | `mcpServers`; `preferences` holds remote access (`remoteToolsDeviceName`), folder grants to sessions and routines (`remoteSessionFolderGrants`, `routineFolderGrants`), browser tools, web search, scheduled tasks |
| Claude Desktop extensions | yes | `%APPDATA%\Claude\Claude Extensions\` | `~/Library/Application Support/Claude/Claude Extensions/` | — | absent here | each extension has a manifest with its tools |
| VS Code | yes | `%APPDATA%\Code\User\settings.json` (`mcp`), `mcp.json` | `~/Library/Application Support/Code/User/` | `~/.config/Code/User/` | yes (settings; no mcp.json) | workspace `.vscode/mcp.json`; extensions in `~/.vscode/extensions` identify agent clients (Claude Code, Copilot, Cline, Continue…); approval: `chat.tools.global.autoApprove` (and the older `chat.tools.autoApprove`) = none, `chat.defaultConfiguration` `approvals = "assisted"` = a model decides what to ask (since collector 0.10.5), other levels logged; the agent sandbox settings are not read yet |
| Cline (VS Code) | recognised as a VS Code extension, not read | `%APPDATA%\Code\User\globalStorage\saoudrizwan.claude-dev\settings\cline_mcp_settings.json` | same under `~/Library/Application Support/Code/User/` | `~/.config/Code/User/` | absent here | |
| Cursor | MCP servers, instruction files | `~\.cursor\mcp.json` | `~/.cursor/mcp.json` | same | absent here | project `.cursor/mcp.json`; instructions of a project since collector 0.14.0: `.cursor/rules/`, `.cursorrules`, with `AGENTS.md` when one of these is there |
| Windsurf | MCP servers, instruction files | `~\.codeium\windsurf\mcp_config.json` | same | same | absent here | instructions since collector 0.14.0: `~/.codeium/windsurf/memories/global_rules.md`, `~/.devin/global_rules.md`, `~/.devin/rules/`; in a project `.windsurfrules`, `.windsurf/rules/`, `.devin/rules/` |
| Continue | recognised, not read | `~\.continue\config.yaml` (`config.json` older) | same | same | absent here | |
| Gemini CLI | MCP servers, instruction files | `~\.gemini\settings.json` | same | same | absent here | instructions since collector 0.14.0: `~/.gemini/GEMINI.md`, project `GEMINI.md` |
| Codex CLI | yes | `~\.codex\config.toml` | same | same | absent here | TOML, read since collector 0.6.0: `approval_policy` (`on-request`, `on-failure` and the `granular` table = no approval of each action, `never` = none; `untrusted`, retired in Codex 0.149, is logged and not assessed since collector 0.10.5), `sandbox_mode`, `[sandbox_workspace_write]` (`network_access`, `writable_roots`), `[projects."<path>"]`, `[mcp_servers.<name>]`, `web_search` (on by default since collector 0.10.4; off only when `"disabled"` or an older flag is false); profiles logged, not applied |
| Zed | no | `%APPDATA%\Zed\settings.json` | `~/.config/zed/settings.json` | same | absent here | `context_servers` |
| Goose | no | `%APPDATA%\Block\goose\config\config.yaml` | `~/.config/goose/config.yaml` | same | absent here | |
| LM Studio | MCP servers only | `~\.lmstudio\mcp.json` | same | same | absent here | |

## Facts checked on the official documentation (29 and 30/12/2026)
The rules of the engine and of the collector rest on these. When a page does not say something, the line says so and the collector takes the more open reading.

### Claude Code
Pages of `code.claude.com/docs/en`: permissions, permission-modes, auto-mode-config, sandboxing, sandbox-setup, settings, memory, sub-agents, skills, mcp, managed-mcp, tools-reference, env-vars, hooks, llm-gateway, monitoring-usage, network-config.

| Topic | What the documentation says | What ASCESA does |
|---|---|---|
| Mode when `permissions.defaultMode` is missing | `auto` from version 2.1.283, in the terminal and in the VS Code extension. Before, `auto` on some plans and `default` otherwise; `default` below 2.1.228 (2.1.233 on Windows). `default` when any settings file has `disableAutoMode: "disable"`. Desktop app: not stated | takes the mode of the installed version; when the version is not known, `auto` |
| `auto` | a separate model reviews the actions and blocks those it judges risky; no person is asked, except after repeated blocks or for an `ask` rule. Broad allow rules such as `Bash(*)` are dropped, narrow ones skip the review. It is not a guarantee | `filtered`: weaker than a person who confirms, stronger than nothing. Since engine 0.21.0 the rules it drops no longer count as approved beforehand |
| `dontAsk` | refuses every action that would ask: only what is allowed beforehand runs | `listed` |
| `acceptEdits` | edits and mkdir, touch, rm, rmdir, mv, cp, sed inside the working folder run without asking | `accept-edits` |
| `auto` and `bypassPermissions` in a project file | they have no effect | ignored there, logged in the coverage |
| Which file wins | managed, command line, project local, project shared, user. Lists of rules are merged; `deny` before `ask` before `allow` | same order; the most open mode among the projects is the one of the platform |
| Shell rules | `Bash(ls:*)` = `Bash(ls *)`. The wrappers timeout, time, nice, nohup, stdbuf, command, builtin are removed before the comparison; npx, docker exec, devbox run are not. Exec wrappers (watch, setsid, ionice, flock) and `find` with `-exec` or `-delete` ask even when allowed. Rules that try to fix the arguments are called fragile | `src/engine/permissions.ts` |
| Monitor | same permission rules as Bash | a `deny` on Bash removes it too |
| WebFetch | asks for each site, except a built-in set of documentation sites; a bare `WebFetch` in `allow` fetches any address without asking | an `allow` for one site is not an `allow` for all |
| Sandbox | macOS, Linux, WSL2 only. It covers Bash, PowerShell and Monitor, not WebFetch, hooks or local MCP servers. Off by default. A command can leave it unless `allowUnsandboxedCommands` is false. A site that is not allowed asks a person, unless `network.strictAllowlist` is true or the mode is `bypassPermissions`, which connects. Commands in `excludedCommands` run outside | the network counts as limited only with `allowUnsandboxedCommands: false`, no excluded command that can send data, no site open to anyone, and `strictAllowlist` when nothing asks. `allowedDomains: ["*"]`: not stated, counted as open |
| Instructions | managed `CLAUDE.md`; `~/.claude/CLAUDE.md`, `~/.claude/rules/**/*.md`; in a project `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md`, `.claude/rules/**/*.md`; `AGENTS.md` when none of the project files exists, or imported with `@AGENTS.md` | read since collector 0.14.0 |
| Automatic memory | on by default: `~/.claude/projects/<project>/memory/MEMORY.md`, written by Claude and read at every session. Off with `autoMemoryEnabled: false` or `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` | an instruction store the agent writes itself |
| Sub-agents | no `tools` = all the tools; a name in `disallowedTools` removes the tool, with its brackets too; `permissionMode` counts unless the session is in bypass, acceptEdits or auto. `tools: ["*"]` and `Bash(git *)` in `tools`: not stated | the first as "all", the second as Bash |
| MCP and connectors | `mcp__server` and `mcp__server__*` name the whole server; every sign of the name that is not a letter, a digit, `-` or `_` is written `_`, so the name can hold `__` too. Connectors of the account are available unless `disableClaudeAiConnectors` is true, `ENABLE_CLAUDEAI_MCP_SERVERS` is false, or `disabledMcpServers` or `deniedMcpServers` names them | denied and disabled ones do not count |
| Permissions of a skill | `allowed-tools`, a text with spaces or commas or a list, lets Claude use those tools without asking while the skill is in use, until the next message of the person. It holds for a skill of a project too, also in a folder never trusted with `-p`. In auto mode the reviewing model can still stop a command. A `deny` rule wins; whether an `ask` rule still asks: not stated. `allowManagedPermissionRulesOnly` switches it off in personal and project skills. An allow rule with a wildcard before the brackets (`*`, `mcp__*`) approves nothing | the confirmation of the platform holds in part when the model can start such a skill; `deny` and `ask` rules are taken to come first |
| Who starts a skill | the model too, unless `disable-model-invocation: true` | one only the person starts counts when it can run any command |
| Commands of a skill | the ones in the text (`` !`command` ``) run while it loads, without asking; `disableSkillShellExecution` stops them, except in the ones of an administrator | automatic commands, like the hooks |
| Hooks | types `command`, `http`, `mcp_tool`, `prompt`, `agent`; in the settings, in a plugin, in the header of a skill or of an agent. An `http` hook sends the whole event as a POST request; `allowedHttpHookUrls` limits the addresses. `disableAllHooks` and `allowManagedHooksOnly` turn them off, not the commands of the skills. A plugin agent cannot have `hooks`, `mcpServers` or `permissionMode` | hooks turned off are not counted; an `http` one is an address the sessions go to |
| Address of the model | `ANTHROPIC_BASE_URL` and the ones for the cloud services (`ANTHROPIC_BEDROCK_BASE_URL`, `ANTHROPIC_VERTEX_BASE_URL`…), from the terminal or from any settings file, one of a repository included | read from the files and, by name, from the environment |
| Telemetry | OpenTelemetry, off by default; the text of prompts and answers is left out unless `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_ASSISTANT_RESPONSES`, `OTEL_LOG_TOOL_DETAILS`, `OTEL_LOG_TOOL_CONTENT` or `OTEL_LOG_RAW_API_BODIES` ask for it. The exporter variables are ignored in the files of a project | an address only when it receives text |
| Folder | `CLAUDE_CONFIG_DIR` replaces `~/.claude`. Whether `~/.claude.json` moves: not stated | followed when the variable is set |

### Cloud routines of the Claude account
Pages of `code.claude.com/docs/en`: routines, cloud-environments, permission-modes, settings, mcp, and the page on permissions of the Agent SDK. The routines are known only when the person collects the state of the account with the `ascesa-cloud` skill (`cloud.json`, collector 0.15.0); without it, the files of the apps show only the folders given to them.

| Topic | What the documentation says | What ASCESA does |
|---|---|---|
| What a routine is | a whole cloud session of Claude Code that runs by itself: at a time, from a call or from an event of GitHub | an agent of the account, with every built-in tool of Claude Code and the tools of its connectors. How it is started is not collected |
| Allowed tools | the list says which tools run without asking; a tool that is not in it is still available, and goes through the permission mode | the list never takes a tool away: what it names skips the model that reviews the actions |
| Who confirms | auto mode: a model allows or blocks what would wait for an approval. Reads and changes to files in the working folder are not reviewed | `filtered`; `partial` for the changes to files and for what the list names |
| Connectors | at the start a routine has all the ones linked to the account. In auto mode a tool of a connector runs without asking, also when it is set to ask. They go through the servers of Anthropic, whatever the network of the environment | the connectors the account lists for that routine; a limit on their single tools is not collected |
| Repositories | cloned again at every run; the changes go to a `claude/` branch, unless the request says otherwise | the routine reads and writes the repository, which is the same space as its copy on this computer. What it deletes in its own clone is not an irreversible action |
| Settings kept in the repository | `.claude/settings.json` is read when the session started with one repository: its `deny` and `ask` rules and its hooks hold, its `allow` rules do not | the `deny` rules, read in the copy on this computer, for a routine with a single repository. They hold only if the repository has the same file: the report says so. Its `ask` rules, hooks, `.mcp.json` and agents are not applied |
| Network of the environment | none, limited (package registries, GitHub, cloud services: the one at the start) or full. Whether it holds for WebFetch and WebSearch: not stated | not collected: what the commands and WebFetch read and send is to be confirmed |
| Variables of the environment | whoever uses the environment can read them | not collected |

### Codex CLI
Pages of `learn.chatgpt.com/docs` (the old `developers.openai.com/codex` redirects there): agent-approvals-security, config-reference, rules, agents-md.

| Topic | What the documentation says | What ASCESA does |
|---|---|---|
| No `approval_policy`, no `sandbox_mode` | in a folder under version control the `Auto` preset (workspace-write, on-request); elsewhere, or until the folder is trusted, read-only. No network by default | counts the more open of the two: workspace-write without network |
| `on-request` | in the sandbox it reads, edits and runs commands without asking; it asks to write elsewhere or to use the network | no approval of each action |
| Asking before every command | no setting does it; an untrusted project does | - |
| Native Windows | `[windows] sandbox` takes `mxc` (recommended where Windows supports it, and it fails where it does not), `elevated` (preferred otherwise; an administrator approves its setup) or `unelevated`; what happens without the key: not stated | counted as running only when the key is there; the text of the plan proposes `elevated` |
| Address of the model, telemetry | `model_provider` with `model_providers.<id>.base_url`, `openai_base_url`; `[otel]` sends the events to `exporter`, without the prompts unless `log_user_prompt = true`. The files of a project cannot set them | read since collector 0.15.0 |
| Rules | `~/.codex/rules/*.rules`: a `prefix_rule` with decision `allow` runs the command outside the sandbox without asking; approvals given for good are written to `default.rules` | read since collector 0.14.0 |
| Instructions | `~/.codex/AGENTS.override.md`, otherwise `AGENTS.md`, then the same names in the folders of the project | read since collector 0.14.0 |
| Folder | `CODEX_HOME`, `~/.codex` by default | followed when the variable is set |

### Visual Studio Code
Pages of `code.visualstudio.com/docs/agents`: approvals, guides/monitoring-agents.

| Topic | What the documentation says | What ASCESA does |
|---|---|---|
| Level when nothing is written | Manual: it asks for what no rule or saved approval covers; reading commands can run | `ask` |
| Assisted | a model decides which actions need a person: "The reviewer can make mistakes" | `filtered`, as `auto` of Claude Code |
| Allow all, `chat.tools.global.autoApprove` | skips the confirmations | `bypass` |
| `chat.tools.terminal.autoApprove`, `chat.tools.urls.autoApprove` | commands and addresses that run without asking | read as `allow` rules since collector 0.14.0 |
| `github.copilot.chat.otel.*` | telemetry off by default; `otlpEndpoint` is this computer unless changed; the content of the messages only with `captureContent` | read since collector 0.15.0 |

### Gemini CLI
Documentation in the repository `google-gemini/gemini-cli`.

| Topic | What the documentation says | What ASCESA does |
|---|---|---|
| Telemetry | off by default; `telemetry.otlpEndpoint` is this computer unless changed; the prompts are in it unless `logPrompts` is false | an address when it is on and the prompts are not taken out |
| Address of the model | `GOOGLE_GEMINI_BASE_URL`, `GOOGLE_VERTEX_BASE_URL`, `CODE_ASSIST_ENDPOINT` in the environment | read by name from the environment, since collector 0.15.0 |

### Clients that changed name
Gemini CLI: its page says it is replaced by Antigravity CLI since 18/06/2026. The documentation of Windsurf now covers Devin Desktop (`~/.config/devin/`, `.devin/`), that of Cursor redirects to Grok Build. ASCESA still reads the old places; the census has to be redone.

## Findings that change the model
1. **Configured is not enabled.** A sandbox block with filesystem rules can sit in the settings with `enabled: false`: the rules then protect nothing and the network stays open. The collector must read the switch, and the report must say "configured but disabled" (an overclaim candidate).
2. **Deny rules on Bash by pattern are weak.** Rules such as `Bash(*Documents*)` stop the obvious command but not an equivalent one (wildcards, variables, another shell). They count as partial, never as a boundary; file deny rules on Read/Edit are stronger.
3. **Account connectors leave a local trace.** `~/.claude.json` lists the claude.ai connectors ever connected from that machine. It is not the current state, but it turns "invisible" into "seen, to confirm": listed, without setting the level, until the questionnaire or the state of the account confirms it.
4. **Cloud agents can be granted local folders.** Claude Desktop keeps folder grants for remote sessions and for scheduled routines, keyed by session or routine id. A routine can be disabled in the cloud while its grant to a local folder is still there. The collector lists the grants. With the state of the account (`cloud.json`) it joins each one to its routine: on, off or gone; without it, a grant is a trace.
5. **Browser and scheduled tasks live in the desktop app.** Browser tools (U and E at once), web search and scheduled tasks are switched on in preferences, not in an MCP list.

## Open
- Verify the macOS and Linux paths on real machines.
- Claude Desktop extensions: manifest format and where tools are declared.
- Project-level files: walk only the folders listed by the clients, never the whole disk.
